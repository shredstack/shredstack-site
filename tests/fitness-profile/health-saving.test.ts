/**
 * Saving health answers (Phase 5 step 5d, D-167): the handlers and route plumbing with an in-memory store, the
 * lifecycle (Delete my data, retention, account unlink and restore), and the leak tests (the community build,
 * analytics and the account responses never carry health answers). Synthetic ids and answers only; no database.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { handleAccountStatus, handleLink, handleRestore, handleUnlink, type AccountContext, type AccountDeps } from "@/lib/fitness-profile/account/handlers";
import { RestoreResponseSchema, healthFromRestore, restoredAthlete, type RestoredAthlete } from "@/lib/fitness-profile/account/link";
import { CONSENT_VERSION, LINK_CONSENT_VERSION } from "@/lib/fitness-profile/athlete";
import { handleAthleteDelete, handleAthleteSave, type AthleteDeps } from "@/lib/fitness-profile/athlete/handlers";
import { runRetention } from "@/lib/fitness-profile/athlete/retention";
import { bundledLibrary } from "@/lib/fitness-profile/bundled-library";
import { HEALTH_CONSENT_VERSION, NO_HEALTH_DECISION, emptyHealthStore } from "@/lib/fitness-profile/health";
import { handleHealthDelete, handleHealthSave, type HealthContext, type HealthDeps } from "@/lib/fitness-profile/health/handlers";
import { HEALTH_RATE_LIMIT, MAX_HEALTH_BODY, runHealthRoute, type HealthRuntime } from "@/lib/fitness-profile/health/route-core";
import { createRateLimiter } from "@/lib/rate-limit";
import { MemoryAccountStore } from "./account-memory-store";
import { FULL } from "./health-helpers";

const lib = bundledLibrary();
const A = "99999999-9999-4999-8999-999999999999";
const B = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const USER = 51;
const NOW = Date.UTC(2026, 11, 11, 18);
const adult = { sex: "female", age_group: "35-39", age: 37, bodyweight: 140, units: "lb", is_13_or_older: null };
const teen = { sex: "female", age_group: "u18", age: 16, bodyweight: 120, units: "lb", is_13_or_older: null };

const body = (o: Record<string, unknown> = {}) => ({ health_consent: { save: "yes", version: HEALTH_CONSENT_VERSION }, model_opt_in: false, answers: FULL, ...o });
const hctx = (o: Partial<HealthContext> = {}): HealthContext => ({ anonId: A, sameOrigin: true, ...o });
const code = (r: { body: Record<string, unknown> }) => (r.body.error as { code: string } | undefined)?.code;

function setup(enabled = true) {
  const store = new MemoryAccountStore();
  let now = NOW;
  const deps: HealthDeps & AthleteDeps & AccountDeps = { store, now: () => now, lib, enabled };
  return { store, deps, setNow: (ms: number) => (now = ms) };
}

async function saveAthlete(deps: AthleteDeps, id = A, about: Record<string, unknown> = adult) {
  const r = await handleAthleteSave({ athlete_id: id, about, consent: { save: "yes", version: CONSENT_VERSION } }, deps);
  assert.equal(r.status, 200);
}

// ── Handlers ─────────────────────────────────────────────────────────────────────────────────────

test("save: switch off → 404 not_available, before anything else is read", async () => {
  const { store, deps } = setup(false);
  await saveAthlete(deps);
  assert.equal(code(await handleHealthSave(body(), hctx(), deps)), "not_available");
  assert.equal(store.health.size, 0);
});

test("save: same origin only; the id is required (from x-ft-anon); the body is strict", async () => {
  const { store, deps } = setup();
  await saveAthlete(deps);
  assert.equal(code(await handleHealthSave(body(), hctx({ sameOrigin: false }), deps)), "cross_origin");
  assert.equal(code(await handleHealthSave(body(), hctx({ anonId: null }), deps)), "no_athlete_id");
  assert.equal(code(await handleHealthSave({ ...body(), athlete_id: A }, hctx(), deps)), "invalid_request", "no id in the body");
  assert.equal(code(await handleHealthSave(body({ answers: { ...FULL, notes: "free text" } }), hctx(), deps)), "invalid_request");
  const bad = await handleHealthSave(body({ answers: { ...FULL, resting_hr: 999 } }), hctx(), deps);
  assert.equal(code(bad), "invalid_request");
  assert.ok(!JSON.stringify(bad.body).includes("999"), "never echoes a value");
  assert.equal(code(await handleHealthSave(body({ answers: { ...FULL, bp: { systolic: 100, diastolic: 110 } } }), hctx(), deps)), "invalid_values");
  assert.equal(store.health.size, 0);
});

test("save: needs a yes to the current health card, a saved athlete under the current main card, and an adult", async () => {
  const { store, deps } = setup();
  assert.equal(code(await handleHealthSave(body(), hctx(), deps)), "not_saved", "health saving requires main saving (D-184)");
  await saveAthlete(deps);
  assert.equal(code(await handleHealthSave(body({ health_consent: { save: "no", version: HEALTH_CONSENT_VERSION } }), hctx(), deps)), "no_consent");
  assert.equal(code(await handleHealthSave(body({ health_consent: { save: "yes", version: "2025-01-01.health" } }), hctx(), deps)), "consent_outdated");
  store.athletes.get(A)!.consentVersion = "2026-12-10.draft";
  assert.equal(code(await handleHealthSave(body(), hctx(), deps)), "main_consent_outdated");
  store.athletes.get(A)!.consentVersion = CONSENT_VERSION;
  await saveAthlete(deps, B, teen);
  assert.equal(code(await handleHealthSave(body(), hctx({ anonId: B }), deps)), "under_18");
  assert.equal(store.health.size, 0);
});

test("save: stores the answers, the health card's version and the opt-in; keeps consented_at; touches the athlete", async () => {
  const { store, deps, setNow } = setup();
  await saveAthlete(deps);
  const r = await handleHealthSave(body({ model_opt_in: true }), hctx(), deps);
  assert.deepEqual(r, { status: 200, body: { saved: true } });
  const row = store.health.get(A)!;
  assert.deepEqual(row.answers, FULL);
  assert.equal(row.healthConsentVersion, HEALTH_CONSENT_VERSION);
  assert.equal(row.modelOptIn, true);
  assert.equal(row.answersVersion, 1);
  setNow(NOW + 60_000);
  await handleHealthSave(body({ model_opt_in: false }), hctx(), deps);
  assert.equal(store.health.get(A)!.consentedAt.getTime(), NOW, "the same card keeps its first consent time");
  assert.equal(store.health.get(A)!.modelOptIn, false, "the opt-in can be withdrawn on its own");
  assert.equal(store.athletes.get(A)!.lastActiveAt.getTime(), NOW + 60_000);
});

test("delete: withdrawing deletes the server copy; works with the switch off; same origin only; the athlete stays", async () => {
  const { store, deps } = setup();
  await saveAthlete(deps);
  await handleHealthSave(body(), hctx(), deps);
  const off = { ...deps, enabled: false };
  assert.equal(code(await handleHealthDelete(undefined, hctx({ sameOrigin: false }), off)), "cross_origin");
  assert.deepEqual(await handleHealthDelete(undefined, hctx(), off), { status: 200, body: { deleted: true } });
  assert.equal(store.health.size, 0);
  assert.ok(store.athletes.has(A), "only the health row goes");
  assert.deepEqual(await handleHealthDelete(undefined, hctx(), deps), { status: 200, body: { deleted: false } });
});

test("a store failure is a fixed 500, never the error's text", async () => {
  const { store, deps } = setup();
  await saveAthlete(deps);
  store.upsertHealth = async () => {
    throw new Error(`insert failed for ${A}`);
  };
  const r = await handleHealthSave(body(), hctx(), deps);
  assert.equal(r.status, 500);
  assert.ok(!JSON.stringify(r.body).includes(A));
});

// ── Lifecycle ────────────────────────────────────────────────────────────────────────────────────

test("Delete my data removes the health row with the athlete (cascade); retention does too", async () => {
  const { store, deps } = setup();
  await saveAthlete(deps, A);
  await saveAthlete(deps, B);
  await handleHealthSave(body(), hctx({ anonId: A }), deps);
  await handleHealthSave(body(), hctx({ anonId: B }), deps);
  await handleAthleteDelete({ athlete_id: A }, deps);
  assert.ok(!store.health.has(A));
  assert.ok(store.health.has(B));
  // B goes quiet for more than 36 months.
  store.athletes.get(B)!.lastActiveAt = new Date(Date.UTC(2023, 0, 1));
  const report = await runRetention(store, NOW);
  assert.equal(report.athletesDeleted, 1);
  assert.equal(store.health.size, 0);
});

test("restore (D-185): health comes back only under the current health card; unlinking stops it coming back", async () => {
  const { store, deps } = setup();
  await saveAthlete(deps);
  await handleHealthSave(body({ model_opt_in: true }), hctx(), deps);
  const actx = (o: Partial<AccountContext> = {}): AccountContext => ({ userId: USER, anonId: A, sameOrigin: true, ...o });
  assert.equal((await handleLink({ link_consent: { version: LINK_CONSENT_VERSION } }, actx(), deps)).status, 200);
  const restored = RestoreResponseSchema.parse((await handleRestore({}, actx({ anonId: null }), deps)).body).athlete!;
  assert.deepEqual(restored.health, { answers: FULL, model_opt_in: true });
  // An older health card: not carried over.
  store.health.get(A)!.healthConsentVersion = "2026-01-01.health.draft";
  const older = RestoreResponseSchema.parse((await handleRestore({}, actx({ anonId: null }), deps)).body).athlete!;
  assert.equal("health" in older, false);
  // Unlinked: the account no longer reaches the athlete, so nothing comes back.
  store.health.get(A)!.healthConsentVersion = HEALTH_CONSENT_VERSION;
  assert.equal((await handleUnlink(actx(), deps)).status, 200);
  assert.deepEqual((await handleRestore({}, actx({ anonId: null }), deps)).body, { athlete: null });
  assert.ok(store.health.has(A), "unlink keeps the saved answers with the athlete, like the rest of the profile");
});

test("restore without health is unchanged (no `health` key), and the device store resets the health card under a restored id", () => {
  const row = { athleteId: A, sex: "female", ageGroup: "35-39", age: 37, bodyweightLb: 140, units: "lb", persona: null, trainingDays: null, trainingAge: null, consentVersion: CONSENT_VERSION };
  const r = restoredAthlete(row, [], false, lib);
  assert.equal("health" in r, false);
  assert.equal("health" in restoredAthlete(row, [], false, lib, { healthConsentVersion: HEALTH_CONSENT_VERSION, modelOptIn: false, answers: { junk: true } }), false, "unreadable answers are left out");
  const prior = { ...emptyHealthStore("t"), opened: true, answers: FULL, consent: { save: "yes" as const, version: HEALTH_CONSENT_VERSION, decided_at: "t", model_opt_in: true } };
  const kept = healthFromRestore(r, prior, "now");
  assert.deepEqual(kept.answers, FULL, "this device's own answers stay on it");
  assert.deepEqual(kept.consent, NO_HEALTH_DECISION, "nothing is saved under the restored id without a new yes");
  const withHealth: RestoredAthlete = { ...r, health: { answers: FULL, model_opt_in: false } };
  const back = healthFromRestore(withHealth, null, "now");
  assert.equal(back.consent.save, "yes");
  assert.equal(back.consent.version, HEALTH_CONSENT_VERSION);
});

// ── Route plumbing ───────────────────────────────────────────────────────────────────────────────

const req = (method: string, headers: Record<string, string>, b?: string) =>
  new Request("http://localhost:3000/api/fitness-profile/health", { method, headers: { host: "localhost:3000", "x-forwarded-for": "203.0.113.7", ...headers }, body: b });

function runtime(store: MemoryAccountStore, enabled = true, o: Partial<HealthRuntime> = {}) {
  const logs: string[] = [];
  const rt: HealthRuntime = { deps: () => ({ store, now: () => NOW, enabled }), limiter: createRateLimiter(HEALTH_RATE_LIMIT), log: (l) => logs.push(l), ...o };
  return { rt, logs };
}

test("route: no-store; same origin (Sec-Fetch-Site, else Origin); the id from x-ft-anon; capped body; rate-limited", async () => {
  const { store, deps } = setup();
  await saveAthlete(deps);
  const ok = { "sec-fetch-site": "same-origin", "x-ft-anon": A, "content-type": "application/json" };
  const { rt } = runtime(store);
  const res = await runHealthRoute(req("POST", ok, JSON.stringify(body())), "t", handleHealthSave, rt, { body: true });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.equal((await runHealthRoute(req("POST", { ...ok, "sec-fetch-site": "cross-site" }, JSON.stringify(body())), "t", handleHealthSave, rt, { body: true })).status, 403);
  const { "sec-fetch-site": _s, ...noFetchSite } = ok;
  void _s;
  assert.equal((await runHealthRoute(req("POST", { ...noFetchSite, origin: "https://evil.example" }, JSON.stringify(body())), "t", handleHealthSave, rt, { body: true })).status, 403);
  assert.equal((await runHealthRoute(req("POST", { ...noFetchSite, origin: "http://localhost:3000" }, JSON.stringify(body())), "t", handleHealthSave, rt, { body: true })).status, 200);
  assert.equal((await runHealthRoute(req("POST", { ...ok, "x-ft-anon": "not-a-uuid" }, JSON.stringify(body())), "t", handleHealthSave, rt, { body: true })).status, 400);
  assert.equal((await runHealthRoute(req("POST", ok, "x".repeat(MAX_HEALTH_BODY + 1)), "t", handleHealthSave, rt, { body: true })).status, 413);
  assert.equal((await runHealthRoute(req("POST", ok, "{not json"), "t", handleHealthSave, rt, { body: true })).status, 400);
  const off = runtime(store, false).rt;
  assert.equal((await runHealthRoute(req("POST", ok, JSON.stringify(body())), "t", handleHealthSave, off, { body: true })).status, 404, "switch off");
  const limited = runtime(store, true, { limiter: createRateLimiter({ limit: 1, windowMs: 60_000 }) }).rt;
  await runHealthRoute(req("DELETE", ok), "t", handleHealthDelete, limited, { body: false });
  const second = await runHealthRoute(req("DELETE", ok), "t", handleHealthDelete, limited, { body: false });
  assert.equal(second.status, 429);
  assert.ok(second.headers.get("retry-after"));
});

test("route: a failure logs a fixed string: no id, IP, body or answer", async () => {
  const store = new MemoryAccountStore();
  store.athleteForHealth = async () => {
    throw new Error(`lookup failed for ${A} resting_hr=58`);
  };
  const { rt, logs } = runtime(store);
  const res = await runHealthRoute(req("POST", { "sec-fetch-site": "same-origin", "x-ft-anon": A }, JSON.stringify(body())), "fitness-profile health save", handleHealthSave, rt, { body: true });
  assert.equal(res.status, 500);
  assert.deepEqual(logs, ["fitness-profile health save: failed (500)"]);
  const text = await res.text();
  assert.ok(!text.includes(A) && !text.includes("58"));
});

test("the real wiring reads the switch at request time, from FITNESS_HEALTH_SAVING", () => {
  const wiring = readFileSync("src/lib/fitness-profile/health-route.ts", "utf8");
  assert.match(wiring, /enabled: healthSavingEnabled\(process\.env\)/);
  const route = readFileSync("src/app/api/fitness-profile/health/route.ts", "utf8");
  assert.match(route, /export const dynamic = "force-dynamic"/);
  for (const page of ["import", "manual", "questions"]) assert.match(readFileSync(`src/app/tools/fitness-test/${page}/page.tsx`, "utf8"), /<HealthSavingProvider enabled=\{healthSavingEnabled\(process\.env\)\}>/, page);
});

// ── Leak tests ───────────────────────────────────────────────────────────────────────────────────

const code_ = (f: string) => readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
const HEALTH_REFS = /ft\.health|HEALTH_KEY|fitnessAthleteHealth|fitness_athlete_health|health-client|\/health\b|health\/|resting_hr|answers\.nutrition/;

test("leak: the community build and the nightly cron never read health answers", () => {
  const files = [
    "src/lib/fitness-profile/community-store.ts",
    ...readdirSync("src/lib/fitness-profile/community").map((f) => join("src/lib/fitness-profile/community", f)),
    ...readdirSync("src/app/api/cron/fitness-profile-sweep").map((f) => join("src/app/api/cron/fitness-profile-sweep", f)),
  ];
  for (const f of files) assert.doesNotMatch(code_(f), HEALTH_REFS, f);
});

test("leak: analytics and the funnel counters never read health answers; the health client never counts", () => {
  for (const f of ["src/components/tools/fitness-test/storage.ts", "src/components/SiteAnalytics.tsx"]) assert.doesNotMatch(code_(f), HEALTH_REFS, f);
  for (const f of ["src/components/tools/fitness-test/health/health-client.ts", "src/components/tools/fitness-test/health/HealthSection.tsx"]) assert.doesNotMatch(code_(f), /countMetric|gtag|analytics|track\(/i, f);
});

test("leak: account status and link responses never carry health answers; only restore does, under the current card", async () => {
  const { deps } = setup();
  await saveAthlete(deps);
  await handleHealthSave(body(), hctx(), deps);
  const actx: AccountContext = { userId: USER, anonId: A, sameOrigin: true };
  for (const r of [await handleAccountStatus(actx, deps), await handleLink({ link_consent: { version: LINK_CONSENT_VERSION } }, actx, deps), await handleAccountStatus(actx, deps)]) {
    const text = JSON.stringify(r.body);
    assert.doesNotMatch(text, /health|resting_hr|nutrition/, text);
  }
  // The athlete save and delete responses never echo health either.
  const saveRes = await handleAthleteSave({ athlete_id: A, about: adult, consent: { save: "yes", version: CONSENT_VERSION } }, deps);
  assert.doesNotMatch(JSON.stringify(saveRes.body), /health/);
});
