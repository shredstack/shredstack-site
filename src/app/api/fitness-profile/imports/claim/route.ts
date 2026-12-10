import { handleClaim, MESSAGES } from "@/lib/fitness-profile/import-handler";
import { logError, NO_STORE, readCapped, toResponse } from "@/lib/fitness-profile/http";
import { postgresImportStore } from "@/lib/fitness-profile/store";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// A speed bump per serverless instance; the 256-bit token is what actually protects the data.
const limiter = createRateLimiter({ limit: 30, windowMs: 60 * 1000 });

/**
 * POST /api/fitness-profile/imports/claim { token }: the browser claims a one-time import. The token is
 * in the body (not the URL) so it stays out of API logs. Single use: the row is deleted as it's read.
 */
export async function POST(request: Request) {
  const limit = limiter.check(clientIp(request));
  if (!limit.ok) {
    return Response.json(
      { error: { code: "rate_limited", message: "Too many tries. Wait a minute and try again." } },
      { status: 429, headers: { ...NO_STORE, "Retry-After": String(limit.retryAfterSeconds) } }
    );
  }
  const raw = await readCapped(request.body, 1024);
  let body: unknown = null;
  try {
    body = raw ? JSON.parse(new TextDecoder().decode(raw)) : null;
  } catch {
    body = null;
  }
  if (body === null && raw === null) {
    return Response.json({ error: { code: "invalid_request", message: MESSAGES.invalid_request } }, { status: 400, headers: NO_STORE });
  }
  const result = await handleClaim(body, { now: Date.now, store: postgresImportStore, onError: logError("fitness-profile claim") });
  return toResponse(result);
}
