#!/usr/bin/env -S npx tsx
/**
 * Phase 2a reference data (docs/how-fit-are-you/reference-data.md).
 *
 *   npm run reference-data:build -- --source <source_id> --built YYYY-MM-DD [--version 2026.12]
 *       Reads test_data/reference/<source_id>/ (gitignored; RECEIPT.json names the input and its sha256),
 *       writes public/data/reference/<source_id>/<table_id>-<version>.json and the manifest.
 *       Deterministic: the same raw files and --built give byte-identical output.
 *   npm run reference-data:build -- --manifest     regenerate the manifest from the committed tables
 *   npm run reference-data:check                    validate committed tables, manifest, registry and
 *                                                   immutability (no raw data needed)
 *
 * Sources: openpowerlifting, kaggle-crossfit-athletes, mangine-2018, vickers-vertosick-2016, mandsager-2018,
 * ostchega-2011 (a PDF: needs poppler's `pdftotext` on the PATH, e.g. `brew install poppler`; not an npm dependency),
 * nhanes-2011-2014 (four .xpt files, each converted first with scripts/reference-data/xpt_to_csv.py) and kjaer-2016.
 */
import { execFileSync } from "node:child_process";
import { createReadStream, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { REFERENCE_SOURCES } from "@/data/reference-data/sources";
import { MANIFEST_PATH, PUBLIC_DIR, RAW_DIR } from "@/lib/reference-data/config";
import { createCsvParser, recordsFrom } from "@/lib/reference-data/csv";
import { serializeTable, tablePath, versionFromBuilt, type ReferenceTable } from "@/lib/reference-data/format";
import {
  buildManifest,
  checkReferenceData,
  publishedTables,
  PUBLISHED_REF,
  rawFilesFromReceipt,
  readReceipt,
  readTableFiles,
  serializeManifest,
  tableProblems,
} from "@/lib/reference-data/files";
import { BuildError, type BuildMeta } from "@/lib/reference-data/build/common";
import { createOplBuilder } from "@/lib/reference-data/build/openpowerlifting";
import { createKaggleBuilder } from "@/lib/reference-data/build/kaggle-crossfit-athletes";
import { createVickersBuilder } from "@/lib/reference-data/build/vickers-vertosick-2016";
import { buildMangine } from "@/lib/reference-data/build/mangine-2018";
import { buildMandsager } from "@/lib/reference-data/build/mandsager-2018";
import { buildOstchega } from "@/lib/reference-data/build/ostchega-2011";
import { buildNhanesGrip } from "@/lib/reference-data/build/nhanes-2011-2014";
import { createKjaerBuilder } from "@/lib/reference-data/build/kjaer-2016";
import { NHANES_GRIP } from "@/lib/reference-data/config";

const root = process.cwd();
const args = process.argv.slice(2);
const arg = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};

function fail(message: string): never {
  console.error(`\n✗ ${message}\n`);
  process.exit(1);
}

function writeManifest() {
  const content = serializeManifest(buildManifest(readTableFiles(root)));
  mkdirSync(path.join(root, PUBLIC_DIR), { recursive: true });
  writeFileSync(path.join(root, MANIFEST_PATH), content);
  console.log(`✓ wrote ${MANIFEST_PATH}`);
}

type CsvBuilder = { add(rec: Record<string, string>): void; finish(meta: BuildMeta): ReferenceTable };

async function streamCsv(file: string, builder: CsvBuilder) {
  const parser = createCsvParser(recordsFrom((rec) => builder.add(rec)));
  await new Promise<void>((resolve, reject) => {
    const s = createReadStream(file, { encoding: "utf8", highWaterMark: 1 << 20 });
    s.on("data", (chunk) => parser.write(chunk as string));
    s.on("end", () => {
      parser.end();
      resolve();
    });
    s.on("error", reject);
  });
}

async function build(sourceId: string, built: string, version: string): Promise<ReferenceTable> {
  const receipt = readReceipt(sourceId, root);
  if (receipt.source_id !== sourceId) fail(`RECEIPT.json says source_id ${receipt.source_id}`);
  const meta: BuildMeta = { built, version, raw: rawFilesFromReceipt(receipt, root) };
  const input = path.join(root, RAW_DIR, sourceId, receipt.input);
  const csv: Record<string, () => CsvBuilder> = {
    openpowerlifting: createOplBuilder,
    "kaggle-crossfit-athletes": createKaggleBuilder,
    "vickers-vertosick-2016": createVickersBuilder,
    "kjaer-2016": createKjaerBuilder,
  };
  if (csv[sourceId]) {
    const b = csv[sourceId]();
    await streamCsv(input, b);
    return b.finish(meta);
  }
  if (sourceId === "mangine-2018") return buildMangine(readFileSync(input, "utf8"), meta);
  if (sourceId === "mandsager-2018") return buildMandsager(readFileSync(input, "utf8"), meta);
  if (sourceId === "ostchega-2011") return buildOstchega(pdfText(input), meta);
  if (sourceId === "nhanes-2011-2014") {
    // Four CSVs (grip and demographics per cycle), each converted from .xpt by scripts/reference-data/xpt_to_csv.py.
    const names = NHANES_GRIP.cycles.flatMap((c) => [c.grip, c.demo]);
    const files = Object.fromEntries(names.map((n) => [n, readFileSync(path.join(root, RAW_DIR, sourceId, n), "utf8")]));
    return buildNhanesGrip(files, meta);
  }
  fail(`No builder for source "${sourceId}". Known: ${[...Object.keys(csv), "mangine-2018", "mandsager-2018", "ostchega-2011", "nhanes-2011-2014"].join(", ")}`);
}

/** The PDF's text as `pdftotext -layout` prints it (poppler; a system tool, not an npm dependency). */
function pdfText(file: string): string {
  try {
    return execFileSync("pdftotext", ["-layout", file, "-"], { encoding: "utf8", maxBuffer: 16 << 20 });
  } catch {
    fail("Couldn't run pdftotext. Install poppler (macOS: brew install poppler) and try again.");
  }
}

async function main() {
  if (args.includes("--check")) {
    const published = publishedTables(PUBLISHED_REF, root);
    if (!published) console.warn(`! ${PUBLISHED_REF} isn't available here; skipping the immutability check.`);
    const problems = checkReferenceData(root, published);
    if (problems.length) fail(`Reference data problems:\n  ${problems.join("\n  ")}`);
    console.log(`✓ Reference data is valid (${readTableFiles(root).size} tables, ${REFERENCE_SOURCES.length} sources).`);
    return;
  }
  if (args.includes("--manifest")) return writeManifest();

  const sourceId = arg("--source");
  const built = arg("--built");
  if (!sourceId || !built || !/^\d{4}-\d{2}-\d{2}$/.test(built)) fail("Usage: --source <source_id> --built YYYY-MM-DD [--version YYYY.MM]");
  const version = arg("--version") ?? versionFromBuilt(built);

  let table: ReferenceTable;
  try {
    table = await build(sourceId, built, version);
  } catch (e) {
    if (e instanceof BuildError || e instanceof Error) fail(e.message);
    throw e;
  }
  const content = serializeTable(table);
  const rel = `${PUBLIC_DIR}/${tablePath(table.source_id, table.table_id, table.version)}`;
  const problems = tableProblems(rel, content, new Set(REFERENCE_SOURCES.map((s) => s.source_id)));
  if (problems.length) fail(`The built table has problems:\n  ${problems.join("\n  ")}`);

  const published = publishedTables(PUBLISHED_REF, root);
  if (published?.has(rel) && published.get(rel) !== content)
    fail(`${rel} is already published on ${PUBLISHED_REF} with different content. Build a new version (--version ${version}.1, or a later --built month).`);

  const file = path.join(root, rel);
  mkdirSync(path.dirname(file), { recursive: true });
  const same = existsSync(file) && readFileSync(file, "utf8") === content;
  if (!same) writeFileSync(file, content);
  console.log(`${same ? "= unchanged" : "✓ wrote"} ${rel} (${table.rows.length} rows, ${content.length.toLocaleString()} bytes)`);
  for (const c of table.cleaning) if (c.dropped) console.log(`    ${c.rule}${c.metric ? ` [${c.metric}]` : ""}: ${c.dropped.toLocaleString()} of ${c.of.toLocaleString()}`);
  writeManifest();
}

main().catch((e) => fail(e instanceof Error ? e.stack ?? e.message : String(e)));
