import { handleAccountStatus } from "@/lib/fitness-profile/account/handlers";
import { runAccountStatus } from "@/lib/fitness-profile/account-route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/fitness-profile/account: is this account linked, and to this browser's athlete (`x-ft-anon`)? No email, no ids. */
export async function GET(request: Request) {
  return runAccountStatus(request, "fitness-profile account status", (_body, ctx, deps) => handleAccountStatus(ctx, deps));
}
