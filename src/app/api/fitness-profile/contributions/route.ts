import { z } from "zod";
import { bundledLibrary } from "@/lib/fitness-profile/bundled-library";
import { validateContribution } from "@/lib/fitness-profile/contribution";
import { deleteContribution, replaceContribution } from "@/lib/fitness-profile/contribution-store";
import { NO_STORE, readCapped } from "@/lib/fitness-profile/http";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// A speed bump per serverless instance (same pattern as /api/fitness-test/results).
const limiter = createRateLimiter({ limit: 20, windowMs: 10 * 60 * 1000 });
const MAX_BODY = 256 * 1024;

const err = (status: number, code: string, message: string, extra: Record<string, unknown> = {}) =>
  Response.json({ error: { code, message, ...extra } }, { status, headers: NO_STORE });

async function readJson(request: Request): Promise<{ ok: true; value: unknown } | { ok: false; response: Response }> {
  const limit = limiter.check(clientIp(request));
  if (!limit.ok) return { ok: false, response: err(429, "rate_limited", "Too many requests. Try again in a few minutes.") };
  const raw = await readCapped(request.body, MAX_BODY);
  if (raw === null) return { ok: false, response: err(413, "payload_too_large", "Too much data.") };
  try {
    return { ok: true, value: JSON.parse(new TextDecoder().decode(raw)) };
  } catch {
    return { ok: false, response: err(400, "invalid_json", "The body isn't valid JSON.") };
  }
}

/**
 * POST /api/fitness-profile/contributions: opt-in community data points from an imported profile.
 * Replaces every point for the contribution_id. Derived points only (spec §7).
 */
export async function POST(request: Request) {
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const check = validateContribution(body.value, bundledLibrary(), Date.now());
  if (!check.ok) return err(422, "invalid_contribution", "Those data points don't pass validation.", { issues: check.issues, issues_truncated: check.truncated });
  try {
    await replaceContribution(check.contribution);
    return Response.json({ saved: true, points: check.contribution.points.length }, { headers: NO_STORE });
  } catch (error) {
    console.error("fitness-profile contribution:", error instanceof Error ? error.message : "unknown error");
    return err(500, "server_error", "Couldn't save right now.");
  }
}

/** DELETE /api/fitness-profile/contributions { contribution_id }: removes the contribution and all its points. */
export async function DELETE(request: Request) {
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const parsed = z.strictObject({ contribution_id: z.uuid() }).safeParse(body.value);
  if (!parsed.success) return err(400, "invalid_request", "Send { \"contribution_id\": \"<uuid>\" }.");
  try {
    const deleted = await deleteContribution(parsed.data.contribution_id);
    return Response.json({ deleted }, { headers: NO_STORE });
  } catch (error) {
    console.error("fitness-profile contribution delete:", error instanceof Error ? error.message : "unknown error");
    return err(500, "server_error", "Couldn't delete right now.");
  }
}
