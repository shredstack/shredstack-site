/** "You are here" (D-127): the same level the results page states, from synthetic local stores only. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { emptySelfReport } from "@/lib/fitness-profile/athlete/local";
import { bundledLibrary } from "@/lib/fitness-profile/bundled-library";
import { scoreWithSelfReport } from "@/lib/fitness-profile/self-report";
import { currentStepFor, currentSteps, type LocalProfile } from "@/lib/movement-pages/current-step";
import { bundledMovementLibrary } from "@/lib/movement-pages/bundle";
import { movementView } from "@/lib/movement-pages/view";
import { fixture } from "../fitness-profile/population-helpers";

const lib = bundledLibrary();
const ASOF = "2026-12-11";
const answers = { sex: "female" as const, age_group: "35-39", bodyweight: 140, units: "lb" as const };
const ladderIds = (slug: string) => movementView(bundledMovementLibrary(), slug)!.steps.map((s) => s.id);

function withLevels(levels: { slug: string; step_id: string }[]): LocalProfile {
  const sr = emptySelfReport("2026-12-01T00:00:00Z");
  sr.levels = levels.map((l) => ({ ...l, rx_frequency: null, month: "2026-11" }));
  return { imported: null, selfReport: sr, answers };
}

test("no local data: nothing to mark", () => {
  assert.equal(currentSteps({ imported: null, selfReport: null, answers }, lib, ASOF).size, 0);
});

test("a level picked in manual entry or the questionnaire marks that step, as 'You told us'", () => {
  const local = withLevels([{ slug: "pull-up", step_id: "pu.band-light" }]);
  assert.deepEqual(currentStepFor(local, lib, ASOF, "pull-up", ladderIds("pull-up")), { stepId: "pu.band-light", by: "self_report" });
  assert.equal(currentStepFor(local, lib, ASOF, "toes-to-bar", ladderIds("toes-to-bar")), null);
});

test("a shared step counts on the ladder that reuses it (strict HSPU at kipping HSPU)", () => {
  const local = withLevels([{ slug: "strict-handstand-push-up", step_id: "hspu.kipping" }]);
  assert.equal(currentStepFor(local, lib, ASOF, "strict-handstand-push-up", ladderIds("strict-handstand-push-up"))?.stepId, "hspu.kipping");
});

test("an import gives exactly the results page's 'You're at …' levels, and none for 'not enough evidence'", () => {
  const imported = { profile: fixture("synthetic-full"), overrides: {} };
  const local: LocalProfile = { imported, selfReport: null, answers };
  const { result } = scoreWithSelfReport(imported, null, answers, lib, ASOF);
  const marks = currentSteps(local, lib, ASOF);
  for (const m of result.movements) {
    const stated = m.tier !== "not_enough_evidence" && m.currentStep ? m.currentStep.id : null;
    assert.equal(marks.get(m.slug)?.stepId ?? null, stated, m.slug);
  }
  assert.ok(marks.size > 0, "the synthetic fixture places at least one movement");
});
