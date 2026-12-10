/** The Half 1 scorer (spec §8): MCP parity, every rule, overrides, determinism, and the contribution points. */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import type { FitnessProfile } from "@/lib/contracts/fitness-profile.schema";
import { bundledLibrary } from "@/lib/fitness-profile/bundled-library";
import { validateContribution } from "@/lib/fitness-profile/contribution";
import { currentStep, MODEL_VERSION, score, type AthleteAnswers, type Effective } from "@/lib/fitness-profile/score";
import * as C from "@/lib/fitness-profile/score/config";
import { decayedMedian, pyRound3 } from "@/lib/fitness-profile/score/decay";
import { buildContribution, benchmarkValue, contributionPoints } from "@/lib/fitness-profile/score/points";
import { resolvePrerequisite } from "@/lib/fitness-profile/score/prerequisites";

const lib = bundledLibrary();
const FIXTURES = path.join(process.cwd(), "tests/fixtures/fitness-profile");
const read = (name: string) => JSON.parse(readFileSync(path.join(FIXTURES, name), "utf8"));
const full = (): FitnessProfile => read("synthetic-full.json");
const ASOF = "2026-12-11";
const ATHLETE: AthleteAnswers = { sex: "female", age_group: "35-39", bodyweight: 140, units: "lb" };
const run = (p = full(), overrides: Record<string, string> = {}, athlete = ATHLETE, asOf = ASOF) => score(p, overrides, athlete, lib, asOf);
const mv = (r: ReturnType<typeof run>, slug: string) => r.movements.find((m) => m.slug === slug)!;
const ld = (r: ReturnType<typeof run>, slug: string) => r.loaded.find((m) => m.slug === slug)!;
const exposureId = (p: FitnessProfile, slug: string, i: number) => p.movements.find((m) => m.slug === slug)!.exposures[i].exposure_id;

// ── Parity with the PushPress MCP ─────────────────────────────────────────────────────────────

const parity = read("mcp-parity.json") as {
  library_version: string;
  today: string;
  current_step: { slug: string; exposures: { performed_step: string | null; confidence: string; pr_signal: boolean; excluded: boolean }[]; expected: string | null }[];
  decayed_median: { points: [string, number][]; expected: number | null }[];
};

test("D10 current level matches the MCP's _current_step on every generated case", () => {
  assert.equal(parity.library_version, lib.version);
  let withLevel = 0;
  for (const c of parity.current_step) {
    const usable = c.exposures
      .filter((e) => !e.excluded)
      .map((e) => ({ performed: e.performed_step, confidence: e.confidence, exposure: { pr_signal: e.pr_signal } }) as unknown as Effective);
    const got = currentStep(lib, c.slug, usable)?.id ?? null;
    assert.equal(got, c.expected, `${c.slug} ${JSON.stringify(c.exposures)}`);
    if (got) withLevel++;
  }
  assert.ok(withLevel > 50, "the cases exercise real levels");
});

test("decayed median matches the MCP's _decayed_median, including round-half-even", () => {
  for (const c of parity.decayed_median) {
    assert.equal(decayedMedian(c.points.map(([date, value]) => ({ date, value })), parity.today, C.HALF_LIFE_DAYS_LOADED), c.expected, JSON.stringify(c.points));
  }
  assert.equal(pyRound3(0.0625), 0.062);
  assert.equal(pyRound3(0.1875), 0.188);
  assert.equal(pyRound3(0.8455), 0.846, "0.8455 is just above the tie in binary (Python agrees)");
});

// ── Ladder movements ─────────────────────────────────────────────────────────────────────────

test("D10: ≥2 exposures at or above a step, a plain count (not decayed)", () => {
  const r = run();
  const pu = mv(r, "pull-up");
  assert.equal(pu.currentStep?.id, "pu.kipping");
  assert.equal(pu.currentBy, "count");
  assert.equal(pu.readiness, 100);
  // A year-old pair still counts: recency weights confidence, not the level.
  const rd = mv(r, "ring-dip");
  assert.equal(rd.currentStep?.id, "rd.banded");
  assert.equal(rd.stale, true);
  assert.equal(rd.confidence, "low");
});

test("D10 PR path: one high-confidence PR exposure sets the level, but one result is still 'not enough evidence'", () => {
  const du = mv(run(), "double-under");
  assert.equal(du.currentStep?.id, "du.small-sets");
  assert.equal(du.currentBy, "pr");
  assert.equal(du.usable, 1);
  assert.equal(du.tier, "not_enough_evidence");
  const p = full();
  p.movements.find((m) => m.slug === "double-under")!.exposures[0].confidence = "medium";
  assert.equal(mv(run(p), "double-under").currentStep, null, "a medium-confidence PR doesn't count");
});

test("tiers: RX reliable, Building, Close, Beyond RX, Not started", () => {
  const r = run();
  assert.equal(mv(r, "pull-up").tier, "rx_reliable"); // 4 RX of 7 usable
  assert.equal(mv(r, "ring-muscle-up").tier, "building");
  assert.equal(mv(r, "toes-to-bar").tier, "close");
  // HSPU: the RX result was gym-modified (a close variant, not RX evidence) and the painful one is left out.
  assert.equal(mv(r, "handstand-push-up").tier, "building");
  assert.equal(mv(r, "handstand-push-up").rxCount, 0);

  const p = full();
  const pu = p.movements.find((m) => m.slug === "pull-up")!;
  for (const e of pu.exposures.slice(0, 2)) e.performed_step = "pu.butterfly";
  assert.equal(mv(run(p), "pull-up").tier, "beyond_rx");
  const q = full();
  for (const e of q.movements.find((m) => m.slug === "pull-up")!.exposures) if (e.performed_step) e.performed_step = "pu.hang";
  assert.equal(mv(run(q), "pull-up").tier, "not_started");
});

test("RX sometimes: RX seen but in under half of the usable results", () => {
  const p = full();
  const pu = p.movements.find((m) => m.slug === "pull-up")!;
  pu.exposures[3].performed_step = "pu.band-light";
  pu.exposures[5].performed_step = "pu.band-light";
  const r = mv(run(p), "pull-up");
  assert.equal(r.rxCount, 2);
  assert.equal(r.tier, "rx_sometimes");
});

test("overrides: a picked step counts (high confidence), 'exclude' leaves out, 'include' counts a pain result", () => {
  const p = full();
  const base = run(p);
  assert.equal(base.data.exposures.excluded.needs_review, 2);
  assert.equal(base.data.exposures.excluded.pain, 1);

  const rmuUnknown = exposureId(p, "ring-muscle-up", 2);
  const picked = run(p, { [rmuUnknown]: "rmu.box" });
  assert.equal(mv(picked, "ring-muscle-up").currentStep?.id, "rmu.box");
  assert.equal(mv(picked, "ring-muscle-up").usable, 3);

  const left = run(p, { [exposureId(p, "pull-up", 0)]: "exclude" });
  assert.equal(mv(left, "pull-up").usable, 6);
  assert.equal(left.data.exposures.excluded.left_out, 1);

  const painful = exposureId(p, "handstand-push-up", 2);
  const counted = run(p, { [painful]: "include" });
  assert.equal(mv(counted, "handstand-push-up").currentStep?.id, "hspu.kipping");
  assert.equal(mv(counted, "handstand-push-up").tier, "rx_sometimes");

  assert.equal(mv(run(p, { [rmuUnknown]: "pu.kipping" }), "ring-muscle-up").usable, 2, "a step from another ladder is ignored");

  // exclude_from_competency without pain (skipped in chat, or not reached) counts as left out, not pain.
  const skipped = full();
  const pu = skipped.movements.find((m) => m.slug === "pull-up")!;
  pu.exposures[0] = { ...pu.exposures[0], exclude_from_competency: true, pain_signal: false };
  const s = run(skipped);
  assert.equal(s.data.exposures.excluded.left_out, 1);
  assert.equal(s.data.exposures.excluded.pain, 1);
  assert.deepEqual(run(p).movements, base.movements, "the profile itself is never edited");
});

test("next milestone: the next 1–2 steps plus checkable prerequisites", () => {
  const rmu = mv(run(), "ring-muscle-up");
  assert.deepEqual(rmu.nextMilestone.steps.map((s) => s.id), ["rmu.box", "rmu.jumping"]);
  assert.deepEqual(
    rmu.nextMilestone.prerequisites.map((x) => [x.checks.kind === "step" ? x.checks.stepId : x.checks.lift, x.status]),
    [
      ["pu.kipping", "met"],
      ["rd.full", "not_met"],
    ]
  );
  assert.deepEqual(mv(run(), "pull-up").nextMilestone.prerequisites, [], "no prerequisites once RX");
});

test("prerequisite labels resolve to these library steps (pinned: a library change that moves them shows here)", () => {
  const resolved: Record<string, string> = {};
  for (const [slug, m] of lib.movements)
    for (const p of m.prerequisites) {
      const r = resolvePrerequisite(lib, slug, p.label);
      if (r) resolved[`${slug}: ${p.label.split(" (")[0]}`] = r.kind === "step" ? r.stepId : `lift:${r.lift}`;
    }
  assert.deepEqual(resolved, {
    "double-under: Unbroken single-unders": "du.single",
    "pull-up: Unbroken ring rows": "pu.ring-row-feet-back",
    "pull-up: Banded pull-ups": "pu.band-heavy",
    "ring-muscle-up: Good pull-ups": "pu.kipping",
    "ring-muscle-up: Good dips": "rd.full",
    "toes-to-bar: Unbroken AbMat sit-ups": "t2b.situp",
    "toes-to-bar: Active hang": "pu.hang",
  });
});

test("confidence: high needs ≥3 usable, the newest ≤90 days, and enough decayed weight", () => {
  const r = run();
  assert.equal(mv(r, "pull-up").confidence, "high");
  assert.equal(mv(r, "toes-to-bar").confidence, "medium", "only 2 usable");
  const later = run(full(), {}, ATHLETE, "2027-04-01");
  assert.equal(mv(later, "pull-up").confidence, "medium", "newest result now 121 days old");
});

test("staleness: newest evidence older than 183 days", () => {
  const r = run();
  assert.deepEqual(
    r.data.stale.map((s) => `${s.kind}:${s.key}`).sort(),
    ["lift:back-squat", "lift:front-squat", "movement:ring-dip"]
  );
  assert.equal(r.lifts.find((l) => l.lift === "deadlift")!.stale, false);
});

// ── Loaded movements ─────────────────────────────────────────────────────────────────────────

test("lens B: decayed weighted median with heavy-RX weights (×0.4 scaled, ×1.3 RX) and gym-modified ×0.7", () => {
  const p = full();
  const th = p.movements.find((m) => m.slug === "thruster")!;
  const points = th.exposures.map((e) => ({ date: e.date, value: e.load!.pct_common! }));
  // Without the weighting, the MCP's plain median.
  assert.equal(decayedMedian(points, ASOF, 90), 1);

  // Two results on the same day (equal recency), so only the extra factor decides the median.
  const pair = (a: Partial<FitnessProfile["movements"][0]["exposures"][0]>, b: Partial<FitnessProfile["movements"][0]["exposures"][0]>) => {
    const q = full();
    const t = q.movements.find((m) => m.slug === "thruster")!;
    t.exposures = [
      { ...t.exposures[0], date: "2026-12-01", ...a, load: { ...t.exposures[0].load!, ...(a.load ?? {}) } },
      { ...t.exposures[1], date: "2026-12-01", ...b, load: { ...t.exposures[1].load!, ...(b.load ?? {}) } },
    ];
    return ld(run(q), "thruster").lensB;
  };
  const base = { pct_common: 0.9, heavy_rx: false };
  // Plain: 0.5 and 0.9 weigh the same, so the lower value reaches half the weight first.
  assert.equal(pair({ scaling: "load_scaled", load: { ...th.exposures[0].load!, pct_common: 0.5 } }, { load: { ...th.exposures[1].load!, ...base } }), 0.5);
  // Scaled in a heavy-RX workout counts ×0.4: weak evidence of a gap.
  assert.equal(pair({ scaling: "load_scaled", load: { ...th.exposures[0].load!, pct_common: 0.5, heavy_rx: true } }, { load: { ...th.exposures[1].load!, ...base } }), 0.9);
  // RX-completed heavy workout counts ×1.3: strong evidence of strength.
  assert.equal(pair({ scaling: "rx", load: { ...th.exposures[0].load!, pct_common: 1.3, heavy_rx: false } }, { load: { ...th.exposures[1].load!, ...base } }), 0.9);
  assert.equal(pair({ scaling: "rx", load: { ...th.exposures[0].load!, pct_common: 1.3, heavy_rx: true } }, { load: { ...th.exposures[1].load!, ...base } }), 1.3);
  // A gym-modified workout counts ×0.7 (a close variant).
  assert.equal(pair({ load: { ...th.exposures[0].load!, pct_common: 0.9 } }, { load: { ...th.exposures[1].load!, pct_common: 1.0 } }), 0.9);
  assert.equal(pair({ gym_modified: true, load: { ...th.exposures[0].load!, pct_common: 0.9 } }, { load: { ...th.exposures[1].load!, pct_common: 1.0 } }), 1.0);
  assert.equal(ld(run(), "thruster").heavyRxCount, 1);
});

test("lens B tiers and recomputing common RX from the library once sex is known", () => {
  const r = run();
  assert.equal(ld(r, "thruster").tier, "rx_ready");
  assert.equal(ld(r, "clean").tier, "close");
  const wb = ld(r, "wall-ball");
  assert.equal(wb.recomputed, 1);
  assert.equal(wb.lensB, 1, "14 lb ÷ the library's women's common RX (14)");

  const minimal = read("synthetic-minimal-no-sex.json") as FitnessProfile;
  const unknown = score(minimal, {}, { sex: null, age_group: null, bodyweight: null, units: "kg" }, lib, ASOF);
  assert.equal(unknown.loaded[0].lensB, null);
  assert.equal(unknown.data.warnings.length, 1);
  const known = score(minimal, {}, { sex: "male", age_group: null, bodyweight: null, units: "kg" }, lib, ASOF);
  assert.equal(known.loaded[0].lensB, Number((30 * C.LB_PER_KG / 95).toFixed(3)), "30 kg vs the men's 95 lb thruster");
});

// ── Lifts and lens C ─────────────────────────────────────────────────────────────────────────

test("lifts: best made set, Epley e1RM from ≤5 reps, bodyweight ratio, misses as history only", () => {
  const r = run();
  const bs = r.lifts.find((l) => l.lift === "back-squat")!;
  assert.equal(bs.tested1rmLb, 132);
  assert.equal(bs.e1rmLb!.toFixed(2), (116 * (1 + 5 / 30)).toFixed(2));
  assert.equal(bs.best?.reps, 5);
  assert.equal(bs.history.filter((h) => !h.made).length, 1);
  assert.equal(r.lifts.find((l) => l.lift === "deadlift")!.bodyweightRatio!.toFixed(3), ((190 * 1.1) / 140).toFixed(3));
  const kg = run(full(), {}, { ...ATHLETE, bodyweight: 63.5, units: "kg" });
  assert.equal(kg.lifts.find((l) => l.lift === "deadlift")!.bodyweightRatio!.toFixed(2), ((190 * 1.1) / (63.5 * C.LB_PER_KG)).toFixed(2));
});

test("SEI: the design §6.3 worked example reproduces (synthetic loads at the same ratios)", () => {
  // Design spec §6.3: 5 × 12 back squats at a load that is 78.8% of the tested 1RM, with a newer 5RM on file.
  // Here 104 ÷ 132 (the design's own numbers, scaled ×0.8, so no real loads are committed).
  const c = ld(run(), "back-squat").lensC[0];
  assert.equal(c.maxKind, "tested_1rm");
  assert.equal(c.pctOfMax.toFixed(3), "0.788");
  assert.equal(c.sei?.expectedPct.toFixed(3), "0.714");
  assert.equal(c.sei?.verdict, "above_expected");
  assert.match(c.sei!.message, /max is probably out of date, or your back squat endurance is unusually strong/);
  assert.match(c.sei!.message, /79% of your max for 12-rep sets, where about 71%/);
});

test("SEI below expected, and no verdict when the movement isn't the max lift", () => {
  const p = full();
  p.movements.find((m) => m.slug === "back-squat")!.exposures[0].load!.used = 75;
  const c = ld(run(p), "back-squat").lensC[0];
  assert.equal(c.sei?.verdict, "below_expected");
  assert.match(c.sei!.message, /fades under fatigue/);
  const thrusters = ld(run(), "thruster").lensC;
  assert.ok(thrusters.length > 0);
  assert.ok(thrusters.every((t) => t.sei === null && t.lift === "front-squat"), "thrusters vs the front squat: % only");
  const sets = full();
  sets.movements.find((m) => m.slug === "back-squat")!.exposures[0].load!.sets = [15, 15];
  assert.equal(ld(run(sets), "back-squat").lensC[0].sei, null, "sets over 12 reps");
});

// ── Benchmarks, Open, data, population ───────────────────────────────────────────────────────

test("benchmarks and Open: history lists; only Rx + canonical library benchmarks are eligible for norms", () => {
  const r = run();
  assert.deepEqual(r.benchmarks.filter((b) => b.eligibleForNorms).map((b) => b.slug), ["row-2000m", "fran"]);
  assert.equal(r.benchmarks.find((b) => b.slug === "murph")!.eligibleForNorms, false);
  assert.deepEqual(r.open.map((o) => o.openId), ["26.2", "26.1", "25.3"]);
});

test("data & confidence, and population outputs awaiting reference data", () => {
  const r = run();
  assert.equal(r.modelVersion, MODEL_VERSION);
  assert.equal(r.modelVersion, "2.0.0-alpha.2");
  assert.equal(r.data.exposures.total, 29);
  assert.equal(r.data.exposures.excluded.couldnt_use, 2);
  assert.deepEqual(r.data.couldntUse.map((c) => c.ref), ["zercher-squat", "sled-push", "t2b.flying"]);
  for (const k of ["percentiles", "radar", "overall", "weakestLink"] as const) assert.deepEqual(r.population[k], { status: "awaiting_reference_data" });
});

test("deterministic: same inputs, same output; nothing in score/ reads the clock or does I/O", () => {
  assert.deepEqual(run(), run());
  const dir = path.join(process.cwd(), "src/lib/fitness-profile/score");
  for (const f of readdirSync(dir)) {
    const src = readFileSync(path.join(dir, f), "utf8");
    assert.doesNotMatch(src, /Date\.now|new Date\(\s*\)|performance\.now|Math\.random|from "node:|fetch\(/, f);
  }
});

// ── Community points ─────────────────────────────────────────────────────────────────────────

test("contribution points: derived numbers only, and the server's validator accepts them", () => {
  const r = run();
  const points = contributionPoints(r);
  const kinds = new Set(points.map((p) => p.kind));
  assert.deepEqual([...kinds].sort(), ["benchmark", "lift_e1rm", "load_lens_b", "movement_level", "open_score"]);
  assert.ok(!points.some((p) => p.key === "double-under"), "not-enough-evidence movements aren't contributed");
  assert.ok(points.every((p) => /^\d{4}-\d{2}-01$/.test(p.month)));
  assert.equal(points.find((p) => p.kind === "benchmark" && p.key === "fran" && p.division === "rx")!.value, 432);
  const body = buildContribution(r, "3b241101-e2bb-4255-8caf-4136c566a962")!;
  assert.equal(body.athlete.bodyweight_band, "140-149lb");
  const check = validateContribution(body, lib, Date.UTC(2026, 11, 11));
  assert.ok(check.ok, JSON.stringify(!check.ok && check.issues));
  const text = JSON.stringify(body);
  for (const forbidden of ["synthetic", "workout_id", "excerpt", '"evidence"', "comment", "2026-06-22", "ex_"]) assert.ok(!text.includes(forbidden), forbidden);
  assert.equal(buildContribution(run(full(), {}, { ...ATHLETE, age_group: null }), "3b241101-e2bb-4255-8caf-4136c566a962"), null);
});

test("benchmark values: time → seconds, rounds+reps, plain numbers", () => {
  assert.equal(benchmarkValue("7:12", "time"), 432);
  assert.equal(benchmarkValue("1:02:03", "time"), 3723);
  assert.equal(benchmarkValue("12+5", "rounds_reps"), 12005);
  assert.equal(benchmarkValue("152", "reps"), 152);
  assert.equal(benchmarkValue("garbage", "time"), null);
});
