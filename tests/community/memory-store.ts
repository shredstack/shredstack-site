/**
 * An in-memory community store with the Postgres store's semantics (src/lib/fitness-profile/community-store.ts).
 * Input rows come from the in-memory athlete store, joined the way the SQL joins them. No test touches a database.
 */
import type { CommunityInputRow } from "@/lib/fitness-profile/community/aggregate";
import type { CommunityStore, NewSnapshot, SnapshotHead } from "@/lib/fitness-profile/community/build";
import type { MemoryAthleteStore } from "../fitness-profile/athlete-memory-store";

export class MemoryCommunityStore implements CommunityStore {
  snapshots: (NewSnapshot & { id: number })[] = [];
  private nextId = 1;
  constructor(public athletes: MemoryAthleteStore) {}

  async inputRows(windowStart: string): Promise<CommunityInputRow[]> {
    const out: CommunityInputRow[] = [];
    for (const src of this.athletes.sources.values()) {
      const a = this.athletes.athletes.get(src.athleteId);
      if (!a) continue;
      for (const e of src.evidence) {
        if (e.month < windowStart) continue;
        out.push({
          athleteId: a.athleteId,
          sex: a.sex,
          ageGroup: a.ageGroup,
          age: a.age,
          bodyweightLb: a.bodyweightLb,
          consentVersion: a.consentVersion,
          sourceKind: src.kind,
          kind: e.kind,
          key: e.key,
          value: e.value,
          unit: e.unit,
          reps: e.reps,
          division: e.division,
          month: e.month,
          provenance: e.provenance,
          flags: e.flags as Record<string, boolean>,
        });
      }
    }
    return out;
  }
  async latest(tableId: string): Promise<SnapshotHead | null> {
    const s = this.snapshots.filter((x) => x.tableId === tableId).at(-1);
    return s ? { version: s.version, body: s.body } : null;
  }
  async insert(s: NewSnapshot) {
    if (this.snapshots.some((x) => x.tableId === s.tableId && x.version === s.version)) throw new Error("duplicate version");
    this.snapshots.push({ ...s, id: this.nextId++ });
  }
  async prune(tableId: string, keep: number) {
    const mine = this.snapshots.filter((x) => x.tableId === tableId);
    const drop = new Set(mine.slice(0, Math.max(0, mine.length - Math.max(1, keep))).map((x) => x.id));
    this.snapshots = this.snapshots.filter((x) => !drop.has(x.id));
    return drop.size;
  }
}
