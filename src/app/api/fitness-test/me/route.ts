import { NextResponse } from "next/server";
import { verifySession } from "@/lib/smart-cfd-auth";
import { loadOwnSubmissions } from "@/lib/fitness-test/server";

/**
 * GET /api/fitness-test/me: the signed-in athlete's saved history (every event), so a new
 * device can load it. Anonymous athletes keep their history in localStorage instead.
 */
export async function GET() {
  const session = await verifySession();
  if (!session) return NextResponse.json({ authenticated: false }, { status: 401 });
  try {
    const submissions = await loadOwnSubmissions({ userId: session.userId });
    return NextResponse.json(
      {
        authenticated: true,
        email: session.email,
        submissions: submissions.map((s) => ({
          id: s.id,
          event: s.eventSlug,
          profile: s.profile,
          contribute: s.contribute,
          updatedAt: s.updatedAt,
          results: s.results,
        })),
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (error) {
    console.error("Fitness test history error:", error);
    return NextResponse.json({ error: "Couldn't load your history" }, { status: 500 });
  }
}
