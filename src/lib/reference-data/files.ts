/**
 * Node-only side of the reference data (spec §3, §7): the manifest, the committed-file check (runs
 * without any raw data, so CI can run it), the immutability guard and raw-file receipts. The browser
 * never imports this file.
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { REFERENCE_SOURCES } from "@/data/reference-data/sources";
import { MANIFEST_FORMAT, MANIFEST_PATH, METRICS, MIN_N, PUBLIC_DIR, RAW_DIR, TAIL_K } from "./config";
import { storedGrid } from "./aggregate";
import { ManifestSchema, ROW_KEYS, serializeTable, TableSchema, tablePath, type Manifest, type RawFile, type ReferenceTable } from "./format";

export const sha256 = (data: string | Buffer) => createHash("sha256").update(data).digest("hex");

/** Committed table files under PUBLIC_DIR, as repo-relative path → content. */
export function readTableFiles(root = process.cwd()): Map<string, string> {
  const dir = path.join(root, PUBLIC_DIR);
  const out = new Map<string, string>();
  if (!existsSync(dir)) return out;
  for (const sub of readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    for (const f of readdirSync(path.join(dir, sub.name)).filter((f) => f.endsWith(".json")).sort()) {
      const rel = `${PUBLIC_DIR}/${sub.name}/${f}`;
      out.set(rel, readFileSync(path.join(root, rel), "utf8"));
    }
  }
  return out;
}

export function buildManifest(files: Map<string, string>): Manifest {
  const tables = [...files.entries()].map(([rel, content]) => {
    const t = TableSchema.parse(JSON.parse(content));
    return {
      table_id: t.table_id,
      version: t.version,
      path: rel.slice(PUBLIC_DIR.length + 1),
      sha256: sha256(content),
      source_id: t.source_id,
      kind: t.kind,
      built: t.built,
      metrics: Object.keys(t.metrics).sort(),
      rows: t.rows.length,
      min_n: t.min_n,
    };
  });
  tables.sort((a, b) => (a.table_id < b.table_id ? -1 : a.table_id > b.table_id ? 1 : compareVersions(a.version, b.version)));
  const latest: Record<string, string> = {};
  for (const t of tables) if (!latest[t.table_id] || compareVersions(t.version, latest[t.table_id]) > 0) latest[t.table_id] = t.version;
  return { format: MANIFEST_FORMAT, tables, latest };
}

export function compareVersions(a: string, b: string): number {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? -1) - (pb[i] ?? -1);
    if (d) return d;
  }
  return 0;
}

export const serializeManifest = (m: Manifest) => `${JSON.stringify(m, null, 2)}\n`;

/** Problems with one table's content (empty = fine). Used by the check and by the build before writing. */
export function tableProblems(rel: string, content: string, registryIds: ReadonlySet<string>): string[] {
  const out: string[] = [];
  let t: ReferenceTable;
  try {
    t = TableSchema.parse(JSON.parse(content));
  } catch (e) {
    return [`${rel}: not a valid reference table: ${e instanceof Error ? e.message : String(e)}`];
  }
  const expected = `${PUBLIC_DIR}/${tablePath(t.source_id, t.table_id, t.version)}`;
  if (rel !== expected) out.push(`${rel}: should be at ${expected}`);
  if (serializeTable(t) !== content) out.push(`${rel}: not in canonical form (rebuild it with the build script)`);
  if (!registryIds.has(t.source_id)) out.push(`${rel}: source_id "${t.source_id}" isn't in src/data/reference-data/sources.ts`);
  if (t.min_n !== MIN_N) out.push(`${rel}: min_n ${t.min_n} ≠ MIN_N ${MIN_N}`);
  if (t.kind === "empirical_quantiles" && t.tail_k !== TAIL_K) out.push(`${rel}: tail_k ${t.tail_k} ≠ TAIL_K ${TAIL_K}`);
  const seen = new Set<string>();
  for (const r of t.rows) {
    const id = `${rel} row ${r.metric}/${r.sex}/${r.age_group}/${r.bw_band ?? "-"}`;
    if (Object.keys(r).join() !== ROW_KEYS.join()) out.push(`${id}: unexpected keys ${Object.keys(r).join(",")}`);
    if (r.source_id !== t.source_id) out.push(`${id}: source_id ${r.source_id} ≠ table's ${t.source_id}`);
    if (!(r.metric in t.metrics) || !(r.metric in METRICS)) out.push(`${id}: metric not declared or not a known slug`);
    if (r.n < MIN_N) out.push(`${id}: n = ${r.n} is below MIN_N ${MIN_N}`);
    if (r.age_min > r.age_max) out.push(`${id}: age_min > age_max`);
    const key = `${r.metric}/${r.sex}/${r.age_group}/${r.bw_band}`;
    if (seen.has(key)) out.push(`${id}: duplicate bucket`);
    seen.add(key);
    for (let i = 1; i < r.q.length; i++) {
      if (!(r.q[i][0] > r.q[i - 1][0])) out.push(`${id}: percentiles not ascending`);
      if (r.q[i][1] < r.q[i - 1][1]) out.push(`${id}: values not ascending`);
    }
    if (t.kind === "empirical_quantiles") {
      const grid = storedGrid(r.n);
      if (r.q.map((p) => p[0]).join() !== grid.join()) out.push(`${id}: stored percentiles ${r.q.map((p) => p[0]).join()} don't match the tail rule's grid for n = ${r.n}`);
    }
  }
  return out;
}

// ── Immutability: a versioned table that's on origin/main never changes ───────────────────────

export const PUBLISHED_REF = process.env.REFERENCE_DATA_PUBLISHED_REF ?? "origin/main";
const git = (args: string[], cwd: string) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 64 * 1024 * 1024 });

/** Published table files on `ref` (path → content), or null when git or the ref isn't available. */
export function publishedTables(ref = PUBLISHED_REF, root = process.cwd()): Map<string, string> | null {
  try {
    git(["rev-parse", "--verify", "--quiet", `${ref}^{commit}`], root);
  } catch {
    return null;
  }
  const listed = git(["ls-tree", "-r", "--name-only", ref, "--", PUBLIC_DIR], root)
    .split("\n")
    .filter((p) => p.endsWith(".json") && p !== MANIFEST_PATH);
  return new Map(listed.map((p) => [p, git(["show", `${ref}:${p}`], root)]));
}

/** Everything wrong with the committed reference data. `published` null skips the immutability part. */
export function checkReferenceData(root = process.cwd(), published: Map<string, string> | null = publishedTables(PUBLISHED_REF, root)): string[] {
  const out: string[] = [];
  const ids = new Set(REFERENCE_SOURCES.map((s) => s.source_id));
  if (ids.size !== REFERENCE_SOURCES.length) out.push("sources.ts has a duplicate source_id");
  const files = readTableFiles(root);
  for (const [rel, content] of files) out.push(...tableProblems(rel, content, ids));
  if (out.length) return out;

  const manifestFile = path.join(root, MANIFEST_PATH);
  if (files.size > 0 || existsSync(manifestFile)) {
    if (!existsSync(manifestFile)) out.push(`${MANIFEST_PATH} is missing; run the build`);
    else {
      const current = readFileSync(manifestFile, "utf8");
      ManifestSchema.parse(JSON.parse(current));
      if (current !== serializeManifest(buildManifest(files))) out.push(`${MANIFEST_PATH} is stale; run: npm run reference-data:build -- --manifest`);
    }
  }
  if (published) {
    for (const [p, content] of published) {
      if (!files.has(p)) out.push(`${p} was published on ${PUBLISHED_REF} and has been deleted`);
      else if (files.get(p) !== content) out.push(`${p} was published on ${PUBLISHED_REF} and has changed; build a new version instead`);
    }
  }
  return out;
}

// ── Raw-file receipts (test_data/reference/<source_id>/RECEIPT.json) ─────────────────────────

export interface Receipt {
  source_id: string;
  url: string;
  source_version: string;
  /** YYYY-MM-DD the raw files were fetched or downloaded. */
  fetched: string;
  /** How: "direct download by the build", "downloaded by Sarah in a browser", "converted from … by …". */
  obtained: string;
  /** The file the builder reads. */
  input: string;
  /** Every raw file (inputs and the originals they came from) → sha256. */
  files: Record<string, string>;
  /** Per-file override of `obtained` (e.g. a CSV converted from the downloaded .xlsx). */
  file_notes?: Record<string, string>;
}

export function readReceipt(sourceId: string, root = process.cwd()): Receipt {
  const p = path.join(root, RAW_DIR, sourceId, "RECEIPT.json");
  if (!existsSync(p)) throw new Error(`No receipt at ${p}. Write one (url, fetched, source_version, obtained, input, files) before building.`);
  return JSON.parse(readFileSync(p, "utf8")) as Receipt;
}

/** The table's `raw` entries, after checking every file still has the sha256 in its receipt. */
export function rawFilesFromReceipt(receipt: Receipt, root = process.cwd()): RawFile[] {
  return Object.keys(receipt.files)
    .sort()
    .map((file) => {
      const p = path.join(root, RAW_DIR, receipt.source_id, file);
      if (!existsSync(p)) throw new Error(`Receipt lists ${file}, but ${p} doesn't exist.`);
      const actual = sha256(readFileSync(p));
      if (actual !== receipt.files[file]) throw new Error(`${p} has sha256 ${actual}, but the receipt says ${receipt.files[file]}. The raw file changed: re-check it and update the receipt.`);
      return { file, sha256: actual, url: receipt.url, source_version: receipt.source_version, fetched: receipt.fetched, obtained: receipt.file_notes?.[file] ?? receipt.obtained };
    });
}
