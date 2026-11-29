/**
 * CrossFit → HYROX Readiness: pure logic.
 *
 * Uses the same race model as the HYROX Training Tracker (src/lib/hyrox/model.ts):
 *   finish = 8 × 1 km run + 8 stations + Roxzone transitions
 * with every constant from src/lib/hyrox/standards.ts (each one cited on the page).
 *
 * The output is a BAND, not a number, and it is not a validated model:
 * - Runs: your 5K pace + 15–30 s/km (FitnessVolt), × 8 km.
 * - Ergs: your fresh benchmark + 3–8% fatigue (FitnessVolt's later-run fatigue range,
 *   applied by analogy).
 * - Other stations: Roxlyfe's ~90-minute-athlete medians; "comfortable" answers widen
 *   toward the elite medians; "never tried / hate them" leaves the top of the band open,
 *   because no source says how long a first attempt takes.
 * - Roxzone: 4–7 min (FitnessVolt).
 */
import { HYROX_STATIONS, RUN_SEGMENTS, type StationId } from "@/lib/hyrox/model";
import {
  FATIGUE_PCT,
  MILE_M,
  REFERENCE_TIMES,
  RIEGEL_EXPONENT,
  ROXZONE_SECONDS,
  RUN_SLOWDOWN_SEC_PER_KM,
  doublesWeights,
  singlesWeights,
  type HyroxSourceId,
  type Level,
  type Sex,
} from "@/lib/hyrox/standards";

export type SledComfort = "comfortable" | "breaks" | "never";
export type BbjFeel = "comfortable" | "hate";

export interface AthleteInput {
  sex: Sex;
  fiveKSeconds?: number;
  mileSeconds?: number;
  /** 1,000 m SkiErg, seconds. */
  skiSeconds?: number;
  /** 2,000 m row, seconds. */
  rowSeconds?: number;
  deadliftLb?: number;
  deadliftKind?: "1rm" | "5rm";
  bodyweightLb?: number;
  /** Max unbroken wall balls at the division weight. */
  wallBallMax?: number;
  sled?: SledComfort;
  bbj?: BbjFeel;
  weeklyRunKm?: number;
}

export interface ReadinessInput {
  level: Level;
  doubles: boolean;
  a: AthleteInput;
  /** Partner, doubles only. */
  b?: AthleteInput;
}

export type Band = { lo: number; hi: number; open: boolean };

export interface StationEstimate {
  id: StationId;
  name: string;
  band: Band;
  basis: string;
  source: HyroxSourceId;
}

export interface Risk {
  id: StationId | "run";
  name: string;
  /** Seconds of likely loss vs the reference athlete (for ranking). */
  score: number;
  reason: string;
  source: HyroxSourceId;
}

export interface Archetype {
  key: "engine" | "sled-dog" | "wall-ball-assassin" | "erg-monster" | "wildcard" | "grinder";
  name: string;
  tagline: string;
}

export const ARCHETYPES: Record<Archetype["key"], Archetype> = {
  engine: { key: "engine", name: "The Engine", tagline: "Your running is the cheat code. The stations are where your free minutes are hiding." },
  "sled-dog": { key: "sled-dog", name: "Sled Dog", tagline: "Heavy stuff doesn't scare you. Build the run and you're dangerous." },
  "wall-ball-assassin": { key: "wall-ball-assassin", name: "Wall Ball Assassin", tagline: "100 unbroken wall balls. The last station is where you pass people." },
  "erg-monster": { key: "erg-monster", name: "Erg Monster", tagline: "SkiErg and rower are home turf. You bank time on the machines." },
  wildcard: { key: "wildcard", name: "The Wildcard", tagline: "Brand new to the hard stuff, which means every session is a PR waiting to happen." },
  grinder: { key: "grinder", name: "The Grinder", tagline: "No glaring holes. Steady, even and hard to break: built for 90 minutes." },
};

export interface ReadinessResult {
  fiveKSeconds: number;
  fiveKFrom: "5k" | "mile";
  run: Band;
  stations: StationEstimate[];
  stationTotal: Band;
  roxzone: Band;
  finish: Band;
  risks: Risk[];
  archetype: Archetype;
  oneThing: { title: string; text: string; source: HyroxSourceId };
  weights: ReturnType<typeof singlesWeights>;
  wallBallSets: number | null;
}

const STATION_NAME = Object.fromEntries(HYROX_STATIONS.map((s) => [s.id, s.name])) as Record<StationId, string>;

/** Riegel: T2 = T1 × (D2/D1)^1.06. */
export function mileToFiveK(mileSeconds: number): number {
  return mileSeconds * Math.pow(5000 / MILE_M, RIEGEL_EXPONENT);
}

export function fiveKFor(a: AthleteInput): { seconds: number; from: "5k" | "mile" } | null {
  if (a.fiveKSeconds) return { seconds: a.fiveKSeconds, from: "5k" };
  if (a.mileSeconds) return { seconds: mileToFiveK(a.mileSeconds), from: "mile" };
  return null;
}

export function runBand(fiveKSeconds: number): Band {
  const pace = fiveKSeconds / 5;
  return {
    lo: Math.round((pace + RUN_SLOWDOWN_SEC_PER_KM[0]) * RUN_SEGMENTS),
    hi: Math.round((pace + RUN_SLOWDOWN_SEC_PER_KM[1]) * RUN_SEGMENTS),
    open: false,
  };
}

function fatigued(freshSeconds: number): Band {
  return { lo: Math.round(freshSeconds * (1 + FATIGUE_PCT[0])), hi: Math.round(freshSeconds * (1 + FATIGUE_PCT[1])), open: false };
}

const mid = (b: Band) => (b.lo + b.hi) / 2;

export function estimateStations(a: AthleteInput): StationEstimate[] {
  const ref = REFERENCE_TIMES[a.sex];
  const typical = (id: StationId, basis = "Median for a ~90-minute athlete (no benchmark entered)."): StationEstimate => ({
    id,
    name: STATION_NAME[id],
    band: { lo: ref.average[id], hi: ref.average[id], open: false },
    basis,
    source: "roxlyfeElite",
  });
  const strong = (id: StationId, basis: string): StationEstimate => ({
    id,
    name: STATION_NAME[id],
    band: { lo: ref.elite[id], hi: ref.average[id], open: false },
    basis,
    source: "roxlyfeElite",
  });
  const unknownTop = (id: StationId, basis: string): StationEstimate => ({
    id,
    name: STATION_NAME[id],
    band: { lo: ref.average[id], hi: ref.average[id], open: true },
    basis,
    source: "roxlyfeElite",
  });

  return HYROX_STATIONS.map(({ id }) => {
    switch (id) {
      case "skierg":
        return a.skiSeconds
          ? { id, name: STATION_NAME[id], band: fatigued(a.skiSeconds), basis: "Your 1,000 m SkiErg + 3–8% race fatigue.", source: "fitnessVoltPredictor" as HyroxSourceId }
          : typical(id);
      case "rowing":
        return a.rowSeconds
          ? { id, name: STATION_NAME[id], band: fatigued(a.rowSeconds / 2), basis: "Your 2,000 m row pace held for 1,000 m + 3–8% race fatigue.", source: "fitnessVoltPredictor" as HyroxSourceId }
          : typical(id);
      case "sled_push":
      case "sled_pull":
        if (a.sled === "comfortable") return strong(id, "You're comfortable on a heavy sled: between the elite and ~90-minute medians.");
        if (a.sled === "never") return unknownTop(id, "Never pushed or pulled a heavy sled: could take longer, and no source says how much.");
        if (a.sled === "breaks") return typical(id, "Heavy sled with breaks: the ~90-minute median.");
        return typical(id);
      case "burpee_broad_jump":
        if (a.bbj === "comfortable") return strong(id, "Comfortable with burpee broad jumps: between the elite and ~90-minute medians.");
        if (a.bbj === "hate") return unknownTop(id, "You hate them: could take longer than the median, and no source says how much.");
        return typical(id);
      case "wall_balls":
        if (a.wallBallMax !== undefined && a.wallBallMax >= 100) {
          return strong(id, "You can do all 100 unbroken: between the elite and ~90-minute medians.");
        }
        return typical(id, a.wallBallMax ? `The ~90-minute median. At your max of ${a.wallBallMax}, 100 reps is at least ${Math.ceil(100 / a.wallBallMax)} sets.` : undefined);
      default:
        return typical(id);
    }
  });
}

function sumBands(bands: Band[]): Band {
  return {
    lo: bands.reduce((s, b) => s + b.lo, 0),
    hi: bands.reduce((s, b) => s + b.hi, 0),
    open: bands.some((b) => b.open),
  };
}

export function rankRisks(a: AthleteInput, run: Band, stations: StationEstimate[]): Risk[] {
  const ref = REFERENCE_TIMES[a.sex];
  const gap = (id: StationId) => ref.average[id] - ref.elite[id];
  const risks: Risk[] = [];

  const runLoss = mid(run) - ref.average.run_total;
  if (runLoss > 0) {
    risks.push({ id: "run", name: "Running (8 × 1 km)", score: runLoss, reason: `Your run estimate is about ${Math.round(runLoss / 60)} min slower than a ~90-minute athlete's.`, source: "roxlyfeElite" });
  }
  for (const s of stations) {
    if ((s.id === "skierg" && a.skiSeconds) || (s.id === "rowing" && a.rowSeconds)) {
      const loss = mid(s.band) - ref.average[s.id];
      if (loss > 0) risks.push({ id: s.id, name: s.name, score: loss, reason: `About ${Math.round(loss)} s slower than the ~90-minute median.`, source: "roxlyfeElite" });
    }
  }
  if (a.sled === "never" || a.sled === "breaks") {
    for (const id of ["sled_pull", "sled_push"] as const) {
      risks.push({
        id,
        name: STATION_NAME[id],
        score: gap(id),
        reason: `${a.sled === "never" ? "You haven't tried a heavy sled yet" : "Heavy sleds need breaks"}; ~90-minute athletes already give up about ${Math.round(gap(id) / 60 * 10) / 10} min to the elites here.`,
        source: "roxlyfeElite",
      });
    }
  }
  if (a.bbj === "hate") {
    const id = "burpee_broad_jump";
    risks.push({ id, name: STATION_NAME[id], score: gap(id), reason: "One of the two stations with the biggest time gaps in the field, and you hate them.", source: "hyranking" });
  }

  risks.sort((x, y) => y.score - x.score);
  const top = risks.slice(0, 3);
  // Fill with the stations that create the biggest gaps across the whole field (Hyranking).
  for (const id of ["wall_balls", "burpee_broad_jump"] as const) {
    if (top.length >= 3) break;
    if (top.some((r) => r.id === id)) continue;
    if (id === "wall_balls" && a.wallBallMax !== undefined && a.wallBallMax >= 100) continue;
    if (id === "burpee_broad_jump" && a.bbj === "comfortable") continue;
    top.push({ id, name: STATION_NAME[id], score: 0, reason: "Across 460,000+ results this is one of the two stations with the biggest time gaps. Worth practicing either way.", source: "hyranking" });
  }
  return top;
}

export function pickArchetype(a: AthleteInput, run: Band, stations: StationEstimate[], risks: Risk[]): Archetype {
  const ref = REFERENCE_TIMES[a.sex];
  const runStrong = mid(run) <= ref.average.run_total;
  const flagged = a.sled === "never" || a.sled === "breaks" || a.bbj === "hate";
  const ergFast = stations.some(
    (s) => ((s.id === "skierg" && a.skiSeconds) || (s.id === "rowing" && a.rowSeconds)) && mid(s.band) < ref.average[s.id]
  );
  if (a.wallBallMax !== undefined && a.wallBallMax >= 100) return ARCHETYPES["wall-ball-assassin"];
  if (runStrong && flagged) return ARCHETYPES.engine;
  if (a.sled === "comfortable" && risks[0]?.id === "run") return ARCHETYPES["sled-dog"];
  if (ergFast) return ARCHETYPES["erg-monster"];
  if (a.sled === "never" && a.bbj === "hate") return ARCHETYPES.wildcard;
  return ARCHETYPES.grinder;
}

export function oneThingFor(top: Risk | undefined, a: AthleteInput, level: Level): ReadinessResult["oneThing"] {
  const w = singlesWeights(a.sex, level);
  switch (top?.id) {
    case "run":
      return {
        title: "Build your running volume",
        text: "Running is most of a HYROX race, and the biggest mistake coaches see from CrossFitters is not being \"prepared to go that long\". CrossFit.com's advice: up your running volume for four to six weeks before the event.",
        source: "crossfitCom",
      };
    case "sled_push":
    case "sled_pull":
      return {
        title: "Get on a sled at race weight",
        text: `Your division pushes ${w.sledPushKg} kg and pulls ${w.sledPullKg} kg, sled included. Find a gym with a sled and a turf lane and practice both at race weight before race day.`,
        source: "rulebookSingles",
      };
    case "burpee_broad_jump":
      return {
        title: "Practice burpee broad jumps for pacing",
        text: "Burpee broad jumps are one of the two stations with the biggest time gaps in the field. Practice a steady rhythm you can hold for the full 80 m, not a sprint.",
        source: "hyranking",
      };
    case "wall_balls":
      return {
        title: "Plan your wall ball sets",
        text: `Wall balls come last, at ${w.wallBallKg} kg to a ${w.wallBallTargetM.toFixed(2)} m target for your division, and they're one of the two stations with the biggest time gaps. Practice your set plan on tired legs.`,
        source: "hyranking",
      };
    case "skierg":
    case "rowing":
      return {
        title: "Hold erg pace on tired legs",
        text: "Your fresh erg time is off the pace of a ~90-minute athlete. Practice 1,000 m pieces straight after a 1 km run.",
        source: "roxlyfeElite",
      };
    default:
      return {
        title: "Practice the transitions",
        text: "Coach Chris Hinshaw says CrossFitters \"tend to lose way too much time\" in transitions, and it's not uncommon to see five minutes of total transition time. Rehearse run-to-station changeovers with urgency.",
        source: "hinshaw",
      };
  }
}

export function assessReadiness(input: ReadinessInput): ReadinessResult | null {
  const a = input.a;
  const five = fiveKFor(a);
  if (!five) return null;
  const run = runBand(five.seconds);
  const stations = estimateStations(a);
  const stationTotal = sumBands(stations.map((s) => s.band));
  const roxzone: Band = { lo: ROXZONE_SECONDS[0], hi: ROXZONE_SECONDS[1], open: false };
  const finish = sumBands([run, stationTotal, roxzone]);
  const risks = rankRisks(a, run, stations);
  return {
    fiveKSeconds: five.seconds,
    fiveKFrom: five.from,
    run,
    stations,
    stationTotal,
    roxzone,
    finish,
    risks,
    archetype: pickArchetype(a, run, stations, risks),
    oneThing: oneThingFor(risks[0], a, input.level),
    weights: singlesWeights(a.sex, input.level),
    wallBallSets: a.wallBallMax ? Math.ceil(100 / a.wallBallMax) : null,
  };
}

// ─── Doubles ─────────────────────────────────────────────────────────────────

export interface DoublesSplit {
  station: StationId | "run";
  name: string;
  lead: "A" | "B" | "even";
  text: string;
  source: HyroxSourceId;
}

function strengthScore(x: AthleteInput): number | null {
  if (x.deadliftLb && x.bodyweightLb) return x.deadliftLb / x.bodyweightLb;
  return null;
}

export function doublesTeam(a: AthleteInput, b: AthleteInput): "women" | "men" | "mixed" {
  return a.sex === b.sex ? a.sex : "mixed";
}

export function splitDoubles(input: ReadinessInput): DoublesSplit[] | null {
  const { a, b } = input;
  if (!b) return null;
  const fa = fiveKFor(a);
  const fb = fiveKFor(b);

  // Strength stations: higher deadlift-to-bodyweight ratio leads (FitnessVolt). Fallbacks: raw
  // deadlift, then sled comfort.
  // Only compare like with like: a 1RM against a 5RM isn't a fair contest.
  const sameKind = (a.deadliftKind ?? "1rm") === (b.deadliftKind ?? "1rm");
  const ra = sameKind ? strengthScore(a) : null;
  const rb = sameKind ? strengthScore(b) : null;
  let strongLead: "A" | "B" | "even" = "even";
  let strongBasis = "";
  if (ra !== null && rb !== null && ra !== rb) {
    strongLead = ra > rb ? "A" : "B";
    strongBasis = `higher deadlift-to-bodyweight ratio (${(Math.max(ra, rb)).toFixed(2)}×)`;
  } else if (sameKind && a.deadliftLb && b.deadliftLb && a.deadliftLb !== b.deadliftLb) {
    strongLead = a.deadliftLb > b.deadliftLb ? "A" : "B";
    strongBasis = "heavier deadlift (add bodyweights for a fairer ratio)";
  } else {
    const rank = { comfortable: 2, breaks: 1, never: 0, undefined: -1 } as Record<string, number>;
    const sa = rank[String(a.sled)];
    const sb = rank[String(b.sled)];
    if (sa !== sb && sa >= 0 && sb >= 0) {
      strongLead = sa > sb ? "A" : "B";
      strongBasis = "more comfortable on a heavy sled";
    }
  }

  // Endurance stations: partner with the faster 5K leads (FitnessVolt); erg benchmarks win if both have them.
  const enduranceLead = (aSec?: number, bSec?: number): "A" | "B" | "even" => {
    if (aSec && bSec && aSec !== bSec) return aSec < bSec ? "A" : "B";
    if (fa && fb && fa.seconds !== fb.seconds) return fa.seconds < fb.seconds ? "A" : "B";
    return "even";
  };
  const skiLead = enduranceLead(a.skiSeconds, b.skiSeconds);
  const rowLead = enduranceLead(a.rowSeconds, b.rowSeconds);
  let bbjLead = enduranceLead();
  if (a.bbj !== b.bbj && a.bbj && b.bbj) bbjLead = a.bbj === "comfortable" ? "A" : "B";

  const wbLead: "A" | "B" | "even" =
    a.wallBallMax && b.wallBallMax && a.wallBallMax !== b.wallBallMax ? (a.wallBallMax > b.wallBallMax ? "A" : "B") : "even";

  const who = (lead: "A" | "B" | "even") => (lead === "even" ? "Either partner" : `Partner ${lead}`);
  const slower = fa && fb ? (fa.seconds > fb.seconds ? "A" : fa.seconds < fb.seconds ? "B" : null) : null;

  return [
    {
      station: "run",
      name: "Runs (8 × 1 km)",
      lead: "even",
      text: `Run every kilometer together: running ahead costs a 1-minute penalty.${slower ? ` Partner ${slower}'s pace sets the team's pace.` : ""}`,
      source: "rulebookDoubles",
    },
    { station: "skierg", name: "SkiErg", lead: skiLead, text: `${who(skiLead)} takes more of the meters; swap at self-selected distances (the rulebook's example swaps every 250 m).`, source: "fitnessVoltDoubles" },
    {
      station: "sled_push",
      name: "Sled Push",
      lead: strongLead,
      text: strongLead === "even" ? "Add deadlifts and bodyweights to see who should take the extra length." : `Partner ${strongLead} (${strongBasis}) does 3 of the 4 lengths.`,
      source: "findYourEdge",
    },
    {
      station: "sled_pull",
      name: "Sled Pull",
      lead: strongLead,
      text: strongLead === "even" ? "Trade lengths, and switch before grip becomes the limiter." : `Partner ${strongLead} takes the extra lengths; switch before grip becomes the limiter.`,
      source: "gymshark",
    },
    { station: "burpee_broad_jump", name: "Burpee Broad Jumps", lead: bbjLead, text: `${who(bbjLead)} takes more of the 80 m.`, source: "fitnessVoltDoubles" },
    { station: "rowing", name: "Row", lead: rowLead, text: `${who(rowLead)} takes more of the meters; swap at self-selected distances.`, source: "fitnessVoltDoubles" },
    { station: "farmers_carry", name: "Farmers Carry", lead: strongLead, text: `${who(strongLead)} carries more of the 200 m.`, source: "fitnessVoltDoubles" },
    { station: "sandbag_lunges", name: "Sandbag Lunges", lead: strongLead, text: `${who(strongLead)} takes more of the 100 m.`, source: "fitnessVoltDoubles" },
    {
      station: "wall_balls",
      name: "Wall Balls",
      lead: wbLead,
      text: wbLead === "even" ? "Add both partners' max unbroken wall balls to pick who takes 60–70 of the 100." : `Partner ${wbLead} takes 60–70 of the 100 reps.`,
      source: "findYourEdge",
    },
  ];
}

// ─── Share-link params ───────────────────────────────────────────────────────

type ParamSource = { get(key: string): string | null };

function num(raw: string | null, min: number, max: number): number | undefined {
  if (raw === null || raw === "") return undefined;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < min || n > max) return undefined;
  return Math.round(n);
}

function athleteFrom(p: ParamSource, prefix: string): AthleteInput {
  const g = (k: string) => p.get(prefix + k);
  const sex: Sex = g("sex") === "m" ? "men" : "women";
  const sled = g("sled");
  const bbj = g("bbj");
  return {
    sex,
    fiveKSeconds: num(g("k5"), 600, 3600),
    mileSeconds: num(g("mi"), 180, 1200),
    skiSeconds: num(g("ski"), 150, 900),
    rowSeconds: num(g("row"), 300, 1500),
    deadliftLb: num(g("dl"), 20, 1200),
    deadliftKind: g("dlk") === "5" ? "5rm" : "1rm",
    bodyweightLb: num(g("bw"), 60, 500),
    wallBallMax: num(g("wb"), 0, 300),
    sled: sled === "c" ? "comfortable" : sled === "b" ? "breaks" : sled === "n" ? "never" : undefined,
    bbj: bbj === "c" ? "comfortable" : bbj === "h" ? "hate" : undefined,
    weeklyRunKm: num(g("km"), 0, 300),
  };
}

export const DEFAULT_READINESS: ReadinessInput = {
  level: "open",
  doubles: false,
  a: { sex: "women", fiveKSeconds: 27 * 60 },
};

/** Validates share-link params; out-of-range values are dropped; no run time → default 5K. */
export function parseReadinessParams(p: ParamSource): ReadinessInput {
  const a = athleteFrom(p, "");
  if (!a.fiveKSeconds && !a.mileSeconds) a.fiveKSeconds = DEFAULT_READINESS.a.fiveKSeconds;
  const doubles = p.get("dbl") === "1";
  const b = doubles ? athleteFrom(p, "b_") : undefined;
  if (b && !b.fiveKSeconds && !b.mileSeconds) b.fiveKSeconds = DEFAULT_READINESS.a.fiveKSeconds;
  return { level: p.get("lvl") === "pro" ? "pro" : "open", doubles, a, ...(b ? { b } : {}) };
}

function athleteParams(x: AthleteInput, prefix: string, out: URLSearchParams) {
  const set = (k: string, v: string | number | undefined) => {
    if (v !== undefined && v !== "") out.set(prefix + k, String(v));
  };
  set("sex", x.sex === "men" ? "m" : "w");
  set("k5", x.fiveKSeconds ? Math.round(x.fiveKSeconds) : undefined);
  set("mi", x.fiveKSeconds ? undefined : x.mileSeconds);
  set("ski", x.skiSeconds);
  set("row", x.rowSeconds);
  set("dl", x.deadliftLb);
  if (x.deadliftLb) set("dlk", x.deadliftKind === "5rm" ? "5" : "1");
  set("bw", x.bodyweightLb);
  set("wb", x.wallBallMax);
  set("sled", x.sled ? x.sled[0] : undefined);
  set("bbj", x.bbj ? x.bbj[0] : undefined);
  set("km", x.weeklyRunKm);
}

export function readinessParams(input: ReadinessInput): URLSearchParams {
  const out = new URLSearchParams();
  out.set("lvl", input.level);
  athleteParams(input.a, "", out);
  if (input.doubles && input.b) {
    out.set("dbl", "1");
    athleteParams(input.b, "b_", out);
  }
  return out;
}

export { doublesWeights };
