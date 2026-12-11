/**
 * The Postgres side of community percentiles (server only): reading consented, measured evidence for the
 * nightly build, and storing and serving snapshots (D-104, D-105). The pure logic is in ./community/.
 */
import { createHash } from "node:crypto";
import { and, desc, eq, gte, inArray, notInArray } from "drizzle-orm";
import { db } from "@/db";
import { fitnessAthleteEvidence, fitnessAthleteSources, fitnessAthletes, fitnessCommunitySnapshots } from "@/db/schema";
import type { CommunityStore, SnapshotHead } from "./community/build";
import { COMMUNITY_CONSENT_VERSIONS, COMMUNITY_EVIDENCE_KINDS, COMMUNITY_METRICS, COMMUNITY_PROVENANCES, COMMUNITY_SOURCE_KINDS } from "./community/config";

async function latest(tableId: string): Promise<SnapshotHead | null> {
  const rows = await db
    .select({ version: fitnessCommunitySnapshots.version, body: fitnessCommunitySnapshots.body })
    .from(fitnessCommunitySnapshots)
    .where(eq(fitnessCommunitySnapshots.tableId, tableId))
    .orderBy(desc(fitnessCommunitySnapshots.id))
    .limit(1);
  return rows[0] ?? null;
}

export const postgresCommunityStore: CommunityStore = {
  async inputRows(windowStart) {
    const a = fitnessAthletes;
    const s = fitnessAthleteSources;
    const e = fitnessAthleteEvidence;
    // The SQL narrows; aggregate.ts applies every rule again (D-100 to D-102).
    const rows = await db
      .select({
        athleteId: a.athleteId,
        sex: a.sex,
        ageGroup: a.ageGroup,
        age: a.age,
        bodyweightLb: a.bodyweightLb,
        consentVersion: a.consentVersion,
        sourceKind: s.kind,
        kind: e.kind,
        key: e.key,
        value: e.value,
        unit: e.unit,
        reps: e.reps,
        division: e.division,
        month: e.month,
        provenance: e.provenance,
        flags: e.flags,
      })
      .from(e)
      .innerJoin(s, eq(e.sourceId, s.id))
      .innerJoin(a, eq(s.athleteId, a.athleteId))
      .where(
        and(
          inArray(a.consentVersion, [...COMMUNITY_CONSENT_VERSIONS]),
          inArray(s.kind, [...COMMUNITY_SOURCE_KINDS]),
          inArray(e.provenance, [...COMMUNITY_PROVENANCES]),
          inArray(e.kind, [...COMMUNITY_EVIDENCE_KINDS]),
          inArray(e.key, Object.keys(COMMUNITY_METRICS)),
          gte(e.month, windowStart)
        )
      );
    return rows.map((r) => ({ ...r, flags: r.flags ?? {} }));
  },

  latest,

  async insert(snap) {
    await db.insert(fitnessCommunitySnapshots).values({
      tableId: snap.tableId,
      version: snap.version,
      built: snap.built,
      athletes: snap.athletes,
      rows: snap.rows,
      sha256: snap.body === null ? null : createHash("sha256").update(snap.body).digest("hex"),
      body: snap.body,
    });
  },

  async prune(tableId, keep) {
    const newest = await db
      .select({ id: fitnessCommunitySnapshots.id })
      .from(fitnessCommunitySnapshots)
      .where(eq(fitnessCommunitySnapshots.tableId, tableId))
      .orderBy(desc(fitnessCommunitySnapshots.id))
      .limit(Math.max(1, keep));
    if (!newest.length) return 0;
    const deleted = await db
      .delete(fitnessCommunitySnapshots)
      .where(and(eq(fitnessCommunitySnapshots.tableId, tableId), notInArray(fitnessCommunitySnapshots.id, newest.map((r) => r.id))))
      .returning({ id: fitnessCommunitySnapshots.id });
    return deleted.length;
  },
};

/** What the endpoint reads: the newest snapshot only (D-105). */
export const postgresCommunityReadStore = { latest };
