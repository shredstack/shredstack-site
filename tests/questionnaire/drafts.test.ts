/** Phase Q: a screen's typed-in values become answers with manual entry's checks; messages say what to add. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { QUESTIONNAIRE } from "@/data/questionnaire";
import { EMPTY_ABOUT, emptySelfReport } from "@/lib/fitness-profile/athlete";
import { bundledLibrary } from "@/lib/fitness-profile/bundled-library";
import { applyDraft, draftFrom, emptyFlow, type AnswerState } from "@/lib/fitness-profile/questionnaire";

const lib = bundledLibrary();
const NOW_MS = Date.UTC(2026, 11, 10, 18);
const NOW = new Date(NOW_MS).toISOString();
const ctx = { nowMs: NOW_MS, nowIso: NOW, lib, gapMode: false };
const item = (id: string) => QUESTIONNAIRE.items.find((i) => i.id === id)!;
const state = (): AnswerState => ({ about: { ...EMPTY_ABOUT }, sr: emptySelfReport(NOW), flow: emptyFlow(NOW) });

test("a lift needs reps, load, a month up to now and the max-effort answer; then it's one questionnaire entry", () => {
  const bad = applyDraft(item("deadlift"), { load: "", month: "2027-01" }, state(), ctx);
  assert.equal(bad.ok, false);
  assert.deepEqual(!bad.ok && bad.errors, ["Pick 1, 3 or 5 reps.", "Add the load in lb.", "Pick a month from 2000 up to this month.", "Say whether it was a max effort."]);
  const ok = applyDraft(item("deadlift"), { reps: "3", load: "225", month: "2026-11", max_effort: "no" }, state(), ctx);
  assert.ok(ok.ok);
  assert.deepEqual(ok.ok && ok.state.sr.lifts, [{ id: "q-deadlift", lift: "deadlift", reps: 3, load: 225, unit: "lb", month: "2026-11", max_effort: false, origin: "questionnaire" }]);
  // Editing replaces the entry, and the draft reads it back.
  const again = applyDraft(item("deadlift"), { reps: "1", load: "245", month: "2026-12", max_effort: "yes" }, ok.ok ? ok.state : state(), ctx);
  assert.equal(again.ok && again.state.sr.lifts.length, 1);
  assert.deepEqual(draftFrom(item("deadlift"), again.ok ? again.state : state(), lib, NOW_MS), { reps: "1", load: "245", month: "2026-12", max_effort: "yes" });
});

test("a run is Rx by definition and takes mm:ss; a named benchmark asks Rx or Scaled", () => {
  const run = applyDraft(item("run-5k"), { min: "24", sec: "05", month: "2026-10" }, state(), ctx);
  assert.ok(run.ok);
  assert.deepEqual(run.ok && run.state.sr.benchmarks[0], { id: "q-run-5k", slug: "run-5k", division: "rx", score: "24:05", month: "2026-10", origin: "questionnaire" });
  assert.deepEqual(applyDraft(item("run-400m"), { min: "1", sec: "75", month: "2026-10" }, state(), ctx), { ok: false, errors: ["Seconds go up to 59."] });
  const fran = applyDraft(item("bm-fran"), { min: "5", sec: "10", month: "2026-10" }, state(), ctx);
  assert.deepEqual(!fran.ok && fran.errors, ["Pick Rx or Scaled."]);
  const fgb = applyDraft(item("bm-fight-gone-bad"), { division: "rx", score: "310", month: "2026-10" }, state(), ctx);
  assert.equal(fgb.ok && fgb.state.sr.benchmarks[0].score, "310");
});

test("a ladder step from the library, with RX frequency only on the RX step; About you answers patch About you", () => {
  assert.equal(applyDraft(item("pull-up"), { step: "rmu.kipping" }, state(), ctx).ok, false, "a step from another ladder is refused");
  const rx = applyDraft(item("pull-up"), { step: "pu.kipping", rx: "most" }, state(), ctx);
  assert.deepEqual(rx.ok && rx.state.sr.levels[0], { slug: "pull-up", step_id: "pu.kipping", rx_frequency: "most", month: "2026-12", origin: "questionnaire" });
  const below = applyDraft(item("pull-up"), { step: "pu.jumping", rx: "most" }, state(), ctx);
  assert.equal(below.ok && below.state.sr.levels[0].rx_frequency, null);
  const age = applyDraft(item("age"), { age: "12", age_group: "" }, state(), ctx);
  assert.equal(age.ok && age.state.about.age_group, "u18", "an exact age sets its group; the under-13 rule is the consent card's, as on every path");
  assert.equal(applyDraft(item("age"), { age: "8" }, state(), ctx).ok, false);
  const days = applyDraft(item("training-days"), { training_days: "9" }, state(), ctx);
  assert.deepEqual(days, { ok: false, errors: ["Add a number of days from 0 to 7, or Skip."] });
  const bw = applyDraft(item("bodyweight"), { bodyweight: "63.5", units: "kg" }, state(), ctx);
  assert.deepEqual(bw.ok && [bw.state.about.bodyweight, bw.state.about.units], [63.5, "kg"]);
});
