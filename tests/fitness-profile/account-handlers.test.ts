/**
 * Accounts, stage C (plans/accounts.md, D-110 to D-121): the account endpoints through their pure handlers and
 * route plumbing, with an in-memory store and a fake clock; plus the leak tests (no email or user id in any
 * response or log line, none in the community data). Synthetic ids and @example.com addresses only; no database.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { handleAccountStatus, handleLink, handleRestore, handleUnlink, type AccountContext, type AccountDeps } from "@/lib/fitness-profile/account/handlers";
import { RestoreResponseSchema } from "@/lib/fitness-profile/account/link";
import { ACCOUNT_RATE_LIMIT, MAX_ACCOUNT_BODY, runAccountRoute, type AccountRuntime } from "@/lib/fitness-profile/account/route-core";
import { CONSENT_VERSION, LINK_CONSENT_VERSION, manualSourceBody, emptySelfReport, type AthleteStore } from "@/lib/fitness-profile/athlete";
import { handleAthleteDelete, handleAthleteSave, handleSourceSave, type AthleteDeps } from "@/lib/fitness-profile/athlete/handlers";
import { runRetention } from "@/lib/fitness-profile/athlete/retention";
import { bundledLibrary } from "@/lib/fitness-profile/bundled-library";
import { buildCommunityTable } from "@/lib/fitness-profile/community/aggregate";
import { serializeTable } from "@/lib/reference-data/format";
import { createRateLimiter } from "@/lib/rate-limit";
import { BUILT, liftRow, many, VERSION } from "../community/helpers";
import { MemoryAccountStore } from "./account-memory-store";
import { FakeClock } from "./helpers";

const lib = bundledLibrary();
const A = "77777777-7777-4777-8777-777777777777";
const B = "88888888-8888-4888-8888-888888888888";
const USER = 41;
const OTHER_USER = 42;
/** The signed-in user's email. It never reaches a handler; the leak tests check it never comes out either. */
const EMAIL = "pat.synthetic@example.com";

function setup() {
  const clock = new FakeClock(Date.UTC(2026, 11, 11, 18));
  const store = new MemoryAccountStore();
  const deps: AccountDeps & AthleteDeps = { store, now: clock.now, lib };
  return { clock, store, deps };
}

const ctx = (o: Partial<AccountContext> = {}): AccountContext => ({ userId: USER, anonId: A, sameOrigin: true, ...o });
const yes = { link_consent: { version: LINK_CONSENT_VERSION } };
const code = (r: { body: Record<string, unknown> }) => (r.body.error as { code: string } | undefined)?.code;
const about = { sex: "female", age_group: "35-39", age: null, bodyweight: 140, units: "lb", is_13_or_older: null, persona: "crossfit", training_days: 4, training_age: "2_5yr" };

async function saved(deps: AthleteDeps, id = A, consentVersion = CONSENT_VERSION) {
  const r = await handleAthleteSave({ athlete_id: id, about, consent: { save: "yes", version: consentVersion } }, deps);
  assert.equal(r.status, consentVersion === CONSENT_VERSION ? 200 : 409);
}

/** A synthetic manual source for athlete `id`: one lift and one level. */
function manualBody(id: string) {
  const a: AthleteStore = { version: 1, athlete_id: id, about: about as AthleteStore["about"], consent: { save: "yes", version: CONSENT_VERSION, decided_at: "" }, retired_ids: [], updated_at: "" };
  const sr = { ...emptySelfReport(""), lifts: [{ id: "x", lift: "back-squat", reps: 1 as const, load: 205, unit: "lb" as const, month: "2026-10", max_effort: true }] };
  return manualSourceBody(a, sr, lib, Date.UTC(2026, 11, 11));
}

// ── Status ────────────────────────────────────────────────────────────────────────────────────

test("status: signed out, not linked, linked to this browser, linked to another", async () => {
  const { store, deps } = setup();
  assert.deepEqual((await handleAccountStatus(ctx({ userId: null }), deps)).body, { signed_in: false });
  assert.deepEqual((await handleAccountStatus(ctx(), deps)).body, { signed_in: true, link: "none", link_current: false });
  await saved(deps);
  await handleLink(yes, ctx(), deps);
  assert.deepEqual((await handleAccountStatus(ctx(), deps)).body, { signed_in: true, link: "this", link_current: true });
  assert.deepEqual((await handleAccountStatus(ctx({ anonId: B }), deps)).body, { signed_in: true, link: "other", link_current: true });
  assert.deepEqual((await handleAccountStatus(ctx({ anonId: null }), deps)).body, { signed_in: true, link: "other", link_current: true });
  store.links.get(A)!.linkConsentVersion = "2026-01-01.link.draft";
  assert.equal((await handleAccountStatus(ctx(), deps)).body.link_current, false, "an older link card");
});

// ── Link (D-110, D-111, D-112) ────────────────────────────────────────────────────────────────

test("link: needs same origin, a session, this browser's id, a yes on the current link card, and a saved athlete", async () => {
  const cases: [Partial<AccountContext>, unknown, number, string][] = [
    [{ sameOrigin: false }, yes, 403, "cross_origin"],
    [{ userId: null }, yes, 401, "signed_out"],
    [{ anonId: null }, yes, 400, "no_athlete_id"],
    [{}, {}, 400, "invalid_request"],
    [{}, { ...yes, email: EMAIL }, 400, "invalid_request"],
    [{}, { link_consent: { version: "2025-01-01.link" } }, 409, "link_consent_outdated"],
    [{}, yes, 404, "not_saved"],
  ];
  for (const [c, body, status, want] of cases) {
    const { store, deps } = setup();
    const r = await handleLink(body, ctx(c), deps);
    assert.equal(r.status, status, want);
    assert.equal(code(r), want);
    assert.equal(store.links.size, 0);
  }
});

test("link: a yes to an older main card isn't enough; the athlete answers the main card first", async () => {
  const { store, deps } = setup();
  await saved(deps);
  store.athletes.get(A)!.consentVersion = "2026-12-10.draft";
  const r = await handleLink(yes, ctx(), deps);
  assert.equal(code(r), "consent_outdated");
  assert.equal(store.links.size, 0);
});

test("link: links this browser's athlete, records the link card's version and touches last_active_at; re-linking is idempotent", async () => {
  const { clock, store, deps } = setup();
  await saved(deps);
  clock.advance(86400);
  const r = await handleLink(yes, ctx(), deps);
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { linked: true });
  assert.deepEqual(store.links.get(A), { userId: USER, linkConsentVersion: LINK_CONSENT_VERSION, linkedAt: new Date(clock.now()) });
  assert.equal(store.athletes.get(A)!.lastActiveAt.getTime(), clock.now(), "linking counts as activity (D-116)");
  assert.equal((await handleLink(yes, ctx(), deps)).status, 200);
  assert.equal(store.links.size, 1);
});

test("link: nothing merges and nothing moves; a different athlete on the account, or an athlete on another account, is refused", async () => {
  const { store, deps } = setup();
  await saved(deps, A);
  await saved(deps, B);
  await handleLink(yes, ctx(), deps);
  const before = JSON.stringify([...store.links]);
  const r1 = await handleLink(yes, ctx({ anonId: B }), deps);
  assert.equal(code(r1), "account_linked_elsewhere");
  const r2 = await handleLink(yes, ctx({ userId: OTHER_USER }), deps);
  assert.equal(code(r2), "athlete_linked_elsewhere");
  assert.equal(JSON.stringify([...store.links]), before, "no link changed");
  assert.equal(store.athletes.size, 2, "both athletes are still there, separate");
  // A race the unique index decides comes back as the same refusal.
  const { store: s2, deps: d2 } = setup();
  await saved(d2, B);
  s2.raceOnNextLink = true;
  assert.equal(code(await handleLink(yes, ctx({ anonId: B }), d2)), "account_linked_elsewhere");
});

// ── Unlink (D-114) ────────────────────────────────────────────────────────────────────────────

test("unlink: only from a browser holding the linked athlete's id; the athlete stays saved, anonymously", async () => {
  const { clock, store, deps } = setup();
  await saved(deps);
  await handleLink(yes, ctx(), deps);
  assert.equal(code(await handleUnlink(ctx({ sameOrigin: false }), deps)), "cross_origin");
  assert.equal(code(await handleUnlink(ctx({ userId: null }), deps)), "signed_out");
  assert.equal(code(await handleUnlink(ctx({ anonId: null }), deps)), "no_athlete_id");
  assert.equal(code(await handleUnlink(ctx({ anonId: B }), deps)), "not_linked");
  assert.equal(code(await handleUnlink(ctx({ userId: OTHER_USER }), deps)), "not_linked");
  assert.equal(store.links.size, 1);
  clock.advance(3600);
  const r = await handleUnlink(ctx(), deps);
  assert.deepEqual(r.body, { unlinked: true });
  assert.equal(store.links.size, 0);
  assert.ok(store.athletes.has(A), "unlinking keeps the data");
  assert.equal(store.athletes.get(A)!.lastActiveAt.getTime(), clock.now());
  assert.deepEqual((await handleAccountStatus(ctx(), deps)).body, { signed_in: true, link: "none", link_current: false });
});

// ── Restore (D-119) ───────────────────────────────────────────────────────────────────────────

test("restore: the session alone gets the linked athlete back, exactly the D-119 fields, and nothing for an unlinked account", async () => {
  const { clock, store, deps } = setup();
  assert.equal(code(await handleRestore({}, ctx({ sameOrigin: false }), deps)), "cross_origin");
  assert.equal(code(await handleRestore({}, ctx({ userId: null }), deps)), "signed_out");
  assert.deepEqual((await handleRestore(undefined, ctx({ anonId: null }), deps)).body, { athlete: null });
  await saved(deps);
  assert.equal((await handleSourceSave(manualBody(A), deps)).status, 200);
  await handleLink(yes, ctx(), deps);
  clock.advance(86400 * 30);
  // A new device: a different (fresh) id in the header, or none, makes no difference.
  const r = await handleRestore({}, ctx({ anonId: null }), deps);
  assert.equal(r.status, 200);
  const parsed = RestoreResponseSchema.parse(r.body);
  const a = parsed.athlete!;
  assert.equal(a.athlete_id, A);
  assert.deepEqual(a.about, { ...about, bodyweight: 140 });
  assert.equal(a.consent_version, CONSENT_VERSION);
  assert.equal(a.import_saved, false);
  assert.deepEqual(a.self_report.lifts.map((l) => [l.lift, l.reps, l.load, l.unit, l.month, l.max_effort]), [["back-squat", 1, 205, "lb", "2026-10", true]]);
  assert.equal(store.athletes.get(A)!.lastActiveAt.getTime(), clock.now(), "restoring counts as activity (D-116)");
});

test("restore: an import is reported as saved, never returned", async () => {
  const { store, deps } = setup();
  await saved(deps);
  await handleLink(yes, ctx(), deps);
  store.sources.set(`${A}|import`, { athleteId: A, kind: "import", generator: "other@unknown", schemaVersion: "1.0", modelVersion: "x", libraryVersion: lib.version, windowStart: null, windowEnd: null, evidence: [] });
  const r = RestoreResponseSchema.parse((await handleRestore({}, ctx(), deps)).body);
  assert.equal(r.athlete!.import_saved, true);
});

test("restore: a link under an older link card waits for a yes to the current one", async () => {
  const { store, deps } = setup();
  await saved(deps);
  await handleLink(yes, ctx(), deps);
  store.links.get(A)!.linkConsentVersion = "2026-01-01.link.draft";
  assert.equal(code(await handleRestore({}, ctx(), deps)), "link_consent_outdated");
  assert.equal(code(await handleRestore({ link_consent: { version: "old" } }, ctx(), deps)), "link_consent_outdated");
  assert.equal(code(await handleRestore({ email: EMAIL }, ctx(), deps)), "invalid_request");
  const r = await handleRestore(yes, ctx({ anonId: null }), deps);
  assert.equal(r.status, 200);
  assert.equal(store.links.get(A)!.linkConsentVersion, LINK_CONSENT_VERSION);
});

// ── Delete while linked, and other devices (D-115) ────────────────────────────────────────────

test("delete while linked: the athlete and its link go; nothing is left to restore", async () => {
  const { store, deps } = setup();
  await saved(deps);
  await handleSourceSave(manualBody(A), deps);
  await handleLink(yes, ctx(), deps);
  // "Delete my data" is still the anonymous delete: the id alone (D-111).
  assert.deepEqual((await handleAthleteDelete({ athlete_id: A }, deps)).body, { deleted: true });
  assert.equal(store.links.size, 0);
  assert.equal(store.athletes.size, 0);
  assert.deepEqual((await handleAccountStatus(ctx(), deps)).body, { signed_in: true, link: "none", link_current: false });
  assert.deepEqual((await handleRestore({}, ctx(), deps)).body, { athlete: null });
});

test("another device never re-creates a deleted profile: existing_only answers profile_deleted and saves nothing", async () => {
  const { store, deps } = setup();
  const body = { athlete_id: A, about, consent: { save: "yes", version: CONSENT_VERSION }, existing_only: true };
  const r = await handleAthleteSave(body, deps);
  assert.equal(r.status, 404);
  assert.equal(code(r), "profile_deleted");
  assert.equal(store.athletes.size, 0);
  await saved(deps);
  assert.equal((await handleAthleteSave(body, deps)).status, 200, "an existing profile is updated as usual");
  assert.equal(code(await handleAthleteSave({ ...body, existing_only: false }, deps)), "invalid_request", "only `true` is accepted");
});

// ── Retention (D-116) ─────────────────────────────────────────────────────────────────────────

test("retention: a linked athlete expires like any other after 36 months, and its link goes with it", async () => {
  const { clock, store, deps } = setup();
  await saved(deps, A);
  await handleLink(yes, ctx(), deps);
  await saved(deps, B);
  clock.advance(86400 * 365 * 3 + 86400 * 2);
  await handleRestore({}, ctx({ userId: OTHER_USER }), deps); // another account's restore touches nothing of A's
  const report = await runRetention(store, clock.now());
  assert.equal(report.athletesDeleted, 2);
  assert.equal(store.links.size, 0);
  // A restore within the window keeps a linked athlete.
  const s = setup();
  await saved(s.deps, A);
  await handleLink(yes, ctx(), s.deps);
  s.clock.advance(86400 * 365 * 2);
  await handleRestore({}, ctx(), s.deps);
  s.clock.advance(86400 * 365 * 2);
  assert.equal((await runRetention(s.store, s.clock.now())).athletesDeleted, 0);
});

// ── Route plumbing (D-121) ────────────────────────────────────────────────────────────────────

function runtime(store: MemoryAccountStore, o: Partial<AccountRuntime> = {}) {
  const logs: string[] = [];
  const rt: AccountRuntime = {
    session: async () => ({ userId: USER }),
    deps: () => ({ store, now: () => Date.UTC(2026, 11, 11), lib }),
    limiter: createRateLimiter(ACCOUNT_RATE_LIMIT),
    log: (l) => logs.push(l),
    ...o,
  };
  return { rt, logs };
}

const req = (method: string, headers: Record<string, string>, body?: string) =>
  new Request("http://localhost:3000/api/fitness-profile/account/link", { method, headers: { host: "localhost:3000", "x-forwarded-for": "203.0.113.9", ...headers }, body });

test("route: same origin only (Sec-Fetch-Site, else Origin against the host); the id comes from the x-ft-anon header", async () => {
  const store = new MemoryAccountStore();
  const deps = { store, now: () => Date.UTC(2026, 11, 11), lib };
  await saved(deps);
  const run = async (headers: Record<string, string>) => {
    const { rt } = runtime(store);
    return runAccountRoute(req("POST", { "content-type": "application/json", ...headers }, JSON.stringify(yes)), "t", handleLink, rt, { body: true });
  };
  assert.equal((await run({ "sec-fetch-site": "cross-site", "x-ft-anon": A })).status, 403);
  assert.equal((await run({ "sec-fetch-site": "same-site", "x-ft-anon": A })).status, 403);
  assert.equal((await run({ "x-ft-anon": A })).status, 403, "neither header: refused");
  assert.equal((await run({ origin: "https://evil.example.com", "x-ft-anon": A })).status, 403);
  assert.equal((await run({ origin: "http://localhost:3000" })).status, 400, "no id header");
  assert.equal((await run({ origin: "http://localhost:3000", "x-ft-anon": "not-a-uuid" })).status, 400);
  const ok = await run({ "sec-fetch-site": "same-origin", "x-ft-anon": A.toUpperCase() });
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("cache-control"), "no-store");
  assert.equal(store.links.get(A)?.userId, USER);
});

test("route: rate-limited, small capped body, JSON only; signed out is plain", async () => {
  const store = new MemoryAccountStore();
  const h = { "sec-fetch-site": "same-origin", "x-ft-anon": A };
  const { rt } = runtime(store, { limiter: createRateLimiter({ limit: 2, windowMs: 60_000 }) });
  const statuses = [];
  for (let i = 0; i < 3; i++) statuses.push((await runAccountRoute(req("DELETE", h), "t", (_b, c, d) => handleUnlink(c, d), rt, { body: false })).status);
  assert.deepEqual(statuses, [404, 404, 429]);
  const { rt: rt2 } = runtime(store);
  assert.equal((await runAccountRoute(req("POST", h, "x".repeat(MAX_ACCOUNT_BODY + 1)), "t", handleLink, rt2, { body: true })).status, 413);
  assert.equal((await runAccountRoute(req("POST", h, "{nope"), "t", handleLink, rt2, { body: true })).status, 400);
  const { rt: out } = runtime(store, { session: async () => null });
  assert.equal((await runAccountRoute(req("POST", h, "{}"), "t", handleRestore, out, { body: true })).status, 401);
  const { rt: broken } = runtime(store, {
    session: async () => {
      throw new Error("session store down");
    },
  });
  assert.equal((await runAccountRoute(req("POST", h, "{}"), "t", handleRestore, broken, { body: true })).status, 401, "a session error is signed out, never a crash");
});

// ── Leak tests ────────────────────────────────────────────────────────────────────────────────

test("leak: no account response or log line carries an email or the user id", async () => {
  const store = new MemoryAccountStore();
  const deps = { store, now: () => Date.UTC(2026, 11, 11), lib };
  await saved(deps, A);
  await saved(deps, B);
  await handleSourceSave(manualBody(A), deps);
  const bodies: string[] = [];
  const logs: string[] = [];
  const h = { "sec-fetch-site": "same-origin" };
  const call = async (method: string, handler: Parameters<typeof runAccountRoute>[2], headers: Record<string, string>, body: string | undefined, st = store) => {
    const { rt, logs: l } = runtime(st);
    const res = await runAccountRoute(req(method, { ...h, ...headers }, body), "fitness-profile account test", handler, rt, { body: body !== undefined });
    bodies.push(await res.text());
    logs.push(...l);
  };
  const status = (_b: unknown, c: AccountContext, d: AccountDeps) => handleAccountStatus(c, d);
  const unlink = (_b: unknown, c: AccountContext, d: AccountDeps) => handleUnlink(c, d);
  await call("GET", status, { "x-ft-anon": A }, undefined);
  await call("POST", handleLink, { "x-ft-anon": A }, JSON.stringify(yes));
  await call("POST", handleLink, { "x-ft-anon": B }, JSON.stringify(yes));
  await call("GET", status, { "x-ft-anon": B }, undefined);
  await call("POST", handleRestore, {}, "{}");
  await call("DELETE", unlink, { "x-ft-anon": B }, undefined);
  await call("DELETE", unlink, { "x-ft-anon": A }, undefined);
  // A store that fails: the log line is a fixed string.
  const failing = new MemoryAccountStore();
  failing.linkedTo = async () => {
    throw new Error(`relation lookup failed for ${EMAIL} user ${USER}`);
  };
  await call("POST", handleRestore, { "x-ft-anon": A }, "{}", failing);
  await call("GET", status, { "x-ft-anon": A }, undefined, failing);
  assert.ok(logs.length >= 2, "failures were logged");
  for (const text of [...bodies, ...logs]) {
    assert.ok(!text.includes(EMAIL) && !text.includes("@"), `no email: ${text}`);
    assert.ok(!/user_?id/i.test(text), `no user id key: ${text}`);
    assert.ok(!new RegExp(`\\b${USER}\\b`).test(text.replace(/\d{4}-\d{2}(-\d{2})?/g, "")), `no user id value: ${text}`);
  }
  for (const l of logs) {
    assert.ok(!l.includes(A) && !l.includes(B), "no athlete id in a log");
    assert.ok(!l.includes("203.0.113.9"), "no IP in a log");
    assert.match(l, /^fitness-profile account test: failed \(500\)$/);
  }
});

test("leak: the route wiring passes only the session's user id on, and the account code never reads the email", () => {
  const wiring = readFileSync("src/lib/fitness-profile/account-route.ts", "utf8");
  assert.match(wiring, /return s \? \{ userId: s\.userId \} : null;/);
  const files = ["src/lib/fitness-profile/account-store.ts", ...readdirSync("src/lib/fitness-profile/account").map((f) => join("src/lib/fitness-profile/account", f))];
  for (const f of files) {
    const src = readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
    assert.ok(!/\bemail\b/i.test(src), `${f} reads no email`);
    assert.ok(!/crossfitUsers|crossfit_users/.test(src), `${f} never reads the users table`);
  }
});

test("community leak (D-117): a user id or an email riding on an input row never reaches a table, and the community code never reads either", () => {
  const rows = many(40, (a, i) => ({ ...liftRow(a, "front-squat", 100 + i * 5), userId: 1000 + i, user_id: 1000 + i, email: `athlete${i}@example.com` }), {});
  const text = serializeTable(buildCommunityTable(rows, { built: BUILT, version: VERSION }, lib).table!);
  assert.ok(!text.includes("@") && !/user_?id|email/i.test(text));
  for (let i = 0; i < 40; i++) assert.ok(!text.includes(String(1000 + i)), "no user id value");
  // Same table with or without them: linking changes nothing about who or what counts.
  const plain = many(40, (a, i) => liftRow(a, "front-squat", 100 + i * 5), {});
  assert.equal(text, serializeTable(buildCommunityTable(plain, { built: BUILT, version: VERSION }, lib).table!));
  const files = ["src/lib/fitness-profile/community-store.ts", ...readdirSync("src/lib/fitness-profile/community").map((f) => join("src/lib/fitness-profile/community", f))];
  for (const f of files) {
    const src = readFileSync(f, "utf8");
    assert.ok(!/userId|user_id|\bemail\b|crossfitUsers/i.test(src), `${f} never reads a user id or an email`);
  }
});
