/**
 * Checks on the committed tables in public/data/reference (no raw data needed): leak, minimum n, tail
 * rule, registry, manifest, spot checks against the sources' published numbers. The last block rebuilds
 * from raw files and runs only where test_data/reference is present (never in CI).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { REFERENCE_SOURCES } from "@/data/reference-data/sources";
import { MIN_N, PUBLIC_DIR } from "@/lib/reference-data/config";
import { storedGrid } from "@/lib/reference-data/aggregate";
import { checkReferenceData, readTableFiles } from "@/lib/reference-data/files";
import { ROW_KEYS, TableSchema } from "@/lib/reference-data/format";
import { dataSourceRows, BUNDLED_MANIFEST } from "@/lib/reference-data/attribution";
import { percentileOf } from "@/lib/reference-data/lookup";
import { DataSources } from "@/components/tools/fitness-test/DataSources";
import { committed, rawAvailable } from "./helpers";

const files = readTableFiles();
const tables = [...files.entries()].map(([rel, content]) => ({ rel, content, table: TableSchema.parse(JSON.parse(content)) }));

test("there are committed tables, and the full check (schema, canonical form, registry, manifest, tail rule) passes", () => {
  assert.ok(tables.length >= 5, `found ${tables.length}`);
  assert.deepEqual(checkReferenceData(process.cwd(), null), []);
});

test("leak: rows have exactly the allowed keys and only vocabulary values; no identity columns anywhere", () => {
  const identity = /"(name|athlete_id|athlete|affiliate|team|region|email|meetname|meet|federation|country|state|profile_url)"\s*:/i;
  const label = /^(u18|\d{2}-\d{2}|\d{2}\+|all)$/;
  for (const { rel, content, table } of tables) {
    assert.ok(!identity.test(content), `${rel} has an identity-like key`);
    for (const r of table.rows) {
      assert.deepEqual(Object.keys(r), [...ROW_KEYS], rel);
      assert.ok(r.metric in table.metrics);
      assert.ok(label.test(r.age_group));
      assert.ok(r.bw_band === null || /^\d{2,3}-\d{2,3}lb$/.test(r.bw_band));
    }
  }
});

test(`minimum n: every committed bucket has n ≥ ${MIN_N}; empirical buckets store only the tail rule's grid`, () => {
  for (const { rel, table } of tables)
    for (const r of table.rows) {
      assert.ok(r.n >= MIN_N, `${rel} ${r.metric}/${r.sex}/${r.age_group}/${r.bw_band}: n = ${r.n}`);
      if (table.kind === "empirical_quantiles") assert.deepEqual(r.q.map((x) => x[0]), storedGrid(r.n));
    }
});

test("registry: every source_id in a table or the manifest is registered, and every registry row renders on the methodology page", () => {
  const ids = new Set(REFERENCE_SOURCES.map((s) => s.source_id));
  for (const { table } of tables) {
    assert.ok(ids.has(table.source_id), table.source_id);
    for (const r of table.rows) assert.ok(ids.has(r.source_id));
  }
  for (const t of BUNDLED_MANIFEST.tables) assert.ok(ids.has(t.source_id));
  assert.equal(JSON.stringify(BUNDLED_MANIFEST) === JSON.stringify(JSON.parse(readFileSync(`${PUBLIC_DIR}/manifest.json`, "utf8"))), true);

  (globalThis as { React?: typeof React }).React = React; // the test runner compiles JSX in classic mode
  const html = renderToStaticMarkup(createElement(DataSources));
  for (const row of dataSourceRows()) {
    assert.ok(html.includes(`id="${row.anchor}"`), `missing anchor for ${row.source.source_id}`);
    assert.ok(html.includes(row.source.license.name.replace(/&/g, "&amp;")), `missing license for ${row.source.source_id}`);
    assert.ok(row.tables.length > 0, `${row.source.source_id} has no built table`);
    for (const t of row.tables) assert.ok(html.includes(`version ${t.version}, built ${t.built}`), `missing build info for ${t.table_id}`);
  }
});

test("source cards wrap long text on a phone: the value column can shrink and breaks long URLs", () => {
  // The Vickers licence quote holds a bare URL that once widened the methodology page to 469 px at 390 px.
  const html = renderToStaticMarkup(createElement(DataSources));
  const dls = html.match(/<dl class="[^"]*"/g) ?? [];
  assert.ok(dls.length > 0);
  for (const dl of dls) {
    assert.ok(dl.includes("grid-cols-[auto,minmax(0,1fr)]"), dl);
    assert.ok(dl.includes("[overflow-wrap:anywhere]"), dl);
  }
});

test("the methodology page includes the generated section", () => {
  const page = readFileSync("src/app/tools/fitness-test/methodology/page.tsx", "utf8");
  assert.match(page, /<SectionHeading id="data-sources">/);
  assert.match(page, /<DataSources \/>/);
});

// ── Spot checks against each source's published numbers ─────────────────────────────────────

test("Mangine: the lookup returns the paper's printed deciles (Table 2, Fran and Grace)", () => {
  const t = committed(`${PUBLIC_DIR}/mangine-2018/mangine-2018-benchmarks-2026.12.json`);
  const p = (metric: string, sex: "female" | "male", ageGroup: "18-34" | "35-39", v: number) => {
    const r = percentileOf(t, { metric, sex, ageGroup }, v);
    return r.status === "ok" ? r.percentile : NaN;
  };
  assert.equal(p("fran", "male", "18-34", 250), 50); // Individual men 50th
  assert.equal(p("fran", "male", "18-34", 166), 80); // Individual men 80th
  assert.equal(p("grace", "female", "35-39", 238), 50); // Masters' women 50th, via the 35+ row
  assert.equal(p("fight-gone-bad", "female", "18-34", 341), 80); // Individual women 80th (reps)
  const helen = t.rows.find((r) => r.metric === "helen" && r.sex === "male" && r.age_group === "18-34")!;
  assert.equal(helen.q.find((x) => x[0] === 50)![1], 570.6); // 9.51 min, the text's mean
});

test("Kaggle vs Mangine (same population, scraped two years apart): 18–34 medians within 20%", () => {
  const k = committed(`${PUBLIC_DIR}/kaggle-crossfit-athletes/crossfit-profiles-2015-2026.12.json`);
  const m = committed(`${PUBLIC_DIR}/mangine-2018/mangine-2018-benchmarks-2026.12.json`);
  const median = (t: typeof k, metric: string, sex: string) => t.rows.find((r) => r.metric === metric && r.sex === sex && r.age_group === "18-34" && r.bw_band === null)!.q.find((x) => x[0] === 50)![1];
  for (const metric of ["fran", "grace", "helen", "filthy-fifty", "fight-gone-bad"])
    for (const sex of ["female", "male"]) {
      const a = median(k, metric, sex);
      const b = median(m, metric, sex);
      assert.ok(Math.abs(a - b) / b < 0.2, `${metric} ${sex}: Kaggle ${a} vs Mangine ${b}`);
    }
});

test("Kaggle: 423,006 rows read (the design spec's count), and the drop counts are recorded", () => {
  const k = committed(`${PUBLIC_DIR}/kaggle-crossfit-athletes/crossfit-profiles-2015-2026.12.json`);
  assert.equal(k.cleaning.find((c) => c.rule === "row.sex_missing_or_other")?.of, 423006);
});

test("OpenPowerlifting: 4,086,070 rows read, 1,966,395 of them Raw (counted from the 2026-12-04 file)", () => {
  const o = committed(`${PUBLIC_DIR}/openpowerlifting/opl-raw-sbd-2026.12.json`);
  const rule = (name: string) => o.cleaning.find((c) => c.rule === name)!;
  assert.equal(rule("row.equipment_not_raw").of, 4086070);
  assert.equal(rule("row.equipment_not_raw").of - rule("row.equipment_not_raw").dropped, 1966395);
  // Recomputed independently in Python from the raw CSV (2026-12-10): women 35–39 raw SBD deadlift.
  const row = o.rows.find((r) => r.metric === "deadlift" && r.sex === "female" && r.age_group === "35-39" && r.bw_band === null)!;
  assert.deepEqual([row.n, row.q.find((x) => x[0] === 10)![1], row.q.find((x) => x[0] === 50)![1], row.q.find((x) => x[0] === 90)![1]], [12223, 230, 303.1, 391.3]);
});

test("Mandsager: every sex × decade, the whole study's n, and the lookup returns Table 2's cut points", () => {
  const t = committed(`${PUBLIC_DIR}/mandsager-2018/mandsager-2018-crf-2026.12.json`);
  assert.equal(t.rows.length, 16);
  assert.deepEqual([...new Set(t.rows.map((r) => r.age_group))], ["18-19", "20-29", "30-39", "40-49", "50-59", "60-69", "70-79", "80+"]);
  for (const r of t.rows) assert.equal(r.n, 122007, "Results: 'The study population included 122 007 patients'");
  const p = (sex: "female" | "male", ageGroup: "35-39" | "40-44" | "50-54", v: number) => {
    const r = percentileOf(t, { metric: "peak-mets", sex, ageGroup }, v);
    return r.status === "ok" ? r.percentile : NaN;
  };
  assert.equal(p("female", "35-39", 10.9), 75); // women 30–39: high starts at 10.9
  assert.equal(p("male", "40-44", 11), 50); // men 40–49: above average starts at 11.0
  assert.equal(p("female", "50-54", 13), 97.7); // women 50–59: elite starts at 13.0
  const below = percentileOf(t, { metric: "peak-mets", sex: "female", ageGroup: "35-39" }, 5);
  assert.ok(below.status === "ok" && below.clamped === "below_range" && below.percentile === 25, "below the 25th is clamped, never extrapolated");
});

test("Vickers: 1,387 runners with a 5 km time, as the paper reports", () => {
  const v = committed(`${PUBLIC_DIR}/vickers-vertosick-2016/recreational-5k-2026.12.json`);
  assert.equal(v.cleaning.find((c) => c.rule === "row.not_a_5000m_race")?.of, 1387);
});

test("Ostchega: 10 adult rows, each with the report's n, and the lookup returns Tables 2 and 3's printed percentiles", () => {
  const t = committed(`${PUBLIC_DIR}/ostchega-2011/nhanes-rhr-2026.12.json`);
  assert.equal(t.rows.length, 10);
  assert.deepEqual([...new Set(t.rows.map((r) => r.age_group))], ["16-19", "20-39", "40-59", "60-79", "80+"]);
  const n = Object.fromEntries(t.rows.map((r) => [`${r.sex} ${r.age_group}`, r.n]));
  assert.deepEqual(n, {
    "female 16-19": 2082, "female 20-39": 3061, "female 40-59": 2409, "female 60-79": 1163, "female 80+": 219,
    "male 16-19": 2411, "male 20-39": 3445, "male 40-59": 2559, "male 60-79": 1147, "male 80+": 197,
  });
  const p = (sex: "female" | "male", ageGroup: "18-34" | "35-39" | "40-44" | "60+", v: number) => {
    const r = percentileOf(t, { metric: "resting-hr", sex, ageGroup }, v);
    return r.status === "ok" ? r.percentile : NaN;
  };
  // 18–34 and 60+ span two of the report's rows, so the lookup alone finds no containing row: the health layer picks one (HEALTH_RHR_AGE_ROW).
  assert.equal(p("male", "18-34", 60), NaN);
  assert.equal(p("female", "60+", 60), NaN);
  assert.equal(p("male", "40-44", 68), 50); // Table 2, males 40–59: median 68
  assert.equal(p("female", "35-39", 89), 10); // Table 3, females 20–39: 90th is 89 → lower than 10%
  const fast = percentileOf(t, { metric: "resting-hr", sex: "male", ageGroup: "40-44" }, 40);
  assert.ok(fast.status === "ok" && fast.clamped === "above_range" && fast.percentile === 99, "below the 1st is clamped, never extrapolated");
});

// ── Rebuild from raw (local only) ─────────────────────────────────────────────────────────────

for (const sourceId of ["mangine-2018", "vickers-vertosick-2016", "kaggle-crossfit-athletes", "mandsager-2018", "ostchega-2011"]) {
  test(`determinism on real data: rebuilding ${sourceId} from raw reproduces the committed bytes`, { skip: !rawAvailable(sourceId) && "raw data not present" }, () => {
    const entry = BUNDLED_MANIFEST.tables.find((t) => t.source_id === sourceId)!;
    const before = readFileSync(`${PUBLIC_DIR}/${entry.path}`, "utf8");
    execFileSync("npx", ["tsx", "scripts/reference-data/build.ts", "--source", sourceId, "--built", entry.built, "--version", entry.version], { stdio: "pipe" });
    assert.equal(readFileSync(`${PUBLIC_DIR}/${entry.path}`, "utf8"), before);
  });
}

test("NHANES grip: 16 decade rows, and the quartiles recomputed independently in Python from the trimmed files (2026-12-11)", () => {
  const t = committed(`${PUBLIC_DIR}/nhanes-2011-2014/nhanes-grip-2026.12.json`);
  assert.equal(t.rows.length, 16);
  assert.deepEqual([...new Set(t.rows.map((r) => r.age_group))], ["18-19", "20-29", "30-39", "40-49", "50-59", "60-69", "70-79", "80+"]);
  const q = (sex: "female" | "male", age: string) => {
    const r = t.rows.find((x) => x.sex === sex && x.age_group === age)!;
    return [r.n, ...[25, 50, 75].map((p) => r.q.find((x) => x[0] === p)![1])];
  };
  assert.deepEqual(q("female", "30-39"), [860, 54.6, 61.6, 68.1]);
  assert.deepEqual(q("male", "30-39"), [854, 87.6, 98.2, 109.4]);
  assert.deepEqual(q("female", "80+"), [279, 30.6, 37, 43.3]);
  assert.deepEqual(q("male", "80+"), [270, 53.2, 62.6, 71]);
});

test("Kjær 2016: push-ups and sit-and-reach by sex and age; women's push-ups merged where a decade is under 30; Table 2's counts", () => {
  const t = committed(`${PUBLIC_DIR}/kjaer-2016/kjaer-2016-msmf-2026.12.json`);
  const groups = (metric: string, sex: "female" | "male") => t.rows.filter((r) => r.metric === metric && r.sex === sex).map((r) => `${r.age_group}:${r.n}`);
  assert.deepEqual(groups("modified-push-ups-40s", "female"), ["20-39:67", "30-39:44", "40-49:47", "50-64:36"]);
  assert.deepEqual(groups("modified-push-ups-40s", "male").map((g) => g.split(":")[0]), ["20-29", "30-39", "40-49", "50-59", "60-64"]);
  assert.equal(groups("sit-and-reach", "female").length, 5);
  // Table 2's n for women's modified push-ups (150 in all): 23 + 44 + 47 + 25 + 11.
  const women = t.rows.filter((r) => r.metric === "modified-push-ups-40s" && r.sex === "female" && ["30-39", "40-49"].includes(r.age_group));
  assert.deepEqual(women.map((r) => r.n), [44, 47]);
  for (const r of t.rows) assert.ok(r.n >= 30);
});
