/**
 * Phase 2c step 5: self-reported evidence (scoring-model.md "Self-reported evidence"). Imported data scores
 * exactly as before; self-reports fill gaps, weigh SELF_REPORT_PRECISION, and a self-report-only profile is
 * capped at medium confidence.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { emptySelfReport, type SelfReport } from "@/lib/fitness-profile/athlete";
import { scorePopulation } from "@/lib/fitness-profile/population";
import { SELF_REPORT_PRECISION } from "@/lib/fitness-profile/population/config";
import { score, type AthleteAnswers } from "@/lib/fitness-profile/score";
import { liftSetKey, scoreWithSelfReport } from "@/lib/fitness-profile/self-report";
import { readFixtureProfile } from "./golden";
import { ASOF, allTables, lib } from "./population-helpers";

const athlete: AthleteAnswers = { sex: "female", age_group: "35-39", bodyweight: 140, units: "lb" };
const sr = (o: Partial<SelfReport>): SelfReport => ({ ...emptySelfReport("2026-12-10T00:00:00Z"), ...o });

test("no self-reports: exactly Half 1's score of the import", () => {
  for (const f of ["synthetic-full", "synthetic-2b-population"]) {
    const profile = readFixtureProfile(f);
    const { result, provenance } = scoreWithSelfReport({ profile, overrides: {} }, null, athlete, lib, ASOF);
    assert.deepEqual(result, score(profile, {}, athlete, lib, ASOF), f);
    assert.equal(provenance.selfReportOnly, false);
    assert.deepEqual(scorePopulation(result, lib, allTables(), ASOF, provenance), scorePopulation(result, lib, allTables(), ASOF), "an import's population output doesn't move");
  }
});

test("manual lifts and benchmarks are ordinary entries, marked as self-reported", () => {
  const { result, provenance } = scoreWithSelfReport(
    null,
    sr({
      lifts: [
        { id: "a", lift: "back-squat", reps: 5, load: 155, unit: "lb", month: "2026-11", max_effort: true },
        { id: "b", lift: "deadlift", reps: 3, load: 100, unit: "kg", month: "2026-10", max_effort: false },
      ],
      benchmarks: [{ id: "c", slug: "fran", division: "rx", score: "5:10", month: "2026-09" }],
    }),
    athlete,
    lib,
    ASOF
  );
  assert.equal(provenance.selfReportOnly, true);
  const squat = result.lifts.find((l) => l.lift === "back-squat")!;
  assert.equal(squat.best!.date, "2026-11-01", "months only");
  assert.equal(Math.round(squat.e1rmLb!), Math.round(155 * (1 + 5 / 30)));
  assert.ok(provenance.liftSets.has(liftSetKey("back-squat", 5, squat.best!.loadLb, squat.best!.date)));
  const dl = result.lifts.find((l) => l.lift === "deadlift")!;
  assert.equal(dl.best!.source, "strength_part", "not a max effort → a floor (D-062)");
  assert.equal(result.benchmarks[0].slug, "fran");
  assert.equal(result.benchmarks[0].eligibleForNorms, true);
  assert.deepEqual(result.window, { start: "2026-09-01", end: ASOF, extendedMovements: [] });
});

test("a self-reported result weighs SELF_REPORT_PRECISION of the same logged result", () => {
  const entry = { id: "a", lift: "back-squat", reps: 1 as const, load: 185, unit: "lb" as const, month: "2026-11", max_effort: true };
  const told = scoreWithSelfReport(null, sr({ lifts: [entry] }), athlete, lib, ASOF);
  const toldItem = scorePopulation(told.result, lib, allTables(), ASOF, told.provenance).items.find((i) => i.id === "lift:back-squat")!;
  const logged = scorePopulation(told.result, lib, allTables(), ASOF).items.find((i) => i.id === "lift:back-squat")!;
  assert.equal(toldItem.comparison!.percentile, logged.comparison!.percentile, "same lookup");
  for (const d of Object.keys(logged.precision) as (keyof typeof logged.precision)[]) {
    assert.ok(Math.abs(toldItem.precision[d]! - SELF_REPORT_PRECISION * logged.precision[d]!) < 1e-12, d);
  }
});

test("a self-report-only profile is never more than medium confidence", () => {
  const lifts = ["back-squat", "deadlift", "bench-press"].map((lift, i) => ({ id: String(i), lift, reps: 1 as const, load: 200, unit: "lb" as const, month: "2026-12", max_effort: true }));
  const told = scoreWithSelfReport(null, sr({ lifts }), athlete, lib, ASOF);
  const capped = scorePopulation(told.result, lib, allTables(), ASOF, told.provenance);
  const uncapped = scorePopulation(told.result, lib, allTables(), ASOF, { ...told.provenance, selfReportOnly: false });
  assert.equal(uncapped.domains!.strength!.confidence, "high", "three fresh lifts would be high");
  assert.equal(capped.domains!.strength!.confidence, "medium");
  for (const d of Object.values(capped.domains!)) assert.notEqual(d?.confidence, "high");
});

test("levels: imported evidence wins; self-reports fill gaps and 'not enough evidence'", () => {
  const profile = readFixtureProfile("synthetic-full");
  const base = score(profile, {}, athlete, lib, ASOF);
  const known = base.movements.find((m) => m.tier !== "not_enough_evidence")!;
  const thin = base.movements.find((m) => m.tier === "not_enough_evidence");
  const absent = [...lib.ladders.keys()].find((slug) => !base.movements.some((m) => m.slug === slug))!;
  const firstStep = (slug: string) => lib.ladders.get(slug)![0].id;
  const levels = [known.slug, absent, ...(thin ? [thin.slug] : [])].map((slug) => ({ slug, step_id: firstStep(slug), rx_frequency: null, month: "2026-12" }));
  const { result, provenance } = scoreWithSelfReport({ profile, overrides: {} }, sr({ levels }), athlete, lib, ASOF);
  assert.deepEqual(result.movements.find((m) => m.slug === known.slug), known, "D-046: the imported level stands");
  const filled = result.movements.find((m) => m.slug === absent)!;
  assert.equal(filled.currentBy, "self_report");
  assert.equal(filled.currentStep!.id, firstStep(absent));
  assert.ok(provenance.movements.has(absent));
  assert.equal(provenance.movements.has(known.slug), false);
  if (thin) assert.equal(result.movements.find((m) => m.slug === thin.slug)!.currentBy, "self_report");
  assert.deepEqual(result.movements.map((m) => m.name), [...result.movements.map((m) => m.name)].sort((a, b) => (a < b ? -1 : 1)));
});

test("level tiers: RX most of the time → RX reliable; sometimes → RX sometimes; below RX by difficulty; never 'can't'", () => {
  const tierFor = (step_id: string, rx_frequency: "sometimes" | "most" | null, month = "2026-12") =>
    scoreWithSelfReport(null, sr({ levels: [{ slug: "pull-up", step_id, rx_frequency, month }] }), athlete, lib, ASOF).result.movements[0];
  assert.equal(tierFor("pu.kipping", "most").tier, "rx_reliable");
  assert.equal(tierFor("pu.kipping", "sometimes").tier, "rx_sometimes");
  assert.equal(tierFor("pu.kipping", null).tier, "rx_sometimes");
  assert.equal(tierFor("pu.butterfly", null).tier, "beyond_rx");
  assert.equal(tierFor("pu.strict-1", null).tier, "close");
  assert.equal(tierFor("pu.band-heavy", null).tier, "building");
  assert.equal(tierFor("pu.hang", null).tier, "not_started");
  const m = tierFor("pu.band-heavy", null);
  assert.equal(m.confidence, "medium");
  assert.deepEqual(m.nextMilestone.steps.map((s) => s.id), ["pu.jumping", "pu.negative"]);
  assert.equal(tierFor("pu.band-heavy", null, "2025-01").confidence, "low", "an old level is stale");
});
