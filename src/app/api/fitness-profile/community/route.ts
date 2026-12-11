import { handleCommunityGet } from "@/lib/fitness-profile/community/handler";
import { postgresCommunityReadStore } from "@/lib/fitness-profile/community-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/fitness-profile/community: the newest community percentile table, whole (D-105). No parameters;
 * the browser looks up locally. Cached publicly (it holds aggregates only). Nothing about the request is
 * stored or logged.
 */
export async function GET(request: Request) {
  const r = await handleCommunityGet(postgresCommunityReadStore, request.headers.get("if-none-match"));
  if (r.status === 503) console.error("fitness-profile community endpoint: failed");
  return new Response(r.body, { status: r.status, headers: r.headers });
}
