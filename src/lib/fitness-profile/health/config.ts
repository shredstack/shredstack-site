/**
 * Health and habits (Phase 5 PR B, steps 5b and 5d): every constant the comparisons, the heart-health summary and the
 * saving switch use, each labelled with its source or "ShredStack judgment". Nothing here feeds a fitness score
 * (D-164). Docs: docs/how-fit-are-you/scoring-model.md#health-and-habits and data-and-privacy.md#health-and-habits.
 */
import type { AgeGroup } from "@/lib/fitness-test/config";
import { OSTCHEGA } from "@/lib/reference-data/config";

/** localStorage key of the on-device answer store. Its own key and version, separate from `ft.athlete.v1`. */
export const HEALTH_KEY = "ft.health.v1";

/**
 * The server-side switch for saving health answers (D-167: dev only until the lawyer signs off). Saving is on only
 * when this environment variable is exactly `HEALTH_SAVING_ON`; unset or anything else is off, so production stays
 * off unless someone sets it there. The API route reads it on every request; the pages (server components) read it
 * when they're rendered, which for these static pages is at build time, so a change takes effect on the next deploy.
 */
export const HEALTH_SAVING_ENV = "FITNESS_HEALTH_SAVING";
export const HEALTH_SAVING_ON = "on";

/** Whether saving health answers is switched on. Pass `process.env` on the server; never call it in the browser. */
export const healthSavingEnabled = (env: Record<string, string | undefined>): boolean => env[HEALTH_SAVING_ENV] === HEALTH_SAVING_ON;

/**
 * No health section under 18 (D-182, ShredStack judgment): every reference here (NHANES adults, the AHA blood-pressure
 * categories, NICE's adult waist bands, the adult sleep and activity guidelines, LE8's adult points) is for adults.
 */
export const MIN_AGE_FOR_HEALTH = 18;

// ── Plausibility bounds (ShredStack judgment: wide enough for athletes, narrow enough to catch typos) ───────────

export const BOUNDS = {
  restingHr: { min: 25, max: 200 },
  systolic: { min: 70, max: 260 },
  diastolic: { min: 30, max: 160 },
  /** Waist, cm (inches are converted first). */
  waistCm: { min: 40, max: 250 },
  /** Height, cm. */
  heightCm: { min: 120, max: 230 },
  sleepHours: { min: 0, max: 16 },
  exerciseDays: { min: 0, max: 7 },
  /** Minutes in a typical session. */
  exerciseMinutes: { min: 0, max: 300 },
  strengthDays: { min: 0, max: 7 },
  /** mg/dL. */
  totalCholesterol: { min: 50, max: 500 },
  hdl: { min: 10, max: 200 },
  fastingGlucose: { min: 40, max: 500 },
  /** %. */
  a1c: { min: 3, max: 20 },
} as const;

export const CM_PER_INCH = 2.54;

// ── Resting heart rate: Ostchega 2011 (NHSR 41, public domain), table `nhanes-rhr` ─────────────────────────────

export const HEALTH_RHR = { tableId: OSTCHEGA.tableId, metric: OSTCHEGA.metric } as const;

/**
 * Our age groups → the report's age row (like D-179 for Mandsager). 18–34 spans 16–19 and 20–39 and uses 20–39;
 * 60+ spans 60–79 and 80 and over and uses 60–79; both say the group spans rows. ShredStack judgment. With an exact
 * age, `rhrRowForAge` picks the row that contains it instead (16–19 for 18 and 19, 80+ for 80 and over).
 */
export const HEALTH_RHR_AGE_ROW: Record<AgeGroup, { row: string; spansRows: boolean } | null> = {
  u18: null,
  "18-34": { row: "20-39", spansRows: true },
  "35-39": { row: "20-39", spansRows: false },
  "40-44": { row: "40-59", spansRows: false },
  "45-49": { row: "40-59", spansRows: false },
  "50-54": { row: "40-59", spansRows: false },
  "55-59": { row: "40-59", spansRows: false },
  "60+": { row: "60-79", spansRows: true },
};

// ── HUNT non-exercise VO2max (Phase 5 PR B-2, D-190 to D-198) ─────────────────────────────────────────────────
//
// The estimate is computed on the device only, shown only on the "Among everyone your age" cardio card when there's
// no eligible run, and never feeds a CrossFitter domain, either overall, "most room to grow", the community build or
// analytics (D-164, D-195, D-206). Evidence and every source: docs/how-fit-are-you/research.md §8.5.
//
// VERIFIED IN THE PAPER: NO. Nes 2011 and Nes 2014 are paywalled and haven't been read (research.md §8.5). Every
// coefficient below is from open-access papers that restate them; where the paper itself differs, the paper wins.

/** One sex's fitted model: VO2peak (mL/kg/min) = intercept + age·age + pa·PA + body·(waist cm or BMI) + rhr·RHR. */
export interface HuntEquation {
  intercept: number;
  age: number;
  pa: number;
  body: number;
  rhr: number;
  /** Standard error of the estimate, mL/kg/min. */
  see: number;
  r2: number;
}

export interface HuntModelDef {
  /** The input the `body` coefficient multiplies. */
  body: "waist_cm" | "bmi";
  male: HuntEquation;
  female: HuntEquation;
  source: {
    citation: string;
    url: string;
    /** Open-access papers that print these coefficients (none is the original). */
    restatedIn: readonly string[];
    /** The coefficients were read in the original paper. */
    verifiedInPaper: boolean;
    /** Where the SEE and R² were read. */
    fitFrom: string;
  };
}

/**
 * The waist model (Nes et al. 2011, Med Sci Sports Exerc 43:2024–30), one equation per sex. Coefficients: Peterman
 * 2020 Table 1, identical in Øvretveit 2024, Kunutsor 2026 (women's intercept printed 74.74) and, for men, Førland
 * Havstad 2026. SEE and R²: the Nes 2011 abstract (primary). Waist in cm: inferred (a 90 cm waist gives a plausible
 * value, 35 in doesn't; HUNT measured "to the nearest centimeter"), not read in the paper.
 */
export const HUNT_WAIST: HuntModelDef = {
  body: "waist_cm",
  male: { intercept: 100.27, age: -0.296, pa: 0.226, body: -0.369, rhr: -0.155, see: 5.7, r2: 0.61 },
  female: { intercept: 74.736, age: -0.247, pa: 0.198, body: -0.259, rhr: -0.114, see: 5.14, r2: 0.56 },
  source: {
    citation: "Nes BM et al. Med Sci Sports Exerc 2011;43(11):2024–30",
    url: "https://doi.org/10.1249/MSS.0b013e31821d3f6f",
    restatedIn: [
      "https://doi.org/10.1161/JAHA.119.015117",
      "https://doi.org/10.1161/JAHA.123.034612",
      "https://doi.org/10.1016/j.mayocpiqo.2026.100741",
      "https://doi.org/10.1097/PR9.0000000000001447",
    ],
    verifiedInPaper: false,
    fitFrom: "Nes 2011 abstract, https://europepmc.org/article/MED/21502897",
  },
};

/**
 * The BMI model (Nes et al. 2014, Med Sci Sports Exerc 46:1159–65), used only when there's no waist but a height and a
 * bodyweight (D-190). Coefficients: Lerfald 2024 and Jalene 2026, Methods; SEE and R²: Jalene 2026 only.
 */
export const HUNT_BMI: HuntModelDef = {
  body: "bmi",
  male: { intercept: 92.05, age: -0.327, pa: 0.257, body: -0.933, rhr: -0.167, see: 5.8, r2: 0.59 },
  female: { intercept: 70.77, age: -0.244, pa: 0.213, body: -0.749, rhr: -0.107, see: 5.1, r2: 0.57 },
  source: {
    citation: "Nes BM et al. Med Sci Sports Exerc 2014;46(6):1159–65",
    url: "https://doi.org/10.1249/MSS.0000000000000219",
    restatedIn: ["https://doi.org/10.1093/gerona/glae161", "https://doi.org/10.1371/journal.pone.0353453"],
    verifiedInPaper: false,
    fitFrom: "Jalene 2026, Methods, https://doi.org/10.1371/journal.pone.0353453",
  },
};

/**
 * The activity index in the Nes model, 0–45: frequency × intensity × duration (D-192). Scores: Rasch-Halvorsen 2019,
 * Methods ("assigned concordant with a non-exercise V̇O2peak prediction model from HUNT3", citing Nes 2011),
 * https://doi.org/10.1186/s12890-018-0762-x; consistent with Peterman 2020 Table 3 ("Scale, 0–45"). Not the older
 * 0–15 HUNT index. Verified in the paper: no.
 */
export const HUNT_PA = {
  /** HUNT's "How frequently do you exercise?": never or less than weekly 0, once a week 1, 2–3 times 2, almost every day 3. */
  frequency: { never: 0, weekly: 1, twoToThree: 2, almostDaily: 3 },
  /** "How hard do you push yourself?": PR B's easy, hard and near-exhaustion answers are HUNT's three, in plainer words. */
  intensity: { easy: 0, hard: 5, max: 10 },
  /** "How long does each session last?": under 30 minutes 1, 30 minutes or more 1.5 (HUNT's own boundary). */
  duration: { under: 1, atLeast: 1.5, cutoffMinutes: 30 },
  /** The top of the index (3 × 10 × 1.5). The card says so when an athlete is there (D-196). */
  max: 45,
  source: { url: "https://doi.org/10.1186/s12890-018-0762-x", verifiedInPaper: false },
} as const;

/**
 * PR B's "days a week with at least moderate exercise" → HUNT's frequency score (D-192). 0, 1, 2–3 and 6–7 map to
 * HUNT's answers. 4–5 days has no HUNT answer (between "2–3 times a week" and "almost every day"): 2.5, with a uniform
 * spread one frequency step wide (SD 1/√12) added to the error. ShredStack judgment.
 */
export const HUNT_DAYS_TO_FREQUENCY: Readonly<Record<number, { score: number; spread: number }>> = {
  0: { score: 0, spread: 0 },
  1: { score: 1, spread: 0 },
  2: { score: 2, spread: 0 },
  3: { score: 2, spread: 0 },
  4: { score: 2.5, spread: 1 },
  5: { score: 2.5, spread: 1 },
  6: { score: 3, spread: 0 },
  7: { score: 3, spread: 0 },
};

/**
 * With an age group and no exact age, the model uses the group's midpoint and adds its spread to the error (D-191):
 * uniform over [from, to) years, SD (to − from)/√12. 60+ is treated as 60–70, the decade `EVERYONE_AGE_ROW` already
 * uses for it. ShredStack judgment.
 */
export const HUNT_AGE_GROUP_SPAN: Record<AgeGroup, { from: number; to: number } | null> = {
  u18: null,
  "18-34": { from: 18, to: 35 },
  "35-39": { from: 35, to: 40 },
  "40-44": { from: 40, to: 45 },
  "45-49": { from: 45, to: 50 },
  "50-54": { from: 50, to: 55 },
  "55-59": { from: 55, to: 60 },
  "60+": { from: 60, to: 70 },
};

/**
 * A missing resting heart rate is filled with the median of the athlete's `nhanes-rhr` row (Ostchega 2011, the row
 * `rhrRow` picks), with SD ≈ (p75 − p25) / `iqrPerSd` of that row in the error (D-193). 1.349 is the normal
 * distribution's interquartile range in SDs (a normal approximation, ShredStack judgment). No adjustment for
 * activity: no usable source gives resting heart rate by activity level.
 */
export const HUNT_RHR_FILL = { centre: 50, low: 25, high: 75, iqrPerSd: 1.349 } as const;

// ── Blood pressure: 2025 AHA/ACC guideline categories (unchanged from 2017) ─────────────────────────────────────

/**
 * heart.org "Understanding Blood Pressure Readings" chart (2025 AHA/ACC guideline, doi:10.1161/CIR.0000000000001356):
 * Normal <120 and <80; Elevated 120–129 and <80; Stage 1 130–139 or 80–89; Stage 2 ≥140 or ≥90. The higher category
 * of the two numbers wins. https://www.heart.org/en/health-topics/high-blood-pressure/understanding-blood-pressure-readings
 */
export const BP_CATEGORIES = [
  { key: "normal", systolicBelow: 120, diastolicBelow: 80 },
  { key: "elevated", systolicBelow: 130, diastolicBelow: 80 },
  { key: "stage_1", systolicBelow: 140, diastolicBelow: 90 },
  { key: "stage_2", systolicBelow: Infinity, diastolicBelow: Infinity },
] as const;
export type BpCategory = (typeof BP_CATEGORIES)[number]["key"];

/** Same chart: "Severe hypertension": higher than 180 and/or higher than 120. The only place the copy is urgent. */
export const BP_SEVERE = { systolicAbove: 180, diastolicAbove: 120 } as const;

/** NCHS Data Brief 511 (Aug 2021–Aug 2023): 47.7% of US adults have hypertension (≥130/≥80 or on medication). */
export const US_HYPERTENSION_SHARE = { percent: 47.7, years: "2021–2023", url: "https://www.cdc.gov/nchs/products/databriefs/db511.htm" } as const;

// ── Waist-to-height ratio: NICE NG246 (2025) recommendation 1.9.14 ─────────────────────────────────────────────

/**
 * NICE NG246 1.9.14: 0.4–0.49 "healthy central adiposity", 0.5–0.59 "increased central adiposity", 0.6 or more "high
 * central adiposity", for adults with a BMI under 35, including people with high muscle mass. Below 0.4 NICE gives no
 * band; we show the ratio without one. https://www.nice.org.uk/guidance/ng246/chapter/Identifying-and-assessing-overweight-obesity-and-central-adiposity
 */
export const WHTR_BANDS = [
  { key: "under_bands", from: 0 },
  { key: "healthy", from: 0.4 },
  { key: "increased", from: 0.5 },
  { key: "high", from: 0.6 },
] as const;
export type WhtrBand = (typeof WHTR_BANDS)[number]["key"];

// ── Sleep: AASM/SRS consensus (Watson et al. 2015, doi:10.5664/jcsm.4758) ──────────────────────────────────────

/** "Adults should sleep 7 or more hours per night on a regular basis." */
export const SLEEP_RECOMMENDED_HOURS = 7;

// ── Activity: 2018 Physical Activity Guidelines; LE8's counting rule ─────────────────────────────────────────

/** PAG 2018 (odphp.health.gov "Top 10 Things to Know"): at least 150 minutes of moderate-intensity aerobic activity a week. */
export const PAG_AEROBIC_MINUTES = 150;
/** Same page: muscle-strengthening activity at least 2 days a week. */
export const PAG_STRENGTH_DAYS = 2;
/** LE8 Table 1 notes (Lloyd-Jones 2022): "each minute of vigorous activity should count as 2 minutes". */
export const VIGOROUS_MINUTE_WEIGHT = 2;
/** Which answers to "how hard" count as vigorous. ShredStack judgment, from HUNT's intensity wording (Nes 2011). */
export const VIGOROUS_INTENSITIES = ["hard", "max"] as const;
/** NHIS 2020 (CDC FastStats "Exercise or Physical Activity"): 24.2% of US adults met both parts of the guidelines. */
export const US_MEET_BOTH_PAG = { percent: 24.2, year: 2020, url: "https://www.cdc.gov/nchs/fastats/exercise.htm" } as const;

// ── Heart-health summary: Life's Essential 8 points (Lloyd-Jones et al. 2022, Circulation 146:e18, Table 1) ────

/**
 * Adult points for each measure, from Table 1. `atLeast` bands are checked from the top; the first that matches wins.
 * The summary never uses the LE8 name (D-165): the AHA owns it. doi:10.1161/CIR.0000000000001078.
 */
export const LE8 = {
  /** Moderate-equivalent minutes a week (vigorous × 2). */
  activity: [
    { atLeast: 150, points: 100 },
    { atLeast: 120, points: 90 },
    { atLeast: 90, points: 80 },
    { atLeast: 60, points: 60 },
    { atLeast: 30, points: 40 },
    { atLeast: 1, points: 20 },
    { atLeast: 0, points: 0 },
  ],
  nicotine: { never: 100, quit_5y_plus: 75, quit_1_to_5y: 50, quit_under_1y: 25, vape: 25, smoke: 0 },
  /** "Subtract 20 points (unless score is 0) for living with active indoor smoker in home." */
  nicotineIndoorSmokerPenalty: 20,
  /** Hours a night: 7–<9 → 100; 9–<10 → 90; 6–<7 → 70; 5–<6 or ≥10 → 40; 4–<5 → 20; <4 → 0. */
  sleep: [
    { from: 7, below: 9, points: 100 },
    { from: 9, below: 10, points: 90 },
    { from: 6, below: 7, points: 70 },
    { from: 5, below: 6, points: 40 },
    { from: 10, below: Infinity, points: 40 },
    { from: 4, below: 5, points: 20 },
    { from: 0, below: 4, points: 0 },
  ],
  /** Non-HDL cholesterol, mg/dL: <130 → 100; 130–159 → 60; 160–189 → 40; 190–219 → 20; ≥220 → 0. */
  nonHdl: [
    { below: 130, points: 100 },
    { below: 160, points: 60 },
    { below: 190, points: 40 },
    { below: 220, points: 20 },
    { below: Infinity, points: 0 },
  ],
  /** "If drug-treated level, subtract 20 points" (lipids and blood pressure). Floored at 0: ShredStack judgment. */
  treatedPenalty: 20,
  /** No diabetes: FBG <100 (or HbA1c <5.7) → 100; FBG 100–125 (or HbA1c 5.7–6.4) → 60 ("prediabetes" in Table 1). */
  glucoseNoDiabetes: { fastingBelow: 100, a1cBelow: 5.7, points: 100, prediabetesFastingBelow: 126, prediabetesA1cBelow: 6.5, prediabetesPoints: 60 },
  /** Diabetes, by HbA1c: <7.0 → 40; 7.0–7.9 → 30; 8.0–8.9 → 20; 9.0–9.9 → 10; ≥10.0 → 0. */
  glucoseDiabetesA1c: [
    { below: 7, points: 40 },
    { below: 8, points: 30 },
    { below: 9, points: 20 },
    { below: 10, points: 10 },
    { below: Infinity, points: 0 },
  ],
  /** <120/<80 → 100; 120–129/<80 → 75; 130–139 or 80–89 → 50; 140–159 or 90–99 → 25; ≥160 or ≥100 → 0. */
  bp: [
    { systolicBelow: 120, diastolicBelow: 80, points: 100 },
    { systolicBelow: 130, diastolicBelow: 80, points: 75 },
    { systolicBelow: 140, diastolicBelow: 90, points: 50 },
    { systolicBelow: 160, diastolicBelow: 100, points: 25 },
    { systolicBelow: Infinity, diastolicBelow: Infinity, points: 0 },
  ],
} as const;

/**
 * The eight measures, in the paper's order. Diet is never asked (no licensed short diet questionnaire yet, D-166) and
 * BMI is never scored (D-181: a poor guide for muscular athletes), so the summary counts at most 6 of 8 and is never
 * compared with the US mean (D-165 allows that only with all 8).
 */
export const HEART_MEASURES = ["diet", "activity", "nicotine", "sleep", "bmi", "lipids", "glucose", "bp"] as const;
export type HeartMeasure = (typeof HEART_MEASURES)[number];
export const NEVER_SCORED: readonly HeartMeasure[] = ["diet", "bmi"];

// ── Nutrition habits (D-166) ──────────────────────────────────────────────────────────────────────────────────

/** Lee SH et al., MMWR 2022;71(1):1–9: in 2019, 12.3% of US adults met the fruit recommendation and 10.0% the vegetable one. */
export const US_FRUIT_VEG = { fruitPercent: 12.3, vegetablePercent: 10.0, year: 2019, url: "https://www.cdc.gov/mmwr/volumes/71/wr/mm7101a1.htm" } as const;

/**
 * Support links on the static REDs note. Each was opened and checked on 2026-12-11 (research.md §10). NEDA's helpline
 * closed in 2023 and isn't listed.
 */
export const SUPPORT_LINKS = [
  { key: "alliance", url: "https://www.allianceforeatingdisorders.com/" },
  { key: "988", url: "https://988lifeline.org/" },
  { key: "dietitian", url: "https://www.eatright.org/find-a-nutrition-expert" },
  { key: "beat", url: "https://www.beateatingdisorders.org.uk/get-information-and-support/get-help-for-myself/support-now/" },
] as const;
export const SUPPORT_LINKS_CHECKED = "2026-12-11";
