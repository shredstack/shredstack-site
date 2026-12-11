/** Envelope unwrap (D9), layer 1 (strict schema) and layer 2 (library references), spec §6.1 / §10. */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { z } from "zod";
import { FitnessProfileSchema, type FitnessProfile } from "@/lib/contracts/fitness-profile.schema";
import { bundledLibrary } from "@/lib/fitness-profile/bundled-library";
import { unwrapEnvelope } from "@/lib/fitness-profile/envelope";
import { parseProfileFile } from "@/lib/fitness-profile/pipeline";
import { checkLayer2 } from "@/lib/fitness-profile/semantic";
import { validateLayer1 } from "@/lib/fitness-profile/validate";

const FIXTURES = path.join(process.cwd(), "tests/fixtures/fitness-profile");
const read = (name: string) => JSON.parse(readFileSync(path.join(FIXTURES, name), "utf8"));
const full = (): FitnessProfile => read("synthetic-full.json");
const profileFixtures = readdirSync(FIXTURES).filter((f) => f.endsWith(".json") && f !== "mcp-parity.json");

test("every fixture validates against zod and against the published JSON Schema", () => {
  const published = JSON.parse(readFileSync(path.join(process.cwd(), "public/schemas/fitness-profile-1.0.json"), "utf8"));
  const fromPublished = z.fromJSONSchema(published);
  assert.ok(profileFixtures.length >= 3);
  for (const name of profileFixtures) {
    const { value } = unwrapEnvelope(read(name));
    const zodResult = FitnessProfileSchema.safeParse(value);
    assert.ok(zodResult.success, `${name}: ${JSON.stringify(zodResult.error?.issues)}`);
    assert.ok(fromPublished.safeParse(value).success, `${name} against public/schemas/fitness-profile-1.0.json`);
  }
  // The published schema is strict too.
  assert.equal(fromPublished.safeParse({ ...full(), extra: 1 }).success, false);
});

test("envelope: the MCP's file-mode response is unwrapped; anything else passes through", () => {
  const env = read("synthetic-envelope.json");
  const u = unwrapEnvelope(env);
  assert.deepEqual(u.value, env.profile);
  assert.deepEqual(u.envelope, { unansweredItems: 2, warning: null });

  const bare = full();
  assert.equal(unwrapEnvelope(bare).value, bare);
  assert.equal(unwrapEnvelope(bare).envelope, null);
  // Not exactly the envelope: an extra key, a different mode, or a missing note.
  for (const v of [{ ...env, extra: 1 }, { ...env, mode: "link" }, { mode: "file", filename: "x.json", profile: env.profile }]) {
    assert.equal(unwrapEnvelope(v).envelope, null);
  }
  // The inner profile is still validated strictly.
  const bad = { ...env, profile: { ...env.profile, gym: "My Gym" } };
  const parsed = parseProfileFile(JSON.stringify(bad));
  assert.equal(parsed.ok, false);
});

test("layer 1: an unknown key is rejected at every nesting level", () => {
  const p = full();
  p.test_week = [{ test: 1, date: "2026-12-07", score: "100 × 5" }];
  const targets: [string, (q: FitnessProfile) => object][] = [
    ["", (q) => q],
    ["generator", (q) => q.generator],
    ["window", (q) => q.window],
    ["athlete", (q) => q.athlete],
    ["lifts.0", (q) => q.lifts[0]],
    ["benchmarks.0", (q) => q.benchmarks[0]],
    ["movements.0", (q) => q.movements[0]],
    ["movements.0.exposures.0", (q) => q.movements[0].exposures[0]],
    ["movements.0.exposures.0.load", (q) => q.movements[0].exposures[0].load!],
    ["movements.0.summary", (q) => q.movements[0].summary],
    ["other_movements.0", (q) => q.other_movements[0]],
    ["open_history.0", (q) => q.open_history[0]],
    ["gym_modifications.0", (q) => q.gym_modifications[0]],
    ["test_week.0", (q) => q.test_week[0]],
    ["data_quality", (q) => q.data_quality],
    ["consent", (q) => q.consent],
  ];
  assert.ok(validateLayer1(p).ok);
  for (const [where, pick] of targets) {
    const q = structuredClone(p);
    (pick(q) as Record<string, unknown>).email = "someone@example.com";
    const r = validateLayer1(q);
    assert.equal(r.ok, false, where);
    if (!r.ok) assert.deepEqual(r.issues.map((i) => [i.path, i.code]), [[where, "unrecognized_keys"]], where);
  }
});

test("layer 1 failures from a file: friendly result with paths", () => {
  assert.deepEqual(parseProfileFile("not json"), { ok: false, stage: "json", issues: [], truncated: false });
  // A version ShredStack doesn't read is the "export it again" path: one issue naming the versions it reads (D-145).
  const r = parseProfileFile(JSON.stringify({ ...full(), schema_version: "1.2" }));
  assert.equal(r.ok, false);
  if (!r.ok) {
    assert.equal(r.stage, "schema");
    assert.deepEqual(r.issues, [{ path: "schema_version", code: "invalid_value", message: 'Invalid option: expected one of "1.0"|"1.1"' }]);
  }
});

test("layer 2: unknown movement / step / lift / benchmark / related lift are 'couldn't use', and a library mismatch warns", () => {
  const p = full();
  p.generator.library_version = "2027.02"; // neither the current nor the previous version
  p.lifts.push({ lift: "atlas-stone", reps: 1, load: 100, date: "2026-10-01", source: "lift_record", made: true });
  p.benchmarks.push({ name: "Mystery", slug: "mystery-wod", date: "2026-10-01", score: "10:00", score_type: "time", division: "rx" });
  const r = checkLayer2(p, bundledLibrary());
  assert.deepEqual(r.libraryMismatch, { file: "2027.02", current: "2027.01" });
  assert.deepEqual(
    r.couldntUse.map((c) => [c.kind, c.ref, c.path]),
    [
      ["related_lift", "zercher-squat", "movements.1.exposures.0.load.related_lift"],
      ["movement", "sled-push", "movements.7.slug"],
      ["exposure", "t2b.flying", "movements.9.exposures.2.performed_step"],
      ["lift", "atlas-stone", `lifts.${p.lifts.length - 1}.lift`],
      ["benchmark", "mystery-wod", `benchmarks.${p.benchmarks.length - 1}.slug`],
    ]
  );
  assert.ok(r.excludedMovements.has("sled-push"));
  assert.equal(r.excludedExposures.size, 1);
});

test("layer 2: a step id from another movement's ladder doesn't resolve", () => {
  const p = full();
  const pu = p.movements.find((m) => m.slug === "pull-up")!;
  pu.exposures[0].performed_step = "rmu.box";
  const r = checkLayer2(p, bundledLibrary());
  assert.ok(r.couldntUse.some((c) => c.ref === "rmu.box" && c.kind === "exposure"));
});
