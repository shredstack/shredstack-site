import { z } from "zod";
import { postgresAthleteStore } from "@/lib/fitness-profile/athlete-store";
import { NO_STORE, readCapped } from "@/lib/fitness-profile/http";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Retired in Phase 2c (docs/how-fit-are-you/data-and-privacy.md). Imports now save through
 * /api/fitness-profile/athlete*, after the consent card. Kept only so a page loaded before the deploy can
 * still withdraw: DELETE removes everything kept under that id (the migrated athlete, its v1 rows and the
 * retired contribution). Remove this route with the migration that drops the old tables.
 */
const limiter = createRateLimiter({ limit: 20, windowMs: 10 * 60 * 1000 });

const err = (status: number, code: string, message: string) => Response.json({ error: { code, message } }, { status, headers: NO_STORE });

export async function POST() {
  return err(410, "gone", "Community sharing moved. Reload the page to see the new saving options.");
}

/** DELETE /api/fitness-profile/contributions { contribution_id } */
export async function DELETE(request: Request) {
  if (!limiter.check(clientIp(request)).ok) return err(429, "rate_limited", "Too many requests. Try again in a few minutes.");
  const raw = await readCapped(request.body, 4096);
  if (raw === null) return err(413, "payload_too_large", "Too much data.");
  let value: unknown;
  try {
    value = JSON.parse(new TextDecoder().decode(raw));
  } catch {
    return err(400, "invalid_json", "The body isn't valid JSON.");
  }
  const parsed = z.strictObject({ contribution_id: z.uuid() }).safeParse(value);
  if (!parsed.success) return err(400, "invalid_request", "Send { \"contribution_id\": \"<uuid>\" }.");
  try {
    const r = await postgresAthleteStore.deleteAthlete(parsed.data.contribution_id);
    return Response.json({ deleted: r.athlete || r.contribution || r.testWeek > 0 }, { headers: NO_STORE });
  } catch {
    console.error("fitness-profile contribution delete: failed");
    return err(500, "server_error", "Couldn't delete right now.");
  }
}
