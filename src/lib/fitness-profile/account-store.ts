/**
 * The Postgres side of the account handlers (server only; plans/accounts.md). Reads and writes only
 * `fitness_athletes.user_id`, `link_consent_version`, `linked_at` and `last_active_at`, plus the linked athlete's
 * own rows for a restore. Never reads `crossfit_users` (the email stays there) and never returns `user_id`.
 */
import { and, eq, isNull, or } from "drizzle-orm";
import { db } from "@/db";
import { fitnessAthleteEvidence, fitnessAthleteHealth, fitnessAthleteSources, fitnessAthletes } from "@/db/schema";
import type { AccountStore } from "./account/handlers";

/** Postgres unique_violation: the one-athlete-per-account index decided a race (D-110). */
function isUniqueViolation(error: unknown): boolean {
  for (let e: unknown = error, i = 0; e && i < 4; e = (e as { cause?: unknown }).cause, i++) {
    if ((e as { code?: unknown }).code === "23505") return true;
  }
  return false;
}

export const postgresAccountStore: AccountStore = {
  async athlete(athleteId) {
    const rows = await db
      .select({ consentVersion: fitnessAthletes.consentVersion, userId: fitnessAthletes.userId })
      .from(fitnessAthletes)
      .where(eq(fitnessAthletes.athleteId, athleteId))
      .limit(1);
    return rows[0] ?? null;
  },

  async linkedTo(userId) {
    const rows = await db
      .select({ athleteId: fitnessAthletes.athleteId, linkConsentVersion: fitnessAthletes.linkConsentVersion })
      .from(fitnessAthletes)
      .where(eq(fitnessAthletes.userId, userId))
      .limit(1);
    return rows[0] ?? null;
  },

  async link(athleteId, userId, linkConsentVersion, now) {
    try {
      // Never moves a link: only an unlinked athlete, or one already linked to this account, is updated.
      const rows = await db
        .update(fitnessAthletes)
        .set({ userId, linkConsentVersion, linkedAt: now, updatedAt: now, lastActiveAt: now })
        .where(and(eq(fitnessAthletes.athleteId, athleteId), or(isNull(fitnessAthletes.userId), eq(fitnessAthletes.userId, userId))))
        .returning({ id: fitnessAthletes.athleteId });
      if (rows.length) return "linked";
      return (await postgresAccountStore.athlete(athleteId)) ? "athlete_taken" : "missing";
    } catch (error) {
      if (isUniqueViolation(error)) return "account_taken";
      throw error;
    }
  },

  async unlink(athleteId, userId, now) {
    const rows = await db
      .update(fitnessAthletes)
      .set({ userId: null, linkConsentVersion: null, linkedAt: null, updatedAt: now, lastActiveAt: now })
      .where(and(eq(fitnessAthletes.athleteId, athleteId), eq(fitnessAthletes.userId, userId)))
      .returning({ id: fitnessAthletes.athleteId });
    return rows.length > 0;
  },

  async restore(userId, now) {
    const a = fitnessAthletes;
    // Restoring is activity (D-116): touch last_active_at and read the row in one statement.
    const [athlete] = await db
      .update(a)
      .set({ lastActiveAt: now })
      .where(eq(a.userId, userId))
      .returning({
        athleteId: a.athleteId,
        sex: a.sex,
        ageGroup: a.ageGroup,
        age: a.age,
        bodyweightLb: a.bodyweightLb,
        units: a.units,
        persona: a.persona,
        trainingDays: a.trainingDays,
        trainingAge: a.trainingAge,
        consentVersion: a.consentVersion,
      });
    if (!athlete) return null;
    const sources = await db
      .select({ id: fitnessAthleteSources.id, kind: fitnessAthleteSources.kind })
      .from(fitnessAthleteSources)
      .where(eq(fitnessAthleteSources.athleteId, athlete.athleteId));
    const manual = sources.find((s) => s.kind === "manual");
    const e = fitnessAthleteEvidence;
    const rows = manual
      ? await db
          .select({ kind: e.kind, key: e.key, stepId: e.stepId, value: e.value, unit: e.unit, reps: e.reps, division: e.division, month: e.month, flags: e.flags })
          .from(e)
          .where(eq(e.sourceId, manual.id))
      : [];
    const h = fitnessAthleteHealth;
    const [health] = await db
      .select({ healthConsentVersion: h.healthConsentVersion, modelOptIn: h.modelOptIn, answers: h.answers })
      .from(h)
      .where(eq(h.athleteId, athlete.athleteId))
      .limit(1);
    return {
      athlete,
      manual: rows.map((r) => ({ ...r, flags: r.flags ?? {} })),
      importSaved: sources.some((s) => s.kind === "import"),
      health: health ?? null,
    };
  },
};
