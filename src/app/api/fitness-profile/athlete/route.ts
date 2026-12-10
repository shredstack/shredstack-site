import { handleAthleteDelete, handleAthleteSave } from "@/lib/fitness-profile/athlete/handlers";
import { runAthleteRoute } from "@/lib/fitness-profile/athlete-route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST /api/fitness-profile/athlete { athlete_id, about, consent }: saves "About you" after a yes (D-055). */
export async function POST(request: Request) {
  return runAthleteRoute(request, "fitness-profile athlete save", handleAthleteSave);
}

/** DELETE /api/fitness-profile/athlete { athlete_id }: everything kept for this id, on every path. */
export async function DELETE(request: Request) {
  return runAthleteRoute(request, "fitness-profile athlete delete", handleAthleteDelete);
}
