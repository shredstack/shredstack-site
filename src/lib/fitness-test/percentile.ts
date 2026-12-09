/**
 * Layer C: community percentiles (spec §4.3), as pure functions over rows the caller fetched.
 *
 * Bucket = test × sex × age group × variant key. If the age bucket has fewer than MIN_N
 * results, fall back to test × sex × variant key (all ages) and say so. A variant is never
 * pooled with another variant.
 */
import { AGE_GROUPS, MIN_N, type AgeGroup } from "./config";
import type { Components } from "./scoring";

export type PercentileMetric = "score" | keyof Components;

/** One opted-in, unflagged result from the same test × sex × variant key. */
export interface BucketRow {
  ageGroup: string;
  score: number;
  components: Components;
}

export type PercentileResult =
  | { status: "ok"; percentile: number; n: number; bucket: "age" | "all_ages" }
  | { status: "insufficient"; n: number; nAllAges: number };

/**
 * Mid-rank percentile: the share of the bucket you beat, with ties counting half.
 * Lower-is-better metrics (time) count values greater than yours as beaten.
 */
export function midRankPercentile(values: number[], score: number, lowerIsBetter = false): number {
  if (values.length === 0) return NaN;
  let beaten = 0;
  let tied = 0;
  for (const v of values) {
    if (v === score) tied++;
    else if (lowerIsBetter ? v > score : v < score) beaten++;
  }
  return Math.round(((beaten + tied / 2) / values.length) * 1000) / 10;
}

function metricValue(row: BucketRow, metric: PercentileMetric): number | undefined {
  const v = metric === "score" ? row.score : row.components?.[metric];
  return typeof v === "number" && Number.isFinite(v) ? v : undefined;
}

/** The age bucket if it's big enough, otherwise all ages, otherwise "not enough data". */
export function bucketPercentile(
  rows: BucketRow[],
  opts: { ageGroup: AgeGroup | string; metric: PercentileMetric; value: number; lowerIsBetter?: boolean; minN?: number }
): PercentileResult {
  const minN = opts.minN ?? MIN_N;
  const all: number[] = [];
  const age: number[] = [];
  for (const r of rows) {
    const v = metricValue(r, opts.metric);
    if (v === undefined) continue;
    all.push(v);
    if (r.ageGroup === opts.ageGroup) age.push(v);
  }
  if (age.length >= minN) return { status: "ok", percentile: midRankPercentile(age, opts.value, opts.lowerIsBetter), n: age.length, bucket: "age" };
  if (all.length >= minN) return { status: "ok", percentile: midRankPercentile(all, opts.value, opts.lowerIsBetter), n: all.length, bucket: "all_ages" };
  return { status: "insufficient", n: age.length, nAllAges: all.length };
}

export interface TestPercentiles {
  score: PercentileResult;
  components: Partial<Record<keyof Components, PercentileResult>>;
}

/** Percentiles for a result's score and each of its components, from one bucket fetch. */
export function testPercentiles(
  rows: BucketRow[],
  mine: { ageGroup: AgeGroup | string; score: number; components: Components; lowerIsBetter: boolean },
  minN = MIN_N
): TestPercentiles {
  const components: TestPercentiles["components"] = {};
  for (const [k, v] of Object.entries(mine.components) as [keyof Components, number | undefined][]) {
    if (typeof v !== "number") continue;
    components[k] = bucketPercentile(rows, { ageGroup: mine.ageGroup, metric: k, value: v, minN });
  }
  return {
    score: bucketPercentile(rows, { ageGroup: mine.ageGroup, metric: "score", value: mine.score, lowerIsBetter: mine.lowerIsBetter, minN }),
    components,
  };
}

/** Placeholder used when the community data can't be reached (offline, no database). */
export function noData(): PercentileResult {
  return { status: "insufficient", n: 0, nAllAges: 0 };
}

export function ageGroupLabel(key: string): string {
  return AGE_GROUPS.find((g) => g.key === key)?.label ?? key;
}

/** "Top 35%" for p ≥ 50, else "Better than 18%": never "bottom". */
export function percentileHeadline(p: number): string {
  if (p >= 50) return `Top ${Math.max(1, Math.round(100 - p))}%`;
  return `Ahead of ${Math.round(p)}%`;
}
