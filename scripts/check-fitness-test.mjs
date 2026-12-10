#!/usr/bin/env node
// Unit tests for the "How Fit Are You?" scorer (src/lib/fitness-test/), spec §9.
// Expected 2003-table values are transcribed from the CrossFit Journal PDF
// (https://library.crossfit.com/free/pdf/08_03_How_Fit_Are_You.pdf, "Scoring Table", p. 4).
// Run: node --import ./scripts/lib/register-ts.mjs scripts/check-fitness-test.mjs
import assert from "node:assert/strict";
import {
  EARLY_MIN_N,
  MIN_N,
  UNKNOWN_AGE_GROUP,
  ORIGINAL_MIN_SCORE,
  ORIGINAL_T5_20PT_UNDER_SECONDS,
  ORIGINAL_T5_MAX_SECONDS,
  WOMEN_LOAD_FACTOR,
  DOMAINS,
} from "@/lib/fitness-test/config";
import {
  ageGroupFor,
  bodyweightRatio,
  bucketLoad,
  estimateTotal,
  formatTime,
  kgToLb,
  layerA,
  layerD,
  originalPointsForScore,
  originalTotal,
  parseTestInput,
  parseTime,
  scoreFormula,
  scoreTest,
  validateTest,
  variantKey,
} from "@/lib/fitness-test/scoring";
import { anyEarly, bucketPercentile, midRankPercentile, testPercentiles } from "@/lib/fitness-test/percentile";
import { addMonths, ordinal, balanceNotes, componentPoints, domainScores, overallPercentile, retestIcs, weakestLink } from "@/lib/fitness-test/profile";
import { parseCsv, parseSeedCsv } from "@/lib/fitness-test/seed-csv";
import { buildSummary } from "@/lib/fitness-test/summary";

let passed = 0;
const check = (name, fn) => {
  fn();
  passed++;
  console.log(`ok  ${name}`);
};

// ── The 2003 table, as printed ─────────────────────────────────────────────────────────────

check("2003 table thresholds match the PDF", () => {
  assert.deepEqual([...ORIGINAL_MIN_SCORE[1]], [6000, 8125, 10500, 13125, 16000]);
  assert.deepEqual([...ORIGINAL_MIN_SCORE[2]], [115, 135, 160, 190, 225]);
  assert.deepEqual([...ORIGINAL_MIN_SCORE[3]], [180, 285, 400, 525, 660]);
  assert.deepEqual([...ORIGINAL_MIN_SCORE[4]], [3500, 4800, 6750, 10000, 15000]);
  assert.deepEqual([...ORIGINAL_T5_MAX_SECONDS], [360, 330, 300, 270]);
  assert.equal(ORIGINAL_T5_20PT_UNDER_SECONDS, 240);
});

check("the table's own worked examples score as printed", () => {
  // "ex. 300x20 = 6,000" … "ex. 600x25 = 15,000"
  assert.equal(originalPointsForScore(1, 300 * 20), 4);
  assert.equal(originalPointsForScore(1, 400 * 40), 20);
  assert.equal(originalPointsForScore(3, 18 * 10), 4);
  assert.equal(originalPointsForScore(3, 22 * 30), 20);
  assert.equal(originalPointsForScore(4, 350 * 10), 4);
  assert.equal(originalPointsForScore(4, 600 * 25), 20);
});

check("band edges: lower bound inclusive (spec §9)", () => {
  assert.equal(originalPointsForScore(2, 134), 4);
  assert.equal(originalPointsForScore(2, 135), 8); // printed "115 - 135" and "135 - 159" overlap
  assert.equal(originalPointsForScore(2, 224), 16);
  assert.equal(originalPointsForScore(2, 225), 20);
  assert.equal(originalPointsForScore(2, 114), 0);
  assert.equal(originalPointsForScore(1, 8124), 4);
  assert.equal(originalPointsForScore(1, 8125), 8);
  assert.equal(originalPointsForScore(4, 9999), 12);
  assert.equal(originalPointsForScore(4, 10000), 16); // printed "10,000=14,999"
});

check("T5 time bands: 4:00 exactly → 16, 3:59 → 20 (spec §9)", () => {
  assert.equal(originalPointsForScore(5, 240), 16);
  assert.equal(originalPointsForScore(5, 239), 20);
  assert.equal(originalPointsForScore(5, 270), 16);
  assert.equal(originalPointsForScore(5, 271), 12);
  assert.equal(originalPointsForScore(5, 330), 8);
  assert.equal(originalPointsForScore(5, 331), 4);
  assert.equal(originalPointsForScore(5, 360), 4);
  assert.equal(originalPointsForScore(5, 361), 0);
});

// ── Spec §9 fixtures: female, 35–39, Dec 2026 ─────────────────────────────────────────────

const t1 = { test: 1, benchLb: 105, pullups: 14, variant: "kipping_or_butterfly" };
const t2 = { test: 2, loadLb: 85, variant: "unbroken" };
const t4 = { test: 4, deadliftLb: 205, reps: 3, variant: "deficit_hspu" };
const t5 = { test: 5, timeSeconds: 7 * 60 + 41, runMeters: 800, thrusterLb: 55, variant: "pullup" };

check("T1 fixture: 105 × 14 = 1,470, outside the table", () => {
  assert.equal(scoreTest(t1).score, 1470);
  assert.equal(scoreFormula(t1), "105 × 14 = 1,470");
  assert.deepEqual(layerA(t1), { comparable: true, points: 0, outsideTable: true });
});

check("T1 fixture: Layer D uses 0.70 on the load threshold only", () => {
  assert.equal(WOMEN_LOAD_FACTOR, 0.7);
  const d = layerD(t1, "female");
  assert.equal(d.applies, true);
  assert.equal(d.adjusted, true);
  assert.deepEqual(d.thresholds, [4200, 5687.5, 7350, 9187.5, 11200]);
  assert.equal(d.points, 0);
  // Reps aren't adjusted: 150 × 28 = 4,200 just reaches the adjusted 4-point bar.
  assert.equal(layerD({ ...t1, benchLb: 150, pullups: 28 }, "female").points, 4);
  assert.equal(layerD(t1, "male").applies, false);
});

check("T2 fixture: 85 lb unbroken → 0 points, comparable", () => {
  const a = layerA(t2);
  assert.equal(a.comparable, true);
  assert.equal(a.points, 0);
  assert.equal(layerD(t2, "female").points, 4); // 85 ≥ 115 × 0.7 = 80.5
  assert.equal(layerA({ ...t2, variant: "broken", breaks: 2 }).comparable, false);
});

check("T4 fixture: (shallow) deficit HSPU → Not comparable", () => {
  const a = layerA(t4);
  assert.equal(a.comparable, false);
  assert.match(a.reason, /^Not comparable/);
  assert.equal(layerA({ ...t4, variant: "hspu_no_deficit" }).comparable, false);
  // The 2003 standard: "The handstand push-ups must bring the ears below the hands".
  assert.equal(layerA({ ...t4, variant: "deficit_hspu_deep" }).comparable, true);
  assert.equal(layerA({ ...t4, variant: "deficit_hspu_deep", deadliftLb: 350, reps: 10 }).points, 4);
});

check("T5 fixture: 800 m / 55 lb / pull-ups → no 2003 points", () => {
  assert.equal(layerA(t5).comparable, false);
  assert.equal(layerD(t5, "female").applies, false);
  assert.equal(layerA({ ...t5, thrusterLb: 75, variant: "l_pullup" }).comparable, true);
  assert.equal(layerA({ ...t5, thrusterLb: 75, variant: "l_pullup", runMeters: 600 }).comparable, false);
  // 34 kg = 75 lb within tolerance, so a kg bar counts.
  assert.equal(layerA({ ...t5, thrusterLb: kgToLb(34), variant: "l_pullup" }).comparable, true);
});

check("T3 comparability: ring muscle-ups only", () => {
  const t3 = { test: 3, squatLowest: 12, reps: 5, variant: "ring_mu" };
  assert.equal(scoreTest(t3).score, 60);
  assert.equal(layerA(t3).comparable, true);
  assert.equal(layerA({ ...t3, variant: "bar_mu" }).comparable, false);
  // Layer D leaves T3 untouched.
  const d = layerD(t3, "female");
  assert.equal(d.adjusted, false);
  assert.equal(d.points, 0);
});

check("totals: only when all five are comparable", () => {
  const t3 = { test: 3, squatLowest: 12, reps: 5, variant: "ring_mu" };
  const t4deep = { ...t4, variant: "deficit_hspu_deep" };
  const t5rx = { ...t5, thrusterLb: 75, variant: "l_pullup" };
  assert.equal(originalTotal({ 1: t1, 2: t2, 3: t3, 4: t4deep }), null);
  assert.equal(originalTotal({ 1: t1, 2: t2, 3: t3, 4: t4, 5: t5rx }), null);
  assert.equal(originalTotal({ 1: t1, 2: t2, 3: t3, 4: t4deep, 5: t5rx }), 0);
  assert.equal(estimateTotal({ 1: t1, 2: t2, 3: t3, 4: t4deep, 5: t5rx }, "female"), 4);
});

// ── Variant keys: mixed variants never share a bucket ─────────────────────────────────────

check("variant keys", () => {
  assert.equal(variantKey(t5), "t5|thr=55|pu=pullup|run=800");
  assert.equal(variantKey(t1), "t1|pu=kipping_or_butterfly");
  assert.equal(variantKey({ ...t5, thrusterLb: kgToLb(25) }), variantKey(t5)); // 25 kg ≈ 55 lb
  assert.notEqual(variantKey({ ...t5, thrusterLb: 65 }), variantKey(t5));
  assert.notEqual(variantKey({ ...t5, runMeters: 600 }), variantKey(t5));
  assert.notEqual(variantKey({ ...t1, variant: "strict" }), variantKey(t1));
  assert.notEqual(variantKey({ ...t2, variant: "broken", breaks: 1 }), variantKey(t2));
  assert.equal(variantKey({ ...t4, variant: "strict_press_sub", pressLb: 45 }), "t4|hspu=strict_press_sub|press=45");
  assert.notEqual(variantKey({ ...t4, variant: "strict_press_sub", pressLb: 65 }), variantKey({ ...t4, variant: "strict_press_sub", pressLb: 45 }));
  assert.equal(bucketLoad(85), 85);
  assert.equal(bucketLoad(83), 85);
  assert.equal(bucketLoad(57), 55);
});

check("mixed variants never share a percentile bucket", () => {
  // The API fetches rows by exact variant key; simulate a mixed table.
  const rows = [
    ...Array.from({ length: 40 }, (_, i) => ({ key: "t1|pu=kipping_or_butterfly", ageGroup: "35-39", score: 1000 + i * 50, components: {} })),
    ...Array.from({ length: 40 }, (_, i) => ({ key: "t1|pu=banded", ageGroup: "35-39", score: 100 + i, components: {} })),
  ];
  const mine = variantKey({ ...t1, variant: "banded" });
  const bucket = rows.filter((r) => r.key === mine);
  assert.equal(bucket.length, 40);
  const r = bucketPercentile(bucket, { ageGroup: "35-39", metric: "score", value: 120 });
  assert.equal(r.status, "ok");
  assert.equal(r.n, 40);
});

// ── Percentiles ───────────────────────────────────────────────────────────────────────────

check("mid-rank percentile with ties", () => {
  assert.equal(midRankPercentile([1, 2, 3, 4], 3), 62.5); // beats 2, ties 1 → 2.5/4
  assert.equal(midRankPercentile([10, 10, 10, 10], 10), 50);
  assert.equal(midRankPercentile([1, 2, 3, 4], 5), 100);
  assert.equal(midRankPercentile([300, 320, 340, 360], 330, true), 50); // time: lower is better
});

check("n < 30 falls back to all ages, then an early read, then says not enough data", () => {
  const mk = (n, ageGroup) => Array.from({ length: n }, (_, i) => ({ ageGroup, score: i, components: { load: i } }));
  // 30 in the age group: use it.
  let r = bucketPercentile([...mk(30, "35-39"), ...mk(10, "40-44")], { ageGroup: "35-39", metric: "score", value: 15 });
  assert.deepEqual([r.status, r.bucket, r.n, r.early], ["ok", "age", 30, undefined]);
  // 12 in the age group, 40 overall: fall back.
  r = bucketPercentile([...mk(12, "35-39"), ...mk(28, "18-34")], { ageGroup: "35-39", metric: "score", value: 15 });
  assert.deepEqual([r.status, r.bucket, r.n, r.early], ["ok", "all_ages", 40, undefined]);
  // 12 + 10 = 22 overall: under 30, so an early read on all ages.
  r = bucketPercentile([...mk(12, "35-39"), ...mk(10, "18-34")], { ageGroup: "35-39", metric: "score", value: 15 });
  assert.deepEqual([r.status, r.bucket, r.n, r.early], ["ok", "all_ages", 22, true]);
  // 5 + 4 = 9: under the early threshold, not enough anywhere.
  r = bucketPercentile([...mk(5, "35-39"), ...mk(4, "18-34")], { ageGroup: "35-39", metric: "score", value: 15 });
  assert.deepEqual(r, { status: "insufficient", n: 5, nAllAges: 9 });
  assert.equal(MIN_N, 30);
  assert.equal(EARLY_MIN_N, 10);
});

check("seed rows with an unknown age count only in all ages", () => {
  const mk = (n, ageGroup) => Array.from({ length: n }, (_, i) => ({ ageGroup, score: i, components: {} }));
  // An athlete whose age group is literally "unknown" still never gets the unknown rows as "their" bucket.
  const r = bucketPercentile([...mk(40, UNKNOWN_AGE_GROUP)], { ageGroup: UNKNOWN_AGE_GROUP, metric: "score", value: 15 });
  assert.equal(r.bucket, "all_ages");
  const s = bucketPercentile([...mk(25, UNKNOWN_AGE_GROUP), ...mk(5, "35-39")], { ageGroup: "35-39", metric: "score", value: 3 });
  assert.deepEqual([s.status, s.bucket, s.n], ["ok", "all_ages", 30]);
});

check("bench, deadlift and Tabata squats pool every variant; scores and the other half don't", () => {
  const kip = variantKey({ ...t1, variant: "kipping_or_butterfly" });
  const banded = variantKey({ ...t1, variant: "banded" });
  const rows = [
    ...Array.from({ length: 6 }, (_, i) => ({ ageGroup: "35-39", variantKey: kip, score: (100 + i * 10) * 10, components: { load: 100 + i * 10, reps: 10 } })),
    ...Array.from({ length: 6 }, (_, i) => ({ ageGroup: "35-39", variantKey: banded, score: (80 + i * 10) * 8, components: { load: 80 + i * 10, reps: 8 } })),
  ];
  const p = testPercentiles(rows, { test: 1, variantKey: banded, ageGroup: "35-39", score: 105 * 14, components: { load: 105, reps: 14 }, lowerIsBetter: false });
  // Bench: 12 rows across both pull-up styles → early read, pooled.
  assert.deepEqual([p.components.load.status, p.components.load.n, p.components.load.pooled, p.components.load.early], ["ok", 12, true, true]);
  // Pull-ups and the score: only the 6 banded rows → not enough.
  assert.deepEqual([p.components.reps.status, p.components.reps.nAllAges], ["insufficient", 6]);
  assert.deepEqual([p.score.status, p.score.nAllAges], ["insufficient", 6]);
  assert.equal(anyEarly({ 1: p }), true);
  // T2 has nothing pooled: its load is its score.
  const t2rows = rows.map((r) => ({ ...r, variantKey: r.variantKey === kip ? "t2|style=unbroken" : "t2|style=broken" }));
  const q = testPercentiles(t2rows, { test: 2, variantKey: "t2|style=broken", ageGroup: "35-39", score: 85, components: { load: 85 }, lowerIsBetter: false });
  assert.equal(q.components.load.status, "insufficient");
});

check("component percentiles come from the same bucket", () => {
  const rows = Array.from({ length: 40 }, (_, i) => ({ ageGroup: "35-39", score: (60 + i) * (5 + (i % 10)), components: { load: 60 + i, reps: 5 + (i % 10) } }));
  const p = testPercentiles(rows, { ageGroup: "35-39", score: 1470, components: { load: 105, reps: 14 }, lowerIsBetter: false });
  assert.equal(p.components.load.status, "ok");
  assert.equal(p.components.load.percentile, 100);
  assert.equal(p.components.reps.percentile, 95); // 14 ties the 4 rows at 14 → (36 + 2) / 40
});

// ── Layer B ───────────────────────────────────────────────────────────────────────────────

check("bodyweight ratios", () => {
  assert.deepEqual(bodyweightRatio(t1, 140), { key: "bench_bw", label: "Bench ÷ bodyweight", value: 0.75 });
  assert.equal(bodyweightRatio(t1), null);
  assert.equal(bodyweightRatio({ test: 3, squatLowest: 10, reps: 1, variant: "ring_mu" }, 140), null);
  assert.equal(scoreTest(t1, 140).components.load_bw, 0.75);
});

// ── Profile ───────────────────────────────────────────────────────────────────────────────

const ok = (percentile) => ({ status: "ok", percentile, n: 40, bucket: "age" });
const none = { status: "insufficient", n: 3, nAllAges: 9 };

check("domain weights match spec §5.1", () => {
  const w = Object.fromEntries(DOMAINS.map((d) => [d.key, Object.fromEntries(Object.entries(d.weights).map(([t, c]) => [t, c.weight]))]));
  assert.deepEqual(w.strength, { 1: 0.35, 2: 0.15, 4: 0.5 });
  assert.deepEqual(w.gymnastics, { 1: 0.3, 3: 0.5, 4: 0.5, 5: 0.2 });
  assert.deepEqual(w.glycolytic, { 1: 0.15, 2: 0.4, 3: 0.6, 4: 0.15, 5: 0.4 });
  assert.deepEqual(w.oxidative, { 3: 0.2, 5: 0.6 });
});

check("profile renders with partial data", () => {
  const percentiles = {
    1: { score: ok(30), components: { load: ok(18), reps: ok(70) } },
    2: { score: ok(55), components: {} },
    5: { score: none, components: {} },
  };
  const d = Object.fromEntries(domainScores(percentiles).map((x) => [x.key, x]));
  // Strength: (18 × 0.35 + 55 × 0.15) / 0.5 = 29.1
  assert.equal(d.strength.value, 29.1);
  assert.deepEqual(d.strength.tests, [1, 2]);
  assert.equal(d.oxidative.value, null);
  assert.equal(d.power.value, 55);
  assert.equal(overallPercentile(percentiles).value, null); // only 2 valid
});

check("weakest link + overall percentile", () => {
  const inputs = { 1: t1, 2: t2, 4: { ...t4, variant: "deficit_hspu_deep" }, 5: t5 };
  const percentiles = {
    1: { score: ok(30), components: { load: ok(18), reps: ok(70) } },
    2: { score: ok(55), components: {} },
    4: { score: ok(60), components: { load: ok(65), reps: ok(52) } },
    5: { score: ok(61), components: {} },
  };
  assert.equal(overallPercentile(percentiles).value, 57.5);
  const w = weakestLink(domainScores(percentiles), componentPoints(inputs, percentiles));
  assert.equal(w.component.label, "Bench press 1RM");
  assert.equal(w.othersMedian, 61);
  assert.equal(w.sentence, "Pressing strength is your limiter: your bench press 1RM percentile is 18 vs. a median of 61 across your other components.");
  const notes = balanceNotes(inputs, percentiles);
  assert.equal(notes.length, 1);
  assert.equal(notes[0].weaker, "Bench press 1RM");
  assert.equal(notes[0].sentence.startsWith("Bench press 1RM (18th percentile) is holding back your pull-ups (70th)."), true);
});

check("ordinals", () => {
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 71, 101, 112].map(ordinal), ["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd", "71st", "101st", "112th"]);
  assert.equal(ordinal(70.6), "71st");
});

check("retest date + .ics", () => {
  assert.equal(addMonths("2026-12-09", 3), "2027-03-09");
  assert.equal(addMonths("2026-11-30", 3), "2027-02-28");
  const ics = retestIcs({ date: "2027-03-09", url: "https://www.shredstack.net/tools/fitness-test", uid: "abc", now: new Date("2026-12-09T12:00:00Z") });
  assert.match(ics, /DTSTART;VALUE=DATE:20270309\r\n/);
  assert.match(ics, /DTEND;VALUE=DATE:20270310\r\n/);
  assert.match(ics, /DTSTAMP:20261209T120000Z/);
  assert.ok(ics.startsWith("BEGIN:VCALENDAR\r\n") && ics.endsWith("END:VCALENDAR\r\n"));
});

// ── Input parsing + validation ────────────────────────────────────────────────────────────

check("time parsing", () => {
  assert.equal(parseTime("7:41"), 461);
  assert.equal(parseTime("07:05"), 425);
  assert.equal(parseTime("461"), 461);
  assert.equal(parseTime("7:61"), undefined);
  assert.equal(formatTime(461), "7:41");
  assert.equal(ageGroupFor(37), "35-39");
  assert.equal(ageGroupFor(17), "u18");
  assert.equal(ageGroupFor(64), "60+");
});

check("validation rejects typos and flags outliers", () => {
  assert.ok(validateTest({ test: 1, benchLb: 1050, pullups: 3, variant: "strict" }).errors.length > 0);
  assert.ok(validateTest({ test: 1, benchLb: 105, pullups: 3.5, variant: "strict" }).errors.length > 0);
  assert.ok(validateTest({ test: 5, timeSeconds: 60, runMeters: 800, thrusterLb: 55, variant: "pullup" }).errors.length > 0);
  assert.ok(validateTest({ test: 5, timeSeconds: 300, runMeters: 400, thrusterLb: 55, variant: "pullup" }).errors.length > 0);
  assert.ok(validateTest({ test: 9 }).errors.length > 0);
  const flagged = validateTest({ test: 1, benchLb: 400, pullups: 10, variant: "strict" }, 150);
  assert.equal(flagged.errors.length, 0);
  assert.equal(flagged.flags.length, 1);
  const p = parseTestInput({ test: 3, squatLowest: 10, variant: "pullups_plus_dips", pullups: 30, dips: 25 });
  assert.equal(p.input.reps, 55);
});

check("seed CSV", () => {
  assert.deepEqual(parseCsv('a,b\n"x, y","say ""hi"""\r\n'), [["a", "b"], ["x, y", 'say "hi"']]);
  const csv = [
    "athlete,sex,age,bodyweight_lb,test,variant,load_lb,reps,squat_lowest,time,thruster_lb",
    "a1,F,37,140,1,kipping_or_butterfly,105,14,,,",
    "a1,F,37,140,5,pullup,,,,7:41,55",
    "a2,M,,,2,,185,,,,",
    "a3,X,30,,2,,185,,,,",
    "a1,F,37,140,1,strict,100,10,,,",
  ].join("\n");
  const r = parseSeedCsv(csv);
  assert.equal(r.rows, 5);
  assert.equal(r.athletes.length, 1); // a2 has no age → no age group
  assert.equal(r.athletes[0].results.length, 2);
  assert.equal(r.athletes[0].profile.ageGroup, "35-39");
  assert.equal(r.errors.length, 3);

  const r2 = parseSeedCsv(
    [
      "athlete,sex,age,age_group,test,division,variant,load_lb,reps",
      "c1,F,,unknown,1,rx,,105,14", // no stated age: kept, all-ages only
      "c2,M,,,1,rx,,185,20", // no age and not marked unknown: rejected
      "c3,M,40,,1,scaled,,135,12", // scaled with a blank variant would import as RX: rejected
      "c4,M,40,,1,scaled,banded,135,12",
    ].join("\n")
  );
  assert.deepEqual(r2.athletes.map((a) => [a.key, a.profile.ageGroup, a.results[0].variant]), [
    ["c1", UNKNOWN_AGE_GROUP, "kipping_or_butterfly"],
    ["c4", "40-44", "banded"],
  ]);
  assert.equal(r2.errors.length, 2);
  assert.match(r2.errors[1].message, /scaled row needs its variant/);
});

check("summary puts every layer together", () => {
  const s = buildSummary({
    eventSlug: "crossfit-hfay-2026",
    profile: { sex: "female", ageGroup: "35-39", bodyweightLb: 140 },
    inputs: { 1: t1, 4: t4 },
    percentiles: {},
  });
  assert.equal(s.testsEntered, 2);
  assert.equal(s.tests[0].formula, "105 × 14 = 1,470");
  assert.equal(s.tests[0].layerB.value, 0.75);
  assert.equal(s.tests[0].layerC.score.status, "insufficient");
  assert.equal(s.tests[1].layerA.comparable, false);
  assert.equal(s.original.total, null);
  assert.deepEqual(s.profileShape.unmeasured, ["Flexibility", "Speed"]);
});

// ── "Email me my results" report ────────────────────────────────────────────────────────

const { buildResultsEmail, esc } = await import("@/lib/fitness-test/email");
const emailBase = {
  profile: { sex: "female", ageGroup: "35-39", bodyweightLb: 140 },
  division: "rx",
  units: "lb",
  showEstimate: false,
  today: "2026-12-09",
  retestDate: "2027-03-09",
  icsAttached: true,
  links: { tool: "https://example.test/tool", methodology: "https://example.test/m", allTools: "https://example.test/tools", home: "https://example.test/" },
  moreTools: [{ emoji: "🔥", name: "Readiness <b>", tagline: "A & B", url: "https://example.test/r" }],
};
const okP = (percentile, n = 40, extra = {}) => ({ status: "ok", percentile, n, bucket: "age", ...extra });

check("email: partial report before the profile unlocks", () => {
  const e = buildResultsEmail({ ...emailBase, inputs: { 1: t1, 2: t2 }, percentiles: {} });
  assert.equal(e.subject, "Your “How Fit Are You?” results (2 of 5 tests)");
  assert.match(e.html, /Log 1 more test to unlock your profile/);
  assert.doesNotMatch(e.html, /Your weakest link/);
  assert.match(e.html, /105 × 14 = 1,470/);
  assert.match(e.text, /Not enough data yet \(n = 0\)/);
  assert.match(e.html, /Outside the 2003 elite men&#39;s table/);
  assert.match(e.text, /Bench ÷ bodyweight: 0\.75×/);
  assert.match(e.html, /retest-how-fit-are-you\.ics/);
  assert.match(e.text, /March 9, 2027/);
});

check("email: full profile with weakest link, early reads and pooled components", () => {
  const e = buildResultsEmail({
    ...emailBase,
    showEstimate: true,
    inputs: { 1: t1, 2: t2, 4: t4, 5: t5 },
    percentiles: {
      1: { score: okP(30), components: { load: okP(20, 50, { pooled: true }), reps: okP(70) } },
      2: { score: okP(55, 12, { bucket: "all_ages", early: true }), components: {} },
      4: { score: okP(60), components: { load: okP(65), reps: okP(40) } },
      5: { score: okP(45), components: {} },
    },
  });
  assert.equal(e.subject, "Your “How Fit Are You?” results (4 of 5 tests)");
  assert.match(e.html, /Your weakest link/);
  assert.match(e.preheader, /Pressing strength is your limiter/);
  assert.match(e.text, /Early read: only 12 comparable results so far/);
  assert.match(e.text, /Ranked across every pull-up style/);
  assert.match(e.text, /Overall percentile: 50th/); // median of 30, 55, 60, 45 → 50
  assert.match(e.text, /Estimate \(not a CrossFit standard\)/);
  assert.match(e.text, /Not measured by this test/);
});

check("email: escapes everything it puts in HTML", () => {
  assert.equal(esc(`<a href="x">'&'</a>`), "&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
  const e = buildResultsEmail({ ...emailBase, inputs: { 1: t1 }, percentiles: {} });
  assert.match(e.html, /Readiness &lt;b&gt;/);
  assert.match(e.html, /A &amp; B/);
  assert.doesNotMatch(e.html, /Readiness <b>/);
});

check("email: says so when the community data was unreachable", () => {
  const e = buildResultsEmail({ ...emailBase, inputs: { 2: t2 }, percentiles: {}, percentilesUnavailable: true });
  assert.match(e.text, /Community percentiles were unavailable when this was sent/);
  assert.doesNotMatch(e.text, /Not enough data yet/);
});

console.log(`\ncheck-fitness-test: ${passed} checks passed`);
