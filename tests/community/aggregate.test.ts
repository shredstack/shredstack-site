/**
 * Stage A of community percentiles (D-100 to D-103): who and what counts, values, dedupe, quantiles, the tail
 * rule, suppression and merges. Pure; synthetic rows only.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { bundledLibrary } from "@/lib/fitness-profile/bundled-library";
import {
  athleteCounts,
  buildCommunityTable,
  communityBenchmarkValue,
  communityObservations,
  repsPerRound,
  windowStartMonth,
} from "@/lib/fitness-profile/community/aggregate";
import { COMMUNITY_CONSENT_VERSIONS, COMMUNITY_METRICS, COMMUNITY_WINDOW_MONTHS, EARLY_MIN_N, MIN_N } from "@/lib/fitness-profile/community/config";
import { CommunityTableSchema, communityTableProblems } from "@/lib/fitness-profile/community/format";
import { METRIC_MAP } from "@/lib/fitness-profile/population/config";
import { storedGrid } from "@/lib/reference-data/aggregate";
import { METRICS, TAIL_K } from "@/lib/reference-data/config";
import { serializeTable } from "@/lib/reference-data/format";
import { allStrings, athlete, benchRow, BUILT, liftRow, looksLikeId, many, shuffled, VERSION } from "./helpers";

const lib = bundledLibrary();
const build = (rows: Parameters<typeof buildCommunityTable>[0]) => buildCommunityTable(rows, { built: BUILT, version: VERSION }, lib);
const rowsOf = (rows: Parameters<typeof buildCommunityTable>[0]) => build(rows).table?.rows ?? [];
const squats = (n: number, o = {}, start = 1) => many(n, (a, i) => liftRow(a, "front-squat", 100 + i * 5), o, start);

// ── Config ──────────────────────────────────────────────────────────────────────────────────

test("config: every library lift and every benchmark except the test week's, and nothing else", () => {
  const expected = [...lib.lifts.keys(), ...[...lib.benchmarks.values()].filter((b) => b.kind !== "test-week").map((b) => b.slug)].sort();
  assert.deepEqual(Object.keys(COMMUNITY_METRICS).sort(), expected);
  for (const [slug, d] of Object.entries(COMMUNITY_METRICS)) {
    if (d.kind === "benchmark") assert.equal(d.scoreType, lib.benchmarks.get(slug)!.score_type, slug);
    const ref = METRICS[slug as keyof typeof METRICS];
    if (ref) {
      assert.equal(d.direction, ref.direction, slug);
      assert.equal(d.bodyweight, ref.bodyweight, slug);
    }
    if (METRIC_MAP[slug]?.singlesOnly) assert.equal(d.singlesOnly, true, `${slug}: D-049 singles stay singles`);
  }
  assert.equal(COMMUNITY_WINDOW_MONTHS, 24);
  assert.equal(EARLY_MIN_N, 10);
  assert.equal(MIN_N, 30);
});

test("window: the build month and the 23 before it", () => {
  assert.equal(windowStartMonth("2026-12-11"), "2025-01-01");
  assert.equal(windowStartMonth("2027-01-01"), "2025-02-01");
});

// ── Who counts (D-100) ──────────────────────────────────────────────────────────────────────

test("who counts: a current yes, a sex, never under 13", () => {
  const base = athlete(1);
  assert.equal(athleteCounts(base), true);
  assert.equal(athleteCounts({ ...base, consentVersion: "2026-12-10.draft" }), false, "an older card waits for a new answer");
  assert.equal(athleteCounts({ ...base, consentVersion: "legacy-d018-import-sharing" }), false, "earlier sharers who haven't answered (D-070)");
  assert.equal(athleteCounts({ ...base, sex: null }), false);
  assert.equal(athleteCounts({ ...base, age: 12 }), false);
  assert.equal(athleteCounts({ ...base, age: 13 }), true);
});

// ── What counts (D-101, D-102) ──────────────────────────────────────────────────────────────

test("what counts: logged evidence from an import only, within the window", () => {
  const a = athlete(1);
  const counted = (r: ReturnType<typeof liftRow>) => communityObservations([r], BUILT, lib).observations.length === 1;
  assert.equal(counted(liftRow(a, "front-squat", 150)), true);
  assert.equal(counted(liftRow(a, "front-squat", 150, { provenance: "self_report" })), false, "self-reports are left out");
  assert.equal(counted(liftRow(a, "front-squat", 150, { sourceKind: "manual" })), false, "manual entries are left out even if marked logged");
  assert.equal(counted(liftRow(a, "front-squat", 150, { kind: "lift_e1rm" })), false, "derived kinds from migration 0024 are left out");
  assert.equal(counted(liftRow(a, "front-squat", 150, { month: "2025-01-01" })), true, "24th month back counts");
  assert.equal(counted(liftRow(a, "front-squat", 150, { month: "2024-12-01" })), false, "25th month back doesn't");
  assert.equal(counted(liftRow(a, "front-squat", 150, { month: "2027-01-01" })), false, "a future month doesn't");
  assert.equal(counted(liftRow(a, "not-a-lift", 150)), false);
});

test("lift values: e1RM from made max-effort sets of ≤ 5 reps; Olympic lifts from singles; kg converted", () => {
  const a = athlete(1);
  const value = (r: ReturnType<typeof liftRow>) => communityObservations([r], BUILT, lib).observations[0]?.value ?? null;
  assert.equal(value(liftRow(a, "front-squat", 150)), 150);
  assert.equal(value(liftRow(a, "front-squat", 150, { reps: 3 })), 165);
  assert.equal(value(liftRow(a, "front-squat", 150, { reps: 6 })), null, "6 reps is too many for an e1RM");
  assert.equal(value(liftRow(a, "front-squat", 150, { flags: { made: true, max_effort: false } })), null, "a class-set floor never counts (D-062)");
  assert.equal(value(liftRow(a, "front-squat", 150, { flags: { made: false, max_effort: true } })), null, "a miss never counts");
  assert.equal(value(liftRow(a, "power-clean", 150, { reps: 1 })), 150);
  assert.equal(value(liftRow(a, "power-clean", 150, { reps: 2 })), null, "Olympic lifts: singles only");
  assert.ok(Math.abs(value(liftRow(a, "front-squat", 100, { unit: "kg" }))! - 220.462) < 0.01);
});

test("benchmark values: Rx, as written, single effort; rounds + reps as total reps", () => {
  const a = athlete(1);
  const value = (r: ReturnType<typeof benchRow>) => communityObservations([r], BUILT, lib).observations[0]?.value ?? null;
  assert.equal(value(benchRow(a, "row-2000m", 480)), 480);
  assert.equal(value(benchRow(a, "row-2000m", 480, { division: "scaled" })), null);
  assert.equal(value(benchRow(a, "murph", 2700, { flags: { modified: true } })), null);
  assert.equal(value(benchRow(a, "row-500m", 95, { flags: { interval: true } })), null);
  assert.equal(value(benchRow(a, "row-2000m", 480, { unit: "reps" })), null, "the unit must match the score type");
  assert.equal(repsPerRound(lib, "cindy"), 30);
  assert.equal(value(benchRow(a, "cindy", 15010, { unit: "rounds_reps" })), 460);
  assert.equal(communityBenchmarkValue("cindy", 15030, lib), null, "30 extra reps is a whole round: unreadable");
  assert.equal(value(benchRow(a, "bike-max-cal-1min", 28, { unit: "calories" })), 28);
});

// ── Buckets, suppression, the tail rule (D-103) ─────────────────────────────────────────────

test("suppression: under EARLY_MIN_N people nothing is written; 10 or 11 keep only a median, so nothing either", () => {
  assert.equal(build(squats(9)).table, null);
  assert.equal(build(squats(10)).table, null);
  assert.equal(build(squats(11)).table, null);
  assert.deepEqual(storedGrid(11), [50]);
});

test("early read: 12–29 people give an all-ages row only, with the tail rule's middle points", () => {
  for (const n of [12, 20, 29]) {
    const rows = rowsOf(squats(n));
    assert.equal(rows.length, 1, `n = ${n}`);
    assert.equal(rows[0].age_group, "all");
    assert.equal(rows[0].bw_band, null);
    assert.equal(rows[0].n, n);
    assert.deepEqual(rows[0].q.map((x) => x[0]), storedGrid(n));
  }
  assert.deepEqual(rowsOf(squats(12))[0].q.map((x) => x[0]), [45, 50, 55]);
});

test("full rows: 30 in one age group gives that row plus all ages; bodyweight bands only with 30 in the band", () => {
  const rows = rowsOf(squats(30));
  assert.deepEqual(rows.map((r) => `${r.age_group}/${r.bw_band}`).sort(), ["35-39/140-149lb", "35-39/null", "all/140-149lb", "all/null"]);
  const mixed = rowsOf([...squats(20), ...squats(10, { bodyweightLb: 180 }, 21)]);
  assert.deepEqual(mixed.map((r) => `${r.age_group}/${r.bw_band}`).sort(), ["35-39/null", "all/null"], "20 + 10 split across bands: no band row");
});

test("merges: too few 60+ athletes join 55–59 as 55+; u18 and 18–34 never merge", () => {
  const rows = rowsOf([...squats(20, { ageGroup: "55-59" }), ...squats(10, { ageGroup: "60+" }, 21)]);
  assert.ok(rows.some((r) => r.age_group === "55+" && r.n === 30 && r.bw_band === null));
  assert.ok(!rows.some((r) => r.age_group === "60+" || r.age_group === "55-59"));
  const young = rowsOf([...squats(20, { ageGroup: "u18", age: 15 }), ...squats(20, { ageGroup: "18-34" }, 21)]);
  assert.deepEqual(young.filter((r) => r.bw_band === null).map((r) => r.age_group), ["all"]);
});

test("one value per person per bucket: their best", () => {
  const rows = many(12, (a, i) => liftRow(a, "front-squat", 100 + i));
  const again = many(12, (a, i) => liftRow(a, "front-squat", 50 + i, { reps: 1 }));
  const r = rowsOf([...rows, ...again])[0];
  assert.equal(r.n, 12);
  assert.deepEqual(r.q, rowsOf(rows)[0].q, "the lower repeats change nothing");
  const times = many(12, (a, i) => benchRow(a, "row-2000m", 500 + i));
  const slower = many(12, (a, i) => benchRow(a, "row-2000m", 600 + i));
  assert.deepEqual(rowsOf([...times, ...slower])[0].q, rowsOf(times)[0].q, "for times the lowest is best");
});

test("every built row passes the publish checks: n ≥ EARLY_MIN_N, the tail rule, no p0 or p100", () => {
  const rows = [
    ...squats(45),
    ...squats(31, { sex: "male", ageGroup: "18-34", bodyweightLb: 190 }),
    ...many(14, (a, i) => benchRow(a, "row-2000m", 450 + i * 3)),
    ...many(33, (a, i) => benchRow(a, "cindy", (12 + (i % 8)) * 1000 + (i % 30), { unit: "rounds_reps" }), {}, 100),
  ];
  const { table, athletes } = build(rows);
  assert.ok(table);
  assert.equal(athletes, 45 + 31 + 33, "the 14 rowers are athletes 1–14, already counted");
  assert.deepEqual(communityTableProblems(table), []);
  for (const r of table.rows) {
    assert.ok(r.n >= EARLY_MIN_N);
    for (const [p] of r.q) assert.ok((r.n * Math.min(p, 100 - p)) / 100 >= TAIL_K);
  }
  CommunityTableSchema.parse(JSON.parse(serializeTable(table)));
});

test("determinism: the same rows in any order give the same bytes", () => {
  const rows = [...squats(40), ...many(15, (a, i) => benchRow(a, "row-2000m", 450 + i * 3), { sex: "male" })];
  assert.equal(serializeTable(build(shuffled(rows)).table!), serializeTable(build(rows).table!));
});

// ── Leak test ───────────────────────────────────────────────────────────────────────────────

test("leak: no athlete id, month, name or free text reaches a table; unknown keys fail the schema", () => {
  const rows = [...squats(40), ...many(15, (a, i) => benchRow(a, "row-2000m", 450 + i * 3, { month: "2026-07-01" }))];
  const text = serializeTable(build(rows).table!);
  const json = JSON.parse(text);
  for (const r of rows) assert.ok(!text.includes(r.athleteId));
  assert.ok(!allStrings(json).some(looksLikeId), "nothing that looks like an id");
  assert.ok(!text.includes("2026-11-01") && !text.includes("2026-07-01"), "no evidence month");
  assert.ok(!/"month"|"athlete|"person"|"name"/.test(text));
  // The consent card's version label (filters.consent_versions) is a card version, not anyone's date.
  const withoutCardVersions = COMMUNITY_CONSENT_VERSIONS.reduce((t, v) => t.split(v).join(""), text);
  const dates = withoutCardVersions.match(/\d{4}-\d{2}-\d{2}/g) ?? [];
  assert.deepEqual([...new Set(dates)], [BUILT], "the build date is the only date");
  assert.throws(() => CommunityTableSchema.parse({ ...json, athlete_ids: [] }));
  assert.throws(() => CommunityTableSchema.parse({ ...json, rows: [{ ...json.rows[0], person: "x" }] }));
  assert.throws(() => CommunityTableSchema.parse({ ...json, raw: [{ file: "x" }] }));
});

test("the publish checks catch an unsafe table", () => {
  const table = build(squats(40)).table!;
  const bad = (row: Partial<(typeof table.rows)[0]>) => communityTableProblems({ ...table, rows: [{ ...table.rows[0], ...row }] });
  assert.ok(bad({ n: 9, q: [[50, 120], [55, 125]] }).length > 0, "n below EARLY_MIN_N");
  assert.ok(bad({ n: 20, age_group: "35-39" }).some((p) => p.includes("all-ages")), "an early read outside all ages");
  assert.ok(bad({ n: 30, q: [[10, 100], [50, 120]] }).some((p) => p.includes("tail rule")), "a point with fewer than TAIL_K beyond it");
});
