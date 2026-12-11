/**
 * The on-device health answer store, `ft.health.v1` (Phase 5 PR B). Its own schema and version, separate from
 * `ft.athlete.v1`: health answers never travel with "About you", and nothing here is required.
 *
 * Every answer is `null` (not answered yet), "unknown" ("I don't know" / "prefer not to say"), or a value. The same
 * strict answers schema is what the server accepts when saving is on and the athlete said yes (D-167), so the
 * server never stores a key the device doesn't know.
 */
import { z } from "zod";
import { BOUNDS, CM_PER_INCH } from "./config";

export const UNKNOWN = "unknown" as const;
const Unknown = z.literal(UNKNOWN);
/** `null` (not answered), "unknown", or a value. */
const ans = <T extends z.ZodType>(t: T) => z.union([Unknown, t]).nullable();
const YesNo = z.enum(["yes", "no"]);

/** A length the athlete typed, in their own unit (About you's units decide the default; either is accepted). */
export const LengthSchema = z.strictObject({ value: z.number().positive().max(400), unit: z.enum(["cm", "in"]) });
export type Length = z.infer<typeof LengthSchema>;
export const toCm = (l: Length): number => (l.unit === "cm" ? l.value : l.value * CM_PER_INCH);

export const BP_WHEN = ["under_1y", "1_to_2y", "over_2y"] as const;
export const RHR_SOURCES = ["watch", "pulse"] as const;
export const INTENSITIES = ["easy", "hard", "max"] as const;
export const NICOTINE = ["never", "quit_5y_plus", "quit_1_to_5y", "quit_under_1y", "vape", "smoke"] as const;

/** D-166's eight questions. The option keys are stable; the words are in copy.ts. */
export const NUTRITION_OPTIONS = {
  fruit: ["0", "1", "2", "3_plus"],
  vegetables: ["0", "1", "2", "3", "4_plus"],
  whole_foods: ["rarely", "few_a_week", "once_a_day", "more_than_once_a_day"],
  protein_meals: ["0_1", "2", "3", "4_plus"],
  carbs_hard_days: ["usually", "sometimes", "rarely"],
  sugary: ["rarely", "1_3_a_week", "4_6_a_week", "daily"],
  alcohol: ["0", "1_3", "4_7", "8_14", "15_plus"],
  creatine: ["yes", "no"],
} as const;
export type NutritionQuestion = keyof typeof NUTRITION_OPTIONS;
export const NUTRITION_QUESTIONS = Object.keys(NUTRITION_OPTIONS) as NutritionQuestion[];

const nq = <K extends NutritionQuestion>(k: K) => ans(z.enum(NUTRITION_OPTIONS[k]));
const NutritionSchema = z.strictObject({
  fruit: nq("fruit"),
  vegetables: nq("vegetables"),
  whole_foods: nq("whole_foods"),
  protein_meals: nq("protein_meals"),
  carbs_hard_days: nq("carbs_hard_days"),
  sugary: nq("sugary"),
  alcohol: nq("alcohol"),
  creatine: nq("creatine"),
});

const int = (b: { min: number; max: number }) => z.int().min(b.min).max(b.max);

export const HealthAnswersSchema = z.strictObject({
  resting_hr: ans(int(BOUNDS.restingHr)),
  resting_hr_source: ans(z.enum(RHR_SOURCES)),
  bp: ans(z.strictObject({ systolic: int(BOUNDS.systolic), diastolic: int(BOUNDS.diastolic) })),
  bp_when: ans(z.enum(BP_WHEN)),
  bp_meds: ans(YesNo),
  waist: ans(LengthSchema),
  height: ans(LengthSchema),
  sleep_hours: ans(z.number().min(BOUNDS.sleepHours.min).max(BOUNDS.sleepHours.max).multipleOf(0.5)),
  /** Days a week with exercise that's at least moderate (Exercise Vital Sign, question 1). */
  exercise_days: ans(int(BOUNDS.exerciseDays)),
  /** Minutes on a typical one of those days (question 2). */
  exercise_minutes: ans(int(BOUNDS.exerciseMinutes)),
  /** How hard, in HUNT's words: easy, out of breath and sweating, near exhaustion. */
  exercise_intensity: ans(z.enum(INTENSITIES)),
  strength_days: ans(int(BOUNDS.strengthDays)),
  nicotine: ans(z.enum(NICOTINE)),
  smoker_at_home: ans(YesNo),
  /** "I have recent results": the lab questions are shown only after a yes. */
  labs: YesNo.nullable(),
  total_cholesterol: ans(int(BOUNDS.totalCholesterol)),
  hdl: ans(int(BOUNDS.hdl)),
  cholesterol_meds: ans(YesNo),
  diabetes: ans(YesNo),
  fasting_glucose: ans(int(BOUNDS.fastingGlucose)),
  a1c: ans(z.number().min(BOUNDS.a1c.min).max(BOUNDS.a1c.max).multipleOf(0.1)),
  nutrition: NutritionSchema,
});
export type HealthAnswers = z.infer<typeof HealthAnswersSchema>;

export const EMPTY_ANSWERS: HealthAnswers = {
  resting_hr: null,
  resting_hr_source: null,
  bp: null,
  bp_when: null,
  bp_meds: null,
  waist: null,
  height: null,
  sleep_hours: null,
  exercise_days: null,
  exercise_minutes: null,
  exercise_intensity: null,
  strength_days: null,
  nicotine: null,
  smoker_at_home: null,
  labs: null,
  total_cholesterol: null,
  hdl: null,
  cholesterol_meds: null,
  diabetes: null,
  fasting_glucose: null,
  a1c: null,
  nutrition: { fruit: null, vegetables: null, whole_foods: null, protein_meals: null, carbs_hard_days: null, sugary: null, alcohol: null, creatine: null },
};

/** The health consent, kept with the answers (D-167). `model_opt_in` is the third, separate yes. Nothing pre-ticked. */
export const HealthConsentSchema = z.strictObject({
  save: YesNo.nullable(),
  version: z.string().max(64).nullable(),
  decided_at: z.string().max(40).nullable(),
  model_opt_in: z.boolean(),
});
export type HealthConsent = z.infer<typeof HealthConsentSchema>;
export const NO_HEALTH_DECISION: HealthConsent = { save: null, version: null, decided_at: null, model_opt_in: false };

export const HealthStoreSchema = z.strictObject({
  version: z.literal(1),
  /** The athlete chose to add answers (the section opens and stays open). */
  opened: z.boolean(),
  answers: HealthAnswersSchema,
  consent: HealthConsentSchema,
  updated_at: z.string().max(40),
});
export type HealthStore = z.infer<typeof HealthStoreSchema>;

export const emptyHealthStore = (nowIso: string): HealthStore => ({ version: 1, opened: false, answers: EMPTY_ANSWERS, consent: NO_HEALTH_DECISION, updated_at: nowIso });

/** Parse a stored value; anything unreadable is treated as no store (the athlete starts again; nothing is guessed). */
export function parseHealthStore(raw: unknown): HealthStore | null {
  const r = HealthStoreSchema.safeParse(raw);
  return r.success ? r.data : null;
}

/** Whether any answer is filled in (a value or "I don't know"). */
export function hasAnswers(a: HealthAnswers): boolean {
  const { nutrition, ...rest } = a;
  return Object.values(rest).some((v) => v !== null) || Object.values(nutrition).some((v) => v !== null);
}

/** Cross-field checks the schema can't express. Messages only, never the values. */
export function answerIssues(a: HealthAnswers): string[] {
  const out: string[] = [];
  if (a.bp && a.bp !== UNKNOWN && a.bp.diastolic >= a.bp.systolic) out.push("bp: the diastolic number must be lower than the systolic number");
  if (a.waist && a.waist !== UNKNOWN) {
    const cm = toCm(a.waist);
    if (cm < BOUNDS.waistCm.min || cm > BOUNDS.waistCm.max) out.push("waist: outside the plausible range");
  }
  if (a.height && a.height !== UNKNOWN) {
    const cm = toCm(a.height);
    if (cm < BOUNDS.heightCm.min || cm > BOUNDS.heightCm.max) out.push("height: outside the plausible range");
  }
  if (typeof a.hdl === "number" && typeof a.total_cholesterol === "number" && a.hdl >= a.total_cholesterol) out.push("hdl: HDL must be lower than total cholesterol");
  return out;
}
