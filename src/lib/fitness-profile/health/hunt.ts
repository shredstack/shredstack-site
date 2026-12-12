/**
 * The HUNT non-exercise VO2max estimate (Phase 5 PR B-2, D-190 to D-198, D-206): a rough cardio estimate from the
 * athlete's own answers (age, sex, waist or height and bodyweight, resting heart rate, and the three exercise
 * questions), for the "Among everyone your age" cardio card when there's no eligible run. Pure and deterministic.
 *
 * - Computed on the device and never saved or sent: nothing here is in a payload, the community build or analytics.
 * - Never a CrossFitter domain, either overall or "most room to grow" (D-164, D-195, D-206). The population layer never
 *   imports this file; this file imports the population layer's placement helpers.
 * - A run always wins: `everyoneFromAnswers` returns null unless the population layer's card says `no_run`.
 * - Never guesses activity or body size (D-191). A missing resting heart rate is filled from `nhanes-rhr` (D-193).
 *
 * Docs: docs/how-fit-are-you/scoring-model.md#among-everyone-your-age-from-your-answers.
 */
import { AGE_GROUPS, type AgeGroup } from "@/lib/fitness-test/config";
import type { ReferenceTable, Row } from "@/lib/reference-data/format";
import { MANDSAGER } from "@/lib/reference-data/config";
import { tablePopulationLabel, type EveryoneCardio, type EveryoneComparison, type ReferenceTables, type TableState } from "@/lib/fitness-profile/population";
import { bandFor, everyoneRow, placeOnRow, rangeOf } from "@/lib/fitness-profile/population/everyone";
import { ML_KG_MIN_PER_MET, TABLE } from "@/lib/fitness-profile/population/config";
import * as P from "@/lib/fitness-profile/population/copy";
import { LB_PER_KG } from "@/lib/fitness-profile/score/config";
import { EMPTY_ANSWERS, INTENSITIES, UNKNOWN, toCm, type HealthAnswers } from "./answers";
import { rhrRow } from "./compare";
import { HEALTH_RHR, HUNT_AGE_GROUP_SPAN, HUNT_BMI, HUNT_DAYS_TO_FREQUENCY, HUNT_PA, HUNT_RHR_FILL, HUNT_WAIST, MIN_AGE_FOR_HEALTH, type HuntEquation } from "./config";
import * as T from "./copy";

const SQRT12 = Math.sqrt(12);
const round1 = (x: number) => Math.round(x * 10) / 10;

/** The parts of About you the estimate reads: sex, age, and bodyweight for the BMI model. */
export interface HuntAbout {
  sex: "female" | "male" | null;
  age_group: string | null;
  age: number | null;
  bodyweight: number | null;
  units: "lb" | "kg";
}

/** An answer the estimate needs that isn't there yet (copy names each one: `T.HUNT_MISSING`). */
export type HuntMissing = "exercise_days" | "exercise_minutes" | "exercise_intensity" | "body" | "height" | "bodyweight";
export type HuntModel = "waist" | "bmi";

export interface HuntInputs {
  sex: "female" | "male";
  /** Years: the exact age, or the age group's midpoint. */
  age: number;
  /** SD of the age (0 for an exact age; the group's width / √12 otherwise). */
  ageSd: number;
  pa: number;
  /** SD of the activity index (nonzero only for 4–5 days). */
  paSd: number;
  model: HuntModel;
  /** Waist in cm (waist model) or BMI in kg/m² (BMI model). */
  body: number;
  /** The athlete's resting heart rate, or null when it's filled from the table. */
  rhr: number | null;
}

export type HuntInputResult =
  | { status: "ok"; inputs: HuntInputs }
  | { status: "under_18" | "needs_sex" | "needs_age" }
  | { status: "incomplete"; missing: HuntMissing[] };

// ── The activity index (D-192) ─────────────────────────────────────────────────────────────────────────────────

export type HuntPa = { status: "ok"; pa: number; paSd: number } | { status: "incomplete"; missing: HuntMissing[] };

/** Frequency × intensity × duration from PR B's three answers. Days 0 gives 0 without the other two. */
export function huntPaIndex(a: Pick<HealthAnswers, "exercise_days" | "exercise_minutes" | "exercise_intensity">): HuntPa {
  if (typeof a.exercise_days !== "number") return { status: "incomplete", missing: ["exercise_days", "exercise_minutes", "exercise_intensity"] };
  if (a.exercise_days === 0) return { status: "ok", pa: 0, paSd: 0 };
  const missing: HuntMissing[] = [];
  if (typeof a.exercise_minutes !== "number") missing.push("exercise_minutes");
  const intensity = a.exercise_intensity;
  if (!intensity || intensity === UNKNOWN || !(INTENSITIES as readonly string[]).includes(intensity)) missing.push("exercise_intensity");
  if (missing.length) return { status: "incomplete", missing };
  const f = HUNT_DAYS_TO_FREQUENCY[a.exercise_days];
  const i = HUNT_PA.intensity[intensity as (typeof INTENSITIES)[number]];
  const d = (a.exercise_minutes as number) < HUNT_PA.duration.cutoffMinutes ? HUNT_PA.duration.under : HUNT_PA.duration.atLeast;
  return { status: "ok", pa: f.score * i * d, paSd: (f.spread / SQRT12) * i * d };
}

// ── Inputs (D-191) ─────────────────────────────────────────────────────────────────────────────────────────────

const known = <T>(v: T | "unknown" | null): v is T => v !== null && v !== UNKNOWN;

/**
 * Everything the model needs, or what's missing. Required: sex, an age (exact or group), the exercise answers, and a
 * body measure (waist; else height and bodyweight for the BMI model). Optional: exact age and resting heart rate.
 */
export function huntInputs(a: HealthAnswers, about: HuntAbout): HuntInputResult {
  if (about.age !== null && about.age < MIN_AGE_FOR_HEALTH) return { status: "under_18" };
  if (about.age === null && about.age_group === "u18") return { status: "under_18" };
  if (!about.sex) return { status: "needs_sex" };
  let age: number;
  let ageSd = 0;
  if (about.age !== null) age = about.age;
  else {
    const g = AGE_GROUPS.find((x) => x.key === about.age_group);
    const span = g ? HUNT_AGE_GROUP_SPAN[g.key as AgeGroup] : null;
    if (!span) return { status: "needs_age" };
    age = (span.from + span.to) / 2;
    ageSd = (span.to - span.from) / SQRT12;
  }

  const missing: HuntMissing[] = [];
  const pa = huntPaIndex(a);
  if (pa.status === "incomplete") missing.push(...pa.missing);

  let model: HuntModel | null = null;
  let body = 0;
  if (known(a.waist)) {
    model = "waist";
    body = toCm(a.waist);
  } else {
    const heightM = known(a.height) ? toCm(a.height) / 100 : null;
    const kg = about.bodyweight !== null && about.bodyweight > 0 ? (about.units === "kg" ? about.bodyweight : about.bodyweight / LB_PER_KG) : null;
    if (heightM !== null && kg !== null) {
      model = "bmi";
      body = kg / (heightM * heightM);
    } else missing.push(heightM === null && kg === null ? "body" : heightM === null ? "height" : "bodyweight");
  }

  if (missing.length || pa.status !== "ok" || model === null) return { status: "incomplete", missing };
  return { status: "ok", inputs: { sex: about.sex, age, ageSd, pa: pa.pa, paSd: pa.paSd, model, body, rhr: typeof a.resting_hr === "number" ? a.resting_hr : null } };
}

// ── The model and its band (D-190, D-194) ──────────────────────────────────────────────────────────────────────

export const huntEquation = (model: HuntModel, sex: "female" | "male"): HuntEquation => (model === "waist" ? HUNT_WAIST : HUNT_BMI)[sex];

/** VO2peak, mL/kg/min, with the resting heart rate given (the athlete's own or the filled one). */
export function huntVo2(inputs: HuntInputs, rhr: number): number {
  const c = huntEquation(inputs.model, inputs.sex);
  return c.intercept + c.age * inputs.age + c.pa * inputs.pa + c.body * inputs.body + c.rhr * rhr;
}

/** ±1 SD: √(SEE² + (β_age·sd_age)² + (β_RHR·sd_RHR)² + (β_PA·sd_PA)²), each term only when that input was coarsened or filled. */
export function huntSd(inputs: HuntInputs, rhrSd: number): number {
  const c = huntEquation(inputs.model, inputs.sex);
  return Math.hypot(c.see, c.age * inputs.ageSd, c.rhr * rhrSd, c.pa * inputs.paSd);
}

/** The filled resting heart rate (D-193): the row's median, and SD ≈ IQR / 1.349. Null when the row lacks the points. */
export function rhrFill(row: Row): { median: number; sd: number } | null {
  const at = (p: number) => row.q.find(([x]) => x === p)?.[1];
  const [m, lo, hi] = [at(HUNT_RHR_FILL.centre), at(HUNT_RHR_FILL.low), at(HUNT_RHR_FILL.high)];
  return m === undefined || lo === undefined || hi === undefined ? null : { median: m, sd: (hi - lo) / HUNT_RHR_FILL.iqrPerSd };
}

// ── Tables the page should load ────────────────────────────────────────────────────────────────────────────────

/** With no run: the Mandsager table once the answers are complete, and the RHR table when a typical value is needed. */
export function huntTablesNeeded(hasRun: boolean, a: HealthAnswers | null, about: HuntAbout): { mandsager: boolean; rhr: boolean } {
  if (hasRun || !a) return { mandsager: false, rhr: false };
  const r = huntInputs(a, about);
  return r.status === "ok" ? { mandsager: true, rhr: r.inputs.rhr === null } : { mandsager: false, rhr: false };
}

// ── The card (D-195, D-196) ────────────────────────────────────────────────────────────────────────────────────

/** The cardio card built from answers: `EveryoneCardio`'s shape plus where it came from. Never has a skill input. */
export interface AnswersCardio extends EveryoneCardio {
  source: "answers";
  model: HuntModel | null;
  /** A typical resting heart rate was used (D-193). */
  rhrFilled: boolean;
  /** ±1 SD of the estimate, mL/kg/min, rounded to 0.1 (status ok). */
  sd: number | null;
  /** The card links to Health and habits (answers incomplete). */
  openHealth: boolean;
}

/** The RHR table's state on the page: loaded, loading (or not asked yet), or failed. */
export type RhrTableState = ReferenceTable | "loading" | "failed";

const card = (status: EveryoneCardio["status"], message: string | null, o: Partial<AnswersCardio> = {}): AnswersCardio => ({
  status,
  message,
  run: null,
  vo2max: null,
  mets: null,
  comparison: null,
  headline: null,
  estimateText: null,
  rangeText: null,
  notes: [],
  skill: null,
  source: "answers",
  model: null,
  rhrFilled: false,
  sd: null,
  openHealth: false,
  ...o,
});

const stateOf = (tables: ReferenceTables, id: string): TableState => (tables[id] as TableState | undefined) ?? { status: "loading" };

/**
 * The cardio card from answers, or null to keep the population layer's card as it is: any status other than `no_run`
 * (an eligible run, under 18, loading a run's table…) is PR A's, byte for byte. Status order with no run (D-195):
 * needs_sex → needs_age → answers incomplete (`no_run`, naming what's missing) → loading / load_failed → ok.
 */
export function everyoneFromAnswers(pop: EveryoneCardio, a: HealthAnswers | null, about: HuntAbout, tables: ReferenceTables, rhrTable: RhrTableState): AnswersCardio | null {
  if (pop.status !== "no_run") return null;
  const r = huntInputs(a ?? EMPTY_ANSWERS, about);
  if (r.status === "incomplete") return card("no_run", T.huntIncomplete(r.missing), { openHealth: true });
  if (r.status !== "ok") return r.status === "needs_sex" ? card("needs_sex", P.EVERYONE_NEEDS_SEX) : r.status === "needs_age" ? card("needs_age", P.EVERYONE_NEEDS_AGE) : null;
  const inputs = r.inputs;

  const choice = everyoneRow(about.age_group, about.age);
  if (choice.status === "under_18") return null;
  if (choice.status === "needs_age") return card("needs_age", P.EVERYONE_NEEDS_AGE);

  const label = tablePopulationLabel(TABLE.everyone);
  const st = stateOf(tables, TABLE.everyone);
  if (st.status === "loading") return card("loading", P.LOADING_TEXT);
  if (st.status === "failed") return card("load_failed", P.loadFailedText(label));

  let rhr = inputs.rhr;
  let rhrSd = 0;
  let rhrNote: string | null = null;
  if (rhr === null) {
    if (rhrTable === "loading") return card("loading", P.LOADING_TEXT);
    if (rhrTable === "failed") return card("load_failed", T.HUNT_RHR_TABLE_UNAVAILABLE);
    const pick = rhrRow({ sex: inputs.sex, age_group: about.age_group, age: about.age });
    const row = pick && rhrTable.rows.find((x) => x.metric === HEALTH_RHR.metric && x.sex === inputs.sex && x.age_group === pick.row && x.bw_band === null);
    const fill = row ? rhrFill(row) : null;
    if (!pick || !fill) return card("load_failed", T.HUNT_RHR_TABLE_UNAVAILABLE);
    rhr = fill.median;
    rhrSd = fill.sd;
    rhrNote = T.huntTypicalRhrNote(inputs.sex, pick.row, Math.abs(huntEquation(inputs.model, inputs.sex).rhr) * rhrSd);
  }

  const table = st.table;
  const row = table.rows.find((x) => x.metric === MANDSAGER.metric && x.sex === inputs.sex && x.age_group === choice.row && x.bw_band === null);
  if (!row) return card("load_failed", P.loadFailedText(label));

  const vo2 = huntVo2(inputs, rhr);
  const sd = huntSd(inputs, rhrSd);
  const toMets = (x: number) => x / ML_KG_MIN_PER_MET;
  const point = placeOnRow(row, toMets(vo2), table.interp);
  const range = rangeOf(row, toMets(vo2 - sd), toMets(vo2 + sd), table.interp);
  const band = bandFor(row, toMets(vo2));
  const bandLabel = P.EVERYONE_BAND_LABEL[band];
  const bounds = [row.q[0][0], row.q[row.q.length - 1][0]] as const;
  const comparison: EveryoneComparison = {
    table_id: table.table_id,
    version: table.version,
    source_id: row.source_id,
    populationLabel: label,
    row: choice.row,
    n: row.n,
    comparedWith: P.everyoneComparedWith(inputs.sex, choice.row, label, row.n),
    percentile: point.percentile,
    clamped: point.clamped,
    range,
    band,
    label: bandLabel,
  };
  const ageGroup = about.age !== null ? null : about.age_group;
  return card("ok", null, {
    vo2max: { point: round1(vo2), low: round1(vo2 - sd), high: round1(vo2 + sd) },
    mets: { point: round1(toMets(vo2)), low: round1(toMets(vo2 - sd)), high: round1(toMets(vo2 + sd)) },
    comparison,
    headline: P.everyoneHeadline(bandLabel),
    estimateText: T.huntEstimateText(vo2 - sd, vo2 + sd, inputs.model, rhrNote !== null),
    rangeText: P.everyoneRangeText(range, inputs.sex, choice.row, bounds),
    notes: [
      T.HUNT_ALWAYS_NOTE,
      ...(rhrNote ? [rhrNote] : []),
      ...(inputs.model === "bmi" ? [T.HUNT_BMI_NOTE] : []),
      ...(inputs.pa >= HUNT_PA.max ? [T.HUNT_TOP_OF_SCALE_NOTE] : []),
      ...(choice.spansDecades && ageGroup ? [P.everyoneSpansDecadesNote(inputs.sex, choice.row, ageGroup)] : []),
    ],
    model: inputs.model,
    rhrFilled: rhrNote !== null,
    sd: round1(sd),
  });
}

