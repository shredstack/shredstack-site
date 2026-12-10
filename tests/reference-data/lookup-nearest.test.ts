/** The lookup's opt-in "nearest age group" level (D-047). Without the option, the lookup behaves as before. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { nearestAgeRowLabel, percentileOf, resolveBucket } from "@/lib/reference-data/lookup";
import { syntheticTable } from "./helpers";

const table = syntheticTable([
  { age_group: "18-34", age_min: 18, age_max: 34, n: 100, q: [[10, 100], [50, 200], [90, 300]] },
  { age_group: "35-39", age_min: 35, age_max: 39, n: 100, q: [[10, 100], [50, 200], [90, 300]] },
  { age_group: "35-39", age_min: 35, age_max: 39, bw_band: "150-159lb", n: 40, q: [[20, 150], [50, 210], [80, 260]] },
  { age_group: "55-59", age_min: 55, age_max: 59, n: 35, q: [[20, 80], [50, 120], [80, 160]] },
  { age_group: "all", age_min: 0, age_max: 200, n: 500, q: [[10, 90], [50, 180], [90, 290]] },
]);

test("without nearestAge, a group with no row still falls back to all ages (unchanged behavior)", () => {
  assert.equal(resolveBucket(table, { metric: "deadlift", sex: "female", ageGroup: "60+" })?.level, "all_ages");
});

test("with nearestAge, a 60+ athlete uses 55–59; a u18 athlete uses 18–34; 40–44 uses 35–39", () => {
  const q = (ageGroup: "60+" | "u18" | "40-44", bodyweightLb: number | null = null) => resolveBucket(table, { metric: "deadlift", sex: "female", ageGroup, bodyweightLb, nearestAge: true });
  assert.deepEqual([q("60+")?.row.age_group, q("60+")?.level], ["55-59", "nearest_age"]);
  assert.deepEqual([q("u18")?.row.age_group, q("u18")?.level], ["18-34", "nearest_age"]);
  assert.deepEqual([q("40-44")?.row.age_group, q("40-44")?.level], ["35-39", "nearest_age"]);
  assert.deepEqual([q("40-44", 155)?.row.bw_band, q("40-44", 155)?.level], ["150-159lb", "nearest_age_bw"]);
});

test("nearestAge never replaces an exact or containing row, and an unknown age still uses all ages", () => {
  assert.equal(resolveBucket(table, { metric: "deadlift", sex: "female", ageGroup: "35-39", nearestAge: true })?.level, "age");
  assert.equal(resolveBucket(table, { metric: "deadlift", sex: "female", ageGroup: "unknown", nearestAge: true })?.level, "all_ages");
  const r = percentileOf(table, { metric: "deadlift", sex: "female", ageGroup: "60+", nearestAge: true }, 120);
  assert.deepEqual(r.status === "ok" && [r.ageGroup, r.level, r.percentile], ["55-59", "nearest_age", 50]);
});

test("ties: the smaller gap, then the narrower row, then the younger row", () => {
  const rows = table.rows.filter((r) => r.metric === "deadlift" && r.sex === "female");
  assert.equal(nearestAgeRowLabel(rows, "45-49"), "35-39", "gap 6 to 35–39 vs 6 to 55–59: equal width, so the younger");
  assert.equal(nearestAgeRowLabel(rows, "50-54"), "55-59");
  assert.equal(nearestAgeRowLabel(rows, "unknown"), null);
});
