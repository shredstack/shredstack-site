/**
 * Browser side of the reference data (Phase 2b): which tables a profile needs, and loading them lazily.
 * Tables are static, versioned, immutable files under /data/reference/ (D-039), so a table is fetched at
 * most once per page and cached by the browser forever (next.config.ts). The only network call the
 * population layer makes. Docs: docs/how-fit-are-you/reference-data.md#loading-in-the-browser.
 */
import { EVERYONE_MEASURES, METRIC_MAP, TABLE } from "@/lib/fitness-profile/population/config";
import { MANDSAGER } from "./config";
import { BUNDLED_MANIFEST } from "./attribution";
import { TableSchema, type Manifest, type ReferenceTable } from "./format";

/** Where public/data/reference is served. */
export const REFERENCE_BASE_PATH = "/data/reference";

/**
 * Table ids to load for these metric slugs: each metric's primary and context tables. The powerlifting
 * table (the biggest) is only needed for a squat, deadlift or bench; Mangine only after the CrossFit table
 * failed to load (D-047). `peak-mets` is the "Among everyone" cardio table (Phase 5, D-173): the population layer
 * asks for it only with an eligible run, a sex and an adult decade. The micro-tests' metrics (EVERYONE_MEASURES,
 * D-201) map to their tables the same way, asked for only when the athlete has done the test.
 */
export function tablesNeeded(metrics: readonly string[], failed: ReadonlySet<string> = new Set()): string[] {
  const out = new Set<string>();
  for (const m of metrics) {
    if (m === MANDSAGER.metric) out.add(TABLE.everyone);
    const measure = EVERYONE_MEASURES.find((x) => x.metric === m);
    if (measure) out.add(measure.tableId);
    const def = METRIC_MAP[m];
    if (!def) continue;
    out.add(def.primary);
    for (const c of def.context ?? []) out.add(c);
    if (def.fallback && failed.has(def.primary)) out.add(def.fallback);
  }
  return [...out].sort();
}

const inflight = new Map<string, Promise<ReferenceTable>>();

/** Test hook: forget loaded tables. */
export function clearReferenceTableCache() {
  inflight.clear();
}

/**
 * Fetch the manifest's latest version of `tableId` once, validate it with TableSchema, and check its id and
 * version against the bundled manifest. A failure is not cached, so "Retry" fetches again.
 */
export function loadReferenceTable(tableId: string, opts: { fetch?: typeof fetch; manifest?: Manifest } = {}): Promise<ReferenceTable> {
  const manifest = opts.manifest ?? BUNDLED_MANIFEST;
  const hit = inflight.get(tableId);
  if (hit) return hit;
  const run = (async () => {
    const entry = manifest.tables.find((t) => t.table_id === tableId && manifest.latest[tableId] === t.version);
    if (!entry) throw new Error(`Unknown reference table ${tableId}`);
    const res = await (opts.fetch ?? fetch)(`${REFERENCE_BASE_PATH}/${entry.path}`);
    if (!res.ok) throw new Error(`${entry.path}: HTTP ${res.status}`);
    const table = TableSchema.parse(await res.json());
    if (table.table_id !== entry.table_id || table.version !== entry.version) throw new Error(`${entry.path}: got ${table.table_id}@${table.version}, expected ${entry.table_id}@${entry.version}`);
    return table;
  })();
  inflight.set(tableId, run);
  run.catch(() => inflight.delete(tableId));
  return run;
}
