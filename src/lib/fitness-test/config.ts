/**
 * "How Fit Are You?" test scorer: every tunable constant lives here (spec §0.4).
 *
 * Changing a threshold, a weight, the women's load factor or the minimum sample size is a
 * one-line edit in this file; nothing else hard-codes them. scripts/check-fitness-test.mjs
 * pins the values that come from CrossFit's own sources, so a typo can't slip through.
 *
 * Sources (read 2026-12-09):
 * - CrossFit Journal, "How Fit Are You?" by Greg Glassman. Reprint says "First Published in
 *   CrossFit Journal Issue 08 - April 2003". That's where the points table, the five tests and
 *   their modifications come from. (The spec called it the "2008" table; the PDF is dated 2003.)
 * - CrossFit Journal, "What Is Fitness?" (October 2002): the ten general physical skills, the
 *   hopper ("in relation to other individuals") and the three metabolic pathways.
 * - crossfit.com/essentials/how-fit-are-you-2 (Stephane Rochet, Dec 2024): the reprint that
 *   affiliates run as a test week.
 */

// ── Basics ────────────────────────────────────────────────────────────────────────────────

export type Sex = "female" | "male";
export type TestId = 1 | 2 | 3 | 4 | 5;
export const TEST_IDS: TestId[] = [1, 2, 3, 4, 5];

export const ORIGINAL_TABLE_YEAR = 2003;
export const LB_PER_KG = 2.2046226218;

export const SOURCES = {
  hfay: {
    label: "CrossFit Journal: “How Fit Are You?” (Greg Glassman, Issue 08, April 2003)",
    url: "https://library.crossfit.com/free/pdf/08_03_How_Fit_Are_You.pdf",
    note: "The five tests, their scoring, their official modifications and the points table.",
  },
  hfayReprint: {
    label: "CrossFit.com: “How Fit Are You?” (Stephane Rochet, CF-L3, December 2024)",
    url: "https://www.crossfit.com/essentials/how-fit-are-you-2",
    note: "The reprint affiliates use for test week; “identify weaknesses” and the 3–6 month practice block.",
  },
  whatIsFitness: {
    label: "CrossFit Journal: “What Is Fitness?” (October 2002)",
    url: "https://library.crossfit.com/free/pdf/CFJ-trial.pdf",
    note: "The ten general physical skills, the “hopper” and the three metabolic pathways.",
  },
} as const;

// ── Events ────────────────────────────────────────────────────────────────────────────────

export interface TestEvent {
  slug: string;
  name: string;
  /** YYYY-MM-DD */
  startDate: string;
  endDate: string;
}

/**
 * Test weeks. The newest is the default for new entries; results are kept per event so a
 * retest next year doesn't overwrite this one. The server creates the row on first write.
 */
export const EVENTS: TestEvent[] = [
  {
    slug: "crossfit-hfay-2026",
    name: "“How Fit Are You?” test week, December 2026",
    startDate: "2026-12-07",
    endDate: "2026-12-11",
  },
];
export const CURRENT_EVENT = EVENTS[EVENTS.length - 1];

// ── Age groups (mirror the Open's divisions) ───────────────────────────────────────────────

export const AGE_GROUPS = [
  { key: "u18", label: "Under 18", min: 0, max: 17 },
  { key: "18-34", label: "18–34", min: 18, max: 34 },
  { key: "35-39", label: "35–39", min: 35, max: 39 },
  { key: "40-44", label: "40–44", min: 40, max: 44 },
  { key: "45-49", label: "45–49", min: 45, max: 49 },
  { key: "50-54", label: "50–54", min: 50, max: 54 },
  { key: "55-59", label: "55–59", min: 55, max: 59 },
  { key: "60+", label: "60+", min: 60, max: 200 },
] as const;
export type AgeGroup = (typeof AGE_GROUPS)[number]["key"];

// ── Layer C: community percentiles ─────────────────────────────────────────────────────────

/** Smallest bucket that gets a full percentile. */
export const MIN_N = 30;

/**
 * Cold start: from this many results up to MIN_N, the scorer shows an "Early read" (always
 * labeled, always with n) instead of "Not enough data yet". Early reads use the all-ages
 * bucket, the biggest one that still matches test × sex × variant. Below this: no percentile.
 */
export const EARLY_MIN_N = 10;

/**
 * Seed rows whose source never stated an age (e.g. a public comment saying only "F, 140 lb").
 * They never match anyone's age group, so they count only in the all-ages bucket.
 */
export const UNKNOWN_AGE_GROUP = "unknown";

/**
 * Components measured before the scaled movement starts, so the variant can't change them.
 * Their percentiles pool every variant of that test (still split by sex and age group):
 * your bench 1RM is ranked against everyone's bench, whatever pull-up style they did after.
 * The test score and the other component still use the exact variant key.
 */
export const POOLED_COMPONENTS: Partial<Record<TestId, { metrics: readonly ("load" | "load_bw" | "squat")[]; what: string; across: string }>> = {
  1: { metrics: ["load", "load_bw"], what: "bench", across: "every pull-up style" },
  3: { metrics: ["squat"], what: "Tabata squats", across: "every muscle-up variation" },
  4: { metrics: ["load", "load_bw"], what: "deadlift", across: "every handstand push-up variation" },
};

// ── Tests and variants (spec §3) ───────────────────────────────────────────────────────────

export interface VariantDef {
  key: string;
  label: string;
  /** One of the modifications the 2003 article itself lists (◆ in the spec). */
  official?: boolean;
  /** Masters 55+ version used at CrossFit Draper / CAP. */
  masters?: boolean;
  /** Short help shown under the dropdown. */
  hint?: string;
}

export const T1_PULLUP_VARIANTS = [
  { key: "kipping_or_butterfly", label: "Kipping or butterfly pull-ups (RX)" },
  { key: "strict", label: "Strict pull-ups" },
  { key: "assisted_machine", label: "Assisted pull-up machine", official: true },
  { key: "banded", label: "Banded pull-ups" },
  { key: "jumping", label: "Jumping pull-ups" },
  { key: "ring_row", label: "Ring rows" },
] as const satisfies readonly VariantDef[];

export const T2_STYLES = [
  { key: "unbroken", label: "Unbroken, touch-and-go (RX)", hint: "The bar never rests on the floor. Resting at the hang, rack or overhead is OK (2003 rules)." },
  { key: "broken", label: "Broken (the bar rested on the floor)", hint: "Ranked in its own bucket. Tell us how many times you set it down." },
] as const satisfies readonly VariantDef[];

export const T3_MU_VARIANTS = [
  { key: "ring_mu", label: "Ring muscle-ups (RX)" },
  { key: "bar_mu", label: "Bar muscle-ups" },
  { key: "partner_assisted_mu", label: "Partner-assisted muscle-ups", official: true },
  { key: "low_ring_or_jumping_mu", label: "Low-ring or jumping muscle-ups" },
  { key: "pullups_plus_dips", label: "Pull-ups + dips (4:00 total)", official: true, hint: "Enter your pull-ups and dips; the score uses the total." },
  { key: "c2b_pullups", label: "Chest-to-bar pull-ups (Masters 55+)", masters: true },
] as const satisfies readonly VariantDef[];

export const T4_HSPU_VARIANTS = [
  {
    key: "deficit_hspu_deep",
    label: "Deficit HSPU, ears below hands (2003 standard)",
    hint: "The 2003 article: “The handstand push-ups must bring the ears below the hands”, on parallettes, bars or a raised platform.",
  },
  {
    key: "deficit_hspu",
    label: "Deficit HSPU, shallower deficit",
    hint: "Plates or mats where your ears stayed above your hands.",
  },
  { key: "hspu_no_deficit", label: "Standard HSPU, head to the floor (Masters 55+)", masters: true },
  { key: "partner_assisted_hspu", label: "Partner-assisted HSPU", official: true },
  { key: "box_pike_hspu", label: "Box pike HSPU" },
  { key: "pike_pushup", label: "Pike push-ups (Masters 55+)", masters: true },
  { key: "strict_press_sub", label: "Strict press instead of HSPU", official: true, hint: "Enter the press load and your max reps; the score is deadlift × press reps." },
] as const satisfies readonly VariantDef[];

export const T5_PULLUP_VARIANTS = [
  { key: "l_pullup", label: "L pull-ups (RX)" },
  { key: "sloppy_l_pullup", label: "“Sloppy L” or heel-assisted L pull-ups", official: true },
  { key: "pullup", label: "Regular pull-ups" },
  { key: "assisted_pullup", label: "Assisted pull-ups", official: true },
] as const satisfies readonly VariantDef[];

export const T5_RUN_OPTIONS = [
  { meters: 800, label: "800 m (RX)" },
  { meters: 600, label: "600 m (Masters 55+)" },
] as const;

/** Standard thruster loads (lb). Anything within the tolerance snaps to the standard. */
export const THRUSTER_STANDARD_LB = [45, 55, 65, 75] as const;
/** ±lb. Wide enough that 20/25/30/35 kg bars land on 45/55/65/75 lb. */
export const LOAD_SNAP_TOLERANCE_LB = 3;
/** Non-standard thruster and strict-press loads are bucketed to the nearest multiple of this. */
export const LOAD_BUCKET_STEP_LB = 5;

export type T1PullupVariant = (typeof T1_PULLUP_VARIANTS)[number]["key"];
export type T2Style = (typeof T2_STYLES)[number]["key"];
export type T3MuVariant = (typeof T3_MU_VARIANTS)[number]["key"];
export type T4HspuVariant = (typeof T4_HSPU_VARIANTS)[number]["key"];
export type T5PullupVariant = (typeof T5_PULLUP_VARIANTS)[number]["key"];

export interface TestDef {
  id: TestId;
  name: string;
  short: string;
  /** As programmed (RX), in plain words. */
  rx: string;
  /** Masters 55+ version, if different. */
  masters?: string;
  scoring: string;
  unit: "product" | "lb" | "seconds";
  lowerIsBetter: boolean;
}

export const TESTS: Record<TestId, TestDef> = {
  1: {
    id: 1,
    name: "Bench press + pull-ups",
    short: "Bench + pull-ups",
    rx: "Work up to a 1-rep-max bench press, then within 30 seconds of racking it, one max set of pull-ups.",
    scoring: "Bench 1RM (lb) × pull-up reps",
    unit: "product",
    lowerIsBetter: false,
  },
  2: {
    id: 2,
    name: "Clean & jerk × 15",
    short: "Clean & jerk",
    rx: "Max load for 15 touch-and-go clean and jerks. No time limit; the bar can't rest on the floor.",
    scoring: "Load (lb)",
    unit: "lb",
    lowerIsBetter: false,
  },
  3: {
    id: 3,
    name: "Tabata squat + muscle-ups",
    short: "Tabata squat + MU",
    rx: "8 rounds of 20 s air squats / 10 s rest, then 10 s more rest, then max muscle-ups in 4:00.",
    masters: "Chest-to-bar pull-ups instead of muscle-ups.",
    scoring: "Lowest squat round × muscle-up reps",
    unit: "product",
    lowerIsBetter: false,
  },
  4: {
    id: 4,
    name: "Deadlift + handstand push-ups",
    short: "Deadlift + HSPU",
    rx: "Work up to a 1-rep-max deadlift, then within 30 seconds, one max set of handstand push-ups.",
    masters: "Standard HSPU or pike push-ups.",
    scoring: "Deadlift 1RM (lb) × HSPU reps",
    unit: "product",
    lowerIsBetter: false,
  },
  5: {
    id: 5,
    name: "Run + thrusters + L pull-ups",
    short: "Run, thrusters, L pull-ups",
    rx: "For time: 800 m run, 21 thrusters (75 lb in 2003; 55/75 lb as programmed), 21 L pull-ups.",
    masters: "600 m run, 21 thrusters (45/65 lb), 21 pull-ups.",
    scoring: "Time (mm:ss)",
    unit: "seconds",
    lowerIsBetter: true,
  },
};

// ── Layer A: the original 2003 points table (spec §4.1) ────────────────────────────────────

/**
 * Lower bound inclusive. The printed table has overlapping edges (T2 "115 - 135" then
 * "135 - 159") and a gap (T5 "4:30 - 4:01" then "< 4:00", so exactly 4:00 is in neither).
 * We resolve both with one rule: a score earns a band when it reaches that band's lower
 * bound. So T2 = 135 lb earns 8, and T5 = 4:00 earns 16 (it isn't "< 4:00").
 * Below the 4-point floor scores 0 and is shown as "Outside the 2003 table".
 */
export const ORIGINAL_POINTS = [4, 8, 12, 16, 20] as const;
export type OriginalPoints = 0 | (typeof ORIGINAL_POINTS)[number];

/** Minimum score for 4/8/12/16/20 points (tests 1–4, higher is better). */
export const ORIGINAL_MIN_SCORE: Record<1 | 2 | 3 | 4, readonly [number, number, number, number, number]> = {
  1: [6000, 8125, 10500, 13125, 16000],
  2: [115, 135, 160, 190, 225],
  3: [180, 285, 400, 525, 660],
  4: [3500, 4800, 6750, 10000, 15000],
};

/**
 * Test 5 (lower is better): the slowest time that earns 4/8/12/16 points, in seconds
 * (6:00, 5:30, 5:00, 4:30), and the 20-point band, which is strictly under 4:00.
 */
export const ORIGINAL_T5_MAX_SECONDS: readonly [number, number, number, number] = [360, 330, 300, 270];
export const ORIGINAL_T5_20PT_UNDER_SECONDS = 240;

/** The article's own words about the total (quoted verbatim in the UI). */
export const ORIGINAL_TOTAL_QUOTE =
  "An individual getting 20 points is a reasonably good athlete. Anyone scoring 100 points has credible claim to being one of the fittest men on earth.";

// ── Layer D: experimental sex-adjusted estimate (spec §4.4) ─────────────────────────────────

/**
 * Multiplies the LOAD part of the 2003 thresholds for women (T1 bench, T2, T4 deadlift).
 * Rep counts and T3/T5 aren't adjusted. Derivation shown in the UI: CrossFit's own women's
 * RX loads are about 70–73% of the men's (55/75 lb thrusters = 73%, 95/135 lb barbells = 70%).
 */
export const WOMEN_LOAD_FACTOR = 0.7;
export const LAYER_D_ADJUSTED_TESTS: TestId[] = [1, 2, 4];

// ── Validation (spec §7.1) ─────────────────────────────────────────────────────────────────

/** Hard limits: a value outside these is rejected as a typo. */
export const HARD_LIMITS = {
  loadLb: { min: 20, max: 1100 },
  benchLb: { min: 20, max: 700 },
  cleanJerkLb: { min: 15, max: 500 },
  deadliftLb: { min: 45, max: 1100 },
  pressLb: { min: 10, max: 400 },
  thrusterLb: { min: 15, max: 225 },
  pullups: { min: 0, max: 100 },
  squatLowest: { min: 0, max: 40 },
  t3Reps: { min: 0, max: 300 },
  hspuReps: { min: 0, max: 100 },
  breaks: { min: 1, max: 15 },
  t5Seconds: { min: 150, max: 1800 },
  bodyweightLb: { min: 60, max: 500 },
  age: { min: 10, max: 100 },
} as const;

/**
 * Soft limits: possible but unusual. The result still saves and shows to the athlete, but
 * it's flagged and left out of community percentiles until an admin looks at it.
 */
export const SOFT_LIMITS = {
  benchPerBw: 2.4,
  cleanJerk15PerBw: 1.5,
  deadliftPerBw: 3.8,
  pullups: 60,
  squatLowest: 25,
  muReps: 60,
  hspuReps: 60,
  /** RX T5 faster than this is world-class territory. */
  t5RxMinSeconds: 200,
} as const;

// ── Profile: skills and energy systems (spec §5.1, a ShredStack design choice) ─────────────

/** Which number from a test feeds a domain: the test score or one of its components. */
export type MetricKey = "score" | "load" | "reps" | "squat";

export interface DomainDef {
  key: string;
  label: string;
  group: "skills" | "energy";
  /** Why these tests, in one line, for the Methodology page. */
  why: string;
  weights: Partial<Record<TestId, { weight: number; metric: MetricKey }>>;
}

/**
 * Spec §5.1 weights. Where a component fits the domain better than the multiplied score,
 * the domain uses the component: Strength uses bench and deadlift, Gymnastics uses the
 * pull-up, muscle-up and HSPU reps, Phosphagen uses the two 1-rep maxes.
 */
export const DOMAINS: DomainDef[] = [
  {
    key: "strength",
    label: "Strength",
    group: "skills",
    why: "Two 1-rep maxes (bench, deadlift) plus a heavy barbell for 15.",
    weights: { 1: { weight: 0.35, metric: "load" }, 2: { weight: 0.15, metric: "score" }, 4: { weight: 0.5, metric: "load" } },
  },
  {
    key: "power",
    label: "Power",
    group: "skills",
    why: "Clean & jerks move a load fast; the chipper rewards fast thrusters.",
    weights: { 2: { weight: 0.5, metric: "score" }, 5: { weight: 0.15, metric: "score" } },
  },
  {
    key: "stamina",
    label: "Stamina",
    group: "skills",
    why: "Every test ends with a max set or a long effort.",
    weights: {
      1: { weight: 0.15, metric: "score" },
      2: { weight: 0.2, metric: "score" },
      3: { weight: 0.4, metric: "score" },
      4: { weight: 0.1, metric: "score" },
      5: { weight: 0.15, metric: "score" },
    },
  },
  {
    key: "cardio",
    label: "Cardio endurance",
    group: "skills",
    why: "Tabata squats and the 800 m chipper are the two cardio-heavy tests.",
    weights: { 3: { weight: 0.3, metric: "squat" }, 5: { weight: 0.6, metric: "score" } },
  },
  {
    key: "coordination",
    label: "Coordination & accuracy",
    group: "skills",
    why: "Cycling a barbell, kipping through rings and controlling a handstand.",
    weights: {
      2: { weight: 0.4, metric: "score" },
      3: { weight: 0.3, metric: "reps" },
      4: { weight: 0.15, metric: "reps" },
      5: { weight: 0.1, metric: "score" },
    },
  },
  {
    key: "gymnastics",
    label: "Gymnastics (balance, agility)",
    group: "skills",
    why: "Pull-ups, muscle-ups, handstand push-ups and L pull-ups: body control.",
    weights: {
      1: { weight: 0.3, metric: "reps" },
      3: { weight: 0.5, metric: "reps" },
      4: { weight: 0.5, metric: "reps" },
      5: { weight: 0.2, metric: "score" },
    },
  },
  {
    key: "phosphagen",
    label: "Phosphagen (under ~10 s)",
    group: "energy",
    why: "The 1-rep maxes: all-out efforts of a few seconds.",
    weights: { 1: { weight: 0.5, metric: "load" }, 4: { weight: 0.5, metric: "load" } },
  },
  {
    key: "glycolytic",
    label: "Glycolytic (up to a few min)",
    group: "energy",
    why: "Max sets, 15 heavy reps, 4 minutes of muscle-ups and the chipper.",
    weights: {
      1: { weight: 0.15, metric: "reps" },
      2: { weight: 0.4, metric: "score" },
      3: { weight: 0.6, metric: "score" },
      4: { weight: 0.15, metric: "reps" },
      5: { weight: 0.4, metric: "score" },
    },
  },
  {
    key: "oxidative",
    label: "Oxidative (several min+)",
    group: "energy",
    why: "Only the 8-minute Tabata block and the chipper last long enough.",
    weights: { 3: { weight: 0.2, metric: "score" }, 5: { weight: 0.6, metric: "score" } },
  },
];

/** Of the ten general physical skills, these two aren't tested by this battery at all. */
export const UNMEASURED_SKILLS = [
  { key: "flexibility", label: "Flexibility" },
  { key: "speed", label: "Speed" },
] as const;

/** Component percentiles this far apart (in points) inside one multiplied test get a balance note. */
export const BALANCE_GAP_POINTS = 25;

/** Retest reminder: CrossFit suggests a 3–6 month practice block. */
export const RETEST_MONTHS = [3, 4, 5, 6] as const;
export const DEFAULT_RETEST_MONTHS = 3;
