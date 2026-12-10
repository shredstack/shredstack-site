/**
 * Phase 2c step 1: evidence rows from an import or a manual store. Inputs, never free text, ids or days
 * (D-056, D-057); every row passes the server's own check.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  EVIDENCE_FLAGS,
  EvidenceRowSchema,
  checkEvidenceRow,
  emptySelfReport,
  evidenceFromImport,
  evidenceFromSelfReport,
  latestMonth,
  windowOf,
  type SelfReport,
} from "@/lib/fitness-profile/athlete";
import { bundledLibrary } from "@/lib/fitness-profile/bundled-library";
import { EXCLUDE, effectiveLadderExposure } from "@/lib/fitness-profile/score";
import { checkLayer2 } from "@/lib/fitness-profile/semantic";
import { readFixtureProfile } from "./golden";

const lib = bundledLibrary();
const LATEST = "2026-12-01";

/** Every string in the profile a person or gym typed, or that identifies a workout. */
function freeText(profile: ReturnType<typeof readFixtureProfile>): string[] {
  const out: string[] = [];
  for (const m of profile.movements)
    for (const e of m.exposures) out.push(e.workout_excerpt, e.evidence, e.workout_id, e.exposure_id);
  for (const b of profile.benchmarks) out.push(b.comment ?? "", ...(b.variant_notes ?? []));
  for (const o of profile.open_history) out.push(o.comment ?? "");
  for (const g of profile.gym_modifications) out.push(g.note, g.workout_id);
  for (const o of profile.other_movements) out.push(o.name);
  for (const d of profile.data_quality.warnings) out.push(d);
  return out.filter((s) => s.trim().length >= 6);
}

test("an import's evidence holds no free text, ids or days, and every row passes the server check", () => {
  for (const fixture of ["synthetic-full", "synthetic-2b-population", "synthetic-minimal-no-sex"]) {
    const profile = readFixtureProfile(fixture);
    const rows = evidenceFromImport(profile, {}, lib, LATEST);
    assert.ok(rows.length > 0, fixture);
    const json = JSON.stringify(rows);
    for (const s of freeText(profile)) assert.equal(json.includes(s), false, `${fixture}: "${s.slice(0, 30)}…" leaked`);
    for (const r of rows) {
      assert.ok(EvidenceRowSchema.safeParse(r).success, `${fixture}: ${JSON.stringify(r)}`);
      assert.deepEqual(checkEvidenceRow(r, lib, LATEST), [], `${fixture}: ${JSON.stringify(r)}`);
      assert.match(r.month, /^\d{4}-\d{2}-01$/, "months only");
      assert.equal(r.provenance, "logged");
      for (const [k, v] of Object.entries(r.flags)) {
        assert.ok((EVIDENCE_FLAGS as readonly string[]).includes(k), k);
        assert.equal(typeof v, "boolean");
      }
    }
  }
});

test("an import's evidence: lift sets keep their source; review answers apply; pain-flagged results aren't saved", () => {
  const profile = readFixtureProfile("synthetic-full");
  const rows = evidenceFromImport(profile, {}, lib, LATEST);
  const lifts = rows.filter((r) => r.kind === "lift_set");
  assert.equal(lifts.length, profile.lifts.filter((l) => l.load > 0 && lib.lifts.has(l.lift)).length);
  for (const l of lifts) assert.equal(l.flags.max_effort, l.quality !== "strength_part");
  // Ladder rows are exactly the usable exposures after review answers: pain-flagged and needs-review ones aren't saved.
  const l2 = checkLayer2(profile, lib);
  for (const m of profile.movements.filter((x) => lib.ladders.has(x.slug))) {
    const usable = m.exposures.filter((e) => effectiveLadderExposure(e, m.slug, {}, l2, lib).usable).length;
    assert.equal(rows.filter((r) => r.kind === "movement_exposure" && r.key === m.slug).length, usable, m.slug);
  }
  assert.ok(profile.movements.some((m) => m.exposures.some((e) => e.pain_signal && e.exclude_from_competency)), "the fixture has a pain-flagged exposure to leave out");
  // A "leave it out" answer removes that exposure.
  const ladder = profile.movements.find((m) => lib.ladders.has(m.slug) && m.exposures.some((e) => effectiveLadderExposure(e, m.slug, {}, l2, lib).usable))!;
  const target = ladder.exposures.find((e) => effectiveLadderExposure(e, ladder.slug, {}, l2, lib).usable)!;
  const before = rows.filter((r) => r.kind === "movement_exposure" && r.key === ladder.slug).length;
  const after = evidenceFromImport(profile, { [target.exposure_id]: EXCLUDE }, lib, LATEST).filter((r) => r.kind === "movement_exposure" && r.key === ladder.slug).length;
  assert.equal(after, before - 1);
});

test("manual entries become self-report rows; unreadable scores and unknown steps are dropped", () => {
  const sr: SelfReport = {
    ...emptySelfReport("2026-12-10T00:00:00Z"),
    lifts: [
      { id: "1", lift: "back-squat", reps: 5, load: 185, unit: "lb", month: "2026-11", max_effort: true },
      { id: "2", lift: "snatch", reps: 1, load: 50, unit: "kg", month: "2026-06", max_effort: false },
    ],
    benchmarks: [
      { id: "3", slug: "fran", division: "rx", score: "4:05", month: "2026-10" },
      { id: "4", slug: "cindy", division: "scaled", score: "15+7", month: "2026-10" },
      { id: "5", slug: "fran", division: "rx", score: "four minutes", month: "2026-10" },
    ],
    levels: [
      { slug: "pull-up", step_id: "pu.kipping", rx_frequency: "most", month: "2026-12" },
      { slug: "pull-up", step_id: "rmu.kipping", rx_frequency: null, month: "2026-12" },
      { slug: "toes-to-bar", step_id: "t2b.knees-to-chest", rx_frequency: null, month: "2026-11" },
    ],
  };
  const rows = evidenceFromSelfReport(sr, lib, LATEST);
  assert.deepEqual(
    rows.map((r) => [r.kind, r.key, r.value, r.unit, r.month, r.provenance]),
    [
      ["movement_level", "pull-up", 100, "difficulty", "2026-12-01", "self_report"],
      ["lift_set", "back-squat", 185, "lb", "2026-11-01", "self_report"],
      ["movement_level", "toes-to-bar", 60, "difficulty", "2026-11-01", "self_report"],
      ["benchmark", "fran", 245, "seconds", "2026-10-01", "self_report"],
      ["benchmark", "cindy", 15007, "rounds_reps", "2026-10-01", "self_report"],
      ["lift_set", "snatch", 50, "kg", "2026-06-01", "self_report"],
    ]
  );
  assert.deepEqual(rows[0].flags, { rx_most: true });
  assert.deepEqual(rows.find((r) => r.key === "snatch")!.flags, { made: true, max_effort: false });
  assert.deepEqual(windowOf(rows), { start: "2026-06-01", end: "2026-12-01" });
  assert.equal(windowOf([]), null);
});

test("the server check: future months, wrong difficulties, text in keys and implausible loads are rejected", () => {
  const base = { kind: "lift_set" as const, key: "deadlift", step_id: null, value: 225, unit: "lb" as const, reps: 1, division: null, month: "2026-11-01", confidence: null, provenance: "self_report" as const, quality: null, flags: { made: true } };
  assert.deepEqual(checkEvidenceRow(base, lib, LATEST), []);
  assert.ok(checkEvidenceRow({ ...base, month: "2027-01-01" }, lib, LATEST).length);
  assert.ok(checkEvidenceRow({ ...base, value: 2000 }, lib, LATEST).length);
  assert.ok(checkEvidenceRow({ ...base, key: "power-deadlift" }, lib, LATEST).length);
  assert.ok(checkEvidenceRow({ ...base, kind: "movement_level", key: "pull-up", step_id: "pu.kipping", value: 99, unit: "difficulty", reps: null }, lib, LATEST).length);
  assert.deepEqual(checkEvidenceRow({ ...base, kind: "movement_level", key: "pull-up", step_id: "pu.kipping", value: 100, unit: "difficulty", reps: null, flags: {} }, lib, LATEST), []);
  assert.equal(EvidenceRowSchema.safeParse({ ...base, flags: { note: "felt great" } }).success, false, "flags never hold text");
  assert.equal(EvidenceRowSchema.safeParse({ ...base, flags: { made: "yes" } }).success, false);
  assert.equal(EvidenceRowSchema.safeParse({ ...base, comment: "hi" }).success, false, "no extra fields");
  assert.equal(EvidenceRowSchema.safeParse({ ...base, month: "2026-11-14" }).success, false, "no days");
  assert.equal(latestMonth(Date.UTC(2026, 11, 31, 23)), "2026-12-01");
});
