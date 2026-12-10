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
import { POPULATION_CAVEAT } from "./copy";
import { extractItems } from "./items";
import { addData, domainScores, overall, roomToGrow } from "./model";
import type { PopulationResult, ReferenceTables, ScoredProfile } from "./types";

export * from "./types";
export { metricsNeeded, tablePopulationLabel } from "./items";

export function scorePopulation(result: ProfileResult, lib: LibraryView, tables: ReferenceTables, asOf: string): PopulationResult {
  const raw = extractItems(result, lib, tables, asOf);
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
    return { status: "loading", caveat: POPULATION_CAVEAT, items: raw, domains: null, overall: null, roomToGrow: null, addData: null, tables: tablesOut };
  }
  const { domains, items } = domainScores(raw);
  return {
    status: "ok",
    caveat: POPULATION_CAVEAT,
    items,
    domains,
    overall: overall(domains, items, lib, result.athlete.sex, result.athlete.age_group),
    roomToGrow: roomToGrow(domains, items),
    addData: addData(domains),
    tables: tablesOut,
  };
}

export function scoreProfile(profile: FitnessProfile, overrides: Overrides, athlete: AthleteAnswers, lib: LibraryView, asOf: string, tables: ReferenceTables): ScoredProfile {
  const half1 = score(profile, overrides, athlete, lib, asOf);
  return { ...half1, population: scorePopulation(half1, lib, tables, asOf) };
}
