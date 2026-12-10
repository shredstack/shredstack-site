/**
 * How strongly do the reference metrics move together? Grounds the population model's evidence
 * weights (docs/how-fit-are-you/scoring-model.md, "Domain scores").
 *
 * Reads the raw Kaggle CrossFit Athletes file (test_data/, gitignored) with the same cleaning
 * settings as the committed crossfit-profiles-2015 table, turns each athlete's value into a z-score
 * within their own sex × age group (mid-rank percentile → probit; times inverted so higher is
 * better), then prints the Pearson correlation of z for every metric pair that at least MIN_PAIRS
 * athletes reported together.
 *
 *   npx tsx scripts/reference-data/metric-correlations.ts [--csv path] [--json out.json]
 *
 * Read-only and deterministic. Prints aggregates only (correlations and counts, never a row).
 */
import { createReadStream, writeFileSync } from "node:fs";
import path from "node:path";
import { BODYWEIGHT_LB, KAGGLE, METRICS, type MetricSlug } from "../../src/lib/reference-data/config";
import { ageGroupOf } from "../../src/lib/reference-data/aggregate";
import { createCsvParser, recordsFrom } from "../../src/lib/reference-data/csv";
import { normInv } from "../../src/lib/reference-data/lookup";

const MIN_PAIRS = 500;
const args = process.argv.slice(2);
const opt = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const CSV = opt("--csv") ?? path.join(process.cwd(), "test_data/reference/kaggle-crossfit-athletes/athletes.csv");
const OUT = opt("--json");

type Athlete = { bucket: string; values: Map<MetricSlug, number> };
const SENTINELS: ReadonlySet<number> = new Set(KAGGLE.sentinels);
const columns = Object.entries(KAGGLE.columns) as [string, MetricSlug][];
const athletes: Athlete[] = [];

const num = (s: string | undefined): number | null => {
  if (s === undefined || s.trim() === "") return null;
  const v = Number(s);
  return Number.isFinite(v) && !SENTINELS.has(v) && v > 0 ? v : null;
};

function add(rec: Record<string, string>) {
  const sex = (KAGGLE.sexes as Record<string, string>)[rec.gender];
  const age = num(rec.age);
  if (!sex || age === null || age < KAGGLE.age.min || age > KAGGLE.age.max) return;
  const group = ageGroupOf(age);
  if (!group) return;
  const w = num(rec.weight);
  const wOk = w !== null && w >= BODYWEIGHT_LB.min && w <= BODYWEIGHT_LB.max;
  const values = new Map<MetricSlug, number>();
  for (const [col, metric] of columns) {
    const v = num(rec[col]);
    if (v === null) continue;
    const [lo, hi] = KAGGLE.bounds[metric]!;
    if (v < lo || v > hi) continue;
    const cap = KAGGLE.maxPerBodyweight[metric];
    if (cap !== undefined && wOk && v / w! > cap) continue;
    values.set(metric, v);
  }
  const sn = values.get("snatch");
  const cj = values.get("clean-and-jerk");
  if (KAGGLE.dropSnatchAboveCleanAndJerk && sn !== undefined && cj !== undefined && sn > cj) {
    values.delete("snatch");
    values.delete("clean-and-jerk");
  }
  if (values.size >= 2) athletes.push({ bucket: `${sex}/${group}`, values });
}

/** z within each sex × age bucket, from mid-rank percentiles (ties count half, like the lookup). */
function zScores(): Map<MetricSlug, Map<number, number>> {
  const out = new Map<MetricSlug, Map<number, number>>();
  for (const [, metric] of columns) {
    const byBucket = new Map<string, { i: number; v: number }[]>();
    athletes.forEach((a, i) => {
      const v = a.values.get(metric);
      if (v === undefined) return;
      const list = byBucket.get(a.bucket) ?? [];
      list.push({ i, v });
      byBucket.set(a.bucket, list);
    });
    const higher = METRICS[metric].direction === "higher_is_better";
    const zs = new Map<number, number>();
    for (const list of byBucket.values()) {
      if (list.length < 30) continue; // MIN_N, as for the tables
      list.sort((a, b) => a.v - b.v);
      let j = 0;
      while (j < list.length) {
        let k = j;
        while (k + 1 < list.length && list[k + 1].v === list[j].v) k++;
        const p = (j + k + 1) / 2 / list.length; // mid-rank share at or below
        const z = normInv(Math.min(Math.max(higher ? p : 1 - p, 0.005), 0.995));
        for (let t = j; t <= k; t++) zs.set(list[t].i, z);
        j = k + 1;
      }
    }
    out.set(metric, zs);
  }
  return out;
}

function pearson(xs: number[], ys: number[]): number {
  const n = xs.length;
  const mx = xs.reduce((s, x) => s + x, 0) / n;
  const my = ys.reduce((s, y) => s + y, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) {
    sxy += (xs[i] - mx) * (ys[i] - my);
    sxx += (xs[i] - mx) ** 2;
    syy += (ys[i] - my) ** 2;
  }
  return sxy / Math.sqrt(sxx * syy);
}

async function main() {
  const parser = createCsvParser(recordsFrom(add));
  await new Promise<void>((resolve, reject) => {
    createReadStream(CSV, { encoding: "utf8" })
      .on("data", (c) => parser.write(c as string))
      .on("end", () => (parser.end(), resolve()))
      .on("error", reject);
  });
  const z = zScores();
  const metrics = columns.map(([, m]) => m);
  const pairs: { a: MetricSlug; b: MetricSlug; n: number; r: number }[] = [];
  for (let i = 0; i < metrics.length; i++) {
    for (let j = i + 1; j < metrics.length; j++) {
      const za = z.get(metrics[i])!, zb = z.get(metrics[j])!;
      const xs: number[] = [], ys: number[] = [];
      for (const [idx, v] of za) {
        const w = zb.get(idx);
        if (w !== undefined) (xs.push(v), ys.push(w));
      }
      if (xs.length >= MIN_PAIRS) pairs.push({ a: metrics[i], b: metrics[j], n: xs.length, r: Math.round(pearson(xs, ys) * 1000) / 1000 });
    }
  }
  console.log(`athletes with ≥2 usable metrics: ${athletes.length}`);
  for (const p of pairs.sort((x, y) => y.r - x.r)) console.log(`${p.r.toFixed(3).padStart(6)}  n=${String(p.n).padStart(6)}  ${p.a} × ${p.b}`);
  if (OUT) writeFileSync(OUT, `${JSON.stringify({ csv: path.basename(CSV), min_pairs: MIN_PAIRS, athletes: athletes.length, pairs }, null, 2)}\n`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
