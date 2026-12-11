/**
 * Metric extraction, eligibility and source choice (scoring-model.md "Metric map" and "Choosing the
 * source"): turns Half 1's lifts, benchmarks and gymnastics tiers into population items, each with its
 * percentile, z and precision per domain, or the reason it has none. Pure; asOf is passed in.
 */
import { COMMUNITY_SOURCE, referenceSource } from "@/data/reference-data/sources";
import { BUNDLED_MANIFEST } from "@/lib/reference-data/attribution";
import { METRICS, type AgeGroup } from "@/lib/reference-data/config";
import { normInv, percentileOf, type LookupResult } from "@/lib/reference-data/lookup";
import type { ReferenceTable } from "@/lib/reference-data/format";
import { communityBenchmarkValue } from "../community/aggregate";
import { COMMUNITY_METRICS, COMMUNITY_TABLE_ID, MIN_N } from "../community/config";
import type { LibraryView } from "../library";
import { LB_PER_KG } from "../score/config";
import { daysBetween } from "../score/decay";
import { benchmarkValue } from "../score/points";
import type { AthleteAnswers, BenchmarkResult, LiftResult, ProfileResult } from "../score/types";
import { benchmarkKey, liftSetKey, type Provenance } from "../self-report";
import * as C from "./config";
import * as T from "./copy";
import type { CommunityState, Comparison, ContextLine, ItemReason, PopulationItem, ReferenceTables, TableState } from "./types";

const stateOf = (tables: ReferenceTables, id: string): TableState => (tables[id] as TableState | undefined) ?? { status: "loading" };

/** The community table's state (D-105): missing means "none", so nothing changes until a table exists. */
const communityState = (tables: ReferenceTables): CommunityState => tables[COMMUNITY_TABLE_ID] ?? { status: "none" };
/** Whether community lookups happen at all: only once the page asked for the table and one exists (or is loading/failed). */
const communityOn = (tables: ReferenceTables) => communityState(tables).status !== "none";

/** Who a table describes, from the registry via the bundled manifest (works before the table has loaded). */
export function tablePopulationLabel(tableId: string): string {
  if (tableId === COMMUNITY_TABLE_ID) return COMMUNITY_SOURCE.population_label;
  const entry = BUNDLED_MANIFEST.tables.find((t) => t.table_id === tableId);
  return (entry && referenceSource(entry.source_id)?.population_label) ?? tableId;
}

const fmtLoad = (lb: number, units: "lb" | "kg") => (units === "kg" ? `${Math.round((lb / LB_PER_KG) * 10) / 10} kg` : `${Math.round(lb * 10) / 10} lb`);
const fmtTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

const blank = (o: Pick<PopulationItem, "id" | "kind" | "key" | "name">): PopulationItem => ({
  ...o,
  metricClass: null,
  status: "not_eligible",
  reason: null,
  message: null,
  value: null,
  valueText: null,
  reps: null,
  date: null,
  lowerBound: false,
  comparison: null,
  fallbackFrom: null,
  context: [],
  modelEstimate: null,
  z: null,
  variance: null,
  weights: {},
  precision: {},
  badge: "history",
  excludedResults: [],
});

const excluded = (item: PopulationItem, reason: ItemReason): PopulationItem => ({
  ...item,
  status: "not_eligible",
  reason,
  message: T.reasonText(reason, { name: item.name, slug: item.key, kind: item.kind }),
});

// ── Lookups ───────────────────────────────────────────────────────────────────────────────

function rowExtremes(table: ReferenceTable, metric: string, sex: "female" | "male") {
  const rows = table.rows.filter((r) => r.metric === metric && r.sex === sex && r.bw_band === null && r.age_group !== "all");
  return { maxMin: Math.max(...rows.map((r) => r.age_min)), minMax: Math.min(...rows.map((r) => r.age_max)) };
}

function compare(table: ReferenceTable, metric: string, value: number, athlete: AthleteAnswers, lowerBound: boolean): Comparison | null {
  const sex = athlete.sex!;
  const usesBodyweight = METRICS[metric as keyof typeof METRICS]?.bodyweight ?? table.metrics[metric]?.bodyweight ?? false;
  const bodyweightLb = usesBodyweight && athlete.bodyweight ? (athlete.units === "kg" ? athlete.bodyweight * LB_PER_KG : athlete.bodyweight) : null;
  const ageGroup = (athlete.age_group as AgeGroup | null) ?? "unknown";
  const r: LookupResult = percentileOf(table, { metric, sex, ageGroup, bodyweightLb, nearestAge: true }, value);
  if (r.status !== "ok") return null;
  const populationLabel = referenceSource(r.source_id)?.population_label ?? r.source_id;
  const row = table.rows.find((x) => x.metric === metric && x.sex === sex && x.age_group === r.ageGroup && x.bw_band === null);
  const ext = rowExtremes(table, metric, sex);
  return {
    percentile: r.percentile,
    n: r.n,
    level: r.level,
    ageGroup: r.ageGroup,
    bwBand: r.bwBand,
    clamped: r.clamped ?? null,
    source_id: r.source_id,
    table_id: r.table_id,
    version: r.version,
    populationLabel,
    comparedWith: T.comparedWithLine(sex, r.ageGroup, r.bwBand, populationLabel, r.n),
    matchNotes: T.matchNotes({
      sex,
      level: r.level,
      athleteAge: athlete.age_group,
      rowAge: r.ageGroup,
      rowIsOldest: row ? row.age_min === ext.maxMin : false,
      rowIsYoungest: row ? row.age_max === ext.minMax : false,
      usesBodyweight,
      bodyweightKnown: bodyweightLb !== null,
      rowBand: r.bwBand,
    }),
    headline: T.headline(r.percentile, r.clamped ?? null, lowerBound),
    // D-103 / D-106: a community bucket below MIN_N is an early read. Reference rows always have n ≥ MIN_N.
    ...(r.source_id === COMMUNITY_SOURCE.source_id && r.n < MIN_N ? { early: true as const } : {}),
  };
}

/** Primary lookup, with D-047's Mangine fallback only when the primary table failed. */
function withPrimary(item: PopulationItem, metric: string, value: number, def: C.MetricDef, athlete: AthleteAnswers, tables: ReferenceTables): PopulationItem {
  const base = { ...item, metricClass: def.class, weights: { ...def.weights } };
  if (!athlete.sex) return excluded(base, "needs_sex");
  let tableId: string = def.primary;
  let st = stateOf(tables, tableId);
  let fallbackFrom: string | null = null;
  if (st.status === "failed" && def.fallback) {
    fallbackFrom = tableId;
    tableId = def.fallback;
    st = stateOf(tables, tableId);
  }
  const contextIds = [...(def.context ?? []), ...(def.primary !== COMMUNITY_TABLE_ID && communityOn(tables) && COMMUNITY_METRICS[metric] ? [COMMUNITY_TABLE_ID] : [])];
  const context: ContextLine[] = contextIds.map((id) => contextLine(id, metric, value, athlete, tables, item.lowerBound));
  if (st.status === "loading") return { ...base, status: "loading", message: T.LOADING_TEXT, context, fallbackFrom };
  if (st.status === "failed") return { ...base, status: "load_failed", message: T.loadFailedText(tablePopulationLabel(tableId)), context, fallbackFrom };
  const comparison = compare(st.table, metric, value, athlete, item.lowerBound);
  if (!comparison) return { ...excluded(base, "no_reference"), context };
  const badge = comparison.source_id === COMMUNITY_SOURCE.source_id ? "community" : "reference";
  return { ...base, status: "ok", reason: null, message: fallbackFrom ? T.fallbackNote(tablePopulationLabel(fallbackFrom)) : null, comparison, context, fallbackFrom, badge };
}

function contextLine(tableId: string, metric: string, value: number, athlete: AthleteAnswers, tables: ReferenceTables, lowerBound: boolean): ContextLine {
  const st = stateOf(tables, tableId);
  const label = tablePopulationLabel(tableId);
  if (st.status === "loading") return { table_id: tableId, status: "loading", comparison: null, text: T.contextLoadingText(label) };
  if (st.status === "failed") return { table_id: tableId, status: "load_failed", comparison: null, text: T.loadFailedText(label) };
  const comparison = compare(st.table, metric, value, athlete, lowerBound);
  if (!comparison) return { table_id: tableId, status: "no_reference", comparison: null, text: "" };
  return { table_id: tableId, status: "ok", comparison, text: T.contextText(comparison.populationLabel, comparison.headline) };
}

// ── Variance and precision (D-048 to D-050) ───────────────────────────────────────────────

/** σ² terms in z² units: base (research.md §2) + e1RM conversion (§3) + drift (§4). */
export function itemVariance(cls: C.MetricClass, reps: number, date: string, asOf: string) {
  const base = C.ITEM_VARIANCE[cls];
  const e1rm = cls === "lift" && reps > 1 ? ((C.E1RM_ERROR_PER_REP * (reps - 1)) / C.LIFT_LOG_SD) ** 2 : 0;
  const drift = C.DRIFT_Z2_PER_YEAR * (Math.max(0, daysBetween(date, asOf)) / C.DAYS_PER_YEAR);
  return { base, e1rm, drift, total: base + e1rm + drift };
}

export const zOf = (percentile: number) => normInv(Math.min(C.P_CLIP[1], Math.max(C.P_CLIP[0], percentile)) / 100);

/**
 * Fill z, σ² and per-domain precision for a compared item: π = map × source quality × match / σ², times
 * SELF_REPORT_PRECISION when the athlete told us the result (Phase 2c).
 */
function withPrecision(item: PopulationItem, asOf: string, selfReported = false): PopulationItem {
  if (item.status !== "ok" || !item.comparison || !item.date || item.metricClass === null || item.metricClass === "model_estimate") return item;
  const variance = itemVariance(item.metricClass, item.reps ?? 1, item.date, asOf);
  const quality = referenceSource(item.comparison.source_id)?.quality_weight ?? 0;
  const match = C.MATCH_MULTIPLIER[item.comparison.level] * (selfReported ? C.SELF_REPORT_PRECISION : 1);
  const precision: PopulationItem["precision"] = {};
  // D-106: an early read is shown but never feeds a domain.
  if (!item.comparison.early) for (const [d, w] of Object.entries(item.weights) as [C.DomainKey, number][]) if (w > 0) precision[d] = (w * quality * match) / variance.total;
  return { ...item, z: zOf(item.comparison.percentile), variance, precision };
}

// ── Lifts ─────────────────────────────────────────────────────────────────────────────────

function liftItem(l: LiftResult, athlete: AthleteAnswers, tables: ReferenceTables, asOf: string, provenance?: Provenance): PopulationItem {
  const told = (reps: number, loadLb: number, date: string) => provenance?.liftSets.has(liftSetKey(l.lift, reps, loadLb, date)) ?? false;
  const item = blank({ id: `lift:${l.lift}`, kind: "lift", key: l.lift, name: l.name });
  const def = C.METRIC_MAP[l.lift] ?? (communityOn(tables) ? C.communityPrimaryDef(l.lift) : undefined);
  if (!def) return excluded(item, "no_reference");
  const units = athlete.units;
  if (def.singlesOnly) {
    // D-049: the best made single; no rep conversion for the Olympic lifts.
    const single = [...l.history].filter((h) => h.made && h.reps === 1 && h.loadLb > 0).sort((a, b) => b.loadLb - a.loadLb || (a.date < b.date ? 1 : -1))[0];
    if (!single) return excluded({ ...item, metricClass: def.class, weights: { ...def.weights } }, "singles_only");
    const filled = { ...item, value: single.loadLb, valueText: fmtLoad(single.loadLb, units), reps: 1, date: single.date };
    return withPrecision(withPrimary(filled, l.lift, single.loadLb, def, athlete, tables), asOf, told(1, single.loadLb, single.date));
  }
  // Half 1's e1RM (the number on the card), from its best made set of ≤ E1RM_MAX_REPS.
  if (l.e1rmLb === null || !l.best) return excluded({ ...item, metricClass: def.class, weights: { ...def.weights } }, "no_short_set");
  const lowerBound = l.best.source === "strength_part" && l.best.reps > 1;
  const filled = { ...item, value: l.e1rmLb, valueText: fmtLoad(l.e1rmLb, units), reps: l.best.reps, date: l.best.date, lowerBound };
  return withPrecision(withPrimary(filled, l.lift, l.e1rmLb, def, athlete, tables), asOf, told(l.best.reps, l.best.loadLb, l.best.date));
}

// ── Benchmarks and runs ───────────────────────────────────────────────────────────────────

const EXPECTED_SCORE_TYPE = (metric: string) => (METRICS[metric as keyof typeof METRICS]?.unit === "reps" ? "reps" : "time");

/** The metric definition a benchmark uses: a reference one, or the community table's when it's on (D-106). */
const benchmarkDef = (slug: string, community: boolean): C.MetricDef | undefined => C.METRIC_MAP[slug] ?? (community ? C.communityPrimaryDef(slug) : undefined);

/** The comparable value: seconds or reps as before; community metrics also read rounds + reps (as total reps) and calories. */
function benchmarkComparable(b: BenchmarkResult, lib: LibraryView): number | null {
  const encoded = benchmarkValue(b.score, b.scoreType);
  if (encoded === null || !b.slug) return encoded;
  return C.METRIC_MAP[b.slug] ? encoded : communityBenchmarkValue(b.slug, encoded, lib);
}

function benchmarkReason(b: BenchmarkResult, community: boolean, lib: LibraryView): ItemReason | null {
  if (!b.slug) return "no_slug";
  if (!benchmarkDef(b.slug, community)) return "no_reference";
  if (b.division !== "rx") return "scaled";
  if (b.canonical === false) return "modified";
  if (b.format === "interval") return "interval";
  const expected = C.METRIC_MAP[b.slug] ? EXPECTED_SCORE_TYPE(b.slug) : COMMUNITY_METRICS[b.slug]?.scoreType;
  if (b.scoreType !== expected || benchmarkComparable(b, lib) === null) return "unreadable";
  return null;
}

function benchmarkValueText(slug: string, v: number, score: string): string {
  if (C.METRIC_MAP[slug]) return EXPECTED_SCORE_TYPE(slug) === "time" ? fmtTime(v) : `${v} reps`;
  switch (COMMUNITY_METRICS[slug]?.scoreType) {
    case "time":
      return fmtTime(v);
    case "rounds_reps":
      return `${score} (${v} reps)`;
    case "calories":
      return `${v} cal`;
    default:
      return `${v} reps`;
  }
}

function benchmarkItems(benchmarks: readonly BenchmarkResult[], athlete: AthleteAnswers, tables: ReferenceTables, asOf: string, lib: LibraryView, provenance?: Provenance): PopulationItem[] {
  const community = communityOn(tables);
  const groups = new Map<string, BenchmarkResult[]>();
  for (const b of benchmarks) {
    const key = b.slug ?? `name:${b.name}`;
    groups.set(key, [...(groups.get(key) ?? []), b]);
  }
  const out: PopulationItem[] = [];
  for (const [key, results] of [...groups.entries()].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const first = results[0];
    const item = blank({ id: first.slug ? `benchmark:${key}` : `benchmark-name:${first.name}`, kind: "benchmark", key, name: first.name });
    const reasons = results.map((b) => ({ b, reason: benchmarkReason(b, community, lib) }));
    const eligible = reasons.filter((x) => x.reason === null).map((x) => x.b);
    const excludedResults = reasons.filter((x) => x.reason !== null).map((x) => ({ date: x.b.date, score: x.b.score, reason: x.reason! }));
    const def = first.slug ? benchmarkDef(first.slug, community) : undefined;
    if (!eligible.length || !def) {
      // Report the newest result's reason (results arrive newest first from Half 1).
      const newest = [...reasons].sort((a, b) => (a.b.date < b.b.date ? 1 : -1))[0];
      out.push({ ...excluded({ ...item, metricClass: def?.class ?? null, weights: def ? { ...def.weights } : {} }, newest.reason ?? "no_reference"), excludedResults });
      continue;
    }
    const lowerIsBetter = (METRICS[key as keyof typeof METRICS]?.direction ?? COMMUNITY_METRICS[key]?.direction) === "lower_is_better";
    const best = [...eligible]
      .map((b) => ({ b, v: benchmarkComparable(b, lib)! }))
      .sort((x, y) => (lowerIsBetter ? x.v - y.v : y.v - x.v) || (x.b.date < y.b.date ? 1 : -1))[0];
    const valueText = benchmarkValueText(key, best.v, best.b.score);
    const filled = { ...item, value: best.v, valueText, reps: null, date: best.b.date, excludedResults };
    const told = provenance?.benchmarks.has(benchmarkKey(key, best.b.date, best.b.score)) ?? false;
    out.push(withPrecision(withPrimary(filled, key, best.v, def, athlete, tables), asOf, told));
  }
  return out;
}

// ── Gymnastics model estimates (D-043) ────────────────────────────────────────────────────

function movementItems(result: ProfileResult, lib: LibraryView): PopulationItem[] {
  return result.movements.map((m) => {
    const item = blank({ id: `movement:${m.slug}`, kind: "movement", key: m.slug, name: m.name });
    const band = C.TIER_BANDS[m.tier];
    const weights: PopulationItem["weights"] = {};
    for (const [libDomain, w] of Object.entries(lib.movements.get(m.slug)?.domains ?? {})) {
      const d = C.LIBRARY_DOMAIN_TO_RADAR[libDomain];
      if (d && typeof w === "number" && w > 0) weights[d] = (weights[d] ?? 0) + w;
    }
    if (!band) return excluded({ ...item, metricClass: "model_estimate", weights }, "not_enough_evidence");
    const precision: PopulationItem["precision"] = {};
    for (const [d, w] of Object.entries(weights) as [C.DomainKey, number][]) precision[d] = w / C.MODEL_ESTIMATE_VARIANCE;
    return {
      ...item,
      metricClass: "model_estimate",
      status: "estimate",
      modelEstimate: { tier: m.tier, band: band.band, point: band.point },
      z: zOf(band.point),
      variance: { base: C.MODEL_ESTIMATE_VARIANCE, e1rm: 0, drift: 0, total: C.MODEL_ESTIMATE_VARIANCE },
      weights,
      precision,
      badge: "estimate",
      date: m.newestDate,
    };
  });
}

/** Every population item for a scored profile, in a stable order: lifts, benchmarks, movements. `provenance` marks self-reports (Phase 2c). */
export function extractItems(result: ProfileResult, lib: LibraryView, tables: ReferenceTables, asOf: string, provenance?: Provenance): PopulationItem[] {
  return [
    ...result.lifts.map((l) => liftItem(l, result.athlete, tables, asOf, provenance)),
    ...benchmarkItems(result.benchmarks, result.athlete, tables, asOf, lib, provenance),
    ...movementItems(result, lib),
  ];
}

/**
 * Whether the page should fetch the community table (D-105): some result would use it, as its primary source
 * or as a context line. Computed with the table marked loading, so nothing about the athlete is needed to ask.
 */
export function communityNeeded(result: ProfileResult, lib: LibraryView, asOf: string): boolean {
  const items = extractItems(result, lib, { [COMMUNITY_TABLE_ID]: { status: "loading" } }, asOf);
  return items.some((i) => (i.status === "loading" && i.metricClass !== null && C.communityPrimaryDef(i.key) !== undefined) || i.context.some((c) => c.table_id === COMMUNITY_TABLE_ID));
}

/** Metric slugs that would be looked up once tables load (for the lazy loader): eligible apart from the tables. */
export function metricsNeeded(result: ProfileResult, lib: LibraryView, asOf: string): string[] {
  const items = extractItems(result, lib, {}, asOf);
  return [...new Set(items.filter((i) => i.status === "loading").map((i) => i.key))].sort();
}
