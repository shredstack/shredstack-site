import { handleLink, handleUnlink } from "@/lib/fitness-profile/account/handlers";
import { runAccountWrite } from "@/lib/fitness-profile/account-route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST /api/fitness-profile/account/link { link_consent }: link this browser's saved athlete (`x-ft-anon`) after a yes on the link card (D-112). */
export async function POST(request: Request) {
  return runAccountWrite(request, "fitness-profile account link", handleLink, true);
}

/** DELETE /api/fitness-profile/account/link: unlink, from a browser holding the linked athlete's id (D-111, D-114). */
export async function DELETE(request: Request) {
  return runAccountWrite(request, "fitness-profile account unlink", (_body, ctx, deps) => handleUnlink(ctx, deps), false);
}
