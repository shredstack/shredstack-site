import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { db } from "@/db";
import { fitnessTestDailyCounts, fitnessTestResults, fitnessTestSubmissions } from "@/db/schema";
import { requireAdmin } from "@/lib/admin-auth";

/**
 * GET /api/admin/fitness-test: bucket sizes, opt-in and seed counts, flagged results and the
 * daily funnel counts. Aggregates only: no emails, no anon ids.
 */
export async function GET(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;

  try {
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const [totals, buckets, flagged, seeds, daily] = await Promise.all([
      db
        .select({
          source: sql<string>`case when ${fitnessTestSubmissions.source} = 'user' then case when ${fitnessTestSubmissions.userId} is null then 'anonymous' else 'signed-in' end else 'seed' end`,
          contribute: fitnessTestSubmissions.contribute,
          submissions: sql<number>`count(*)::int`,
        })
        .from(fitnessTestSubmissions)
        .groupBy(sql`1`, fitnessTestSubmissions.contribute),
      db
        .select({
          testId: fitnessTestResults.testId,
          variantKey: fitnessTestResults.variantKey,
          sex: fitnessTestSubmissions.sex,
          n: sql<number>`count(*) filter (where ${fitnessTestSubmissions.contribute} and not ${fitnessTestResults.flagged})::int`,
          seedN: sql<number>`count(*) filter (where ${fitnessTestSubmissions.source} like 'seed:%' and not ${fitnessTestResults.flagged})::int`,
          total: sql<number>`count(*)::int`,
        })
        .from(fitnessTestResults)
        .innerJoin(fitnessTestSubmissions, eq(fitnessTestResults.submissionId, fitnessTestSubmissions.id))
        .groupBy(fitnessTestResults.testId, fitnessTestResults.variantKey, fitnessTestSubmissions.sex)
        .orderBy(fitnessTestResults.testId, desc(sql`count(*)`)),
      db
        .select({
          id: fitnessTestResults.id,
          testId: fitnessTestResults.testId,
          variantKey: fitnessTestResults.variantKey,
          score: fitnessTestResults.score,
          raw: fitnessTestResults.raw,
          flagReason: fitnessTestResults.flagReason,
          sex: fitnessTestSubmissions.sex,
          ageGroup: fitnessTestSubmissions.ageGroup,
          bodyweightLb: fitnessTestSubmissions.bodyweightLb,
          source: fitnessTestSubmissions.source,
          updatedAt: fitnessTestResults.updatedAt,
        })
        .from(fitnessTestResults)
        .innerJoin(fitnessTestSubmissions, eq(fitnessTestResults.submissionId, fitnessTestSubmissions.id))
        .where(eq(fitnessTestResults.flagged, true))
        .orderBy(desc(fitnessTestResults.updatedAt))
        .limit(100),
      db
        .select({ source: fitnessTestSubmissions.source, athletes: sql<number>`count(*)::int` })
        .from(fitnessTestSubmissions)
        .where(sql`${fitnessTestSubmissions.source} like 'seed:%'`)
        .groupBy(fitnessTestSubmissions.source),
      db
        .select({ day: fitnessTestDailyCounts.day, event: fitnessTestDailyCounts.event, count: fitnessTestDailyCounts.count })
        .from(fitnessTestDailyCounts)
        .where(gte(fitnessTestDailyCounts.day, since))
        .orderBy(desc(fitnessTestDailyCounts.day)),
    ]);
    return NextResponse.json({ totals, buckets, flagged, seeds, daily });
  } catch (error) {
    console.error("Admin fitness test stats error:", error);
    return NextResponse.json({ error: "Failed to load stats (has migration 0021 run?)" }, { status: 500 });
  }
}

/**
 * PATCH /api/admin/fitness-test { id, action: "approve" | "delete" } for a flagged result.
 * Approve clears the flag so it counts toward percentiles; delete removes the result.
 */
export async function PATCH(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const { id, action } = (await request.json().catch(() => ({}))) as { id?: number; action?: string };
  if (!Number.isInteger(id)) return NextResponse.json({ error: "id required" }, { status: 400 });
  try {
    if (action === "approve") {
      await db.update(fitnessTestResults).set({ flagged: false, flagReason: null }).where(and(eq(fitnessTestResults.id, id!), eq(fitnessTestResults.flagged, true)));
    } else if (action === "delete") {
      await db.delete(fitnessTestResults).where(eq(fitnessTestResults.id, id!));
    } else {
      return NextResponse.json({ error: "action must be approve or delete" }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Admin fitness test patch error:", error);
    return NextResponse.json({ error: "Update failed" }, { status: 500 });
  }
}
