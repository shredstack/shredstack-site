/**
 * Wakesurf Boat Setup Calculator: pure logic.
 *
 * Every rule and number comes from WAKESURF_SOURCES (read 2026-11-29). Where sources disagree
 * (speed, forward-drive sterndrives, side-loading on boats with surf systems) the output shows
 * the range or says "your boat's surf presets come first". No source gives a percentage
 * ballast split, so ballast is described as relative levels per tank zone, never percentages.
 */

export interface WakeSource {
  label: string;
  url: string;
  note?: string;
}

export const WAKESURF_SOURCES = {
  evoSetup: {
    label: "evo: How to Setup & Weight Your Boat for Wakesurfing",
    url: "https://www.evo.com/guides/how-to-setup-and-weight-your-boat-for-wakesurfing",
    note: "Inboard-only rule, ballast placement, ~10 mph start, never trailer with ballast.",
  },
  evoBoard: {
    label: "evo: How to Choose a Wakesurf Board & Size Chart",
    url: "https://www.evo.com/guides/how-to-choose-a-wakesurfer",
    note: "Board length by rider weight and style; bigger boards for beginners and small wakes.",
  },
  dbTips: {
    label: "Discover Boating: Wakesurfing Tips on How to Get Started",
    url: "https://www.discoverboating.com/resources/wakesurfing-tips-on-how-to-get-started",
    note: "Regular riders surf port, goofy starboard; 10–14 mph; ballast fixes.",
  },
  dbSafety: {
    label: "Discover Boating: The Ultimate Watersports Safety Guide (2023)",
    url: "https://www.discoverboating.com/resources/ten-tips-for-safety-in-boating-watersports",
    note: "Drive types for surfing; engine off before anyone gears up or re-boards.",
  },
  uscgCo: {
    label: "U.S. Coast Guard Boating Safety: Carbon Monoxide",
    url: "https://uscgboating.org/recreational-boaters/carbon-monoxide-protect.php",
    note: "Never sit, teak surf or hang on the swim platform while engines run.",
  },
  cdcCo: {
    label: "CDC/NIOSH: Carbon Monoxide Dangers in Boating (archived)",
    url: "https://archive.cdc.gov/www_cdc_gov/niosh/topics/coboating/olddefault.html",
    note: "CO builds up near exhaust; dangerous levels within seconds.",
  },
  cfr175: {
    label: "33 CFR Part 175 (federal life jacket rules)",
    url: "https://www.ecfr.gov/current/title-33/chapter-I/subchapter-S/part-175",
    note: "Children under 13 wear a life jacket underway; state age rules take precedence.",
  },
  cfr183: {
    label: "33 CFR Part 183 (capacity marking)",
    url: "https://www.ecfr.gov/current/title-33/chapter-I/subchapter-S/part-183",
    note: "The federal capacity plate rule covers monohulls under 20 ft.",
  },
  utahPfd: {
    label: "Utah Admin. Code R650-215-6: Required Wearing of PFDs",
    url: "https://www.law.cornell.edu/regulations/utah/Utah-Admin-Code-R650-215-6",
    note: "Passengers 12 and under wear a PFD at all times aboard; inflatables don't count.",
  },
  utahTow: {
    label: "Utah Admin. Code R650-224: Towed Devices",
    url: "https://www.law.cornell.edu/regulations/utah/natural-resources/title-R650/rule-R650-224",
    note: "Orange flag ≥12 in, towed rider wears a non-inflatable PFD, no idling with anyone on the swim platform.",
  },
  utahNav: {
    label: "Utah Code 73-18-15.1: Vessel navigation and steering laws",
    url: "https://le.utah.gov/xcode/Title73/Chapter18/73-18-S15.1.html",
    note: "Observer at least 8 years old; no towing sunset to sunrise; wakeless speed within 150 ft.",
  },
  axisPerfect: {
    label: "Axis Wake: How to Set the Perfect Wave on an Axis (2025)",
    url: "https://www.axiswake.com/blog/how-set-perfect-wave-axis-boat-without-prior-experience",
    note: "10.8–11.2 mph; one change at a time; factory ballast bags only.",
  },
  axisDial: {
    label: "Axis Wake: How to Dial In Your Axis Settings (2025)",
    url: "https://www.axiswake.com/blog/how-dial-your-axis-settings-perfect-wake-every-time",
    note: "Washed-out wave fixes; Surf Gates deploy 9–15 mph.",
  },
  malibuGate: {
    label: "Malibu Boats: Getting the Most Out of Surf Gate (2024)",
    url: "https://www.malibuboats.com/blog/how-get-most-out-malibus-surf-gater-technology",
    note: "9–12 mph start; lower wedge settings for a long, mellow beginner wave.",
  },
  malibuWave: {
    label: "Malibu Boats: How to Make the Perfect Wake or Wave",
    url: "https://www.malibuboats.com/blog/how-make-perfect-wake-or-wave-behind-your-malibu",
    note: "Too steep: weight forward or out of the back.",
  },
  mastercraftWeight: {
    label: "MasterCraft: Weight Limits & Distribution",
    url: "https://www.mastercraft.com/knowledge-center/weight-limits-distribution/",
    note: "Maximum capacity includes ballast, gear and people.",
  },
  mastercraftSurf: {
    label: "MasterCraft: GEN2 Surf System",
    url: "https://www.mastercraft.com/knowledge-center/gen2-surf-system",
    note: "SURF LEFT deploys the starboard wake-shaping device.",
  },
  boatingMag: {
    label: "Boating Magazine: Tips for Shaping the Perfect Wake (2024)",
    url: "https://boatingmag.com/water-sports/tips-for-shaping-the-perfect-wake/",
    note: "Speed changes under 1 mph matter; bow weight lengthens the wave; level the boat.",
  },
  wbmRope: {
    label: "Wakeboarding Magazine: Wakeboard Rope Versus Wakesurf Rope (2025)",
    url: "https://www.wakeboardingmag.com/gear/wakeboard-rope-versus-wakesurf-rope/",
    note: "Wakesurf ropes are typically 20–25 ft.",
  },
} as const satisfies Record<string, WakeSource>;

export type WakeSourceId = keyof typeof WAKESURF_SOURCES;

// ─── Inputs ──────────────────────────────────────────────────────────────────

export type Drive = "v-drive" | "direct-drive" | "forward-drive-sterndrive" | "jet" | "sterndrive" | "outboard" | "unsure";
export type Level = "first-time" | "rope" | "ropeless";
export type AgeGroup = "kid" | "teen" | "adult";
export type Side = "left" | "right";
export type SurfSystem = "none" | "yes" | "unsure";
export type BoardStyle = "surf" | "skim" | "hybrid";

export interface WakeInput {
  drive: Drive;
  riderWeightLb: number;
  level: Level;
  ageGroup: AgeGroup;
  side: Side;
  surfSystem: SurfSystem;
  /** Factory ballast capacity in lb (optional). */
  ballastCapacityLb?: number;
  passengers?: number;
}

export const DRIVE_LABELS: Record<Drive, string> = {
  "v-drive": "V-drive inboard",
  "direct-drive": "Direct-drive (forward-drive) inboard",
  "forward-drive-sterndrive": "Sterndrive with forward-facing props (e.g. Forward Drive)",
  jet: "Jet boat",
  sterndrive: "Traditional sterndrive (I/O)",
  outboard: "Outboard",
  unsure: "Not sure",
};

// ─── Safety gate ─────────────────────────────────────────────────────────────

export type DriveVerdict = "ok" | "caution" | "stop" | "unknown";

export function driveVerdict(drive: Drive): { verdict: DriveVerdict; text: string; sources: WakeSourceId[] } {
  switch (drive) {
    case "v-drive":
    case "direct-drive":
      return {
        verdict: "ok",
        text: "Inboard with the prop under the hull: this is the kind of boat every source says to surf behind.",
        sources: ["evoSetup", "dbSafety"],
      };
    case "forward-drive-sterndrive":
    case "jet":
      return {
        verdict: "caution",
        text: "Sources disagree. Discover Boating lists jet boats and sterndrives with forward-mounted props as OK for surfing; evo says inboard direct-drive or V-drive only. Check that your boat's manufacturer sells it as a surf boat before you try.",
        sources: ["dbSafety", "dbTips", "evoSetup"],
      };
    case "sterndrive":
    case "outboard":
      return {
        verdict: "stop",
        text: "Don't wakesurf behind this boat. Wakesurfers ride a few feet from the transom, and on a traditional sterndrive or an outboard the propeller sits right there: evo warns it \"can lead to serious injury or even death\", and Discover Boating says these boats \"should never be used for surfing\".",
        sources: ["evoSetup", "dbSafety"],
      };
    case "unsure":
      return {
        verdict: "unknown",
        text: "Look at the back of the boat. If there's an engine leg or outboard motor hanging off the transom with the prop behind the boat, don't surf behind it. If the prop is under the hull (an inboard), you're good. Pick your drive type to see a setup.",
        sources: ["evoSetup", "dbSafety"],
      };
  }
}

// ─── Board ───────────────────────────────────────────────────────────────────

/** evo general chart. Lengths in inches; null max = open-ended. Weight bands overlap as printed. */
const EVO_WAKE_BOARD: { minLb: number; maxLb: number; surf: [number, number | null]; skim: [number, number | null]; hybrid: [number, number | null] }[] = [
  { minLb: 0, maxLb: 110, surf: [0, 48], skim: [0, 48], hybrid: [0, 48] },
  { minLb: 100, maxLb: 170, surf: [48, 56], skim: [48, 52], hybrid: [45, 56] },
  { minLb: 150, maxLb: 200, surf: [56, 60], skim: [52, 58], hybrid: [56, 63] },
  { minLb: 190, maxLb: Number.POSITIVE_INFINITY, surf: [60, null], skim: [58, null], hybrid: [60, null] },
];

export interface BoardAdvice {
  style: BoardStyle;
  /** Inches; min 0 means "up to". */
  range: { min: number; max: number | null };
  notes: string[];
}

export function wakeBoardSize(weightLb: number, style: BoardStyle, opts: { beginner?: boolean; smallWave?: boolean } = {}): BoardAdvice {
  const rows = EVO_WAKE_BOARD.filter((r) => weightLb >= r.minLb && weightLb <= r.maxLb);
  const picked = rows.length ? rows : [EVO_WAKE_BOARD[EVO_WAKE_BOARD.length - 1]];
  const min = Math.min(...picked.map((r) => r[style][0]));
  const maxes = picked.map((r) => r[style][1]);
  const max = maxes.includes(null) ? null : Math.max(...(maxes as number[]));
  const notes: string[] = [];
  if (opts.beginner) notes.push("Learning? Bigger boards move more slowly and are easier to learn on; a surf shape with lots of surface area is the usual first board.");
  if (opts.smallWave) notes.push("Smaller wave behind your boat? Go toward the bigger end of the range.");
  if (style === "skim") notes.push("Skim boards ride best about 1.5 mph slower than surf-style boards.");
  return { style, range: { min, max }, notes };
}

/** 56 → 4'8" */
export function feetInches(inches: number): string {
  const ft = Math.floor(inches / 12);
  const inch = Math.round(inches - ft * 12);
  return inch === 0 ? `${ft}'` : `${ft}'${inch}"`;
}

export function formatBoardRange(r: { min: number; max: number | null }): string {
  if (r.min === 0 && r.max !== null) return `up to ${feetInches(r.max)}`;
  if (r.max === null) return `${feetInches(r.min)}+`;
  return `${feetInches(r.min)}–${feetInches(r.max)}`;
}

// ─── Setup ───────────────────────────────────────────────────────────────────

/** Relative ballast level for one zone of the boat. No source gives percentages. */
export type BallastLevel = "most" | "some" | "light" | "per-preset";

export interface Setup {
  side: Side;
  sideName: "port (left)" | "starboard (right)";
  /** Rear surf-side, front surf-side, rear opposite, front opposite. */
  ballast: { zone: string; level: BallastLevel }[];
  ballastText: string[];
  surfSystemText: string;
  speed: { startMph: [number, number]; spanMph: [number, number]; text: string };
  rope: { ft: [number, number]; text: string };
  board: BoardAdvice;
  kidNotes: string[];
  capacityText: string;
}

export function surfSideName(side: Side): Setup["sideName"] {
  return side === "left" ? "port (left)" : "starboard (right)";
}

/** Regular (left foot forward) riders surf port; goofy surf starboard (Discover Boating). */
export function sideForStance(stance: "regular" | "goofy"): Side {
  return stance === "regular" ? "left" : "right";
}

export function buildSetup(input: WakeInput): Setup {
  const sideName = surfSideName(input.side);
  const usePreset = input.surfSystem === "yes";

  const ballast: Setup["ballast"] = usePreset
    ? [
        { zone: "Rear, surf side", level: "per-preset" },
        { zone: "Front, surf side", level: "per-preset" },
        { zone: "Rear, other side", level: "per-preset" },
        { zone: "Front, other side", level: "per-preset" },
      ]
    : [
        { zone: "Rear, surf side", level: "most" },
        { zone: "Front, surf side", level: "some" },
        { zone: "Rear, other side", level: "light" },
        { zone: "Front, other side", level: "light" },
      ];

  const ballastText = usePreset
    ? [
        "Start from your boat's surf preset for the " + sideName + " side. Your boat's surf presets come first: manufacturers disagree on side-loading (one Axis article says to load the side opposite the wave on gate boats, Malibu says Surf Gate needs no weight moved), so don't override the preset with a generic rule.",
        "For a bigger wave, more ballast helps (Malibu, Axis), but use only your factory ballast bags (Axis).",
      ]
    : [
        `Put the most ballast in the back corner on the ${sideName} side, next to the engine, with smaller amounts toward the front on the same side (evo).`,
        "Keep the rub rail above the water, then experiment from there (evo).",
        "Move passengers to the surf side: it's the easiest way to shift weight and clean up the wave (evo).",
      ];

  const surfSystemText =
    input.surfSystem === "yes"
      ? "Surf systems shape the wave by deflecting water on the side opposite the wave: on MasterCraft, SURF LEFT deploys the starboard device; on Axis, surf left means the gates go right. Axis notes its Surf Gates only deploy between 9 and 15 mph."
      : input.surfSystem === "none"
        ? "No surf system? A stick-on wake shaper (velcro or suction cup) is the easiest upgrade, and it switches sides easily for a left or right wave (evo)."
        : "Not sure if you have a surf system? Look for \"Surf Gate\", \"surf tabs\" or \"wake-shaping devices\" in your manual or on the dash. If you have one, use its preset for your side.";

  const isNew = input.level === "first-time" || input.ageGroup === "kid";
  const speed: Setup["speed"] = {
    startMph: [10, 11],
    spanMph: [9, 12],
    text: isNew
      ? "Start around 10 mph and pull up slowly: accelerate even slower than you would for a wakeboarder (evo). Most sources land between 9 and 12 mph; Discover Boating goes up to 14."
      : "Start around 10–11 mph. Most sources land between 9 and 12 mph (Axis likes 10.8–11.2); Discover Boating goes up to 14. Adjust in small steps: under 1 mph changes the wave (Boating Magazine).",
  };

  const rope: Setup["rope"] = {
    ft: [20, 25],
    text: "Use a dedicated wakesurf rope: typically 20–25 ft, thicker and shorter than a wakeboard rope, with a small handle that's less likely to tangle in a fall.",
  };

  const board = wakeBoardSize(input.riderWeightLb, "surf", { beginner: input.level === "first-time" });

  const kidNotes: string[] =
    input.ageGroup === "kid" || input.ageGroup === "teen"
      ? [
          "Life jacket: federal rules require children under 13 to wear one while the boat is underway; Utah requires everyone 12 and under to wear one at all times aboard (except inside a cabin on boats 19 ft or longer). The rider being towed must wear one too, and in Utah inflatables don't count.",
          "Smaller, cleaner wave: aim for a thigh-high wave with a clean face and no whitewater (evo); lower wedge settings make a long, mellow beginner wave (Malibu); lighter riders often prefer slightly less ballast (Axis).",
          "Helmets are worth considering, especially for kids (evo).",
          "No source we found gives a kid-specific speed or ballast number, so start at the low end and let the rider tell you.",
        ]
      : [];

  const capacityText = input.ballastCapacityLb
    ? `Your factory ballast is ${input.ballastCapacityLb.toLocaleString()} lb. Your boat's maximum capacity counts ballast, gear and every person aboard (MasterCraft), so with ${
        input.passengers ? `${input.passengers} people` : "a full crew"
      } you may not be able to fill every tank. Use only factory ballast bags: heavier aftermarket bags can exceed capacity (Axis).`
    : "Your boat's maximum capacity counts ballast, gear and every person aboard (MasterCraft), so a full crew may mean less ballast. Use only factory ballast bags (Axis).";

  return { side: input.side, sideName, ballast, ballastText, surfSystemText, speed, rope, board, kidNotes, capacityText };
}

// ─── Fix my wave ─────────────────────────────────────────────────────────────

export type WaveProblem = "washy" | "short" | "small" | "no-push" | "too-steep";

export const WAVE_FIXES: Record<WaveProblem, { label: string; steps: { text: string; source: WakeSourceId }[] }> = {
  washy: {
    label: "Washy / washed out",
    steps: [
      { text: "Make the ballast lopsided toward the surf side, check the gates or tabs actually deployed, and hold 10–12 mph.", source: "axisDial" },
      { text: "Move passengers to the surf side.", source: "evoSetup" },
      { text: "Drive a straight line: wandering makes the wave inconsistent.", source: "boatingMag" },
    ],
  },
  short: {
    label: "Too short",
    steps: [
      { text: "Move ballast and people toward the middle and bow: it sets the hull deeper and lengthens the wave.", source: "boatingMag" },
      { text: "Speed up a little for a longer, mellower wave.", source: "axisPerfect" },
      { text: "Use a lower wedge setting for a longer wave.", source: "axisPerfect" },
    ],
  },
  small: {
    label: "Too small",
    steps: [
      { text: "Add ballast and deploy the wedge for a taller, longer wave.", source: "malibuGate" },
      { text: "Heavier riders and fuller boats generally need more ballast for a bigger, punchier wave.", source: "axisPerfect" },
    ],
  },
  "no-push": {
    label: "No push",
    steps: [
      { text: "Add ballast weight in the stern.", source: "dbTips" },
      { text: "Slow down a little for a steeper wave.", source: "axisPerfect" },
      { text: "Use a higher wedge setting for a shorter, steeper wave.", source: "axisPerfect" },
    ],
  },
  "too-steep": {
    label: "Pushing too hard / too steep",
    steps: [
      { text: "Put more weight in the front or take weight out of the back.", source: "malibuWave" },
      { text: "Add ballast to the front.", source: "dbTips" },
      { text: "Speed up a little, or use a lower wedge setting, for a longer, mellower wave.", source: "axisPerfect" },
    ],
  },
};

export const ONE_CHANGE_RULE = {
  text: "Make one change at a time, give it a pass, and let your surfer be the judge. Speed changes of less than 1 mph make a real difference.",
  sources: ["axisPerfect", "boatingMag"] as WakeSourceId[],
};

// ─── Share-link params ───────────────────────────────────────────────────────

const DRIVE_CODES: Record<string, Drive> = {
  vd: "v-drive", dd: "direct-drive", fd: "forward-drive-sterndrive", jet: "jet", sd: "sterndrive", ob: "outboard", ns: "unsure",
};
const DRIVE_TO_CODE = Object.fromEntries(Object.entries(DRIVE_CODES).map(([k, v]) => [v, k])) as Record<Drive, string>;
const LEVELS: Level[] = ["first-time", "rope", "ropeless"];
const AGES: AgeGroup[] = ["kid", "teen", "adult"];

export const DEFAULT_WAKE_INPUT: WakeInput = {
  drive: "v-drive",
  riderWeightLb: 150,
  level: "first-time",
  ageGroup: "adult",
  side: "left",
  surfSystem: "unsure",
};

function clampInt(raw: string | null | undefined, min: number, max: number): number | undefined {
  if (raw === null || raw === undefined || raw === "") return undefined;
  const n = Math.round(Number(raw));
  if (!Number.isFinite(n)) return undefined;
  return Math.min(max, Math.max(min, n));
}

type ParamSource = { get(key: string): string | null };

/** Validates and clamps share-link params; anything invalid falls back to the default. */
export function parseWakeParams(params: ParamSource): WakeInput {
  const drive = DRIVE_CODES[params.get("drive") ?? ""] ?? DEFAULT_WAKE_INPUT.drive;
  const level = (LEVELS as string[]).includes(params.get("lvl") ?? "") ? (params.get("lvl") as Level) : DEFAULT_WAKE_INPUT.level;
  const ageGroup = (AGES as string[]).includes(params.get("age") ?? "") ? (params.get("age") as AgeGroup) : DEFAULT_WAKE_INPUT.ageGroup;
  const side: Side = params.get("side") === "R" ? "right" : params.get("side") === "L" ? "left" : DEFAULT_WAKE_INPUT.side;
  const sysRaw = params.get("sys");
  const surfSystem: SurfSystem = sysRaw === "yes" || sysRaw === "none" || sysRaw === "unsure" ? sysRaw : DEFAULT_WAKE_INPUT.surfSystem;
  return {
    drive,
    riderWeightLb: clampInt(params.get("w"), 30, 350) ?? DEFAULT_WAKE_INPUT.riderWeightLb,
    level,
    ageGroup,
    side,
    surfSystem,
    ballastCapacityLb: clampInt(params.get("cap"), 100, 10000),
    passengers: clampInt(params.get("pax"), 1, 30),
  };
}

export function wakeParams(input: WakeInput): URLSearchParams {
  const p = new URLSearchParams({
    drive: DRIVE_TO_CODE[input.drive],
    w: String(Math.round(input.riderWeightLb)),
    lvl: input.level,
    age: input.ageGroup,
    side: input.side === "left" ? "L" : "R",
    sys: input.surfSystem,
  });
  if (input.ballastCapacityLb) p.set("cap", String(Math.round(input.ballastCapacityLb)));
  if (input.passengers) p.set("pax", String(Math.round(input.passengers)));
  return p;
}
