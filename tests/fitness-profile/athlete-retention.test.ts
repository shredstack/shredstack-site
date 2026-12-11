/**
 * Phase 2d: the retention job (D-068, D-088, D-089) with the in-memory store and a fake clock. Athletes are
 * created through the real handlers so `last_active_at` moves exactly as it does in production.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { CONSENT_VERSION, type EvidenceRow } from "@/lib/fitness-profile/athlete";
import { handleAthleteDelete, handleAthleteSave, handleSourceSave, type AthleteDeps } from "@/lib/fitness-profile/athlete/handlers";
import {
  RETENTION_MAX_DELETES_PER_RUN,
  RETENTION_MONTHS,
  retentionCutoff,
  retentionLogLine,
  runRetention,
  selectExpiredAthletes,
} from "@/lib/fitness-profile/athlete/retention";
import { bundledLibrary } from "@/lib/fitness-profile/bundled-library";
import { MODEL_VERSION } from "@/lib/fitness-profile/score";
import { MemoryAthleteStore } from "./athlete-memory-store";
import { FakeClock } from "./helpers";

const lib = bundledLibrary();
const T0 = Date.UTC(2026, 11, 10, 18); // 2026-12-10 18:00 UTC
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const about = { sex: "female", age_group: "35-39", age: null, bodyweight: 140, units: "lb", is_13_or_older: null };

function setup(start = T0) {
  const clock = new FakeClock(start);
  const store = new MemoryAthleteStore();
  const deps: AthleteDeps = { store, now: clock.now, lib };
  const save = (athleteId: string) => handleAthleteSave({ athlete_id: athleteId, about, consent: { save: "yes", version: CONSENT_VERSION } }, deps);
  return { clock, store, deps, save };
}

const lift: EvidenceRow = { kind: "lift_set", key: "back-squat", step_id: null, value: 185, unit: "lb", reps: 1, division: null, month: "2026-11-01", confidence: null, provenance: "self_report", quality: null, flags: { made: true, max_effort: true } };
const manualBody = (athleteId: string, month: string) => ({
  athlete_id: athleteId,
  kind: "manual",
  versions: { generator: "shredstack-manual@1", schema_version: null, model_version: MODEL_VERSION, library_version: lib.version },
  window: { start: month, end: month },
  evidence: [{ ...lift, month }],
});

/** `months` calendar months after `ms` (UTC), as the cutoff counts them. */
const plusMonths = (ms: number, months: number) => {
  const d = new Date(ms);
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.getTime();
};

test("cutoff: 36 calendar months back, same time of day; missing days clamp to the month's end", () => {
  assert.equal(RETENTION_MONTHS, 36);
  assert.equal(retentionCutoff(T0).toISOString(), "2023-12-10T18:00:00.000Z");
  assert.equal(retentionCutoff(Date.UTC(2028, 1, 29, 4, 17)).toISOString(), "2025-02-28T04:17:00.000Z");
  assert.equal(retentionCutoff(Date.UTC(2029, 4, 31)).toISOString(), "2026-05-31T00:00:00.000Z");
  assert.equal(retentionCutoff(Date.UTC(2027, 0, 1)).toISOString(), "2024-01-01T00:00:00.000Z");
});

test("the exact boundary: 36 months to the millisecond is kept; one millisecond more is deleted", async () => {
  const { clock, store, save } = setup();
  await save(id(1));
  clock.ms = plusMonths(T0, 36);
  assert.deepEqual(await runRetention(store, clock.now()), { athletesDeleted: 0, v1OnlyIdsDeleted: 0, v1SubmissionsDeleted: 0, capped: false });
  assert.equal(store.athletes.has(id(1)), true);
  clock.ms += 1;
  assert.equal((await runRetention(store, clock.now())).athletesDeleted, 1);
  assert.equal(store.athletes.has(id(1)), false);
});

test("a recent save keeps an athlete: any save touches last_active_at", async () => {
  const { clock, store, deps, save } = setup();
  await save(id(1));
  await save(id(2));
  clock.ms = plusMonths(T0, 30);
  assert.equal((await handleSourceSave(manualBody(id(1), "2029-06-01"), deps)).status, 200, "a source save, not just About you");
  clock.ms = plusMonths(T0, 40);
  const r = await runRetention(store, clock.now());
  assert.equal(r.athletesDeleted, 1);
  assert.equal(store.athletes.has(id(1)), true, "active 10 months ago");
  assert.equal(store.athletes.has(id(2)), false, "inactive for 40 months");
});

test("the cascade is the athlete's own Delete: athlete, sources, evidence and v1 rows with that anon_id; others untouched", async () => {
  const { clock, store, deps, save } = setup();
  await save(id(1));
  await handleSourceSave(manualBody(id(1), "2026-11-01"), deps);
  store.v1.push({ anonId: id(1), userId: null, updatedAt: new Date(T0) }, { anonId: id(1), userId: null, updatedAt: new Date(T0) });
  clock.ms = plusMonths(T0, 20);
  await save(id(2));
  store.v1.push({ anonId: id(2), userId: null, updatedAt: new Date(clock.ms) });

  // What the athlete's own Delete would remove, measured on a copy.
  const twin = setup();
  await twin.save(id(1));
  await handleSourceSave(manualBody(id(1), "2026-11-01"), twin.deps);
  twin.store.v1.push({ anonId: id(1), userId: null, updatedAt: new Date(T0) }, { anonId: id(1), userId: null, updatedAt: new Date(T0) });
  await handleAthleteDelete({ athlete_id: id(1) }, twin.deps);

  clock.ms = plusMonths(T0, 37);
  const r = await runRetention(store, clock.now());
  assert.deepEqual(r, { athletesDeleted: 1, v1OnlyIdsDeleted: 0, v1SubmissionsDeleted: 2, capped: false });
  assert.deepEqual(store.deleted, [id(1)], "deleted through deleteAthlete, the same path as Delete");
  assert.deepEqual([...store.sources.keys()], [], "sources and their evidence go with the athlete");
  assert.deepEqual(store.v1.map((s) => s.anonId), [id(2)]);
  assert.equal(store.athletes.has(id(2)), true);
  assert.deepEqual([...twin.store.athletes.keys(), ...twin.store.sources.keys()], [], "the athlete's own Delete leaves the same state");
  assert.equal(twin.store.v1.length, 0);
});

test("v1 rows with no athlete row expire on their newest update (D-089); account and seed rows are never touched", async () => {
  const { store } = setup();
  const old = new Date(T0);
  const recent = new Date(plusMonths(T0, 30));
  store.v1.push(
    { anonId: id(10), userId: null, updatedAt: old }, // never answered the card: expires
    { anonId: id(11), userId: null, updatedAt: old },
    { anonId: id(11), userId: null, updatedAt: recent }, // one recent event keeps the id
    { anonId: null, userId: 7, updatedAt: old }, // a signed-in account's history (D-080)
    { anonId: null, userId: null, updatedAt: old } // a seed row
  );
  const r = await runRetention(store, plusMonths(T0, 37));
  assert.deepEqual(r, { athletesDeleted: 0, v1OnlyIdsDeleted: 1, v1SubmissionsDeleted: 1, capped: false });
  assert.deepEqual(store.deleted, [id(10)]);
  assert.equal(store.v1.length, 4);
});

test(`batched: at most ${RETENTION_MAX_DELETES_PER_RUN} ids a run, oldest first; the next runs finish the rest`, async () => {
  const { clock, store, save } = setup();
  for (let i = 0; i < 230; i++) {
    clock.ms = T0 + i * 1000;
    await save(id(i));
  }
  store.v1.push({ anonId: id(999), userId: null, updatedAt: new Date(T0 - 1000) });
  const now = plusMonths(T0, 40);
  const first = await runRetention(store, now);
  assert.deepEqual(first, { athletesDeleted: RETENTION_MAX_DELETES_PER_RUN, v1OnlyIdsDeleted: 0, v1SubmissionsDeleted: 0, capped: true });
  assert.deepEqual(store.deleted.slice(0, 3), [id(0), id(1), id(2)], "oldest first");
  await runRetention(store, now);
  const third = await runRetention(store, now);
  assert.deepEqual(third, { athletesDeleted: 30, v1OnlyIdsDeleted: 1, v1SubmissionsDeleted: 1, capped: false }, "athletes first, then v1-only ids with what's left");
  assert.equal(store.athletes.size, 0);
  assert.deepEqual(await runRetention(store, now), { athletesDeleted: 0, v1OnlyIdsDeleted: 0, v1SubmissionsDeleted: 0, capped: false });
});

test("the selector is pure and ordered; the log line has counts only, never ids", () => {
  const cutoff = new Date(T0);
  const rows = [
    { athleteId: id(3), lastActiveAt: new Date(T0 - 5) },
    { athleteId: id(2), lastActiveAt: new Date(T0) },
    { athleteId: id(1), lastActiveAt: new Date(T0 - 9) },
  ];
  assert.deepEqual(selectExpiredAthletes(rows, cutoff, 10), [id(1), id(3)]);
  assert.deepEqual(selectExpiredAthletes(rows, cutoff, 1), [id(1)]);
  const line = retentionLogLine({ athletesDeleted: 3, v1OnlyIdsDeleted: 1, v1SubmissionsDeleted: 4, capped: true });
  assert.equal(line, "fitness-profile retention: 3 athletes, 1 v1-only ids, 4 v1 submissions deleted (cap reached; more next run)");
  const src = readFileSync("src/lib/fitness-profile/athlete/retention.ts", "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
  assert.doesNotMatch(src, /Date\.now|new Date\(\)|fetch\(|from "node:|console\./, "no clock, I/O or logging in the pure module");
});
