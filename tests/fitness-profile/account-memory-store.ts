/**
 * An in-memory account store with the Postgres store's semantics (src/lib/fitness-profile/account-store.ts), on
 * top of the in-memory athlete store so Delete, retention and linking act on the same rows. No database.
 */
import type { AccountStore, LinkOutcome } from "@/lib/fitness-profile/account/handlers";
import { MemoryAthleteStore } from "./athlete-memory-store";

export class MemoryAccountStore extends MemoryAthleteStore implements AccountStore {
  /** athlete id → its link (the columns user_id, link_consent_version, linked_at). */
  links = new Map<string, { userId: number; linkConsentVersion: string; linkedAt: Date }>();
  /** Simulate the unique index losing a race on the next link. */
  raceOnNextLink = false;

  async athlete(athleteId: string) {
    const a = this.athletes.get(athleteId);
    return a ? { consentVersion: a.consentVersion, userId: this.links.get(athleteId)?.userId ?? null } : null;
  }
  async linkedTo(userId: number) {
    for (const [athleteId, l] of this.links) if (l.userId === userId) return { athleteId, linkConsentVersion: l.linkConsentVersion };
    return null;
  }
  async link(athleteId: string, userId: number, linkConsentVersion: string, now: Date): Promise<LinkOutcome> {
    const a = this.athletes.get(athleteId);
    if (!a) return "missing";
    const current = this.links.get(athleteId);
    if (current && current.userId !== userId) return "athlete_taken";
    if (this.raceOnNextLink) {
      this.raceOnNextLink = false;
      return "account_taken";
    }
    for (const [id, l] of this.links) if (l.userId === userId && id !== athleteId) return "account_taken"; // the unique index
    this.links.set(athleteId, { userId, linkConsentVersion, linkedAt: now });
    a.lastActiveAt = now;
    a.updatedAt = now;
    return "linked";
  }
  async unlink(athleteId: string, userId: number, now: Date) {
    const l = this.links.get(athleteId);
    if (!l || l.userId !== userId) return false;
    this.links.delete(athleteId);
    const a = this.athletes.get(athleteId)!;
    a.lastActiveAt = now;
    a.updatedAt = now;
    return true;
  }
  async restore(userId: number, now: Date) {
    const linked = await this.linkedTo(userId);
    const a = linked && this.athletes.get(linked.athleteId);
    if (!a) return null;
    a.lastActiveAt = now;
    const manual = this.sources.get(`${a.athleteId}|manual`);
    return {
      athlete: {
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
      },
      manual: (manual?.evidence ?? []).map((r) => ({ kind: r.kind, key: r.key, stepId: r.step_id, value: r.value, unit: r.unit, reps: r.reps, division: r.division, month: r.month, flags: r.flags as Record<string, boolean> })),
      importSaved: this.sources.has(`${a.athleteId}|import`),
      health: ((h) => (h ? { healthConsentVersion: h.healthConsentVersion, modelOptIn: h.modelOptIn, answers: h.answers } : null))(this.health.get(a.athleteId)),
    };
  }
  // The link lives on the athlete row: deleting the athlete deletes it (D-115); user_id is ON DELETE SET NULL the other way.
  override async deleteAthlete(id: string) {
    this.links.delete(id);
    return super.deleteAthlete(id);
  }
}
