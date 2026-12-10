/** The review screen model (spec §6.2). */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import type { FitnessProfile } from "@/lib/contracts/fitness-profile.schema";
import { bundledLibrary } from "@/lib/fitness-profile/bundled-library";
import { buildReview } from "@/lib/fitness-profile/review";

const full = (): FitnessProfile => JSON.parse(readFileSync(path.join(process.cwd(), "tests/fixtures/fitness-profile/synthetic-full.json"), "utf8"));
const lib = bundledLibrary();

test("chips, needs-your-eyes groups, left out for safety, couldn't use", () => {
  const r = buildReview(full(), lib);
  assert.deepEqual(r.chips, { lifts: 8, benchmarks: 6, movements: 11, open: 3, window: "Dec 2025 – Dec 2026" });
  assert.equal(r.needsEyesCount, 2);
  assert.deepEqual(r.needsEyes.map((g) => [g.movement, g.items.length]), [
    ["pull-up", 1],
    ["ring-muscle-up", 1],
  ]);
  const rmu = r.needsEyes.find((g) => g.movement === "ring-muscle-up")!;
  assert.ok(rmu.options.some((o) => o.id === "rmu.kipping" && o.isRx), "RX is marked");
  assert.equal(rmu.items[0].guess, null);
  assert.deepEqual(r.leftOut.map((i) => [i.movement, i.guess?.id]), [["handstand-push-up", "hspu.kipping"]]);
  assert.deepEqual(r.couldntUse.map((c) => c.ref), ["zercher-squat", "sled-push", "t2b.flying"]);
  assert.deepEqual(r.fromExport.insufficient, [{ slug: "double-under", name: "Double-under" }]);
  assert.equal(r.open[0].open_id, "26.2");
});

test("exclude_from_competency without a pain note (skipped in chat / not reached) is neither offered back nor asked", () => {
  const p = full();
  const rmu = p.movements.find((m) => m.slug === "ring-muscle-up")!;
  rmu.exposures[2] = { ...rmu.exposures[2], needs_review: false, exclude_from_competency: true, pain_signal: false, evidence: "capped: how far isn't known" };
  const r = buildReview(p, lib);
  assert.equal(r.needsEyes.some((g) => g.movement === "ring-muscle-up"), false);
  assert.deepEqual(r.leftOut.map((i) => i.movement), ["handstand-push-up"]);
});

test("'apply to all similar' groups items sharing a movement and division", () => {
  const p = full();
  const pu = p.movements.find((m) => m.slug === "pull-up")!;
  pu.exposures[0] = { ...pu.exposures[0], needs_review: true, confidence: "low" };
  pu.exposures[1] = { ...pu.exposures[1], scaling: "unknown" };
  const g = buildReview(p, lib).needsEyes.find((x) => x.movement === "pull-up")!;
  assert.equal(g.items.length, 3);
  assert.deepEqual(g.similar.map((s) => [s.division, s.exposureIds.length]), [["scaled", 3]]);
  assert.equal(g.items[0].date, "2026-11-16", "newest first");
});
