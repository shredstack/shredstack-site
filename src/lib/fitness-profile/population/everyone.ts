/**
 * "Among everyone your age" (Phase 5 PR A, D-172, D-173): an estimated VO2max from the athlete's newest eligible
 * run, placed on Mandsager 2018's fitness groups for their sex and decade. Pure and deterministic: asOf is
 * passed in, no clock, no I/O. It never feeds a domain, the overall or "most room to grow" (D-172: the same run
 * already feeds Cardio among CrossFitters). Design: docs/how-fit-are-you/scoring-model.md#among-everyone-your-age-cardio-fitness.
 */
import { cdfFromPoints } from "@/lib/reference-data/lookup";
import type { ReferenceTable, Row } from "@/lib/reference-data/format";
import { MANDSAGER } from "@/lib/reference-data/config";
import { daysBetween } from "../score/decay";
import { benchmarkValue } from "../score/points";
import type { AthleteAnswers, BenchmarkResult, ProfileResult } from "../score/types";
import { benchmarkKey, type Provenance } from "../self-report";
import * as C from "./config";
import * as T from "./copy";
import { tablePopulationLabel } from "./items";
import type { EveryoneCardio, EveryoneComparison, EveryoneResult, EveryoneRun, ReferenceTables, TableState } from "./types";

const round1 = (x: number) => Math.round(x * 10) / 10;
const fmtTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

// ── The formula (D-172) ─────────────────────────────────────────────────────────────────────

/** Daniels–Gilbert: estimated VO2max (mL/kg/min) from a race distance (m) and time (s). `DANIELS_GILBERT` in config.ts. */
export function danielsGilbertVo2max(distanceM: number, seconds: number): number {
  const t = seconds / 60;
  const v = distanceM / t;
  const [a, b, c] = C.DANIELS_GILBERT.vo2;
  const [f0, f1, k1, f2, k2] = C.DANIELS_GILBERT.frac;
  const vo2 = a + b * v + c * v * v;
  const share = f0 + f1 * Math.exp(k1 * t) + f2 * Math.exp(k2 * t);
  return vo2 / share;
}

// ── Which run (D-172) ───────────────────────────────────────────────────────────────────────

const daysInMonth = (y: number, m: number) => [31, y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];

/** "2026-12-11" minus 24 months → "2024-12-11" (the day is clamped to the month's length). No Date, no clock. */
export function monthsBefore(iso: string, months: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const total = y * 12 + (m - 1) - months;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  const nd = Math.min(d, daysInMonth(ny, nm));
  return `${ny}-${String(nm).padStart(2, "0")}-${String(nd).padStart(2, "0")}`;
}

/** The population layer's benchmark rules (scoring-model.md): Rx, as written, a single effort, a readable time. */
function eligibleRun(b: BenchmarkResult): number | null {
  if (b.division !== "rx" || b.canonical === false || b.format === "interval" || b.scoreType !== "time") return null;
  const s = benchmarkValue(b.score, b.scoreType);
  return s !== null && s > 0 ? s : null;
}

/**
 * The newest eligible 5 km in the last VO2_MAX_AGE_MONTHS; with none, the newest eligible 1-mile run (D-172).
 * Future-dated results are ignored. Ties on date keep the faster time.
 */
export function chooseRun(benchmarks: readonly BenchmarkResult[], asOf: string, provenance?: Provenance): EveryoneRun | null {
  const from = monthsBefore(asOf, C.VO2_MAX_AGE_MONTHS);
  for (const { slug } of C.VO2_RUNS) {
    const runs = benchmarks
      .filter((b) => b.slug === slug && b.date >= from && daysBetween(b.date, asOf) >= 0)
      .map((b) => ({ b, s: eligibleRun(b) }))
      .filter((x): x is { b: BenchmarkResult; s: number } => x.s !== null)
      .sort((x, y) => (x.b.date < y.b.date ? 1 : x.b.date > y.b.date ? -1 : x.s - y.s));
    const pick = runs[0];
    if (pick)
      return {
        slug,
        name: pick.b.name,
        date: pick.b.date,
        seconds: pick.s,
        valueText: fmtTime(pick.s),
        selfReported: provenance?.benchmarks.has(benchmarkKey(slug, pick.b.date, pick.b.score)) ?? false,
      };
  }
  return null;
}

// ── Which row (D-173) ───────────────────────────────────────────────────────────────────────

/** Mandsager's decade for an exact age: 18–19, 20–29 … 70–79, 80+; null under 18. */
export function decadeForAge(age: number): string | null {
  if (age < 18) return null;
  if (age < 20) return "18-19";
  if (age >= 80) return "80+";
  const lo = Math.floor(age / 10) * 10;
  return `${lo}-${lo + 9}`;
}

export type RowChoice = { status: "ok"; row: string; spansDecades: boolean } | { status: "under_18" } | { status: "needs_age" };

/** An exact age uses its own decade; an age group the decade that holds it (EVERYONE_AGE_ROW); under 18 none. */
export function everyoneRow(ageGroup: string | null, age: number | null): RowChoice {
  if (age !== null) {
    const row = decadeForAge(age);
    return row ? { status: "ok", row, spansDecades: false } : { status: "under_18" };
  }
  if (ageGroup === null) return { status: "needs_age" };
  if (!(ageGroup in C.EVERYONE_AGE_ROW)) return { status: "needs_age" };
  const r = C.EVERYONE_AGE_ROW[ageGroup];
  return r ? { status: "ok", row: r.row, spansDecades: r.spansDecades } : { status: "under_18" };
}

// ── Placing it (D-168, D-173) ───────────────────────────────────────────────────────────────

/** Percentile of `mets` in a row (higher is better), clamped to the stored 25th–97.7th and flagged. */
export function placeOnRow(row: Row, mets: number, interp: ReferenceTable["interp"]): { percentile: number; clamped: "below_range" | "above_range" | null } {
  const { p, clamped } = cdfFromPoints(row.q, mets, interp);
  return { percentile: round1(p), clamped: clamped === "low" ? "below_range" : clamped === "high" ? "above_range" : null };
}

/** The band label from the point estimate's METs against the row's cut points (the paper's own boundaries). */
export function bandFor(row: Row, mets: number): C.EveryoneBand {
  let band: C.EveryoneBand = C.EVERYONE_BANDS[0].key;
  for (const b of C.EVERYONE_BANDS) {
    if (b.from === null) continue;
    const cut = row.q.find(([p]) => p === b.from);
    if (cut && mets >= cut[1]) band = b.key;
  }
  return band;
}

/**
 * Both ends of the band, each placed on the row. An end inside the published range is rounded outward to
 * EVERYONE_ROUND_TO and kept within it; an end beyond it stays at the outer cut point and is flagged.
 */
export function rangeOf(row: Row, metsLow: number, metsHigh: number, interp: ReferenceTable["interp"]): EveryoneComparison["range"] {
  const lo = placeOnRow(row, metsLow, interp);
  const hi = placeOnRow(row, metsHigh, interp);
  const [minP, maxP] = [row.q[0][0], row.q[row.q.length - 1][0]];
  const step = C.EVERYONE_ROUND_TO;
  // A tiny epsilon keeps a value exactly on a step (50.0) from rounding a whole step outward.
  const low = lo.clamped ? lo.percentile : Math.max(minP, Math.floor(lo.percentile / step + 1e-9) * step);
  const high = hi.clamped ? hi.percentile : Math.min(maxP, Math.ceil(hi.percentile / step - 1e-9) * step);
  return { low, high, lowEnd: lo.clamped, highEnd: hi.clamped };
}

// ── The section ─────────────────────────────────────────────────────────────────────────────

const stateOf = (tables: ReferenceTables, id: string): TableState => (tables[id] as TableState | undefined) ?? { status: "loading" };

const empty = (status: EveryoneCardio["status"], message: string | null, run: EveryoneRun | null = null, notes: string[] = []): EveryoneCardio => ({
  status,
  message,
  run,
  vo2max: null,
  mets: null,
  comparison: null,
  headline: null,
  estimateText: null,
  rangeText: null,
  notes,
});

export interface EveryoneOptions {
  /** The athlete's exact age from About you, when they gave one (D-173: their own decade). */
  age?: number | null;
  provenance?: Provenance;
}

type Pre =
  | { done: EveryoneCardio }
  | { run: EveryoneRun; sex: "female" | "male"; row: string; spansDecades: boolean; vo2: number; ageGroup: string | null };

/** Everything that doesn't need the table: the run, the formula, the row, and the statuses that stop early. */
function prepare(athlete: AthleteAnswers, benchmarks: readonly BenchmarkResult[], asOf: string, opts: EveryoneOptions): Pre {
  const choice = everyoneRow(athlete.age_group, opts.age ?? null);
  if (choice.status === "under_18") return { done: empty("under_18", T.EVERYONE_UNDER_18) };
  const run = chooseRun(benchmarks, asOf, opts.provenance);
  if (!run) return { done: empty("no_run", T.EVERYONE_NO_RUN) };
  if (!athlete.sex) return { done: empty("needs_sex", T.EVERYONE_NEEDS_SEX, run) };
  if (choice.status === "needs_age") return { done: empty("needs_age", T.EVERYONE_NEEDS_AGE, run) };
  const distanceM = C.VO2_RUNS.find((r) => r.slug === run.slug)!.distanceM;
  return { run, sex: athlete.sex, row: choice.row, spansDecades: choice.spansDecades, vo2: danielsGilbertVo2max(distanceM, run.seconds), ageGroup: opts.age != null ? null : athlete.age_group };
}

/** Whether the page should load the Mandsager table: only with an eligible run, a sex and an adult decade. */
export function everyoneNeeded(result: ProfileResult, asOf: string, opts: EveryoneOptions = {}): boolean {
  return !("done" in prepare(result.athlete, result.benchmarks, asOf, opts));
}

export function scoreEveryone(result: ProfileResult, tables: ReferenceTables, asOf: string, opts: EveryoneOptions = {}): EveryoneResult {
  return { cardio: cardio(result, tables, asOf, opts) };
}

function cardio(result: ProfileResult, tables: ReferenceTables, asOf: string, opts: EveryoneOptions): EveryoneCardio {
  const pre = prepare(result.athlete, result.benchmarks, asOf, opts);
  if ("done" in pre) return pre.done;
  const { run, sex, row: rowLabel, vo2 } = pre;
  const tableId = C.TABLE.everyone;
  const label = tablePopulationLabel(tableId);
  const st = stateOf(tables, tableId);
  if (st.status === "loading") return empty("loading", T.LOADING_TEXT, run);
  if (st.status === "failed") return empty("load_failed", T.loadFailedText(label), run);

  const table = st.table;
  const row = table.rows.find((r) => r.metric === MANDSAGER.metric && r.sex === sex && r.age_group === rowLabel && r.bw_band === null);
  // Every sex × decade is in the committed table (tests/reference-data); a missing row would be a broken table, so treat it as one.
  if (!row) return empty("load_failed", T.loadFailedText(label), run);

  const vo2max = { point: round1(vo2), low: round1(vo2 - C.VO2_BAND_ML_KG_MIN), high: round1(vo2 + C.VO2_BAND_ML_KG_MIN) };
  const toMets = (x: number) => x / C.ML_KG_MIN_PER_MET;
  const mets = { point: round1(toMets(vo2)), low: round1(toMets(vo2 - C.VO2_BAND_ML_KG_MIN)), high: round1(toMets(vo2 + C.VO2_BAND_ML_KG_MIN)) };
  const point = placeOnRow(row, toMets(vo2), table.interp);
  const range = rangeOf(row, toMets(vo2 - C.VO2_BAND_ML_KG_MIN), toMets(vo2 + C.VO2_BAND_ML_KG_MIN), table.interp);
  const band = bandFor(row, toMets(vo2));
  const bandLabel = T.EVERYONE_BAND_LABEL[band];
  const bounds = [row.q[0][0], row.q[row.q.length - 1][0]] as const;

  const comparison: EveryoneComparison = {
    table_id: table.table_id,
    version: table.version,
    source_id: row.source_id,
    populationLabel: label,
    row: rowLabel,
    n: row.n,
    comparedWith: T.everyoneComparedWith(sex, rowLabel, label, row.n),
    percentile: point.percentile,
    clamped: point.clamped,
    range,
    band,
    label: bandLabel,
  };
  const notes = [
    ...(pre.spansDecades && pre.ageGroup ? [T.everyoneSpansDecadesNote(sex, rowLabel, pre.ageGroup)] : []),
    ...(run.slug === "run-1-mile" ? [T.EVERYONE_MILE_NOTE] : []),
  ];
  return {
    status: "ok",
    message: null,
    run,
    vo2max,
    mets,
    comparison,
    headline: T.everyoneHeadline(bandLabel),
    estimateText: T.everyoneEstimateText(vo2max.low, vo2max.high, run.slug, run.valueText),
    rangeText: T.everyoneRangeText(range, sex, rowLabel, bounds),
    notes,
  };
}
