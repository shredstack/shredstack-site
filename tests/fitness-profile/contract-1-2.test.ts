/**
 * Contract 1.2 and library 2027.02 (plans/contract-1-2.md, D-151 to D-158): basic movements are reported
 * as totals, shown on the review screen and never scored; the new loaded movements score like any other;
 * 1.0 and 1.1 files are unaffected.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import * as React from "react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { z } from "zod";
import { ReviewScreen } from "@/components/tools/fitness-test/import/ReviewScreen";
import { FitnessProfileSchema11, FitnessProfileSchema12, type FitnessProfile } from "@/lib/contracts/fitness-profile.schema";
import { bundledLibrary, libraryFor } from "@/lib/fitness-profile/bundled-library";
import { parseProfileFile } from "@/lib/fitness-profile/pipeline";
import { basicLine, basicSummaries, buildReview } from "@/lib/fitness-profile/review";
import { score } from "@/lib/fitness-profile/score";
import { checkLayer2 } from "@/lib/fitness-profile/semantic";
import { GOLDEN_ATHLETES, plain, readFixtureProfile } from "./golden";

(globalThis as { React?: typeof React }).React = React; // the test runner compiles JSX in classic mode

const SCHEMAS = path.join(process.cwd(), "public/schemas");
const published = (v: string) => z.fromJSONSchema(JSON.parse(readFileSync(path.join(SCHEMAS, `fitness-profile-${v}.json`), "utf8")));
const AS_OF = "2026-12-11";
const athlete = Object.values(GOLDEN_ATHLETES)[0];

const BASIC: NonNullable<FitnessProfile["basic_movements"]> = [
  { slug: "run", exposures: 112, last_seen: "2026-12-01", reps: null, distance_m: 48200, calories: null, duration_s: null },
  { slug: "row", exposures: 80, last_seen: "2026-11-28", reps: null, distance_m: null, calories: 1240, duration_s: null },
  { slug: "sit-up", exposures: 26, last_seen: "2026-11-20", reps: 2310, distance_m: null, calories: null, duration_s: null },
  { slug: "plank", exposures: 1, last_seen: "2026-10-02", reps: null, distance_m: null, calories: null, duration_s: 90 },
];

/** The synthetic 1.1 fixture re-labelled as a 1.2 export made with library 2027.02. */
function v12(basic = BASIC): FitnessProfile {
  const p = structuredClone(readFixtureProfile("v1-1/synthetic-unknown-sex"));
  return { ...p, schema_version: "1.2", generator: { ...p.generator, library_version: "2027.02" }, basic_movements: basic };
}

test("1.2 validates against zod and the published 1.2 schema; 1.1 refuses basic_movements, 1.2 requires it", () => {
  const p = v12();
  assert.ok(FitnessProfileSchema12.safeParse(p).success);
  assert.ok(published("1.2").safeParse(p).success);
  assert.equal(FitnessProfileSchema11.safeParse({ ...p, schema_version: "1.1" }).success, false, "1.1 is strict: no basic_movements");
  const without: Partial<FitnessProfile> = { ...p };
  delete without.basic_movements;
  const r = parseProfileFile(JSON.stringify(without));
  assert.equal(r.ok, false);
  if (!r.ok) assert.deepEqual(r.issues.map((i) => i.path), ["basic_movements"]);
  assert.ok(parseProfileFile(JSON.stringify(v12([]))).ok, "an empty list is fine");
});

test("1.2 field rules: whole workouts, non-negative totals, a real date, no extra keys", () => {
  const bad = (entry: object) => FitnessProfileSchema12.safeParse(v12([{ ...BASIC[0], ...entry }])).success;
  assert.equal(bad({}), true);
  assert.equal(bad({ exposures: 0 }), false);
  assert.equal(bad({ distance_m: -1 }), false);
  assert.equal(bad({ calories: 1.5 }), false);
  assert.equal(bad({ last_seen: "Dec 1" }), false);
  assert.equal(bad({ workout_excerpt: "5 rounds: 400 m run" }), false, "totals only: no per-workout text");
});

test("basic movements aren't scored: a 1.2 profile scores exactly as the same history in 1.1", () => {
  const p = v12();
  const lib = libraryFor("2027.02");
  const asV11: FitnessProfile = { ...p, schema_version: "1.1", basic_movements: undefined };
  assert.deepEqual(plain(score(p, {}, athlete, lib, AS_OF)), plain(score(asV11, {}, athlete, lib, AS_OF)));
});

test("review: known basic movements are listed, most workouts first, with their totals; an unknown one is 'couldn't use'", () => {
  const p = v12([...BASIC, { slug: "swim", exposures: 2, last_seen: null, reps: null, distance_m: 800, calories: null, duration_s: null }]);
  const lib = libraryFor("2027.02");
  const review = buildReview(p, lib);
  assert.deepEqual(
    review.fromExport.basic.map((b) => b.slug),
    ["run", "row", "sit-up", "plank"]
  );
  assert.deepEqual(review.fromExport.basic.map(basicLine), [
    "Run: 112 workouts, 48.2 km",
    "Row: 80 workouts, 1,240 cal",
    "Sit-up: 26 workouts, 2,310 reps",
    "Plank: 1 workout, 90 s",
  ]);
  assert.deepEqual(
    review.couldntUse.filter((c) => c.kind === "basic_movement"),
    [{ kind: "basic_movement", ref: "swim", path: "basic_movements.4.slug", reason: "Not a basic movement in library 2027.02" }]
  );
});

test("a 1.0 or 1.1 profile, or an older library, has no basic movements to show", () => {
  const p = readFixtureProfile("v1-1/synthetic-unknown-sex");
  assert.deepEqual(buildReview(p, libraryFor(p.generator.library_version)).fromExport.basic, []);
  assert.deepEqual(basicSummaries(v12(), bundledLibrary("2027.01")), [], "2027.01 has no basic table");
});

test("2027.02's new loaded movements score like any loaded movement; sled pushes stay a basic movement", () => {
  const p = v12();
  const thruster = p.movements.find((m) => m.slug === "thruster")!;
  const cj = structuredClone(thruster);
  cj.slug = "clean-and-jerk";
  for (const e of cj.exposures) {
    e.exposure_id = `cj-${e.exposure_id}`;
    if (e.load) e.load.related_lift = "clean-and-jerk";
  }
  p.movements.push(cj);
  const lib = libraryFor("2027.02");
  const l2 = checkLayer2(p, lib);
  assert.equal(l2.excludedMovements.has("clean-and-jerk"), false);
  for (const e of cj.exposures) assert.equal(l2.unknownRelatedLift.has(e.exposure_id), false, "clean-and-jerk is a library lift");
  const result = score(p, {}, athlete, lib, AS_OF);
  const scored = result.loaded.find((l) => l.slug === "clean-and-jerk");
  assert.ok(scored, "clean and jerk is scored as a loaded movement");
  assert.equal(scored!.name, "Clean and jerk (any variant in a metcon)");
  // The fixture's "sled-push" movement entry is still not a ladder or loaded movement: sleds are basic (D-151).
  assert.ok(l2.couldntUse.some((c) => c.kind === "movement" && c.ref === "sled-push"));
  for (const slug of ["jerk", "kettlebell-generic", "turkish-get-up", "sumo-deadlift-high-pull", "ground-to-overhead"]) assert.ok(lib.loaded.has(slug), slug);
  assert.ok(lib.lifts.has("jerk"));
});

test("the review screen shows 'Also in your training' and the reworded unmatched list (D-157)", () => {
  const p = v12();
  p.other_movements = [{ name: "sandbag over shoulder", exposures: 2, last_seen: "2026-09-12" }];
  const model = buildReview(p, libraryFor("2027.02"));
  const html = renderToStaticMarkup(createElement(ReviewScreen, { model, initial: { overrides: {}, athlete: { sex: "female", age_group: null, bodyweight: null, units: "lb" } }, onSubmit: () => {} }));
  assert.match(html, /Also in your training \(counted, not scored yet\)/);
  assert.match(html, /<li>Run: 112 workouts, 48\.2 km<\/li>/);
  assert.match(html, /Movements we couldn&#x27;t match yet \(workouts in brackets\): sandbag over shoulder \(2\)/);
  assert.doesNotMatch(html, /Not in our library yet/);
});
