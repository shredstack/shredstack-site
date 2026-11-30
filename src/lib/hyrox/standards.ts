/**
 * HYROX station standards and the reference data the Readiness tool uses. One file, so every
 * number on the page traces to a source in HYROX_SOURCES.
 *
 * Weights: official HYROX Singles and Doubles rulebooks, season 26/27 (PDFs dated 2026-09-14),
 * division table p.8; unchanged from 25/26. Sled weights INCLUDE the sled.
 */
import type { StationId } from "./model";

export interface HyroxSource {
  label: string;
  url: string;
  note?: string;
}

export const HYROX_SOURCES = {
  rulebookSingles: {
    label: "HYROX Rulebook, Singles, season 26/27",
    url: "https://maintain.hyrox.com/rulebooks/HYROX_RulebookSingles_EN.pdf",
    note: "Race format (8 × 1 km + station), distances, Open/Pro weights, wall ball targets.",
  },
  rulebookDoubles: {
    label: "HYROX Rulebook, Doubles, season 26/27",
    url: "https://maintain.hyrox.com/rulebooks/HYROX_RulebookDoubles_EN.pdf",
    note: "Run every 1 km together; You Go / I Go stations, split however you choose; doubles weights.",
  },
  hyroxUsFaq: {
    label: "HYROX North America FAQ",
    url: "https://hyroxus.com/faq/",
    note: "\"The average HYROX finisher time in 2024/2025 was 1.5 hours.\"",
  },
  boxLife: {
    label: "Box Life Magazine: 700,000 HYROX Results Analysed (Sept 2026)",
    url: "https://boxlifemagazine.com/700000-hyrox-results-analysed-here-is-exactly-where-your-finish-time-actually-ranks/",
    note: "Median finish times by division (unofficial analysis of public results).",
  },
  fitnessVoltPace: {
    label: "FitnessVolt: HYROX Pace Calculator (Nov 2026)",
    url: "https://fitnessvolt.com/roxrace/pace-calculator/",
    note: "Run pace 15–30 s/km slower than a standalone 5K; 4–7 min total in Roxzone.",
  },
  fitnessVoltPredictor: {
    label: "FitnessVolt: HYROX Finish Time Predictor (Nov 2026)",
    url: "https://fitnessvolt.com/roxrace/finish-time-predictor/",
    note: "Later runs 3–8% slower than the first.",
  },
  fitnessVoltDoubles: {
    label: "FitnessVolt: HYROX Doubles Optimizer (Nov 2026)",
    url: "https://fitnessvolt.com/roxrace/doubles-optimizer/",
    note: "Strength stations favor the partner with the higher deadlift-to-bodyweight ratio.",
  },
  roxlyfeElite: {
    label: "Roxlyfe: HYROX, From Average to Elite (April 2022)",
    url: "https://roxlyfe.com/hyrox-from-average-to-elite/",
    note: "Median run, station and Roxzone times for elite vs ~90-minute Pro-level athletes, men and women.",
  },
  roxlyfeRunning: {
    label: "Roxlyfe: How to Pace Your Running at HYROX",
    url: "https://roxlyfe.com/how-to-pace-your-running-at-hyrox/",
    note: "HYROX 1 km splits will almost certainly be slower than your 5K pace.",
  },
  riegel: {
    label: "Riegel, P. S. (1981). Athletic Records and Human Endurance. American Scientist 69(3): 285–290",
    url: "https://en.wikipedia.org/wiki/Peter_Riegel",
    note: "T2 = T1 × (D2/D1)^1.06, used to turn a mile time into a 5K time.",
  },
  brandt: {
    label: "Brandt et al. (2025), Frontiers in Physiology 16:1519240",
    url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC11994925/",
    note: "11 recreational athletes: over half of race time was running; more endurance training volume correlated with faster finishes.",
  },
  hinshaw: {
    label: "Morning Chalk Up: Chris Hinshaw's HYROX race tips (2024)",
    url: "https://morningchalkup.com/2024/03/22/hyrox-race-tips/",
    note: "About five minutes of total transition time; CrossFitters \"not prepared to go that long\".",
  },
  crossfitCom: {
    label: "CrossFit.com: Why CrossFit Loves Hyrox (2025)",
    url: "https://www.crossfit.com/essentials/crossfit-vs-hyrox",
    note: "\"CrossFit prepares people for Hyrox incredibly well\"; up running volume 4–6 weeks out.",
  },
  hyranking: {
    label: "Hyranking: Which HYROX Stations Create the Biggest Time Gaps (2026)",
    url: "https://hyranking.com/learn/insights/which-hyrox-stations-create-the-biggest-time-gaps",
    note: "Burpee broad jumps and wall balls create the largest gaps; SkiErg and row the smallest.",
  },
  gymshark: {
    label: "Gymshark: HYROX Doubles (May 2026)",
    url: "https://www.gymshark.com/blog/article/hyrox-doubles",
    note: "\"The best teams don't split work 50/50\"; stronger athlete takes longer sled drives.",
  },
  findYourEdge: {
    label: "Find Your Edge: HYROX Doubles Strategy (April 2026)",
    url: "https://www.findyouredge.app/news/hyrox-doubles-strategy",
    note: "Don't default to 50/50; stronger athlete does 3 of 4 sled push lengths; best wall-baller takes 60–70 reps.",
  },
} as const satisfies Record<string, HyroxSource>;

export type HyroxSourceId = keyof typeof HYROX_SOURCES;

export type Sex = "women" | "men";
export type Level = "open" | "pro";

export interface StationWeights {
  sledPushKg: number;
  sledPullKg: number;
  farmersKgEach: number;
  sandbagKg: number;
  wallBallKg: number;
  wallBallTargetM: number;
}

/**
 * Rulebook load sets. Women Pro uses the Men Open loads (only the wall-ball target differs).
 * Also used by the Division Standards tool (src/lib/hyrox/divisions.ts).
 */
export const LOADS = {
  light: { sledPushKg: 102, sledPullKg: 78, farmersKgEach: 16, sandbagKg: 10, wallBallKg: 4 },
  mid: { sledPushKg: 152, sledPullKg: 103, farmersKgEach: 24, sandbagKg: 20, wallBallKg: 6 },
  heavy: { sledPushKg: 202, sledPullKg: 153, farmersKgEach: 32, sandbagKg: 30, wallBallKg: 9 },
} as const;

/** Wall-ball target is set by sex: 2.70 m for women (incl. Pro), 3.00 m for men. */
export function targetHeightM(sex: Sex): number {
  return sex === "women" ? 2.7 : 3.0;
}

export function singlesWeights(sex: Sex, level: Level): StationWeights {
  const loads = sex === "women" ? (level === "open" ? LOADS.light : LOADS.mid) : level === "open" ? LOADS.mid : LOADS.heavy;
  return { ...loads, wallBallTargetM: targetHeightM(sex) };
}

/**
 * Doubles: Women = Women Open loads, Men = Men Open, Women Pro = Men Open loads, Men Pro =
 * Men Pro, Mixed = Men Open loads for both partners (each throws to their own sex's target).
 */
export function doublesWeights(team: "women" | "men" | "mixed", level: Level): Omit<StationWeights, "wallBallTargetM"> {
  if (team === "mixed") return LOADS.mid;
  if (team === "women") return level === "open" ? LOADS.light : LOADS.mid;
  return level === "open" ? LOADS.mid : LOADS.heavy;
}

export const KG_TO_LB = 2.20462;

/**
 * Roxlyfe's April 2022 medians (seconds): "elite" = 15 of the best Pro-level performances;
 * "average" = athletes near the ~90-minute Pro-level average. Used as the reference
 * "balanced ~90-minute athlete" per station. Run = total of the eight 1 km runs.
 */
export const REFERENCE_TIMES: Record<Sex, { elite: Record<StationId | "run_total" | "roxzone", number>; average: Record<StationId | "run_total" | "roxzone", number> }> = {
  men: {
    elite: { run_total: 1846, skierg: 227, sled_push: 165, sled_pull: 194, burpee_broad_jump: 141, rowing: 238, farmers_carry: 97, sandbag_lunges: 183, wall_balls: 265, roxzone: 174 },
    average: { run_total: 2546, skierg: 257, sled_push: 220, sled_pull: 391, burpee_broad_jump: 315, rowing: 275, farmers_carry: 152, sandbag_lunges: 322, wall_balls: 458, roxzone: 418 },
  },
  women: {
    elite: { run_total: 2067, skierg: 252, sled_push: 180, sled_pull: 234, burpee_broad_jump: 191, rowing: 269, farmers_carry: 117, sandbag_lunges: 215, wall_balls: 230, roxzone: 227 },
    average: { run_total: 2649, skierg: 291, sled_push: 228, sled_pull: 396, burpee_broad_jump: 293, rowing: 312, farmers_carry: 165, sandbag_lunges: 325, wall_balls: 380, roxzone: 372 },
  },
};

/** Box Life Magazine medians (seconds). Unofficial; context only. */
export const MEDIAN_FINISH: { division: string; seconds: number }[] = [
  { division: "Men's Open", seconds: 5276 },
  { division: "Women's Open", seconds: 5780 },
  { division: "Men's Pro", seconds: 4854 },
  { division: "Women's Pro", seconds: 5213 },
  { division: "Doubles Men", seconds: 4573 },
  { division: "Doubles Women", seconds: 5293 },
  { division: "Doubles Mixed", seconds: 4985 },
];

/** FitnessVolt pace calculator: run pace 15–30 s/km slower than a standalone 5K. */
export const RUN_SLOWDOWN_SEC_PER_KM: [number, number] = [15, 30];
/** FitnessVolt predictor: later runs 3–8% slower; applied here to fresh erg benchmarks too. */
export const FATIGUE_PCT: [number, number] = [0.03, 0.08];
/** FitnessVolt pace calculator FAQ: 4–7 minutes total in Roxzone. */
export const ROXZONE_SECONDS: [number, number] = [240, 420];
/** Riegel exponent. */
export const RIEGEL_EXPONENT = 1.06;
export const MILE_M = 1609.344;
