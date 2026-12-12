/**
 * Phase 5 PR C: the questionnaire's quick tests (D-202): the readiness check first, each test on its own screen,
 * nothing for under-18s, results kept on the device only, and the drafts' checks. Synthetic answers only.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { QUESTIONNAIRE } from "@/data/questionnaire";
import { EMPTY_ABOUT, emptySelfReport, evidenceFromSelfReport, manualSourceBody, parseSelfReport, selfReportIsEmpty, type About, type SelfReport } from "@/lib/fitness-profile/athlete";
import { MICRO_TEST_IDS } from "@/lib/fitness-profile/athlete/local";
import { MICRO_TESTS, MICRO_TEST_HOW, microTestValueOk } from "@/lib/fitness-profile/microtests";
import {
  applyDraft,
  answerText,
  clearQuestionnaire,
  closedModules,
  draftFrom,
  emptyFlow,
  markNoAnswer,
  nextItems,
  parseFlow,
  queue,
  stopRuleMet,
  type Draft,
  type EngineInput,
  type FlowState,
  type QuestionnaireItem,
} from "@/lib/fitness-profile/questionnaire";
import { lib } from "../fitness-profile/population-helpers";

const ASOF = "2026-12-10";
const NOW = "2026-12-10T18:00:00.000Z";
const NOW_MS = Date.parse(NOW);
const item = (id: string) => QUESTIONNAIRE.items.find((i) => i.id === id)!;
const ADULT: About = { ...EMPTY_ABOUT, sex: "female", age_group: "35-39", age: 37, bodyweight: 140, persona: "crossfit", training_days: 4, training_age: "2_5yr" };

interface State {
  about: About;
  sr: SelfReport;
  flow: FlowState;
}
const opened = (about = ADULT): State => ({ about, sr: emptySelfReport(NOW), flow: { ...emptyFlow(NOW), opened: ["tests"] } });
const input = (s: State): EngineInput => ({ config: QUESTIONNAIRE, lib, about: s.about, sr: s.sr, flow: s.flow, asOf: ASOF, mode: "core", baseline: null });
const apply = (s: State, i: QuestionnaireItem, d: Draft) => {
  const r = applyDraft(i, d, s, { nowMs: NOW_MS, nowIso: NOW, lib, gapMode: false });
  if (!r.ok) throw new Error(r.errors.join(" "));
  return r.state;
};
const testItems = QUESTIONNAIRE.items.filter((i) => i.module === "tests");

test("the config: a non-core Quick tests module with the readiness check first and one item per test", () => {
  const m = QUESTIONNAIRE.modules.find((x) => x.id === "tests")!;
  assert.equal(m.core, false);
  assert.equal(testItems[0].kind, "readiness");
  assert.deepEqual(testItems.slice(1).map((i) => i.test).sort(), [...MICRO_TEST_IDS].sort());
  for (const id of MICRO_TEST_IDS) assert.ok(MICRO_TEST_HOW[id].length >= 2, `${id} has steps`);
  assert.equal(QUESTIONNAIRE.version, "1.1.0");
});

test("not offered until opened, never under 18, and the tests wait for a clear readiness check", () => {
  const closed: State = { ...opened(), flow: emptyFlow(NOW) };
  assert.ok(!queue(input(closed)).some((i) => i.module === "tests"));
  assert.ok(closedModules(input(closed)).some((m) => m.module === "tests"));
  const minor = opened({ ...ADULT, age: 16, age_group: "u18" });
  assert.ok(!queue(input(minor)).some((i) => i.module === "tests"));
  assert.ok(!closedModules(input({ ...minor, flow: emptyFlow(NOW) })).some((m) => m.module === "tests"));

  const s = opened();
  assert.deepEqual(nextItems(input(s), 3).map((i) => i.id), ["ready"], "the readiness check, alone on its screen");
  assert.ok(!queue(input(s)).some((i) => i.kind === "micro_test"), "no test before the check");
  const clear = apply(s, item("ready"), { ready: "clear" });
  assert.equal(clear.flow.readiness, "clear");
  assert.deepEqual(nextItems(input(clear), 3).map((i) => i.kind), ["micro_test"], "each test alone on its screen");
  const stop = apply(s, item("ready"), { ready: "stop" });
  assert.equal(stop.flow.readiness, "stop");
  assert.ok(!queue(input(stop)).some((i) => i.module === "tests"), "something applies: no tests today");
  const skipped = { ...s, ...markNoAnswer(s.sr, s.flow, item("ready"), "skipped", NOW) };
  assert.ok(!queue(input(skipped)).some((i) => i.module === "tests"), "skipping the check skips the tests");
});

test("answers: one result per test, this month; skipping a test removes it; Start over clears them all", () => {
  let s = apply(opened(), item("ready"), { ready: "clear" });
  s = apply(s, item("test-push-ups"), { value: "14" });
  s = apply(s, item("test-push-ups"), { value: "16" });
  s = apply(s, item("test-one-leg-stand"), { held: "no" });
  assert.deepEqual(s.sr.tests, [
    { test: "push_ups", value: 16, month: "2026-12" },
    { test: "one_leg_stand", value: 0, month: "2026-12" },
  ]);
  assert.equal(answerText(item("test-push-ups"), s.about, s.sr, s.flow, lib, {}), "16 push-ups · 2026-12");
  assert.equal(answerText(item("ready"), s.about, s.sr, s.flow, lib, {}), "None of these apply today");
  const out = markNoAnswer(s.sr, s.flow, item("test-push-ups"), "skipped", NOW);
  assert.deepEqual(out.sr.tests.map((x) => x.test), ["one_leg_stand"]);
  assert.deepEqual(clearQuestionnaire(s.sr, NOW).tests, []);
  assert.equal(stopRuleMet(input(s)), true, "About you done and a test result: results are open");
});

test("drafts: grip in lb is stored in kg; sit-and-reach short of the toes is negative; out-of-range values say what to add", () => {
  const s = apply(opened(), item("ready"), { ready: "clear" });
  assert.equal(apply(s, item("test-grip"), { value: "132", value_unit: "lb" }).sr.tests[0].value, 59.9);
  assert.equal(apply(s, item("test-sit-and-reach"), { value: "4.5", side: "short" }).sr.tests[0].value, -4.5);
  assert.deepEqual(draftFrom(item("test-sit-and-reach"), apply(s, item("test-sit-and-reach"), { value: "4.5", side: "short" }), lib, NOW_MS), { value: "4.5", side: "short" });
  for (const [id, d] of [
    ["test-push-ups", { value: "12.5" }],
    ["test-push-ups", { value: "61" }],
    ["test-sitting-rising", { value: "7.25" }],
    ["test-sit-and-reach", { value: "4.2", side: "past" }],
    ["test-one-leg-stand", {}],
    ["ready", {}],
  ] as const) {
    const r = applyDraft(item(id), d as Draft, s, { nowMs: NOW_MS, nowIso: NOW, lib, gapMode: false });
    assert.equal(r.ok, false, `${id} ${JSON.stringify(d)}`);
    if (!r.ok) assert.match(r.errors.join(" "), /or skip/);
  }
  assert.ok(microTestValueOk("sitting_rising", 7.5) && !microTestValueOk("sitting_rising", 10.5));
  assert.ok(Object.values(MICRO_TESTS).every((d) => d.min < d.max && d.step > 0));
});

test("on this device only (D-202): tests never become evidence rows, never make a self-report 'non-empty', and parse back", () => {
  const sr: SelfReport = { ...emptySelfReport(NOW), tests: [{ test: "grip", value: 60, month: "2026-12" }] };
  assert.equal(selfReportIsEmpty(sr), true);
  assert.deepEqual(evidenceFromSelfReport(sr, lib, "2026-12"), []);
  const body = manualSourceBody({ version: 1, athlete_id: "00000000-0000-4000-8000-000000000000", about: ADULT, consent: { save: "yes", version: 1, decided_at: NOW }, retired_ids: [], updated_at: NOW } as never, sr, lib, NOW_MS);
  assert.doesNotMatch(JSON.stringify(body), /grip|tests/);
  // Stored before PR C: no `tests` key. A broken entry is dropped; the last result per test wins.
  assert.deepEqual(parseSelfReport({ version: 1, lifts: [], benchmarks: [], levels: [], answers: {}, updated_at: NOW })!.tests, []);
  assert.deepEqual(
    parseSelfReport({ version: 1, lifts: [], benchmarks: [], levels: [], answers: {}, tests: [{ test: "grip", value: 50, month: "2026-11" }, { test: "nope", value: 1, month: "2026-12" }, { test: "grip", value: 55, month: "2026-12" }], updated_at: NOW })!.tests,
    [{ test: "grip", value: 55, month: "2026-12" }]
  );
  // The flow keeps only the readiness outcome; an old flow without it parses as null.
  const old = { version: 1, statuses: {}, gates: {}, opened: [], order: [], updated_at: NOW };
  assert.equal(parseFlow(old)!.readiness, null);
});
