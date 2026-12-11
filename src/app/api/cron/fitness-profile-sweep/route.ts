import { timingSafeEqual } from "node:crypto";
import { postgresRetentionStore } from "@/lib/fitness-profile/athlete-store";
import { retentionLogLine, runRetention } from "@/lib/fitness-profile/athlete/retention";
import { bundledLibrary } from "@/lib/fitness-profile/bundled-library";
import { communityLogLine, runCommunityBuild } from "@/lib/fitness-profile/community/build";
import { postgresCommunityStore } from "@/lib/fitness-profile/community-store";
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
 * GET /api/cron/fitness-profile-sweep: the tool's daily job (vercel.json crons).
 * 1. Imports and claims sweep as they go; this deletes expired imports and send rows older than 24 h even
 *    on quiet days.
 * 2. Retention (D-068, D-088): deletes athlete ids inactive for 36 months, a bounded batch per run
 *    (src/lib/fitness-profile/athlete/retention.ts). Logs counts only, never ids.
 * 3. Community percentiles (D-104): rebuilds the community table from consented, measured data
 *    (src/lib/fitness-profile/community/build.ts). Logs counts only.
 * Each part runs even if another fails. Vercel sends Authorization: Bearer $CRON_SECRET. Without
 * CRON_SECRET set, every call is a 401.
 */
export async function GET(request: Request) {
  if (!authorized(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return Response.json({ error: { code: "unauthorized", message: "Missing or wrong cron secret." } }, { status: 401, headers: NO_STORE });
  }
  const now = Date.now();
  let ok = true;
  try {
    await postgresImportStore.sweep(new Date(now), new Date(now - SEND_RETENTION_MS));
  } catch (error) {
    ok = false;
    console.error("fitness-profile sweep:", error instanceof Error ? error.message : "unknown error");
  }
  try {
    console.log(retentionLogLine(await runRetention(postgresRetentionStore, now)));
  } catch {
    // The error message could carry a query parameter (an id), so only say that it failed.
    ok = false;
    console.error("fitness-profile retention: failed");
  }
  try {
    // After retention, so an expired athlete is gone from tonight's table (D-104, D-107).
    console.log(communityLogLine(await runCommunityBuild(postgresCommunityStore, now, bundledLibrary())));
  } catch {
    ok = false;
    console.error("fitness-profile community: failed");
  }
  if (!ok) return Response.json({ error: { code: "server_error", message: "Sweep failed." } }, { status: 500, headers: NO_STORE });
  return Response.json({ ok: true }, { headers: NO_STORE });
}
