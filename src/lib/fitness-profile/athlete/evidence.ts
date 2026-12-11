/**
 * Evidence rows: the athlete's inputs (not scorer outputs), so a future model can re-score them
 * (plans/phase-2c-athlete-data.md, `fitness_athlete_evidence`). Built in the browser from an import, a
 * manual-entry store or (later) the questionnaire, and validated again on the server with the same checks.
 *
 * Never in a row: free text (comments, excerpts, evidence notes, benchmark names typed by a gym), workout
 * ids, gym details, pain or struggle signals, or a day of the month (D-057: months only). `flags` is a closed
 * set of booleans (EVIDENCE_FLAGS), never text.
 *
 * Pure: no clock (callers pass the latest allowed month), no I/O.
 */
import { z } from "zod";
import type { FitnessProfile } from "@/lib/contracts/fitness-profile.schema";
import { SlugSchema, StepIdSchema } from "@/lib/movement-library/schema";
import { difficulty, type LibraryView } from "../library";
import { effectiveLadderExposure, heavyRx } from "../score";
import { LB_PER_KG } from "../score/config";
import { monthOf } from "../score/decay";
import { benchmarkValue } from "../score/points";
import { EXCLUDE, INCLUDE, type AthleteAnswers, type Overrides } from "../score/types";
import { checkLayer2 } from "../semantic";
import type { SelfReport } from "./local";
import { PLAUSIBLE } from "./plausible";

/** Kinds the endpoints accept today. `answer` and `micro_test` arrive with the questionnaire (Phase Q). */
export const EVIDENCE_KINDS = ["lift_set", "benchmark", "movement_exposure", "movement_level", "open_score"] as const;
/**
 * Every kind the table can hold: the accepted ones, the questionnaire's, and the derived points copied from
 * the retired `fitness_profile_contribution_points` by migration 0024 (`load_lens_b`, `lift_e1rm`; D-071).
 */
export const STORED_EVIDENCE_KINDS = [...EVIDENCE_KINDS, "answer", "micro_test", "load_lens_b", "lift_e1rm"] as const;
export type EvidenceKind = (typeof EVIDENCE_KINDS)[number];

/** The closed set of flags. Booleans only (data-and-privacy.md: "flags never holds text"). */
export const EVIDENCE_FLAGS = [
  "made", // lift set: completed (false = a missed attempt)
  "max_effort", // lift set: a max effort (a lift record, a test, or "yes" in manual entry); false = a floor (D-062)
  "gym_modified", // the gym changed the programmed workout (a close variant, D-011)
  "heavy_rx", // the workout's RX load was heavy (> 1.2 × common RX)
  "under_fatigue", // a load inside a metcon, not a strength part
  "pr", // the athlete marked it as a PR
  "modified", // benchmark: not the workout as written (canonical: false)
  "interval", // benchmark: one interval of a set, not a single effort
  "rx_most", // self-reported RX level: "most of the time" (false = "sometimes")
] as const;
export type EvidenceFlag = (typeof EVIDENCE_FLAGS)[number];

/** Units a row's value is in. "difficulty" is the ladder's 0–140 scale (RX = 100). */
export const EVIDENCE_UNITS = ["lb", "kg", "seconds", "reps", "rounds_reps", "calories", "meters", "difficulty"] as const;
/** Where a row came from: the athlete's log, their own word, or a test done in the tool (questionnaire §4.4). */
export const PROVENANCES = ["logged", "self_report", "tested_now"] as const;
/** A lift set's source in the import file, or a questionnaire answer's "how sure?" (questionnaire §4.5). */
export const QUALITIES = ["lift_record", "strength_part", "test_week", "tested_recent", "estimate"] as const;

/** At most this many evidence rows per save (plan, "Validation and limits"). ShredStack judgment. */
export const MAX_EVIDENCE = 2000;

/** First day of a month, "YYYY-MM-01" (D-057). */
export const MonthDateSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])-01$/, "must be the first day of a month (YYYY-MM-01)");
export const EARLIEST_MONTH = "2000-01-01";

export const FlagsSchema = z.strictObject(Object.fromEntries(EVIDENCE_FLAGS.map((f) => [f, z.boolean().optional()])) as Record<EvidenceFlag, z.ZodOptional<z.ZodBoolean>>);

export const EvidenceRowSchema = z.strictObject({
  kind: z.enum(EVIDENCE_KINDS),
  key: z.union([SlugSchema, z.string().regex(/^\d{2}\.\d$/)]),
  step_id: StepIdSchema.nullable(),
  value: z.number().finite(),
  unit: z.enum(EVIDENCE_UNITS),
  reps: z.int().min(0).max(10_000).nullable(),
  division: z.enum(["rx", "scaled", "foundations"]).nullable(),
  month: MonthDateSchema,
  confidence: z.enum(["high", "medium", "low"]).nullable(),
  provenance: z.enum(PROVENANCES),
  quality: z.enum(QUALITIES).nullable(),
  flags: FlagsSchema,
});
export type EvidenceRow = z.infer<typeof EvidenceRowSchema>;

/** The latest month a row may carry: the month of `nowMs` (UTC). */
export function latestMonth(nowMs: number): string {
  const d = new Date(nowMs);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-01`;
}

const toLb = (value: number, unit: string) => (unit === "kg" ? value * LB_PER_KG : value);
/** Loads in a lift set or a loaded movement: PLAUSIBLE.lift_e1rm's ceiling (./plausible.ts). */
const LOAD_MAX_LB = PLAUSIBLE.lift_e1rm.max;

/** The contract's score_type → the row's unit (null: no unit we store, so the row is skipped). */
function benchmarkUnit(scoreType: string, loadUnit: "lb" | "kg"): EvidenceRow["unit"] | null {
  switch (scoreType) {
    case "time":
      return "seconds";
    case "reps":
      return "reps";
    case "rounds_reps":
      return "rounds_reps";
    case "calories":
      return "calories";
    case "distance":
      return "meters";
    case "load":
      return loadUnit;
    default:
      return null;
  }
}

/** Every reason a row can't be stored (the server's semantic check; the builders drop such rows first). */
export function checkEvidenceRow(r: EvidenceRow, lib: LibraryView, latest: string): string[] {
  const issues: string[] = [];
  if (r.month < EARLIEST_MONTH || r.month > latest) issues.push("month must be from 2000 to this month");
  const nullStep = () => r.step_id !== null && issues.push("step_id must be null");
  switch (r.kind) {
    case "lift_set": {
      if (!lib.lifts.has(r.key)) issues.push("unknown lift");
      if (r.unit !== "lb" && r.unit !== "kg") issues.push("unit must be lb or kg");
      const lb = toLb(r.value, r.unit);
      if (lb < PLAUSIBLE.lift_e1rm.min || lb > LOAD_MAX_LB) issues.push(`load must be ${PLAUSIBLE.lift_e1rm.min}–${LOAD_MAX_LB} lb`);
      if (r.reps === null || r.reps < 1 || r.reps > 10) issues.push("reps must be 1–10");
      if (r.division !== null) issues.push("division must be null");
      nullStep();
      break;
    }
    case "benchmark": {
      if (!lib.benchmarks.has(r.key)) issues.push("unknown benchmark");
      if (r.value < PLAUSIBLE.benchmark.min || r.value > PLAUSIBLE.benchmark.max) issues.push(`value must be ${PLAUSIBLE.benchmark.min}–${PLAUSIBLE.benchmark.max}`);
      if (r.division === null) issues.push("division is required");
      if (r.unit === "difficulty") issues.push("unit can't be difficulty");
      nullStep();
      break;
    }
    case "movement_exposure": {
      if (lib.ladders.has(r.key)) {
        const d = r.step_id ? difficulty(lib, r.key, r.step_id) : null;
        if (d === null) issues.push("step_id must be a step on this movement's ladder");
        else if (d !== r.value) issues.push("value must equal the step's difficulty");
        if (r.unit !== "difficulty") issues.push("unit must be difficulty");
      } else if (lib.loaded.has(r.key)) {
        nullStep();
        if (r.unit !== "lb" && r.unit !== "kg") issues.push("unit must be lb or kg");
        const lb = toLb(r.value, r.unit);
        if (lb < 0 || lb > LOAD_MAX_LB) issues.push(`load must be 0–${LOAD_MAX_LB} lb`);
      } else issues.push("unknown movement");
      if (r.division === null) issues.push("division is required");
      if (r.confidence === null) issues.push("confidence is required");
      break;
    }
    case "movement_level": {
      const d = lib.ladders.has(r.key) && r.step_id ? difficulty(lib, r.key, r.step_id) : null;
      if (!lib.ladders.has(r.key)) issues.push("unknown movement");
      else if (d === null) issues.push("step_id must be a step on this movement's ladder");
      else if (d !== r.value) issues.push("value must equal the step's difficulty");
      if (r.unit !== "difficulty") issues.push("unit must be difficulty");
      if (r.division !== null) issues.push("division must be null");
      break;
    }
    case "open_score": {
      if (!/^\d{2}\.\d$/.test(r.key)) issues.push('key must look like "25.2"');
      if (!Number.isInteger(r.value) || r.value < PLAUSIBLE.open_score.min || r.value > PLAUSIBLE.open_score.max) issues.push(`value must be whole reps, ${PLAUSIBLE.open_score.min}–${PLAUSIBLE.open_score.max}`);
      if (r.unit !== "reps") issues.push("unit must be reps");
      if (r.division === null) issues.push("division is required");
      nullStep();
      break;
    }
  }
  if (r.quality !== null && r.kind !== "lift_set") issues.push("quality is only for lift sets");
  return issues;
}

/** Keep the rows the server will accept, newest first, at most MAX_EVIDENCE. */
function finish(rows: EvidenceRow[], lib: LibraryView, latest: string): EvidenceRow[] {
  return rows
    .filter((r) => EvidenceRowSchema.safeParse(r).success && checkEvidenceRow(r, lib, latest).length === 0)
    .sort((a, b) => (a.month < b.month ? 1 : a.month > b.month ? -1 : 0))
    .slice(0, MAX_EVIDENCE);
}

const row = (r: Omit<EvidenceRow, "flags"> & { flags?: EvidenceRow["flags"] }): EvidenceRow => ({ ...r, flags: r.flags ?? {} });

/**
 * An imported profile's evidence, after the athlete's review answers: lift sets, benchmark results with a
 * library slug, every usable ladder or loaded exposure, and Open scores with a known rep total. What the
 * review left out (pain-flagged, needs-review, "leave it out", couldn't use) is not saved.
 */
/** sex: the athlete's, from About you, for a 1.1 file's heavy RX when the export didn't know it (D-143). */
export function evidenceFromImport(profile: FitnessProfile, overrides: Overrides, lib: LibraryView, latest: string, sex: AthleteAnswers["sex"] = null): EvidenceRow[] {
  const l2 = checkLayer2(profile, lib);
  const units = profile.athlete.units;
  const rows: EvidenceRow[] = [];

  profile.lifts.forEach((l, i) => {
    if (l2.excludedLifts.has(i) || l.load <= 0) return;
    rows.push(
      row({ kind: "lift_set", key: l.lift, step_id: null, value: l.load, unit: units, reps: l.reps, division: null, month: monthOf(l.date), confidence: null, provenance: "logged", quality: l.source, flags: { made: l.made, max_effort: l.source !== "strength_part" } })
    );
  });

  profile.benchmarks.forEach((b, i) => {
    if (!b.slug || l2.excludedBenchmarks.has(i)) return;
    const unit = benchmarkUnit(b.score_type, units);
    const value = benchmarkValue(b.score, b.score_type);
    if (!unit || value === null) return;
    const flags: EvidenceRow["flags"] = {};
    if (b.canonical === false) flags.modified = true;
    if (b.format === "interval") flags.interval = true;
    rows.push(row({ kind: "benchmark", key: b.slug, step_id: null, value, unit, reps: null, division: b.division, month: monthOf(b.date), confidence: null, provenance: "logged", quality: null, flags }));
  });

  for (const m of profile.movements) {
    if (l2.excludedMovements.has(m.slug)) continue;
    if (lib.ladders.has(m.slug)) {
      for (const e of m.exposures) {
        const eff = effectiveLadderExposure(e, m.slug, overrides, l2, lib);
        const d = eff.usable ? difficulty(lib, m.slug, eff.performed) : null;
        if (d === null || !eff.performed) continue;
        const flags: EvidenceRow["flags"] = {};
        if (e.gym_modified) flags.gym_modified = true;
        if (e.pr_signal) flags.pr = true;
        rows.push(row({ kind: "movement_exposure", key: m.slug, step_id: eff.performed, value: d, unit: "difficulty", reps: e.reps, division: e.division, month: monthOf(e.date), confidence: eff.confidence, provenance: "logged", quality: null, flags }));
      }
    } else if (lib.loaded.has(m.slug)) {
      for (const e of m.exposures) {
        const o = overrides[e.exposure_id];
        if (o === EXCLUDE || (e.exclude_from_competency && o !== INCLUDE) || !e.load) continue;
        const flags: EvidenceRow["flags"] = { heavy_rx: heavyRx(e.load, sex, lib.loaded.get(m.slug)), under_fatigue: e.load.under_fatigue };
        if (e.gym_modified) flags.gym_modified = true;
        if (e.pr_signal) flags.pr = true;
        rows.push(row({ kind: "movement_exposure", key: m.slug, step_id: null, value: e.load.used, unit: e.load.unit, reps: e.reps, division: e.division, month: monthOf(e.date), confidence: e.confidence, provenance: "logged", quality: null, flags }));
      }
    }
  }

  for (const o of profile.open_history) {
    if (o.total_reps === null) continue;
    rows.push(row({ kind: "open_score", key: o.open_id, step_id: null, value: o.total_reps, unit: "reps", reps: null, division: o.division, month: monthOf(o.date), confidence: o.total_reps_source === "unknown" ? "low" : "high", provenance: "logged", quality: null, flags: {} }));
  }

  return finish(rows, lib, latest);
}

/** The library score type a manual benchmark is typed in, mapped onto the contract's (no "product" for manual entry). */
export function contractScoreType(libScoreType: string): "time" | "reps" | "rounds_reps" | "load" | "calories" | "distance" | "other" {
  return libScoreType === "time" || libScoreType === "reps" || libScoreType === "rounds_reps" || libScoreType === "load" || libScoreType === "calories" || libScoreType === "distance"
    ? libScoreType
    : "other";
}

/** Manual entries (and, later, questionnaire answers) as evidence rows, provenance `self_report`. */
export function evidenceFromSelfReport(sr: SelfReport, lib: LibraryView, latest: string): EvidenceRow[] {
  const rows: EvidenceRow[] = [];
  for (const l of sr.lifts) {
    rows.push(row({ kind: "lift_set", key: l.lift, step_id: null, value: l.load, unit: l.unit, reps: l.reps, division: null, month: `${l.month}-01`, confidence: null, provenance: "self_report", quality: null, flags: { made: true, max_effort: l.max_effort } }));
  }
  for (const b of sr.benchmarks) {
    const def = lib.benchmarks.get(b.slug);
    if (!def) continue;
    const scoreType = contractScoreType(def.score_type);
    const unit = benchmarkUnit(scoreType, "lb");
    const value = benchmarkValue(b.score, scoreType);
    if (!unit || value === null) continue;
    rows.push(row({ kind: "benchmark", key: b.slug, step_id: null, value, unit, reps: null, division: b.division, month: `${b.month}-01`, confidence: null, provenance: "self_report", quality: null, flags: {} }));
  }
  for (const v of sr.levels) {
    const d = difficulty(lib, v.slug, v.step_id);
    if (d === null) continue;
    const flags: EvidenceRow["flags"] = v.rx_frequency ? { rx_most: v.rx_frequency === "most" } : {};
    rows.push(row({ kind: "movement_level", key: v.slug, step_id: v.step_id, value: d, unit: "difficulty", reps: null, division: null, month: `${v.month}-01`, confidence: null, provenance: "self_report", quality: null, flags }));
  }
  return finish(rows, lib, latest);
}

/** The window a source covers, as months: the earliest and latest month among its rows (null when empty). */
export function windowOf(rows: readonly EvidenceRow[]): { start: string; end: string } | null {
  if (!rows.length) return null;
  const months = rows.map((r) => r.month).sort();
  return { start: months[0], end: months[months.length - 1] };
}
