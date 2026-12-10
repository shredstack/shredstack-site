/**
 * Mangine, Cebulla & Feito 2018 (CC BY 4.0) → "mangine-2018-benchmarks" (spec §1.6, §5). Parses Table 2
 * from the cached PMC page; nothing is typed in by hand except Helen, which is recomputed from the
 * Results text with the paper's own method because Table 2's Helen rows are misaligned (Q4).
 *
 * The paper's deciles are normal-curve values (mean ± z·SD), so the table is `published_percentiles`
 * with `z_linear` interpolation, which reproduces that normal curve between the printed points.
 */
import { AGE_GROUPS, AGE_MERGES, MANGINE, METRICS, type MetricSlug } from "../config";
import { compareRows, roundValue } from "../aggregate";
import { normInv } from "../lookup";
import type { ReferenceTable, Row } from "../format";
import { assembleTable, BuildError, metricInfo, type BuildMeta } from "./common";

export const MANGINE_SOURCE_ID = "mangine-2018";
export const MANGINE_BUILDER_VERSION = 1;

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", ndash: "–", mdash: "—", plusmn: "±" };

export function htmlText(fragment: string): string {
  return fragment
    .replace(/<[^>]+>/g, "")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n) => NAMED[n.toLowerCase()] ?? m)
    .replace(/\s+/g, " ")
    .trim();
}

/** Every table in the page as rows of cell text. */
export function htmlTables(html: string): string[][][] {
  return [...html.matchAll(/<table[\s\S]*?<\/table>/g)].map((t) =>
    [...t[0].matchAll(/<tr[\s\S]*?<\/tr>/g)].map((tr) => [...tr[0].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map((c) => htmlText(c[1])))
  );
}

/** Table 2 as { section → { group → the nine printed values, 90th first } }. */
export function parseTable2(html: string): Record<string, Record<string, number[]>> {
  const table = htmlTables(html).find((t) => t.some((r) => r.length === 1 && r[0] in MANGINE.sections));
  if (!table) throw new BuildError("Mangine: couldn't find Table 2 (no row naming a benchmark section).");
  const out: Record<string, Record<string, number[]>> = {};
  let section: string | null = null;
  for (const r of table) {
    if (r.length === 1 && r[0] in MANGINE.sections) {
      section = r[0];
      out[section] = {};
    } else if (section && r[0] in MANGINE.groups) {
      const nums = r.slice(1).map(Number);
      if (nums.length !== MANGINE.columns.length || nums.some((x) => !Number.isFinite(x))) throw new BuildError(`Mangine: bad row "${r.join(" | ")}"`);
      out[section][r[0]] = nums;
    }
  }
  for (const s of Object.keys(MANGINE.sections))
    for (const g of Object.keys(MANGINE.groups)) if (!out[s]?.[g]) throw new BuildError(`Mangine: Table 2 is missing ${s} / ${g}`);
  return out;
}

/** The paper's method: the value at column percentile c (90 = best) is mean ∓ z·SD; for times, best = fastest. */
export function normalDeciles(mean: number, sd: number, lowerIsBetter: boolean): number[] {
  return MANGINE.columns.map((c) => {
    const z = normInv(c / 100);
    return lowerIsBetter ? mean - z * sd : mean + z * sd;
  });
}

function ageRange(label: string): { min: number; max: number } {
  const g = AGE_GROUPS.find((x) => x.key === label);
  if (g) return { min: g.min, max: g.max };
  const m = AGE_MERGES.find((x) => x.key === label);
  if (!m) throw new BuildError(`Mangine: unknown age label ${label}`);
  const defs = AGE_GROUPS.filter((x) => m.groups.includes(x.key));
  return { min: Math.min(...defs.map((d) => d.min)), max: Math.max(...defs.map((d) => d.max)) };
}

export function buildMangine(html: string, meta: BuildMeta): ReferenceTable {
  const t2 = parseTable2(html);
  const helenSection = Object.entries(MANGINE.sections).find(([, v]) => v.slug === "helen")![0];

  // The method check: Table 2's Teen girls Helen row is the one printed correctly; recomputing it from the
  // text's mean and SD must land within MANGINE.recomputeToleranceSd of every printed decile.
  const [tgMean, tgSd] = MANGINE.helenFromText["Teen girls"];
  const check = normalDeciles(tgMean, tgSd, true);
  const printed = t2[helenSection]["Teen girls"];
  if (check.some((v, i) => Math.abs(v - printed[i]) > MANGINE.recomputeToleranceSd * tgSd))
    throw new BuildError(`Mangine: recomputed Teen girls Helen ${check.map((v) => v.toFixed(2)).join(", ")} doesn't match Table 2 ${printed.join(", ")}`);

  const rows: Row[] = [];
  for (const [section, { slug, unit }] of Object.entries(MANGINE.sections)) {
    const lowerIsBetter = METRICS[slug].direction === "lower_is_better";
    for (const [group, { sex, ageGroup }] of Object.entries(MANGINE.groups)) {
      let printedValues = t2[section][group];
      if (slug === "helen") {
        const [mean, sd] = MANGINE.helenFromText[group];
        printedValues = normalDeciles(mean, sd, true);
      }
      const toSeconds = unit === "minutes" ? 60 : 1;
      // Column c (90 = best). Value-distribution percentile: c for higher-is-better, 100 − c for times.
      const q = MANGINE.columns
        .map((c, i) => [lowerIsBetter ? 100 - c : c, roundValue(printedValues[i] * toSeconds)] as [number, number])
        .sort((a, b) => a[0] - b[0]);
      for (let i = 1; i < q.length; i++)
        if (!(q[i][1] > q[i - 1][1])) throw new BuildError(`Mangine: ${section} / ${group} isn't strictly increasing: ${JSON.stringify(q)}`);
      const r = ageRange(ageGroup);
      rows.push({ source_id: MANGINE_SOURCE_ID, metric: slug, sex, age_group: ageGroup, age_min: r.min, age_max: r.max, bw_band: null, n: MANGINE.n[group], q });
    }
  }
  rows.sort(compareRows);

  const slugs = Object.values(MANGINE.sections).map((s) => s.slug) as MetricSlug[];
  return assembleTable({
    tableId: MANGINE.tableId,
    sourceId: MANGINE_SOURCE_ID,
    kind: "published_percentiles",
    interp: "z_linear",
    builder: "scripts/reference-data/build.ts --source mangine-2018",
    builderVersion: MANGINE_BUILDER_VERSION,
    meta,
    filters: {
      table: "Table 2: Percentile ranking scores for competitive age classifications and sex in common benchmark workouts",
      sections: MANGINE.sections,
      groups: MANGINE.groups,
      n: MANGINE.n,
      helen_recomputed_from_text: MANGINE.helenFromText,
      minutes_to_seconds: 60,
    },
    cleaning: [],
    tailK: null,
    metrics: metricInfo(slugs, (s) => (s === "fight-gone-bad" ? "Self-reported Fight Gone Bad total (reps)" : `Self-reported ${s} time (s)`)),
    notes: [
      "Published deciles (10th–90th) from a 2017 scrape of CrossFit Games athlete profiles; a random 10,000 of 39,884 valid profiles.",
      "The paper's deciles are mean ± z·SD from a normal curve, not empirical; the tails are unreliable for skewed times (individual women's 90th-percentile Fran is 98 s).",
      "Helen recomputed from the Results text's means and SDs with the paper's method, because Table 2's Helen rows are misaligned; the recomputation reproduces the one correct row (Teen girls).",
      "n is the profiles in each group, an upper bound for each benchmark (per-workout n isn't reported). Masters are one group (35+).",
    ],
    rows,
  });
}
