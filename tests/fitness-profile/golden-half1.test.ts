/**
 * Half 1 invariance (Phase 2b plan, step 0 and test 9): today's `score()` equals the snapshots taken before
 * any population-layer code existed, except `modelVersion`. A failure here means Half 1 behavior changed.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { libraryFor } from "@/lib/fitness-profile/bundled-library";
import { score } from "@/lib/fitness-profile/score";
import { GOLDEN_ATHLETES, HALF1_FIXTURES, half1Path, plain, readFixtureProfile } from "./golden";

for (const fixture of HALF1_FIXTURES) {
  test(`Half 1 golden: ${fixture} × ${Object.keys(GOLDEN_ATHLETES).length} athletes is unchanged`, () => {
    const golden = JSON.parse(readFileSync(half1Path(fixture), "utf8")) as { asOf: string; results: Record<string, unknown> };
    assert.deepEqual(Object.keys(golden.results), Object.keys(GOLDEN_ATHLETES));
    const profile = readFixtureProfile(fixture);
    // Each fixture scores against its own library version, as the import page does (D-147).
    const lib = libraryFor(profile.generator.library_version);
    for (const [key, athlete] of Object.entries(GOLDEN_ATHLETES)) {
      const { modelVersion, ...rest } = score(profile, {}, athlete, lib, golden.asOf);
      assert.match(modelVersion, /^2\.0\.0-/);
      assert.deepEqual(plain(rest), golden.results[key], `${fixture} / ${key}`);
    }
  });
}
