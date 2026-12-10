import { handleSourceSave } from "@/lib/fitness-profile/athlete/handlers";
import { runAthleteRoute } from "@/lib/fitness-profile/athlete-route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST /api/fitness-profile/athlete/source { athlete_id, kind, versions, window, evidence[] }: replaces that path's evidence. */
export async function POST(request: Request) {
  return runAthleteRoute(request, "fitness-profile athlete source", handleSourceSave);
}
