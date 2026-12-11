/** The lazy table loader (Phase 2b plan, step 4 and test 11). Tables come from disk through a fake fetch; nothing is fetched. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { BUNDLED_MANIFEST } from "@/lib/reference-data/attribution";
import { clearReferenceTableCache, loadReferenceTable, REFERENCE_BASE_PATH, tablesNeeded } from "@/lib/reference-data/client";
import { PUBLIC_DIR } from "@/lib/reference-data/config";

const CF = "crossfit-profiles-2015";
const OPL = "opl-raw-sbd";
const MANGINE = "mangine-2018-benchmarks";
const RUN = "recreational-5k";

test("tablesNeeded: the powerlifting table only for a squat, deadlift or bench", () => {
  assert.deepEqual(tablesNeeded([]), []);
  assert.deepEqual(tablesNeeded(["snatch", "clean-and-jerk", "fran"]), [CF]);
  assert.deepEqual(tablesNeeded(["back-squat"]), [CF, OPL]);
  assert.deepEqual(tablesNeeded(["deadlift"]), [CF, OPL]);
  assert.deepEqual(tablesNeeded(["bench-press"]), [OPL]);
  assert.deepEqual(tablesNeeded(["run-5k"]), [CF, RUN]);
  assert.deepEqual(tablesNeeded(["front-squat", "murph", "row-2000m"]), [], "no table for metrics without population data");
  assert.deepEqual(tablesNeeded(["peak-mets"]), ["mandsager-2018-crf"], "Among everyone (Phase 5): only when the population layer asks for it");
});

test("tablesNeeded: Mangine only after the CrossFit table failed, and only for its benchmarks", () => {
  assert.ok(!tablesNeeded(["fran", "helen"]).includes(MANGINE));
  assert.deepEqual(tablesNeeded(["fran", "helen"], new Set([CF])), [CF, MANGINE]);
  assert.ok(!tablesNeeded(["run-400m", "snatch"], new Set([CF])).includes(MANGINE), "Mangine has no runs or lifts");
});

function diskFetch(calls: string[], tweak?: (json: { version: string; table_id: string }) => void): typeof fetch {
  return (async (url: string) => {
    calls.push(url);
    const rel = url.replace(`${REFERENCE_BASE_PATH}/`, "");
    const json = JSON.parse(readFileSync(`${PUBLIC_DIR}/${rel}`, "utf8"));
    tweak?.(json);
    return { ok: true, status: 200, json: async () => json } as Response;
  }) as typeof fetch;
}

test("loadReferenceTable: fetches the manifest's latest file once, validated", async () => {
  clearReferenceTableCache();
  const calls: string[] = [];
  const [a, b] = await Promise.all([loadReferenceTable(RUN, { fetch: diskFetch(calls) }), loadReferenceTable(RUN, { fetch: diskFetch(calls) })]);
  const entry = BUNDLED_MANIFEST.tables.find((t) => t.table_id === RUN)!;
  assert.deepEqual(calls, [`${REFERENCE_BASE_PATH}/${entry.path}`]);
  assert.equal(a, b);
  assert.equal(a.version, entry.version);
  await loadReferenceTable(RUN, { fetch: diskFetch(calls) });
  assert.equal(calls.length, 1, "cached after the first load");
});

test("loadReferenceTable: a version or id that doesn't match the bundled manifest is refused, and a failure isn't cached", async () => {
  clearReferenceTableCache();
  const calls: string[] = [];
  await assert.rejects(loadReferenceTable(RUN, { fetch: diskFetch(calls, (j) => (j.version = "2027.01")) }), /expected recreational-5k@2026\.12/);
  await assert.rejects(loadReferenceTable(RUN, { fetch: (async () => ({ ok: false, status: 404 }) as Response) as typeof fetch }), /HTTP 404/);
  const ok = await loadReferenceTable(RUN, { fetch: diskFetch(calls) });
  assert.equal(ok.table_id, RUN, "retry after a failure fetches again");
  await assert.rejects(loadReferenceTable("not-a-table", { fetch: diskFetch(calls) }), /Unknown reference table/);
  clearReferenceTableCache();
});

test("reference tables are served immutable; the manifest isn't", () => {
  const config = readFileSync("next.config.ts", "utf8");
  assert.match(config, /\{ source: "\/data\/reference\/:source\/:file", headers: \[IMMUTABLE\] \}/);
  assert.match(config, /const IMMUTABLE = \{ key: "Cache-Control", value: "public, max-age=31536000, immutable" \}/);
});
