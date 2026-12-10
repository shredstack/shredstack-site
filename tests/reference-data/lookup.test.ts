import { test } from "node:test";
import assert from "node:assert/strict";
import { cdfFromPoints, normCdf, normInv, percentileOf, resolveBucket } from "@/lib/reference-data/lookup";
import { syntheticTable } from "./helpers";

const table = syntheticTable([
  { age_group: "35-39", bw_band: null, n: 100, q: [[10, 100], [50, 200], [90, 300]] },
  { age_group: "35-39", bw_band: "150-159lb", n: 40, q: [[20, 150], [50, 210], [80, 260]] },
  { age_group: "55+", age_min: 55, age_max: 200, n: 35, q: [[20, 80], [50, 120], [80, 160]] },
  { age_group: "all", age_min: 0, age_max: 200, n: 500, q: [[10, 90], [50, 180], [90, 290]] },
  { age_group: "all", age_min: 0, age_max: 200, bw_band: "180-189lb", n: 60, q: [[20, 170], [50, 230], [80, 280]] },
  { metric: "fran", age_group: "35-39", n: 100, q: [[10, 150], [50, 250], [90, 400]] },
  { metric: "deadlift", age_group: "18-34", age_min: 18, age_max: 34, n: 100, q: [[20, 225], [30, 225], [40, 225], [50, 250], [80, 300]] },
]);

test("value-linear interpolation between stored points", () => {
  const r = percentileOf(table, { metric: "deadlift", sex: "female", ageGroup: "35-39" }, 250);
  assert.equal(r.status, "ok");
  assert.equal(r.status === "ok" && r.percentile, 70);
  assert.equal(r.status === "ok" && r.level, "age");
  assert.equal(r.status === "ok" && r.n, 100);
});

test("a value on a flat run of equal stored values gets the run's midpoint (ties count half)", () => {
  const r = percentileOf(table, { metric: "deadlift", sex: "female", ageGroup: "18-34" }, 225);
  assert.equal(r.status === "ok" && r.percentile, 30);
});

test("lower-is-better: a faster time is a higher percentile", () => {
  const fast = percentileOf(table, { metric: "fran", sex: "female", ageGroup: "35-39" }, 150);
  const slow = percentileOf(table, { metric: "fran", sex: "female", ageGroup: "35-39" }, 400);
  assert.equal(fast.status === "ok" && fast.percentile, 90);
  assert.equal(slow.status === "ok" && slow.percentile, 10);
});

test("outside the stored range: clamped to the outermost stored percentile and flagged, never extrapolated", () => {
  const strong = percentileOf(table, { metric: "deadlift", sex: "female", ageGroup: "35-39" }, 999);
  assert.deepEqual(strong.status === "ok" && [strong.percentile, strong.clamped], [90, "above_range"]);
  const weak = percentileOf(table, { metric: "deadlift", sex: "female", ageGroup: "35-39" }, 1);
  assert.deepEqual(weak.status === "ok" && [weak.percentile, weak.clamped], [10, "below_range"]);
  const veryFast = percentileOf(table, { metric: "fran", sex: "female", ageGroup: "35-39" }, 60);
  assert.deepEqual(veryFast.status === "ok" && [veryFast.percentile, veryFast.clamped], [90, "above_range"]);
});

test("fallback: age_bw → age → all_ages_bw → all_ages → no_reference", () => {
  const q = (o: object) => resolveBucket(table, { metric: "deadlift", sex: "female", ageGroup: "35-39", ...o });
  assert.equal(q({ bodyweightLb: 155 })?.level, "age_bw");
  assert.equal(q({ bodyweightLb: 185 })?.level, "age", "no 180-189 row at 35-39: the age row, not all ages");
  assert.equal(q({ bodyweightLb: null })?.level, "age");
  assert.equal(q({ ageGroup: "unknown", bodyweightLb: 185 })?.level, "all_ages_bw");
  assert.equal(q({ ageGroup: "unknown" })?.level, "all_ages");
  assert.equal(q({ ageGroup: "40-44" })?.level, "all_ages", "no 40-44 row and no merge containing it");
  assert.equal(resolveBucket(table, { metric: "deadlift", sex: "male", ageGroup: "35-39" }), null);
  assert.deepEqual(percentileOf(table, { metric: "snatch", sex: "female", ageGroup: "35-39" }, 100), { status: "no_reference" });
});

test("a merged row serves every group inside it", () => {
  for (const ageGroup of ["55-59", "60+"] as const) {
    const hit = resolveBucket(table, { metric: "deadlift", sex: "female", ageGroup });
    assert.equal(hit?.row.age_group, "55+");
    assert.equal(hit?.level, "age");
  }
});

test("normal helpers round-trip", () => {
  for (const p of [0.01, 0.1, 0.25, 0.5, 0.8, 0.975]) assert.ok(Math.abs(normCdf(normInv(p)) - p) < 1e-6, String(p));
  assert.ok(Math.abs(normInv(0.9) - 1.2815516) < 1e-6);
});

test("published tables interpolate in probit space (z_linear reproduces a normal curve exactly)", () => {
  // Points from mean 250, SD 100 at the 10th/50th/90th: any value between is Φ((v − 250)/100).
  const q: [number, number][] = [10, 50, 90].map((p) => [p, 250 + normInv(p / 100) * 100]);
  const { p } = cdfFromPoints(q, 300, "z_linear");
  assert.ok(Math.abs(p - normCdf(0.5) * 100) < 1e-6);
  const log = cdfFromPoints(
    [
      [25, 20],
      [75, 45],
    ],
    30,
    "z_log"
  );
  assert.ok(log.p > 25 && log.p < 75);
});
