/**
 * An in-memory athlete store with the Postgres store's semantics (src/lib/fitness-profile/athlete-store.ts),
 * shared by the handler and retention tests. No test touches a database.
 */
import type { EvidenceRow } from "@/lib/fitness-profile/athlete";
import type { AthleteRow, AthleteStore, SourceRow } from "@/lib/fitness-profile/athlete/handlers";
import { selectExpiredAthletes, selectExpiredV1Ids, type RetentionStore } from "@/lib/fitness-profile/athlete/retention";

export interface V1Submission {
  anonId: string | null;
  userId: number | null;
  updatedAt: Date;
}

export class MemoryAthleteStore implements AthleteStore, RetentionStore {
  athletes = new Map<string, AthleteRow & { consentedAt: Date; createdAt: Date; updatedAt: Date; lastActiveAt: Date }>();
  sources = new Map<string, SourceRow & { evidence: EvidenceRow[] }>();
  /** v1 test-week submissions (their results cascade with them). */
  v1: V1Submission[] = [];
  /** Every id passed to deleteAthlete, in order (to check retention uses the same path). */
  deleted: string[] = [];

  async upsertAthlete(row: AthleteRow, now: Date) {
    const prior = this.athletes.get(row.athleteId);
    const consentedAt = prior && prior.consentVersion === row.consentVersion ? prior.consentedAt : now;
    this.athletes.set(row.athleteId, { ...row, consentedAt, createdAt: prior?.createdAt ?? now, updatedAt: now, lastActiveAt: now });
  }
  async touchAthlete(id: string, now: Date) {
    const a = this.athletes.get(id);
    if (a) a.lastActiveAt = now;
    return Boolean(a);
  }
  async replaceSource(source: SourceRow, evidence: EvidenceRow[], now: Date) {
    const key = `${source.athleteId}|${source.kind}`;
    if (evidence.length) this.sources.set(key, { ...source, evidence });
    else this.sources.delete(key);
    const a = this.athletes.get(source.athleteId);
    if (a) {
      a.updatedAt = now;
      a.lastActiveAt = now;
    }
  }
  async deleteAthlete(id: string) {
    this.deleted.push(id);
    const athlete = this.athletes.delete(id);
    for (const k of [...this.sources.keys()]) if (k.startsWith(`${id}|`)) this.sources.delete(k);
    const before = this.v1.length;
    this.v1 = this.v1.filter((s) => s.anonId !== id);
    return { athlete, testWeek: before - this.v1.length };
  }

  async expiredAthletes(cutoff: Date, limit: number) {
    return selectExpiredAthletes([...this.athletes.values()], cutoff, limit);
  }
  async expiredV1Ids(cutoff: Date, limit: number) {
    return selectExpiredV1Ids(this.v1, new Set(this.athletes.keys()), cutoff, limit);
  }
}
