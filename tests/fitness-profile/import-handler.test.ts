/** Every status in spec §3.3 through the pure handlers, with an in-memory store and a fake clock. */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CLAIM_TTL_MS,
  GLOBAL_LIMIT_PER_HOUR,
  MAX_BODY_BYTES,
  SENDER_LIMIT_PER_HOUR,
  handleClaim,
  handleImport,
  isJsonContentType,
  type ImportDeps,
} from "@/lib/fitness-profile/import-handler";
import { FakeClock, MemoryStore, OLD_SECRET, ORIGIN, SECRET, sampleProfile, signedRequest } from "./helpers";

function setup(secrets: ImportDeps["secrets"] = { current: SECRET }) {
  const clock = new FakeClock();
  const store = new MemoryStore();
  const deps: ImportDeps = { now: clock.now, secrets, store };
  return { clock, store, deps };
}

const code = (r: { body: Record<string, unknown> }) => (r.body.error as { code: string } | undefined)?.code;
const tokenOf = (claimUrl: string) => claimUrl.split("/").pop()!;

test("201: stores an encrypted import and returns a claim URL on this origin, expiring in 30 min", async () => {
  const { clock, store, deps } = setup();
  const r = await handleImport(signedRequest(clock), deps);
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const url = r.body.claim_url as string;
  assert.match(url, new RegExp(`^${ORIGIN}/tools/fitness-test/import/[A-Za-z0-9_-]{43}$`));
  assert.equal(r.body.expires_at, "2026-12-11T18:30:00Z");
  assert.equal(store.imports.size, 1);
  const row = [...store.imports.values()][0];
  assert.equal(row.libraryVersion, "2026.12");
  assert.equal(row.expiresAt.getTime() - row.createdAt.getTime(), CLAIM_TTL_MS);
  assert.equal(row.ciphertext.includes(Buffer.from("back-squat")), false, "payload is encrypted at rest");
  assert.equal(row.tokenHash.includes(tokenOf(url)), false);
});

test("503 import_disabled when no secret is configured (even with a rotation secret alone)", async () => {
  for (const secrets of [{}, { previous: OLD_SECRET }]) {
    const { clock, store, deps } = setup(secrets);
    const r = await handleImport(signedRequest(clock), deps);
    assert.equal(r.status, 503);
    assert.equal(code(r), "import_disabled");
    assert.equal(store.sends.length, 0);
  }
});

test("415 unsupported_media_type", async () => {
  const { clock, deps } = setup();
  for (const ct of [null, "text/plain", "application/json; charset=latin-1", "application/jsonx", "multipart/form-data"]) {
    const r = await handleImport(signedRequest(clock, { contentType: ct }), deps);
    assert.equal(r.status, 415, String(ct));
    assert.equal(code(r), "unsupported_media_type");
  }
  assert.ok(isJsonContentType("application/json"));
  assert.ok(isJsonContentType("Application/JSON; charset=UTF-8"));
});

test("413 payload_too_large: by Content-Length, and by the capped read, before authentication", async () => {
  const { clock, store, deps } = setup();
  const declared = await handleImport(signedRequest(clock, { contentLength: String(MAX_BODY_BYTES + 1), signature: null }), deps);
  assert.equal(declared.status, 413);
  assert.equal(code(declared), "payload_too_large");
  const streamed = await handleImport(signedRequest(clock, { contentLength: null, streamedBytes: MAX_BODY_BYTES + 1 }), deps);
  assert.equal(streamed.status, 413);
  const exact = await handleImport(signedRequest(clock, { streamedBytes: MAX_BODY_BYTES }), deps);
  assert.equal(exact.status, 201, "exactly the cap is allowed");
  assert.equal(store.sends.length, 1);
});

test("401 missing_auth / stale_timestamp (with server_time) / invalid_signature; none are recorded", async () => {
  const { clock, store, deps } = setup();
  const missing = await handleImport(signedRequest(clock, { signature: null }), deps);
  assert.equal(missing.status, 401);
  assert.equal(code(missing), "missing_auth");

  const stale = await handleImport(signedRequest(clock, { timestampSeconds: clock.now() / 1000 - 301 }), deps);
  assert.equal(stale.status, 401);
  assert.equal(code(stale), "stale_timestamp");
  assert.equal((stale.body.error as { server_time: number }).server_time, 1797012000);

  const future = await handleImport(signedRequest(clock, { timestampSeconds: clock.now() / 1000 + 301 }), deps);
  assert.equal(code(future), "stale_timestamp");

  const wrong = await handleImport(signedRequest(clock, { secret: "not-the-secret-0000000000000000" }), deps);
  assert.equal(wrong.status, 401);
  assert.equal(code(wrong), "invalid_signature");
  assert.equal(store.sends.length, 0);
});

test("the rotation secret is accepted while FITNESS_PROFILE_IMPORT_SECRET_PREVIOUS is set", async () => {
  const { clock, deps } = setup({ current: SECRET, previous: OLD_SECRET });
  assert.equal((await handleImport(signedRequest(clock, { secret: OLD_SECRET }), deps)).status, 201);
  const { clock: c2, deps: d2 } = setup({ current: SECRET });
  assert.equal((await handleImport(signedRequest(c2, { secret: OLD_SECRET }), d2)).status, 401);
});

test("409 replayed_request: the same signature twice, even after a rejection", async () => {
  const { clock, store, deps } = setup();
  const req = signedRequest(clock);
  assert.equal((await handleImport(req, deps)).status, 201);
  const again = await handleImport(req, deps);
  assert.equal(again.status, 409);
  assert.equal(code(again), "replayed_request");
  assert.equal(store.imports.size, 1);

  const bad = signedRequest(clock, { body: "not json" });
  assert.equal((await handleImport(bad, deps)).status, 400);
  assert.equal((await handleImport(bad, deps)).status, 409, "a signed 400 is recorded too");
});

test("429 rate_limited per sender (10/h) with Retry-After, sliding window", async () => {
  const { clock, deps } = setup();
  for (let i = 0; i < SENDER_LIMIT_PER_HOUR; i++) {
    assert.equal((await handleImport(signedRequest(clock, { body: JSON.stringify(sampleProfile({ generated_at: `2026-12-11T17:${String(i).padStart(2, "0")}:00Z` })) }), deps)).status, 201);
    clock.advance(60);
  }
  const limited = await handleImport(signedRequest(clock), deps);
  assert.equal(limited.status, 429);
  assert.equal(code(limited), "rate_limited");
  // The first send was 600 s ago, so the window frees up in 3000 s.
  assert.equal((limited.body.error as { retry_after_seconds: number }).retry_after_seconds, 3000);
  assert.equal(limited.headers?.["Retry-After"], "3000");

  // Another sender is unaffected.
  assert.equal((await handleImport(signedRequest(clock, { sender: "snd_AnotherMemberPseudonym" }), deps)).status, 201);

  // A 429 doesn't count, so after Retry-After the sender gets one slot back.
  clock.advance(3000);
  assert.equal((await handleImport(signedRequest(clock), deps)).status, 201);
  assert.equal((await handleImport(signedRequest(clock, { body: JSON.stringify(sampleProfile({ generated_at: "2026-12-11T19:00:00Z" })) }), deps)).status, 429);
});

test("429 rate_limited globally (300/h across senders)", async () => {
  const { clock, store, deps } = setup();
  for (let i = 0; i < GLOBAL_LIMIT_PER_HOUR; i++) {
    store.sends.push({ signatureHash: `seed${i}`, senderHash: `sender${i % 50}`, createdAt: new Date(clock.now() - 1000), counted: true });
  }
  const r = await handleImport(signedRequest(clock, { sender: "snd_BrandNewMemberPseudonym" }), deps);
  assert.equal(r.status, 429);
  assert.equal(r.headers?.["Retry-After"], "3599");
});

test("rejected-but-signed requests (400, 422) count toward the sender limit", async () => {
  const { clock, deps } = setup();
  for (let i = 0; i < SENDER_LIMIT_PER_HOUR; i++) {
    const r = await handleImport(signedRequest(clock, { body: `{"n":${i}}` }), deps);
    assert.equal(r.status, 422);
  }
  assert.equal((await handleImport(signedRequest(clock), deps)).status, 429);
});

test("400 invalid_json, including invalid UTF-8", async () => {
  const { clock, deps } = setup();
  for (const body of ["{", "", "{\"a\":1}x", new Uint8Array([0x7b, 0xff, 0x7d])]) {
    const r = await handleImport(signedRequest(clock, { body }), deps);
    assert.equal(r.status, 400, String(body));
    assert.equal(code(r), "invalid_json");
  }
});

test("422 schema_rejected with dot-joined paths, capped at 50 issues", async () => {
  const { clock, deps } = setup();
  const p = sampleProfile() as unknown as Record<string, unknown>;
  (p.athlete as Record<string, unknown>).name = "Someone";
  const r = await handleImport(signedRequest(clock, { body: JSON.stringify(p) }), deps);
  assert.equal(r.status, 422);
  const err = r.body.error as { code: string; issues: { path: string; code: string; message: string }[]; issues_truncated: boolean };
  assert.equal(err.code, "schema_rejected");
  assert.deepEqual(err.issues.map((i) => [i.path, i.code]), [["athlete", "unrecognized_keys"]]);
  assert.equal(err.issues_truncated, false);

  const many = sampleProfile();
  many.lifts = Array.from({ length: 60 }, () => ({ ...many.lifts[0], reps: 99 }));
  const r2 = await handleImport(signedRequest(clock, { body: JSON.stringify(many) }), deps);
  const err2 = r2.body.error as { issues: { path: string }[]; issues_truncated: boolean };
  assert.equal(err2.issues.length, 50);
  assert.equal(err2.issues_truncated, true);
  assert.equal(err2.issues[3].path, "lifts.3.reps");
});

test("422 consent_required when share_with_shredstack is false", async () => {
  const { clock, store, deps } = setup();
  const r = await handleImport(signedRequest(clock, { body: JSON.stringify(sampleProfile({ consent: { share_with_shredstack: false, contribute_to_community: false } })) }), deps);
  assert.equal(r.status, 422);
  assert.equal(code(r), "consent_required");
  assert.equal(store.imports.size, 0);
});

test("500 server_error never echoes internals", async () => {
  const { clock, store, deps } = setup();
  store.saveImport = async () => {
    throw new Error("connection string postgres://secret@host");
  };
  const errors: unknown[] = [];
  const r = await handleImport(signedRequest(clock), { ...deps, onError: (e) => errors.push(e) });
  assert.equal(r.status, 500);
  assert.equal(code(r), "server_error");
  assert.equal(JSON.stringify(r.body).includes("postgres"), false);
  assert.equal(errors.length, 1);
});

test("claim: single use, returns the profile and received_at", async () => {
  const { clock, store, deps } = setup();
  const created = await handleImport(signedRequest(clock), deps);
  const token = tokenOf(created.body.claim_url as string);
  clock.advance(60);
  const claimed = await handleClaim({ token }, { now: clock.now, store });
  assert.equal(claimed.status, 200);
  assert.deepEqual(claimed.body.profile, sampleProfile());
  assert.equal(claimed.body.received_at, "2026-12-11T18:00:00Z");
  assert.equal(store.imports.size, 0, "deleted on claim");
  const again = await handleClaim({ token }, { now: clock.now, store });
  assert.equal(again.status, 404);
  assert.equal(code(again), "not_found");
});

test("claim: expired, unknown and malformed tokens are 404; a bad body is 400", async () => {
  const { clock, store, deps } = setup();
  const created = await handleImport(signedRequest(clock), deps);
  const token = tokenOf(created.body.claim_url as string);
  clock.advance(30 * 60);
  assert.equal((await handleClaim({ token }, { now: clock.now, store })).status, 404, "expired at exactly 30 min");
  assert.equal(store.imports.size, 0, "swept");
  assert.equal((await handleClaim({ token: "A".repeat(43) }, { now: clock.now, store })).status, 404);
  assert.equal((await handleClaim({ token: "../etc" }, { now: clock.now, store })).status, 404);
  for (const body of [null, [], {}, { token: 5 }, "token"]) assert.equal((await handleClaim(body, { now: clock.now, store })).status, 400);
});

test("sweeps run on authenticated imports and on claims; send rows older than 24 h go", async () => {
  const { clock, store, deps } = setup();
  await handleImport(signedRequest(clock), deps);
  assert.equal(store.sweeps, 1);
  clock.advance(24 * 3600 + 1);
  await handleClaim({ token: "x".repeat(43) }, { now: clock.now, store });
  assert.equal(store.sends.length, 0);
  assert.equal(store.sweeps, 2);
  await handleImport(signedRequest(clock, { signature: null }), deps);
  assert.equal(store.sweeps, 2, "unauthenticated requests never touch the store");
});
