/**
 * "Among everyone your age" (Phase 5 PR A, D-172, D-173): the Daniels–Gilbert formula, which run is used, the
 * age row, every status, clamping at both ends, and that the block never moves a CrossFitter score. Synthetic
 * profiles only.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { AGE_GROUPS } from "@/lib/fitness-test/config";
import { metricsNeeded, scorePopulation, type ReferenceTables } from "@/lib/fitness-profile/population";
import * as C from "@/lib/fitness-profile/population/config";
import { chooseRun, danielsGilbertVo2max, decadeForAge, everyoneRow, monthsBefore } from "@/lib/fitness-profile/population/everyone";
import { score, type AthleteAnswers } from "@/lib/fitness-profile/score";
import type { BenchmarkResult } from "@/lib/fitness-profile/score/types";
import { allTables, ASOF, bench, FEMALE_35, lib, lift, profileWith } from "./population-helpers";

const ML_KG_MIN_PER_MET = C.ML_KG_MIN_PER_MET;

/** The everyone block for a synthetic profile with these benchmarks. */
function cardio(benchmarks: Parameters<typeof profileWith>[1], athlete: AthleteAnswers = FEMALE_35, tables: ReferenceTables = allTables(), age: number | null = null) {
  const result = score(profileWith([lift("back-squat", 1, 185)], benchmarks), {}, athlete, lib, ASOF);
  return scorePopulation(result, lib, tables, ASOF, undefined, { age }).everyone.cardio;
}
const run5k = (time: string, o: Parameters<typeof bench>[2] = {}) => bench("run-5k", time, o);
const mile = (time: string, o: Parameters<typeof bench>[2] = {}) => bench("run-1-mile", time, o);

// ── The formula ─────────────────────────────────────────────────────────────────────────────

test("Daniels–Gilbert: a synthetic 25:00 5 km is about 38.3 mL/kg/min (about 10.9 METs)", () => {
  const v = danielsGilbertVo2max(5000, 25 * 60);
  assert.ok(Math.abs(v - 38.3) < 0.05, `${v}`);
  assert.ok(Math.abs(v / ML_KG_MIN_PER_MET - 10.94) < 0.02);
});

test("Daniels–Gilbert reproduces the published VDOT table's 5 km times (Daniels' Running Formula: VDOT 30, 40, 50, 60)", () => {
  for (const [vdot, time] of [
    [30, 30 * 60 + 40],
    [40, 24 * 60 + 8],
    [50, 19 * 60 + 57],
    [60, 17 * 60 + 3],
  ] as const) {
    const v = danielsGilbertVo2max(5000, time);
    assert.ok(Math.abs(v - vdot) < 0.1, `5 km in ${time} s → ${v}, table says ${vdot}`);
  }
});

test("Daniels–Gilbert: faster is higher, and the same pace held for only a mile means a lower VO2max than held for 5 km", () => {
  assert.ok(danielsGilbertVo2max(1609.344, 7 * 60) > danielsGilbertVo2max(1609.344, 8 * 60));
  // Same pace (5:00 per km): the mile is a smaller share of what the athlete could hold for 25 minutes.
  assert.ok(danielsGilbertVo2max(1609.344, 1609.344 * 0.3) < danielsGilbertVo2max(5000, 1500));
});

// ── Which run ───────────────────────────────────────────────────────────────────────────────

const B = (slug: string, date: string, scoreStr: string, o: Partial<BenchmarkResult> = {}): BenchmarkResult => ({
  name: slug,
  slug,
  date,
  score: scoreStr,
  scoreType: "time",
  division: "rx",
  canonical: true,
  eligibleForNorms: true,
  format: "single",
  ...o,
});

test("monthsBefore: 24 months back, with the day clamped to the month", () => {
  assert.equal(monthsBefore("2026-12-11", 24), "2024-12-11");
  assert.equal(monthsBefore("2028-02-29", 12), "2027-02-28");
  assert.equal(monthsBefore("2026-03-31", 1), "2026-02-28");
  assert.equal(monthsBefore("2026-01-15", 1), "2025-12-15");
});

test("chooseRun: the newest eligible 5 km wins, even over a newer mile; the newest, not the best", () => {
  const r = chooseRun([B("run-5k", "2026-01-10", "22:00"), B("run-5k", "2026-06-01", "26:30"), B("run-1-mile", "2026-11-01", "7:00")], ASOF);
  assert.deepEqual([r?.slug, r?.date, r?.seconds], ["run-5k", "2026-06-01", 1590]);
});

test("chooseRun: a mile only when there's no eligible 5 km in the window", () => {
  const r = chooseRun([B("run-5k", "2024-12-10", "22:00"), B("run-1-mile", "2026-11-01", "7:00")], ASOF);
  assert.equal(r?.slug, "run-1-mile", "a 5 km one day older than 24 months doesn't count");
  assert.equal(chooseRun([B("run-5k", "2024-12-11", "22:00")], ASOF)?.date, "2024-12-11", "exactly 24 months ago still counts");
  assert.equal(chooseRun([B("run-1-mile", "2024-12-01", "7:00")], ASOF), null, "an old mile doesn't count either");
});

test("chooseRun: the population layer's eligibility (Rx, as written, single effort, a readable time); no future dates", () => {
  for (const o of [{ division: "scaled" }, { canonical: false }, { format: "interval" }, { scoreType: "reps" }, { score: "fast" }] as Partial<BenchmarkResult>[])
    assert.equal(chooseRun([B("run-5k", "2026-11-01", "24:00", o)], ASOF), null, JSON.stringify(o));
  assert.equal(chooseRun([B("run-5k", "2026-12-12", "24:00")], ASOF), null, "after asOf");
  assert.equal(chooseRun([B("run-5k", "2026-11-01", "24:00", { canonical: null })], ASOF)?.slug, "run-5k", "unknown canonical counts, as elsewhere");
  assert.equal(chooseRun([B("run-400m", "2026-11-01", "1:20")], ASOF), null, "only 5 km and mile");
});

// ── Which row ───────────────────────────────────────────────────────────────────────────────

test("age rows: every AGE_GROUPS key maps to the decade that holds it (D-173)", () => {
  const expected: Record<string, ReturnType<typeof everyoneRow>> = {
    u18: { status: "under_18" },
    "18-34": { status: "ok", row: "20-29", spansDecades: true },
    "35-39": { status: "ok", row: "30-39", spansDecades: false },
    "40-44": { status: "ok", row: "40-49", spansDecades: false },
    "45-49": { status: "ok", row: "40-49", spansDecades: false },
    "50-54": { status: "ok", row: "50-59", spansDecades: false },
    "55-59": { status: "ok", row: "50-59", spansDecades: false },
    "60+": { status: "ok", row: "60-69", spansDecades: true },
  };
  assert.deepEqual(Object.keys(expected).sort(), AGE_GROUPS.map((g) => g.key).sort(), "every key is covered");
  for (const g of AGE_GROUPS) assert.deepEqual(everyoneRow(g.key, null), expected[g.key], g.key);
  assert.deepEqual(everyoneRow(null, null), { status: "needs_age" });
});

test("age rows: an exact age uses its own decade, and beats the age group", () => {
  const cases: [number, string | null][] = [
    [13, null],
    [17, null],
    [18, "18-19"],
    [19, "18-19"],
    [20, "20-29"],
    [29, "20-29"],
    [34, "30-39"],
    [39, "30-39"],
    [62, "60-69"],
    [79, "70-79"],
    [80, "80+"],
    [95, "80+"],
  ];
  for (const [age, row] of cases) {
    assert.equal(decadeForAge(age), row, String(age));
    assert.deepEqual(everyoneRow("60+", age), row ? { status: "ok", row, spansDecades: false } : { status: "under_18" }, String(age));
  }
});

// ── Statuses ────────────────────────────────────────────────────────────────────────────────

test("ok: a 25:00 5 km for a woman 35–39 sits right at the start of 'high' (the 75th) on the 30–39 row", () => {
  const c = cardio([run5k("25:00")]);
  assert.equal(c.status, "ok");
  assert.equal(c.comparison?.row, "30-39");
  assert.ok(c.comparison!.percentile >= 75 && c.comparison!.percentile < 76, String(c.comparison!.percentile));
  assert.equal(c.comparison?.band, "well_above_typical");
  assert.equal(c.headline, "Cardio fitness: well above typical");
  assert.deepEqual(c.vo2max, { point: 38.3, low: 33.3, high: 43.3 });
  assert.deepEqual(c.mets, { point: 10.9, low: 9.5, high: 12.4 });
  // Band ends: 9.52 METs ≈ 52nd → 50; 12.37 METs ≈ 91st → 95.
  assert.deepEqual(c.comparison?.range, { low: 50, high: 95, lowEnd: null, highEnd: null });
  assert.equal(c.rangeText, "About the 50th–95th percentile of women 30–39 in this group.");
  assert.equal(c.estimateText, "Estimated VO2max about 33–43 mL/kg/min, from your 5 km (25:00).");
  assert.match(c.comparison!.comparedWith, /^women 30–39 · Adults referred for a clinical treadmill test \(Cleveland Clinic, 1991–2014\) · n = 122,007 \(whole study\)$/);
  assert.deepEqual(c.notes, [], "own decade, a 5 km: no notes");
});

test("a mile-only profile: the mile is used, with its note", () => {
  const c = cardio([mile("7:30")]);
  assert.equal(c.status, "ok");
  assert.equal(c.run?.slug, "run-1-mile");
  assert.match(c.estimateText!, /from your 1-mile run \(7:30\)/);
  assert.ok(c.notes.some((n) => /From a mile/.test(n)));
});

test("18–34 and 60+ say the decade may be younger, so it can understate; an exact age doesn't", () => {
  const young = cardio([run5k("25:00")], { ...FEMALE_35, age_group: "18-34" });
  assert.equal(young.comparison?.row, "20-29");
  assert.match(young.notes[0], /^Compared with women 20–29: your age group \(18–34\) spans more than one of this study's decades\..*understates you\.$/);
  const older = cardio([run5k("25:00")], { ...FEMALE_35, age_group: "60+" });
  assert.equal(older.comparison?.row, "60-69");
  assert.match(older.notes[0], /60 and over/);
  const exact = cardio([run5k("25:00")], { ...FEMALE_35, age_group: "60+" }, allTables(), 72);
  assert.equal(exact.comparison?.row, "70-79");
  assert.deepEqual(exact.notes, []);
});

test("every other status, in order: under 18, no run, needs sex, needs age, loading, load failed", () => {
  assert.equal(cardio([run5k("25:00")], { ...FEMALE_35, age_group: "u18" }).status, "under_18");
  assert.equal(cardio([run5k("25:00")], { ...FEMALE_35, age_group: "18-34" }, allTables(), 16).status, "under_18", "an exact age under 18");
  assert.equal(cardio([], { ...FEMALE_35, age_group: "u18" }).status, "under_18", "under 18 comes before 'add a run'");
  assert.equal(cardio([]).status, "no_run");
  assert.equal(cardio([run5k("25:00", { division: "scaled" })]).status, "no_run", "a scaled run isn't a run for this");
  assert.equal(cardio([], { ...FEMALE_35, sex: null }).status, "no_run", "'add a run' before 'add your sex'");
  assert.equal(cardio([run5k("25:00")], { ...FEMALE_35, sex: null }).status, "needs_sex");
  assert.equal(cardio([run5k("25:00")], { ...FEMALE_35, age_group: null }).status, "needs_age");
  assert.equal(cardio([run5k("25:00")], FEMALE_35, allTables({ loading: [C.TABLE.everyone] })).status, "loading");
  const { [C.TABLE.everyone]: _omit, ...withoutIt } = allTables();
  assert.equal(cardio([run5k("25:00")], FEMALE_35, withoutIt).status, "loading", "not asked for yet = loading");
  const failed = cardio([run5k("25:00")], FEMALE_35, allTables({ failed: [C.TABLE.everyone] }));
  assert.equal(failed.status, "load_failed");
  assert.match(failed.message!, /^Couldn't load the Adults referred for a clinical treadmill test/);
  for (const c of [cardio([]), cardio([run5k("25:00")], { ...FEMALE_35, sex: null }), cardio([run5k("25:00")], { ...FEMALE_35, age_group: null })]) {
    assert.equal(c.comparison, null);
    assert.match(c.message!, /\badd\b/i, "missing data says 'add'");
  }
});

test("clamping: below the 25th and above the 97.7th are written as bounds, never extrapolated", () => {
  const slow = cardio([run5k("55:00")]);
  assert.equal(slow.comparison?.band, "building");
  assert.equal(slow.comparison?.clamped, "below_range");
  assert.equal(slow.comparison?.range.highEnd, "below_range");
  assert.equal(slow.rangeText, "Below the 25th percentile of women 30–39 in this group.");

  const fast = cardio([run5k("16:30")]);
  assert.equal(fast.comparison?.band, "exceptional");
  assert.equal(fast.comparison?.range.lowEnd, "above_range");
  assert.equal(fast.rangeText, "Above the 97.7th percentile of women 30–39 in this group.");

  const nearTop = cardio([run5k("20:30")]);
  assert.equal(nearTop.comparison?.range.highEnd, "above_range");
  assert.match(nearTop.rangeText!, /^From about the \d+th to above the 97\.7th percentile/);

  const nearBottom = cardio([run5k("33:00")]);
  assert.equal(nearBottom.comparison?.range.lowEnd, "below_range");
  assert.match(nearBottom.rangeText!, /^From below the 25th to about the \d+th percentile/);
});

test("the band label comes from the point estimate against the paper's cut points (D-168)", () => {
  // Women 30–39 cut points: 7.7, 9.4, 10.9, 13.7 METs.
  const label = (time: string) => cardio([run5k(time)]).comparison?.band;
  assert.equal(label("40:00"), "building");
  assert.equal(label("30:00"), "typical");
  assert.equal(label("27:00"), "above_typical");
  assert.equal(label("22:00"), "well_above_typical");
  assert.equal(label("18:30"), "exceptional");
});

// ── Never a domain (D-172) and loading only when needed ─────────────────────────────────────

test("never feeds a domain: items, domains, the overall and 'most room to grow' are identical with or without the table", () => {
  const result = score(profileWith([lift("back-squat", 1, 185), lift("deadlift", 1, 225)], [run5k("25:00"), bench("fran", "6:30")]), {}, FEMALE_35, lib, ASOF);
  const withIt = scorePopulation(result, lib, allTables(), ASOF);
  const { [C.TABLE.everyone]: _omit, ...rest } = allTables();
  const without = scorePopulation(result, lib, rest, ASOF);
  assert.equal(withIt.everyone.cardio.status, "ok");
  assert.equal(without.everyone.cardio.status, "loading");
  assert.equal(without.status, "ok", "the CrossFitter sections never wait for this table");
  for (const k of ["items", "domains", "overall", "roomToGrow", "addData", "tables"] as const) assert.deepEqual(withIt[k], without[k], k);
});

test("metricsNeeded asks for the table only with an eligible run, a sex and an adult decade", () => {
  const needs = (benchmarks: Parameters<typeof profileWith>[1], athlete: AthleteAnswers, age: number | null = null) =>
    metricsNeeded(score(profileWith([], benchmarks), {}, athlete, lib, ASOF), lib, ASOF, { age }).includes("peak-mets");
  assert.equal(needs([run5k("25:00")], FEMALE_35), true);
  assert.equal(needs([mile("7:30")], FEMALE_35), true);
  assert.equal(needs([], FEMALE_35), false);
  assert.equal(needs([run5k("25:00", { division: "scaled" })], FEMALE_35), false);
  assert.equal(needs([run5k("25:00")], { ...FEMALE_35, sex: null }), false);
  assert.equal(needs([run5k("25:00")], { ...FEMALE_35, age_group: "u18" }), false);
  assert.equal(needs([run5k("25:00")], { ...FEMALE_35, age_group: null }), false);
  assert.equal(needs([run5k("25:00")], { ...FEMALE_35, age_group: null }, 41), true, "an exact age is enough");
});
