/**
 * Percentile lookup against a committed reference table (spec §6). Pure. The population layer
 * (src/lib/fitness-profile/population/) is its caller.
 *
 * Fallback, most specific first (v1's order, with bodyweight in front):
 *   age_bw → age → all_ages_bw → all_ages → no_reference
 * "age" is the athlete's own age group row, else the smallest merged/published row whose age range
 * contains the whole group (e.g. "35+" for 50–54, or a published "30-39" for 35–39).
 *
 * With `nearestAge` (the population layer, D-047), a known age group the table has no row for uses the
 * table's nearest age group before all ages: age_bw → age → nearest_age_bw → nearest_age → all ages.
 * Docs: docs/how-fit-are-you/reference-data.md#lookup.
 *
 * Between stored points the percentile is interpolated (value-linear for empirical tables, probit-space
 * for published ones). A value on a flat run of equal stored values gets the run's midpoint (ties count
 * half, like v1's midRankPercentile). Outside the stored range it's clamped to the outermost stored
 * percentile and flagged; never extrapolated.
 */
import { AGE_GROUPS, ALL_AGES, METRICS, PERCENTILE_DECIMALS, type AgeGroup } from "./config";
import { bwBand } from "./aggregate";
import type { ReferenceTable, Row, Sex } from "./format";

export interface BucketQuery {
  metric: string;
  sex: Sex;
  /** A v1 age group key, or "unknown". */
  ageGroup: AgeGroup | "unknown";
  bodyweightLb?: number | null;
  /** D-047: with a known age group and no row for it, use the nearest age group instead of all ages. */
  nearestAge?: boolean;
}

export type Level = "age_bw" | "age" | "nearest_age_bw" | "nearest_age" | "all_ages_bw" | "all_ages";

export type LookupResult =
  | {
      status: "ok";
      percentile: number;
      n: number;
      level: Level;
      /** The row's age label ("35-39", "35+", "all"…) and bodyweight band: who you're compared with. */
      ageGroup: string;
      bwBand: string | null;
      /** The athlete is beyond the stored range; `percentile` is the outermost stored one. */
      clamped?: "below_range" | "above_range";
      source_id: string;
      table_id: string;
      version: string;
    }
  | { status: "no_reference" };

function ageRowLabel(rows: Row[], ageGroup: BucketQuery["ageGroup"]): string | null {
  const g = AGE_GROUPS.find((x) => x.key === ageGroup);
  if (!g) return null;
  const unbanded = rows.filter((r) => r.bw_band === null && r.age_group !== ALL_AGES);
  if (unbanded.some((r) => r.age_group === g.key)) return g.key;
  const containing = unbanded
    .filter((r) => r.age_min <= g.min && r.age_max >= g.max)
    .sort((a, b) => a.age_max - a.age_min - (b.age_max - b.age_min) || a.age_min - b.age_min);
  return containing[0]?.age_group ?? null;
}

/**
 * The age row nearest to the athlete's group when the table has none containing it (D-047): smallest
 * gap in years, then the narrower row, then the younger one. For a 60+ athlete with no 60+ or merged row
 * that's 55–59: a little younger, so the comparison errs on the hard side.
 */
export function nearestAgeRowLabel(rows: readonly Row[], ageGroup: BucketQuery["ageGroup"]): string | null {
  const g = AGE_GROUPS.find((x) => x.key === ageGroup);
  if (!g) return null;
  const gap = (r: Row) => Math.max(0, r.age_min - g.max, g.min - r.age_max);
  const unbanded = rows.filter((r) => r.bw_band === null && r.age_group !== ALL_AGES);
  const sorted = [...unbanded].sort((a, b) => gap(a) - gap(b) || a.age_max - a.age_min - (b.age_max - b.age_min) || a.age_min - b.age_min);
  return sorted[0]?.age_group ?? null;
}

export function resolveBucket(table: ReferenceTable, query: BucketQuery): { row: Row; level: Level } | null {
  const rows = table.rows.filter((r) => r.metric === query.metric && r.sex === query.sex);
  if (rows.length === 0) return null;
  const band = bwBand(query.bodyweightLb);
  const label = ageRowLabel(rows, query.ageGroup);
  const nearest = query.nearestAge && label === null ? nearestAgeRowLabel(rows, query.ageGroup) : null;
  const find = (age: string | null, b: string | null) => (age === null ? undefined : rows.find((r) => r.age_group === age && r.bw_band === b));
  const tries: [string | null, string | null, Level][] = [
    [label, band, "age_bw"],
    [label, null, "age"],
    [nearest, band, "nearest_age_bw"],
    [nearest, null, "nearest_age"],
    [ALL_AGES, band, "all_ages_bw"],
    [ALL_AGES, null, "all_ages"],
  ];
  for (const [age, b, level] of tries) {
    if (level.endsWith("_bw") && b === null) continue;
    const row = find(age, b);
    if (row) return { row, level };
  }
  return null;
}

// ── Normal distribution helpers (published tables interpolate in probit space) ───────────────

/** Standard normal CDF (Abramowitz & Stegun 7.1.26 erf, |error| < 1.5e-7). */
export function normCdf(z: number): number {
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const erf = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return z >= 0 ? 0.5 * (1 + erf) : 0.5 * (1 - erf);
}

/** Inverse standard normal CDF (Acklam's algorithm, relative error < 1.2e-9). p in (0, 1). */
export function normInv(p: number): number {
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const lo = 0.02425;
  if (p < lo) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (p > 1 - lo) {
    const q = Math.sqrt(-2 * Math.log(1 - p));
    return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  const q = p - 0.5;
  const r = q * q;
  return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

/**
 * Share (0–100) of the bucket's VALUE distribution at or below `value`, from the stored points.
 * Points are mapped to an (x, y) space where interpolation is linear, then mapped back.
 */
export function cdfFromPoints(
  q: readonly (readonly [number, number])[],
  value: number,
  interp: ReferenceTable["interp"]
): { p: number; clamped?: "low" | "high" } {
  const toY = (p: number) => (interp === "linear" ? p : normInv(p / 100));
  const fromY = (y: number) => (interp === "linear" ? y : normCdf(y) * 100);
  const toX = (v: number) => (interp === "z_log" ? Math.log(v) : v);
  const pts = q.map(([p, v]) => ({ p, x: toX(v), y: toY(p) }));
  const x = toX(value);
  const first = pts[0];
  const last = pts[pts.length - 1];
  if (x < first.x) return { p: first.p, clamped: "low" };
  if (x > last.x) return { p: last.p, clamped: "high" };
  const equal = pts.filter((pt) => pt.x === x);
  if (equal.length > 0) return { p: (equal[0].p + equal[equal.length - 1].p) / 2 };
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (x > a.x && x < b.x) return { p: fromY(a.y + ((x - a.x) / (b.x - a.x)) * (b.y - a.y)) };
  }
  throw new Error("unreachable: stored values must be ascending");
}

function round(p: number): number {
  const f = 10 ** PERCENTILE_DECIMALS;
  return Math.round(p * f) / f;
}

/** Your percentile in the best-matching bucket: higher is always better, whatever the metric's unit. */
export function percentileOf(table: ReferenceTable, bucket: BucketQuery, value: number): LookupResult {
  if (!Number.isFinite(value)) return { status: "no_reference" };
  const hit = resolveBucket(table, bucket);
  if (!hit) return { status: "no_reference" };
  const direction = table.metrics[bucket.metric]?.direction ?? METRICS[bucket.metric as keyof typeof METRICS]?.direction ?? "higher_is_better";
  const { p, clamped } = cdfFromPoints(hit.row.q, value, table.interp);
  const higher = direction === "higher_is_better";
  const percentile = round(higher ? p : 100 - p);
  const out: LookupResult = {
    status: "ok",
    percentile,
    n: hit.row.n,
    level: hit.level,
    ageGroup: hit.row.age_group,
    bwBand: hit.row.bw_band,
    source_id: hit.row.source_id,
    table_id: table.table_id,
    version: table.version,
  };
  if (clamped) out.clamped = (clamped === "low") === higher ? "below_range" : "above_range";
  return out;
}
