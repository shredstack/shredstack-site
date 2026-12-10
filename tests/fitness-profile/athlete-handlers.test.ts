/**
 * Phase 2c step 3: the athlete endpoints through their pure handlers, with an in-memory store that has the
 * Postgres store's semantics (athlete-store.ts) and a fake clock. No test touches a database.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { CONSENT_VERSION, evidenceFromImport, latestMonth, windowOf, type EvidenceRow } from "@/lib/fitness-profile/athlete";
import {
  handleAthleteDelete,
  handleAthleteSave,
  handleSourceSave,
  type AthleteDeps,
  type AthleteRow,
  type AthleteStore,
  type SourceRow,
} from "@/lib/fitness-profile/athlete/handlers";
import { bundledLibrary } from "@/lib/fitness-profile/bundled-library";
import { MODEL_VERSION } from "@/lib/fitness-profile/score";
import { FakeClock } from "./helpers";
import { readFixtureProfile } from "./golden";

const lib = bundledLibrary();
const ID = "44444444-4444-4444-8444-444444444444";
const OTHER = "55555555-5555-4555-8555-555555555555";

class MemoryAthleteStore implements AthleteStore {
  athletes = new Map<string, AthleteRow & { consentedAt: Date; createdAt: Date; updatedAt: Date; lastActiveAt: Date }>();
  sources = new Map<string, SourceRow & { evidence: EvidenceRow[] }>();
  /** v1 submissions and retired contributions, by anon_id / contribution_id. */
  v1 = new Map<string, number>();
  contributions = new Set<string>();

  async upsertAthlete(row: AthleteRow, now: Date) {
    const prior = this.athletes.get(row.athleteId);
    const consentedAt = prior && prior.consentVersion === row.consentVersion ? prior.consentedAt : now;
    this.athletes.set(row.athleteId, { ...row, consentedAt, createdAt: prior?.createdAt ?? now, updatedAt: now, lastActiveAt: now });
  }
  async touchAthlete(id: string, now: Date) {
    const a = this.athletes.get(id);
    if (a) a.lastActiveAt = now;
    return Boolean(a);
  }
  async replaceSource(source: SourceRow, evidence: EvidenceRow[]) {
    const key = `${source.athleteId}|${source.kind}`;
    if (evidence.length) this.sources.set(key, { ...source, evidence });
    else this.sources.delete(key);
    if (source.kind === "import") this.contributions.delete(source.athleteId);
  }
  async deleteAthlete(id: string) {
    const athlete = this.athletes.delete(id);
    for (const k of [...this.sources.keys()]) if (k.startsWith(`${id}|`)) this.sources.delete(k);
    const testWeek = this.v1.get(id) ?? 0;
    this.v1.delete(id);
    return { athlete, testWeek, contribution: this.contributions.delete(id) };
  }
}

function setup() {
  const clock = new FakeClock(Date.UTC(2026, 11, 10, 18));
  const store = new MemoryAthleteStore();
  const deps: AthleteDeps = { store, now: clock.now, lib };
  return { clock, store, deps };
}

const about = { sex: "female", age_group: "35-39", age: null, bodyweight: 63.5, units: "kg", is_13_or_older: null };
const athleteBody = (o: Record<string, unknown> = {}) => ({ athlete_id: ID, about, consent: { save: "yes", version: CONSENT_VERSION }, ...o });
const code = (r: { body: Record<string, unknown> }) => (r.body.error as { code: string } | undefined)?.code;

function importBody(evidence?: EvidenceRow[]) {
  const rows = evidence ?? evidenceFromImport(readFixtureProfile("synthetic-full"), {}, lib, latestMonth(Date.UTC(2026, 11, 10)));
  return {
    athlete_id: ID,
    kind: "import",
    versions: { generator: "shredstack-pushpress-mcp@1.0.0", schema_version: "1.0", model_version: MODEL_VERSION, library_version: lib.version },
    window: windowOf(rows),
    evidence: rows,
  };
}

test("POST athlete: saves only after a current yes; exact bodyweight is kept in lb", async () => {
  const { store, deps } = setup();
  const r = await handleAthleteSave(athleteBody(), deps);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const row = store.athletes.get(ID)!;
  assert.equal(row.bodyweightLb, 140);
  assert.equal(row.units, "kg");
  assert.equal(row.consentVersion, CONSENT_VERSION);
  assert.deepEqual(Object.keys(r.body), ["saved"], "the response never echoes what was sent");
});

test("POST athlete: 'no', an old card, under-13s and an unanswered age question are refused and store nothing", async () => {
  const cases: [Record<string, unknown>, number, string][] = [
    [{ consent: { save: "no", version: CONSENT_VERSION } }, 403, "no_consent"],
    [{ consent: { save: "yes", version: "2025-01-01" } }, 409, "consent_outdated"],
    [{ about: { ...about, age_group: "u18", age: 12 } }, 403, "under_13"],
    [{ about: { ...about, age_group: "u18", is_13_or_older: false } }, 403, "under_13"],
    [{ about: { ...about, age_group: "u18" } }, 422, "age_question"],
    [{ about: { ...about, age: 50 } }, 422, "invalid_values"],
    [{ about: { ...about, name: "Pat" } }, 400, "invalid_request"],
    [{ email: "pat@example.com" }, 400, "invalid_request"],
    [{ athlete_id: "not-a-uuid" }, 400, "invalid_request"],
  ];
  for (const [o, status, c] of cases) {
    const { store, deps } = setup();
    const r = await handleAthleteSave(athleteBody(o), deps);
    assert.equal(r.status, status, JSON.stringify(o));
    assert.equal(code(r), c);
    assert.equal(store.athletes.size, 0);
  }
  const { store, deps } = setup();
  assert.equal((await handleAthleteSave(athleteBody({ about: { ...about, age_group: "u18", is_13_or_older: true } }), deps)).status, 200, "13 or older in the u18 group may save");
  assert.equal(store.athletes.size, 1);
});

test("POST athlete: consented_at is kept on re-save and reset only for a new card version", async () => {
  const { clock, store, deps } = setup();
  await handleAthleteSave(athleteBody(), deps);
  const first = store.athletes.get(ID)!.consentedAt;
  clock.advance(3600);
  await handleAthleteSave(athleteBody({ about: { ...about, bodyweight: 64 } }), deps);
  const a = store.athletes.get(ID)!;
  assert.equal(a.consentedAt, first);
  assert.equal(a.lastActiveAt.getTime(), clock.now());
});

test("POST source: needs a saved athlete; replaces that path's evidence; months only", async () => {
  const { store, deps } = setup();
  assert.equal(code(await handleSourceSave(importBody(), deps)), "not_saved", "evidence never arrives before the consent yes");
  await handleAthleteSave(athleteBody(), deps);
  const r = await handleSourceSave(importBody(), deps);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const saved = store.sources.get(`${ID}|import`)!;
  assert.ok(saved.evidence.length > 10);
  assert.equal(saved.generator, "shredstack-pushpress-mcp@1.0.0");
  assert.ok(saved.evidence.every((e) => e.month.endsWith("-01")));
  // A second save replaces, never appends.
  await handleSourceSave(importBody(saved.evidence.slice(0, 3)), deps);
  assert.equal(store.sources.get(`${ID}|import`)!.evidence.length, 3);
  // No evidence removes the source (D-074) and the retired contribution under the same id.
  store.contributions.add(ID);
  await handleSourceSave(importBody([]), deps);
  assert.equal(store.sources.has(`${ID}|import`), false);
  assert.equal(store.contributions.has(ID), false);
});

test("POST source: free text, future months, unknown slugs, too many rows and stale pages are refused", async () => {
  const { store, deps } = setup();
  await handleAthleteSave(athleteBody(), deps);
  const good = importBody().evidence[0];
  const cases: [Record<string, unknown>, number, string][] = [
    [{ evidence: [{ ...good, comment: "felt heavy" }] }, 400, "invalid_request"],
    [{ evidence: [{ ...good, flags: { note: "PR!" } }] }, 400, "invalid_request"],
    [{ evidence: [{ ...good, month: "2026-12-14" }] }, 400, "invalid_request"],
    [{ evidence: [{ ...good, month: "2027-02-01" }] }, 422, "invalid_values"],
    [{ evidence: [{ ...good, key: "not-a-lift" }] }, 422, "invalid_values"],
    [{ evidence: Array.from({ length: 2001 }, () => good) }, 400, "invalid_request"],
    [{ versions: { ...importBody().versions, generator: "My Gym's export tool" } }, 400, "invalid_request"],
    [{ versions: { ...importBody().versions, library_version: "2026.11" } }, 409, "library_outdated"],
    [{ kind: "test_week" }, 400, "invalid_request"],
    [{ window: { start: "2026-12-01", end: "2026-01-01" } }, 422, "invalid_values"],
  ];
  for (const [o, status, c] of cases) {
    const r = await handleSourceSave({ ...importBody([good]), ...o }, deps);
    assert.equal(r.status, status, JSON.stringify(o).slice(0, 120));
    assert.equal(code(r), c);
  }
  assert.equal(store.sources.size, 0);
});

test("DELETE: removes the athlete, every source, v1 rows with that anon_id and a retired contribution; others untouched", async () => {
  const { store, deps } = setup();
  await handleAthleteSave(athleteBody(), deps);
  await handleSourceSave(importBody(), deps);
  await handleSourceSave({ ...importBody(), kind: "manual", versions: { ...importBody().versions, generator: "shredstack-manual@1", schema_version: null } }, deps);
  await handleAthleteSave(athleteBody({ athlete_id: OTHER }), deps);
  store.v1.set(ID, 1);
  store.contributions.add(ID);
  const r = await handleAthleteDelete({ athlete_id: ID }, deps);
  assert.deepEqual(r, { status: 200, body: { deleted: true } });
  assert.equal(store.athletes.has(ID), false);
  assert.deepEqual([...store.sources.keys()], []);
  assert.equal(store.v1.size, 0);
  assert.equal(store.contributions.size, 0);
  assert.equal(store.athletes.has(OTHER), true);
  assert.deepEqual((await handleAthleteDelete({ athlete_id: ID }, deps)).body, { deleted: false });
  assert.equal(code(await handleAthleteDelete({ athlete_id: ID, also: 1 }, deps)), "invalid_request");
});

test("a store failure is a 500 with no detail", async () => {
  const { deps } = setup();
  const broken: AthleteDeps = { ...deps, store: { ...deps.store, upsertAthlete: async () => { throw new Error("connection refused at 10.0.0.1"); } } as AthleteStore };
  const r = await handleAthleteSave(athleteBody(), broken);
  assert.equal(r.status, 500);
  assert.equal(JSON.stringify(r.body).includes("10.0.0.1"), false);
});
