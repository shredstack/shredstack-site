#!/usr/bin/env node
/**
 * Median (p50) per age row for back squat and deadlift in the CrossFit (Kaggle 2015) and
 * OpenPowerlifting tables, all bodyweights. Shows how much age moves a median compared with
 * switching population. Grounds decision D-047 (docs/how-fit-are-you/research.md §1).
 *
 *   node scripts/reference-data/age-vs-population.mjs
 *
 * Reads only the committed tables in public/data/reference/.
 */
import fs from "node:fs";
import path from "node:path";

const root = path.join(process.cwd(), "public/data/reference");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));
const load = (id) => JSON.parse(fs.readFileSync(path.join(root, manifest.tables.find((t) => t.table_id === id).path), "utf8"));
const tables = { CrossFit: load("crossfit-profiles-2015"), OPL: load("opl-raw-sbd") };

/** p50 by linear interpolation between the stored points around it. */
function p50(row) {
  const q = row.q;
  for (let i = 0; i < q.length - 1; i++) {
    const [p0, v0] = q[i];
    const [p1, v1] = q[i + 1];
    if (p0 <= 50 && p1 >= 50) return v0 + ((50 - p0) / (p1 - p0)) * (v1 - v0);
  }
  return null;
}

for (const metric of ["back-squat", "deadlift"]) {
  for (const sex of ["female", "male"]) {
    console.log(`${metric}, ${sex} (median lb, n)`);
    for (const [label, t] of Object.entries(tables)) {
      const rows = t.rows.filter((r) => r.metric === metric && r.sex === sex && r.bw_band === null);
      console.log(`  ${label.padEnd(8)} ${rows.map((r) => `${r.age_group}: ${Math.round(p50(r))} (${r.n})`).join(" · ")}`);
    }
  }
}
