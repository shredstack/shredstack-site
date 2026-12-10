/**
 * Request signing for POST /api/fitness-profile/imports (phase-3-import-spec.md §3.2, decision D5).
 *
 *   signing_input = ASCII(timestamp) + "." + ASCII(sender) + "." + raw_body_bytes
 *   signature     = "v1=" + lowercase_hex(HMAC-SHA256(key = UTF-8 bytes of the shared secret, msg = signing_input))
 *
 * The bytes signed are the bytes sent: the body is never re-serialized before verifying. The MCP-facing
 * description (and a worked example a test recomputes) lives in docs/how-fit-are-you/import-endpoint-contract.md.
 * Server only (node:crypto).
 */
import { createHmac, timingSafeEqual } from "node:crypto";

export const SIGNATURE_VERSION = "v1";
export const MAX_SKEW_SECONDS = 300;

export const TIMESTAMP_HEADER = "x-shredstack-timestamp";
export const SENDER_HEADER = "x-shredstack-sender";
export const SIGNATURE_HEADER = "x-shredstack-signature";

/** Unix time in seconds, decimal ASCII digits only. */
export const TIMESTAMP_RE = /^[0-9]{1,12}$/;
/** Opaque per-member pseudonym the MCP derives with its own salt (never a raw PushPress id or email). */
export const SENDER_RE = /^[A-Za-z0-9_-]{16,128}$/;
export const SIGNATURE_RE = /^v1=[0-9a-f]{64}$/;

const encoder = new TextEncoder();

/** The exact bytes that get signed. */
export function signingInput(timestamp: string, sender: string, body: Uint8Array): Buffer {
  return Buffer.concat([Buffer.from(`${timestamp}.${sender}.`, "ascii"), Buffer.from(body)]);
}

export function sign(secret: string, timestamp: string, sender: string, body: Uint8Array | string): string {
  const bytes = typeof body === "string" ? encoder.encode(body) : body;
  const mac = createHmac("sha256", Buffer.from(secret, "utf8")).update(signingInput(timestamp, sender, bytes)).digest("hex");
  return `${SIGNATURE_VERSION}=${mac}`;
}

/** Constant-time comparison against every configured secret (current, then the rotation secret). */
export function signatureMatches(secrets: readonly string[], timestamp: string, sender: string, body: Uint8Array, signature: string): boolean {
  const given = Buffer.from(signature, "ascii");
  let ok = false;
  for (const secret of secrets) {
    const expected = Buffer.from(sign(secret, timestamp, sender, body), "ascii");
    // Lengths are equal whenever the header matched SIGNATURE_RE; the check keeps timingSafeEqual from throwing.
    if (expected.length === given.length && timingSafeEqual(expected, given)) ok = true;
  }
  return ok;
}

export interface AuthHeaders {
  timestamp: string | null;
  sender: string | null;
  signature: string | null;
}

export type VerifyResult =
  | { ok: true; timestamp: number; sender: string; signature: string }
  | { ok: false; code: "missing_auth" }
  | { ok: false; code: "stale_timestamp"; serverTime: number }
  | { ok: false; code: "invalid_signature" };

/** Header format → clock skew → signature (spec §3.3 steps 4–6). `nowMs` comes from the caller's clock. */
export function verify(secrets: readonly string[], headers: AuthHeaders, body: Uint8Array, nowMs: number): VerifyResult {
  const { timestamp, sender, signature } = headers;
  if (!timestamp || !sender || !signature || !TIMESTAMP_RE.test(timestamp) || !SENDER_RE.test(sender) || !SIGNATURE_RE.test(signature)) {
    return { ok: false, code: "missing_auth" };
  }
  const ts = Number(timestamp);
  if (Math.abs(nowMs / 1000 - ts) > MAX_SKEW_SECONDS) return { ok: false, code: "stale_timestamp", serverTime: Math.floor(nowMs / 1000) };
  if (!secrets.length || !signatureMatches(secrets, timestamp, sender, body, signature)) return { ok: false, code: "invalid_signature" };
  return { ok: true, timestamp: ts, sender, signature };
}
