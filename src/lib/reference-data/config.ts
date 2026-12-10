/**
 * Phase 2a reference data: every constant the builders and the lookup use, each labelled with where it
 * comes from (a source's own documentation, v1's config, or "ShredStack judgment").
 * Spec: claude_instructions/how_fit_are_you_tool/phase-2a-reference-data-spec.md §3–§5.
 */
import { AGE_GROUPS, HARD_LIMITS, LB_PER_KG, MIN_N, type AgeGroup } from "@/lib/fitness-test/config";

export { AGE_GROUPS, LB_PER_KG, MIN_N, type AgeGroup };

export const FORMAT = "shredstack.reference-table";
export const FORMAT_VERSION = 1;
export const MANIFEST_FORMAT = "shredstack.reference-manifest";

/** Committed tables and the manifest (served, like the movement library). */
export const PUBLIC_DIR = "public/data/reference";
export const MANIFEST_PATH = `${PUBLIC_DIR}/manifest.json`;
/** Raw source files, one folder per source_id. Gitignored; never committed. */
export const RAW_DIR = "test_data/reference";

// ── Aggregation ────────────────────────────────────────────────────────────────────────────

/** Percentiles stored per bucket (empirical tables), before the tail rule. ShredStack judgment. */
export const QUANTILE_GRID = [1, 2.5, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 97.5, 99] as const;

/**
 * Tail rule: grid point p is stored only if n × min(p, 100 − p) / 100 ≥ TAIL_K, so every stored
 * quantile has at least TAIL_K people beyond it and no stored value is one person's result.
 * ShredStack judgment. An n = 30 bucket stores p20–p80; n ≥ 500 stores the full grid.
 */
export const TAIL_K = 5;

/** Bodyweight bands: 10 lb, the same "150-159lb" strings Phase 3 contributions use. */
export const BW_BAND_LB = 10;
/** Bodyweight outside this range → the row still counts, but in no bodyweight band. v1 HARD_LIMITS. */
export const BODYWEIGHT_LB = HARD_LIMITS.bodyweightLb;

/** Stored values are rounded to this many decimals (lb, seconds, reps). */
export const VALUE_DECIMALS = 1;
/** Percentiles returned by the lookup are rounded like v1's midRankPercentile (0.1). */
export const PERCENTILE_DECIMALS = 1;

/** Label of the all-ages row. */
export const ALL_AGES = "all";

/**
 * Build-time merges (spec §4, ShredStack judgment). A single age group with fewer than MIN_N people
 * is served by the first merge in this list that contains it and reaches MIN_N. u18 and 18-34 never
 * merge. "35+" matches Mangine et al.'s masters group.
 */
export const AGE_MERGES: readonly { key: string; groups: readonly AgeGroup[] }[] = [
  { key: "55+", groups: ["55-59", "60+"] },
  { key: "50+", groups: ["50-54", "55-59", "60+"] },
  { key: "35+", groups: ["35-39", "40-44", "45-49", "50-54", "55-59", "60+"] },
];

/**
 * A value rule (bounds, ratio caps…) that drops more than this share of one metric's values fails the
 * build: a sign the rule or the parsing is wrong. Row-level rules (no sex, no age) aren't capped; their
 * counts are recorded. ShredStack judgment.
 */
export const MAX_VALUE_RULE_DROP_SHARE = 0.05;

/** Metric metadata shared by every table that has the metric. Keys are movement-library slugs. */
export type Direction = "higher_is_better" | "lower_is_better";
export interface MetricDef {
  unit: "lb" | "s" | "reps";
  direction: Direction;
  /** Rows are also split into bodyweight bands. */
  bodyweight: boolean;
}
export const METRICS = {
  "back-squat": { unit: "lb", direction: "higher_is_better", bodyweight: true },
  "bench-press": { unit: "lb", direction: "higher_is_better", bodyweight: true },
  deadlift: { unit: "lb", direction: "higher_is_better", bodyweight: true },
  "clean-and-jerk": { unit: "lb", direction: "higher_is_better", bodyweight: true },
  snatch: { unit: "lb", direction: "higher_is_better", bodyweight: true },
  fran: { unit: "s", direction: "lower_is_better", bodyweight: false },
  grace: { unit: "s", direction: "lower_is_better", bodyweight: false },
  helen: { unit: "s", direction: "lower_is_better", bodyweight: false },
  "filthy-fifty": { unit: "s", direction: "lower_is_better", bodyweight: false },
  "fight-gone-bad": { unit: "reps", direction: "higher_is_better", bodyweight: false },
  "run-400m": { unit: "s", direction: "lower_is_better", bodyweight: false },
  "run-5k": { unit: "s", direction: "lower_is_better", bodyweight: false },
} as const satisfies Record<string, MetricDef>;
export type MetricSlug = keyof typeof METRICS;

// ── OpenPowerlifting (source_id: openpowerlifting) ──────────────────────────────────────────

export const OPL = {
  tableId: "opl-raw-sbd",
  /** ShredStack judgment: bare knees or sleeves is closest to gym lifting. Wraps excluded. */
  equipment: ["Raw"],
  /** ShredStack judgment (Q5): full-power lifters; bench-only and deadlift-only specialists skew stronger. */
  events: ["SBD"],
  /** OPL README: DQ disqualified, DD doping disqualification, NS no-show. */
  excludePlaces: ["DQ", "DD", "NS"],
  /** ShredStack judgment (Q5): tested and untested both kept; CrossFitters aren't drug-tested either. */
  tested: "any",
  /** v1 vocabulary; OPL's "Mx" (202 rows) has no v1 bucket. */
  sexes: { F: "female", M: "male" },
  lifts: { "back-squat": "Best3SquatKg", "bench-press": "Best3BenchKg", deadlift: "Best3DeadliftKg" },
  /**
   * OPL AgeClass values that sit inside exactly one v1 age group (OPL README: AgeClass comes from the
   * exact age on meet day). Anything else falls back to the Age column.
   */
  ageClassToGroup: {
    "5-12": "u18",
    "13-15": "u18",
    "16-17": "u18",
    "18-19": "18-34",
    "20-23": "18-34",
    "24-34": "18-34",
    "35-39": "35-39",
    "40-44": "40-44",
    "45-49": "45-49",
    "50-54": "50-54",
    "55-59": "55-59",
    "60-64": "60+",
    "65-69": "60+",
    "70-74": "60+",
    "75-79": "60+",
    "80-84": "60+",
    "85-89": "60+",
    "90-999": "60+",
  } as Record<string, AgeGroup>,
} as const;

// ── Kaggle "CrossFit Athletes" (source_id: kaggle-crossfit-athletes) ─────────────────────────

export const KAGGLE = {
  tableId: "crossfit-profiles-2015",
  /** Exact values in the file's `gender` column (2026-12-10 profile: Male 194,926, Female 136,128, "" 91,896, "--" 56). */
  sexes: { Female: "female", Male: "male" },
  /** ShredStack judgment: CrossFit Games teen divisions start at 14; above 90 is a typo (the file has 125). */
  age: { min: 14, max: 90 },
  /**
   * Placeholder values in the file (2²³−1 and 2³¹−1) that stand for "no value", not a result.
   * Found in every numeric column in the 2026-12-10 profile.
   */
  sentinels: [8388607, 2147483647],
  /** Column → library slug. */
  columns: {
    backsq: "back-squat",
    deadlift: "deadlift",
    candj: "clean-and-jerk",
    snatch: "snatch",
    fran: "fran",
    grace: "grace",
    helen: "helen",
    filthy50: "filthy-fifty",
    fgonebad: "fight-gone-bad",
    run400: "run-400m",
    run5k: "run-5k",
  } as Record<string, MetricSlug>,
  /**
   * Plausible range per metric (lb, seconds, reps). Deadlift is v1 HARD_LIMITS.deadliftLb; the rest are
   * ShredStack judgment. Run floors sit just above the men's world records (400 m 43.03 s, 5 km 12:35).
   * The 400 m ceiling also removes mm:ss entries read as hh:mm (299 of the 426 values over 300 s are
   * whole minutes).
   */
  bounds: {
    "back-squat": [45, 1000],
    deadlift: [HARD_LIMITS.deadliftLb.min, HARD_LIMITS.deadliftLb.max],
    "clean-and-jerk": [35, 600],
    snatch: [35, 500],
    fran: [100, 1800],
    grace: [60, 1800],
    helen: [360, 3600],
    "filthy-fifty": [900, 5400],
    "fight-gone-bad": [100, 600],
    "run-400m": [45, 300],
    "run-5k": [780, 3600],
  } as Partial<Record<MetricSlug, readonly [number, number]>>,
  /**
   * Lift ÷ bodyweight ceilings. ShredStack judgment: catches lb typed into a kg profile (×2.2), which
   * can't be repaired, only dropped. Applied only when bodyweight is within BODYWEIGHT_LB.
   */
  maxPerBodyweight: { "back-squat": 4.0, deadlift: 4.5, "clean-and-jerk": 3.0, snatch: 2.5 } as Partial<Record<MetricSlug, number>>,
  /** ShredStack judgment: a snatch above the clean and jerk means one of them is mis-entered; both are dropped. */
  dropSnatchAboveCleanAndJerk: true,
} as const;

// ── Mangine et al. 2018 (source_id: mangine-2018) ───────────────────────────────────────────

export const MANGINE = {
  tableId: "mangine-2018-benchmarks",
  /** Table 2 section headings → slug and the unit printed. */
  sections: {
    "Fight Gone Bad (repetitions)": { slug: "fight-gone-bad", unit: "reps" },
    "Fran (seconds)": { slug: "fran", unit: "seconds" },
    "Grace (seconds)": { slug: "grace", unit: "seconds" },
    "Helen (minutes)": { slug: "helen", unit: "minutes" },
    "Filthy 50 (minutes)": { slug: "filthy-fifty", unit: "minutes" },
  } as Record<string, { slug: MetricSlug; unit: "reps" | "seconds" | "minutes" }>,
  /** Table 2 row labels → sex and our age range. Teens are <18, individual 18–34, masters ≥35 (Methods). */
  groups: {
    "Individual men": { sex: "male", ageGroup: "18-34" },
    "Individual women": { sex: "female", ageGroup: "18-34" },
    "Masters’ men": { sex: "male", ageGroup: "35+" },
    "Masters’ women": { sex: "female", ageGroup: "35+" },
    "Teen boys": { sex: "male", ageGroup: "u18" },
    "Teen girls": { sex: "female", ageGroup: "u18" },
  } as Record<string, { sex: "female" | "male"; ageGroup: string }>,
  /**
   * n per group, from the Methods text: "Random sampling of all valid cases elicited 4397 profiles in I M
   * …, 1628 profiles in I F …, 2955 profiles in M M …, 918 profiles in M F …, 69 profiles in T M …, and 33
   * profiles in T F" (groups: individual / masters / teen, male / female). Per-workout n isn't reported, so each
   * group's n is an upper bound for each benchmark.
   */
  n: { "Individual men": 4397, "Individual women": 1628, "Masters’ men": 2955, "Masters’ women": 918, "Teen boys": 69, "Teen girls": 33 } as Record<string, number>,
  /** Table 2 columns, left to right. The paper's "90th" is the best score (fastest time / most reps). */
  columns: [90, 80, 70, 60, 50, 40, 30, 20, 10],
  /**
   * Q4 (ShredStack recommendation, 2026-12-10): Table 2's Helen rows are misaligned, so Helen's deciles are
   * recomputed with the paper's own method (mean ± z·SD) from the means and SDs in the Results text:
   * "I M (9.51 ± 1.87 min) … I F (11.08 ± 2.41 min), M M (10.21 ± 1.97 min), M F (11.52 ± 2.28 min), and
   * T F (12.66 ± 1.91 min) … T M (9.4 ± 1.6 min)". The Teen girls row of Table 2 (median 12.66) matches
   * this method exactly, which is the check that the method is right.
   */
  helenFromText: {
    "Individual men": [9.51, 1.87],
    "Individual women": [11.08, 2.41],
    "Masters’ men": [10.21, 1.97],
    "Masters’ women": [11.52, 2.28],
    "Teen boys": [9.4, 1.6],
    "Teen girls": [12.66, 1.91],
  } as Record<string, readonly [number, number]>,
  /**
   * The recomputation uses exact normal quantiles (z = 1.2816, 0.8416, 0.5244, 0.2533 for the 90/80/70/60th).
   * Table 2's printed 80th and 20th deciles sit about 0.05 SD nearer the mean than that (Teen girls Helen:
   * 11.14 printed vs 11.05 exact; Fran individual men: z ≈ 0.79), so the check allows 0.05 SD. Every other
   * decile matches to rounding.
   */
  recomputeToleranceSd: 0.05,
} as const;

// ── Vickers & Vertosick 2016 (source_id: vickers-vertosick-2016) ────────────────────────────

export const VICKERS = {
  tableId: "recreational-5k",
  /** The data sheet of Additional file 2, converted with scripts/reference-data/xlsx_to_csv.py. */
  csv: "Sheet1.csv",
  /** Codebook (Sheet2): female 0 = male, 1 = female. */
  sexes: { "0": "male", "1": "female" },
  /** Codebook: k5_d is the 5K distance in metres; only exact 5000 m races are used. */
  distanceM: 5000,
  /**
   * Codebook k5_di: 1 = very difficult … 5 = very fast course. The authors left "very fast" and "very
   * difficult" races out of their models (codebook, `adjusted`); so do we, because those times don't
   * reflect the runner's fitness on a normal course.
   */
  excludeCourseDifficulty: ["1", "5"],
  /** Same plausibility range as the Kaggle 5 km. */
  bounds: [780, 3600] as const,
  age: { min: 14, max: 90 },
} as const;
