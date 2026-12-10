/** Postgres writes for opt-in community contributions (server only). */
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { fitnessProfileContributionPoints, fitnessProfileContributions } from "@/db/schema";
import type { Contribution } from "./contribution";

/**
 * Upsert the contribution row and replace all of its points. neon-http has no interactive
 * transactions, so the three statements go in one batch (a single round trip, applied together).
 */
export async function replaceContribution(c: Contribution): Promise<void> {
  const row = {
    contributionId: c.contribution_id,
    sex: c.athlete.sex,
    ageGroup: c.athlete.age_group,
    bodyweightBand: c.athlete.bodyweight_band,
    modelVersion: c.model_version,
    libraryVersion: c.library_version,
    updatedAt: new Date(),
  };
  const points = c.points.map((p) => ({
    contributionId: c.contribution_id,
    kind: p.kind,
    key: p.key,
    stepId: p.step_id,
    value: p.value,
    division: p.division,
    month: p.month,
    confidence: p.confidence,
    evidenceCount: p.evidence_count,
  }));
  const upsert = db
    .insert(fitnessProfileContributions)
    .values(row)
    .onConflictDoUpdate({ target: fitnessProfileContributions.contributionId, set: row });
  const clear = db.delete(fitnessProfileContributionPoints).where(eq(fitnessProfileContributionPoints.contributionId, c.contribution_id));
  if (points.length) await db.batch([upsert, clear, db.insert(fitnessProfileContributionPoints).values(points)]);
  else await db.batch([upsert, clear]);
}

/** Delete a contribution and (by cascade) all its points. Returns whether anything was there. */
export async function deleteContribution(contributionId: string): Promise<boolean> {
  const rows = await db
    .delete(fitnessProfileContributions)
    .where(eq(fitnessProfileContributions.contributionId, contributionId))
    .returning({ id: fitnessProfileContributions.id });
  return rows.length > 0;
}
