/**
 * "Among everyone your age" (Phase 5 PR A, D-172, D-173): an estimated VO2max from the athlete's newest eligible
 * run, placed on Mandsager 2018's fitness groups for their sex and decade. Phase 5 PR C adds the micro-tests (grip,
 * push-ups and sit-and-reach against their own tables, D-201; two thresholds, D-204) and the overall among
 * everyone (D-203). Pure and deterministic: asOf is passed in, no clock, no I/O. None of it feeds a CrossFitter
 * domain, the CrossFitter overall or "most room to grow" (D-172: the same run already feeds Cardio among
 * CrossFitters). Design: docs/how-fit-are-you/scoring-model.md#among-everyone-your-age-cardio-fitness.
 */
import { cdfFromPoints, normCdf, normInv } from "@/lib/reference-data/lookup";
import type { ReferenceTable, Row } from "@/lib/reference-data/format";
import { MANDSAGER } from "@/lib/reference-data/config";
import { referenceSource } from "@/data/reference-data/sources";
import { AGE_GROUPS } from "@/lib/fitness-test/config";
import type { SelfReportTest } from "../athlete/local";
import { MICRO_TESTS, microTestValueText } from "../microtests";
import { daysBetween } from "../score/decay";
import { benchmarkValue } from "../score/points";
import type { AthleteAnswers, BenchmarkResult, ProfileResult } from "../score/types";
import { benchmarkKey, type Provenance } from "../self-report";
import * as C from "./config";
import * as T from "./copy";
import { tablePopulationLabel } from "./items";
import { overallRange } from "./model";
import type {
  EveryoneCardio,
  EveryoneComparison,
  EveryoneMeasure,
  EveryoneOverall,
  EveryoneResult,
  EveryoneRun,
  EveryoneSkillInput,
  EveryoneThreshold,
  ReferenceTables,
  TableState,
} from "./types";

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
  skill: null,
});

export interface EveryoneOptions {
  /** The athlete's exact age from About you, when they gave one (D-173: their own decade). */
  age?: number | null;
  provenance?: Provenance;
  /** Micro-test results from the questionnaire (D-202), on this device only. */
  tests?: readonly SelfReportTest[];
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

/**
 * The metric slugs whose "Among everyone" tables the page should load: `peak-mets` with an eligible run, and each
 * micro-test's metric when the athlete has done it, with a sex and an adult age (D-201). Nothing is fetched otherwise.
 */
export function everyoneMetricsNeeded(result: ProfileResult, asOf: string, opts: EveryoneOptions = {}): string[] {
  const out: string[] = everyoneNeeded(result, asOf, opts) ? [MANDSAGER.metric] : [];
  const target = targetAges(result.athlete.age_group, opts.age ?? null);
  if (result.athlete.sex && "lo" in target) for (const m of C.EVERYONE_MEASURES) if (opts.tests?.some((t) => t.test === m.key)) out.push(m.metric);
  return out;
}

export function scoreEveryone(result: ProfileResult, tables: ReferenceTables, asOf: string, opts: EveryoneOptions = {}): EveryoneResult {
  const c = cardio(result, tables, asOf, opts);
  const measures = C.EVERYONE_MEASURES.flatMap((m) => {
    const t = opts.tests?.find((x) => x.test === m.key);
    return t ? [measure(m, t, result, tables, asOf, opts)] : [];
  });
  const thresholds = thresholdResults(result, opts);
  const skills = [c.skill, ...measures.map((m) => m.skillInput)].filter((x): x is EveryoneSkillInput => x !== null);
  return { cardio: c, measures, thresholds, overall: everyoneOverall(skills, result.athlete.sex, result.athlete.age_group) };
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
  // D-203: the band (± VO2_BAND_ML_KG_MIN) is taken as one SD and turned into z with the row's local slope.
  const zPoint = zOnRow(row, toMets(vo2), table.interp);
  const zSd = (zOnRow(row, toMets(vo2 + C.VO2_BAND_ML_KG_MIN), table.interp) - zOnRow(row, toMets(vo2 - C.VO2_BAND_ML_KG_MIN), table.interp)) / 2;
  const multiplier = sourceQuality(row.source_id) * C.MATCH_MULTIPLIER.age * (run.selfReported ? C.SELF_REPORT_PRECISION : 1);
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
    skill: skillInput("cardio", zPoint, 0, zSd * zSd, run.date, asOf, multiplier),
  };
}

// ── z on a row, and one skill's input (D-203) ───────────────────────────────────────────────

const Z_BOUNDS = [normInv(C.P_CLIP[0] / 100), normInv(C.P_CLIP[1] / 100)] as const;

/**
 * z of a value on a row. Inside the stored points it's Φ⁻¹ of the percentile (P_CLIP-clipped). Beyond them the
 * percentile is clamped for display, but z carries on along the end segment's slope (in z per unit), so a result
 * far past the table still counts as far past it, up to P_CLIP.
 */
export function zOnRow(row: Row, value: number, interp: ReferenceTable["interp"]): number {
  const { p, clamped } = cdfFromPoints(row.q, value, interp);
  const clip = (z: number) => Math.min(Z_BOUNDS[1], Math.max(Z_BOUNDS[0], z));
  if (!clamped || row.q.length < 2) return clip(normInv(Math.min(C.P_CLIP[1], Math.max(C.P_CLIP[0], p)) / 100));
  const x = (v: number) => (interp === "z_log" ? Math.log(v) : v);
  const [a, b] = clamped === "low" ? [row.q[0], row.q[1]] : [row.q[row.q.length - 2], row.q[row.q.length - 1]];
  const [za, zb] = [normInv(a[0] / 100), normInv(b[0] / 100)];
  const slope = x(b[1]) === x(a[1]) ? 0 : (zb - za) / (x(b[1]) - x(a[1]));
  const end = clamped === "low" ? { z: za, v: a[1] } : { z: zb, v: b[1] };
  return clip(end.z + slope * (x(value) - x(end.v)));
}

const sourceQuality = (sourceId: string) => referenceSource(sourceId)?.quality_weight ?? 0;

function skillInput(skill: C.SkillKey, z: number, base: number, conversion: number, date: string, asOf: string, multiplier: number): EveryoneSkillInput {
  const drift = C.DRIFT_Z2_PER_YEAR * (Math.max(0, daysBetween(date, asOf)) / C.DAYS_PER_YEAR);
  const total = base + conversion + drift;
  return { skill, z, variance: { base, conversion, drift, total }, multiplier, precision: total > 0 ? multiplier / total : 0 };
}

// ── Which row, for the micro-test tables (D-201) ────────────────────────────────────────────

/** "30-39" → [30, 39]; "80+" → [80, 120]. */
export function rowAges(label: string): [number, number] | null {
  const plus = /^(\d+)\+$/.exec(label);
  if (plus) return [Number(plus[1]), 120];
  const span = /^(\d+)-(\d+)$/.exec(label);
  return span ? [Number(span[1]), Number(span[2])] : null;
}

type Target = { lo: number; hi: number; spansDecades: boolean } | { status: "under_18" | "needs_age" };

/** The ages to compare with: an exact age itself, else the decade that holds the age group (EVERYONE_AGE_ROW, D-173). */
function targetAges(ageGroup: string | null, age: number | null): Target {
  if (age !== null) return age < 18 ? { status: "under_18" } : { lo: age, hi: age, spansDecades: false };
  const choice = everyoneRow(ageGroup, null);
  if (choice.status !== "ok") return { status: choice.status };
  const [lo, hi] = rowAges(choice.row)!;
  return { lo, hi, spansDecades: choice.spansDecades };
}

/**
 * The row for a target: the narrowest row holding all of it ("own" when it's a decade or narrower, "wider" for a
 * merged row), else the nearest row ("nearest", match 0.85). Ties go to the younger row.
 */
export function pickRow(rows: readonly Row[], lo: number, hi: number): { row: Row; kind: "own" | "wider" | "nearest" } | null {
  const spans = rows.map((r) => ({ r, a: rowAges(r.age_group) })).filter((x): x is { r: Row; a: [number, number] } => x.a !== null);
  const holding = spans.filter((x) => x.a[0] <= lo && x.a[1] >= hi).sort((x, y) => x.a[1] - x.a[0] - (y.a[1] - y.a[0]) || x.a[0] - y.a[0]);
  if (holding.length) return { row: holding[0].r, kind: holding[0].a[1] - holding[0].a[0] <= 9 ? "own" : "wider" };
  const dist = (a: [number, number]) => (a[1] < lo ? lo - a[1] : a[0] > hi ? a[0] - hi : 0);
  const near = [...spans].sort((x, y) => dist(x.a) - dist(y.a) || x.a[1] - x.a[0] - (y.a[1] - y.a[0]) || x.a[0] - y.a[0])[0];
  return near ? { row: near.r, kind: "nearest" } : null;
}

/** D-168 labels by percentile: the same boundaries as Mandsager's groups (25th, 50th, 75th, 97.7th). */
export function bandForPercentile(p: number): C.EveryoneBand {
  let band: C.EveryoneBand = C.EVERYONE_BANDS[0].key;
  for (const b of C.EVERYONE_BANDS) if (b.from !== null && p >= b.from) band = b.key;
  return band;
}

const monthDate = (month: string) => `${month}-01`;

function measure(m: (typeof C.EVERYONE_MEASURES)[number], t: SelfReportTest, result: ProfileResult, tables: ReferenceTables, asOf: string, opts: EveryoneOptions): EveryoneMeasure {
  const base: EveryoneMeasure = {
    key: m.key,
    test: t.test,
    skill: m.skill,
    name: MICRO_TESTS[t.test].name,
    status: "ok",
    message: null,
    valueText: microTestValueText(t.test, t.value),
    month: t.month,
    comparison: null,
    headline: null,
    rangeText: null,
    notes: [],
    skillInput: null,
  };
  const target = targetAges(result.athlete.age_group, opts.age ?? null);
  if ("status" in target) return { ...base, status: target.status, message: target.status === "under_18" ? T.EVERYONE_UNDER_18 : T.EVERYONE_NEEDS_AGE };
  const sex = result.athlete.sex;
  if (!sex) return { ...base, status: "needs_sex", message: T.EVERYONE_NEEDS_SEX };
  const label = tablePopulationLabel(m.tableId);
  const st = stateOf(tables, m.tableId);
  if (st.status === "loading") return { ...base, status: "loading", message: T.LOADING_TEXT };
  if (st.status === "failed") return { ...base, status: "load_failed", message: T.loadFailedText(label) };
  const table = st.table;
  const picked = pickRow(
    table.rows.filter((r) => r.metric === m.metric && r.sex === sex && r.bw_band === null),
    target.lo,
    target.hi
  );
  if (!picked) return { ...base, status: "load_failed", message: T.loadFailedText(label) };
  const { row, kind } = picked;
  // Sit-and-reach is asked from the toes; Kjær's box reads SIT_AND_REACH_FEET_CM at the feet.
  const value = m.key === "sit_and_reach" ? t.value + C.SIT_AND_REACH_FEET_CM : t.value;
  const { p, clamped } = cdfFromPoints(row.q, value, table.interp);
  const percentile = round1(p);
  const clampedTo = clamped === "low" ? "below_range" : clamped === "high" ? "above_range" : null;
  const band = bandForPercentile(percentile);
  const bandLabel = T.EVERYONE_BAND_LABEL[band];
  const bounds = [row.q[0][0], row.q[row.q.length - 1][0]] as const;
  const match = kind === "nearest" ? C.MATCH_MULTIPLIER.nearest_age : C.MATCH_MULTIPLIER.age;
  const ageGroup = opts.age != null ? null : result.athlete.age_group;
  return {
    ...base,
    comparison: {
      table_id: table.table_id,
      version: table.version,
      source_id: row.source_id,
      populationLabel: label,
      row: row.age_group,
      n: row.n,
      comparedWith: T.everyoneMeasureComparedWith(sex, row.age_group, label, row.n),
      percentile,
      clamped: clampedTo,
      band,
      label: bandLabel,
    },
    headline: T.everyoneMeasureHeadline(T.EVERYONE_MEASURE_TITLE[m.key], bandLabel),
    rangeText: T.everyonePointText(percentile, clampedTo, sex, row.age_group, bounds),
    notes: [
      ...(kind === "own" && target.spansDecades && ageGroup ? [T.everyoneSpansDecadesNote(sex, row.age_group, ageGroup)] : []),
      ...(kind !== "own" ? [T.everyoneRowNote(sex, row.age_group, kind)] : []),
      T.EVERYONE_MEASURE_NOTES[m.key],
    ],
    skillInput: skillInput(m.skill, zOnRow(row, value, table.interp), C.HOME_TEST_VARIANCE, 0, monthDate(t.month), asOf, sourceQuality(row.source_id) * match * C.TESTED_NOW_PRECISION),
  };
}

// ── Thresholds (D-204) ──────────────────────────────────────────────────────────────────────

/** Whether the athlete's age is inside a study's ages: true, false, or null when an age group straddles them. */
function inAges(ages: readonly [number, number], ageGroup: string | null, age: number | null): boolean | null {
  if (age !== null) return age >= ages[0] && age <= ages[1];
  const g = AGE_GROUPS.find((x) => x.key === ageGroup);
  if (!g) return null;
  const [lo, hi] = [g.min, g.max];
  if (lo >= ages[0] && hi <= ages[1]) return true;
  if (hi < ages[0] || lo > ages[1]) return false;
  return null;
}

function thresholdResults(result: ProfileResult, opts: EveryoneOptions): EveryoneThreshold[] {
  const target = targetAges(result.athlete.age_group, opts.age ?? null);
  if ("status" in target && target.status === "under_18") return [];
  const out: EveryoneThreshold[] = [];
  const sr = opts.tests?.find((t) => t.test === "sitting_rising");
  if (sr) {
    const cat = C.SITTING_RISING.categories.find(([lo, hi]) => sr.value >= lo && sr.value <= hi) ?? C.SITTING_RISING.categories[0];
    const category = `${cat[0]}–${cat[1]}`;
    const inStudy = inAges(C.SITTING_RISING.studyAges, result.athlete.age_group, opts.age ?? null);
    out.push({
      test: "sitting_rising",
      skill: "flexibility",
      name: MICRO_TESTS.sitting_rising.name,
      valueText: microTestValueText("sitting_rising", sr.value),
      month: sr.month,
      category,
      headline: T.sittingRisingHeadline(sr.value, category),
      text: inStudy === false ? `${T.SITTING_RISING_TEXT} ${T.thresholdAgesNote(C.SITTING_RISING.studyAges)}` : T.SITTING_RISING_TEXT,
      inStudyAges: inStudy,
      source_id: "brito-2014",
    });
  }
  const ols = opts.tests?.find((t) => t.test === "one_leg_stand");
  if (ols) {
    const held = ols.value >= 1;
    const inStudy = inAges(C.ONE_LEG_STAND.studyAges, result.athlete.age_group, opts.age ?? null);
    out.push({
      test: "one_leg_stand",
      skill: "balance",
      name: MICRO_TESTS.one_leg_stand.name,
      valueText: microTestValueText("one_leg_stand", ols.value),
      month: ols.month,
      category: held ? "Held" : "Not held",
      headline: T.oneLegStandHeadline(held),
      text: inStudy === false ? `${T.ONE_LEG_STAND_TEXT} ${T.thresholdAgesNote(C.ONE_LEG_STAND.studyAges)}` : T.ONE_LEG_STAND_TEXT,
      inStudyAges: inStudy,
      source_id: "araujo-2022",
    });
  }
  return out;
}

// ── The overall among everyone (D-203) ──────────────────────────────────────────────────────

/**
 * One posterior per skill (prior N(0, 1), one input each: θ̂ = π·z/(π + 1), V = 1/(π + 1)), then the CrossFitter
 * overall's own formula (D-051, `overallRange`) over the skills present. Needs cardio and at least
 * EVERYONE_OVERALL_MIN_SKILLS skills; there's no confidence gate, because every test's error is already in V.
 */
export function everyoneOverall(inputs: readonly EveryoneSkillInput[], sex: "female" | "male" | null, ageGroup: string | null): EveryoneOverall {
  const skills = inputs.map((i) => i.skill);
  if (!sex || !skills.includes("cardio")) return { status: "not_enough_data", skills, text: skills.length ? T.EVERYONE_OVERALL_NEEDS_CARDIO : T.EVERYONE_OVERALL_NOT_ENOUGH };
  if (skills.length < C.EVERYONE_OVERALL_MIN_SKILLS) return { status: "not_enough_data", skills, text: T.EVERYONE_OVERALL_NOT_ENOUGH };
  const posts = inputs.map((i) => ({ theta: (i.precision * i.z) / (i.precision + C.PRIOR_PRECISION), variance: 1 / (i.precision + C.PRIOR_PRECISION) }));
  const r = overallRange(posts);
  const band = bandForPercentile(100 * normCdf(r.center / r.S));
  const label = T.EVERYONE_BAND_LABEL[band];
  const order = C.SKILL_DOMAINS;
  const sorted = [...skills].sort((a, b) => order.indexOf(a) - order.indexOf(b));
  return {
    status: "ok",
    low: r.low,
    high: r.high,
    band,
    label,
    skills: sorted,
    text: T.everyoneOverallText(r.low, r.high, sex, ageGroup),
    detail: T.everyoneOverallDetail(sorted.map(C.domainLabel)),
  };
}
