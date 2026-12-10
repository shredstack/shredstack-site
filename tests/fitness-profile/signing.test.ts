/** Request signing (spec §3.2) and claim-token crypto (spec §3.5). */
import assert from "node:assert/strict";
import { test } from "node:test";
import { deriveKey, isToken, newToken, open, seal, tokenHash } from "@/lib/fitness-profile/crypto";
import { sign, verify } from "@/lib/fitness-profile/signing";
import { SECRET, OLD_SECRET, SENDER } from "./helpers";

const VECTOR = {
  secret: "shredstack-import-TEST-secret-not-for-production",
  timestamp: "1797012000",
  sender: "snd_Qm9vbXRvd25BdGhsZXRlMDE",
  body: '{"schema":"shredstack.fitness-profile","schema_version":"1.0"}',
  signature: "v1=6de87dbbf5d83e9f09fb514295d9e782660ab443bd66dce554a677c51df2e3e0",
};

const enc = (s: string) => new TextEncoder().encode(s);

test("the spec §3.2 test vector reproduces exactly", () => {
  assert.equal(enc(VECTOR.body).byteLength, 62);
  assert.equal(sign(VECTOR.secret, VECTOR.timestamp, VECTOR.sender, VECTOR.body), VECTOR.signature);
  const ok = verify([VECTOR.secret], { timestamp: VECTOR.timestamp, sender: VECTOR.sender, signature: VECTOR.signature }, enc(VECTOR.body), 1797012000 * 1000);
  assert.deepEqual(ok, { ok: true, timestamp: 1797012000, sender: VECTOR.sender, signature: VECTOR.signature });
});

test("the signature covers the exact bytes: whitespace changes break it", () => {
  const sig = sign(SECRET, "1797012000", SENDER, '{"a":1}');
  const r = verify([SECRET], { timestamp: "1797012000", sender: SENDER, signature: sig }, enc('{"a": 1}'), 1797012000 * 1000);
  assert.deepEqual(r, { ok: false, code: "invalid_signature" });
});

test("timestamp and sender are covered by the signature", () => {
  const body = enc("{}");
  const sig = sign(SECRET, "1797012000", SENDER, body);
  assert.equal(verify([SECRET], { timestamp: "1797012001", sender: SENDER, signature: sig }, body, 1797012000 * 1000).ok, false);
  assert.equal(verify([SECRET], { timestamp: "1797012000", sender: `${SENDER}x`, signature: sig }, body, 1797012000 * 1000).ok, false);
});

test("clock skew: ±300 s accepted, 301 s rejected in both directions, with server_time", () => {
  const body = enc("{}");
  const at = (ts: number) => ({ timestamp: String(ts), sender: SENDER, signature: sign(SECRET, String(ts), SENDER, body) });
  const now = 1797012000;
  assert.equal(verify([SECRET], at(now - 300), body, now * 1000).ok, true);
  assert.equal(verify([SECRET], at(now + 300), body, now * 1000).ok, true);
  assert.deepEqual(verify([SECRET], at(now - 301), body, now * 1000), { ok: false, code: "stale_timestamp", serverTime: now });
  assert.deepEqual(verify([SECRET], at(now + 301), body, now * 1000), { ok: false, code: "stale_timestamp", serverTime: now });
});

test("the rotation secret is accepted alongside the current one", () => {
  const body = enc("{}");
  const h = { timestamp: "1797012000", sender: SENDER, signature: sign(OLD_SECRET, "1797012000", SENDER, body) };
  assert.equal(verify([SECRET], h, body, 1797012000 * 1000).ok, false);
  assert.equal(verify([SECRET, OLD_SECRET], h, body, 1797012000 * 1000).ok, true);
});

test("malformed or missing headers are missing_auth", () => {
  const body = enc("{}");
  const good = { timestamp: "1797012000", sender: SENDER, signature: sign(SECRET, "1797012000", SENDER, body) };
  const bad = [
    { ...good, timestamp: null },
    { ...good, timestamp: "1797012000.5" },
    { ...good, timestamp: "-1797012000" },
    { ...good, timestamp: "1234567890123" },
    { ...good, sender: null },
    { ...good, sender: "short" },
    { ...good, sender: "has spaces in it 1234" },
    { ...good, sender: "x".repeat(129) },
    { ...good, signature: null },
    { ...good, signature: good.signature.toUpperCase() },
    { ...good, signature: good.signature.slice(3) },
    { ...good, signature: `v2=${good.signature.slice(3)}` },
  ];
  for (const h of bad) assert.deepEqual(verify([SECRET], h, body, 1797012000 * 1000), { ok: false, code: "missing_auth" }, JSON.stringify(h));
});

test("tokens are 43-char base64url and unique", () => {
  const a = newToken();
  const b = newToken();
  assert.ok(isToken(a) && isToken(b));
  assert.equal(a.length, 43);
  assert.notEqual(a, b);
  assert.equal(isToken(`${a}=`), false);
  assert.equal(isToken(a.slice(1)), false);
  assert.match(tokenHash(a), /^[0-9a-f]{64}$/);
});

test("seal/open round-trip; a wrong token or tampered row fails", () => {
  const token = newToken();
  const plain = enc(JSON.stringify({ hello: "world" }));
  const sealed = seal(token, plain);
  assert.equal(sealed.iv.length, 12);
  assert.equal(sealed.authTag.length, 16);
  assert.equal(Buffer.from(open(token, sealed)).toString("utf8"), '{"hello":"world"}');
  assert.throws(() => open(newToken(), sealed));
  const tampered = { ...sealed, ciphertext: Buffer.from(sealed.ciphertext) };
  tampered.ciphertext[0] ^= 1;
  assert.throws(() => open(token, tampered));
  assert.notDeepEqual(seal(token, plain).iv, sealed.iv, "fresh IV per row");
});

test("the key is HKDF of the token bytes (32 bytes, deterministic per token)", () => {
  const token = newToken();
  assert.equal(deriveKey(token).length, 32);
  assert.deepEqual(deriveKey(token), deriveKey(token));
  assert.notDeepEqual(deriveKey(token), deriveKey(newToken()));
});
