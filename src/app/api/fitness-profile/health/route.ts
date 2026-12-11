import { handleHealthDelete, handleHealthSave } from "@/lib/fitness-profile/health/handlers";
import { runHealth } from "@/lib/fitness-profile/health-route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/fitness-profile/health { health_consent, model_opt_in, answers }: saves health answers after their own yes
 * (D-167). The athlete id is the `x-ft-anon` header. Off unless FITNESS_HEALTH_SAVING is "on" (404 not_available).
 */
export async function POST(request: Request) {
  return runHealth(request, "fitness-profile health save", handleHealthSave, true);
}

/** DELETE /api/fitness-profile/health: deletes the server copy of the health answers. Works with the switch off too. */
export async function DELETE(request: Request) {
  return runHealth(request, "fitness-profile health delete", handleHealthDelete, false);
}
