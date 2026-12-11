/**
 * Golden snapshots for the fitness-profile scorer (Phase 2b plan, step 0 and step 2).
 *
 * - half1-*.json: Half 1's `score()` output, taken BEFORE any 2b code change. Population work must never
 *   change them (except `modelVersion`). Never regenerate them to make a test pass: a diff means Half 1
 *   behavior moved.
 * - population-*.json: the population layer's output for fixtures A and B, so any change to tables,
 *   weights or bands shows up as a reviewed diff.
 *
 * Regenerate with `npx tsx scripts/fitness-profile-golden.ts --population` (or `--half1`, which should
 * only ever be needed if Half 1 itself is deliberately changed).
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import type { FitnessProfile } from "@/lib/contracts/fitness-profile.schema";
import type { AthleteAnswers } from "@/lib/fitness-profile/score";

export const GOLDEN_DIR = path.join(process.cwd(), "tests/fixtures/fitness-profile/golden");
export const FIXTURE_DIR = path.join(process.cwd(), "tests/fixtures/fitness-profile");
export const GOLDEN_AS_OF = "2026-12-11";

/** The committed synthetic fixtures Half 1 is pinned on (the envelope's inner profile). */
export const HALF1_FIXTURES = ["synthetic-full", "synthetic-minimal-no-sex", "synthetic-envelope"] as const;

/**
 * Contract 1.1 fixtures (D-140): pinned the same way, with the same three athletes. They live in a
 * subfolder so the 1.0 checks over every top-level fixture stay as they are.
 */
export const CONTRACT_1_1_FIXTURES = ["v1-1/synthetic-unknown-sex"] as const;

/** The three athlete answers of the plan's step 0. */
export const GOLDEN_ATHLETES: Record<string, AthleteAnswers> = {
  "female-35-39-140lb": { sex: "female", age_group: "35-39", bodyweight: 140, units: "lb" },
  "male-unknown-age-no-bw": { sex: "male", age_group: null, bodyweight: null, units: "lb" },
  "sex-null": { sex: null, age_group: null, bodyweight: null, units: "lb" },
};

/** Fixture A (the committed full fixture) and fixture B (recent lifts and benchmarks across domains). */
export const POPULATION_FIXTURES = ["synthetic-full", "synthetic-2b-population"] as const;
/** Population goldens: the plan's main athlete, plus one that exercises merged and nearest age rows. */
export const POPULATION_ATHLETES: Record<string, AthleteAnswers> = {
  "female-35-39-140lb": GOLDEN_ATHLETES["female-35-39-140lb"],
  "male-60plus-no-bw": { sex: "male", age_group: "60+", bodyweight: null, units: "lb" },
};

export function readFixtureProfile(name: string): FitnessProfile {
  const raw = JSON.parse(readFileSync(path.join(FIXTURE_DIR, `${name}.json`), "utf8"));
  return (raw.profile ?? raw) as FitnessProfile;
}

export const half1Path = (fixture: string) => path.join(GOLDEN_DIR, `half1-${fixture.replace("/", "-")}.json`);
export const populationPath = (fixture: string) => path.join(GOLDEN_DIR, `population-${fixture}.json`);
/** Community goldens (D-106): fixtures A and B scored with the synthetic community table loaded. */
export const communityPath = (fixture: string) => path.join(GOLDEN_DIR, `population-community-${fixture}.json`);

/** JSON round trip, so a result compares equal to its committed file. */
export const plain = <T>(x: T): T => JSON.parse(JSON.stringify(x));
