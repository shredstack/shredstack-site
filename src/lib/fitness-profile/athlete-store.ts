/**
 * The Postgres side of the Phase 2c athlete handlers (server only). neon-http has no interactive
 * transactions, so each write is one `db.batch` (a single round trip, applied together).
 */
import { and, asc, eq, isNotNull, isNull, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { fitnessAthleteEvidence, fitnessAthleteSources, fitnessAthletes, fitnessTestSubmissions } from "@/db/schema";
import type { AthleteStore } from "./athlete/handlers";
import type { RetentionStore } from "./athlete/retention";

/** Rows per INSERT: 1,000 × 14 columns stays far below Postgres's 65,535 bind parameters. */
const INSERT_CHUNK = 1000;

export const postgresAthleteStore: AthleteStore = {
  async upsertAthlete(row, now) {
    const values = { ...row, consentedAt: now, updatedAt: now, lastActiveAt: now };
    await db
      .insert(fitnessAthletes)
      .values({ ...values, createdAt: now })
      .onConflictDoUpdate({
        target: fitnessAthletes.athleteId,
        set: {
          ...values,
          // Keep the original consent time unless the athlete agreed to a new version of the card.
          consentedAt: sql`case when ${fitnessAthletes.consentVersion} = excluded.consent_version then ${fitnessAthletes.consentedAt} else excluded.consented_at end`,
        },
      });
  },

  async touchAthlete(athleteId, now) {
    const rows = await db.update(fitnessAthletes).set({ lastActiveAt: now }).where(eq(fitnessAthletes.athleteId, athleteId)).returning({ id: fitnessAthletes.athleteId });
    return rows.length > 0;
  },

  async replaceSource(source, evidence, now) {
    const where = and(eq(fitnessAthleteSources.athleteId, source.athleteId), eq(fitnessAthleteSources.kind, source.kind));
    const touch = db.update(fitnessAthletes).set({ updatedAt: now, lastActiveAt: now }).where(eq(fitnessAthletes.athleteId, source.athleteId));
    if (!evidence.length) {
      // D-074: saving no evidence removes the source (how "Delete imported profile" or clearing manual entries reaches the server).
      await db.batch([db.delete(fitnessAthleteSources).where(where), touch]);
      return;
    }
    const upsert = db
      .insert(fitnessAthleteSources)
      .values({ ...source, createdAt: now, updatedAt: now })
      .onConflictDoUpdate({ target: [fitnessAthleteSources.athleteId, fitnessAthleteSources.kind], set: { ...source, updatedAt: now } });
    const sourceId = sql`(select ${fitnessAthleteSources.id} from ${fitnessAthleteSources} where ${fitnessAthleteSources.athleteId} = ${source.athleteId} and ${fitnessAthleteSources.kind} = ${source.kind})`;
    const clear = db.delete(fitnessAthleteEvidence).where(eq(fitnessAthleteEvidence.sourceId, sourceId));
    const rows = evidence.map((r) => ({
      sourceId,
      athleteId: source.athleteId,
      kind: r.kind,
      key: r.key,
      stepId: r.step_id,
      value: r.value,
      unit: r.unit,
      reps: r.reps,
      division: r.division,
      month: r.month,
      confidence: r.confidence,
      provenance: r.provenance,
      quality: r.quality,
      flags: r.flags as Record<string, boolean>,
    }));
    const inserts = [];
    for (let i = 0; i < rows.length; i += INSERT_CHUNK) inserts.push(db.insert(fitnessAthleteEvidence).values(rows.slice(i, i + INSERT_CHUNK)));
    await db.batch([upsert, clear, ...inserts, touch]);
  },

  async deleteAthlete(athleteId) {
    // The athlete's sources and evidence cascade from fitness_athletes.
    const [athlete, testWeek] = await db.batch([
      db.delete(fitnessAthletes).where(eq(fitnessAthletes.athleteId, athleteId)).returning({ id: fitnessAthletes.athleteId }),
      // v1's anon_id is the same id (D-056); its results cascade.
      db.delete(fitnessTestSubmissions).where(eq(fitnessTestSubmissions.anonId, athleteId)).returning({ id: fitnessTestSubmissions.id }),
    ]);
    return { athlete: athlete.length > 0, testWeek: testWeek.length };
  },
};

/** Retention (D-068): the SQL forms of `selectExpiredAthletes` and `selectExpiredV1Ids` (athlete/retention.ts). */
export const postgresRetentionStore: RetentionStore = {
  async expiredAthletes(cutoff, limit) {
    const rows = await db
      .select({ id: fitnessAthletes.athleteId })
      .from(fitnessAthletes)
      .where(lt(fitnessAthletes.lastActiveAt, cutoff))
      .orderBy(asc(fitnessAthletes.lastActiveAt), asc(fitnessAthletes.athleteId))
      .limit(limit);
    return rows.map((r) => r.id);
  },

  async expiredV1Ids(cutoff, limit) {
    const s = fitnessTestSubmissions;
    const newest = sql`max(${s.updatedAt})`;
    const rows = await db
      .select({ id: s.anonId })
      .from(s)
      .where(
        and(
          isNotNull(s.anonId),
          isNull(s.userId),
          sql`not exists (select 1 from ${fitnessAthletes} where ${fitnessAthletes.athleteId}::text = ${s.anonId})`
        )
      )
      .groupBy(s.anonId)
      .having(sql`${newest} < ${cutoff.toISOString()}::timestamptz`)
      .orderBy(asc(newest), asc(s.anonId))
      .limit(limit);
    return rows.map((r) => r.id!).filter(Boolean);
  },

  deleteAthlete: (athleteId) => postgresAthleteStore.deleteAthlete(athleteId),
};
