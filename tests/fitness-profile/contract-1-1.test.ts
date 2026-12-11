/**
 * Contract 1.1 (plans/contract-1-1.md, D-140 to D-147): 1.1 files validate and score; 1.0 files score
 * exactly as before; a version ShredStack doesn't read is refused with the "export it again" path.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { z } from "zod";
import { FitnessProfileSchema, FitnessProfileSchema11, type FitnessProfile, type FitnessProfileExposure, type FitnessProfileLoadBlock } from "@/lib/contracts/fitness-profile.schema";
import { evidenceFromImport } from "@/lib/fitness-profile/athlete";
import { SourceBodySchema } from "@/lib/fitness-profile/athlete/handlers";
import type { AthleteStore } from "@/lib/fitness-profile/athlete/local";
import { importSourceBody } from "@/lib/fitness-profile/athlete/payload";
import { ACCEPTED_LIBRARY_VERSIONS, BUNDLED_LIBRARY_VERSION, bundledLibrary, libraryFor } from "@/lib/fitness-profile/bundled-library";
import { handleImport, type ImportDeps } from "@/lib/fitness-profile/import-handler";
import { parseProfileFile } from "@/lib/fitness-profile/pipeline";
import { buildReview } from "@/lib/fitness-profile/review";
import { exclusionKind, heavyRx, score } from "@/lib/fitness-profile/score";
import { validateLayer1 } from "@/lib/fitness-profile/validate";
import { CONTRACT_1_1_FIXTURES, FIXTURE_DIR, GOLDEN_ATHLETES, HALF1_FIXTURES, half1Path, plain, readFixtureProfile } from "./golden";
import { FakeClock, MemoryStore, SECRET, signedRequest } from "./helpers";

const SCHEMAS = path.join(process.cwd(), "public/schemas");
const published = (v: string) => z.fromJSONSchema(JSON.parse(readFileSync(path.join(SCHEMAS, `fitness-profile-${v}.json`), "utf8")));
const unknownSex = () => readFixtureProfile("v1-1/synthetic-unknown-sex");
const allExposures = (p: FitnessProfile) => p.movements.flatMap((m) => m.exposures.map((e) => ({ slug: m.slug, e })));

test("1.1 golden: the unknown-sex fixture × 3 athletes is unchanged", () => {
  for (const fixture of CONTRACT_1_1_FIXTURES) {
    const golden = JSON.parse(readFileSync(half1Path(fixture), "utf8")) as { asOf: string; results: Record<string, unknown> };
    assert.deepEqual(Object.keys(golden.results), Object.keys(GOLDEN_ATHLETES));
    const profile = readFixtureProfile(fixture);
    const lib = libraryFor(profile.generator.library_version);
    for (const [key, athlete] of Object.entries(GOLDEN_ATHLETES)) {
      const { modelVersion, ...rest } = score(profile, {}, athlete, lib, golden.asOf);
      assert.match(modelVersion, /^2\.0\.0-/);
      assert.deepEqual(plain(rest), golden.results[key], `${fixture} / ${key}`);
    }
  }
});

test("1.1 fixtures validate against zod and the published 1.1 schema; the 1.0 schema refuses their new fields", () => {
  const v11 = published("1.1");
  const v10 = published("1.0");
  const files = readdirSync(path.join(FIXTURE_DIR, "v1-1")).filter((f) => f.endsWith(".json"));
  assert.ok(files.length >= 1);
  for (const f of files) {
    const p = readFixtureProfile(`v1-1/${f.replace(/\.json$/, "")}`);
    assert.equal(p.schema_version, "1.1");
    const r = validateLayer1(p);
    assert.ok(r.ok, `${f}: ${JSON.stringify(!r.ok && r.issues)}`);
    assert.ok(FitnessProfileSchema11.safeParse(p).success);
    assert.ok(v11.safeParse(p).success, `${f} against public/schemas/fitness-profile-1.1.json`);
    // Relabelled 1.0, the new fields are unknown keys: 1.0 stays strict.
    const as10 = { ...p, schema_version: "1.0" };
    assert.equal(FitnessProfileSchema.safeParse(as10).success, false);
    assert.equal(v10.safeParse(as10).success, false);
  }
  // 1.1 is strict too, and its new fields are typed.
  assert.equal(v11.safeParse({ ...unknownSex(), extra: 1 }).success, false);
  const bad = unknownSex();
  bad.movements[0].exposures[0].exclusion_reason = "tired" as never;
  assert.equal(validateLayer1(bad).ok, false);
});

test("every 1.0 fixture still validates as 1.0, and relabelled 1.1 with no new fields scores identically", () => {
  for (const fixture of HALF1_FIXTURES) {
    const p = readFixtureProfile(fixture);
    assert.equal(p.schema_version, "1.0");
    assert.ok(validateLayer1(p).ok, fixture);
    const relabelled = { ...p, schema_version: "1.1" as const };
    assert.ok(validateLayer1(relabelled).ok, `${fixture} as 1.1`);
    const lib = libraryFor(p.generator.library_version);
    for (const athlete of Object.values(GOLDEN_ATHLETES)) {
      assert.deepEqual(plain(score(relabelled, {}, athlete, lib, "2026-12-11")), plain(score(p, {}, athlete, lib, "2026-12-11")), fixture);
    }
  }
});

test("a version ShredStack doesn't read is one issue: the 'export it again' path", () => {
  for (const v of ["1.3", "2.0", "0.9"]) {
    const r = parseProfileFile(JSON.stringify({ ...unknownSex(), schema_version: v }));
    assert.equal(r.ok, false);
    if (!r.ok) {
      assert.equal(r.stage, "schema");
      assert.deepEqual(r.issues, [{ path: "schema_version", code: "invalid_value", message: 'Invalid option: expected one of "1.0"|"1.1"|"1.2"' }]);
    }
  }
});

test("exclusionKind: 1.0 infers from the pain note; 1.1 uses the reason when there is one (D-142)", () => {
  const base = unknownSex().movements[0].exposures[0];
  const e = (o: Partial<FitnessProfileExposure>): FitnessProfileExposure => ({ ...base, exclude_from_competency: true, ...o });
  // 1.0 shape: no reason key at all.
  const { exclusion_reason: _drop, ...noReason } = e({ pain_signal: true });
  void _drop;
  assert.equal(exclusionKind(noReason as FitnessProfileExposure), "pain");
  assert.equal(exclusionKind(e({ pain_signal: false, exclusion_reason: undefined })), "left_out");
  assert.equal(exclusionKind(e({ pain_signal: true, exclusion_reason: null })), "pain", "a null reason falls back to the note");
  // 1.1: the reason wins over the note either way.
  assert.equal(exclusionKind(e({ pain_signal: true, exclusion_reason: "not_reached" })), "left_out");
  assert.equal(exclusionKind(e({ pain_signal: true, exclusion_reason: "skipped" })), "left_out");
  assert.equal(exclusionKind(e({ pain_signal: false, exclusion_reason: "pain" })), "pain");
});

test("review: only pain is offered back; a capped workout with a pain note isn't", () => {
  const p = unknownSex();
  const review = buildReview(p, libraryFor(p.generator.library_version));
  const offered = review.leftOut.map((i) => i.exposureId);
  const byId = new Map(allExposures(p).map(({ e }) => [e.exposure_id, e]));
  assert.ok(offered.length >= 1);
  for (const id of offered) assert.equal(byId.get(id)!.exclusion_reason, "pain");
  const capped = byId.get("ex_1100000a0002")!;
  assert.equal(capped.pain_signal, true);
  assert.equal(capped.exclusion_reason, "not_reached");
  assert.equal(offered.includes(capped.exposure_id), false);
  assert.equal(review.needsEyes.flatMap((g) => g.items).some((i) => i.exposureId === capped.exposure_id), false, "not asked again either");
});

test("heavyRx: the file's flag, or (1.1, sex known, no single RX) that sex's RX against the common RX (D-143)", () => {
  const lib = libraryFor("2027.01");
  const thruster = lib.loaded.get("thruster");
  assert.ok(thruster?.common_rx_lb, "thruster has a common RX in the library");
  const block = (o: Partial<FitnessProfileLoadBlock>): FitnessProfileLoadBlock => ({
    used: 65, unit: "lb", prescribed_rx: null, common_rx: null, common_rx_source: null, pct_prescribed: null, pct_common: null,
    heavy_rx: false, related_lift: "front-squat", sets: null, under_fatigue: true, prescribed_rx_by_sex: { female: 95, male: 135 }, ...o,
  });
  assert.equal(heavyRx(block({}), "female", thruster), true);
  assert.equal(heavyRx(block({}), "male", thruster), true);
  assert.equal(heavyRx(block({ prescribed_rx_by_sex: { female: 65, male: 95 } }), "female", thruster), false, "the common RX isn't heavy");
  assert.equal(heavyRx(block({}), null, thruster), false, "sex unknown: the file's flag");
  assert.equal(heavyRx(block({ prescribed_rx_by_sex: null }), "female", thruster), false);
  assert.equal(heavyRx(block({ prescribed_rx_by_sex: undefined }), "female", thruster), false, "1.0 shape");
  assert.equal(heavyRx(block({ prescribed_rx: 65 }), "female", thruster), false, "the export already knew the sex");
  assert.equal(heavyRx(block({ prescribed_rx_rule: "bodyweight" }), "female", thruster), false, "a rule isn't a load");
  assert.equal(heavyRx(block({ heavy_rx: true, prescribed_rx_by_sex: { female: 65, male: 95 } }), "female", thruster), true, "never un-flags");
  // The block's own common RX wins over the library's, in the block's unit.
  assert.equal(heavyRx(block({ common_rx: 90 }), "female", thruster), false);
  assert.equal(heavyRx(block({ unit: "kg", prescribed_rx_by_sex: { female: 43, male: 61 } }), "female", thruster), true);
});

test("libraryFor: a profile's own accepted version, else the current one", () => {
  // D-156: every published version stays accepted (D-147 accepted the current and the previous).
  assert.deepEqual(ACCEPTED_LIBRARY_VERSIONS, ["2027.02", "2027.01", "2026.12"]);
  assert.equal(BUNDLED_LIBRARY_VERSION, "2027.02");
  assert.equal(libraryFor("2026.12").version, "2026.12");
  assert.equal(libraryFor("2027.01").version, "2027.01");
  assert.equal(libraryFor("2027.02").version, "2027.02");
  for (const other of ["2099.01", "2025.01", "", null, undefined]) assert.equal(libraryFor(other).version, BUNDLED_LIBRARY_VERSION);
  assert.equal(libraryFor("2026.12"), bundledLibrary("2026.12"), "views are cached");
  assert.throws(() => bundledLibrary("2099.01"));
  // 2026.12 has no AbMat step; 2027.01 does.
  assert.equal(bundledLibrary("2026.12").ladders.get("handstand-push-up")!.some((s) => s.id === "hspu.abmat"), false);
  assert.equal(bundledLibrary("2027.01").ladders.get("handstand-push-up")!.some((s) => s.id === "hspu.abmat"), true);
});

test("saving a 1.1 import: the source records 1.1, and the heavy flag uses the athlete's sex", () => {
  const p = unknownSex();
  const lib = libraryFor(p.generator.library_version);
  const athlete = (sex: "female" | "male" | null): AthleteStore => ({
    version: 1,
    athlete_id: "00000000-0000-4000-8000-000000000001",
    about: { sex, age_group: null, age: null, bodyweight: null, units: "lb", is_13_or_older: null },
    consent: { save: "yes", version: "x", decided_at: "" },
    retired_ids: [],
    updated_at: "",
  });
  const body = importSourceBody(athlete("female"), p, {}, lib, Date.UTC(2026, 11, 11));
  assert.equal(body.versions.schema_version, "1.1");
  assert.equal(body.versions.library_version, "2027.01");
  assert.ok(SourceBodySchema.safeParse(body).success);
  const heavy = (rows: ReturnType<typeof evidenceFromImport>) => rows.filter((r) => r.key === "thruster" && r.flags.heavy_rx).length;
  assert.equal(heavy(body.evidence), 1);
  assert.equal(heavy(importSourceBody(athlete(null), p, {}, lib, Date.UTC(2026, 11, 11)).evidence), 0);
  assert.equal(heavy(evidenceFromImport(p, {}, lib, "2026-12-01")), 0, "no sex given: the file's flag");
  assert.equal(SourceBodySchema.safeParse({ ...body, versions: { ...body.versions, schema_version: "1.3" } }).success, false);
});

test("the import endpoint stores a signed 1.1 profile and refuses 1.3 as schema_rejected", async () => {
  const deps = (): ImportDeps => ({ now: new FakeClock().now, secrets: { current: SECRET }, store: new MemoryStore() });
  const ok = deps();
  const r = await handleImport(signedRequest(new FakeClock(), { body: JSON.stringify(unknownSex()) }), ok);
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.equal([...(ok.store as MemoryStore).imports.values()][0].libraryVersion, "2027.01");

  const bad = deps();
  const r2 = await handleImport(signedRequest(new FakeClock(), { body: JSON.stringify({ ...unknownSex(), schema_version: "1.3" }) }), bad);
  assert.equal(r2.status, 422);
  assert.equal((r2.body.error as { code: string }).code, "schema_rejected");
  assert.equal((bad.store as MemoryStore).imports.size, 0);
});
