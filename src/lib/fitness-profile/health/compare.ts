/**
 * What each health answer is compared with (Phase 5 PR B, D-165). Pure: no storage, no clock, no network. The
 * resting-heart-rate table is passed in (loaded like every reference table). Results are keys and numbers; the
 * words are in copy.ts. Nothing here feeds a fitness score (D-164).
 *
 * Docs: docs/how-fit-are-you/scoring-model.md#health-and-habits.
 */
import { AGE_GROUPS, type AgeGroup } from "@/lib/fitness-test/config";
import { cdfFromPoints } from "@/lib/reference-data/lookup";
import type { ReferenceTable } from "@/lib/reference-data/format";
import { UNKNOWN, toCm, type HealthAnswers } from "./answers";
import {
  BP_CATEGORIES,
  BP_SEVERE,
  HEALTH_RHR,
  HEALTH_RHR_AGE_ROW,
  LE8,
  MIN_AGE_FOR_HEALTH,
  PAG_AEROBIC_MINUTES,
  PAG_STRENGTH_DAYS,
  SLEEP_RECOMMENDED_HOURS,
  VIGOROUS_INTENSITIES,
  VIGOROUS_MINUTE_WEIGHT,
  WHTR_BANDS,
  type BpCategory,
  type WhtrBand,
} from "./config";

/** The parts of About you the health section reads. Height lives in the health answers, not here. */
export interface HealthAbout {
  sex: "female" | "male" | null;
  age_group: string | null;
  age: number | null;
}

/** The section is for adults only (D-182). Unknown age: shown, with the age-dependent comparisons asking for it. */
export function healthAllowed(about: HealthAbout): boolean {
  if (about.age !== null) return about.age >= MIN_AGE_FOR_HEALTH;
  return about.age_group !== "u18";
}

// ── Resting heart rate ────────────────────────────────────────────────────────────────────────────────────────

export type RhrComparison =
  | { status: "none" }
  | { status: "needs_sex" | "needs_age" | "loading" | "unavailable"; bpm: number }
  | {
      status: "ok";
      bpm: number;
      source: "watch" | "pulse" | null;
      /** Share (0–100, whole) of the row whose seated pulse is higher than yours. */
      lowerThan: number;
      /** Beyond the printed range: "lowest" (under the row's lowest printed point) or "highest". */
      clamped: "lowest" | "highest" | null;
      sex: "female" | "male";
      /** The report's age row ("20-39", "80+"…). */
      row: string;
      /** Your age group covers more than one of the report's rows (18–34, 60+). */
      spansRows: boolean;
    };

/** The report's row for an athlete: by exact age when known, else by age group (`HEALTH_RHR_AGE_ROW`). */
export function rhrRow(about: HealthAbout): { row: string; spansRows: boolean } | null {
  if (about.age !== null) {
    if (about.age < MIN_AGE_FOR_HEALTH) return null;
    if (about.age <= 19) return { row: "16-19", spansRows: false };
    if (about.age <= 39) return { row: "20-39", spansRows: false };
    if (about.age <= 59) return { row: "40-59", spansRows: false };
    if (about.age <= 79) return { row: "60-79", spansRows: false };
    return { row: "80+", spansRows: false };
  }
  const g = AGE_GROUPS.find((x) => x.key === about.age_group);
  return g ? HEALTH_RHR_AGE_ROW[g.key as AgeGroup] : null;
}

export function compareRhr(a: HealthAnswers, about: HealthAbout, table: ReferenceTable | null | "loading"): RhrComparison {
  if (typeof a.resting_hr !== "number") return { status: "none" };
  const bpm = a.resting_hr;
  if (!about.sex) return { status: "needs_sex", bpm };
  const pick = rhrRow(about);
  if (!pick) return { status: "needs_age", bpm };
  if (table === "loading") return { status: "loading", bpm };
  const row = table?.rows.find((r) => r.metric === HEALTH_RHR.metric && r.sex === about.sex && r.age_group === pick.row && r.bw_band === null);
  if (!table || !row) return { status: "unavailable", bpm };
  const { p, clamped } = cdfFromPoints(row.q, bpm, table.interp);
  const source = a.resting_hr_source === "watch" || a.resting_hr_source === "pulse" ? a.resting_hr_source : null;
  return {
    status: "ok",
    bpm,
    source,
    // Clamped: p is the row's outermost printed percentile (1st/99th, or 2.5th/97.5th for 80+). Round toward the
    // table so the copy never claims more than it prints ("at least 97%", not 98%).
    lowerThan: clamped === "low" ? Math.floor(100 - p) : clamped === "high" ? 100 - Math.floor(p) : Math.round(100 - p),
    clamped: clamped === "low" ? "lowest" : clamped === "high" ? "highest" : null,
    sex: about.sex,
    row: pick.row,
    spansRows: pick.spansRows,
  };
}

// ── Blood pressure ────────────────────────────────────────────────────────────────────────────────────────────

export type BpComparison =
  | { status: "none" }
  | {
      status: "ok";
      systolic: number;
      diastolic: number;
      category: BpCategory;
      /** Above the guideline's severe threshold: the only urgent wording on the page. */
      severe: boolean;
      /** The reading is more than 2 years old. */
      old: boolean;
      onMedication: boolean | null;
    };

/** The 2025 AHA/ACC category: the higher category of the two numbers. */
export function bpCategory(systolic: number, diastolic: number): BpCategory {
  for (const c of BP_CATEGORIES) if (systolic < c.systolicBelow && diastolic < c.diastolicBelow) return c.key;
  return "stage_2";
}

export const bpSevere = (systolic: number, diastolic: number) => systolic > BP_SEVERE.systolicAbove || diastolic > BP_SEVERE.diastolicAbove;

export function compareBp(a: HealthAnswers): BpComparison {
  if (!a.bp || a.bp === UNKNOWN) return { status: "none" };
  const { systolic, diastolic } = a.bp;
  return {
    status: "ok",
    systolic,
    diastolic,
    category: bpCategory(systolic, diastolic),
    severe: bpSevere(systolic, diastolic),
    old: a.bp_when === "over_2y",
    onMedication: a.bp_meds === "yes" ? true : a.bp_meds === "no" ? false : null,
  };
}

// ── Waist-to-height ───────────────────────────────────────────────────────────────────────────────────────────

export type WhtrComparison = { status: "none" } | { status: "needs_height" | "needs_waist" } | { status: "ok"; ratio: number; band: WhtrBand };

export function whtrBand(ratio: number): WhtrBand {
  let band: WhtrBand = WHTR_BANDS[0].key;
  for (const b of WHTR_BANDS) if (ratio >= b.from) band = b.key;
  return band;
}

export function compareWhtr(a: HealthAnswers): WhtrComparison {
  const waist = a.waist && a.waist !== UNKNOWN ? a.waist : null;
  const height = a.height && a.height !== UNKNOWN ? a.height : null;
  if (!waist && !height) return { status: "none" };
  if (!height) return { status: "needs_height" };
  if (!waist) return { status: "needs_waist" };
  // Two decimals, as NICE's bands are written; the band is read from the rounded ratio so the two always agree.
  const ratio = Math.round((toCm(waist) / toCm(height)) * 100) / 100;
  return { status: "ok", ratio, band: whtrBand(ratio) };
}

// ── Sleep ─────────────────────────────────────────────────────────────────────────────────────────────────────

export type SleepComparison = { status: "none" } | { status: "ok"; hours: number; meets: boolean };

export function compareSleep(a: HealthAnswers): SleepComparison {
  if (typeof a.sleep_hours !== "number") return { status: "none" };
  return { status: "ok", hours: a.sleep_hours, meets: a.sleep_hours >= SLEEP_RECOMMENDED_HOURS };
}

// ── Activity ──────────────────────────────────────────────────────────────────────────────────────────────────

export type ActivityComparison =
  | { status: "none" }
  | {
      status: "ok";
      /** Moderate-equivalent minutes a week (vigorous counts double), or null when days, minutes or intensity is missing. */
      weeklyMinutes: number | null;
      aerobicMet: boolean | null;
      strengthDays: number | null;
      strengthMet: boolean | null;
      /** Both parts of the guidelines (null until both are known). */
      bothMet: boolean | null;
    };

/** Moderate-equivalent minutes a week: days × minutes, doubled when the usual effort is vigorous (LE8's rule). */
export function weeklyModerateMinutes(a: HealthAnswers): number | null {
  if (typeof a.exercise_days !== "number") return null;
  if (a.exercise_days === 0) return 0;
  if (typeof a.exercise_minutes !== "number") return null;
  if (a.exercise_minutes === 0) return 0;
  if (!a.exercise_intensity || a.exercise_intensity === UNKNOWN) return null;
  const weight = (VIGOROUS_INTENSITIES as readonly string[]).includes(a.exercise_intensity) ? VIGOROUS_MINUTE_WEIGHT : 1;
  return a.exercise_days * a.exercise_minutes * weight;
}

export function compareActivity(a: HealthAnswers): ActivityComparison {
  const answered = [a.exercise_days, a.exercise_minutes, a.exercise_intensity, a.strength_days].some((v) => v !== null && v !== UNKNOWN);
  if (!answered) return { status: "none" };
  const weeklyMinutes = weeklyModerateMinutes(a);
  const aerobicMet = weeklyMinutes === null ? null : weeklyMinutes >= PAG_AEROBIC_MINUTES;
  const strengthDays = typeof a.strength_days === "number" ? a.strength_days : null;
  const strengthMet = strengthDays === null ? null : strengthDays >= PAG_STRENGTH_DAYS;
  const bothMet = aerobicMet === null || strengthMet === null ? null : aerobicMet && strengthMet;
  return { status: "ok", weeklyMinutes, aerobicMet, strengthDays, strengthMet, bothMet };
}

// ── Nicotine and labs ─────────────────────────────────────────────────────────────────────────────────────────

export type NicotineComparison = { status: "none" } | { status: "ok"; category: Exclude<HealthAnswers["nicotine"], null | "unknown">; smokerAtHome: boolean };

export function compareNicotine(a: HealthAnswers): NicotineComparison {
  if (!a.nicotine || a.nicotine === UNKNOWN) return { status: "none" };
  return { status: "ok", category: a.nicotine, smokerAtHome: a.smoker_at_home === "yes" };
}

export type GlucoseCategory = "normal" | "prediabetes" | "above_prediabetes" | "diabetes";

export type LabsComparison =
  | { status: "none" }
  | {
      status: "ok";
      /** Total minus HDL, mg/dL, or null without both. */
      nonHdl: number | null;
      onCholesterolMedication: boolean | null;
      /**
       * LE8's glucose wording: "normal" (no diabetes, FBG <100 or HbA1c <5.7), "prediabetes" (100–125 or 5.7–6.4),
       * "above_prediabetes" (no diagnosis but at or above 126 / 6.5: worth a doctor's look, not scored), "diabetes"
       * (a diagnosis). Null without a value.
       */
      glucose: GlucoseCategory | null;
      fastingGlucose: number | null;
      a1c: number | null;
    };

/** LE8 Table 1's glucose bands (`LE8.glucoseNoDiabetes`). */
export function glucoseCategory(a: HealthAnswers): GlucoseCategory | null {
  const g = LE8.glucoseNoDiabetes;
  if (a.diabetes === "yes") return "diabetes";
  const fbg = typeof a.fasting_glucose === "number" ? a.fasting_glucose : null;
  const a1c = typeof a.a1c === "number" ? a.a1c : null;
  if (fbg === null && a1c === null) return null;
  // With both, the higher category wins (ShredStack judgment: the cautious reading).
  const rank = (v: number | null, normal: number, pre: number) => (v === null ? -1 : v < normal ? 0 : v < pre ? 1 : 2);
  const r = Math.max(rank(fbg, g.fastingBelow, g.prediabetesFastingBelow), rank(a1c, g.a1cBelow, g.prediabetesA1cBelow));
  return r === 0 ? "normal" : r === 1 ? "prediabetes" : "above_prediabetes";
}

export function compareLabs(a: HealthAnswers): LabsComparison {
  if (a.labs !== "yes") return { status: "none" };
  const tc = typeof a.total_cholesterol === "number" ? a.total_cholesterol : null;
  const hdl = typeof a.hdl === "number" ? a.hdl : null;
  const glucose = glucoseCategory(a);
  const fastingGlucose = typeof a.fasting_glucose === "number" ? a.fasting_glucose : null;
  const a1c = typeof a.a1c === "number" ? a.a1c : null;
  const nonHdl = tc !== null && hdl !== null ? tc - hdl : null;
  if (nonHdl === null && glucose === null) return { status: "none" };
  const meds = a.cholesterol_meds === "yes" ? true : a.cholesterol_meds === "no" ? false : null;
  return { status: "ok", nonHdl, onCholesterolMedication: meds, glucose, fastingGlucose, a1c };
}

// ── Everything ────────────────────────────────────────────────────────────────────────────────────────────────

export interface HealthComparisons {
  rhr: RhrComparison;
  bp: BpComparison;
  whtr: WhtrComparison;
  sleep: SleepComparison;
  activity: ActivityComparison;
  nicotine: NicotineComparison;
  labs: LabsComparison;
}

export function compareHealth(a: HealthAnswers, about: HealthAbout, rhrTable: ReferenceTable | null | "loading"): HealthComparisons {
  return {
    rhr: compareRhr(a, about, rhrTable),
    bp: compareBp(a),
    whtr: compareWhtr(a),
    sleep: compareSleep(a),
    activity: compareActivity(a),
    nicotine: compareNicotine(a),
    labs: compareLabs(a),
  };
}
