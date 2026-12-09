import { NextRequest, NextResponse } from "next/server";
import type { TestId } from "@/lib/fitness-test/config";
import { scoreTest, type TestInput } from "@/lib/fitness-test/scoring";
import { getRequester, loadOwnSubmissions, percentilesFor } from "@/lib/fitness-test/server";
import { buildSummary } from "@/lib/fitness-test/summary";

/**
 * GET /api/fitness-test/export: a "Fitness Profile snapshot" per event (spec §10), the
 * contract a future KiviWellness / MCP sync reads to track year-over-year change.
 * Schema id: shredstack.fitness-profile.v1. Owner only (session cookie or x-ft-anon).
 * `?download=1` serves it as a file.
 */
export async function GET(request: NextRequest) {
  try {
    const who = await getRequester(request);
    if (!who.userId && !who.anonId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const subs = await loadOwnSubmissions(who);
    const snapshots = await Promise.all(
      subs.map(async (sub) => {
        const inputs: Partial<Record<TestId, TestInput>> = {};
        for (const r of sub.results) inputs[r.test] = r.input;
        const scored = sub.results.map((r) => scoreTest(r.input, sub.profile.bodyweightLb));
        const percentiles = await percentilesFor(sub.profile, scored, who);
        return { ...buildSummary({ eventSlug: sub.eventSlug, profile: sub.profile, inputs, percentiles }), updatedAt: sub.updatedAt };
      })
    );
    const body = { schema: "shredstack.fitness-profile-export.v1", exportedAt: new Date().toISOString(), snapshots };
    const download = request.nextUrl.searchParams.get("download") === "1";
    return new NextResponse(JSON.stringify(body, null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "private, no-store",
        ...(download ? { "Content-Disposition": 'attachment; filename="fitness-profile.json"' } : {}),
      },
    });
  } catch (error) {
    console.error("Fitness test export error:", error);
    return NextResponse.json({ error: "Couldn't export right now" }, { status: 500 });
  }
}
