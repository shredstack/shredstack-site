/**
 * Every HYROX division's race standards: the data behind the HYROX Division Standards tool.
 *
 * Every number here is transcribed from an official rulebook (DIVISION_SOURCES) and checked
 * by scripts/check-hyrox-divisions.mjs. Sled weights INCLUDE the sled unless marked
 * "plain sled". If a rulebook changes, change it here and in the check script.
 *
 * - Singles, Doubles, Relay, Adaptive: season 26/27 rulebooks.
 * - Youngstars: the 25/26 rulebook (March 2026), the latest published at the time of writing.
 *
 * Divisions we deliberately don't list: Elite 15 (an invitational wave of the fastest Pro
 * racers, mentioned on the Pro pages), and Corporate Relay / Company Challenge (not in any
 * rulebook we could find).
 */
import { LOADS } from "./standards";
import type { StationId } from "./model";

export const DIVISION_SOURCES = {
  singles: {
    label: "HYROX Rulebook, Singles, season 26/27",
    url: "https://maintain.hyrox.com/rulebooks/HYROX_RulebookSingles_EN.pdf",
    note: "Women, Women Pro, Men, Men Pro: distances, loads, wall ball targets, movement standards and penalties.",
  },
  doubles: {
    label: "HYROX Rulebook, Doubles, season 26/27",
    url: "https://maintain.hyrox.com/rulebooks/HYROX_RulebookDoubles_EN.pdf",
    note: "Five doubles divisions (no Mixed Pro); run every 1 km together; split station work any way you like.",
  },
  relay: {
    label: "HYROX Rulebook, Team Relay, season 26/27",
    url: "https://maintain.hyrox.com/rulebooks/HYROX_RulebookRelay_EN.pdf",
    note: "Teams of 4; each member runs 2 × 1 km and does 2 stations; Women and Men loads; Under 40 / 40+ by average age.",
  },
  adaptive: {
    label: "HYROX Rulebook, Adaptive, season 26/27",
    url: "https://maintain.hyrox.com/rulebooks/HYROX_RulebookAdaptive_EN.pdf",
    note: "13 adaptive divisions: run/push distances, station distances, loads, targets and movement adaptations.",
  },
  youngstars: {
    label: "HYROX Youngstars Rulebook, season 25/26 (March 2026)",
    url: "https://hyrox.com/wp-content/uploads/2026/03/25_26_HYROX_RulebookYoungstar_EN_04032026.pdf",
    note: "Ages 8-9 to 14-15: lap-based runs, station distances, loads and kid-specific movements.",
  },
  results: {
    label: "HYROX official results (results.hyrox.com)",
    url: "https://results.hyrox.com/",
    note: "Finish and split times behind the field stats, collected by my ShredTrack app's results scraper.",
  },
  boxLife: {
    label: "Box Life Magazine: 700,000 HYROX Results Analysed (Sept 2026)",
    url: "https://boxlifemagazine.com/700000-hyrox-results-analysed-here-is-exactly-where-your-finish-time-actually-ranks/",
    note: "Independent median finish times, used to sanity-check ours.",
  },
} as const;

export type DivisionSourceId = keyof typeof DIVISION_SOURCES;
export type DivisionGroupId = "singles" | "doubles" | "relay" | "adaptive" | "youngstars";
export type Sex = "women" | "men";
export type BySex<T> = { women: T; men: T };

export interface Load {
  kg: number;
  /** 2 = a pair (farmers carry "2 × 16 kg"), 1 = a single kettlebell. Omit for sleds/bags/balls. */
  count?: 1 | 2;
  /** "incl. sled" | "plain sled" */
  note?: string;
}

export interface StationSpec {
  /** Which of the 8 race slots this is (lines up with the field stats). */
  id: StationId;
  /** Display name; differs from the adult name for some Youngstars stations. */
  name: string;
  distanceM?: number;
  /** Sled lanes, e.g. "4 × 12.5 m". */
  lanes?: string;
  reps?: number;
  /** One load for the division, or by sex (Mixed Relay, Adaptive women/men differ per row). */
  load?: Load | BySex<Load>;
  /** Wall ball target height in meters; by sex when a mixed team throws to two targets. */
  targetM?: number | BySex<number>;
  /** Short movement note shown under the spec (e.g. "squats only, no throw"). */
  detail?: string;
  /** Approved adaptations (Adaptive). */
  adaptations?: string[];
}

export type FlowStep = { kind: "run"; label: string; distance: string } | { kind: "station"; index: number };

export interface Division {
  key: string;
  slug: string;
  group: DivisionGroupId;
  /** Picker row 1 (e.g. "Open", "Pro", "Lower Limb Major", "8-9"). */
  variant: string;
  /** Picker row 2. */
  sexLabel: "Women" | "Men" | "Mixed" | "Girls" | "Boys";
  name: string;
  athletes: 1 | 2 | 4;
  season: "26/27" | "25/26";
  source: DivisionSourceId;
  /** One line: the race format. */
  format: string;
  /** Who races it (team composition, classification, age). */
  who: string;
  /** Total running/pushing, e.g. "8 km" or "3 laps (200–275 m each)". */
  totalRun: string;
  stations: StationSpec[];
  flow: FlowStep[];
  /** Division-specific guidelines; shown above the shared ones for the group. */
  rules: string[];
  /** Key into HYROX_DIVISION_STATS.pools; absent = no reliable stats. */
  statsPool?: string;
  /** Why there are no stats, or how to read them. */
  statsNote?: string;
}

// ── Builders ────────────────────────────────────────────────────────────────

type LoadSet = { sledPushKg: number; sledPullKg: number; farmersKgEach: number; sandbagKg: number; wallBallKg: number };

const sled = (kg: number): Load => ({ kg, note: "incl. sled" });

/** The standard adult race: identical distances everywhere, loads by division. */
function adultStations(loads: LoadSet | BySex<LoadSet>, targetM: number | BySex<number>): StationSpec[] {
  const pick = <T,>(f: (l: LoadSet) => T): T | BySex<T> =>
    "women" in loads ? { women: f(loads.women), men: f(loads.men) } : f(loads);
  const asLoad = (f: (l: LoadSet) => Load) => pick(f) as Load | BySex<Load>;
  return [
    { id: "skierg", name: "SkiErg", distanceM: 1000 },
    { id: "sled_push", name: "Sled Push", distanceM: 50, lanes: "4 × 12.5 m", load: asLoad((l) => sled(l.sledPushKg)) },
    { id: "sled_pull", name: "Sled Pull", distanceM: 50, lanes: "4 × 12.5 m", load: asLoad((l) => sled(l.sledPullKg)) },
    { id: "burpee_broad_jump", name: "Burpee Broad Jumps", distanceM: 80 },
    { id: "rowing", name: "Row", distanceM: 1000 },
    { id: "farmers_carry", name: "Farmers Carry", distanceM: 200, load: asLoad((l) => ({ kg: l.farmersKgEach, count: 2 })) },
    { id: "sandbag_lunges", name: "Sandbag Lunges", distanceM: 100, load: asLoad((l) => ({ kg: l.sandbagKg })) },
    { id: "wall_balls", name: "Wall Balls", reps: 100, load: asLoad((l) => ({ kg: l.wallBallKg })), targetM },
  ];
}

const ADULT_FLOW: FlowStep[] = Array.from({ length: 8 }, (_, i) => [
  { kind: "run" as const, label: `Run ${i + 1}`, distance: "1 km" },
  { kind: "station" as const, index: i },
]).flat();

const lapFlow = (lapLabel: string, verb: "Run" | "Push" = "Run"): FlowStep[] =>
  Array.from({ length: 8 }, (_, i) => [
    { kind: "run" as const, label: `${verb} ${i + 1}`, distance: lapLabel },
    { kind: "station" as const, index: i },
  ]).flat();

const TARGETS: BySex<number> = { women: 2.7, men: 3.0 };

// ── Singles ─────────────────────────────────────────────────────────────────

const SINGLES_FORMAT = "8 × (1 km run + 1 station), solo";

const proNote =
  "Elite 15 is a separate invitational wave of the season's fastest Pro racers; it uses Pro standards and is where the World Champion of Fitness Racing is crowned.";
const sixtyNote =
  "Racers 60+ can race Pro at regular events, but qualify for the World Championships through Open only and race Open loads there.";

const singles: Division[] = [
  {
    key: "women_open", slug: "women-open", group: "singles", variant: "Open", sexLabel: "Women", name: "Women Open",
    athletes: 1, season: "26/27", source: "singles", format: SINGLES_FORMAT, who: "One woman, age 16+.",
    totalRun: "8 km", stations: adultStations(LOADS.light, TARGETS.women), flow: ADULT_FLOW,
    rules: ["Wall balls go to the 2.70 m target."], statsPool: "women_open",
  },
  {
    key: "men_open", slug: "men-open", group: "singles", variant: "Open", sexLabel: "Men", name: "Men Open",
    athletes: 1, season: "26/27", source: "singles", format: SINGLES_FORMAT, who: "One man, age 16+.",
    totalRun: "8 km", stations: adultStations(LOADS.mid, TARGETS.men), flow: ADULT_FLOW,
    rules: ["Wall balls go to the 3.00 m target."], statsPool: "men_open",
  },
  {
    key: "women_pro", slug: "women-pro", group: "singles", variant: "Pro", sexLabel: "Women", name: "Women Pro",
    athletes: 1, season: "26/27", source: "singles", format: SINGLES_FORMAT, who: "One woman, age 16+.",
    totalRun: "8 km", stations: adultStations(LOADS.mid, TARGETS.women), flow: ADULT_FLOW,
    rules: ["Women Pro uses the same loads as Men Open, but wall balls still go to the 2.70 m target.", proNote, sixtyNote],
    statsPool: "women_pro",
  },
  {
    key: "men_pro", slug: "men-pro", group: "singles", variant: "Pro", sexLabel: "Men", name: "Men Pro",
    athletes: 1, season: "26/27", source: "singles", format: SINGLES_FORMAT, who: "One man, age 16+.",
    totalRun: "8 km", stations: adultStations(LOADS.heavy, TARGETS.men), flow: ADULT_FLOW,
    rules: ["Wall balls go to the 3.00 m target.", proNote, sixtyNote], statsPool: "men_pro",
  },
];

// ── Doubles ─────────────────────────────────────────────────────────────────

const DOUBLES_FORMAT = "8 × (1 km run together + 1 station split between partners)";
const DOUBLES_OPEN_NOTE =
  "Stats pool all Open doubles teams (Women, Men and Mixed): the results data doesn't separate them.";

const doubles: Division[] = [
  {
    key: "doubles_women", slug: "doubles-women", group: "doubles", variant: "Open", sexLabel: "Women", name: "Doubles Women",
    athletes: 2, season: "26/27", source: "doubles", format: DOUBLES_FORMAT, who: "Two women.",
    totalRun: "8 km, run together", stations: adultStations(LOADS.light, TARGETS.women), flow: ADULT_FLOW,
    rules: ["Same loads as Women Open singles; both partners throw to the 2.70 m target."],
    statsPool: "doubles_open_all", statsNote: DOUBLES_OPEN_NOTE,
  },
  {
    key: "doubles_men", slug: "doubles-men", group: "doubles", variant: "Open", sexLabel: "Men", name: "Doubles Men",
    athletes: 2, season: "26/27", source: "doubles", format: DOUBLES_FORMAT, who: "Two men.",
    totalRun: "8 km, run together", stations: adultStations(LOADS.mid, TARGETS.men), flow: ADULT_FLOW,
    rules: ["Same loads as Men Open singles; both partners throw to the 3.00 m target."],
    statsPool: "doubles_open_all", statsNote: DOUBLES_OPEN_NOTE,
  },
  {
    key: "doubles_mixed", slug: "doubles-mixed", group: "doubles", variant: "Open", sexLabel: "Mixed", name: "Doubles Mixed",
    athletes: 2, season: "26/27", source: "doubles", format: DOUBLES_FORMAT, who: "One woman and one man.",
    totalRun: "8 km, run together", stations: adultStations(LOADS.mid, TARGETS), flow: ADULT_FLOW,
    rules: [
      "Both partners use Men Open loads, including the woman (a 6 kg wall ball, 2 × 24 kg kettlebells, 152 kg sled push).",
      "Each partner throws to their own target: 2.70 m for the woman, 3.00 m for the man.",
      "There is no Mixed Pro doubles division.",
    ],
    statsPool: "doubles_open_all", statsNote: DOUBLES_OPEN_NOTE,
  },
  {
    key: "doubles_women_pro", slug: "doubles-women-pro", group: "doubles", variant: "Pro", sexLabel: "Women", name: "Doubles Women Pro",
    athletes: 2, season: "26/27", source: "doubles", format: DOUBLES_FORMAT, who: "Two women.",
    totalRun: "8 km, run together", stations: adultStations(LOADS.mid, TARGETS.women), flow: ADULT_FLOW,
    rules: ["Same loads as Women Pro singles (= Men Open loads); both partners throw to the 2.70 m target.", "Doubles teams 60+ qualify for Worlds through Open doubles only."],
    statsPool: "doubles_pro_all", statsNote: "Stats pool Women Pro and Men Pro doubles teams: the results data doesn't separate them.",
  },
  {
    key: "doubles_men_pro", slug: "doubles-men-pro", group: "doubles", variant: "Pro", sexLabel: "Men", name: "Doubles Men Pro",
    athletes: 2, season: "26/27", source: "doubles", format: DOUBLES_FORMAT, who: "Two men.",
    totalRun: "8 km, run together", stations: adultStations(LOADS.heavy, TARGETS.men), flow: ADULT_FLOW,
    rules: ["Same loads as Men Pro singles; both partners throw to the 3.00 m target.", "Doubles teams 60+ qualify for Worlds through Open doubles only."],
    statsPool: "doubles_pro_all", statsNote: "Stats pool Women Pro and Men Pro doubles teams: the results data doesn't separate them.",
  },
];

// ── Team Relay ──────────────────────────────────────────────────────────────

const RELAY_FORMAT = "8 × (1 km run + 1 station); each of 4 members runs 2 × 1 km and does 2 stations";
const RELAY_NOTE = "Stats pool all relay teams (Women, Men and Mixed): the results data doesn't separate them.";

const relay: Division[] = [
  {
    key: "relay_women", slug: "relay-women", group: "relay", variant: "Team Relay", sexLabel: "Women", name: "Team Relay Women",
    athletes: 4, season: "26/27", source: "relay", format: RELAY_FORMAT, who: "Four women.",
    totalRun: "8 km, 2 km each", stations: adultStations(LOADS.light, TARGETS.women), flow: ADULT_FLOW,
    rules: ["Women's loads, same as Women Open singles."], statsPool: "relay_all", statsNote: RELAY_NOTE,
  },
  {
    key: "relay_men", slug: "relay-men", group: "relay", variant: "Team Relay", sexLabel: "Men", name: "Team Relay Men",
    athletes: 4, season: "26/27", source: "relay", format: RELAY_FORMAT, who: "Four men.",
    totalRun: "8 km, 2 km each", stations: adultStations(LOADS.mid, TARGETS.men), flow: ADULT_FLOW,
    rules: ["Men's loads, same as Men Open singles."], statsPool: "relay_all", statsNote: RELAY_NOTE,
  },
  {
    key: "relay_mixed", slug: "relay-mixed", group: "relay", variant: "Team Relay", sexLabel: "Mixed", name: "Team Relay Mixed",
    athletes: 4, season: "26/27", source: "relay", format: RELAY_FORMAT, who: "Two women and two men.",
    totalRun: "8 km, 2 km each", stations: adultStations({ women: LOADS.light, men: LOADS.mid }, TARGETS), flow: ADULT_FLOW,
    rules: [
      "Unlike Mixed Doubles, each relay member uses their own loads: the relay rulebook only lists Women and Men weights, so a woman doing the sled push pushes 102 kg and a man pushes 152 kg.",
      "Plan who takes which station with the loads in mind.",
    ],
    statsPool: "relay_all", statsNote: RELAY_NOTE,
  },
];

// ── Adaptive ────────────────────────────────────────────────────────────────
// Every row: Adaptive rulebook 26/27 §8.3 (run/push) and §9.1–9.8 (stations), [F/M] columns.

type AdaptiveClass = {
  id: string;
  name: string;
  who: string;
  /** §8.3: "full" = 1 km per segment, or laps per segment. */
  run: "full" | "1 lap" | "2 laps";
  seated?: boolean;
  skiRowM: number;
  push: { lanes: 2 | 4 | BySex<2 | 4>; women: Load; men: Load };
  pull: { lanes: 2 | 4 | BySex<2 | 4>; women: Load; men: Load };
  bbj: { distanceM: number; adaptation?: string };
  farmers: { distanceM: number; count: 1 | 2; women: number; men: number };
  lunges: { distanceM: number; women: number; men: number };
  wallBalls: { reps: number; women: number; men: number; target: "standard" | "low"; squatOption?: boolean };
  extra?: string[];
};

const plain = (kg: number): Load => ({ kg, note: "plain sled" });
const BBJ_MINOR =
  "If you use crutches or can't jump: 2 in-place burpees or walkouts, then 4 crutch swings (swing-to or swing-through) or 4 steps without crutches, repeated for 80 m.";
const BBJ_MAJOR =
  "If you use crutches or can't jump: 40 m of 2 in-place burpees or walkouts, then 4 steps with crutches (2-, 3- or 4-point gait) or 4 steps without crutches.";
const SEATED_LUNGE =
  "Seated: start with the sandbag on your lap, lower it to one side until it touches the floor, return it to your lap, then 2 grid-length pushes; alternate sides for 50 m.";
const SEATED_WB = "Seated: the ball starts on your lap and must touch your lap between reps; feet stay on the footplate.";
const SEATED_SLED_PUSH = "Seated: the sled is strapped to your chair and you drag its front over the line (bring your own straps and tell staff at registration).";
const SEATED_SLED_PULL = "Seated: the front of the sled must pass the 12.5 m mark while you stay in the racer's box.";
const SEATED_FARMERS = "Seated: one kettlebell on your lap with one hand on it at all times; push with the other hand (HYROX provides a lap mat).";
const SEATED_ROW = "Seated: the rower is separated so you can row from your chair; ask staff if you need weights to stop the chair moving.";
const CRUTCH_FARMERS = "Single-arm or crutch users carry one kettlebell; you may carry two if you're able.";
const CRUTCH_LUNGE = "If you can't bend your knees independently (e.g. crutch users): walk with the sandbag on your shoulders.";
const PLYO_BOX = "A 60 cm plyo box is provided for stability during the squat.";

const ADAPTIVE_CLASSES: AdaptiveClass[] = [
  {
    id: "lower-limb-major", name: "Lower Limb Major",
    who: "High-impact impairment of one or both legs, e.g. above-knee amputation or severe joint fusion.",
    run: "full", skiRowM: 1000,
    push: { lanes: 2, women: sled(77), men: sled(102) },
    pull: { lanes: 2, women: sled(53), men: sled(78) },
    bbj: { distanceM: 80, adaptation: BBJ_MAJOR },
    farmers: { distanceM: 200, count: 2, women: 12, men: 16 },
    lunges: { distanceM: 100, women: 5, men: 10 },
    wallBalls: { reps: 100, women: 2, men: 4, target: "standard" },
    extra: ["You may do the sled pull seated.", PLYO_BOX],
  },
  {
    id: "lower-limb-minor", name: "Lower Limb Minor",
    who: "Moderate limitation in the legs, e.g. below-knee amputation or muscle weakness; walking and running are functional.",
    run: "full", skiRowM: 1000,
    push: { lanes: 4, women: sled(77), men: sled(102) },
    pull: { lanes: 2, women: sled(78), men: sled(103) },
    bbj: { distanceM: 80, adaptation: BBJ_MINOR },
    farmers: { distanceM: 200, count: 2, women: 16, men: 24 },
    lunges: { distanceM: 100, women: 10, men: 20 },
    wallBalls: { reps: 100, women: 4, men: 6, target: "standard" },
    extra: ["You may do the sled pull seated.", PLYO_BOX],
  },
  {
    id: "upper-limb-major", name: "Upper Limb Major",
    who: "High-impact impairment of one or both arms, e.g. above-elbow amputation or major loss of motor control.",
    run: "full", skiRowM: 750,
    push: { lanes: 2, women: sled(102), men: sled(152) },
    pull: { lanes: 2, women: sled(53), men: sled(78) },
    bbj: { distanceM: 80, adaptation: BBJ_MAJOR },
    farmers: { distanceM: 200, count: 1, women: 12, men: 16 },
    lunges: { distanceM: 100, women: 10, men: 20 },
    wallBalls: { reps: 100, women: 4, men: 6, target: "standard", squatOption: true },
    extra: ["Classified 2PT: adaptive strapping or hooks for grip are allowed."],
  },
  {
    id: "upper-limb-minor", name: "Upper Limb Minor",
    who: "Partial limitation in the arms, e.g. below-elbow amputation or impaired grip.",
    run: "full", skiRowM: 1000,
    push: { lanes: 4, women: sled(102), men: sled(152) },
    pull: { lanes: 2, women: sled(78), men: sled(103) },
    bbj: { distanceM: 80, adaptation: BBJ_MINOR },
    farmers: { distanceM: 200, count: 1, women: 16, men: 24 },
    lunges: { distanceM: 100, women: 10, men: 20 },
    wallBalls: { reps: 100, women: 4, men: 6, target: "standard", squatOption: true },
    extra: ["Classified 1PT: adaptive strapping is not allowed."],
  },
  {
    id: "short-stature", name: "Short Stature",
    who: "Reduced standing height from an underlying condition such as skeletal dysplasia.",
    run: "1 lap", skiRowM: 500,
    push: { lanes: 2, women: sled(77), men: sled(102) },
    pull: { lanes: 2, women: sled(53), men: sled(78) },
    bbj: { distanceM: 40 },
    farmers: { distanceM: 100, count: 2, women: 12, men: 16 },
    lunges: { distanceM: 50, women: 5, men: 10 },
    wallBalls: { reps: 50, women: 2, men: 4, target: "low" },
  },
  {
    id: "vision-impairment", name: "Vision Impairment",
    who: "Permanent impairment of the eye structure or visual cortex.",
    run: "full", skiRowM: 1000,
    push: { lanes: 4, women: sled(102), men: sled(152) },
    pull: { lanes: 4, women: sled(78), men: sled(103) },
    bbj: { distanceM: 80 },
    farmers: { distanceM: 200, count: 2, women: 16, men: 24 },
    lunges: { distanceM: 100, women: 10, men: 20 },
    wallBalls: { reps: 100, women: 4, men: 6, target: "standard", squatOption: true },
    extra: ["A guide runner is allowed; the tether is mandatory, non-elastic and about arm's length (~50 cm)."],
  },
  {
    id: "deaf-hard-of-hearing", name: "Deaf or Hard of Hearing",
    who: "Permanent hearing loss.",
    run: "full", skiRowM: 1000,
    push: { lanes: 4, women: sled(102), men: sled(152) },
    pull: { lanes: 4, women: sled(78), men: sled(103) },
    bbj: { distanceM: 80 },
    farmers: { distanceM: 200, count: 2, women: 16, men: 24 },
    lunges: { distanceM: 100, women: 10, men: 20 },
    wallBalls: { reps: 100, women: 4, men: 6, target: "standard" },
  },
  {
    id: "neuro-major", name: "Neurological Major",
    who: "Severe neurological impairment affecting two or more limbs, e.g. paraplegia, severe stroke or high-level cerebral palsy.",
    run: "1 lap", skiRowM: 500,
    push: { lanes: 2, women: plain(50), men: sled(77) },
    pull: { lanes: 2, women: plain(25), men: sled(53) },
    bbj: { distanceM: 80, adaptation: BBJ_MAJOR },
    farmers: { distanceM: 100, count: 2, women: 12, men: 16 },
    lunges: { distanceM: 50, women: 5, men: 10 },
    wallBalls: { reps: 100, women: 2, men: 4, target: "low" },
    extra: [PLYO_BOX],
  },
  {
    id: "neuro-moderate", name: "Neurological Moderate",
    who: "Moderate neurological impairment, e.g. hemiplegia, moderate stroke or cerebral palsy, or MS with noticeable impact.",
    run: "2 laps", skiRowM: 750,
    push: { lanes: 2, women: sled(77), men: sled(102) },
    pull: { lanes: 2, women: plain(25), men: sled(53) },
    bbj: { distanceM: 80, adaptation: BBJ_MINOR },
    farmers: { distanceM: 100, count: 2, women: 16, men: 24 },
    lunges: { distanceM: 50, women: 5, men: 10 },
    wallBalls: { reps: 100, women: 4, men: 6, target: "low" },
  },
  {
    id: "neuro-minor", name: "Neurological Minor",
    who: "Mild neurological impairment, usually one limb, e.g. peripheral nerve injury, mild cerebral palsy or mild post-stroke effects.",
    run: "2 laps", skiRowM: 1000,
    push: { lanes: 4, women: sled(77), men: sled(102) },
    pull: { lanes: 4, women: sled(53), men: sled(78) },
    bbj: { distanceM: 80, adaptation: BBJ_MINOR },
    farmers: { distanceM: 200, count: 2, women: 16, men: 24 },
    lunges: { distanceM: 100, women: 5, men: 10 },
    wallBalls: { reps: 100, women: 4, men: 6, target: "standard" },
  },
  {
    id: "seated-with-hip-function", name: "Seated With Hip Function (SWHF)",
    who: "Seated racers with full or partial hip function who can't stand or walk.",
    run: "full", seated: true, skiRowM: 900,
    push: { lanes: { women: 2, men: 4 }, women: sled(77), men: sled(77) },
    pull: { lanes: 2, women: sled(53), men: sled(78) },
    bbj: { distanceM: 80, adaptation: "1 front-chair dip (90° elbow), then 2 grid-length wheelchair pushes, each starting and stopping at a white line." },
    farmers: { distanceM: 200, count: 1, women: 16, men: 24 },
    lunges: { distanceM: 50, women: 10, men: 20 },
    wallBalls: { reps: 85, women: 2, men: 4, target: "low" },
  },
  {
    id: "seated-without-hip-function", name: "Seated Without Hip Function (SWOHF)",
    who: "Seated racers without functional hip movement who may keep core and upper-body function.",
    run: "full", seated: true, skiRowM: 800,
    push: { lanes: { women: 2, men: 4 }, women: sled(77), men: sled(77) },
    pull: { lanes: 2, women: sled(53), men: sled(78) },
    bbj: { distanceM: 80, adaptation: "2 in-chair dips, then 2 grid-length wheelchair pushes, each starting and stopping at a white line." },
    farmers: { distanceM: 200, count: 1, women: 16, men: 24 },
    lunges: { distanceM: 50, women: 10, men: 20 },
    wallBalls: { reps: 75, women: 2, men: 4, target: "low" },
  },
  {
    id: "seated-without-core-function", name: "Seated Without Core Function (SWOC)",
    who: "Seated racers without hip or core function who may keep upper-body function.",
    run: "full", seated: true, skiRowM: 500,
    push: { lanes: { women: 2, men: 4 }, women: plain(50), men: plain(50) },
    pull: { lanes: { women: 2, men: 4 }, women: plain(25), men: plain(25) },
    bbj: { distanceM: 80, adaptation: "2 in-chair dips, then 2 grid-length wheelchair pushes, each starting and stopping at a white line." },
    farmers: { distanceM: 200, count: 1, women: 12, men: 16 },
    lunges: { distanceM: 50, women: 5, men: 10 },
    wallBalls: { reps: 65, women: 2, men: 4, target: "low" },
  },
];

const lanesFor = (lanes: AdaptiveClass["push"]["lanes"], sex: Sex) => (typeof lanes === "number" ? lanes : lanes[sex]);

function adaptiveDivision(c: AdaptiveClass, sex: Sex): Division {
  const sexLabel = sex === "women" ? "Women" : "Men";
  const pushLanes = lanesFor(c.push.lanes, sex);
  const pullLanes = lanesFor(c.pull.lanes, sex);
  const verb = c.seated ? "push" : "run";
  const runDistance = c.run === "full" ? "1 km" : c.run;
  const target = c.wallBalls.target === "standard" ? TARGETS[sex] : sex === "women" ? 2.0 : 2.3;
  const wbDetail = c.wallBalls.squatOption ? "Throw to the target, or do squats only (no throw)." : undefined;
  const stations: StationSpec[] = [
    { id: "skierg", name: "SkiErg", distanceM: c.skiRowM },
    {
      id: "sled_push", name: "Sled Push", distanceM: pushLanes * 12.5, lanes: `${pushLanes} × 12.5 m`, load: c.push[sex],
      adaptations: c.seated ? [SEATED_SLED_PUSH] : undefined,
    },
    {
      id: "sled_pull", name: "Sled Pull", distanceM: pullLanes * 12.5, lanes: `${pullLanes} × 12.5 m`, load: c.pull[sex],
      adaptations: c.seated ? [SEATED_SLED_PULL] : c.extra?.filter((e) => e.includes("sled pull")),
    },
    { id: "burpee_broad_jump", name: "Burpee Broad Jumps", distanceM: c.bbj.distanceM, adaptations: c.bbj.adaptation ? [c.bbj.adaptation] : undefined },
    { id: "rowing", name: "Row", distanceM: c.skiRowM, adaptations: c.seated ? [SEATED_ROW] : undefined },
    {
      id: "farmers_carry", name: "Farmers Carry", distanceM: c.farmers.distanceM, load: { kg: c.farmers[sex], count: c.farmers.count },
      adaptations: c.seated ? [SEATED_FARMERS] : /^(lower|neuro)/.test(c.id) ? [CRUTCH_FARMERS] : undefined,
    },
    {
      id: "sandbag_lunges", name: "Sandbag Lunges", distanceM: c.lunges.distanceM, load: { kg: c.lunges[sex] },
      adaptations: c.seated ? [SEATED_LUNGE] : /^(lower|neuro)/.test(c.id) ? [CRUTCH_LUNGE] : undefined,
    },
    {
      id: "wall_balls", name: "Wall Balls", reps: c.wallBalls.reps, load: { kg: c.wallBalls[sex] }, targetM: target, detail: wbDetail,
      adaptations: c.seated ? [SEATED_WB] : c.extra?.filter((e) => e === PLYO_BOX),
    },
  ];
  const lapNote = c.run === "full" ? "" : ` (lap length depends on the venue)`;
  return {
    key: `adaptive_${c.id.replace(/-/g, "_")}_${sex}`,
    slug: `adaptive-${c.id}-${sex}`,
    group: "adaptive",
    variant: c.name,
    sexLabel,
    name: `${sexLabel} Adaptive ${c.name}`,
    athletes: 1,
    season: "26/27",
    source: "adaptive",
    format: `8 × (${runDistance} ${verb} + 1 adapted station), solo`,
    who: c.who,
    totalRun: c.run === "full" ? `8 km ${c.seated ? "pushing" : "running"}` : `8 × ${c.run}${lapNote}`,
    stations,
    flow: lapFlow(runDistance, c.seated ? "Push" : "Run"),
    rules: [
      ...(c.seated ? ["The 1 km segments are pushed in your chair."] : []),
      ...(c.run !== "full" ? [`Each run segment is ${c.run}${lapNote}, not 1 km.`] : []),
      ...(c.extra?.filter((e) => !e.includes("sled pull") && e !== PLYO_BOX) ?? []),
    ],
    statsNote:
      "Not enough race data yet: the adaptive results we have are a few dozen finishers spread across classes that 25/26 named differently, so medians would mislead.",
  };
}

const adaptive: Division[] = ADAPTIVE_CLASSES.flatMap((c) => [adaptiveDivision(c, "women"), adaptiveDivision(c, "men")]);

// ── Youngstars (25/26 rulebook) ─────────────────────────────────────────────

type YsAge = "8-9" | "10-11" | "12-13" | "14-15";
type YsSex = "girls" | "boys";

function youngstarsStations(age: YsAge, sex: YsSex): StationSpec[] {
  const g = sex === "girls";
  switch (age) {
    case "8-9":
      return [
        { id: "skierg", name: "SkiErg", distanceM: 300 },
        { id: "sled_push", name: "Sled Push", distanceM: 15, lanes: "2 × 7.5 m", load: { kg: 35 } },
        { id: "sled_pull", name: "Sled Drag", distanceM: 15, lanes: "2 × 7.5 m", load: { kg: 25 }, detail: "Step-back drag: both hands on the rope loop." },
        { id: "burpee_broad_jump", name: "Frogger Jumps", distanceM: 20, detail: "Hands and feet behind the line, then a two-hand, two-foot jump forward; hands within 30 cm of the feet." },
        { id: "rowing", name: "Row", distanceM: 200 },
        { id: "farmers_carry", name: "Farmers Carry", distanceM: 50, load: { kg: 4, count: 2 } },
        { id: "sandbag_lunges", name: "Lunges", distanceM: 20, detail: "Bodyweight, no sandbag." },
        { id: "wall_balls", name: "Wall Ball Squats", reps: 50, load: { kg: 1 }, detail: "Squats holding the ball, no throw." },
      ];
    case "10-11":
      return [
        { id: "skierg", name: "SkiErg", distanceM: 400 },
        { id: "sled_push", name: "Sled Push", distanceM: 15, lanes: "2 × 7.5 m", load: { kg: 50 } },
        { id: "sled_pull", name: "Sled Drag", distanceM: 15, lanes: "2 × 7.5 m", load: { kg: 40 }, detail: "Step-back drag: both hands on the rope loop." },
        { id: "burpee_broad_jump", name: "Burpee Broad Jumps", distanceM: 20 },
        { id: "rowing", name: "Row", distanceM: 300 },
        { id: "farmers_carry", name: "Farmers Carry", distanceM: 50, load: { kg: 6, count: 2 } },
        { id: "sandbag_lunges", name: "Lunges", distanceM: 20, detail: "Bodyweight, no sandbag." },
        { id: "wall_balls", name: "Wall Ball Squats", reps: 50, load: { kg: 2 }, detail: "Squats holding the ball, no throw." },
      ];
    case "12-13":
      return [
        { id: "skierg", name: "SkiErg", distanceM: 500 },
        { id: "sled_push", name: "Sled Push", distanceM: 30, lanes: "4 × 7.5 m", load: { kg: g ? 60 : 70 } },
        { id: "sled_pull", name: "Sled Pull", distanceM: 30, lanes: "4 × 7.5 m", load: { kg: g ? 25 : 50 } },
        { id: "burpee_broad_jump", name: "Burpee Broad Jumps", distanceM: 40 },
        { id: "rowing", name: "Row", distanceM: 400 },
        { id: "farmers_carry", name: "Farmers Carry", distanceM: 100, load: { kg: g ? 8 : 12, count: 2 } },
        { id: "sandbag_lunges", name: "Sandbag Lunges", distanceM: 40, load: { kg: g ? 5 : 7.5 } },
        { id: "wall_balls", name: "Wall Balls", reps: 50, load: { kg: g ? 2 : 3 }, targetM: 2.4 },
      ];
    case "14-15":
      return [
        { id: "skierg", name: "SkiErg", distanceM: 600 },
        { id: "sled_push", name: "Sled Push", distanceM: 30, lanes: "4 × 7.5 m", load: { kg: g ? 70 : 102 } },
        { id: "sled_pull", name: "Sled Pull", distanceM: 30, lanes: "4 × 7.5 m", load: { kg: g ? 50 : 78 } },
        { id: "burpee_broad_jump", name: "Burpee Broad Jumps", distanceM: 40 },
        { id: "rowing", name: "Row", distanceM: 500 },
        { id: "farmers_carry", name: "Farmers Carry", distanceM: 100, load: { kg: g ? 12 : 16, count: 2 } },
        { id: "sandbag_lunges", name: "Sandbag Lunges", distanceM: 40, load: { kg: g ? 7.5 : 10 } },
        { id: "wall_balls", name: "Wall Balls", reps: 50, load: { kg: g ? 3 : 4 }, targetM: g ? 2.4 : 2.7 },
      ];
  }
}

const st = (index: number): FlowStep => ({ kind: "station", index });
const run = (label: string, distance: string): FlowStep => ({ kind: "run", label, distance });

/** Youngstars §5.2: entry run at the start, middle between stations 4 and 5, exit between 7 and 8. */
const YS_FLOW: Record<YsAge, FlowStep[]> = {
  "8-9": [run("Entry run", "1 lap"), st(0), st(1), st(2), st(3), run("Middle run", "1 lap"), st(4), st(5), st(6), run("Exit run", "1 lap"), st(7)],
  "10-11": [run("Entry run", "1 lap"), st(0), st(1), st(2), st(3), run("Middle run", "1 lap"), st(4), st(5), st(6), run("Exit run", "1 lap"), st(7)],
  "12-13": [run("Entry run", "2 laps"), st(0), st(1), st(2), st(3), st(4), st(5), st(6), run("Exit run", "2 laps"), st(7)],
  "14-15": lapFlow("1 lap"),
};

const YS_TOTAL_RUN: Record<YsAge, string> = {
  "8-9": "3 laps (200–275 m each)",
  "10-11": "3 laps (200–275 m each)",
  "12-13": "4 laps (200–275 m each)",
  "14-15": "8 laps (200–275 m each)",
};

const YS_FORMAT: Record<YsAge, string> = {
  "8-9": "Entry lap, stations 1–4, middle lap, stations 5–7, exit lap, station 8",
  "10-11": "Entry lap, stations 1–4, middle lap, stations 5–7, exit lap, station 8",
  "12-13": "2-lap entry run, stations 1–7, 2-lap exit run, station 8",
  "14-15": "8 × (1 lap + 1 station)",
};

function youngstarsDivision(age: YsAge, sex: YsSex): Division {
  const word = sex === "girls" ? "Girls" : "Boys";
  const ag = age.replace("-", "_");
  const rules: string[] = [];
  if (age === "8-9" || age === "10-11") {
    rules.push("Girls and boys race the same distances and loads at this age.");
  }
  if (age === "8-9") rules.push("Frogger jumps replace burpee broad jumps.");
  if (age === "8-9" || age === "10-11") rules.push("A step-back sled drag replaces the sled pull; lunges are bodyweight; wall balls are squats holding the ball, with no throw.");
  return {
    key: `youngstars_${ag}_${sex}`,
    slug: `youngstars-${age}-${sex}`,
    group: "youngstars",
    variant: age,
    sexLabel: word,
    name: `Youngstars ${word} ${age}`,
    athletes: 1,
    season: "25/26",
    source: "youngstars",
    format: YS_FORMAT[age],
    who: `${word} aged ${age} on race day.`,
    totalRun: YS_TOTAL_RUN[age],
    stations: youngstarsStations(age, sex),
    flow: YS_FLOW[age],
    rules,
    statsPool: `youngstars_${ag}_${sex === "girls" ? "women" : "men"}`,
    statsNote: "Finish times from one event (London Olympia 2026); split times aren't shown because the results data doesn't label Youngstars stations reliably.",
  };
}

const youngstars: Division[] = (["8-9", "10-11", "12-13", "14-15"] as YsAge[]).flatMap((a) => [
  youngstarsDivision(a, "girls"),
  youngstarsDivision(a, "boys"),
]);

// ── Registry ────────────────────────────────────────────────────────────────

export const DIVISIONS: Division[] = [...singles, ...doubles, ...relay, ...adaptive, ...youngstars];

export const DIVISION_GROUPS: { id: DivisionGroupId; label: string; blurb: string }[] = [
  { id: "singles", label: "Singles", blurb: "Race solo, Open or Pro." },
  { id: "doubles", label: "Doubles", blurb: "Two athletes run together and split the stations." },
  { id: "relay", label: "Team Relay", blurb: "Four athletes, two runs and two stations each." },
  { id: "adaptive", label: "Adaptive", blurb: "13 classified divisions with adapted distances and loads." },
  { id: "youngstars", label: "Youngstars", blurb: "Kids and teens, 8 to 15." },
];

/** Shared race guidelines per group (from the group's rulebook). */
export const GROUP_RULES: Record<DivisionGroupId, string[]> = {
  singles: [
    "Run first, then each station, in order: Run 1 → SkiErg → Run 2 → Sled Push and so on. A station done out of order costs 3 minutes; a second one is a DQ.",
    "A 1 km run is often several laps. Count your own: a missed lap costs 3 to 7 minutes depending on the course, or a DQ on a one-lap course.",
    "Sleds move through 4 lanes of 12.5 m, and the whole sled must cross the line before you change direction. Sled weights include the sled.",
    "Burpee broad jumps: chest to the floor, two-foot take-off and landing (no more than 5 cm stagger), and hands no more than 30 cm in front of your feet.",
    "Lunges: the back knee touches the floor every rep and the sandbag stays on both shoulders (15 s penalty each time it comes off).",
    "Wall balls: hips below knees at the bottom, and the ball must hit the target. Leaving early is a DQ.",
    "Wrong kettlebells or sandbag: redo the whole station at the right weight, or you're disqualified.",
    "SkiErg and rower dampers start at 6 (change them as you like). Event chalk only, at the sled pull and farmers carry. No headphones.",
  ],
  doubles: [
    "Both partners run every 1 km together. Running ahead costs 1 minute, and more than 3 'not together' penalties means no ranking.",
    "Split each station any way you like, but only one partner works at a time (You Go, I Go).",
    "The resting partner stays on their feet: no kneeling, sitting or lying down.",
    "Enter and leave every station together. The team's time stops when the second partner crosses the finish.",
    "Team age group = the partners' average age.",
    "Sleds move through 4 lanes of 12.5 m and weights include the sled. Wrong kettlebells or sandbag means redoing the station or a DQ.",
  ],
  relay: [
    "Each of the four members runs 2 × 1 km and does the 2 stations that follow. You choose who does which, and back-to-back is allowed.",
    "Only one member races at a time. Hand off with a high five in the Transition Zone.",
    "If you do two legs back to back, run through the Transition Zone after each station so your chip is read.",
    "Age groups are Under 40 and 40+, by the team's average age.",
    "Sleds move through 4 lanes of 12.5 m and weights include the sled. Station order mistakes cost 3 minutes, then a DQ.",
  ],
  adaptive: [
    "You must be officially classified into a division. Adaptive divisions are for permanent impairments, not temporary injuries.",
    "Declare adaptive equipment (prosthetics, wheelchairs, grip aids) at registration. No time allowance is given for setting it up.",
    "A guide runner, handler or support person can help with navigation, but not with station work.",
    "A missing sled lane costs 3 minutes. Each meter short on the SkiErg or rower costs 15 seconds.",
    "Sled weights include the sled unless marked 'plain sled'. Lane length is 12.5 m.",
  ],
  youngstars: [
    "Laps are 200–275 m; the first and last laps can differ by venue, and this is announced before the race.",
    "Sled lanes are 7.5 m. Dampers start at 3 on the SkiErg and 4 on the rower (footplate at 2).",
    "Judges coach and help kids meet the standards. A missed run lap costs 90 seconds; a missed sled lane or carry lap costs 1 minute.",
    "Only the loads for your division are put out, so kids can't pick the wrong ones.",
    "Racers start in waves by age group and gender, and the age group is your age on race day.",
  ],
};

export const getDivision = (slug: string) => DIVISIONS.find((d) => d.slug === slug);
export const divisionsInGroup = (g: DivisionGroupId) => DIVISIONS.filter((d) => d.group === g);
export const DEFAULT_DIVISION_SLUG = "women-open";
export const DIVISION_STANDARDS_PATH = "/tools/hyrox-division-standards";
export const divisionPath = (d: Pick<Division, "slug">) => `${DIVISION_STANDARDS_PATH}/${d.slug}`;

// ── Formatting ──────────────────────────────────────────────────────────────

export const KG_TO_LB = 2.20462;
export type WeightUnit = "kg" | "lb";

const trimNum = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
export const toLb = (kg: number) => Math.round(kg * KG_TO_LB);

export function isBySex<T>(v: T | BySex<T> | undefined): v is BySex<T> {
  return typeof v === "object" && v !== null && "women" in (v as object) && "men" in (v as object);
}

/** "2 × 16 kg", "102 kg incl. sled", "50 kg plain sled". */
export function formatLoad(load: Load, unit: WeightUnit, withNote = true): string {
  const n = unit === "kg" ? `${trimNum(load.kg)} kg` : `${toLb(load.kg)} lb`;
  const base = load.count ? `${load.count} × ${n}` : n;
  return withNote && load.note ? `${base} ${load.note}` : base;
}

/** The other unit, for the secondary line: "(2 × 35 lb)". */
export function formatLoadAlt(load: Load, unit: WeightUnit): string {
  return formatLoad(load, unit === "kg" ? "lb" : "kg", false);
}

/** 2.7 → "2.70 m (8 ft 10 in)". */
export function formatTarget(m: number): string {
  const totalIn = Math.round(m * 39.3701);
  return `${m.toFixed(2)} m (${Math.floor(totalIn / 12)} ft ${totalIn % 12} in)`;
}

export function formatDistance(m: number): string {
  return m >= 1000 && m % 1000 === 0 ? `${m / 1000} km` : `${trimNum(m)} m`;
}

/** "1,000 m" / "100 reps" + lanes. */
export function stationVolume(s: StationSpec): string {
  if (s.reps) return `${s.reps} reps`;
  if (s.distanceM === undefined) return "";
  const d = s.distanceM >= 1000 ? `${s.distanceM.toLocaleString("en-US")} m` : `${trimNum(s.distanceM)} m`;
  return s.lanes ? `${d} (${s.lanes})` : d;
}

/** One-line summary of a division's loads, for quick answers, meta descriptions and share cards. */
export function loadSummary(d: Division, unit: WeightUnit = "kg"): string {
  const parts: string[] = [];
  for (const s of d.stations) {
    if (!s.load) continue;
    const loadText = isBySex(s.load)
      ? `${formatLoad(s.load.women, unit, false)} (women) / ${formatLoad(s.load.men, unit, false)} (men)`
      : formatLoad(s.load, unit, false);
    parts.push(`${s.name.toLowerCase()} ${loadText}`);
  }
  return parts.join(", ");
}

/** Prose load; only "plain sled" is spelled out (the default "incl. sled" is said once per answer). */
function loadPhrase(load: Load | BySex<Load>): string {
  const one = (l: Load) => formatLoad(l, "kg", l.note === "plain sled");
  if (isBySex(load)) return `${one(load.women)} for women / ${one(load.men)} for men`;
  return one(load);
}

/** True when the rulebook says this division's sled weights include the sled. */
export function sledsIncludeSled(d: Division): boolean {
  return d.stations.some((s) => {
    const l = s.load;
    return l !== undefined && (isBySex(l) ? l.women.note === "incl. sled" || l.men.note === "incl. sled" : l.note === "incl. sled");
  });
}

/** One station in prose: "sled push 50 m (4 × 12.5 m) at 102 kg". */
export function stationPhrase(s: StationSpec): string {
  const name = s.name === "SkiErg" ? "SkiErg" : s.name.toLowerCase();
  if (s.reps) {
    const parts = [`${s.reps} ${name}`];
    if (s.load) parts.push(`at ${loadPhrase(s.load)}`);
    const t = targetSummary(s);
    if (t) parts.push(`to a ${t} target`);
    return parts.join(" ");
  }
  const vol = s.distanceM !== undefined ? formatDistance(s.distanceM) : "";
  const first = s.load && (isBySex(s.load) ? s.load.women : s.load);
  const prep = first?.count ? "with" : "at";
  return s.load ? `${name} ${vol} ${prep} ${loadPhrase(s.load)}` : `${name} ${vol}`;
}

/** The answer-first summary for a division page (also its meta description). */
export function divisionQuickAnswer(d: Division): string {
  const stations = d.stations.map(stationPhrase);
  const list = `${stations.slice(0, -1).join(", ")} and ${stations[stations.length - 1]}`;
  const sledNote = sledsIncludeSled(d) ? " Sled weights include the sled." : "";
  return `${d.name} (${d.season} rulebook): ${d.format}. In order: ${list}.${sledNote}`;
}

export function targetSummary(s: StationSpec): string | undefined {
  if (s.targetM === undefined) return undefined;
  if (isBySex(s.targetM)) return `${s.targetM.women.toFixed(2)} m (women) / ${s.targetM.men.toFixed(2)} m (men)`;
  return `${s.targetM.toFixed(2)} m`;
}
