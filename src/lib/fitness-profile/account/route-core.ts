/**
 * Request plumbing for the account routes (D-121), with every dependency injected so tests run it without a
 * database or a cookie store: same-origin check, rate limit, the `x-ft-anon` header, a small capped JSON body,
 * the session's user id, and the handler. The real wiring is src/lib/fitness-profile/account-route.ts.
 *
 * Logs are fixed strings: never an id, an email, an IP or a body.
 */
import { createRateLimiter, clientIp, type RateLimiter } from "@/lib/rate-limit";
import { NO_STORE, isSameOrigin, readCapped, toResponse } from "../http";
import type { HandlerResult } from "../import-handler";
import type { AccountContext, AccountDeps } from "./handlers";

/** v1's header for the anonymous id (`ANON_HEADER` in src/lib/fitness-test/server.ts): a header, never a cookie or the URL. */
export const ACCOUNT_ANON_HEADER = "x-ft-anon";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Requests per 10 minutes per instance (ShredStack judgment): a few links, unlinks and restores, plus retries. */
export const ACCOUNT_RATE_LIMIT = { limit: 20, windowMs: 10 * 60 * 1000 } as const;
/** The status check runs once per page view with an account box. ShredStack judgment. */
export const ACCOUNT_STATUS_RATE_LIMIT = { limit: 120, windowMs: 10 * 60 * 1000 } as const;
/** `{ "link_consent": { "version": "…" } }` with room to spare. */
export const MAX_ACCOUNT_BODY = 1024;

export const writeLimiter = createRateLimiter(ACCOUNT_RATE_LIMIT);
export const statusLimiter = createRateLimiter(ACCOUNT_STATUS_RATE_LIMIT);

export interface AccountRuntime {
  /** The magic-link session's user id, or null. Only the id: the email never reaches a handler. */
  session: () => Promise<{ userId: number } | null>;
  deps: () => AccountDeps;
  limiter: RateLimiter;
  /** Where failures are logged (console.error in production; captured in tests). */
  log: (line: string) => void;
}

export type AccountHandler = (body: unknown, ctx: AccountContext, deps: AccountDeps) => Promise<HandlerResult>;

const err = (status: number, code: string, message: string, headers: Record<string, string> = {}) =>
  Response.json({ error: { code, message } }, { status, headers: { ...NO_STORE, ...headers } });

export function anonIdFrom(request: Request): string | null {
  const v = request.headers.get(ACCOUNT_ANON_HEADER);
  return v && UUID_RE.test(v) ? v.toLowerCase() : null;
}

export async function runAccountRoute(request: Request, where: string, handler: AccountHandler, rt: AccountRuntime, opts: { body: boolean }): Promise<Response> {
  const limit = rt.limiter.check(clientIp(request));
  if (!limit.ok) return err(429, "rate_limited", "Too many requests. Try again in a few minutes.", { "Retry-After": String(limit.retryAfterSeconds) });
  let body: unknown = undefined;
  if (opts.body) {
    const raw = await readCapped(request.body, MAX_ACCOUNT_BODY);
    if (raw === null) return err(413, "payload_too_large", "Too much data.");
    const text = new TextDecoder().decode(raw).trim();
    if (text) {
      try {
        body = JSON.parse(text);
      } catch {
        return err(400, "invalid_json", "The body isn't valid JSON.");
      }
    }
  }
  let session: { userId: number } | null = null;
  try {
    session = await rt.session();
  } catch {
    session = null;
  }
  const ctx: AccountContext = { userId: session?.userId ?? null, anonId: anonIdFrom(request), sameOrigin: isSameOrigin(request) };
  const result = await handler(body, ctx, rt.deps());
  if (result.status >= 500) rt.log(`${where}: failed (${result.status})`);
  return toResponse(result);
}
