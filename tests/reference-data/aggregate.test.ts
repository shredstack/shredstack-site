import { test } from "node:test";
import assert from "node:assert/strict";
import { buildEmpiricalRows, bwBand, quantile7, storedGrid, ageGroupOf, type Observation } from "@/lib/reference-data/aggregate";
import { MIN_N, QUANTILE_GRID } from "@/lib/reference-data/config";
import { shuffle } from "./helpers";

const people = (n: number, base: Partial<Observation> = {}, prefix = "p"): Observation[] =>
  Array.from({ length: n }, (_, i) => ({
    metric: "deadlift",
    sex: "female",
    ageGroup: "35-39",
    bodyweightLb: 150,
    value: 100 + i,
    person: `${prefix}${i}`,
    ...base,
  }));

test("quantile7 matches R/numpy type 7", () => {
  const v = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  assert.equal(quantile7(v, 50), 5.5);
  assert.equal(quantile7(v, 0), 1);
  assert.equal(quantile7(v, 100), 10);
  assert.ok(Math.abs(quantile7(v, 10) - 1.9) < 1e-12);
  assert.ok(Math.abs(quantile7(v, 97.5) - 9.775) < 1e-12);
});

test("tail rule: n = 30 stores p20–p80, n = 100 stores p5–p95, n ≥ 500 the full grid", () => {
  assert.deepEqual(storedGrid(30), [20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80]);
  assert.equal(storedGrid(100)[0], 5);
  assert.equal(storedGrid(100).at(-1), 95);
  assert.deepEqual(storedGrid(500), [...QUANTILE_GRID]);
  for (const n of [30, 31, 77, 199, 200, 1000]) for (const p of storedGrid(n)) assert.ok((n * Math.min(p, 100 - p)) / 100 >= 5, `n=${n} p=${p}`);
});

test("bodyweight bands match Phase 3's 10 lb strings; out-of-range → null", () => {
  assert.equal(bwBand(150), "150-159lb");
  assert.equal(bwBand(159.99), "150-159lb");
  assert.equal(bwBand(99.5), "90-99lb");
  assert.equal(bwBand(59), null);
  assert.equal(bwBand(501), null);
  assert.equal(bwBand(null), null);
});

test("age groups use v1's AGE_GROUPS", () => {
  assert.equal(ageGroupOf(17), "u18");
  assert.equal(ageGroupOf(18), "18-34");
  assert.equal(ageGroupOf(34.9), "18-34");
  assert.equal(ageGroupOf(35), "35-39");
  assert.equal(ageGroupOf(61), "60+");
});

test(`minimum n: a bucket of ${MIN_N - 1} people is never written; ${MIN_N} is`, () => {
  const below = buildEmpiricalRows("s", people(MIN_N - 1, { ageGroup: "18-34" }));
  assert.equal(below.length, 0);
  const at = buildEmpiricalRows("s", people(MIN_N, { ageGroup: "18-34" }));
  assert.ok(at.some((r) => r.age_group === "18-34" && r.bw_band === null && r.n === MIN_N));
  assert.ok(at.some((r) => r.age_group === "all" && r.bw_band === null));
  assert.ok(at.some((r) => r.age_group === "18-34" && r.bw_band === "150-159lb"));
});

test("one value per person per bucket: their best", () => {
  const obs = [...people(MIN_N, { ageGroup: "18-34" }), { ...people(1, { ageGroup: "18-34", value: 999 })[0], person: "p0" }];
  const row = buildEmpiricalRows("s", obs).find((r) => r.age_group === "18-34" && r.bw_band === null)!;
  assert.equal(row.n, MIN_N);
  assert.equal(row.q.at(-1)![1], quantile7([...Array.from({ length: MIN_N - 1 }, (_, i) => 101 + i), 999].sort((a, b) => a - b), 80));
});

test("lower-is-better metrics keep each person's fastest time", () => {
  const obs = [...people(MIN_N, { metric: "fran", ageGroup: "18-34", value: 300 }), { ...people(1, { metric: "fran", ageGroup: "18-34", value: 120 })[0], person: "p0" }];
  const row = buildEmpiricalRows("s", obs).find((r) => r.metric === "fran" && r.age_group === "18-34")!;
  assert.equal(row.n, MIN_N);
  assert.equal(row.bw_band, null, "fran has no bodyweight rows");
  assert.ok(!buildEmpiricalRows("s", obs).some((r) => r.metric === "fran" && r.bw_band !== null));
});

test("merge ladder: small older groups merge into 55+, then 50+, then 35+; u18 never merges", () => {
  const obs = [
    ...people(40, { ageGroup: "50-54" }, "a"),
    ...people(20, { ageGroup: "55-59" }, "b"),
    ...people(15, { ageGroup: "60+" }, "c"),
    ...people(10, { ageGroup: "u18" }, "d"),
  ];
  const labels = buildEmpiricalRows("s", obs)
    .filter((r) => r.bw_band === null)
    .map((r) => `${r.age_group}:${r.n}`);
  assert.deepEqual(labels.sort(), ["50-54:40", "55+:35", "all:85"].sort());

  const thin = [...people(12, { ageGroup: "55-59" }, "b"), ...people(10, { ageGroup: "60+" }, "c"), ...people(10, { ageGroup: "50-54" }, "a")];
  assert.deepEqual(
    buildEmpiricalRows("s", thin)
      .filter((r) => r.bw_band === null)
      .map((r) => `${r.age_group}:${r.n}`)
      .sort(),
    ["50+:32", "all:32"]
  );

  const masters = [...people(8, { ageGroup: "50-54" }, "a"), ...people(30, { ageGroup: "35-39" }, "e")];
  const m = buildEmpiricalRows("s", masters).filter((r) => r.bw_band === null);
  assert.ok(m.some((r) => r.age_group === "35-39" && r.n === 30));
  assert.ok(m.some((r) => r.age_group === "35+" && r.n === 38 && r.age_min === 35 && r.age_max === 200));
});

test("bodyweight band rows need MIN_N people in the band; people sit in the band of their best result", () => {
  const obs = [...people(30, { ageGroup: "18-34", bodyweightLb: 155 }, "a"), ...people(29, { ageGroup: "18-34", bodyweightLb: 175 }, "b")];
  const bands = buildEmpiricalRows("s", obs)
    .filter((r) => r.age_group === "18-34" && r.bw_band !== null)
    .map((r) => r.bw_band);
  assert.deepEqual(bands, ["150-159lb"]);
});

test("output doesn't depend on input order", () => {
  const obs = [...people(60, { ageGroup: "18-34" }, "a"), ...people(45, { ageGroup: "40-44", sex: "male", bodyweightLb: 205 }, "b"), ...people(33, { metric: "fran", value: 250, ageGroup: "u18" }, "c")];
  const a = JSON.stringify(buildEmpiricalRows("s", obs));
  for (const seed of [1, 2, 3]) assert.equal(JSON.stringify(buildEmpiricalRows("s", shuffle(obs, seed))), a);
});
