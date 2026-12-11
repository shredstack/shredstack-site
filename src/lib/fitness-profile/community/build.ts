/**
 * The nightly community build (D-104), run by the daily cron after retention. Pure orchestration over a store
 * interface (Postgres in ../community-store.ts; tests use an in-memory one with a fake clock):
 *
 *   1. read the consented, measured evidence in the window;
 *   2. aggregate it (aggregate.ts) and check the result is safe to publish (format.ts);
 *   3. if the rows equal the newest snapshot's, write nothing ("unchanged");
 *   4. otherwise write the next version, or an empty snapshot when nothing is publishable, so an older table
 *      is never served after its people have gone;
 *   5. prune to the newest COMMUNITY_KEEP_SNAPSHOTS.
 *
 * The report and log line carry counts only, never ids.
 */
import type { ReferenceTable } from "@/lib/reference-data/format";
import { serializeTable } from "@/lib/reference-data/format";
import type { LibraryView } from "../library";
import { buildCommunityTable, windowStartMonth, type CommunityInputRow } from "./aggregate";
import { COMMUNITY_KEEP_SNAPSHOTS, COMMUNITY_TABLE_ID } from "./config";
import { communityTableProblems } from "./format";

export interface SnapshotHead {
  version: string;
  /** The serialized table, or null for an empty build. */
  body: string | null;
}

export interface NewSnapshot extends SnapshotHead {
  tableId: string;
  built: string;
  athletes: number;
  rows: number;
}

export interface CommunityStore {
  /** Evidence joined with its athlete and source, already narrowed to the window (the build filters again). */
  inputRows(windowStart: string): Promise<CommunityInputRow[]>;
  /** The newest snapshot of this table, or null. */
  latest(tableId: string): Promise<SnapshotHead | null>;
  insert(snapshot: NewSnapshot): Promise<void>;
  /** Delete all but the newest `keep` snapshots of this table; returns how many were deleted. */
  prune(tableId: string, keep: number): Promise<number>;
}

/** "YYYY-MM-DD" of `nowMs` (UTC): the build date, the only date in a published table. */
export const buildDate = (nowMs: number) => new Date(nowMs).toISOString().slice(0, 10);

/** "YYYY.MM.N": the build month, then one more than the newest snapshot's counter in that month. */
export function nextVersion(built: string, latestVersion: string | null): string {
  const month = built.slice(0, 7).replace("-", ".");
  const m = latestVersion ? /^(\d{4}\.\d{2})\.(\d+)$/.exec(latestVersion) : null;
  return `${month}.${m && m[1] === month ? Number(m[2]) + 1 : 1}`;
}

/** A table's content without its version and build date, for "did anything change?". */
function content(body: string | null): string | null {
  if (body === null) return null;
  const table: Partial<ReferenceTable> = JSON.parse(body);
  delete table.version;
  delete table.built;
  return JSON.stringify(table);
}

export interface CommunityBuildReport {
  /** built: a new table; emptied: an empty snapshot replaced a table; unchanged / empty: nothing written. */
  status: "built" | "emptied" | "unchanged" | "empty";
  version: string | null;
  athletes: number;
  rows: number;
  pruned: number;
}

export async function runCommunityBuild(store: CommunityStore, nowMs: number, lib: LibraryView, keep = COMMUNITY_KEEP_SNAPSHOTS): Promise<CommunityBuildReport> {
  const built = buildDate(nowMs);
  const latest = await store.latest(COMMUNITY_TABLE_ID);
  const version = nextVersion(built, latest?.version ?? null);
  const rows = await store.inputRows(windowStartMonth(built));
  const { table, athletes } = buildCommunityTable(rows, { built, version }, lib);
  if (table) {
    const problems = communityTableProblems(table);
    // Never publish a cell from fewer than EARLY_MIN_N people or a point that breaks the tail rule.
    if (problems.length) throw new Error(`community table failed its checks (${problems.length} problems)`);
  }
  const body = table ? serializeTable(table) : null;
  const report: CommunityBuildReport = { status: "unchanged", version: latest?.version ?? null, athletes, rows: table?.rows.length ?? 0, pruned: 0 };
  if (content(body) === content(latest?.body ?? null)) {
    report.status = body === null ? "empty" : "unchanged";
  } else {
    await store.insert({ tableId: COMMUNITY_TABLE_ID, version, built, athletes, rows: report.rows, body });
    report.status = body === null ? "emptied" : "built";
    report.version = version;
  }
  report.pruned = await store.prune(COMMUNITY_TABLE_ID, keep);
  return report;
}

/** The cron's log line: counts only, never ids. */
export const communityLogLine = (r: CommunityBuildReport) =>
  `fitness-profile community: ${r.status}${r.version ? ` ${r.version}` : ""} (${r.athletes} athletes counted, ${r.rows} rows, ${r.pruned} old snapshots pruned)`;
