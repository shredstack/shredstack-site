/**
 * The population layer (Phase 2b): percentiles, domain scores, the overall likely range and "most room to
 * grow". Design: docs/how-fit-are-you/scoring-model.md#population-layer-phase-2b.
 *
 *   scoreProfile(profile, overrides, athlete, library, asOf, tables) = { ...score(…), population: scorePopulation(…) }
 *
 * `score()` (Half 1) never changes behavior; this only adds the population output. Pure and deterministic:
 * no clock (asOf is passed in), no I/O. The tables arrive already loaded (src/lib/reference-data/client.ts).
 */
import type { FitnessProfile } from "@/lib/contracts/fitness-profile.schema";
import type { LibraryView } from "../library";
import { score } from "../score";
import type { AthleteAnswers, Overrides, ProfileResult } from "../score/types";
import type { Provenance } from "../self-report";
import { SELF_REPORT_MAX_CONFIDENCE } from "./config";
import { POPULATION_CAVEAT } from "./copy";
import { everyoneMetricsNeeded, scoreEveryone, type EveryoneOptions } from "./everyone";
import { extractItems, metricsNeeded as itemMetricsNeeded } from "./items";
import { addData, domainScores, overall, roomToGrow } from "./model";
import type { DomainKey, DomainScore, PopulationResult, ReferenceTables, ScoredProfile } from "./types";

export * from "./types";
export { communityNeeded, tablePopulationLabel } from "./items";
export { danielsGilbertVo2max, everyoneMetricsNeeded, everyoneNeeded, type EveryoneOptions } from "./everyone";

/**
 * Metric slugs whose tables the page should load (the lazy loader, `tablesNeeded`): the items' metrics, plus the
 * "Among everyone" metrics: `peak-mets` only with an eligible run, a sex and an adult decade (Phase 5 PR A), and a
 * micro-test's metric only when the athlete has done it (PR C).
 */
export function metricsNeeded(result: ProfileResult, lib: LibraryView, asOf: string, everyone: EveryoneOptions = {}): string[] {
  return [...new Set([...itemMetricsNeeded(result, lib, asOf), ...everyoneMetricsNeeded(result, asOf, everyone)])].sort();
}

/**
 * `provenance` (Phase 2c, optional) marks self-reported results: they weigh SELF_REPORT_PRECISION, and a
 * profile built only from self-report is capped at SELF_REPORT_MAX_CONFIDENCE. Without it, output is
 * exactly as in 2b (the population goldens).
 *
 * `about.age` (Phase 5, optional) is the athlete's exact age, which picks their own decade for "Among everyone"
 * (D-173), and `about.tests` the micro-tests' results (Phase 5 PR C, D-202). The "everyone" block never changes the
 * items, domains, overall or "most room to grow" (D-172), and it has its own loading state: the CrossFitter sections
 * never wait for its tables.
 */
export function scorePopulation(
  result: ProfileResult,
  lib: LibraryView,
  tables: ReferenceTables,
  asOf: string,
  provenance?: Provenance,
  about: { age?: number | null; tests?: EveryoneOptions["tests"] } = {}
): PopulationResult {
  const everyone = scoreEveryone(result, tables, asOf, { age: about.age ?? null, provenance, tests: about.tests });
  const raw = extractItems(result, lib, tables, asOf, provenance);
  const used = new Map<string, { table_id: string; version: string; source_id: string }>();
  for (const i of raw) {
    for (const c of [i.comparison, ...i.context.map((x) => x.comparison)]) if (c) used.set(`${c.table_id}@${c.version}`, { table_id: c.table_id, version: c.version, source_id: c.source_id });
  }
  const failed = new Set<string>();
  const pending = new Set<string>();
  for (const [id, st] of Object.entries(tables)) if (st?.status === "failed") failed.add(id);
  for (const i of raw) {
    if (i.status === "loading") pending.add(i.key);
  }
  const tablesOut = {
    used: [...used.values()].sort((a, b) => (a.table_id < b.table_id ? -1 : 1)),
    failed: [...failed].sort(),
    pending: [...pending].sort(),
  };
  // Domains wait until every primary table they need has loaded or failed: a partial score would move.
  if (raw.some((i) => i.status === "loading")) {
    return { status: "loading", caveat: POPULATION_CAVEAT, everyone, items: raw, domains: null, overall: null, roomToGrow: null, addData: null, tables: tablesOut };
  }
  const scored = domainScores(raw);
  const items = scored.items;
  const domains = provenance?.selfReportOnly ? capConfidence(scored.domains) : scored.domains;
  return {
    status: "ok",
    caveat: POPULATION_CAVEAT,
    everyone,
    items,
    domains,
    overall: overall(domains, items, lib, result.athlete.sex, result.athlete.age_group),
    roomToGrow: roomToGrow(domains, items),
    addData: addData(domains),
    tables: tablesOut,
  };
}

/** Self-report only: no domain is more confident than SELF_REPORT_MAX_CONFIDENCE (scoring-model.md "Self-reported evidence"). */
function capConfidence(domains: Record<DomainKey, DomainScore | null>): Record<DomainKey, DomainScore | null> {
  const out = { ...domains };
  for (const k of Object.keys(out) as DomainKey[]) {
    const d = out[k];
    if (d && d.confidence === "high") out[k] = { ...d, confidence: SELF_REPORT_MAX_CONFIDENCE };
  }
  return out;
}

export function scoreProfile(profile: FitnessProfile, overrides: Overrides, athlete: AthleteAnswers, lib: LibraryView, asOf: string, tables: ReferenceTables): ScoredProfile {
  const half1 = score(profile, overrides, athlete, lib, asOf);
  return { ...half1, population: scorePopulation(half1, lib, tables, asOf) };
}
