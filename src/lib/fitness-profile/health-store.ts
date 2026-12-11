/**
 * The Postgres side of the health handlers (server only, D-167). One row per athlete in `fitness_athlete_health`,
 * keyed to the athlete row: deleting the athlete (its own Delete, retention) cascades to it.
 */
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { fitnessAthleteHealth, fitnessAthletes } from "@/db/schema";
import type { HealthStore } from "./health/handlers";

export const postgresHealthStore: HealthStore = {
  async athleteForHealth(athleteId, now) {
    const rows = await db
      .update(fitnessAthletes)
      .set({ lastActiveAt: now })
      .where(eq(fitnessAthletes.athleteId, athleteId))
      .returning({ consentVersion: fitnessAthletes.consentVersion, age: fitnessAthletes.age, ageGroup: fitnessAthletes.ageGroup });
    return rows[0] ?? null;
  },

  async upsertHealth(row, now) {
    const h = fitnessAthleteHealth;
    const values = { ...row, consentedAt: now, updatedAt: now };
    await db
      .insert(h)
      .values({ ...values, createdAt: now })
      .onConflictDoUpdate({
        target: h.athleteId,
        set: {
          ...values,
          // Keep the original consent time unless the athlete agreed to a new version of the health card.
          consentedAt: sql`case when ${h.healthConsentVersion} = excluded.health_consent_version then ${h.consentedAt} else excluded.consented_at end`,
        },
      });
  },

  async deleteHealth(athleteId) {
    const rows = await db.delete(fitnessAthleteHealth).where(eq(fitnessAthleteHealth.athleteId, athleteId)).returning({ id: fitnessAthleteHealth.athleteId });
    return rows.length > 0;
  },
};
