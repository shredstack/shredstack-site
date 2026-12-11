/**
 * The community table's aggregation (D-100 to D-103). Pure and deterministic: rows in, table out, no clock
 * (the build date is passed in), no I/O. The output doesn't depend on input order.
 *
 *   1. Who counts (D-100): a current "yes" to the consent card, a sex, never an age under 13.
 *   2. What counts (D-101): `logged` evidence in an `import` source; lift sets and benchmarks only.
 *   3. Values (D-102): lifts as an e1RM from made max-effort sets of ≤ 5 reps (Olympic lifts: singles);
 *      benchmarks Rx, as written, single effort; rounds + reps as total reps; within the window.
 *   4. Buckets (D-103): the reference builder (one best value per person per bucket, merges, bodyweight
 *      bands, the tail rule), with an all-ages early read from EARLY_MIN_N.
 *
 * Athlete ids are only the in-memory dedupe key; they never reach the table. Plan:
 * docs/how-fit-are-you/plans/community-percentiles.md.
 */
import { AGE_GROUPS, type AgeGroup } from "@/lib/fitness-test/config";
import { ageGroupOf, buildEmpiricalRows, storedGrid, type Observation } from "@/lib/reference-data/aggregate";
import { FORMAT, FORMAT_VERSION, LB_PER_KG, TAIL_K } from "@/lib/reference-data/config";
import type { ReferenceTable } from "@/lib/reference-data/format";
import type { LibraryView } from "../library";
import * as C from "./config";

/** One evidence row joined with its athlete and source, as the store reads it. */
export interface CommunityInputRow {
  athleteId: string;
  sex: string | null;
  ageGroup: string | null;
  age: number | null;
  bodyweightLb: number | null;
  consentVersion: string;
  sourceKind: string;
  kind: string;
  key: string;
  value: number;
  unit: string | null;
  reps: number | null;
  division: string | null;
  /** "YYYY-MM-01" (D-057). */
  month: string;
  provenance: string;
  flags: Record<string, boolean>;
}

/** "YYYY-MM-01" of the first month inside the window that ends with `built`'s month (D-102). */
export function windowStartMonth(built: string): string {
  const y = Number(built.slice(0, 4));
  const m = Number(built.slice(5, 7)) - 1 - (C.COMMUNITY_WINDOW_MONTHS - 1);
  const d = new Date(Date.UTC(y, m, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-01`;
}

/** Reps in one round of a rounds + reps benchmark, from the library (null when a movement has no rep count). */
export function repsPerRound(lib: LibraryView, slug: string): number | null {
  const b = lib.benchmarks.get(slug);
  if (!b || !b.movements.length) return null;
  let total = 0;
  for (const m of b.movements) {
    if (typeof m.reps !== "number" || m.reps <= 0) return null;
    total += m.reps;
  }
  return total;
}

/**
 * A benchmark's comparable value. `encoded` is how scores are stored (benchmarkValue): seconds, reps,
 * calories, or rounds × 1000 + reps for rounds + reps, which becomes total reps here (D-102). Null when it
 * can't be read.
 */
export function communityBenchmarkValue(slug: string, encoded: number, lib: LibraryView): number | null {
  const def = C.COMMUNITY_METRICS[slug];
  if (!def || def.kind !== "benchmark" || !Number.isFinite(encoded) || encoded <= 0) return null;
  if (def.scoreType !== "rounds_reps") return encoded;
  const per = repsPerRound(lib, slug);
  if (!per) return null;
  const rounds = Math.floor(encoded / 1000);
  const reps = Math.round(encoded - rounds * 1000);
  if (reps >= per) return null;
  return rounds * per + reps;
}

/** Epley, as Half 1 does it (score/index.ts): a single is used as is. */
export const e1rm = (reps: number, loadLb: number) => (reps === 1 ? loadLb : loadLb * (1 + reps / 30));

const isAgeGroup = (g: string | null): g is AgeGroup => g !== null && AGE_GROUPS.some((x) => x.key === g);

/** D-100: whether this athlete may count at all. */
export function athleteCounts(r: Pick<CommunityInputRow, "consentVersion" | "sex" | "age">): boolean {
  if (!C.COMMUNITY_CONSENT_VERSIONS.includes(r.consentVersion)) return false;
  if (r.sex !== "female" && r.sex !== "male") return false;
  if (r.age !== null && r.age < C.COMMUNITY_MIN_AGE) return false;
  return true;
}

/** D-101 / D-102: the row's comparable value, or null when it doesn't count. */
export function rowValue(r: CommunityInputRow, lib: LibraryView, windowStart: string, built: string): number | null {
  const def = C.COMMUNITY_METRICS[r.key];
  if (!def) return null;
  if (!C.COMMUNITY_SOURCE_KINDS.includes(r.sourceKind) || !C.COMMUNITY_PROVENANCES.includes(r.provenance) || !C.COMMUNITY_EVIDENCE_KINDS.includes(r.kind)) return null;
  if (r.month < windowStart || r.month > `${built.slice(0, 7)}-01`) return null;
  if (r.kind === "lift_set" && def.kind === "lift") {
    if (r.flags.made !== true || r.flags.max_effort !== true) return null;
    if (r.reps === null || r.reps < 1 || r.reps > (def.singlesOnly ? 1 : C.COMMUNITY_E1RM_MAX_REPS)) return null;
    if (r.unit !== "lb" && r.unit !== "kg") return null;
    const lb = r.unit === "kg" ? r.value * LB_PER_KG : r.value;
    return Number.isFinite(lb) && lb > 0 ? e1rm(r.reps, lb) : null;
  }
  if (r.kind === "benchmark" && def.kind === "benchmark") {
    if (r.division !== "rx" || r.flags.modified === true || r.flags.interval === true) return null;
    if (!def.scoreType || r.unit !== C.EVIDENCE_UNIT_FOR[def.scoreType]) return null;
    return communityBenchmarkValue(r.key, r.value, lib);
  }
  return null;
}

/** The observations the table is built from, and how many athletes they come from. */
export function communityObservations(rows: readonly CommunityInputRow[], built: string, lib: LibraryView): { observations: Observation[]; athletes: number } {
  const windowStart = windowStartMonth(built);
  const observations: Observation[] = [];
  const people = new Set<string>();
  for (const r of rows) {
    if (!athleteCounts(r)) continue;
    const value = rowValue(r, lib, windowStart, built);
    if (value === null) continue;
    const ageGroup = isAgeGroup(r.ageGroup) ? r.ageGroup : r.age !== null ? ageGroupOf(r.age) : null;
    observations.push({ metric: r.key, sex: r.sex as "female" | "male", ageGroup, bodyweightLb: r.bodyweightLb, value, person: r.athleteId });
    people.add(r.athleteId);
  }
  return { observations, athletes: people.size };
}

const metricDef = (m: string) => C.COMMUNITY_METRICS[m];

/**
 * The community table for this build, or null when nothing is publishable. `athletes` counts the people with
 * at least one counted value (for the cron's log line; never published per person).
 */
export function buildCommunityTable(rows: readonly CommunityInputRow[], info: { built: string; version: string }, lib: LibraryView): { table: ReferenceTable | null; athletes: number } {
  const { observations, athletes } = communityObservations(rows, info.built, lib);
  const tableRows = buildEmpiricalRows(C.COMMUNITY_SOURCE_ID, observations, { metricDef, allAgesMinN: C.EARLY_MIN_N });
  if (!tableRows.length) return { table: null, athletes };
  const metricsUsed = [...new Set(tableRows.map((r) => r.metric))].sort();
  const table: ReferenceTable = {
    format: FORMAT,
    format_version: FORMAT_VERSION,
    table_id: C.COMMUNITY_TABLE_ID,
    version: info.version,
    source_id: C.COMMUNITY_SOURCE_ID,
    kind: "empirical_quantiles",
    interp: "linear",
    built: info.built,
    builder: C.COMMUNITY_BUILDER,
    builder_version: C.COMMUNITY_BUILDER_VERSION,
    raw: [],
    filters: {
      consent_versions: [...C.COMMUNITY_CONSENT_VERSIONS],
      min_age: C.COMMUNITY_MIN_AGE,
      source_kinds: [...C.COMMUNITY_SOURCE_KINDS],
      provenance: [...C.COMMUNITY_PROVENANCES],
      evidence_kinds: [...C.COMMUNITY_EVIDENCE_KINDS],
      window_months: C.COMMUNITY_WINDOW_MONTHS,
      e1rm_max_reps: C.COMMUNITY_E1RM_MAX_REPS,
      benchmarks: "Rx, as written, single effort",
      dedupe: "best value per person per bucket",
      early_min_n: C.EARLY_MIN_N,
      min_n: C.MIN_N,
    },
    cleaning: [],
    min_n: C.EARLY_MIN_N,
    tail_k: TAIL_K,
    metrics: Object.fromEntries(
      metricsUsed.map((m) => {
        const d = C.COMMUNITY_METRICS[m];
        return [m, { unit: d.unit, direction: d.direction, bodyweight: d.bodyweight, measure: d.measure }];
      })
    ),
    notes: [
      "ShredStack's own athletes who said yes to saving their results: measured values from imported training logs only. Rebuilt nightly; aggregates only.",
      `Age, merged and bodyweight rows need ${C.MIN_N} people. An all-ages row with ${C.EARLY_MIN_N} to ${C.MIN_N - 1} people is an early read.`,
    ],
    rows: tableRows,
  };
  return { table, athletes };
}

/** Exported for tests: the grid a row of n people stores. */
export { storedGrid };
