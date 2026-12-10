/** scripts/anonymize-fitness-profile.ts on a synthetic profile: nothing personal survives, the scorer's answers don't move. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import type { FitnessProfile } from "@/lib/contracts/fitness-profile.schema";
import { bundledLibrary } from "@/lib/fitness-profile/bundled-library";
import { score } from "@/lib/fitness-profile/score";
import { validateLayer1 } from "@/lib/fitness-profile/validate";
import { anonymize, freeText } from "../../scripts/anonymize-fitness-profile";

const full = (): FitnessProfile => JSON.parse(readFileSync(path.join(process.cwd(), "tests/fixtures/fitness-profile/synthetic-full.json"), "utf8"));
const OPTS = { shiftDays: -41, loadFactor: 0.9, salt: "test-salt" };

test("output is valid, and no comment, excerpt, evidence or note text survives", () => {
  const input = full();
  input.benchmarks[0].comment = "Felt great after the long weekend away";
  input.data_quality.warnings.push("Something personal about Coach Pat");
  const out = anonymize(input, OPTS);
  assert.ok(validateLayer1(out).ok);
  const text = JSON.stringify(out);
  for (const s of freeText(input)) assert.ok(!text.includes(s), s);
  assert.ok(!text.includes("Coach Pat"));
  assert.ok(text.includes("Open 26.2: total reps unknown"), "known MCP warning templates are kept");
});

test("dates shift by one offset; ids re-hash consistently; loads scale; bodyweight rounds", () => {
  const input = full();
  const out = anonymize(input, OPTS);
  assert.equal(out.window.end, "2026-10-31");
  assert.equal(out.generated_at, "2026-10-31T17:30:00Z");
  assert.equal(out.lifts[0].date, "2026-03-24");
  const ids = (p: FitnessProfile) => p.movements.flatMap((m) => m.exposures.map((e) => e.workout_id));
  assert.equal(new Set(ids(out)).size, new Set(ids(input)).size);
  assert.ok(ids(out).every((id, i) => id !== ids(input)[i]));
  const hspu = out.movements.find((m) => m.slug === "handstand-push-up")!;
  assert.equal(out.gym_modifications[0].workout_id, hspu.exposures[3].workout_id, "references still match");
  assert.equal(out.lifts[0].load, 119); // 132 × 0.9 = 118.8 → nearest 0.5
  assert.equal(out.athlete.bodyweight, 130); // 140 × 0.9 = 126 → nearest 10
});

test("the scorer's answers are unchanged (asOf shifted by the same offset)", () => {
  const athlete = { sex: "female", age_group: "35-39", bodyweight: null, units: "lb" } as const;
  const lib = bundledLibrary();
  const before = score(full(), {}, athlete, lib, "2026-12-11");
  const after = score(anonymize(full(), OPTS), {}, athlete, lib, "2026-10-31");
  const shape = (r: typeof before) => ({
    movements: r.movements.map((m) => [m.slug, m.tier, m.currentStep?.id, m.confidence, m.stale]),
    // Loads compared with the library's unscaled default (recomputed) move by the load factor; checked below.
    loaded: r.loaded.filter((m) => !m.recomputed).map((m) => [m.slug, m.lensB, m.tier, m.lensC.map((c) => c.sei?.verdict ?? null)]),
    lifts: r.lifts.map((l) => [l.lift, l.stale]),
  });
  assert.deepEqual(shape(after), shape(before));
  const wb = (r: typeof before) => r.loaded.find((m) => m.slug === "wall-ball")!.lensB!;
  // × the load factor, give or take rounding loads to the nearest 0.5 lb.
  assert.ok(Math.abs(wb(after) - wb(before) * OPTS.loadFactor) < 0.02, `${wb(after)} vs ${wb(before) * OPTS.loadFactor}`);
});
