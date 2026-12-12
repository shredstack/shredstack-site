/**
 * "Among everyone" quick tests, thresholds and the overall (Phase 5 PR C, D-201 to D-204), and the ten-skill model's
 * measurable skills (D-199, D-200). Synthetic profiles and synthetic test results only; the committed tables.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import type { SelfReportTest } from "@/lib/fitness-profile/athlete/local";
import { metricsNeeded, scorePopulation, type ReferenceTables } from "@/lib/fitness-profile/population";
import * as C from "@/lib/fitness-profile/population/config";
import { bandForPercentile, everyoneOverall, pickRow, rowAges, zOnRow } from "@/lib/fitness-profile/population/everyone";
import { score, type AthleteAnswers } from "@/lib/fitness-profile/score";
import { normInv } from "@/lib/reference-data/lookup";
import { tablesNeeded } from "@/lib/reference-data/client";
import type { Row } from "@/lib/reference-data/format";
import { allTables, ASOF, bench, FEMALE_35, lib, lift, profileWith } from "./population-helpers";

const t = (test: SelfReportTest["test"], value: number, month = "2026-12"): SelfReportTest => ({ test, value, month });
const ALL: SelfReportTest[] = [t("grip", 64), t("push_ups", 14), t("sit_and_reach", 5), t("one_leg_stand", 1), t("sitting_rising", 8.5)];

function everyone(tests: SelfReportTest[], o: { athlete?: AthleteAnswers; tables?: ReferenceTables; age?: number | null; run?: boolean } = {}) {
  const benchmarks = o.run === false ? [] : [bench("run-5k", "24:40")];
  const result = score(profileWith([lift("back-squat", 1, 185)], benchmarks), {}, o.athlete ?? FEMALE_35, lib, ASOF);
  return scorePopulation(result, lib, o.tables ?? allTables(), ASOF, undefined, { age: o.age ?? null, tests }).everyone;
}

const row = (q: [number, number][], age_group = "30-39"): Row => ({ source_id: "x", metric: "grip-strength", sex: "female", age_group, age_min: 30, age_max: 39, bw_band: null, n: 100, q }) as unknown as Row;

// ── Rows, z and bands ───────────────────────────────────────────────────────────────────────

test("rowAges reads decades, merged rows and 80+", () => {
  assert.deepEqual(rowAges("30-39"), [30, 39]);
  assert.deepEqual(rowAges("20-39"), [20, 39]);
  assert.deepEqual(rowAges("80+"), [80, 120]);
  assert.equal(rowAges("all"), null);
});

test("pickRow: the narrowest row holding the ages, a merged row as 'wider', else the nearest row", () => {
  const rows = [row([], "20-39"), row([], "30-39"), row([], "40-49"), row([], "50-64")];
  assert.deepEqual(((r) => [r!.row.age_group, r!.kind])(pickRow(rows, 33, 33)), ["30-39", "own"]);
  assert.deepEqual(((r) => [r!.row.age_group, r!.kind])(pickRow(rows, 25, 25)), ["20-39", "wider"]);
  assert.deepEqual(((r) => [r!.row.age_group, r!.kind])(pickRow(rows, 55, 55)), ["50-64", "wider"]);
  assert.deepEqual(((r) => [r!.row.age_group, r!.kind])(pickRow(rows, 70, 70)), ["50-64", "nearest"]);
  assert.deepEqual(((r) => [r!.row.age_group, r!.kind])(pickRow(rows, 18, 18)), ["20-39", "nearest"]);
  assert.equal(pickRow([], 30, 30), null);
});

test("zOnRow: Φ⁻¹ of the percentile inside the points; beyond them it carries on along the end segment, up to P_CLIP", () => {
  const r = row([
    [25, 50],
    [50, 60],
    [75, 70],
  ]);
  assert.ok(Math.abs(zOnRow(r, 60, "linear") - 0) < 1e-12);
  // Past the 75th: the 50th→75th segment's slope in z per kg (0.674 / 10) carries on.
  const slope = (normInv(0.75) - normInv(0.5)) / 10;
  assert.ok(Math.abs(zOnRow(r, 75, "linear") - (normInv(0.75) + 5 * slope)) < 1e-12);
  assert.ok(zOnRow(r, 40, "linear") < normInv(0.25), "below the table reads below its lowest point");
  assert.equal(zOnRow(r, 10_000, "linear"), normInv(C.P_CLIP[1] / 100), "clipped like every other z");
});

test("bands by percentile use Mandsager's boundaries (D-168): 25, 50, 75, 97.7", () => {
  assert.deepEqual([10, 25, 49.9, 50, 75, 97.6, 97.7, 99].map(bandForPercentile), ["building", "typical", "typical", "above_typical", "well_above_typical", "well_above_typical", "exceptional", "exceptional"]);
});

// ── The measures ────────────────────────────────────────────────────────────────────────────

test("measures: one card per test done, each on its own skill and table, tested-now precision (D-201, D-202)", () => {
  const e = everyone(ALL);
  assert.deepEqual(
    e.measures.map((m) => [m.key, m.skill, m.status, m.comparison?.table_id]),
    [
      ["grip", "strength", "ok", C.TABLE.grip],
      ["push_ups", "stamina", "ok", C.TABLE.kjaer],
      ["sit_and_reach", "flexibility", "ok", C.TABLE.kjaer],
    ]
  );
  const grip = e.measures[0];
  assert.equal(grip.comparison!.row, "30-39", "an age group uses the decade that holds it (D-173)");
  assert.equal(grip.skillInput!.variance.base, C.HOME_TEST_VARIANCE);
  assert.ok(Math.abs(grip.skillInput!.multiplier - 0.7 * C.MATCH_MULTIPLIER.age * C.TESTED_NOW_PRECISION) < 1e-12);
  assert.deepEqual(everyone([t("grip", 64)]).measures.map((m) => m.key), ["grip"], "only the tests done");
  assert.deepEqual(everyone([]).measures, []);
});

test("sit-and-reach: 'from the toes' is shifted to Kjær's box (23 cm at the feet) before the lookup", () => {
  const level = everyone([t("sit_and_reach", 0)]).measures[0];
  const box = allTables()[C.TABLE.kjaer] as { status: "ok"; table: { rows: Row[]; interp: "linear" } };
  const r = box.table.rows.find((x) => x.metric === "sit-and-reach" && x.sex === "female" && x.age_group === "30-39")!;
  assert.ok(Math.abs(level.skillInput!.z - zOnRow(r, C.SIT_AND_REACH_FEET_CM, "linear")) < 1e-12);
  assert.ok(everyone([t("sit_and_reach", 10)]).measures[0].comparison!.percentile > level.comparison!.percentile);
});

test("measures: an exact age past a study's ages uses its nearest row with a note, matched at 0.85", () => {
  const e = everyone([t("push_ups", 10)], { age: 70, athlete: { ...FEMALE_35, age_group: "60+" } });
  const m = e.measures[0];
  assert.equal(m.comparison!.row, "50-64");
  assert.match(m.notes.join(" "), /nearest group/);
  assert.ok(Math.abs(m.skillInput!.multiplier - 0.7 * C.MATCH_MULTIPLIER.nearest_age * C.TESTED_NOW_PRECISION) < 1e-12);
  const young = everyone([t("push_ups", 10)], { age: 25 }).measures[0];
  assert.equal(young.comparison!.row, "20-39", "women's push-ups merge 20–39");
  assert.match(young.notes.join(" "), /pools these ages/);
});

test("measure statuses: no sex, no age, under 18, loading and a table that didn't load (never a low score)", () => {
  assert.equal(everyone([t("grip", 64)], { athlete: { ...FEMALE_35, sex: null } }).measures[0].status, "needs_sex");
  assert.equal(everyone([t("grip", 64)], { athlete: { ...FEMALE_35, age_group: null } }).measures[0].status, "needs_age");
  assert.equal(everyone([t("grip", 64)], { athlete: { ...FEMALE_35, age_group: "u18" } }).measures[0].status, "under_18");
  assert.equal(everyone([t("grip", 64)], { tables: allTables({ loading: [C.TABLE.grip] }) }).measures[0].status, "loading");
  const failed = everyone([t("grip", 64)], { tables: allTables({ failed: [C.TABLE.grip] }) }).measures[0];
  assert.equal(failed.status, "load_failed");
  assert.equal(failed.skillInput, null);
  assert.deepEqual(everyone(ALL, { athlete: { ...FEMALE_35, age_group: "u18" } }).thresholds, [], "no thresholds under 18");
});

// ── Thresholds ──────────────────────────────────────────────────────────────────────────────

test("thresholds (D-204): Brito's four groups and Araújo's held or not, with an ages note outside the studies", () => {
  for (const [score, group] of [
    [0, "0–3"],
    [3, "0–3"],
    [3.5, "3.5–5.5"],
    [7.5, "6–7.5"],
    [8, "8–10"],
    [10, "8–10"],
  ] as const) {
    assert.equal(everyone([t("sitting_rising", score)]).thresholds[0].category, group, `${score}`);
  }
  const young = everyone([t("one_leg_stand", 0), t("sitting_rising", 9)]);
  assert.deepEqual(young.thresholds.map((x) => [x.test, x.inStudyAges]), [["sitting_rising", false], ["one_leg_stand", false]]);
  assert.match(young.thresholds[1].headline, /not held for 10 seconds yet/);
  assert.match(young.thresholds[1].text, /only included adults aged 51–75/);
  const inStudy = everyone([t("one_leg_stand", 1)], { athlete: { ...FEMALE_35, age_group: "55-59" } }).thresholds[0];
  assert.equal(inStudy.inStudyAges, true);
  assert.doesNotMatch(inStudy.text, /only included/);
  assert.equal(everyone([t("one_leg_stand", 1)], { athlete: { ...FEMALE_35, age_group: "50-54" } }).thresholds[0].inStudyAges, null, "a group straddling 51");
  assert.ok(everyone(ALL).measures.every((m) => m.skill !== "balance"), "thresholds never feed the overall");
});

// ── The overall among everyone (D-203) ──────────────────────────────────────────────────────

test("the overall needs cardio and one more skill; then it's overallRange over the skills present", () => {
  assert.equal(everyone([]).overall.status, "not_enough_data", "cardio alone");
  assert.match(everyone([t("grip", 64)], { run: false }).overall.text, /needs your cardio fitness/);
  const e = everyone(ALL);
  assert.equal(e.overall.status, "ok");
  if (e.overall.status !== "ok") return;
  assert.deepEqual(e.overall.skills, ["cardio", "stamina", "strength", "flexibility"]);
  assert.ok(e.overall.low < e.overall.high && e.overall.low % 5 === 0 && e.overall.high % 5 === 0);
  assert.match(e.overall.text, /each skill against its own reference group/);
});

test("the overall's maths: one posterior per skill, then the CrossFitter formula (D-051) with r̄ = DOMAIN_CORRELATION", () => {
  const input = (skill: C.SkillKey, z: number, precision: number) => ({ skill, z, precision, multiplier: 1, variance: { base: 1 / precision, conversion: 0, drift: 0, total: 1 / precision } });
  const o = everyoneOverall([input("cardio", 1, 3), input("strength", 0, 3)], "female", "35-39");
  assert.equal(o.status, "ok");
  if (o.status !== "ok") return;
  // θ̂ = 0.75 and 0, V = 0.25 each; C = 0.375, SE = √0.5 / 2, S = √(1.5 / 2).
  const P = (z: number) => 100 * (0.5 * (1 + erf(z / Math.SQRT2)));
  const c = 0.375;
  const se = Math.sqrt(0.5) / 2;
  const S = Math.sqrt(1.5 / 2);
  assert.equal(o.low, Math.floor(P((c - se) / S) / 5) * 5);
  assert.equal(o.high, Math.ceil(P((c + se) / S) / 5) * 5);
  assert.equal(everyoneOverall([input("cardio", 1, 3), input("strength", 0, 3)], null, null).status, "not_enough_data", "no sex");
});

function erf(x: number): number {
  // Abramowitz–Stegun 7.1.26 is too coarse for a 5-point rounding check near a boundary; use the series instead.
  let sum = x;
  let term = x;
  for (let n = 1; n < 60; n++) {
    term *= (-x * x) / n;
    sum += term / (2 * n + 1);
  }
  return (2 / Math.sqrt(Math.PI)) * sum;
}

test("the everyone block never moves a CrossFitter skill, the overall or 'most room to grow' (D-172)", () => {
  const result = score(profileWith([lift("back-squat", 1, 185)], [bench("run-5k", "24:40")]), {}, FEMALE_35, lib, ASOF);
  const without = scorePopulation(result, lib, allTables(), ASOF);
  const withTests = scorePopulation(result, lib, allTables(), ASOF, undefined, { tests: ALL });
  assert.deepEqual(withTests.domains, without.domains);
  assert.deepEqual(withTests.overall, without.overall);
  assert.deepEqual(withTests.roomToGrow, without.roomToGrow);
});

// ── Loading the tables ──────────────────────────────────────────────────────────────────────

test("the micro-test tables load only when the athlete has done a test, with a sex and an adult age", () => {
  const result = score(profileWith([lift("back-squat", 1, 185)]), {}, FEMALE_35, lib, ASOF);
  assert.ok(!metricsNeeded(result, lib, ASOF).includes("grip-strength"));
  assert.deepEqual(
    metricsNeeded(result, lib, ASOF, { tests: [t("grip", 60), t("sit_and_reach", 0), t("one_leg_stand", 1)] }).filter((m) => !(m in C.METRIC_MAP)),
    ["grip-strength", "sit-and-reach"]
  );
  const noSex = score(profileWith([lift("back-squat", 1, 185)]), {}, { ...FEMALE_35, sex: null }, lib, ASOF);
  assert.ok(!metricsNeeded(noSex, lib, ASOF, { tests: [t("grip", 60)] }).includes("grip-strength"));
  assert.deepEqual(tablesNeeded(["grip-strength", "modified-push-ups-40s", "sit-and-reach"]), [C.TABLE.kjaer, C.TABLE.grip].sort());
});

// ── Ten skills (D-199, D-200) ───────────────────────────────────────────────────────────────

test("ten skill domains in Glassman's order, then the three energy systems; no Gymnastics domain", () => {
  assert.deepEqual(C.SKILL_DOMAINS, ["cardio", "stamina", "strength", "flexibility", "power", "speed", "coordination", "agility", "balance", "accuracy"]);
  assert.deepEqual(C.ENERGY_DOMAINS, ["phosphagen", "glycolytic", "oxidative"]);
  assert.ok(!C.DOMAIN_DEFS.some((d) => (d.key as string) === "gymnastics"));
  assert.deepEqual(Object.values(C.LIBRARY_DOMAIN_TO_RADAR).sort(), [...C.SKILL_DOMAINS].sort(), "the library's ten map one to one");
});

test("MEASURABLE_SKILLS are exactly the skills enough reference-backed results can bring to medium confidence (D-200)", () => {
  // Medium needs V = 1/(Σπ + 1) ≤ CONFIDENCE_MEDIUM_MAX_SD², i.e. Σπ ≥ 3. The best case: every METRIC_MAP result, fresh, exact age row.
  const quality = (id: string) => (id === C.TABLE.crossfit || id === C.TABLE.mangine ? 1 : 0.7);
  const best = (k: C.DomainKey) => Object.values(C.METRIC_MAP).reduce((s, d) => s + ((d.weights[k] ?? 0) * quality(d.primary)) / C.ITEM_VARIANCE[d.class], 0);
  const need = 1 / C.CONFIDENCE_MEDIUM_MAX_SD ** 2 - 1;
  assert.deepEqual(
    C.SKILL_DOMAINS.filter((k) => best(k) >= need),
    [...C.MEASURABLE_SKILLS]
  );
});
