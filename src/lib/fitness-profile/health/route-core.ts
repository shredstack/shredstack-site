/**
 * Request plumbing for the health route (D-167), with every dependency injected so tests run it without a database:
 * rate limit, same-origin check, the `x-ft-anon` header, a small capped JSON body and the handler. The real wiring is
 * src/lib/fitness-profile/health-route.ts. Logs are fixed strings: never an id, an IP, a body or an answer.
 */
import { clientIp, createRateLimiter, type RateLimiter } from "@/lib/rate-limit";
import { anonIdFrom } from "../account/route-core";
import { NO_STORE, isSameOrigin, readCapped, toResponse } from "../http";
import type { HandlerResult } from "../import-handler";
import type { HealthContext, HealthDeps } from "./handlers";

/** 30 requests per 10 minutes per instance (ShredStack judgment: saves are debounced, plus a delete or two). */
export const HEALTH_RATE_LIMIT = { limit: 30, windowMs: 10 * 60 * 1000 } as const;
/** The whole answer store is well under 2 KB; 8 KB leaves room. ShredStack judgment. */
export const MAX_HEALTH_BODY = 8 * 1024;

export const healthLimiter = createRateLimiter(HEALTH_RATE_LIMIT);

export interface HealthRuntime {
  deps: () => HealthDeps;
  limiter: RateLimiter;
  log: (line: string) => void;
}

export type HealthHandler = (body: unknown, ctx: HealthContext, deps: HealthDeps) => Promise<HandlerResult>;

const err = (status: number, code: string, message: string, headers: Record<string, string> = {}) =>
  Response.json({ error: { code, message } }, { status, headers: { ...NO_STORE, ...headers } });

export async function runHealthRoute(request: Request, where: string, handler: HealthHandler, rt: HealthRuntime, opts: { body: boolean }): Promise<Response> {
  const limit = rt.limiter.check(clientIp(request));
  if (!limit.ok) return err(429, "rate_limited", "Too many requests. Try again in a few minutes.", { "Retry-After": String(limit.retryAfterSeconds) });
  let body: unknown = undefined;
  if (opts.body) {
    const raw = await readCapped(request.body, MAX_HEALTH_BODY);
    if (raw === null) return err(413, "payload_too_large", "Too much data.");
    try {
      body = JSON.parse(new TextDecoder().decode(raw));
    } catch {
      return err(400, "invalid_json", "The body isn't valid JSON.");
    }
  }
  const ctx: HealthContext = { anonId: anonIdFrom(request), sameOrigin: isSameOrigin(request) };
  const result = await handler(body, ctx, rt.deps());
  if (result.status >= 500) rt.log(`${where}: failed (${result.status})`);
  return toResponse(result);
}
