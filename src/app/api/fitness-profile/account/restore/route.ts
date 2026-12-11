import { handleRestore } from "@/lib/fitness-profile/account/handlers";
import { runAccountWrite } from "@/lib/fitness-profile/account-route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST /api/fitness-profile/account/restore: the account's linked athlete, for a new device (D-119). Session only. */
export async function POST(request: Request) {
  return runAccountWrite(request, "fitness-profile account restore", handleRestore, true);
}
