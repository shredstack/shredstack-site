/**
 * Request plumbing shared by the Phase 2c athlete routes (server only): an in-memory speed bump, a capped
 * body read and JSON parsing. The IP is only an in-memory rate-limit key for this serverless instance: it
 * is never stored or logged (data-and-privacy.md). Handlers stay pure (athlete/handlers.ts).
 */
import { clientIp, createRateLimiter } from "@/lib/rate-limit";
import { bundledLibrary } from "./bundled-library";
import type { AthleteDeps } from "./athlete/handlers";
import { postgresAthleteStore } from "./athlete-store";
import { NO_STORE, readCapped, toResponse } from "./http";
import type { HandlerResult } from "./import-handler";

/** 30 requests per 10 minutes per instance (ShredStack judgment: a few saves per path, plus retries). */
const limiter = createRateLimiter({ limit: 30, windowMs: 10 * 60 * 1000 });
/** MAX_EVIDENCE rows of ~250 bytes each, with room to spare. ShredStack judgment. */
export const MAX_ATHLETE_BODY = 768 * 1024;

const err = (status: number, code: string, message: string) => Response.json({ error: { code, message } }, { status, headers: NO_STORE });

export const athleteDeps = (): AthleteDeps => ({ store: postgresAthleteStore, now: Date.now, lib: bundledLibrary() });

/** Rate-limit, read and parse the body, run the handler. Errors are logged without bodies, ids or IPs. */
export async function runAthleteRoute(request: Request, where: string, handler: (body: unknown, deps: AthleteDeps) => Promise<HandlerResult>): Promise<Response> {
  const limit = limiter.check(clientIp(request));
  if (!limit.ok) return Response.json({ error: { code: "rate_limited", message: "Too many requests. Try again in a few minutes." } }, { status: 429, headers: { ...NO_STORE, "Retry-After": String(limit.retryAfterSeconds) } });
  const raw = await readCapped(request.body, MAX_ATHLETE_BODY);
  if (raw === null) return err(413, "payload_too_large", "Too much data.");
  let body: unknown;
  try {
    body = JSON.parse(new TextDecoder().decode(raw));
  } catch {
    return err(400, "invalid_json", "The body isn't valid JSON.");
  }
  const result = await handler(body, athleteDeps());
  if (result.status >= 500) console.error(`${where}: failed (${result.status})`);
  return toResponse(result);
}
