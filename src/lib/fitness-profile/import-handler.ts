/**
 * POST /api/fitness-profile/imports and POST /api/fitness-profile/imports/claim as pure,
 * dependency-injected handlers (phase-3-import-spec.md §3–§4). The routes only adapt a Request to
 * these inputs and the result to a Response; tests drive these with an in-memory store and a fake clock.
 *
 * Check order for an import (first failure wins), spec §3.3:
 *   1 secret not configured → 503 import_disabled      8 rate limit (sender 10/h, global 300/h) → 429 rate_limited
 *   2 Content-Type not JSON → 415 unsupported_media_type 9 body not JSON → 400 invalid_json
 *   3 body over 2 MiB → 413 payload_too_large           10 schema (layer 1) → 422 schema_rejected
 *   4 auth headers missing/malformed → 401 missing_auth  11 consent.share_with_shredstack !== true → 422 consent_required
 *   5 |now − timestamp| > 300 s → 401 stale_timestamp    12 stored → 201 { claim_url, expires_at }
 *   6 signature mismatch → 401 invalid_signature         13 anything unexpected → 500 server_error
 *   7 signature seen in the last 24 h → 409 replayed_request
 *
 * Every authenticated request is recorded (signature hash, sender hash, time) for replay detection.
 * Requests rejected at 9–11 count toward the rate limit; a 429'd request is recorded (so it can't be
 * replayed later) but doesn't count, so a waiting client isn't locked out longer.
 */
import { isToken, newToken, open, seal, sha256Hex, tokenHash } from "./crypto";
import { verify, type AuthHeaders } from "./signing";
import { validateLayer1, type SchemaIssue } from "./validate";

export const MAX_BODY_BYTES = 2 * 1024 * 1024; // 2 MiB
export const CLAIM_TTL_MS = 30 * 60 * 1000;
export const SEND_RETENTION_MS = 24 * 60 * 60 * 1000;
export const RATE_WINDOW_MS = 60 * 60 * 1000;
export const SENDER_LIMIT_PER_HOUR = 10;
export const GLOBAL_LIMIT_PER_HOUR = 300;
export const CLAIM_PATH = "/tools/fitness-test/import";

/** Every error code the import endpoint can return. The contract doc's drift test checks both directions. */
export const IMPORT_ERROR_CODES = [
  "import_disabled",
  "unsupported_media_type",
  "payload_too_large",
  "missing_auth",
  "stale_timestamp",
  "invalid_signature",
  "replayed_request",
  "rate_limited",
  "invalid_json",
  "schema_rejected",
  "consent_required",
  "server_error",
] as const;
export type ImportErrorCode = (typeof IMPORT_ERROR_CODES)[number];

/** Browser-facing claim endpoint codes (not part of the MCP contract). */
export const CLAIM_ERROR_CODES = ["invalid_request", "not_found", "rate_limited", "server_error"] as const;
export type ClaimErrorCode = (typeof CLAIM_ERROR_CODES)[number];

export const MESSAGES: Record<ImportErrorCode | ClaimErrorCode, string> = {
  import_disabled: "Profile imports are not enabled on this server.",
  unsupported_media_type: "Send the profile as application/json.",
  payload_too_large: `The profile is larger than ${MAX_BODY_BYTES} bytes.`,
  missing_auth: "The X-ShredStack-Timestamp, X-ShredStack-Sender and X-ShredStack-Signature headers are required and must match their formats.",
  stale_timestamp: "X-ShredStack-Timestamp is more than 300 seconds from the server's clock. Sign again with the current time.",
  invalid_signature: "The signature doesn't match. Sign the exact bytes sent with the shared secret.",
  replayed_request: "This signature was already used. Sign again with a fresh timestamp.",
  rate_limited: "Too many profile imports. Wait for Retry-After seconds, or use the file instead.",
  invalid_json: "The body isn't valid UTF-8 JSON.",
  schema_rejected: "The profile doesn't match the shredstack.fitness-profile 1.0, 1.1 or 1.2 schema.",
  consent_required: "consent.share_with_shredstack must be true: send only after the member agrees.",
  server_error: "Something went wrong on ShredStack's side. Retry once with a fresh signature, or use the file instead.",
  invalid_request: "Send { \"token\": \"…\" }.",
  not_found: "This link has expired or was already used. Ask Claude to send your profile again.",
};

// ── Store (implemented over Postgres in store.ts and in memory by the tests) ────────────────────

export interface ImportRow {
  tokenHash: string;
  ciphertext: Buffer;
  iv: Buffer;
  authTag: Buffer;
  senderHash: string;
  sizeBytes: number;
  libraryVersion: string;
  createdAt: Date;
  expiresAt: Date;
}

export interface RateWindow {
  /** Counted sends from this sender since `since`, and the oldest one's time. */
  senderCount: number;
  senderOldest: Date | null;
  globalCount: number;
  globalOldest: Date | null;
}

export interface ImportStore {
  /** Delete expired imports and send rows older than `sendsBefore`. */
  sweep(now: Date, sendsBefore: Date): Promise<void>;
  /** True when this signature hash was recorded after `since`. */
  signatureSeen(signatureHash: string, since: Date): Promise<boolean>;
  rateWindow(senderHash: string, since: Date): Promise<RateWindow>;
  /** Insert a send row; false when the signature hash already exists (a concurrent replay). */
  recordSend(row: { signatureHash: string; senderHash: string; createdAt: Date; counted: boolean }): Promise<boolean>;
  saveImport(row: ImportRow): Promise<void>;
  /** Atomically delete and return an unexpired import (single use). */
  claimImport(tokenHash: string, now: Date): Promise<ImportRow | null>;
}

// ── Results ─────────────────────────────────────────────────────────────────────────────────

export interface HandlerResult {
  status: number;
  body: Record<string, unknown>;
  headers?: Record<string, string>;
}

function fail(status: number, code: ImportErrorCode | ClaimErrorCode, extra: Record<string, unknown> = {}, headers?: Record<string, string>): HandlerResult {
  return { status, body: { error: { code, message: MESSAGES[code], ...extra } }, ...(headers ? { headers } : {}) };
}

/** `2026-12-11T18:30:00Z`: whole seconds, the form the contract documents. */
export const isoSeconds = (d: Date) => d.toISOString().replace(/\.\d{3}Z$/, "Z");

// ── Import ──────────────────────────────────────────────────────────────────────────────────

export interface ImportRequest {
  contentType: string | null;
  contentLength: string | null;
  headers: AuthHeaders;
  /** Reads the body with a hard cap; resolves null when more than `cap` bytes arrive. */
  readBody(cap: number): Promise<Uint8Array | null>;
  /** Origin of the deployment that served the request (claim_url is built from it). */
  origin: string;
}

export interface ImportDeps {
  now(): number;
  secrets: { current?: string; previous?: string };
  store: ImportStore;
  random?: (n: number) => Uint8Array;
  onError?(error: unknown): void;
}

/** application/json, optionally with charset=utf-8 (any case). Anything else is a 415. */
export function isJsonContentType(value: string | null): boolean {
  if (!value) return false;
  const [type, ...params] = value.split(";").map((s) => s.trim().toLowerCase());
  if (type !== "application/json") return false;
  return params.every((p) => p === "" || /^charset="?utf-8"?$/.test(p));
}

const utf8 = new TextDecoder("utf-8", { fatal: true });

function parseJson(bytes: Uint8Array): { ok: true; value: unknown } | { ok: false } {
  try {
    return { ok: true, value: JSON.parse(utf8.decode(bytes)) };
  } catch {
    return { ok: false };
  }
}

export async function handleImport(req: ImportRequest, deps: ImportDeps): Promise<HandlerResult> {
  try {
    // 1. Configured?
    const secrets = [deps.secrets.current, deps.secrets.previous].filter((s): s is string => Boolean(s && s.length));
    if (!deps.secrets.current) return fail(503, "import_disabled");

    // 2. Content type.
    if (!isJsonContentType(req.contentType)) return fail(415, "unsupported_media_type");

    // 3. Size: the declared length first, then a capped read (never an unbounded buffer).
    if (req.contentLength !== null && /^\d+$/.test(req.contentLength.trim()) && Number(req.contentLength) > MAX_BODY_BYTES) {
      return fail(413, "payload_too_large");
    }
    const body = await req.readBody(MAX_BODY_BYTES);
    if (body === null) return fail(413, "payload_too_large");

    // 4–6. Headers, clock skew, signature.
    const nowMs = deps.now();
    const auth = verify(secrets, req.headers, body, nowMs);
    if (!auth.ok) {
      if (auth.code === "stale_timestamp") return fail(401, "stale_timestamp", { server_time: auth.serverTime });
      return fail(401, auth.code);
    }

    const now = new Date(nowMs);
    const signatureHash = sha256Hex(auth.signature);
    const senderHash = sha256Hex(auth.sender);
    await deps.store.sweep(now, new Date(nowMs - SEND_RETENTION_MS)).catch((e) => deps.onError?.(e));

    // 7. Replay.
    if (await deps.store.signatureSeen(signatureHash, new Date(nowMs - SEND_RETENTION_MS))) return fail(409, "replayed_request");

    // 8. Rate limits (sliding hour).
    const since = new Date(nowMs - RATE_WINDOW_MS);
    const w = await deps.store.rateWindow(senderHash, since);
    const blocked: Date[] = [];
    if (w.senderCount >= SENDER_LIMIT_PER_HOUR && w.senderOldest) blocked.push(w.senderOldest);
    if (w.globalCount >= GLOBAL_LIMIT_PER_HOUR && w.globalOldest) blocked.push(w.globalOldest);
    if (blocked.length) {
      const freeAt = Math.max(...blocked.map((d) => d.getTime() + RATE_WINDOW_MS));
      const retry = Math.max(1, Math.ceil((freeAt - nowMs) / 1000));
      if (!(await deps.store.recordSend({ signatureHash, senderHash, createdAt: now, counted: false }))) return fail(409, "replayed_request");
      return fail(429, "rate_limited", { retry_after_seconds: retry }, { "Retry-After": String(retry) });
    }
    if (!(await deps.store.recordSend({ signatureHash, senderHash, createdAt: now, counted: true }))) return fail(409, "replayed_request");

    // 9–11. JSON, schema, consent (all count toward the rate limit, recorded above).
    const parsed = parseJson(body);
    if (!parsed.ok) return fail(400, "invalid_json");
    const layer1 = validateLayer1(parsed.value);
    if (!layer1.ok) {
      return fail(422, "schema_rejected", { issues: layer1.issues satisfies SchemaIssue[], issues_truncated: layer1.truncated });
    }
    if (layer1.profile.consent.share_with_shredstack !== true) return fail(422, "consent_required");

    // 12. Store, encrypted with a key only the claim link can derive.
    const token = newToken(deps.random);
    const sealed = seal(token, body, deps.random);
    const expiresAt = new Date(nowMs + CLAIM_TTL_MS);
    await deps.store.saveImport({
      ...sealed,
      senderHash,
      sizeBytes: body.byteLength,
      libraryVersion: layer1.profile.generator.library_version,
      createdAt: now,
      expiresAt,
    });
    return { status: 201, body: { claim_url: `${req.origin}${CLAIM_PATH}/${token}`, expires_at: isoSeconds(expiresAt) } };
  } catch (error) {
    deps.onError?.(error);
    return fail(500, "server_error");
  }
}

// ── Claim ───────────────────────────────────────────────────────────────────────────────────

export interface ClaimDeps {
  now(): number;
  store: ImportStore;
  onError?(error: unknown): void;
}

/** Body { token }: atomic delete, decrypt, return. Unknown, used, expired and malformed tokens are all 404. */
export async function handleClaim(body: unknown, deps: ClaimDeps): Promise<HandlerResult> {
  if (!body || typeof body !== "object" || Array.isArray(body) || typeof (body as { token?: unknown }).token !== "string") {
    return fail(400, "invalid_request");
  }
  const token = (body as { token: string }).token;
  try {
    const nowMs = deps.now();
    const now = new Date(nowMs);
    await deps.store.sweep(now, new Date(nowMs - SEND_RETENTION_MS)).catch((e) => deps.onError?.(e));
    if (!isToken(token)) return fail(404, "not_found");
    const row = await deps.store.claimImport(tokenHash(token), now);
    if (!row) return fail(404, "not_found");
    const profile = JSON.parse(utf8.decode(open(token, row)));
    return { status: 200, body: { profile, received_at: isoSeconds(row.createdAt) } };
  } catch (error) {
    deps.onError?.(error);
    return fail(500, "server_error");
  }
}
