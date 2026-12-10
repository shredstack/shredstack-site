/**
 * Layer C: community percentiles (spec §4.3), as pure functions over rows the caller fetched.
 *
 * Bucket = test × sex × age group × variant key. If the age bucket has fewer than MIN_N
 * results, fall back to test × sex × variant key (all ages) and say so. A test score is never
 * pooled with another variant. The exception is a component measured before the scaled movement
 * (bench, deadlift, Tabata squats; see POOLED_COMPONENTS), which pools every variant of its test.
 *
 * Cold start: an all-ages bucket with EARLY_MIN_N to MIN_N - 1 results gives an "early"
 * percentile, which the UI always labels as an early read with its n.
 */
import { AGE_GROUPS, EARLY_MIN_N, MIN_N, POOLED_COMPONENTS, UNKNOWN_AGE_GROUP, type AgeGroup, type TestId } from "./config";
import type { AthleteProfile, Components } from "./scoring";

export type PercentileMetric = "score" | keyof Components;

/** One opted-in, unflagged result for the same test × sex. */
export interface BucketRow {
  ageGroup: string;
  /** The row's variant key. Omitted when the caller already filtered to one variant. */
  variantKey?: string;
  score: number;
  components: Components;
}

export type PercentileResult =
  | {
      status: "ok";
      percentile: number;
      n: number;
      bucket: "age" | "all_ages";
      /** n is between EARLY_MIN_N and MIN_N - 1: shown as an early read. */
      early?: boolean;
      /** Ranked across every variant of the test (POOLED_COMPONENTS). */
      pooled?: boolean;
    }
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

/** The age bucket if it's big enough, then all ages, then an early read, then "not enough data". */
export function bucketPercentile(
  rows: BucketRow[],
  opts: { ageGroup: AgeGroup | string; metric: PercentileMetric; value: number; lowerIsBetter?: boolean; minN?: number; earlyMinN?: number }
): PercentileResult {
  const minN = opts.minN ?? MIN_N;
  const earlyMinN = Math.min(opts.earlyMinN ?? EARLY_MIN_N, minN);
  const all: number[] = [];
  const age: number[] = [];
  for (const r of rows) {
    const v = metricValue(r, opts.metric);
    if (v === undefined) continue;
    all.push(v);
    if (r.ageGroup === opts.ageGroup && r.ageGroup !== UNKNOWN_AGE_GROUP) age.push(v);
  }
  if (age.length >= minN) return { status: "ok", percentile: midRankPercentile(age, opts.value, opts.lowerIsBetter), n: age.length, bucket: "age" };
  if (all.length >= minN) return { status: "ok", percentile: midRankPercentile(all, opts.value, opts.lowerIsBetter), n: all.length, bucket: "all_ages" };
  if (all.length >= earlyMinN)
    return { status: "ok", percentile: midRankPercentile(all, opts.value, opts.lowerIsBetter), n: all.length, bucket: "all_ages", early: true };
  return { status: "insufficient", n: age.length, nAllAges: all.length };
}

/** True when this metric of this test is ranked across every variant (POOLED_COMPONENTS). */
export function isPooled(test: TestId, metric: PercentileMetric): boolean {
  return metric !== "score" && (POOLED_COMPONENTS[test]?.metrics as readonly string[] | undefined)?.includes(metric) === true;
}

export interface TestPercentiles {
  score: PercentileResult;
  components: Partial<Record<keyof Components, PercentileResult>>;
}

/**
 * Percentiles for a result's score and each of its components, from one fetch of the test × sex
 * rows. The score and unpooled components use only rows with the same variant key; pooled
 * components use every row. Rows without a variantKey are assumed to match.
 */
export function testPercentiles(
  rows: BucketRow[],
  mine: { test?: TestId; variantKey?: string; ageGroup: AgeGroup | string; score: number; components: Components; lowerIsBetter: boolean },
  minN = MIN_N,
  earlyMinN = EARLY_MIN_N
): TestPercentiles {
  const sameVariant = rows.filter((r) => r.variantKey === undefined || mine.variantKey === undefined || r.variantKey === mine.variantKey);
  const components: TestPercentiles["components"] = {};
  for (const [k, v] of Object.entries(mine.components) as [keyof Components, number | undefined][]) {
    if (typeof v !== "number") continue;
    const pooled = mine.test !== undefined && isPooled(mine.test, k);
    const r = bucketPercentile(pooled ? rows : sameVariant, { ageGroup: mine.ageGroup, metric: k, value: v, minN, earlyMinN });
    components[k] = pooled && r.status === "ok" ? { ...r, pooled: true } : r;
  }
  return {
    score: bucketPercentile(sameVariant, { ageGroup: mine.ageGroup, metric: "score", value: mine.score, lowerIsBetter: mine.lowerIsBetter, minN, earlyMinN }),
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

export function peopleWord(sex: AthleteProfile["sex"]): string {
  return sex === "female" ? "women" : "men";
}

/** "women 35–39", "men under 18", "women of all ages": who a percentile compares you with. */
export function groupPhrase(profile: Pick<AthleteProfile, "sex" | "ageGroup">, bucket: "age" | "all_ages"): string {
  const who = peopleWord(profile.sex);
  if (bucket === "all_ages") return `${who} of all ages`;
  return profile.ageGroup === "u18" ? `${who} under 18` : `${who} ${ageGroupLabel(profile.ageGroup)}`;
}

/** "Top 35%" for p ≥ 50, else "Better than 18%": never "bottom". */
export function percentileHeadline(p: number): string {
  if (p >= 50) return `Top ${Math.max(1, Math.round(100 - p))}%`;
  return `Ahead of ${Math.round(p)}%`;
}

/** True when any percentile in the set is an early read (n below MIN_N). */
export function anyEarly(percentiles: Partial<Record<TestId, TestPercentiles>>): boolean {
  return Object.values(percentiles).some((p) => p && [p.score, ...Object.values(p.components)].some((r) => r?.status === "ok" && r.early));
}
