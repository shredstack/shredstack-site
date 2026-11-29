import { createHash, timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";

export type AdminCheck = "ok" | "unauthorized" | "not-configured";

/** Header the admin UI sends with every server-verified request (see src/lib/admin-client.ts). */
export const ADMIN_PASSWORD_HEADER = "x-admin-password";

/**
 * Server-side admin password check with a constant-time comparison.
 *
 * Both values are SHA-256 hashed first so `timingSafeEqual` always compares
 * equal-length buffers and the comparison doesn't leak the password length.
 *
 * Used by /api/admin/* and the blog write APIs (/api/blog/*).
 */
export function checkAdminPassword(provided: string | null | undefined): AdminCheck {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) return "not-configured";
  if (!provided) return "unauthorized";

  const a = createHash("sha256").update(provided, "utf8").digest();
  const b = createHash("sha256").update(expected, "utf8").digest();
  return timingSafeEqual(a, b) ? "ok" : "unauthorized";
}

/** True when the request carries the correct admin password header. */
export function isAdminRequest(request: Request): boolean {
  return checkAdminPassword(request.headers.get(ADMIN_PASSWORD_HEADER)) === "ok";
}

/**
 * Returns an error response when the request isn't from the admin, or null when it is.
 * Call it BEFORE touching the database:
 *
 *   const denied = requireAdmin(request);
 *   if (denied) return denied;
 */
export function requireAdmin(request: Request): NextResponse | null {
  const auth = checkAdminPassword(request.headers.get(ADMIN_PASSWORD_HEADER));
  if (auth === "not-configured") {
    console.error("ADMIN_PASSWORD environment variable not set");
    return NextResponse.json({ error: "Admin authentication not configured" }, { status: 500 });
  }
  if (auth !== "ok") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return null;
}
