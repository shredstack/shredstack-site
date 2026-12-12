/**
 * The HUNT non-exercise VO2max estimate (Phase 5 PR B-2, D-190 to D-198, D-206): the hand-worked goldens G1 to G7
 * (plans/phase-5-fitness-level.md#test-plan), the activity index, required inputs, the status order, placement on
 * Mandsager's row with PR A's helpers, under 18, and that a run always wins. Synthetic people only.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { emptyHealthStore, type HealthAnswers } from "@/lib/fitness-profile/health";
import { HUNT_BMI, HUNT_DAYS_TO_FREQUENCY, HUNT_PA, HUNT_WAIST } from "@/lib/fitness-profile/health/config";
import * as T from "@/lib/fitness-profile/health/copy";
import { everyoneFromAnswers, huntInputs, huntPaIndex, huntSd, huntTablesNeeded, huntVo2, rhrFill, type HuntAbout, type HuntInputs } from "@/lib/fitness-profile/health/hunt";
import { scorePopulation, type ReferenceTables } from "@/lib/fitness-profile/population";
import * as C from "@/lib/fitness-profile/population/config";
import * as P from "@/lib/fitness-profile/population/copy";
import { bandFor, placeOnRow, rangeOf } from "@/lib/fitness-profile/population/everyone";
import { score, type AthleteAnswers } from "@/lib/fitness-profile/score";
import { healthBody } from "@/components/tools/fitness-test/health/health-client";
import { answers } from "./health-helpers";
import { allTables, ASOF, bench, committedTable, lib, lift, profileWith } from "./population-helpers";

const RHR = committedTable("nhanes-rhr");
const MANDSAGER = committedTable("mandsager-2018-crf");
const near = (a: number, b: number, tol = 0.005, msg?: string) => assert.ok(Math.abs(a - b) <= tol, msg ?? `${a} ≠ ${b}`);

const man = (age: number | null, age_group: string | null = null, bodyweight: number | null = null, units: "lb" | "kg" = "kg"): HuntAbout => ({ sex: "male", age, age_group, bodyweight, units });
const woman = (age: number | null, age_group: string | null = null, bodyweight: number | null = null, units: "lb" | "kg" = "kg"): HuntAbout => ({ sex: "female", age, age_group, bodyweight, units });
const cm = (value: number) => ({ value, unit: "cm" as const });

function inputsOf(a: HealthAnswers, about: HuntAbout): HuntInputs {
  const r = huntInputs(a, about);
  assert.equal(r.status, "ok", JSON.stringify(r));
  return (r as { inputs: HuntInputs }).inputs;
}
const rowOf = (sex: "female" | "male", age_group: string) => RHR.rows.find((r) => r.sex === sex && r.age_group === age_group)!;
const q = (sex: "female" | "male", age_group: string, p: number) => rowOf(sex, age_group).q.find(([x]) => x === p)![1];

// ── Goldens (hand-worked from the equations; asserted to 0.01) ───────────────────────────────────────────────────

test("G1: man, 40, waist 90 cm, RHR 60, 2–3 days, hard, 45 min → PA 15, 49.31 (14.09 METs), SD 5.70", () => {
  const i = inputsOf(answers({ waist: cm(90), resting_hr: 60, exercise_days: 3, exercise_minutes: 45, exercise_intensity: "hard" }), man(40));
  assert.equal(i.pa, 15);
  assert.equal(i.model, "waist");
  // 100.27 − 0.296·40 + 0.226·15 − 0.369·90 − 0.155·60 = 100.27 − 11.84 + 3.39 − 33.21 − 9.30
  near(huntVo2(i, 60), 49.31);
  near(huntVo2(i, 60) / C.ML_KG_MIN_PER_MET, 14.09);
  near(huntSd(i, 0), 5.7);
});

test("G2: woman, 35, waist 75 cm, RHR 58, 6 days, near exhaustion, 75 min → PA 45, 48.964, SD 5.14, top-of-scale note", () => {
  const i = inputsOf(answers({ waist: cm(75), resting_hr: 58, exercise_days: 6, exercise_minutes: 75, exercise_intensity: "max" }), woman(35));
  assert.equal(i.pa, 45);
  assert.equal(i.pa, HUNT_PA.max);
  // 74.736 − 8.645 + 8.91 − 19.425 − 6.612
  near(huntVo2(i, 58), 48.964);
  near(huntSd(i, 0), 5.14);
  const c = everyoneFromAnswers(noRun("female"), answers({ waist: cm(75), resting_hr: 58, exercise_days: 6, exercise_minutes: 75, exercise_intensity: "max" }), woman(35), allTables(), RHR)!;
  assert.ok(c.notes.includes(T.HUNT_TOP_OF_SCALE_NOTE));
});

test("G3: woman, 52, waist 82 cm, RHR 70, 3 days, easy, 40 min → PA 0, 32.674, SD 5.14", () => {
  const i = inputsOf(answers({ waist: cm(82), resting_hr: 70, exercise_days: 3, exercise_minutes: 40, exercise_intensity: "easy" }), woman(52));
  assert.equal(i.pa, 0);
  // 74.736 − 12.844 + 0 − 21.238 − 7.98
  near(huntVo2(i, 70), 32.674);
  near(huntSd(i, 0), 5.14);
});

test("G4: man, 45, no waist, 180 cm, 85 kg (BMI 26.2346), RHR 55, 3 days, max, 60 min → BMI model 51.383, SD 5.8, BMI note", () => {
  const a = answers({ waist: "unknown", height: cm(180), resting_hr: 55, exercise_days: 3, exercise_minutes: 60, exercise_intensity: "max" });
  const i = inputsOf(a, man(45, null, 85));
  assert.equal(i.model, "bmi");
  assert.equal(i.pa, 30);
  near(i.body, 26.2346, 0.0001);
  // 92.05 − 14.715 + 7.71 − 24.4769 − 9.185
  near(huntVo2(i, 55), 51.383);
  near(huntSd(i, 0), 5.8);
  // The same bodyweight in pounds gives the same BMI.
  near(inputsOf(a, man(45, null, 85 * 2.20462262, "lb")).body, 26.2346, 0.0001);
  const c = everyoneFromAnswers(noRun("male"), a, man(45, null, 85), allTables(), RHR)!;
  assert.ok(c.notes.includes(T.HUNT_BMI_NOTE));
  assert.match(c.estimateText!, /height and weight/);
});

test("G5: woman, 30, waist 72 cm, RHR 'I don't know', 2 days, hard, 30 min → RHR from the committed women 20–39 median; 43.212, SD 5.31", () => {
  const a = answers({ waist: cm(72), resting_hr: "unknown", exercise_days: 2, exercise_minutes: 30, exercise_intensity: "hard" });
  const i = inputsOf(a, woman(30));
  assert.equal(i.rhr, null);
  assert.equal(i.pa, 15);
  const [median, p25, p75] = [q("female", "20-39", 50), q("female", "20-39", 25), q("female", "20-39", 75)];
  const fill = rhrFill(rowOf("female", "20-39"))!;
  assert.equal(fill.median, median);
  near(fill.sd, (p75 - p25) / 1.349, 1e-9);
  // By hand, from the table's own values (74, 66, 82 in table version 2026.12):
  const hand = HUNT_WAIST.female.intercept + HUNT_WAIST.female.age * 30 + HUNT_WAIST.female.pa * 15 + HUNT_WAIST.female.body * 72 + HUNT_WAIST.female.rhr * median;
  near(huntVo2(i, fill.median), hand, 1e-9);
  near(huntSd(i, fill.sd), Math.sqrt(5.14 ** 2 + (0.114 * ((p75 - p25) / 1.349)) ** 2), 1e-9);
  if (RHR.version === "2026.12") {
    near(huntVo2(i, fill.median), 43.212);
    near(huntSd(i, fill.sd), 5.31);
  }
  const c = everyoneFromAnswers(noRun("female"), a, woman(30), allTables(), RHR)!;
  assert.equal(c.status, "ok");
  assert.equal(c.rhrFilled, true);
  assert.ok(c.notes.includes(T.huntTypicalRhrNote("female", "20-39", 0.114 * fill.sd)));
  assert.match(c.estimateText!, /a typical resting heart rate/);
});

test("G6: as G1 with only the age group 35–39 → age 37.5; 50.05, SD 5.72", () => {
  const i = inputsOf(answers({ waist: cm(90), resting_hr: 60, exercise_days: 3, exercise_minutes: 45, exercise_intensity: "hard" }), man(null, "35-39"));
  assert.equal(i.age, 37.5);
  near(i.ageSd, 5 / Math.sqrt(12), 1e-12);
  near(huntVo2(i, 60), 50.05);
  near(huntSd(i, 0), 5.72);
});

test("G7: as G1 with 4 days → frequency 2.5, PA 18.75; 50.1575, SD 5.72", () => {
  const i = inputsOf(answers({ waist: cm(90), resting_hr: 60, exercise_days: 4, exercise_minutes: 45, exercise_intensity: "hard" }), man(40));
  assert.equal(i.pa, 18.75);
  near(i.paSd, (5 * 1.5) / Math.sqrt(12), 1e-12);
  near(huntVo2(i, 60), 50.1575);
  near(huntSd(i, 0), 5.72);
});

test("the constants: coefficients, SEE and R² as the plan restates them, labelled not verified in the paper", () => {
  assert.deepEqual(HUNT_WAIST.male, { intercept: 100.27, age: -0.296, pa: 0.226, body: -0.369, rhr: -0.155, see: 5.7, r2: 0.61 });
  assert.deepEqual(HUNT_WAIST.female, { intercept: 74.736, age: -0.247, pa: 0.198, body: -0.259, rhr: -0.114, see: 5.14, r2: 0.56 });
  assert.deepEqual(HUNT_BMI.male, { intercept: 92.05, age: -0.327, pa: 0.257, body: -0.933, rhr: -0.167, see: 5.8, r2: 0.59 });
  assert.deepEqual(HUNT_BMI.female, { intercept: 70.77, age: -0.244, pa: 0.213, body: -0.749, rhr: -0.107, see: 5.1, r2: 0.57 });
  for (const m of [HUNT_WAIST, HUNT_BMI]) {
    assert.equal(m.source.verifiedInPaper, false, "flip only after reading the paper itself");
    assert.match(m.source.url, /^https:\/\/doi\.org\//);
    assert.ok(m.source.restatedIn.length >= 2);
  }
  assert.equal(HUNT_PA.source.verifiedInPaper, false);
});

// ── The activity index (D-192) ───────────────────────────────────────────────────────────────────────────────

test("the index: every day count × intensity × the 29/30-minute boundary; days 0 gives 0 without the other two", () => {
  const freq: Record<number, number> = { 0: 0, 1: 1, 2: 2, 3: 2, 4: 2.5, 5: 2.5, 6: 3, 7: 3 };
  const intensity = { easy: 0, hard: 5, max: 10 } as const;
  for (let days = 0; days <= 7; days++) {
    assert.equal(HUNT_DAYS_TO_FREQUENCY[days].score, freq[days]);
    for (const [k, i] of Object.entries(intensity))
      for (const [minutes, d] of [
        [29, 1],
        [30, 1.5],
      ] as const) {
        const r = huntPaIndex({ exercise_days: days, exercise_minutes: minutes, exercise_intensity: k as keyof typeof intensity });
        assert.equal(r.status, "ok");
        assert.equal((r as { pa: number }).pa, days === 0 ? 0 : freq[days] * i * d, `${days} days, ${k}, ${minutes} min`);
        const spread = days === 4 || days === 5 ? (i * d) / Math.sqrt(12) : 0;
        near((r as { paSd: number }).paSd, days === 0 ? 0 : spread, 1e-12);
      }
  }
  assert.deepEqual(huntPaIndex({ exercise_days: 0, exercise_minutes: null, exercise_intensity: null }), { status: "ok", pa: 0, paSd: 0 });
  assert.deepEqual(huntPaIndex({ exercise_days: 0, exercise_minutes: "unknown", exercise_intensity: "unknown" }), { status: "ok", pa: 0, paSd: 0 });
  assert.deepEqual(huntPaIndex({ exercise_days: 7, exercise_minutes: 300, exercise_intensity: "max" }), { status: "ok", pa: HUNT_PA.max, paSd: 0 });
});

// ── Required inputs (D-191) ──────────────────────────────────────────────────────────────────────────────────

const COMPLETE = { waist: cm(80), resting_hr: 60, exercise_days: 3, exercise_minutes: 45, exercise_intensity: "hard" as const };

test("required inputs: each missing or 'I don't know' lists exactly what's missing; nothing about activity or body size is guessed", () => {
  const miss = (over: Partial<HealthAnswers>, about: HuntAbout = woman(40, null, 60)) => {
    const r = huntInputs(answers({ ...COMPLETE, ...over }), about);
    return r.status === "incomplete" ? r.missing : r.status;
  };
  assert.deepEqual(miss({ exercise_days: null }), ["exercise_days", "exercise_minutes", "exercise_intensity"]);
  assert.deepEqual(miss({ exercise_days: "unknown" }), ["exercise_days", "exercise_minutes", "exercise_intensity"]);
  assert.deepEqual(miss({ exercise_minutes: "unknown" }), ["exercise_minutes"]);
  assert.deepEqual(miss({ exercise_intensity: null }), ["exercise_intensity"]);
  assert.deepEqual(miss({ exercise_minutes: null, exercise_intensity: "unknown" }), ["exercise_minutes", "exercise_intensity"]);
  // Body size: waist, else height and bodyweight; never a population average.
  assert.deepEqual(miss({ waist: "unknown" }, woman(40, null, null)), ["body"]);
  assert.deepEqual(miss({ waist: null, height: cm(170) }, woman(40, null, null)), ["bodyweight"]);
  assert.deepEqual(miss({ waist: "unknown", height: "unknown" }, woman(40, null, 60)), ["height"]);
  assert.equal(miss({ waist: null, height: cm(170) }, woman(40, null, 60)), "ok");
  // Sex and age stop before anything else.
  assert.equal(miss({}, { sex: null, age: 40, age_group: null, bodyweight: 60, units: "kg" }), "needs_sex");
  assert.equal(miss({}, woman(null, null, 60)), "needs_age");
  // Resting heart rate is optional.
  assert.equal(miss({ resting_hr: null }), "ok");
  assert.equal(miss({ resting_hr: "unknown" }), "ok");
});

test("a waist always uses the waist model, even with height and bodyweight", () => {
  const i = inputsOf(answers({ ...COMPLETE, height: cm(170) }), woman(40, null, 60));
  assert.equal(i.model, "waist");
  assert.equal(i.body, 80);
  assert.equal(inputsOf(answers({ ...COMPLETE, waist: { value: 30, unit: "in" } }), woman(40)).body, 76.2);
});

test("age: exact age is used as is; each age group its midpoint (60+ as 60–70), never u18", () => {
  const mids: Record<string, number> = { "18-34": 26.5, "35-39": 37.5, "40-44": 42.5, "45-49": 47.5, "50-54": 52.5, "55-59": 57.5, "60+": 65 };
  for (const [g, mid] of Object.entries(mids)) assert.equal(inputsOf(answers(COMPLETE), woman(null, g)).age, mid, g);
  near(inputsOf(answers(COMPLETE), woman(null, "18-34")).ageSd, 17 / Math.sqrt(12), 1e-12);
  assert.equal(inputsOf(answers(COMPLETE), woman(44, "40-44")).ageSd, 0);
});

// ── The card: status order, placement, a run wins, under 18 (D-195, D-196) ──────────────────────────────────

const MALE_40: AthleteAnswers = { sex: "male", age_group: "40-44", bodyweight: 180, units: "lb" };
const FEMALE: AthleteAnswers = { sex: "female", age_group: "35-39", bodyweight: 140, units: "lb" };
function popCardio(athlete: AthleteAnswers, benchmarks: Parameters<typeof profileWith>[1] = [], tables: ReferenceTables = allTables(), age: number | null = null) {
  const result = score(profileWith([lift("back-squat", 1, 185)], benchmarks), {}, athlete, lib, ASOF);
  return scorePopulation(result, lib, tables, ASOF, undefined, { age }).everyone.cardio;
}
const noRun = (sex: "female" | "male") => popCardio(sex === "male" ? MALE_40 : FEMALE);
const G1 = answers({ waist: cm(90), resting_hr: 60, exercise_days: 3, exercise_minutes: 45, exercise_intensity: "hard" });

test("a run always wins: with an eligible run the population card is used unchanged, whatever the answers", () => {
  const withRun = popCardio(MALE_40, [bench("run-5k", "22:00")]);
  assert.equal(withRun.status, "ok");
  assert.equal(everyoneFromAnswers(withRun, G1, man(40), allTables(), RHR), null);
  // Loading a run's table, or a run with no sex: still the population card.
  assert.equal(everyoneFromAnswers(popCardio(MALE_40, [bench("run-5k", "22:00")], allTables({ loading: ["mandsager-2018-crf"] })), G1, man(40), allTables(), RHR), null);
  assert.equal(huntTablesNeeded(true, G1, man(40)).mandsager, false);
});

test("G1 on the card: the label from the point estimate and the range from both ends, with PR A's helpers on Mandsager's men 40–49 row", () => {
  const c = everyoneFromAnswers(noRun("male"), G1, man(40), allTables(), RHR)!;
  assert.equal(c.status, "ok");
  assert.equal(c.source, "answers");
  assert.equal(c.skill, null, "never an input to the overall among everyone (D-206)");
  assert.equal(c.run, null);
  assert.deepEqual(c.vo2max, { point: 49.3, low: 43.6, high: 55 });
  assert.equal(c.sd, 5.7);
  const row = MANDSAGER.rows.find((r) => r.sex === "male" && r.age_group === "40-49")!;
  const vo2 = 49.31;
  const M = C.ML_KG_MIN_PER_MET;
  assert.equal(c.comparison!.band, bandFor(row, vo2 / M));
  assert.deepEqual(c.comparison!.range, rangeOf(row, (vo2 - 5.7) / M, (vo2 + 5.7) / M, MANDSAGER.interp));
  assert.equal(c.comparison!.percentile, placeOnRow(row, vo2 / M, MANDSAGER.interp).percentile);
  assert.equal(c.headline, P.everyoneHeadline(c.comparison!.label));
  assert.equal(c.estimateText, "Estimated VO2max about 44–55 mL/kg/min, from your answers (age, waist, resting heart rate, exercise).");
  assert.deepEqual(c.notes, [T.HUNT_ALWAYS_NOTE]);
});

test("placement beyond the table: the clamped wording ('below the 25th', 'above the 97.7th') comes from PR A's copy", () => {
  const unfit = answers({ waist: cm(140), resting_hr: 95, exercise_days: 0 });
  const lo = everyoneFromAnswers(noRun("male"), unfit, man(40), allTables(), RHR)!;
  assert.equal(lo.status, "ok");
  assert.equal(lo.comparison!.range.highEnd, "below_range");
  assert.match(lo.rangeText!, /^Below the 25th percentile/);
  const fit = answers({ waist: cm(62), resting_hr: 40, exercise_days: 7, exercise_minutes: 90, exercise_intensity: "max" });
  const hi = everyoneFromAnswers(noRun("female"), fit, woman(25), allTables(), RHR)!;
  assert.equal(hi.comparison!.range.lowEnd, "above_range");
  assert.match(hi.rangeText!, /^Above the 97\.7th percentile/);
});

test("status order with no run: needs_sex → needs_age → answers incomplete (no_run, naming them) → loading / load_failed → ok", () => {
  const pop = noRun("female");
  assert.equal(pop.status, "no_run");
  const at = (a: HealthAnswers | null, about: HuntAbout, tables = allTables(), rhr: Parameters<typeof everyoneFromAnswers>[4] = RHR) => everyoneFromAnswers(pop, a, about, tables, rhr)!;
  assert.equal(at(answers(COMPLETE), { sex: null, age: null, age_group: null, bodyweight: null, units: "kg" }).status, "needs_sex");
  assert.equal(at(answers(COMPLETE), { sex: null, age: null, age_group: null, bodyweight: null, units: "kg" }).message, P.EVERYONE_NEEDS_SEX);
  assert.equal(at(answers({}), woman(null)).status, "needs_age");
  const inc = at(answers({ ...COMPLETE, exercise_intensity: "unknown" }), woman(40));
  assert.equal(inc.status, "no_run");
  assert.equal(inc.openHealth, true);
  assert.equal(inc.message, "Add a 5 km or 1-mile run time, or add how hard you usually go in Health and habits below for a rough estimate.");
  // No health store at all (never opened): the same message, naming everything.
  assert.equal(at(null, woman(40)).message, T.huntIncomplete(["exercise_days", "exercise_minutes", "exercise_intensity", "body"]));
  assert.equal(at(answers(COMPLETE), woman(40), allTables({ loading: ["mandsager-2018-crf"] })).status, "loading");
  assert.equal(at(answers(COMPLETE), woman(40), allTables({ failed: ["mandsager-2018-crf"] })).status, "load_failed");
  assert.equal(at(answers({ ...COMPLETE, resting_hr: null }), woman(40), allTables(), "loading").status, "loading");
  assert.equal(at(answers({ ...COMPLETE, resting_hr: null }), woman(40), allTables(), "failed").status, "load_failed");
  assert.equal(at(answers({ ...COMPLETE, resting_hr: null }), woman(40), allTables(), "failed").message, T.HUNT_RHR_TABLE_UNAVAILABLE);
  // The RHR table is needed only to fill a missing value.
  assert.equal(at(answers(COMPLETE), woman(40), allTables(), "failed").status, "ok");
  assert.deepEqual(huntTablesNeeded(false, answers(COMPLETE), woman(40)), { mandsager: true, rhr: false });
  assert.deepEqual(huntTablesNeeded(false, answers({ ...COMPLETE, resting_hr: "unknown" }), woman(40)), { mandsager: true, rhr: true });
  assert.deepEqual(huntTablesNeeded(false, answers({ ...COMPLETE, waist: null }), woman(40)), { mandsager: false, rhr: false });
});

test("the age-row note for 18–34 and 60+ is PR A's; no row note for an exact age", () => {
  const c = everyoneFromAnswers(noRun("female"), answers(COMPLETE), woman(null, "18-34"), allTables(), RHR)!;
  assert.ok(c.notes.includes(P.everyoneSpansDecadesNote("female", "20-29", "18-34")));
  assert.ok(!everyoneFromAnswers(noRun("female"), answers(COMPLETE), woman(25), allTables(), RHR)!.notes.some((n) => n.includes("spans")));
});

test("under 18 (exact age or the u18 group): no estimate; the population card stays", () => {
  const u18 = popCardio({ sex: "female", age_group: "u18", bodyweight: 120, units: "lb" });
  assert.equal(u18.status, "under_18");
  assert.equal(everyoneFromAnswers(u18, answers(COMPLETE), woman(null, "u18"), allTables(), RHR), null);
  const at17 = popCardio(FEMALE, [], allTables(), 17);
  assert.equal(at17.status, "under_18");
  assert.equal(everyoneFromAnswers(at17, answers(COMPLETE), woman(17, "35-39"), allTables(), RHR), null);
  assert.equal(huntInputs(answers(COMPLETE), woman(17)).status, "under_18");
});

// ── No leak (D-197) ──────────────────────────────────────────────────────────────────────────────────────────

test("no leak: the saved health payload carries answers and consent only; nothing that saves, builds or counts imports the estimate", () => {
  const body = healthBody({ ...emptyHealthStore(`${ASOF}T00:00:00.000Z`), answers: answers(COMPLETE) });
  assert.deepEqual(Object.keys(body).sort(), ["answers", "health_consent", "model_opt_in"]);
  assert.doesNotMatch(JSON.stringify(body), /vo2|mets|estimate|hunt|percentile/i);
  const dirs = ["src/lib/fitness-profile/athlete", "src/lib/fitness-profile/community", "src/lib/fitness-profile/account", "src/app/api", "src/lib/fitness-profile/population"];
  const files = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(d, e.name)) : /\.tsx?$/.test(e.name) ? [join(d, e.name)] : []));
  const all = [
    ...dirs.flatMap(files),
    "src/lib/fitness-profile/health/handlers.ts",
    "src/lib/fitness-profile/health/route-core.ts",
    "src/lib/fitness-profile/health-store.ts",
    "src/components/tools/fitness-test/health/health-client.ts",
    "src/components/tools/fitness-test/athlete-client.ts",
    "src/components/tools/fitness-test/storage.ts",
    "src/components/SiteAnalytics.tsx",
  ];
  for (const f of all) assert.doesNotMatch(readFileSync(f, "utf8"), /health\/hunt|everyoneFromAnswers|AnswersCardio|huntVo2/, f);
  // The page that shows it never counts or sends it.
  assert.doesNotMatch(readFileSync("src/components/tools/fitness-test/import/ProfileResults.tsx", "utf8"), /countMetric|gtag|track\(/);
});
