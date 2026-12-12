/** Synthetic health answers for the Phase 5 PR B tests. Every value here is made up; none is anyone's real data. */
import { EMPTY_ANSWERS, type HealthAnswers } from "@/lib/fitness-profile/health";
import * as T from "@/lib/fitness-profile/health/copy";
import { BP_CATEGORIES, HEART_MEASURES, WHTR_BANDS, type HeartMeasure } from "@/lib/fitness-profile/health/config";
import { NICOTINE, NUTRITION_QUESTIONS } from "@/lib/fitness-profile/health/answers";
import type { MeasureReason } from "@/lib/fitness-profile/health/summary";

export const answers = (over: Partial<HealthAnswers> = {}): HealthAnswers => ({ ...EMPTY_ANSWERS, ...over, nutrition: { ...EMPTY_ANSWERS.nutrition, ...(over.nutrition ?? {}) } });

/** A synthetic athlete who answered everything. */
export const FULL: HealthAnswers = answers({
  resting_hr: 58,
  resting_hr_source: "watch",
  bp: { systolic: 118, diastolic: 76 },
  bp_when: "under_1y",
  bp_meds: "no",
  waist: { value: 30, unit: "in" },
  height: { value: 66, unit: "in" },
  sleep_hours: 7.5,
  exercise_days: 5,
  exercise_minutes: 60,
  exercise_intensity: "hard",
  strength_days: 3,
  nicotine: "never",
  smoker_at_home: "no",
  labs: "yes",
  total_cholesterol: 180,
  hdl: 65,
  cholesterol_meds: "no",
  diabetes: "no",
  fasting_glucose: 88,
  a1c: 5.2,
  nutrition: { fruit: "2", vegetables: "3", whole_foods: "once_a_day", protein_meals: "3", carbs_hard_days: "usually", sugary: "1_3_a_week", alcohol: "1_3", creatine: "yes" },
});

/** "I don't know" everywhere it's allowed. */
export const ALL_UNKNOWN: HealthAnswers = answers({
  resting_hr: "unknown",
  resting_hr_source: "unknown",
  bp: "unknown",
  bp_when: "unknown",
  bp_meds: "unknown",
  waist: "unknown",
  height: "unknown",
  sleep_hours: "unknown",
  exercise_days: "unknown",
  exercise_minutes: "unknown",
  exercise_intensity: "unknown",
  strength_days: "unknown",
  nicotine: "unknown",
  smoker_at_home: "unknown",
  labs: "no",
  nutrition: Object.fromEntries(NUTRITION_QUESTIONS.map((q) => [q, "unknown"])) as HealthAnswers["nutrition"],
});

/** Every string the health copy module can produce, with whether it's a missing-data message. */
export function everyHealthString(): { text: string; missingData: boolean }[] {
  const out: { text: string; missingData: boolean }[] = [];
  const add = (text: string, missingData = false) => out.push({ text, missingData });
  const walk = (v: unknown) => {
    if (typeof v === "string") add(v);
    else if (v && typeof v === "object") for (const x of Object.values(v)) walk(x);
  };
  for (const [k, v] of Object.entries(T)) if (typeof v !== "function" && !["RHR_NEEDS_SEX", "RHR_NEEDS_AGE", "RHR_UNAVAILABLE", "WHTR_NEEDS_HEIGHT", "WHTR_NEEDS_WAIST", "AEROBIC_ADD", "STRENGTH_ADD", "LABS_ADD", "SUMMARY_EMPTY"].includes(k)) walk(v);
  for (const s of [T.RHR_NEEDS_SEX, T.RHR_NEEDS_AGE, T.RHR_UNAVAILABLE, T.WHTR_NEEDS_HEIGHT, T.WHTR_NEEDS_WAIST, T.AEROBIC_ADD, T.STRENGTH_ADD, T.LABS_ADD, T.SUMMARY_EMPTY]) add(s, true);
  for (const sex of ["female", "male"] as const)
    for (const row of ["16-19", "20-39", "40-59", "60-79", "80+"])
      for (const p of [1, 12, 49, 50, 88, 99]) for (const c of [null, "lowest", "highest"] as const) add(T.rhrLine(60, p, c, sex, row));
  for (const row of ["20-39", "60-79"]) add(T.rhrSpansRowsNote(row));
  for (const c of BP_CATEGORIES) add(T.bpLine(135, 85, c.key));
  for (const b of WHTR_BANDS) add(T.whtrLine(0.45, b.key));
  for (const meets of [true, false]) add(T.sleepLine(6.5, meets));
  add(T.activityMinutesLine(240));
  for (const met of [true, false]) add(T.strengthLine(1, met));
  for (const n of NICOTINE) add(T.nicotineLine(n));
  add(T.nonHdlLine(115));
  add(T.summaryCountLine(4, 8));
  for (const n of [1, 4]) add(T.summaryAverageLine(77, n));
  add(T.pointsLine(75));
  for (const m of HEART_MEASURES as readonly HeartMeasure[]) for (const r of ["not_scored", "not_scorable", "not_answered"] as MeasureReason[]) add(T.measureReasonText(m, r), r === "not_answered");
  // The cardio estimate from answers (PR B-2).
  for (const model of ["waist", "bmi"] as const) for (const filled of [true, false]) add(T.huntEstimateText(38.4, 49.9, model, filled));
  for (const sex of ["female", "male"] as const) for (const row of ["16-19", "20-39", "40-59", "60-79", "80+"]) for (const shift of [0.4, 1.3, 1.9]) add(T.huntTypicalRhrNote(sex, row, shift));
  const missing = Object.keys(T.HUNT_MISSING) as (keyof typeof T.HUNT_MISSING)[];
  for (let i = 1; i <= missing.length; i++) add(T.huntIncomplete(missing.slice(0, i)), true);
  add(T.HUNT_RHR_TABLE_UNAVAILABLE, true);
  return out;
}
