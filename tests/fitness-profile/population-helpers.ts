/** Shared setup for the population-layer tests: the committed reference tables (read from disk, never fetched) and synthetic profiles. */
import { readFileSync } from "node:fs";
import type { FitnessProfile } from "@/lib/contracts/fitness-profile.schema";
import { bundledLibrary } from "@/lib/fitness-profile/bundled-library";
import { scoreProfile, scorePopulation, type ReferenceTables } from "@/lib/fitness-profile/population";
import { score, type AthleteAnswers } from "@/lib/fitness-profile/score";
import { BUNDLED_MANIFEST } from "@/lib/reference-data/attribution";
import { PUBLIC_DIR } from "@/lib/reference-data/config";
import { TableSchema, type ReferenceTable } from "@/lib/reference-data/format";
import { sampleProfile } from "./helpers";

export const lib = bundledLibrary();
export const ASOF = "2026-12-11";

const cache = new Map<string, ReferenceTable>();
export function committedTable(tableId: string): ReferenceTable {
  const hit = cache.get(tableId);
  if (hit) return hit;
  const entry = BUNDLED_MANIFEST.tables.find((t) => t.table_id === tableId && BUNDLED_MANIFEST.latest[tableId] === t.version)!;
  const t = TableSchema.parse(JSON.parse(readFileSync(`${PUBLIC_DIR}/${entry.path}`, "utf8")));
  cache.set(tableId, t);
  return t;
}

/** Every committed table loaded, optionally with some marked failed or still loading. */
export function allTables(o: { failed?: string[]; loading?: string[] } = {}): ReferenceTables {
  const out: ReferenceTables = {};
  for (const id of Object.keys(BUNDLED_MANIFEST.latest)) {
    out[id] = o.failed?.includes(id) ? { status: "failed" } : o.loading?.includes(id) ? { status: "loading" } : { status: "ok", table: committedTable(id) };
  }
  return out;
}

export const FEMALE_35: AthleteAnswers = { sex: "female", age_group: "35-39", bodyweight: 140, units: "lb" };

export const fixture = (name: string): FitnessProfile => {
  const raw = JSON.parse(readFileSync(`tests/fixtures/fitness-profile/${name}.json`, "utf8"));
  return raw.profile ?? raw;
};

/** A small synthetic profile with these lifts and benchmarks and no movements. */
export function profileWith(lifts: FitnessProfile["lifts"], benchmarks: FitnessProfile["benchmarks"] = []): FitnessProfile {
  return sampleProfile({ lifts, benchmarks });
}

export const lift = (l: string, reps: number, load: number, date = "2026-12-01", source: "lift_record" | "strength_part" | "test_week" = "lift_record", made = true): FitnessProfile["lifts"][0] => ({
  lift: l,
  reps,
  load,
  date,
  source,
  made,
});

export const bench = (slug: string, score: string, o: Partial<FitnessProfile["benchmarks"][0]> = {}): FitnessProfile["benchmarks"][0] => ({
  name: slug,
  slug,
  date: "2026-12-01",
  score,
  score_type: slug === "fight-gone-bad" ? "reps" : "time",
  division: "rx",
  canonical: true,
  ...o,
});

export function population(p: FitnessProfile, athlete: AthleteAnswers = FEMALE_35, tables: ReferenceTables = allTables(), asOf = ASOF) {
  return scorePopulation(score(p, {}, athlete, lib, asOf), lib, tables, asOf);
}

export { scoreProfile };
