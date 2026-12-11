/**
 * The community table's schema (D-105): the reference-table format (src/lib/reference-data/format.ts) with
 * `raw: []` (it's built from saved athletes, not raw files) and source `shredstack-community`. Strict like the
 * reference format, so an unknown key (an id, a name…) fails validation. `communityTableProblems` checks what
 * a schema can't: minimum n, early reads only in all-ages rows, and the tail rule (D-103).
 */
import { z } from "zod";
import { storedGrid } from "@/lib/reference-data/aggregate";
import { ALL_AGES } from "@/lib/reference-data/config";
import { RowSchema, TableSchema, type ReferenceTable } from "@/lib/reference-data/format";
import { COMMUNITY_SOURCE_ID, COMMUNITY_TABLE_ID, EARLY_MIN_N, MIN_N } from "./config";

export const CommunityTableSchema = TableSchema.extend({
  table_id: z.literal(COMMUNITY_TABLE_ID),
  source_id: z.literal(COMMUNITY_SOURCE_ID),
  kind: z.literal("empirical_quantiles"),
  interp: z.literal("linear"),
  raw: z.array(z.never()).max(0),
  rows: z.array(RowSchema.extend({ source_id: z.literal(COMMUNITY_SOURCE_ID) })).min(1),
});

/** Everything that would make a community table unsafe to publish. Empty means fine. */
export function communityTableProblems(table: ReferenceTable): string[] {
  const out: string[] = [];
  if (table.min_n !== EARLY_MIN_N) out.push(`min_n must be ${EARLY_MIN_N}`);
  for (const r of table.rows) {
    const where = `${r.metric}/${r.sex}/${r.age_group}/${r.bw_band ?? "-"}`;
    if (r.n < EARLY_MIN_N) out.push(`${where}: n = ${r.n} is below ${EARLY_MIN_N}`);
    if (r.n < MIN_N && (r.age_group !== ALL_AGES || r.bw_band !== null)) out.push(`${where}: an early read (n < ${MIN_N}) is allowed only in an all-ages row`);
    const grid = storedGrid(r.n);
    const ps = r.q.map((x) => x[0]);
    if (ps.length < 2) out.push(`${where}: fewer than two points`);
    if (ps.some((p) => !grid.includes(p))) out.push(`${where}: a point breaks the tail rule`);
    if (ps.some((p) => p <= 0 || p >= 100)) out.push(`${where}: p0 or p100`);
    for (let i = 1; i < r.q.length; i++) if (r.q[i][0] <= r.q[i - 1][0] || r.q[i][1] < r.q[i - 1][1]) out.push(`${where}: points must ascend`);
    if (!table.metrics[r.metric]) out.push(`${where}: metric missing from the header`);
  }
  return out;
}

/** Parse and check a served table; throws on anything unsafe or malformed. */
export function parseCommunityTable(json: unknown): ReferenceTable {
  const table = CommunityTableSchema.parse(json) as ReferenceTable;
  const problems = communityTableProblems(table);
  if (problems.length) throw new Error(`Community table failed its checks: ${problems[0]}`);
  return table;
}
