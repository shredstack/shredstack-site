/**
 * Every judgment constant of the population layer (Phase 2b), in one place. Each one names its source:
 * a research.md section, a reference table, a study, a decision, or "ShredStack judgment".
 * Design: docs/how-fit-are-you/scoring-model.md#population-layer-phase-2b.
 */
import { KAGGLE, KJAER, MANDSAGER, MANGINE, NHANES_GRIP, OPL, VICKERS } from "@/lib/reference-data/config";
import { COMMUNITY_METRICS, COMMUNITY_TABLE_ID } from "../community/config";
import type { Level } from "@/lib/reference-data/lookup";
import type { MovementTier } from "../score/types";

// ── Domains (the radar's axes) ──────────────────────────────────────────────────────────────

/**
 * D-160 / D-199: Glassman's ten general physical skills, in the order "What Is Fitness?" (2002) lists them, then the
 * three energy systems. The population layer's own list since Phase 5 PR C: v1's test-week radar
 * (src/lib/fitness-test/config.ts DOMAINS) keeps its six areas. "Gymnastics" is no longer a domain: it's a readiness
 * lens (the Gymnastics & skills section), and its movements feed balance, agility and the rest through the library.
 */
export const DOMAIN_DEFS = [
  { key: "cardio", label: "Cardio endurance", group: "skills" },
  { key: "stamina", label: "Stamina", group: "skills" },
  { key: "strength", label: "Strength", group: "skills" },
  { key: "flexibility", label: "Flexibility", group: "skills" },
  { key: "power", label: "Power", group: "skills" },
  { key: "speed", label: "Speed", group: "skills" },
  { key: "coordination", label: "Coordination", group: "skills" },
  { key: "agility", label: "Agility", group: "skills" },
  { key: "balance", label: "Balance", group: "skills" },
  { key: "accuracy", label: "Accuracy", group: "skills" },
  { key: "phosphagen", label: "Phosphagen (under ~10 s)", group: "energy" },
  { key: "glycolytic", label: "Glycolytic (up to a few min)", group: "energy" },
  { key: "oxidative", label: "Oxidative (several min+)", group: "energy" },
] as const satisfies readonly { key: string; label: string; group: "skills" | "energy" }[];
export type DomainKey = (typeof DOMAIN_DEFS)[number]["key"];
export type SkillKey = Extract<(typeof DOMAIN_DEFS)[number], { group: "skills" }>["key"];
export const SKILL_DOMAINS: readonly DomainKey[] = DOMAIN_DEFS.filter((d) => d.group === "skills").map((d) => d.key);
export const ENERGY_DOMAINS: readonly DomainKey[] = DOMAIN_DEFS.filter((d) => d.group === "energy").map((d) => d.key);
export const domainLabel = (k: DomainKey) => DOMAIN_DEFS.find((d) => d.key === k)!.label;

// ── Reference tables (ids come from the reference-data config, never retyped) ──────────────

export const TABLE = {
  crossfit: KAGGLE.tableId,
  powerlifting: OPL.tableId,
  mangine: MANGINE.tableId,
  runners: VICKERS.tableId,
  /** Phase 5 "Among everyone" cardio (D-173). Never a primary, fallback or context table of METRIC_MAP: it feeds no domain. */
  everyone: MANDSAGER.tableId,
  /** Phase 5 PR C "Among everyone" grip (D-201). Like `everyone`, never in METRIC_MAP. */
  grip: NHANES_GRIP.tableId,
  /** Phase 5 PR C "Among everyone" push-ups and sit-and-reach (D-201). Never in METRIC_MAP. */
  kjaer: KJAER.tableId,
} as const;
export type TableId = (typeof TABLE)[keyof typeof TABLE];

// ── Metric map (D-042 weights, D-044 no proxies, D-047 source choice, D-049 singles) ────────

/** "lift": a 1RM or e1RM. "benchmark": a named workout. "run": a single-effort run. Sets the item variance below. */
export type MetricClass = "lift" | "benchmark" | "run";

export interface MetricDef {
  class: MetricClass;
  /** The table whose percentile counts (D-047); the community table for COMMUNITY_WEIGHTS metrics (D-106). */
  primary: TableId | typeof COMMUNITY_TABLE_ID;
  /** Used only when the primary table fails to load (D-047: Mangine is a fallback, never a second feed). */
  fallback?: TableId;
  /** Shown alongside as "Among …: …", never in a domain (D-047). */
  context?: readonly TableId[];
  /** D-049: snatch and clean & jerk compare from made singles only. */
  singlesOnly?: boolean;
  /** D-042, ShredStack judgment. */
  weights: Partial<Record<DomainKey, number>>;
}

/** D-042 / D-044 / D-047. Every lift and benchmark not listed has no population data yet. */
export const METRIC_MAP: Record<string, MetricDef> = {
  "back-squat": { class: "lift", primary: TABLE.crossfit, context: [TABLE.powerlifting], weights: { strength: 1, phosphagen: 1 } },
  deadlift: { class: "lift", primary: TABLE.crossfit, context: [TABLE.powerlifting], weights: { strength: 1, phosphagen: 1 } },
  "bench-press": { class: "lift", primary: TABLE.powerlifting, weights: { strength: 1, phosphagen: 1 } },
  "clean-and-jerk": { class: "lift", primary: TABLE.crossfit, singlesOnly: true, weights: { power: 0.6, strength: 0.2, coordination: 0.2, phosphagen: 1 } },
  snatch: { class: "lift", primary: TABLE.crossfit, singlesOnly: true, weights: { power: 0.5, coordination: 0.4, strength: 0.1, phosphagen: 1 } },
  fran: { class: "benchmark", primary: TABLE.crossfit, fallback: TABLE.mangine, weights: { stamina: 0.4, power: 0.2, coordination: 0.2, cardio: 0.2, glycolytic: 1 } },
  grace: { class: "benchmark", primary: TABLE.crossfit, fallback: TABLE.mangine, weights: { power: 0.4, stamina: 0.4, coordination: 0.2, glycolytic: 1 } },
  helen: { class: "benchmark", primary: TABLE.crossfit, fallback: TABLE.mangine, weights: { cardio: 0.4, stamina: 0.4, coordination: 0.2, glycolytic: 0.4, oxidative: 0.6 } },
  "filthy-fifty": { class: "benchmark", primary: TABLE.crossfit, fallback: TABLE.mangine, weights: { stamina: 0.5, cardio: 0.5, oxidative: 1 } },
  "fight-gone-bad": { class: "benchmark", primary: TABLE.crossfit, fallback: TABLE.mangine, weights: { stamina: 0.5, cardio: 0.3, power: 0.2, glycolytic: 0.5, oxidative: 0.5 } },
  // D-200: speed 0.3 (ShredStack judgment): a 400 m is the one sprint-length effort with a reference table.
  "run-400m": { class: "run", primary: TABLE.crossfit, weights: { cardio: 0.4, stamina: 0.3, power: 0.3, speed: 0.3, glycolytic: 1 } },
  "run-5k": { class: "run", primary: TABLE.crossfit, context: [TABLE.runners], weights: { cardio: 1, oxidative: 1 } },
};

// ── Community percentiles (D-106) ───────────────────────────────────────────────────────────

/**
 * Domain weights for the metrics whose only population data is ShredStack's own community table (no
 * reference table, so they aren't in METRIC_MAP). ShredStack judgment by analogy with D-042: a squat or press
 * is strength, an Olympic variant weighs like its full lift, a short piece is glycolytic, a long one oxidative,
 * and monostructural pieces follow the runs. Kept out of METRIC_MAP on purpose: the overall range's
 * suggestions and the questionnaire's engine still use only reference-backed metrics, and with no community
 * table these metrics have no population data, exactly as before.
 */
export const COMMUNITY_WEIGHTS: Record<string, Partial<Record<DomainKey, number>>> = {
  // Lifts
  "front-squat": { strength: 1, phosphagen: 1 },
  "overhead-squat": { strength: 0.6, coordination: 0.4, phosphagen: 1 },
  "strict-press": { strength: 1, phosphagen: 1 },
  "push-press": { strength: 0.6, power: 0.4, phosphagen: 1 },
  thruster: { strength: 0.5, power: 0.5, phosphagen: 1 },
  "push-jerk": { power: 0.6, strength: 0.2, coordination: 0.2, phosphagen: 1 },
  "split-jerk": { power: 0.6, strength: 0.2, coordination: 0.2, phosphagen: 1 },
  jerk: { power: 0.6, strength: 0.2, coordination: 0.2, phosphagen: 1 }, // library 2027.02: style not stated (D-153)
  clean: { power: 0.6, strength: 0.2, coordination: 0.2, phosphagen: 1 },
  "squat-clean": { power: 0.6, strength: 0.2, coordination: 0.2, phosphagen: 1 },
  "power-clean": { power: 0.7, coordination: 0.2, strength: 0.1, phosphagen: 1 },
  "hang-clean": { power: 0.7, coordination: 0.2, strength: 0.1, phosphagen: 1 },
  "hang-power-clean": { power: 0.7, coordination: 0.2, strength: 0.1, phosphagen: 1 },
  "power-snatch": { power: 0.5, coordination: 0.4, strength: 0.1, phosphagen: 1 },
  "hang-snatch": { power: 0.5, coordination: 0.4, strength: 0.1, phosphagen: 1 },
  "hang-power-snatch": { power: 0.5, coordination: 0.4, strength: 0.1, phosphagen: 1 },
  // Named benchmarks
  isabel: { power: 0.4, stamina: 0.4, coordination: 0.2, glycolytic: 1 },
  diane: { stamina: 0.4, strength: 0.2, power: 0.2, coordination: 0.2, glycolytic: 1 },
  elizabeth: { stamina: 0.4, power: 0.3, coordination: 0.3, glycolytic: 1 },
  annie: { coordination: 0.4, stamina: 0.3, cardio: 0.3, glycolytic: 1 },
  karen: { stamina: 0.5, cardio: 0.3, power: 0.2, glycolytic: 1 },
  jackie: { cardio: 0.4, stamina: 0.4, power: 0.2, glycolytic: 0.5, oxidative: 0.5 },
  nancy: { cardio: 0.5, stamina: 0.3, coordination: 0.2, glycolytic: 0.4, oxidative: 0.6 },
  kelly: { cardio: 0.5, stamina: 0.5, oxidative: 1 },
  cindy: { stamina: 0.5, cardio: 0.5, oxidative: 1 },
  mary: { stamina: 0.5, coordination: 0.3, balance: 0.2, oxidative: 1 }, // D-200: was "gymnastics" (pistols: balance)
  murph: { stamina: 0.5, cardio: 0.5, oxidative: 1 },
  dt: { stamina: 0.4, power: 0.3, strength: 0.3, glycolytic: 1 },
  // Monostructural (the runs' weights: short ≈ 400 m, long ≈ 5 km)
  "run-1-mile": { cardio: 0.7, stamina: 0.3, glycolytic: 0.3, oxidative: 0.7 },
  "row-500m": { power: 0.4, cardio: 0.3, stamina: 0.3, speed: 0.3, glycolytic: 1 }, // D-200: speed as for the 400 m
  "row-1000m": { cardio: 0.6, stamina: 0.4, glycolytic: 0.5, oxidative: 0.5 },
  "row-2000m": { cardio: 1, oxidative: 1 },
  "row-5000m": { cardio: 1, oxidative: 1 },
  "ski-500m": { power: 0.4, cardio: 0.3, stamina: 0.3, speed: 0.3, glycolytic: 1 }, // D-200: speed as for the 400 m
  "ski-1000m": { cardio: 0.6, stamina: 0.4, glycolytic: 0.5, oxidative: 0.5 },
  "ski-2000m": { cardio: 1, oxidative: 1 },
  "bike-max-cal-1min": { power: 0.6, stamina: 0.4, glycolytic: 1 },
  "bike-50-cal": { power: 0.4, stamina: 0.3, cardio: 0.3, glycolytic: 1 },
};

/** The metric definition when the community table is a metric's primary source (D-106), or undefined. */
export function communityPrimaryDef(slug: string): MetricDef | undefined {
  const weights = COMMUNITY_WEIGHTS[slug];
  const m = COMMUNITY_METRICS[slug];
  if (!weights || !m || METRIC_MAP[slug]) return undefined;
  return { class: m.class, primary: COMMUNITY_TABLE_ID, ...(m.singlesOnly ? { singlesOnly: true } : {}), weights };
}

/**
 * D-043 / D-199: the library's Movement.domains (Glassman's ten skills) onto the radar, one to one. Before Phase 5
 * PR C accuracy folded into coordination, balance and agility into "Gymnastics", and flexibility and speed were
 * dropped; now every weight counts on its own skill. Each one is a model estimate, so a skill fed only by ladder
 * levels is always low confidence (D-043).
 */
export const LIBRARY_DOMAIN_TO_RADAR: Record<string, SkillKey> = {
  cardio_endurance: "cardio",
  stamina: "stamina",
  strength: "strength",
  flexibility: "flexibility",
  power: "power",
  speed: "speed",
  coordination: "coordination",
  agility: "agility",
  balance: "balance",
  accuracy: "accuracy",
};

/**
 * D-200: the skills enough reference-backed results can bring to medium confidence (tests/fitness-profile checks it
 * from METRIC_MAP). Speed (one 400 m at 0.3) and balance (Mary, community only) get measured weights too small for
 * that, and flexibility, agility and accuracy have only model estimates among CrossFitters. So "Add data to see …",
 * the overall's suggestions and the questionnaire's gap-filling point only at these: no answer could lift the others
 * past low confidence. ShredStack judgment.
 */
export const MEASURABLE_SKILLS: readonly DomainKey[] = ["cardio", "stamina", "strength", "power", "coordination"];

// ── Error variance σ² of one result, in z² units (D-048) ──────────────────────────────────────

/**
 * How well one result stands for its domains: (1 − r)/r with r the median correlation between metrics of
 * the same kind in the CrossFit 2015 data (research.md §2): lifts r 0.81, named benchmarks 0.65, runs 0.56.
 */
export const ITEM_VARIANCE: Record<MetricClass, number> = { lift: 0.25, benchmark: 0.55, run: 0.8 };

/** e1RM conversion error per rep above one, as a share of the load: ~1.2% (Reynolds et al. 2006; research.md §3). */
export const E1RM_ERROR_PER_REP = 0.012;
/** SD of ln(load) in the CrossFit 2015 table (median across sex × age rows: 0.19–0.23; research.md §3). */
export const LIFT_LOG_SD = 0.21;

/** D-050: drift q in z² per year (Glicko-style random walk). An ASSUMPTION until calibrated from repeat imports (research.md §4). */
export const DRIFT_Z2_PER_YEAR = 0.25;
/** Mean Gregorian year, for turning days into years. */
export const DAYS_PER_YEAR = 365.25;

// ── Multipliers on precision ─────────────────────────────────────────────────────────────────

/**
 * Match level of the bucket a result was looked up in. ShredStack judgment (scoring-model.md): exact or
 * merged age row 1.0, the nearest age group 0.85, all ages 0.6. A bodyweight band doesn't change it.
 * Source quality comes from the registry's `quality_weight` (D-038), not from here.
 */
export const MATCH_MULTIPLIER: Record<Level, number> = {
  age_bw: 1,
  age: 1,
  nearest_age_bw: 0.85,
  nearest_age: 0.85,
  all_ages_bw: 0.6,
  all_ages: 0.6,
};

/** Percentiles are clipped to this range before Φ⁻¹, so a table's outermost point can't dominate (scoring-model.md). ShredStack judgment. */
export const P_CLIP: readonly [number, number] = [0.5, 99.5];

/** The prior is the population itself, N(0, 1): precision 1 (research.md §5). */
export const PRIOR_PRECISION = 1;

// ── Movement model estimates (D-043) ──────────────────────────────────────────────────────────

/** D-043: fixed percentile bands per readiness tier, labelled Model estimate. ShredStack judgment until Phase 4 prevalence data. */
export const TIER_BANDS: Partial<Record<MovementTier, { band: readonly [number, number]; point: number }>> = {
  not_started: { band: [5, 25], point: 15 },
  building: { band: [15, 35], point: 25 },
  close: { band: [30, 50], point: 40 },
  rx_sometimes: { band: [45, 65], point: 55 },
  rx_reliable: { band: [55, 75], point: 65 },
  beyond_rx: { band: [70, 90], point: 80 },
};
/** D-043: each model estimate is as uncertain as the prior itself. */
export const MODEL_ESTIMATE_VARIANCE = 1.0;
/** D-043: all model estimates in one domain add at most this precision together (scaled down proportionally). */
export const MODEL_ESTIMATE_MAX_PRECISION = 1.0;

// ── Confidence, overall range, most room to grow ─────────────────────────────────────────────

/** D-052: confidence from the posterior SD √V. */
export const CONFIDENCE_HIGH_MAX_SD = 0.35;
export const CONFIDENCE_MEDIUM_MAX_SD = 0.5;

/** D-051 / D-053: an overall range and "most room to grow" need at least this many skill domains at medium or better. */
export const OVERALL_MIN_DOMAINS = 3;
/** D-051: average correlation between domain scores, used to re-norm the mean (median pairwise r 0.49 in the CrossFit data, research.md §2). */
export const DOMAIN_CORRELATION = 0.5;
/** D-051: the "likely range" is ±1 standard error, about 68% (research.md §5). */
export const LIKELY_RANGE_SE = 1;
/** D-051: the overall range's ends are rounded outward to this step. */
export const OVERALL_ROUND_TO = 5;
/** ShredStack judgment: the overall range never reads "0th" or "100th". */
export const OVERALL_BOUNDS: readonly [number, number] = [1, 99];

/** D-053: an area "stands out" when its gap to the mean of the others exceeds this many standard errors of that gap. */
export const STANDS_OUT_SE = 1;
/** scoring-model.md "Most room to grow": the named result carries at least this share of its domain's precision. ShredStack judgment. */
export const NAMED_RESULT_MIN_SHARE = 0.1;
/** ShredStack judgment: how many "add this next" suggestions to give when the overall range is gated. */
export const ADD_SUGGESTIONS = 2;

// ── Self-reported evidence (Phase 2c, scoring-model.md "Self-reported evidence") ─────────────

/**
 * Precision multiplier for a self-reported lift or benchmark: the questionnaire spec's 0.8 for self-report
 * against 1.0 for logged data (plans/questionnaire.md §2). ShredStack judgment. Manual entry asks for the
 * month, so recency is already in the drift term and the spec's 0.6 "older / best guess" weight isn't used
 * on top of it (D-075).
 */
export const SELF_REPORT_PRECISION = 0.8;
/** plans/questionnaire.md §2: a profile built only from self-report is capped at medium confidence. ShredStack judgment. */
export const SELF_REPORT_MAX_CONFIDENCE = "medium" as const;

// ── Among everyone your age: estimated VO2max (Phase 5 PR A, D-172, D-173) ─────────────────

/**
 * D-172: the runs an estimated VO2max is made from, in order of preference: the newest eligible 5 km; with
 * none, the newest eligible 1-mile run. Distances in metres (a mile is 1,609.344 m by definition).
 */
export const VO2_RUNS = [
  { slug: "run-5k", distanceM: 5000 },
  { slug: "run-1-mile", distanceM: 1609.344 },
] as const;
export type Vo2RunSlug = (typeof VO2_RUNS)[number]["slug"];

/** D-172, ShredStack judgment: only a run from the last 24 months is used (the newest one in that window). */
export const VO2_MAX_AGE_MONTHS = 24;

/**
 * D-161 / D-172, ShredStack judgment: the estimate is shown as a band of ± this many mL/kg/min, because no
 * peer-reviewed race-time → VO2max equation exists. The percentile range comes from both ends of the band.
 */
export const VO2_BAND_ML_KG_MIN = 5;

/**
 * Daniels–Gilbert race-time formula (Daniels J, Gilbert J. Oxygen Power: Performance Tables for Distance
 * Runners, 1979; the same equations behind Daniels' Running Formula "VDOT" tables). Sourced, not judgment:
 *   VO2 at race speed v (m/min)     = vo2[0] + vo2[1]·v + vo2[2]·v²
 *   share of VO2max held for t min  = frac[0] + frac[1]·e^(frac[2]·t) + frac[3]·e^(frac[4]·t)
 *   VO2max (mL/kg/min)              = VO2 ÷ share
 * D-172: not peer-reviewed, but the standard one; every value is labelled Model estimate.
 */
export const DANIELS_GILBERT = {
  vo2: [-4.6, 0.182258, 0.000104],
  frac: [0.8, 0.1894393, -0.012778, 0.2989558, -0.1932605],
} as const;

/** Mandsager 2018 Table 2's footnote: 1 MET = 3.5 mL/kg/min. Read from the reference config, never retyped. */
export const ML_KG_MIN_PER_MET = MANDSAGER.mlKgMinPerMet;

/**
 * D-173: which of Mandsager's decades each age group is compared with ("the decade that holds it"). 18–34 and 60+
 * span more than one decade, so they use 20–29 and 60–69 with an "if anything this understates you" note. Under 18
 * gets no adult comparison (null).
 */
export const EVERYONE_AGE_ROW: Record<string, { row: string; spansDecades: boolean } | null> = {
  u18: null,
  "18-34": { row: "20-29", spansDecades: true },
  "35-39": { row: "30-39", spansDecades: false },
  "40-44": { row: "40-49", spansDecades: false },
  "45-49": { row: "40-49", spansDecades: false },
  "50-54": { row: "50-59", spansDecades: false },
  "55-59": { row: "50-59", spansDecades: false },
  "60+": { row: "60-69", spansDecades: true },
};

/**
 * D-168 / D-173: ShredStack's labels for Mandsager's groups, from the lowest. Each label starts at the group's lower
 * bound, a percentile in the table (none for the first). The labels are ours; the cut points are the paper's.
 */
export const EVERYONE_BANDS = [
  { key: "building", from: null },
  { key: "typical", from: 25 },
  { key: "above_typical", from: 50 },
  { key: "well_above_typical", from: 75 },
  { key: "exceptional", from: 97.7 },
] as const;
export type EveryoneBand = (typeof EVERYONE_BANDS)[number]["key"];

/** ShredStack judgment, as for the overall range (D-051): the percentile range's ends are rounded outward to this step. */
export const EVERYONE_ROUND_TO = 5;

// ── Among everyone: more skills, thresholds and the overall (Phase 5 PR C, D-201 to D-205) ──────

/**
 * D-202: the precision multiplier for a micro-test the athlete just did in the questionnaire ("tested now"), against 1.0
 * for logged data and SELF_REPORT_PRECISION for a remembered result. The questionnaire plan's 0.9 (plans/questionnaire.md
 * §2). ShredStack judgment.
 */
export const TESTED_NOW_PRECISION = 0.9;

/**
 * D-203: error variance (z²) of one home test against a lab-run norm: one try, no tester, a home timer or ruler.
 * ShredStack judgment, set equal to a 1RM's ITEM_VARIANCE (0.25, a test–retest r of 0.8) until repeat tests calibrate it.
 */
export const HOME_TEST_VARIANCE = 0.25;

/** D-203: the overall among everyone needs at least this many skills, one of them cardio. ShredStack judgment. */
export const EVERYONE_OVERALL_MIN_SKILLS = 2;

/**
 * D-201: the measures compared with everyone, each feeding one skill. Grip is NHANES 2011–2014's combined grip (the
 * best reading of each hand, added); push-ups and sit-and-reach are Kjær 2016's protocols (Additional file 1).
 */
export const EVERYONE_MEASURES = [
  { key: "grip", skill: "strength", metric: "grip-strength", tableId: TABLE.grip },
  { key: "push_ups", skill: "stamina", metric: "modified-push-ups-40s", tableId: TABLE.kjaer },
  { key: "sit_and_reach", skill: "flexibility", metric: "sit-and-reach", tableId: TABLE.kjaer },
] as const satisfies readonly { key: string; skill: SkillKey; metric: string; tableId: TableId }[];
export type EveryoneMeasureKey = (typeof EVERYONE_MEASURES)[number]["key"];

/**
 * Kjær 2016's sit-and-reach box reads 23 cm at the feet (Additional file 1). The micro-test asks "how far past your toes
 * (+) or short of them (−)", and adds this to compare with the table.
 */
export const SIT_AND_REACH_FEET_CM = 23;

/**
 * D-204: Brito 2014's sitting-rising categories (the score is 0–10, "stratified in four categories for analysis: 0-3;
 * 3.5-5.5, 6-7.5, and 8-10"), and the ages it studied (51–80). A threshold, never a percentile.
 */
export const SITTING_RISING = { categories: [[0, 3], [3.5, 5.5], [6, 7.5], [8, 10]] as const, studyAges: [51, 80] as const };
/** D-204: Araújo 2022's 10-second one-legged stance, studied in adults 51–75 ("20.4% of the individuals were classified as NO"). */
export const ONE_LEG_STAND = { seconds: 10, studyAges: [51, 75] as const, unableShare: 20.4 };
