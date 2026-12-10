import { timingSafeEqual } from "node:crypto";
import { SEND_RETENTION_MS } from "@/lib/fitness-profile/import-handler";
import { NO_STORE } from "@/lib/fitness-profile/http";
import { postgresImportStore } from "@/lib/fitness-profile/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function authorized(header: string | null, secret: string | undefined): boolean {
  if (!secret || !header) return false;
  const given = Buffer.from(header);
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * GET /api/cron/fitness-profile-sweep: daily backstop (vercel.json crons). Imports and claims sweep as
 * they go; this deletes expired imports and send rows older than 24 h even on quiet days.
 * Vercel sends Authorization: Bearer $CRON_SECRET. Without CRON_SECRET set, every call is a 401.
 */
export async function GET(request: Request) {
  if (!authorized(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return Response.json({ error: { code: "unauthorized", message: "Missing or wrong cron secret." } }, { status: 401, headers: NO_STORE });
  }
  try {
    const now = Date.now();
    await postgresImportStore.sweep(new Date(now), new Date(now - SEND_RETENTION_MS));
    return Response.json({ ok: true }, { headers: NO_STORE });
  } catch (error) {
    console.error("fitness-profile sweep:", error instanceof Error ? error.message : "unknown error");
    return Response.json({ error: { code: "server_error", message: "Sweep failed." } }, { status: 500, headers: NO_STORE });
  }
}
