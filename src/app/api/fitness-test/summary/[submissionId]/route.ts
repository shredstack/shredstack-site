import { NextRequest, NextResponse } from "next/server";
import type { TestId } from "@/lib/fitness-test/config";
import { scoreTest, type TestInput } from "@/lib/fitness-test/scoring";
import { getRequester, loadOwnSubmissions, percentilesFor } from "@/lib/fitness-test/server";
import { buildSummary } from "@/lib/fitness-test/summary";

/**
 * GET /api/fitness-test/summary/:submissionId: every layer plus the profile for one of the
 * requester's own submissions (spec §8). Owner only: session cookie or x-ft-anon header.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ submissionId: string }> }) {
  const { submissionId } = await params;
  const id = Number(submissionId);
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ error: "Bad id" }, { status: 400 });

  try {
    const who = await getRequester(request);
    if (!who.userId && !who.anonId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const [sub] = await loadOwnSubmissions(who, id);
    if (!sub) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const inputs: Partial<Record<TestId, TestInput>> = {};
    for (const r of sub.results) inputs[r.test] = r.input;
    const scored = sub.results.map((r) => scoreTest(r.input, sub.profile.bodyweightLb));
    const percentiles = await percentilesFor(sub.profile, scored, who);
    const summary = buildSummary({ eventSlug: sub.eventSlug, profile: sub.profile, inputs, percentiles });
    return NextResponse.json({ submissionId: sub.id, contribute: sub.contribute, ...summary }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("Fitness test summary error:", error);
    return NextResponse.json({ error: "Couldn't load the summary" }, { status: 500 });
  }
}
