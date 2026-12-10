/**
 * Claim tokens and payload encryption at rest (phase-3-import-spec.md §3.5, decision D6).
 *
 * - Token: 32 random bytes, base64url without padding (43 chars). Only the claim link holds it.
 * - The database stores sha256(token) as the row key, never the token.
 * - Key: HKDF-SHA256(ikm = token bytes, salt = "shredstack.fitness-profile.import", info = "aes-256-gcm v1", 32 bytes).
 *   AES-256-GCM with a fresh random 12-byte IV per row; AAD = the token hash.
 *
 * So a database dump alone can't decrypt anything, and there is no extra secret to manage.
 * Server only (node:crypto).
 */
import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes } from "node:crypto";

export const TOKEN_BYTES = 32;
/** base64url, no padding: 32 bytes → 43 characters. */
export const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
export const HKDF_SALT = "shredstack.fitness-profile.import";
export const HKDF_INFO = "aes-256-gcm v1";
export const IV_BYTES = 12;
export const AUTH_TAG_BYTES = 16;

export const sha256Hex = (data: string | Uint8Array) => createHash("sha256").update(data).digest("hex");

export function newToken(random: (n: number) => Uint8Array = randomBytes): string {
  return Buffer.from(random(TOKEN_BYTES)).toString("base64url");
}

export const isToken = (value: unknown): value is string => typeof value === "string" && TOKEN_RE.test(value);

/** sha256 hex of the token's ASCII text: the primary key of fitness_profile_imports. */
export const tokenHash = (token: string) => sha256Hex(token);

function tokenBytes(token: string): Buffer {
  if (!isToken(token)) throw new Error("malformed claim token");
  return Buffer.from(token, "base64url");
}

export function deriveKey(token: string): Buffer {
  return Buffer.from(hkdfSync("sha256", tokenBytes(token), Buffer.from(HKDF_SALT, "utf8"), Buffer.from(HKDF_INFO, "utf8"), 32));
}

export interface Sealed {
  tokenHash: string;
  ciphertext: Buffer;
  iv: Buffer;
  authTag: Buffer;
}

export function seal(token: string, plaintext: Uint8Array, random: (n: number) => Uint8Array = randomBytes): Sealed {
  const hash = tokenHash(token);
  const iv = Buffer.from(random(IV_BYTES));
  const cipher = createCipheriv("aes-256-gcm", deriveKey(token), iv, { authTagLength: AUTH_TAG_BYTES });
  cipher.setAAD(Buffer.from(hash, "ascii"));
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  return { tokenHash: hash, ciphertext, iv, authTag: cipher.getAuthTag() };
}

/** Throws when the token (or the row) is wrong: GCM authentication fails. */
export function open(token: string, sealed: Omit<Sealed, "tokenHash">): Buffer {
  const decipher = createDecipheriv("aes-256-gcm", deriveKey(token), sealed.iv, { authTagLength: AUTH_TAG_BYTES });
  decipher.setAAD(Buffer.from(tokenHash(token), "ascii"));
  decipher.setAuthTag(sealed.authTag);
  return Buffer.concat([decipher.update(sealed.ciphertext), decipher.final()]);
}
