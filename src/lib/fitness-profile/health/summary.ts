/**
 * The heart-health summary (D-165): the published Life's Essential 8 points (Lloyd-Jones 2022, Table 1) for each
 * measure the athlete answered, shown as "n of 8 measures" and their average. Unbranded: the copy says "scored
 * using published AHA thresholds" and never names LE8 (the AHA owns the name).
 *
 * Diet is never asked and BMI is never scored (D-181), so at most 6 of 8 are counted. D-165 allows a comparison with
 * the US mean only with all 8, so the summary is never compared with it. Pure.
 */
import { UNKNOWN, type HealthAnswers } from "./answers";
import { weeklyModerateMinutes } from "./compare";
import { HEART_MEASURES, LE8, NEVER_SCORED, type HeartMeasure } from "./config";

export type MeasureReason =
  /** Never part of this summary (diet: no licensed questionnaire yet; BMI: D-181). */
  | "not_scored"
  /** Not answered yet, or answered "I don't know". */
  | "not_answered"
  /** Answered, but LE8's table has no row for it (glucose at or above 126 / 6.5 without a diagnosis, or a diagnosis without an HbA1c). */
  | "not_scorable";

export interface MeasurePoints {
  measure: HeartMeasure;
  points: number | null;
  reason: MeasureReason | null;
}

export interface HeartSummary {
  measures: MeasurePoints[];
  /** How many measures have points. */
  counted: number;
  /** Always 8. */
  of: number;
  /** The unweighted mean of the counted measures' points, rounded; null with none. */
  average: number | null;
}

const clamp0 = (n: number) => Math.max(0, n);

export function activityPoints(a: HealthAnswers): number | null {
  const m = weeklyModerateMinutes(a);
  if (m === null) return null;
  return LE8.activity.find((b) => m >= b.atLeast)!.points;
}

export function nicotinePoints(a: HealthAnswers): number | null {
  if (!a.nicotine || a.nicotine === UNKNOWN) return null;
  const base = LE8.nicotine[a.nicotine];
  // "Subtract 20 points (unless score is 0) for living with active indoor smoker in home."
  return a.smoker_at_home === "yes" && base > 0 ? clamp0(base - LE8.nicotineIndoorSmokerPenalty) : base;
}

export function sleepPoints(a: HealthAnswers): number | null {
  if (typeof a.sleep_hours !== "number") return null;
  const h = a.sleep_hours;
  return LE8.sleep.find((b) => h >= b.from && h < b.below)!.points;
}

export function lipidPoints(a: HealthAnswers): number | null {
  if (a.labs !== "yes" || typeof a.total_cholesterol !== "number" || typeof a.hdl !== "number") return null;
  const nonHdl = a.total_cholesterol - a.hdl;
  const base = LE8.nonHdl.find((b) => nonHdl < b.below)!.points;
  return a.cholesterol_meds === "yes" ? clamp0(base - LE8.treatedPenalty) : base;
}

/** Glucose points, or "not_scorable" when LE8's table has no row for the answers. */
export function glucosePoints(a: HealthAnswers): number | null | "not_scorable" {
  if (a.labs !== "yes") return null;
  const fbg = typeof a.fasting_glucose === "number" ? a.fasting_glucose : null;
  const a1c = typeof a.a1c === "number" ? a.a1c : null;
  if (a.diabetes === "yes") {
    // Diabetes is scored by HbA1c only.
    if (a1c === null) return fbg === null ? null : "not_scorable";
    return LE8.glucoseDiabetesA1c.find((b) => a1c < b.below)!.points;
  }
  if (a.diabetes !== "no") return fbg === null && a1c === null ? null : "not_scorable";
  if (fbg === null && a1c === null) return null;
  const g = LE8.glucoseNoDiabetes;
  const normal = (fbg === null || fbg < g.fastingBelow) && (a1c === null || a1c < g.a1cBelow);
  if (normal) return g.points;
  const pre = (fbg === null || fbg < g.prediabetesFastingBelow) && (a1c === null || a1c < g.prediabetesA1cBelow);
  return pre ? g.prediabetesPoints : "not_scorable";
}

export function bpPoints(a: HealthAnswers): number | null {
  if (!a.bp || a.bp === UNKNOWN) return null;
  const { systolic, diastolic } = a.bp;
  const base = LE8.bp.find((b) => systolic < b.systolicBelow && diastolic < b.diastolicBelow)!.points;
  return a.bp_meds === "yes" ? clamp0(base - LE8.treatedPenalty) : base;
}

export function heartSummary(a: HealthAnswers): HeartSummary {
  const measures: MeasurePoints[] = HEART_MEASURES.map((measure) => {
    if (NEVER_SCORED.includes(measure)) return { measure, points: null, reason: "not_scored" };
    const p =
      measure === "activity" ? activityPoints(a)
      : measure === "nicotine" ? nicotinePoints(a)
      : measure === "sleep" ? sleepPoints(a)
      : measure === "lipids" ? lipidPoints(a)
      : measure === "glucose" ? glucosePoints(a)
      : bpPoints(a);
    if (p === "not_scorable") return { measure, points: null, reason: "not_scorable" };
    return p === null ? { measure, points: null, reason: "not_answered" } : { measure, points: p, reason: null };
  });
  const counted = measures.filter((m) => m.points !== null);
  const average = counted.length ? Math.round(counted.reduce((s, m) => s + m.points!, 0) / counted.length) : null;
  return { measures, counted: counted.length, of: HEART_MEASURES.length, average };
}
