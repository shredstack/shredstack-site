/**
 * Community percentiles (roadmap item 2): every constant the nightly build, the endpoint and the lookups
 * share, each labelled with its decision or "ShredStack judgment". Plan: docs/how-fit-are-you/plans/
 * community-percentiles.md; decisions D-100 to D-109.
 */
import { EARLY_MIN_N, MIN_N } from "@/lib/fitness-test/config";
import { CONSENT_VERSION, MIN_AGE_TO_SAVE } from "../athlete/consent";

export { EARLY_MIN_N, MIN_N };

/** The registry id (src/data/reference-data/sources.ts, COMMUNITY_SOURCE) and the one table built from it. */
export const COMMUNITY_SOURCE_ID = "shredstack-community";
export const COMMUNITY_TABLE_ID = "community-profiles";

/** Where the browser fetches the newest table (D-105). No parameters: the request carries nothing about the athlete. */
export const COMMUNITY_ENDPOINT = "/api/fitness-profile/community";

/**
 * D-100: consent-card versions whose "yes" counts. Only the current card: an athlete who said yes to an older
 * version counts again once they answer the new one. Never `legacy-d018-import-sharing` (D-070).
 */
export const COMMUNITY_CONSENT_VERSIONS: readonly string[] = [CONSENT_VERSION];

/** D-100: never anyone under 13 (COPPA). The server already refuses them; the build checks again. */
export const COMMUNITY_MIN_AGE = MIN_AGE_TO_SAVE;

/** D-101: measured values only: `logged` evidence in an `import` source. */
export const COMMUNITY_SOURCE_KINDS: readonly string[] = ["import"];
export const COMMUNITY_PROVENANCES: readonly string[] = ["logged"];
export const COMMUNITY_EVIDENCE_KINDS: readonly string[] = ["lift_set", "benchmark"];

/** D-102: a value counts if its month is within this many months up to the build month. ShredStack judgment (D-016's longest lookback). */
export const COMMUNITY_WINDOW_MONTHS = 24;

/** D-102: lifts use an e1RM (Epley) from made, max-effort sets of at most this many reps (Half 1's E1RM_MAX_REPS). */
export const COMMUNITY_E1RM_MAX_REPS = 5;

/** D-104: snapshots kept for rollback (only the newest is served). ShredStack judgment. */
export const COMMUNITY_KEEP_SNAPSHOTS = 3;

/** D-105: how long browsers and the CDN may reuse a table. ShredStack judgment: it changes at most once a night. */
export const COMMUNITY_CACHE_CONTROL = "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400";
/** A 404 ("no table yet") is cached for less time, so a first table shows up soon after it's built. */
export const COMMUNITY_NONE_CACHE_CONTROL = "public, max-age=600, s-maxage=600";

export const COMMUNITY_BUILDER = "src/lib/fitness-profile/community/aggregate.ts";
export const COMMUNITY_BUILDER_VERSION = 1;

/** "lift": a 1RM or e1RM. "benchmark": a named workout. "run": a single monostructural effort (run, row, ski, bike). */
export type CommunityClass = "lift" | "benchmark" | "run";

export interface CommunityMetric {
  kind: "lift" | "benchmark";
  class: CommunityClass;
  /** Table unit: lb, seconds, or a count (reps, total reps for rounds + reps, calories). */
  unit: "lb" | "s" | "reps";
  direction: "higher_is_better" | "lower_is_better";
  /** Rows are also split into 10-lb bodyweight bands (lifts). */
  bodyweight: boolean;
  /** D-102 (extends D-049): made singles only, no rep conversion. */
  singlesOnly?: boolean;
  /** Benchmarks: the score type a result must have (the library's). */
  scoreType?: "time" | "reps" | "rounds_reps" | "calories";
  /** What one value is, in plain words (the table's `metrics[].measure`). */
  measure: string;
}

const lift = (singlesOnly = false): CommunityMetric => ({
  kind: "lift",
  class: "lift",
  unit: "lb",
  direction: "higher_is_better",
  bodyweight: true,
  ...(singlesOnly ? { singlesOnly: true } : {}),
  measure: singlesOnly ? "best made 1-rep max in the last 24 months (lb)" : "best estimated 1-rep max (Epley, from a made max-effort set of 5 reps or fewer) in the last 24 months (lb)",
});
const timed = (cls: CommunityClass): CommunityMetric => ({ kind: "benchmark", class: cls, unit: "s", direction: "lower_is_better", bodyweight: false, scoreType: "time", measure: "best Rx time in the last 24 months (seconds)" });

/**
 * Every library lift and every benchmark except the test week's (v1 keeps its own percentiles, D-108).
 * A test checks this list against the library. Where a reference table exists (METRIC_MAP) the community
 * percentile is only a context line (D-106).
 */
export const COMMUNITY_METRICS: Record<string, CommunityMetric> = {
  // Lifts. The Olympic lifts (every clean, snatch and jerk) compare made singles only (D-102, D-049).
  "back-squat": lift(),
  "front-squat": lift(),
  "overhead-squat": lift(),
  deadlift: lift(),
  "bench-press": lift(),
  "strict-press": lift(),
  "push-press": lift(),
  thruster: lift(),
  "push-jerk": lift(true),
  "split-jerk": lift(true),
  jerk: lift(true), // library 2027.02: a jerk whose style wasn't stated (D-153)
  clean: lift(true),
  "power-clean": lift(true),
  "squat-clean": lift(true),
  "hang-clean": lift(true),
  "hang-power-clean": lift(true),
  snatch: lift(true),
  "power-snatch": lift(true),
  "hang-snatch": lift(true),
  "hang-power-snatch": lift(true),
  "clean-and-jerk": lift(true),
  // Named benchmarks.
  fran: timed("benchmark"),
  grace: timed("benchmark"),
  isabel: timed("benchmark"),
  diane: timed("benchmark"),
  elizabeth: timed("benchmark"),
  helen: timed("benchmark"),
  annie: timed("benchmark"),
  karen: timed("benchmark"),
  jackie: timed("benchmark"),
  nancy: timed("benchmark"),
  kelly: timed("benchmark"),
  "filthy-fifty": timed("benchmark"),
  murph: timed("benchmark"),
  dt: timed("benchmark"),
  cindy: { kind: "benchmark", class: "benchmark", unit: "reps", direction: "higher_is_better", bodyweight: false, scoreType: "rounds_reps", measure: "best Rx total reps (rounds × reps per round + reps) in the last 24 months" },
  mary: { kind: "benchmark", class: "benchmark", unit: "reps", direction: "higher_is_better", bodyweight: false, scoreType: "rounds_reps", measure: "best Rx total reps (rounds × reps per round + reps) in the last 24 months" },
  "fight-gone-bad": { kind: "benchmark", class: "benchmark", unit: "reps", direction: "higher_is_better", bodyweight: false, scoreType: "reps", measure: "best Rx score in the last 24 months (reps)" },
  // Monostructural efforts.
  "run-400m": timed("run"),
  "run-1-mile": timed("run"),
  "run-5k": timed("run"),
  "row-500m": timed("run"),
  "row-1000m": timed("run"),
  "row-2000m": timed("run"),
  "row-5000m": timed("run"),
  "ski-500m": timed("run"),
  "ski-1000m": timed("run"),
  "ski-2000m": timed("run"),
  "bike-50-cal": timed("run"),
  "bike-max-cal-1min": { kind: "benchmark", class: "run", unit: "reps", direction: "higher_is_better", bodyweight: false, scoreType: "calories", measure: "best calories in 1 minute in the last 24 months (a count)" },
};

/** The evidence row's unit a benchmark must carry, by score type (athlete/evidence.ts benchmarkUnit). */
export const EVIDENCE_UNIT_FOR: Record<NonNullable<CommunityMetric["scoreType"]>, string> = {
  time: "seconds",
  reps: "reps",
  rounds_reps: "rounds_reps",
  calories: "calories",
};
