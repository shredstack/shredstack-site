/**
 * Phase 2a reference data: every constant the builders and the lookup use, each labelled with where it
 * comes from (a source's own documentation, v1's config, or "ShredStack judgment").
 * Docs: docs/how-fit-are-you/reference-data.md.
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

/** Bodyweight bands: 10 lb, "150-159lb" (stored bodyweights are exact, D-067; bands are derived when aggregating). */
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

/**
 * Metric metadata shared by every table that has the metric. Keys are movement-library slugs, plus
 * `peak-mets` (Phase 5, D-173): a general-population cardio measure, not a library result.
 */
export type Direction = "higher_is_better" | "lower_is_better";
/**
 * Units a table can store. "mets": metabolic equivalents (1 MET = 3.5 mL/kg/min, Mandsager 2018 Table 2's
 * footnote). "bpm": beats per minute (resting heart rate, Phase 5 PR B). Adding a unit is additive: every committed
 * table still validates, so FORMAT_VERSION stays 1 (D-176).
 */
export type MetricUnit = "lb" | "s" | "reps" | "mets" | "bpm" | "kg" | "cm";
export interface MetricDef {
  unit: MetricUnit;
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
  /** Peak estimated METs on a clinical treadmill test (Mandsager 2018). Phase 5 "Among everyone" cardio (D-173). */
  "peak-mets": { unit: "mets", direction: "higher_is_better", bodyweight: false },
  /**
   * Seated resting pulse (Ostchega 2011). Phase 5 PR B "Health and habits": compared on the device only, never a
   * domain or a community table. "lower_is_better" only sets which way the lookup counts ("lower than X%").
   */
  "resting-hr": { unit: "bpm", direction: "lower_is_better", bodyweight: false },
  /** Combined grip strength, the best squeeze of each hand added (NHANES 2011–2014). Phase 5 PR C "Among everyone" strength. */
  "grip-strength": { unit: "kg", direction: "higher_is_better", bodyweight: false },
  /** Kjær 2016's modified push-ups in 40 seconds. Phase 5 PR C "Among everyone" stamina. */
  "modified-push-ups-40s": { unit: "reps", direction: "higher_is_better", bodyweight: false },
  /** Kjær 2016's sit-and-reach (23 cm = fingertips level with the feet). Phase 5 PR C "Among everyone" flexibility. */
  "sit-and-reach": { unit: "cm", direction: "higher_is_better", bodyweight: false },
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

// ── Mandsager et al. 2018 (source_id: mandsager-2018) ───────────────────────────────────────

/**
 * Mandsager K, Harb S, Cremer P, et al. Association of Cardiorespiratory Fitness With Long-term Mortality Among
 * Adults Undergoing Exercise Treadmill Testing. JAMA Netw Open. 2018;1(6):e183605 (CC BY). Table 2,
 * "Classification of Cardiorespiratory Fitness by Age and Sex", gives each performance group's range of peak
 * estimated METs by sex and age band. Phase 5 "Among everyone" cardio (D-173).
 */
export const MANDSAGER = {
  tableId: "mandsager-2018-crf",
  metric: "peak-mets" as MetricSlug,
  /** Table 2's caption, used to find it in the page. */
  caption: "Classification of Cardiorespiratory Fitness by Age and Sex",
  /** Table 2's sex section rows → our sex. */
  sexes: { Women: "female", Men: "male" } as Record<string, "female" | "male">,
  /** Table 2's age labels → our row label (the format's published-band form) and its age range. "≥80" has no upper bound; 120 is ShredStack's cap. */
  ages: {
    "18-19": { label: "18-19", min: 18, max: 19 },
    "20-29": { label: "20-29", min: 20, max: 29 },
    "30-39": { label: "30-39", min: 30, max: 39 },
    "40-49": { label: "40-49", min: 40, max: 49 },
    "50-59": { label: "50-59", min: 50, max: 59 },
    "60-69": { label: "60-69", min: 60, max: 69 },
    "70-79": { label: "70-79", min: 70, max: 79 },
    "≥80": { label: "80+", min: 80, max: 120 },
  } as Record<string, { label: string; min: number; max: number }>,
  /**
   * Table 2's columns, left to right, and the percentile at each group's lower bound. From the table's footnote:
   * "low (<25th percentile), below average (25th-49th percentile), above average (50th-74th percentile), high
   * (75th-97.6th percentile), and elite (≥97.7th percentile)". Low has no lower bound, so it gives no point.
   */
  columns: [
    { heading: "Low", lowerBoundPercentile: null },
    { heading: "Below Average", lowerBoundPercentile: 25 },
    { heading: "Above Average", lowerBoundPercentile: 50 },
    { heading: "High", lowerBoundPercentile: 75 },
    { heading: "Elite", lowerBoundPercentile: 97.7 },
  ] as const,
  /**
   * Table 2 gives no n per cell. Every row uses the whole study: "The study population included 122 007 patients"
   * (Results). ShredStack judgment (D-175): it's an upper bound for each cell, so the compared-with line says
   * "whole study".
   */
  wholeStudyN: 122007,
  /** Table 2's footnote: "1 metabolic equivalent equaling 3.5 mL/kg per minute of oxygen consumption". */
  mlKgMinPerMet: 3.5,
} as const;

// ── Ostchega et al. 2011 (source_id: ostchega-2011) ─────────────────────────────────────────

/**
 * Ostchega Y, Porter KS, Hughes J, Dillon CF, Nwankwo T. Resting pulse rate reference data for children,
 * adolescents, and adults: United States, 1999–2008. National Health Statistics Reports no. 41. NCHS, 2011
 * (public domain). Tables 2 (males) and 3 (females): resting pulse by age group, NHANES 1999–2008. Phase 5 PR B,
 * "Health and habits" (resting heart rate, on the device only).
 */
export const OSTCHEGA = {
  tableId: "nhanes-rhr",
  metric: "resting-hr" as MetricSlug,
  /** Each table's title, used to find it in the text pdftotext prints. */
  tables: {
    male: "Table 2. Resting pulse rate estimates for U.S. males, by age group",
    female: "Table 3. Resting pulse rate estimates for U.S. females, by age group",
  } as Record<"female" | "male", string>,
  /** The percentile columns, left to right, after n, Mean and SE mean. */
  percentiles: [1, 2.5, 5, 10, 25, 50, 75, 90, 95, 97.5, 99],
  /** The adult rows (and 16–19, for exact ages 18–19) → our row label and age range. "80 and over" has no upper bound; 120 is ShredStack's cap, as for Mandsager. */
  ages: {
    "16–19 years": { label: "16-19", min: 16, max: 19 },
    "20–39 years": { label: "20-39", min: 20, max: 39 },
    "40–59 years": { label: "40-59", min: 40, max: 59 },
    "60–79 years": { label: "60-79", min: 60, max: 79 },
    "80 years and over": { label: "80+", min: 80, max: 120 },
  } as Record<string, { label: string; min: number; max: number }>,
  /** The tables' footnote: "† Standard error not calculated by SUDAAN." A † cell has no printed value; it's skipped, never filled in. */
  notEstimated: "†",
} as const;

// ── NHANES 2011–2014 grip strength (source_id: nhanes-2011-2014) ──────────────────────────────

/**
 * National Health and Nutrition Examination Survey, 2011–2012 and 2013–2014, Muscle Strength – Grip Test (MGX_G,
 * MGX_H) with Demographics (DEMO_G, DEMO_H). Public domain (US government). Phase 5 PR C, "Among everyone" strength.
 * Every value below is from the files' own codebooks (wwwn.cdc.gov/Nchs/Data/Nhanes/Public/{2011,2013}/DataFiles/).
 */
export const NHANES_GRIP = {
  tableId: "nhanes-grip",
  metric: "grip-strength" as MetricSlug,
  /** One entry per survey cycle: the grip file and the demographics file, each converted by scripts/reference-data/xpt_to_csv.py. */
  cycles: [
    { cycle: "2011-2012", grip: "MGX_G.csv", demo: "DEMO_G.csv" },
    { cycle: "2013-2014", grip: "MGX_H.csv", demo: "DEMO_H.csv" },
  ],
  /** The columns read. Codebook: SEQN respondent id (joins the files, held in memory only), MGDEXSTS grip test status, MGDCGSZ combined grip (kg). */
  gripColumns: ["SEQN", "MGDEXSTS", "MGDCGSZ"],
  /** Codebook: RIAGENDR gender, RIDAGEYR age in years (top-coded at 80), WTMEC2YR the 2-year MEC exam weight. */
  demoColumns: ["SEQN", "RIAGENDR", "RIDAGEYR", "WTMEC2YR"],
  /** RIAGENDR: 1 Male, 2 Female. */
  sexes: { "1": "male", "2": "female" } as Record<string, "female" | "male">,
  /** MGDEXSTS 1 = "Completed test on both hands". MGDCGSZ "was not calculated for participants who only performed the test on one hand." */
  bothHands: "1",
  /** Adults only: every comparison on the page is for adults (the "Among everyone" rows start at 18, D-173). */
  minAge: 18,
  /**
   * NHANES Analytic Guidelines: combining two 2-year cycles, each MEC weight is divided by the number of cycles. The
   * codebook: "The NHANES examination sample weights should be used to analyze the muscle strength/grip test data."
   */
  cyclesCombined: 2,
  /** Rows: the decades Mandsager uses (D-173), so every "Among everyone" card picks its row the same way. RIDAGEYR 80 means 80 and over; 120 is ShredStack's cap, as for Mandsager. */
  ages: [
    { label: "18-19", min: 18, max: 19 },
    { label: "20-29", min: 20, max: 29 },
    { label: "30-39", min: 30, max: 39 },
    { label: "40-49", min: 40, max: 49 },
    { label: "50-59", min: 50, max: 59 },
    { label: "60-69", min: 60, max: 69 },
    { label: "70-79", min: 70, max: 79 },
    { label: "80+", min: 80, max: 120 },
  ],
  /** Codebook ranges of MGDCGSZ: 11.4–169.6 (2011–2012) and 8–162.8 (2013–2014). Anything outside 5–200 kg would be a parsing error. */
  bounds: [5, 200] as const,
} as const;

// ── Kjær et al. 2016 (source_id: kjaer-2016) ──────────────────────────────────────────────────

/**
 * Kjær IG, Torstveit MK, Kolle E, Hansen BH, Anderssen SA. Normative values for musculoskeletal- and neuromotor fitness
 * in apparently healthy Norwegian adults and the association with obesity: a cross-sectional study. BMC Sports Sci Med
 * Rehabil. 2016;8:37 (CC BY 4.0; data CC0). Additional file 2 is the person-level data; Additional file 1 the test
 * protocols. Phase 5 PR C, "Among everyone" stamina (push-ups) and flexibility (sit-and-reach).
 */
export const KJAER = {
  tableId: "kjaer-2016-msmf",
  /** The "Data" sheet of Additional file 2, converted with scripts/reference-data/xlsx_to_csv.py. */
  csv: "Data.csv",
  /** Column headings as printed in the sheet. "ID number" is the in-memory dedupe key only, never written. */
  columns: { id: "ID number", sex: "Gender F=0, M=1", age: "Age years" },
  /**
   * The data sheet's own heading says F=0, M=1 (the "labels" sheet says 1 and 2, which doesn't match the data). The
   * heading is right: coded 0, the sheet has 150 modified push-up results, the paper's Table 2 count for females.
   */
  sexes: { "0": "female", "1": "male" } as Record<string, "female" | "male">,
  /** Sheet column → metric. MPU: modified push-ups in 40 s (Additional file 1); SR: sit-and-reach (cm). */
  metrics: { "MPU (no)": "modified-push-ups-40s", "SR (cm)": "sit-and-reach" } as Record<string, MetricSlug>,
  /** The paper's 10-year age groups (Table 2). */
  ages: [
    { label: "20-29", min: 20, max: 29 },
    { label: "30-39", min: 30, max: 39 },
    { label: "40-49", min: 40, max: 49 },
    { label: "50-59", min: 50, max: 59 },
    { label: "60-64", min: 60, max: 64 },
  ],
  /**
   * ShredStack judgment, like AGE_MERGES: a decade with fewer than MIN_N people is served by the first merge that holds
   * it and reaches MIN_N. Only women's modified push-ups need one (Table 2: 23, 44, 47, 25 and 11 women by decade).
   */
  merges: [
    { label: "20-39", min: 20, max: 39 },
    { label: "50-64", min: 50, max: 64 },
  ],
  /** Plausible ranges (ShredStack judgment, wider than the sheet's 0–31 push-ups and −23 to 60 cm). */
  bounds: { "modified-push-ups-40s": [0, 60], "sit-and-reach": [-40, 80] } as Partial<Record<MetricSlug, readonly [number, number]>>,
} as const;

/**
 * Tables that never feed a fitness score, area or overall (health and habits only, D-164). The population goldens
 * record the versions of the tables the fitness model can read (`fitnessTableVersions`), so adding one of these
 * leaves the goldens byte-identical and `MODEL_VERSION` unchanged (D-180).
 */
export const NOT_FOR_FITNESS_TABLES: readonly string[] = [OSTCHEGA.tableId];
