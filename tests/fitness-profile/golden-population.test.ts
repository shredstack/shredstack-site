/**
 * Population goldens (Phase 2b plan, test 5): fixtures A and B match golden/population-*.json, so any change
 * to tables, weights or bands shows up as a reviewed diff. Regenerate deliberately with
 * `npx tsx scripts/fitness-profile-golden.ts --population` and review the diff.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { scoreProfile } from "@/lib/fitness-profile/population";
import { fitnessTableVersions } from "@/lib/reference-data/attribution";
import { POPULATION_ATHLETES, POPULATION_FIXTURES, plain, populationPath, readFixtureProfile } from "./golden";
import { allTables, lib } from "./population-helpers";

for (const fixture of POPULATION_FIXTURES) {
  test(`population golden: ${fixture}`, () => {
    const golden = JSON.parse(readFileSync(populationPath(fixture), "utf8")) as { asOf: string; tables: Record<string, string>; results: Record<string, unknown> };
    assert.deepEqual(golden.tables, fitnessTableVersions(), "the goldens were made with today's table versions");
    const profile = readFixtureProfile(fixture);
    for (const [key, athlete] of Object.entries(POPULATION_ATHLETES)) {
      assert.deepEqual(plain(scoreProfile(profile, {}, athlete, lib, golden.asOf, allTables()).population), golden.results[key], `${fixture} / ${key}`);
    }
  });
}
