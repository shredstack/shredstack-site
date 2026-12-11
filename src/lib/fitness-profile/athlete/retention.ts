/**
 * Retention (D-068, built in Phase 2d): delete what's saved for an athlete id after 36 months with no
 * activity. Run once a day by the existing sweep cron (src/app/api/cron/fitness-profile-sweep/route.ts, D-088).
 *
 * - An athlete is expired when its `last_active_at` is more than `RETENTION_MONTHS` calendar months before
 *   "now" (strictly: exactly 36 months is kept). `last_active_at` is touched on every save.
 * - v1 test-week rows with no athlete row (a v1 sharer who never answered the consent card, D-070) expire on
 *   their own: when the newest `updated_at` among that `anon_id`'s submissions is past the same cutoff (D-089).
 *   Rows tied to a signed-in account (`user_id`) and seed rows (no `anon_id`) aren't touched.
 * - Each id is deleted through the store's `deleteAthlete`, the same path as the athlete's own Delete: the
 *   athlete, its sources and evidence, and the v1 submissions and results with that `anon_id`.
 * - At most `RETENTION_MAX_DELETES_PER_RUN` ids per run, oldest first, so one run can't time out; the rest
 *   go on the next day's run.
 *
 * The selectors and the cutoff are pure (no clock: callers pass `nowMs`). The Postgres store is in
 * athlete-store.ts; tests use an in-memory store with the same semantics.
 */

/** 36 months with no activity (D-068). ShredStack judgment, approved by Sarah. */
export const RETENTION_MONTHS = 36;

/**
 * Ids deleted per run, at most. Each delete is one round trip, so this bounds a run to a few seconds.
 * Retention is daily and expiries arrive one day's sign-ups at a time, so a backlog clears within days.
 * ShredStack judgment.
 */
export const RETENTION_MAX_DELETES_PER_RUN = 100;

/**
 * The cutoff: `RETENTION_MONTHS` calendar months before `nowMs` (UTC), same time of day. A day that doesn't
 * exist in the target month is clamped to its last day (31 May → 31 May three years back; 29 Feb → 28 Feb).
 */
export function retentionCutoff(nowMs: number): Date {
  const now = new Date(nowMs);
  const first = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - RETENTION_MONTHS, 1, now.getUTCHours(), now.getUTCMinutes(), now.getUTCSeconds(), now.getUTCMilliseconds()));
  const daysInMonth = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(now.getUTCDate(), daysInMonth));
  return first;
}

/** Expired: last active strictly before the cutoff. */
export const isExpired = (lastActiveAt: Date, cutoff: Date) => lastActiveAt.getTime() < cutoff.getTime();

/** The expired athletes, oldest first, at most `limit`. Pure: the in-memory store uses it; the Postgres store does the same in SQL. */
export function selectExpiredAthletes(rows: readonly { athleteId: string; lastActiveAt: Date }[], cutoff: Date, limit: number): string[] {
  return rows
    .filter((r) => isExpired(r.lastActiveAt, cutoff))
    .sort((a, b) => a.lastActiveAt.getTime() - b.lastActiveAt.getTime() || (a.athleteId < b.athleteId ? -1 : 1))
    .slice(0, Math.max(0, limit))
    .map((r) => r.athleteId);
}

/**
 * v1 anon ids with no athlete row whose newest submission is past the cutoff, oldest first, at most `limit`
 * (D-089). Account rows (`userId` set) and seed rows (no `anonId`) are never selected.
 */
export function selectExpiredV1Ids(
  submissions: readonly { anonId: string | null; userId: number | null; updatedAt: Date }[],
  athleteIds: ReadonlySet<string>,
  cutoff: Date,
  limit: number
): string[] {
  const newest = new Map<string, number>();
  for (const s of submissions) {
    if (!s.anonId || s.userId !== null || athleteIds.has(s.anonId)) continue;
    newest.set(s.anonId, Math.max(newest.get(s.anonId) ?? -Infinity, s.updatedAt.getTime()));
  }
  return [...newest]
    .filter(([, t]) => t < cutoff.getTime())
    .sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1))
    .slice(0, Math.max(0, limit))
    .map(([id]) => id);
}

export interface RetentionStore {
  /** `selectExpiredAthletes` over every athlete. */
  expiredAthletes(cutoff: Date, limit: number): Promise<string[]>;
  /** `selectExpiredV1Ids` over every v1 submission. */
  expiredV1Ids(cutoff: Date, limit: number): Promise<string[]>;
  /** The athlete's own Delete (AthleteStore.deleteAthlete). */
  deleteAthlete(athleteId: string): Promise<{ athlete: boolean; testWeek: number }>;
}

/** Counts only: never ids. */
export interface RetentionReport {
  athletesDeleted: number;
  v1OnlyIdsDeleted: number;
  v1SubmissionsDeleted: number;
  /** The run hit its cap, so more may be waiting for tomorrow. */
  capped: boolean;
}

/** One retention run. Athletes first, then v1-only ids with what's left of the cap. */
export async function runRetention(store: RetentionStore, nowMs: number, max = RETENTION_MAX_DELETES_PER_RUN): Promise<RetentionReport> {
  const cutoff = retentionCutoff(nowMs);
  const report: RetentionReport = { athletesDeleted: 0, v1OnlyIdsDeleted: 0, v1SubmissionsDeleted: 0, capped: false };
  const athletes = await store.expiredAthletes(cutoff, max);
  for (const id of athletes) {
    const r = await store.deleteAthlete(id);
    if (r.athlete) report.athletesDeleted++;
    report.v1SubmissionsDeleted += r.testWeek;
  }
  const room = max - athletes.length;
  const v1Ids = room > 0 ? await store.expiredV1Ids(cutoff, room) : [];
  for (const id of v1Ids) {
    const r = await store.deleteAthlete(id);
    if (r.testWeek > 0) report.v1OnlyIdsDeleted++;
    report.v1SubmissionsDeleted += r.testWeek;
  }
  report.capped = athletes.length + v1Ids.length >= max;
  return report;
}

/** The cron's log line: counts only, never ids. */
export const retentionLogLine = (r: RetentionReport) =>
  `fitness-profile retention: ${r.athletesDeleted} athletes, ${r.v1OnlyIdsDeleted} v1-only ids, ${r.v1SubmissionsDeleted} v1 submissions deleted${r.capped ? " (cap reached; more next run)" : ""}`;
