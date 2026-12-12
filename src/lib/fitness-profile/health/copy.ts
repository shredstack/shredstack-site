/**
 * Every string the "Health and habits" section shows (Phase 5 PR B). Covered by the copy scans
 * (tests/fitness-profile/health-copy.test.ts): product.md's banned words, missing data says "yet" or "add", no
 * "you should", never "anonymous", and D-166's nutrition safety rules (no weight, calorie or body-fat targets, no
 * g/kg, no good or bad foods, no ranking against others). The consent card and its lines are DRAFTS for Sarah and a
 * privacy lawyer (D-167).
 */
import type { NutritionQuestion } from "./answers";
import type { BpCategory, HeartMeasure, WhtrBand } from "./config";
import { PAG_AEROBIC_MINUTES, PAG_STRENGTH_DAYS, SLEEP_RECOMMENDED_HOURS, US_FRUIT_VEG, US_HYPERTENSION_SHARE, US_MEET_BOTH_PAG, BP_SEVERE } from "./config";
import type { GlucoseCategory, NicotineComparison } from "./compare";
import type { HuntMissing, HuntModel } from "./hunt";
import type { MeasureReason } from "./summary";

// ── Section ───────────────────────────────────────────────────────────────────────────────────────────────────

export const SECTION_TITLE = "Health and habits";
/** DRAFT for the lawyer (D-167, D-197): "never change any fitness number" stopped being true with the HUNT estimate. */
export const SECTION_LEAD =
  "Optional. Answer as much or as little as you like: every question has “I don't know”. These answers stay on this device unless you choose to save them, and they never change your CrossFitter scores. With no run time, a few of them give a rough cardio estimate above.";
export const OPEN_BUTTON = "Add health and habit answers";
export const HIDE_BUTTON = "Hide questions";
export const SHOW_BUTTON = "Edit answers";
export const CLEAR_BUTTON = "Clear my health answers on this device";
export const CLEARED_NOTE = "Cleared. Nothing from this section is left on this device.";
export const NOT_ADVICE = "Information, not medical advice or a diagnosis. Your doctor can tell you what any of this means for you.";
export const NEVER_CHANGES_FITNESS = "None of these answers changes your fitness scores, areas or overall.";
export const DONT_KNOW = "I don't know";
export const PREFER_NOT = "I don't know / prefer not to say";
export const YES = "Yes";
export const NO = "No";

export const GROUPS = {
  heart: "Heart and body",
  activity: "Sleep and activity",
  nicotine: "Nicotine",
  labs: "Recent lab results",
  nutrition: "Nutrition habits",
  summary: "Heart-health summary",
} as const;

// ── Questions ─────────────────────────────────────────────────────────────────────────────────────────────────

export const Q = {
  resting_hr: { label: "Resting heart rate (beats per minute)", help: "From a watch, or count your pulse at the wrist for 30 seconds and double it, after sitting quietly for about 5 minutes." },
  resting_hr_source: { label: "Where did that number come from?", options: { watch: "A watch or fitness tracker", pulse: "I counted my pulse" } },
  bp: { label: "Your most recent blood pressure", systolic: "Systolic (top number)", diastolic: "Diastolic (lower number)" },
  bp_when: { label: "When was it taken?", options: { under_1y: "In the last year", "1_to_2y": "1 to 2 years ago", over_2y: "More than 2 years ago" } },
  bp_meds: { label: "Do you take medicine for blood pressure?" },
  waist: {
    label: "Waist",
    help: "Find your lowest rib and the top of your hip bone. Wrap a tape measure around your waist midway between them (just above the belly button), breathe out naturally, then measure. Use the same units for height.",
  },
  height: { label: "Height" },
  sleep_hours: { label: "Hours of sleep on a typical night" },
  exercise_days: { label: "Days a week you exercise at least moderately (enough to breathe harder)" },
  exercise_minutes: { label: "Minutes on a typical one of those days" },
  exercise_intensity: {
    label: "How hard, usually?",
    options: { easy: "Easy: I don't get out of breath or sweat", hard: "Hard: I'm out of breath and sweating", max: "Near exhaustion" },
  },
  strength_days: { label: "Days a week with strength or muscle-strengthening work" },
  nicotine: {
    label: "Cigarettes, vapes or other nicotine",
    options: {
      never: "Never",
      quit_5y_plus: "Quit 5 or more years ago",
      quit_1_to_5y: "Quit 1 to 5 years ago",
      quit_under_1y: "Quit less than a year ago",
      vape: "I vape (e-cigarettes)",
      smoke: "I smoke",
    },
  },
  smoker_at_home: { label: "Does anyone smoke indoors where you live?" },
  labs: { label: "Do you have recent lab results for cholesterol or blood sugar?", yes: "I have recent results", no: "Not now" },
  labs_units: "Enter the numbers in mg/dL and %, as US lab reports show them.",
  total_cholesterol: { label: "Total cholesterol (mg/dL)" },
  hdl: { label: "HDL cholesterol (mg/dL)" },
  cholesterol_meds: { label: "Do you take medicine for cholesterol?" },
  diabetes: { label: "Has a doctor told you that you have diabetes?" },
  fasting_glucose: { label: "Fasting glucose (mg/dL)" },
  a1c: { label: "HbA1c (%)" },
} as const;

export const UNIT_LABELS = { cm: "cm", in: "in" } as const;

export const NUTRITION_QUESTION_COPY: Record<NutritionQuestion, { label: string; options: Record<string, string> }> = {
  fruit: { label: "Fruit servings on a typical day", options: { "0": "0", "1": "1", "2": "2", "3_plus": "3 or more" } },
  vegetables: { label: "Vegetable servings on a typical day", options: { "0": "0", "1": "1", "2": "2", "3": "3", "4_plus": "4 or more" } },
  whole_foods: {
    label: "Whole grains, beans, nuts or seeds",
    options: { rarely: "Rarely", few_a_week: "A few times a week", once_a_day: "About once a day", more_than_once_a_day: "More than once a day" },
  },
  protein_meals: { label: "Meals or snacks a day with a palm-sized portion of protein", options: { "0_1": "0 to 1", "2": "2", "3": "3", "4_plus": "4 or more" } },
  carbs_hard_days: { label: "Carbohydrate around hard training days", options: { usually: "Usually", sometimes: "Sometimes", rarely: "Rarely" } },
  sugary: { label: "Sugary drinks, sweets or fast food", options: { rarely: "Rarely", "1_3_a_week": "1 to 3 times a week", "4_6_a_week": "4 to 6 times a week", daily: "Daily" } },
  alcohol: { label: "Alcoholic drinks in a typical week", options: { "0": "0", "1_3": "1 to 3", "4_7": "4 to 7", "8_14": "8 to 14", "15_plus": "15 or more" } },
  creatine: { label: "Do you take creatine?", options: { yes: "Yes", no: "No" } },
};

// ── Comparisons ───────────────────────────────────────────────────────────────────────────────────────────────

const sexWord = (sex: "female" | "male") => (sex === "female" ? "women" : "men");
const ageWords = (row: string) => (row.endsWith("+") ? `${row.slice(0, -1)} and over` : row.replace("-", "–"));

export const RHR_COMPARED_WITH = "Compared with US adults without a condition or medication affecting pulse: a seated pulse counted at the wrist (NHANES 1999–2008, Ostchega et al. 2011).";
export const RHR_ATHLETE_NOTE = "A low resting heart rate is common in trained athletes.";
export const RHR_WATCH_NOTE = "A watch's overnight or all-day reading usually runs lower than a seated pulse, which is what the survey counted, so this may place you a little lower than a seated count would.";
export const RHR_NEEDS_SEX = "Add your sex in About you to see where this sits among US adults.";
export const RHR_NEEDS_AGE = "Add your age in About you to see where this sits among US adults.";
export const RHR_LOADING = "Loading the US comparison…";
export const RHR_UNAVAILABLE = "The US comparison isn't loaded yet. Retry to add it.";
export const RETRY = "Retry";

export function rhrLine(bpm: number, lowerThan: number, clamped: "lowest" | "highest" | null, sex: "female" | "male", row: string): string {
  const who = `US ${sexWord(sex)} aged ${ageWords(row)}`;
  if (clamped === "lowest") return `${bpm} beats per minute: lower than at least ${lowerThan}% of ${who}.`;
  if (clamped === "highest") return `${bpm} beats per minute: higher than at least ${100 - lowerThan}% of ${who}.`;
  return lowerThan >= 50 ? `${bpm} beats per minute: lower than about ${lowerThan}% of ${who}.` : `${bpm} beats per minute: higher than about ${100 - lowerThan}% of ${who}.`;
}
export const rhrSpansRowsNote = (row: string) => `Your age group spans two of the survey's age bands; this uses ${ageWords(row)}.`;

export const BP_NAMES: Record<BpCategory, string> = {
  normal: "Normal",
  elevated: "Elevated",
  stage_1: "High blood pressure, stage 1",
  stage_2: "High blood pressure, stage 2",
};
export const bpLine = (systolic: number, diastolic: number, category: BpCategory) => `${systolic}/${diastolic}: ${BP_NAMES[category]} (2025 AHA/ACC guideline categories).`;
export const BP_DISCUSS = "Worth discussing with your doctor.";
export const BP_SEVERE_TEXT = `That's above ${BP_SEVERE.systolicAbove}/${BP_SEVERE.diastolicAbove}, the guideline's severe level. Wait a minute and measure again. If it's still this high and you have no symptoms, call your doctor. If you have chest pain, shortness of breath, back pain, numbness, weakness, a change in vision or difficulty speaking, call 911.`;
export const BP_OLD = "This reading is more than 2 years old; a newer one would help.";
export const BP_ON_MEDS = "On medication, this describes your treated reading.";
export const BP_POPULATION = `About ${US_HYPERTENSION_SHARE.percent}% of US adults have high blood pressure (130/80 or higher, or on medication; NHANES ${US_HYPERTENSION_SHARE.years}).`;

export const WHTR_NAMES: Record<WhtrBand, string> = {
  under_bands: "under NICE's bands, which start at 0.4",
  healthy: "healthy central adiposity (0.4 to 0.49): no increased health risks",
  increased: "increased central adiposity (0.5 to 0.59): increased health risks",
  high: "high central adiposity (0.6 or more): further increased health risks",
};
export const whtrLine = (ratio: number, band: WhtrBand) => `Waist-to-height ratio ${ratio.toFixed(2)}: ${WHTR_NAMES[band]} (NICE, 2025).`;
export const WHTR_WHY =
  "NICE uses this ratio for adults with a BMI under 35, including people with a lot of muscle, because it reflects fat around the middle rather than total weight. NICE's advice: keep your waist to less than half your height.";
export const WHTR_NEEDS_HEIGHT = "Add your height to see your waist-to-height ratio.";
export const WHTR_NEEDS_WAIST = "Add your waist to see your waist-to-height ratio.";

export const sleepLine = (hours: number, meets: boolean) =>
  meets
    ? `${hours} hours: meets the ${SLEEP_RECOMMENDED_HOURS} or more hours a night recommended for adults (AASM and Sleep Research Society).`
    : `${hours} hours: under the ${SLEEP_RECOMMENDED_HOURS} or more hours a night recommended for adults (AASM and Sleep Research Society).`;

export const MET = "Met";
export const NOT_YET = "Not yet";
export const activityMinutesLine = (m: number) => `About ${m} minutes a week of moderate-equivalent exercise (harder minutes count double).`;
export const AEROBIC_MET = `That meets the 2018 Physical Activity Guidelines' ${PAG_AEROBIC_MINUTES} minutes a week.`;
export const AEROBIC_NOT_YET = `The 2018 Physical Activity Guidelines suggest at least ${PAG_AEROBIC_MINUTES} minutes a week.`;
export const AEROBIC_ADD = "Add days, minutes and how hard to see your weekly minutes.";
export const strengthLine = (days: number, met: boolean) =>
  met ? `Strength work ${days} days a week: meets the guidelines' ${PAG_STRENGTH_DAYS} days.` : `Strength work ${days} days a week: the guidelines suggest at least ${PAG_STRENGTH_DAYS} days.`;
export const STRENGTH_ADD = "Add your strength days to see the second part of the guidelines.";
export const ACTIVITY_POPULATION = `About ${US_MEET_BOTH_PAG.percent}% of US adults met both parts in ${US_MEET_BOTH_PAG.year} (National Health Interview Survey).`;

export const NICOTINE_NAMES: Record<Extract<NicotineComparison, { status: "ok" }>["category"], string> = {
  never: "Never used nicotine",
  quit_5y_plus: "Quit 5 or more years ago",
  quit_1_to_5y: "Quit 1 to 5 years ago",
  quit_under_1y: "Quit less than a year ago",
  vape: "Currently vaping",
  smoke: "Currently smoking",
};
export const nicotineLine = (category: keyof typeof NICOTINE_NAMES) => `${NICOTINE_NAMES[category]}.`;
export const NICOTINE_HOME = "Living with someone who smokes indoors also counts in the published heart-health scoring.";

export const nonHdlLine = (n: number) => `Non-HDL cholesterol ${n} mg/dL (total minus HDL).`;
export const LIPIDS_ON_MEDS = "On medication, this is your treated level.";
export const GLUCOSE_NAMES: Record<GlucoseCategory, string> = {
  normal: "Blood sugar in the normal range (fasting under 100 mg/dL, or HbA1c under 5.7%).",
  prediabetes: "Blood sugar in the prediabetes range (fasting 100 to 125 mg/dL, or HbA1c 5.7 to 6.4%). Worth discussing with your doctor.",
  above_prediabetes: "Blood sugar at or above 126 mg/dL fasting or 6.5% HbA1c, without a diabetes diagnosis. Worth discussing with your doctor soon.",
  diabetes: "With diabetes, the published heart-health scoring uses your HbA1c.",
};
export const LABS_ADD = "Add total and HDL cholesterol, or a glucose or HbA1c value, to see them here.";

// ── Heart-health summary (unbranded, D-165) ───────────────────────────────────────────────────────────────────

export const SUMMARY_SOURCE = "Scored using published AHA thresholds (Lloyd-Jones et al., Circulation, 2022): 0 to 100 points per measure.";
export const summaryCountLine = (counted: number, of: number) => `${counted} of ${of} measures`;
export const summaryAverageLine = (average: number, counted: number) => `Average ${average} of 100 points across the ${counted} ${counted === 1 ? "measure" : "measures"} you answered.`;
export const SUMMARY_NOT_COMPARED =
  "Not compared with the US average: that needs all 8 measures, and this summary leaves out diet (not asked yet) and body mass index (a rough guide for muscular athletes).";
export const SUMMARY_EMPTY = "No measures yet: add answers above to see this summary.";
export const MEASURE_NAMES: Record<HeartMeasure, string> = {
  diet: "Diet",
  activity: "Physical activity",
  nicotine: "Nicotine",
  sleep: "Sleep",
  bmi: "Body mass index",
  lipids: "Cholesterol (non-HDL)",
  glucose: "Blood sugar",
  bp: "Blood pressure",
};
export function measureReasonText(measure: HeartMeasure, reason: MeasureReason): string {
  if (reason === "not_scored") return measure === "diet" ? "Not asked yet: there's no licensed short diet questionnaire here yet." : "Not scored here: it reads high for muscular athletes.";
  if (reason === "not_scorable") return measure === "glucose" ? "Not scored from these answers yet: add an HbA1c, or discuss the result with your doctor." : "Not scored from these answers yet.";
  return "Add an answer above to include this.";
}
export const pointsLine = (points: number) => `${points} points`;

// ── Nutrition (D-166) ─────────────────────────────────────────────────────────────────────────────────────────

export const NUTRITION_LEAD =
  "Habits, not a score: short questions in our own words, citing public guidelines. This isn't a validated dietary assessment, and nothing here is scored or compared with anyone else's diet.";

/** One neutral line per question, shown once it's answered. Comparisons are with US adults, never other athletes. */
export const NUTRITION_NOTES: Record<NutritionQuestion, string> = {
  fruit: `Compared with US adults: about ${US_FRUIT_VEG.fruitPercent}% met the fruit recommendation in ${US_FRUIT_VEG.year} (CDC MMWR, 2022).`,
  vegetables: `Compared with US adults: about ${US_FRUIT_VEG.vegetablePercent}% met the vegetable recommendation in ${US_FRUIT_VEG.year} (CDC MMWR, 2022).`,
  whole_foods: "The Dietary Guidelines for Americans encourage whole grains, beans, nuts and seeds.",
  protein_meals: "Many sports-nutrition guidelines suggest spreading protein across the day's meals and snacks (ISSN position stand, 2017).",
  carbs_hard_days: "Many guidelines suggest more carbohydrate around hard training: high-intensity work runs largely on it (ACSM, Academy of Nutrition and Dietetics and Dietitians of Canada, 2016).",
  sugary: "The Dietary Guidelines for Americans suggest limiting added sugars.",
  alcohol: "Information only: in a small study, alcohol after training lowered muscle protein synthesis (Parr et al., 2014).",
  creatine: "Information only: the ISSN position stand covers creatine's use and safety.",
};

export const REDS_TITLE = "Eating enough to train";
export const REDS_TEXT =
  "Training hard while eating too little can affect your energy, hormones, bones and injury risk (relative energy deficiency in sport, REDs). If that sounds familiar, a doctor or a sports dietitian can help.";
export const SUPPORT_LINK_TEXT: Record<"alliance" | "988" | "dietitian" | "beat", string> = {
  alliance: "Alliance for Eating Disorders helpline: (866) 662-1235, weekdays 9am to 7pm Eastern (not a crisis line)",
  "988": "988 Suicide & Crisis Lifeline: call or text 988, any time",
  dietitian: "Find a registered dietitian (Academy of Nutrition and Dietetics)",
  beat: "Beat, in the UK: 0808 801 0677",
};
export const REDS_EMERGENCY = "In an emergency, call 911.";

// ── The cardio estimate from answers (Phase 5 PR B-2, D-196) ──────────────────────────────────────────────────────

/** Under the cardio card's headline, with the Model estimate badge. */
export const HUNT_LABEL = "Estimated from your answers";
/** Always on the card. */
export const HUNT_ALWAYS_NOTE = "A rough estimate from a model built on healthy Norwegian adults (the HUNT Study). A 5 km or 1-mile run time gives a better one.";
/** "Estimated VO2max about 38–50 mL/kg/min, from your answers (age, waist, resting heart rate, exercise)." Ends as whole numbers, like the run card. */
export const huntEstimateText = (low: number, high: number, model: HuntModel, rhrFilled: boolean) =>
  `Estimated VO2max about ${Math.round(low)}–${Math.round(high)} mL/kg/min, from your answers (age, ${model === "waist" ? "waist" : "height and weight"}, ${rhrFilled ? "a typical resting heart rate" : "resting heart rate"}, exercise).`;
/** D-193. `shift` is the filled value's SD times the model's coefficient (about 2 for men, 1 for women). */
export const huntTypicalRhrNote = (sex: "female" | "male", row: string, shift: number) =>
  `You didn't add a resting heart rate, so this uses the typical one for US ${sexWord(sex)} aged ${ageWords(row)}. Adding yours can move it by about ${Math.max(1, Math.round(shift))}.`;
export const HUNT_BMI_NOTE = "This uses your height and weight. If you carry a lot of muscle it can read low: adding your waist gives a better estimate.";
export const HUNT_TOP_OF_SCALE_NOTE = "You're at the top of the exercise scale this model uses, so if you train more than that, it may understate you.";

/** What to add, by answer. */
export const HUNT_MISSING: Record<HuntMissing, string> = {
  exercise_days: "how many days a week you exercise",
  exercise_minutes: "how long a session lasts",
  exercise_intensity: "how hard you usually go",
  body: "your waist (or your height, with your bodyweight in About you)",
  height: "your waist (or your height)",
  bodyweight: "your waist (or your bodyweight in About you)",
};
const listWords = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
/** Answers incomplete, no run: the card's message, with a link that opens Health and habits. */
export const huntIncomplete = (missing: readonly HuntMissing[]) =>
  `Add a 5 km or 1-mile run time, or add ${listWords(missing.map((m) => HUNT_MISSING[m]))} in Health and habits below for a rough estimate.`;
export const HUNT_OPEN_HEALTH_LINK = "Open Health and habits";
export const HUNT_RHR_TABLE_UNAVAILABLE = "The typical US resting heart rate isn't loaded yet. Retry, or add yours in Health and habits below.";
/** On the overall among everyone, when the cardio card shows the estimate from answers (D-206): it doesn't count there. */
export const HUNT_OVERALL_NEEDS_RUN =
  "An overall among everyone needs a cardio result from a run time: the estimate from your answers is too rough to count toward it. Add a 5 km or 1-mile run time to see it.";
/** In Health and habits, when the cardio card uses these answers. */
export const HUNT_POINTER = "With no run time, your exercise and body answers give a rough cardio estimate in “Among everyone your age”.";

// ── Saving with its own consent (D-167): DRAFT wording ────────────────────────────────────────────────────────

export const HEALTH_CONSENT_COPY = {
  draft: "Draft wording, under review.",
  title: "Save your health answers?",
  kept: "What's kept: the answers in this section (numbers and choices only), with this browser's profile id.",
  why: "Why: so they come back on your other devices after you sign in, and you don't have to answer again.",
  notKept: "Not linked to your name or email. Never in community percentiles, analytics or ads, and never sold.",
  delete: "Delete them here any time, or with “Delete my data”. Saying no keeps everything on this device and sends nothing.",
  yes: "Save my health answers",
  no: "Keep them on this device",
  optInLabel: "Also let ShredStack use my saved health answers, not linked to my name or email, to improve how fitness is estimated.",
  optInNote: "Separate from saving, and off unless you tick it. Nothing uses these answers yet; this records your choice.",
  savedYes: "Your health answers are saved with your profile.",
  savedNo: "Your health answers stay on this device.",
  saving: "Saving…",
  saved: "Saved.",
  notSaved: "Not saved yet. Your answers are still on this device; we'll try again when you change one.",
  changeYes: "Save my health answers",
  withdraw: "Stop saving and delete the saved copy",
  withdrawn: "Saved copy deleted. Your answers are still on this device.",
} as const;
