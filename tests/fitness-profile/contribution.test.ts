/** Community contributions (spec §7): strict shape, known slugs/steps, plausibility; the bundled library is current. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LIBRARY_CONFIG } from "@/data/movement-library/library.config";
import { BUNDLED_LIBRARY_VERSION, bundledLibrary } from "@/lib/fitness-profile/bundled-library";
import { bodyweightBand, MAX_POINTS, validateContribution, type Contribution } from "@/lib/fitness-profile/contribution";
import { buildLibraryView, difficulty } from "@/lib/fitness-profile/library";
import { cloneLibrary } from "../movement-library/helpers";

const NOW = Date.UTC(2026, 11, 11);
const lib = bundledLibrary();

const valid = (): Contribution => ({
  contribution_id: "3b241101-e2bb-4255-8caf-4136c566a962",
  athlete: { sex: "female", age_group: "35-39", bodyweight_band: "130-139lb" },
  model_version: "2.0.0-alpha.1",
  library_version: "2026.12",
  points: [
    { kind: "movement_level", key: "pull-up", step_id: "pu.kipping", value: 100, division: null, month: "2026-11-01", confidence: "high", evidence_count: 6 },
    { kind: "load_lens_b", key: "thruster", step_id: null, value: 0.85, division: null, month: "2026-10-01", confidence: "medium", evidence_count: 3 },
    { kind: "lift_e1rm", key: "back-squat", step_id: null, value: 180, division: null, month: "2026-06-01", confidence: "medium", evidence_count: 1 },
    { kind: "benchmark", key: "fran", step_id: null, value: 405, division: "rx", month: "2026-03-01", confidence: "high", evidence_count: 1 },
    { kind: "open_score", key: "25.2", step_id: null, value: 120, division: "scaled", month: "2025-03-01", confidence: "high", evidence_count: 1 },
  ],
});

const paths = (r: ReturnType<typeof validateContribution>) => (r.ok ? [] : r.issues.map((i) => i.path));

test("the bundled library is the current LIBRARY_CONFIG.version and matches the YAML", () => {
  assert.equal(BUNDLED_LIBRARY_VERSION, LIBRARY_CONFIG.version, "update the import in src/lib/fitness-profile/bundled-library.ts");
  const fromYaml = buildLibraryView({ version: LIBRARY_CONFIG.version, ...cloneLibrary() });
  assert.deepEqual([...fromYaml.ladders], [...lib.ladders]);
});

test("ladders keep refs at this ladder's difficulty (strict HSPU)", () => {
  const strict = lib.ladders.get("strict-handstand-push-up")!;
  const kipping = strict.find((e) => e.id === "hspu.kipping");
  assert.ok(kipping, "strict HSPU reuses kipping HSPU by ref");
  assert.ok(kipping!.difficulty < 100);
  assert.equal(difficulty(lib, "handstand-push-up", "hspu.kipping"), 100);
});

test("a valid contribution passes", () => {
  const r = validateContribution(valid(), lib, NOW);
  assert.ok(r.ok, JSON.stringify(!r.ok && r.issues));
});

test("unknown keys anywhere are rejected (no comments, dates or ids can ride along)", () => {
  for (const mutate of [
    (c: Record<string, unknown>) => (c.comment = "x"),
    (c: Record<string, unknown>) => ((c.athlete as Record<string, unknown>).name = "x"),
    (c: Record<string, unknown>) => ((c.points as Record<string, unknown>[])[0].date = "2026-11-03"),
    (c: Record<string, unknown>) => ((c.points as Record<string, unknown>[])[0].workout_id = "abcdefabcdef"),
  ]) {
    const c = valid() as unknown as Record<string, unknown>;
    mutate(c);
    assert.equal(validateContribution(c, lib, NOW).ok, false);
  }
});

test("library references, consistency and plausibility", () => {
  const c = valid();
  c.points[0] = { ...c.points[0], step_id: "rmu.kipping" };
  assert.deepEqual(paths(validateContribution(c, lib, NOW)), ["points.0.step_id"]);
  const d = valid();
  d.points[0] = { ...d.points[0], value: 90 };
  assert.deepEqual(paths(validateContribution(d, lib, NOW)), ["points.0.value"]);
  const e = valid();
  e.points[1] = { ...e.points[1], key: "not-a-movement" };
  e.points[2] = { ...e.points[2], value: 5000 };
  e.points[3] = { ...e.points[3], division: null };
  e.points[4] = { ...e.points[4], month: "2027-01-01" };
  assert.deepEqual(paths(validateContribution(e, lib, NOW)), ["points.1.key", "points.2.value", "points.3.division", "points.4.month"]);
  const f = valid();
  f.library_version = "2027.01";
  assert.deepEqual(paths(validateContribution(f, lib, NOW)), ["library_version"]);
  const g = valid();
  g.points.push({ ...g.points[0] });
  assert.deepEqual(paths(validateContribution(g, lib, NOW)), ["points.5"]);
  const h = valid();
  h.athlete.bodyweight_band = "131-140lb";
  assert.deepEqual(paths(validateContribution(h, lib, NOW)), ["athlete.bodyweight_band"]);
});

test(`at most ${MAX_POINTS} points; age group must be a v1 AGE_GROUPS key`, () => {
  const c = valid();
  c.points = Array.from({ length: MAX_POINTS + 1 }, () => c.points[0]);
  assert.equal(validateContribution(c, lib, NOW).ok, false);
  const a = valid() as unknown as { athlete: { age_group: string } };
  a.athlete.age_group = "36";
  assert.equal(validateContribution(a, lib, NOW).ok, false);
});

test("bodyweight bands: 10 lb / 5 kg", () => {
  assert.equal(bodyweightBand(154, "lb"), "150-159lb");
  assert.equal(bodyweightBand(150, "lb"), "150-159lb");
  assert.equal(bodyweightBand(71.4, "kg"), "70-74kg");
  assert.equal(bodyweightBand(null, "lb"), null);
});
