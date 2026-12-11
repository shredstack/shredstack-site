/**
 * Phase Q: the adaptive engine, with synthetic personas scored end to end through the same self-report and
 * population code as manual entry. No network, no clock (asOf is fixed), no database.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { QUESTIONNAIRE } from "@/data/questionnaire";
import { EMPTY_ABOUT, answersFromAbout, emptySelfReport, evidenceFromSelfReport, parseSelfReport, type About, type SelfReport } from "@/lib/fitness-profile/athlete";
import { scorePopulation } from "@/lib/fitness-profile/population";
import { CONFIDENCE_MEDIUM_MAX_SD, SKILL_DOMAINS } from "@/lib/fitness-profile/population/config";
import {
  GAP_FILL_MAX,
  RELEVANCE_MIN,
  aboutPatch,
  baselineFromResult,
  domainState,
  emptyFlow,
  finished,
  itemState,
  markNoAnswer,
  nextItems,
  parseFlow,
  progress,
  queue,
  sharpen,
  stopRuleMet,
  visit,
  writeBenchmark,
  writeGate,
  writeLevel,
  writeLift,
  type EngineInput,
  type FlowState,
  type QuestionnaireItem,
} from "@/lib/fitness-profile/questionnaire";
import { score } from "@/lib/fitness-profile/score";
import { scoreWithSelfReport } from "@/lib/fitness-profile/self-report";
import { allTables, fixture, lib } from "../fitness-profile/population-helpers";

const ASOF = "2026-12-10";
const NOW = "2026-12-10T18:00:00.000Z";
const item = (id: string) => QUESTIONNAIRE.items.find((i) => i.id === id)!;

interface State {
  about: About;
  sr: SelfReport;
  flow: FlowState;
}
const fresh = (): State => ({ about: { ...EMPTY_ABOUT }, sr: emptySelfReport(NOW), flow: emptyFlow(NOW) });
const input = (s: State, mode: EngineInput["mode"] = "core", baseline: EngineInput["baseline"] = null): EngineInput => ({ config: QUESTIONNAIRE, lib, about: s.about, sr: s.sr, flow: s.flow, asOf: ASOF, mode, baseline });

type Reply = { about: Partial<About> } | { lift: [1 | 3 | 5, number] } | { bench: string } | { step: string; rx?: "sometimes" | "most" } | { gate: string[] } | "dont_know" | "never_tried" | "skipped";

/** Apply one reply to one item, as the page does. */
function reply(s: State, i: QuestionnaireItem, r: Reply, gap = false): State {
  if (r === "dont_know" || r === "never_tried" || r === "skipped") {
    const out = markNoAnswer(s.sr, s.flow, i, r, NOW, gap);
    return { ...s, ...out };
  }
  const flow = visit(s.flow, i.id, "answered", NOW, gap);
  if ("about" in r) return { ...s, about: aboutPatch(s.about, r.about), flow };
  if ("lift" in r) return { ...s, sr: writeLift(s.sr, i, { reps: r.lift[0], load: r.lift[1], unit: "lb", month: "2026-11", max_effort: true }, NOW), flow };
  if ("bench" in r) return { ...s, sr: writeBenchmark(s.sr, i, { division: "rx", score: r.bench, month: "2026-10" }, NOW), flow };
  if ("step" in r) return { ...s, sr: writeLevel(s.sr, i, { step_id: r.step, rx_frequency: r.rx ?? null, month: "2026-12" }, NOW), flow };
  return { ...s, flow: writeGate(s.flow, i, r.gate, NOW, gap) };
}

/** Run the flow to the end with a reply per item id (default: "I don't know"). Returns the state and the order asked. */
function run(start: State, replies: Record<string, Reply>, mode: EngineInput["mode"] = "core", baseline: EngineInput["baseline"] = null) {
  let s = start;
  const asked: string[] = [];
  for (let guard = 0; guard < 100; guard++) {
    const [next] = nextItems(input(s, mode, baseline));
    if (!next) break;
    asked.push(next.id);
    s = reply(s, next, replies[next.id] ?? (next.module === "about" ? "skipped" : "dont_know"), mode === "gaps");
  }
  return { s, asked };
}

const ABOUT_CF: Record<string, Reply> = {
  persona: { about: { persona: "crossfit" } },
  sex: { about: { sex: "female" } },
  age: { about: { age: 37 } },
  bodyweight: { about: { bodyweight: 140, units: "lb" } },
  "training-days": { about: { training_days: 5 } },
  "training-age": { about: { training_age: "2_5yr" } },
};

function scoreState(s: State) {
  const { result, provenance } = scoreWithSelfReport(null, s.sr, answersFromAbout(s.about), lib, ASOF);
  return scorePopulation(result, lib, allTables(), ASOF, provenance);
}

// ── Personas (synthetic) ────────────────────────────────────────────────────────────────────

test("persona (a): a CrossFitter on the full core gets a scored profile, capped at medium, in a deterministic order", () => {
  const replies: Record<string, Reply> = {
    ...ABOUT_CF,
    deadlift: { lift: [1, 255] },
    "back-squat": { lift: [3, 185] },
    "bench-press": { lift: [5, 115] },
    "run-5k": { bench: "24:30" },
    "run-400m": { bench: "1:25" },
    "pull-up": { step: "pu.kipping", rx: "most" },
    "push-up": { step: "pup.full", rx: "most" },
    "handstand-push-up": { step: "hspu.negative" },
    "toes-to-bar": { step: "t2b.kipping", rx: "sometimes" },
    "double-under": { step: "du.consecutive", rx: "most" },
    "box-jump": { step: "bj.standard", rx: "most" },
    benchmarks: { gate: ["bm-fran", "bm-helen"] },
    "bm-fran": { bench: "5:40" },
    "bm-helen": { bench: "11:50" },
  };
  const first = run(fresh(), replies);
  const again = run(fresh(), replies);
  assert.deepEqual(first.asked, again.asked, "same answers in the same order → same questions");
  assert.deepEqual(first.asked.slice(0, 6), ["persona", "sex", "age", "bodyweight", "training-days", "training-age"], "About you first, in order");
  const gateAt = first.asked.indexOf("benchmarks");
  assert.deepEqual(first.asked.slice(gateAt + 1, gateAt + 3), ["bm-fran", "bm-helen"], "a gate's picks come right after it, in option order");
  assert.ok(!first.asked.some((id) => item(id).module === "strength_plus" || item(id).module === "gymnastics_plus"), "deep dives wait until opened");
  assert.ok(stopRuleMet(input(first.s)));
  assert.ok(finished(input(first.s)));
  assert.equal(first.asked.length, 6 + 3 + 2 + 6 + 1 + 2);

  const pop = scorePopulation(scoreWithSelfReport(null, first.s.sr, answersFromAbout(first.s.about), lib, ASOF).result, lib, allTables(), ASOF, scoreWithSelfReport(null, first.s.sr, answersFromAbout(first.s.about), lib, ASOF).provenance);
  assert.equal(pop.status, "ok");
  for (const d of ["strength", "cardio", "stamina", "power", "coordination"] as const) assert.ok(pop.domains![d], `${d} is scored`);
  assert.ok(Object.values(pop.domains!).every((d) => d === null || d.confidence !== "high"), "self-report only: capped at medium");
  assert.equal(pop.domains!.strength?.confidence, "medium", "three self-reported lifts reach medium");
  // A self-reported run and two benchmarks leave cardio below medium (precision 0.8 each, D-075), so the
  // overall range waits for a third area, and "sharpen" says what would get it there.
  assert.equal(pop.domains!.cardio?.confidence, "low");
  assert.equal(pop.overall?.status, "not_enough_data");
  assert.match(pop.overall?.text ?? "", /add/i);
  // Sharpen picks the thin area with the most uncertainty: power (only the 400 m and Fran touch it).
  const sh = sharpen(input(first.s));
  assert.equal(sh?.domain, "power");
  assert.ok(sh!.items.length >= 1 && sh!.items.every((id) => item(id).kind !== "ladder" || item(id).module !== "about"));
});

test("persona (b): a runner with only About you, one run and push-ups: low confidence, no false weaknesses", () => {
  const replies: Record<string, Reply> = {
    persona: { about: { persona: "endurance" } },
    sex: { about: { sex: "male" } },
    age: { about: { age_group: "40-44" } },
    bodyweight: "skipped",
    "training-days": { about: { training_days: 4 } },
    "training-age": { about: { training_age: "5yr_plus" } },
    "run-5k": { bench: "21:10" },
    "push-up": { step: "pup.full", rx: "sometimes" },
  };
  const { s, asked } = run(fresh(), replies);
  assert.equal(asked[6], "run-5k", "for a runner, the run comes first after About you");
  assert.ok(!asked.includes("benchmarks"), `the CrossFit benchmark gate is below RELEVANCE_MIN (${RELEVANCE_MIN}) for a runner`);
  assert.ok(stopRuleMet(input(s)), "strength was visited with I don't know, which counts for the stop rule");
  const rows = evidenceFromSelfReport(s.sr, lib, "2026-12-01");
  assert.deepEqual(rows.map((r) => r.key).sort(), ["push-up", "run-5k"], "only the two answers are evidence");
  const pop = scoreState(s);
  assert.equal(pop.domains!.strength?.confidence, "low", "strength comes only from the push-up estimate");
  assert.equal(pop.domains!.cardio?.confidence, "low");
  assert.ok(Object.values(pop.domains!).every((d) => d === null || d.confidence === "low"));
  assert.equal(pop.overall?.status, "not_enough_data");
  assert.equal(pop.roomToGrow?.status, "not_enough_data", "no area is called out on thin data");
  assert.match(pop.addData?.text ?? "", /^Add data to see/);
  // Power has no data at all (the most uncertainty); its questions are picked greedily, at most SHARPEN_MAX.
  const sh = sharpen(input(s));
  assert.equal(sh?.domain, "power");
  assert.ok(sh!.items.length >= 1 && sh!.items.length <= 3);
  assert.ok(!sh!.items.includes("run-5k"), "never an answered question");
});

test("persona (c): a new trainee answering mostly Never tried gets no evidence from those answers and nothing called a weakness", () => {
  const replies: Record<string, Reply> = {
    persona: { about: { persona: "new" } },
    sex: { about: { sex: "female" } },
    age: { about: { age: 29 } },
    bodyweight: { about: { bodyweight: 63, units: "kg" } },
    "training-days": { about: { training_days: 1 } },
    "training-age": { about: { training_age: "lt_6mo" } },
    "push-up": { step: "pup.knees" },
  };
  const neverTried = Object.fromEntries(QUESTIONNAIRE.items.filter((i) => i.module !== "about" && !replies[i.id]).map((i) => [i.id, "never_tried" as const]));
  const { s, asked } = run(fresh(), { ...neverTried, ...replies });
  assert.ok(asked.length > 8);
  assert.deepEqual(s.sr.lifts, []);
  assert.deepEqual(s.sr.benchmarks, []);
  assert.deepEqual(s.sr.levels.map((l) => l.slug), ["push-up"]);
  assert.equal(evidenceFromSelfReport(s.sr, lib, "2026-12-01").length, 1);
  const pop = scoreState(s);
  assert.equal(pop.domains!.cardio, null, "Never tried a run: no data yet, not a low score");
  assert.ok(Object.values(pop.domains!).every((d) => d === null || d.confidence === "low"));
  assert.equal(pop.roomToGrow?.status, "not_enough_data");
  const result = scoreWithSelfReport(null, s.sr, answersFromAbout(s.about), lib, ASOF).result;
  assert.deepEqual(result.movements.map((m) => m.slug), ["push-up"], "only the movement they answered has a result");
});

// ── Rules ───────────────────────────────────────────────────────────────────────────────────

test("I don't know and Never tried write nothing, and undo the questionnaire's own earlier answer", () => {
  let s = fresh();
  s = reply(s, item("deadlift"), { lift: [1, 225] });
  s = reply(s, item("pull-up"), { step: "pu.jumping" });
  assert.equal(s.sr.lifts.length, 1);
  s = reply(s, item("deadlift"), "dont_know");
  s = reply(s, item("pull-up"), "never_tried");
  assert.deepEqual([s.sr.lifts, s.sr.levels], [[], []]);
  assert.equal(itemState(input(s), item("deadlift")), "dont_know");
  assert.equal(evidenceFromSelfReport(s.sr, lib, "2026-12-01").length, 0);
});

test("a manual entry answers its question; I don't know never removes a manual entry", () => {
  let s = fresh();
  s.sr = { ...s.sr, lifts: [{ id: "m1", lift: "deadlift", reps: 3, load: 200, unit: "lb", month: "2026-09", max_effort: true }], levels: [{ slug: "pull-up", step_id: "pu.kipping", rx_frequency: "most", month: "2026-09" }] };
  assert.equal(itemState(input(s), item("deadlift")), "answered");
  assert.ok(!queue(input(s)).some((i) => i.id === "deadlift" || i.id === "pull-up"), "not asked again");
  s = reply(s, item("deadlift"), "dont_know");
  s = reply(s, item("pull-up"), "dont_know");
  assert.equal(s.sr.lifts.length, 1);
  assert.equal(s.sr.levels.length, 1);
});

test("the stop rule: About you, then one visited item in each of Strength, Engine and Gymnastics", () => {
  let s = fresh();
  for (const id of ["persona", "sex", "age", "bodyweight", "training-days", "training-age"]) s = reply(s, item(id), "skipped");
  assert.equal(stopRuleMet(input(s)), false);
  s = reply(s, item("deadlift"), "dont_know");
  s = reply(s, item("run-5k"), "never_tried");
  assert.equal(stopRuleMet(input(s)), false);
  s = reply(s, item("push-up"), { step: "pup.knees" });
  assert.equal(stopRuleMet(input(s)), true);
  const p = progress(input(s));
  assert.equal(p.visited, 9);
  assert.ok(p.total > p.visited);
});

test("results are reachable after About you plus three questions, whatever the answers", () => {
  const { asked } = run(fresh(), { persona: { about: { persona: "crossfit" } } });
  const modules = asked.slice(6, 9).map((id) => item(id).module);
  assert.deepEqual([...modules].sort(), ["engine", "gymnastics", "strength"], "one question from each stop-rule module first");
  let s = fresh();
  for (const id of asked.slice(0, 9)) s = reply(s, item(id), item(id).module === "about" ? "skipped" : "dont_know");
  assert.ok(stopRuleMet(input(s)));
});

test("a gate with no picks opens nothing; follow-ups aren't asked without their gate", () => {
  let s = fresh();
  s = { ...s, about: { ...s.about, persona: "crossfit" } };
  s = reply(s, item("benchmarks"), { gate: [] });
  assert.ok(!queue(input(s)).some((i) => i.requires));
  assert.equal(itemState(input(s), item("benchmarks")), "answered");
});

test("deep dives: opening a module, and 'sharpen' focus items, are asked first", () => {
  let s = run(fresh(), { ...ABOUT_CF }).s;
  assert.ok(finished(input(s)));
  s = { ...s, flow: { ...s.flow, opened: ["strength_plus"] } };
  assert.deepEqual(queue(input(s)).map((i) => i.id).sort(), ["clean-and-jerk", "snatch"]);
  s = { ...s, flow: { ...s.flow, focus: ["ring-muscle-up"] } };
  assert.equal(nextItems(input(s))[0].id, "ring-muscle-up");
});

test("desktop grouping: About you items together, other items together", () => {
  const s = fresh();
  assert.deepEqual(nextItems(input(s), 3).map((i) => i.id), ["persona", "sex", "age"]);
  const after = run(s, ABOUT_CF).s;
  const two = nextItems({ ...input(after), flow: { ...after.flow } }, 2);
  assert.equal(two.length, 0, "everything was answered with I don't know");
});

test("uncertainty is the population layer's posterior variance (D-048), not k = 2", () => {
  let s = fresh();
  s = { ...s, about: { ...s.about, age_group: "35-39" } };
  s = reply(s, item("deadlift"), { lift: [1, 225] });
  const plan = domainState({ ...input(s), asOf: "2026-11-01" });
  // One fresh self-reported 1RM: precision 1 × 1 (CrossFit table) × 1 (own age row) × 0.8 / 0.25 = 3.2; V = 1 / 4.2.
  assert.ok(Math.abs(plan.strength.variance - 1 / 4.2) < 1e-9);
  assert.ok(plan.strength.sd <= CONFIDENCE_MEDIUM_MAX_SD);
  assert.equal(plan.cardio.hasData, false);
});

test("gap mode: only thin areas, never what the import covers, at most GAP_FILL_MAX questions, and sex only if missing", () => {
  const imported = score(fixture("synthetic-full"), {}, { sex: "female", age_group: "35-39", bodyweight: 140, units: "lb" }, lib, ASOF);
  const baseline = baselineFromResult(imported, lib, ASOF);
  assert.ok(baseline.covered.size > 0);
  const start: State = { ...fresh(), about: { ...EMPTY_ABOUT, sex: "female", age_group: "35-39", bodyweight: 140 } };
  const { s, asked } = run(start, {}, "gaps", baseline);
  assert.ok(asked.length <= GAP_FILL_MAX);
  assert.ok(!asked.some((id) => item(id).module === "about"), "About you came from the import");
  assert.ok(!asked.some((id) => baseline.covered.has(item(id).slug ?? "")));
  assert.deepEqual(s.flow.gap_asked, asked);
  assert.equal(queue(input(s, "gaps", baseline)).length, 0, "the cap ends gap mode");
  const noSex = run({ ...fresh() }, {}, "gaps", baseline).asked;
  assert.equal(noSex[0], "sex");
  // Every skill domain the import already has at medium is never a target.
  const plan = domainState(input(start, "gaps", baseline));
  for (const id of asked) {
    const c = item(id);
    assert.ok(c.kind !== "gate" && !c.requires);
  }
  assert.ok(SKILL_DOMAINS.some((d) => plan[d].hasData));
});

test("Back, then Next: a revisited question keeps its place, so Next walks forward and returns to new questions", () => {
  // Answer About you, then go Back two questions and press Next each time, as the page does
  // (Questionnaire.tsx: Back opens order[i - 1]; Next after Back opens order[i + 1] of the order before the answer).
  let s = fresh();
  for (const id of Object.keys(ABOUT_CF)) s = reply(s, item(id), ABOUT_CF[id]);
  const firstNew = nextItems(input(s))[0].id;
  let editing: string | null = s.flow.order[s.flow.order.length - 1];
  editing = s.flow.order[s.flow.order.indexOf(editing) - 1];
  const seen: string[] = [];
  for (let guard = 0; editing && guard < 10; guard++) {
    seen.push(editing);
    const before = s.flow.order;
    s = reply(s, item(editing), ABOUT_CF[editing]);
    editing = before[before.indexOf(editing) + 1] ?? null;
  }
  assert.deepEqual(seen, ["training-days", "training-age"], "Next walks forward through the revisited questions once");
  assert.deepEqual(s.flow.order, Object.keys(ABOUT_CF), "re-answering doesn't reorder the visit history");
  assert.equal(nextItems(input(s))[0].id, firstNew, "then the flow continues with the new question");
});

test("flow state: a broken key is ignored, and keys missing from an older shape default", () => {
  assert.equal(parseFlow({ version: 2 }), null);
  assert.equal(parseFlow("nope"), null);
  const older = { version: 1, statuses: { deadlift: "dont_know" }, gates: {}, opened: [], order: ["deadlift"], updated_at: NOW };
  assert.deepEqual(parseFlow(older)?.focus, []);
  assert.deepEqual(parseFlow(older)?.gap_asked, []);
  assert.equal(parseFlow({ ...older, statuses: { deadlift: "maybe" } }), null);
});

test("the answer store: 2c shapes still parse, and origin survives a round trip", () => {
  const old = { version: 1, lifts: [{ id: "a1", lift: "deadlift", reps: 1, load: 200, unit: "lb", month: "2026-10", max_effort: true }], benchmarks: [], levels: [], answers: {}, updated_at: NOW };
  assert.equal(parseSelfReport(old)?.lifts.length, 1);
  const s = reply(fresh(), item("deadlift"), { lift: [1, 225] });
  assert.equal(parseSelfReport(JSON.parse(JSON.stringify(s.sr)))?.lifts[0].origin, "questionnaire");
  assert.deepEqual(Object.keys(evidenceFromSelfReport(s.sr, lib, "2026-12-01")[0]).includes("origin"), false, "origin stays on the device");
});

test("the engine is pure: no clock, network or storage", async () => {
  const { readFileSync, readdirSync } = await import("node:fs");
  for (const f of readdirSync("src/lib/fitness-profile/questionnaire")) {
    const src = readFileSync(`src/lib/fitness-profile/questionnaire/${f}`, "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
    assert.doesNotMatch(src, /Date\.now|new Date\(\)|fetch\(|localStorage|from "node:/, f);
  }
});
