/**
 * Ostchega et al. 2011 (NCHS National Health Statistics Reports no. 41, public domain) → "nhanes-rhr" (Phase 5 PR B,
 * "Health and habits"). Parses Tables 2 (males) and 3 (females), "Resting pulse rate estimates for U.S. … by age
 * group", from the text that poppler's `pdftotext -layout` prints for the cached PDF; nothing is typed in by hand.
 * The CLI runs pdftotext; this parser is pure and is tested on a committed excerpt of that text.
 *
 * Each row prints n, the mean, its SE, then the 1st … 99th percentiles of seated resting pulse (beats per minute).
 * The stored points are those printed percentiles, so the table is `published_percentiles`, read in probit space
 * (`z_linear`) like Mangine and Mandsager. A "†" cell (the footnote: "Standard error not calculated by SUDAAN") has
 * no value and is skipped, never filled in.
 */
import { OSTCHEGA } from "../config";
import { compareRows } from "../aggregate";
import type { ReferenceTable, Row } from "../format";
import { assembleTable, BuildError, metricInfo, type BuildMeta } from "./common";

export const OSTCHEGA_SOURCE_ID = "ostchega-2011";
export const OSTCHEGA_BUILDER_VERSION = 1;

export interface OstchegaRow {
  n: number;
  /** [percentile, bpm] for every printed (non-†) cell, ascending. */
  points: [number, number][];
}

/** "2,411" → 2411. */
function count(s: string, where: string): number {
  if (!/^\d{1,3}(,\d{3})*$/.test(s)) throw new BuildError(`Ostchega: n "${s}" isn't a count (${where})`);
  return Number(s.replace(/,/g, ""));
}

function bpm(s: string, where: string): number {
  if (!/^\d{2,3}$/.test(s)) throw new BuildError(`Ostchega: "${s}" isn't a whole pulse rate (${where})`);
  return Number(s);
}

/** One table's adult rows, from its title down to its "†" footnote. */
function parseOne(text: string, sex: "female" | "male"): Record<string, OstchegaRow> {
  const title = OSTCHEGA.tables[sex];
  const at = text.indexOf(title);
  if (at < 0) throw new BuildError(`Ostchega: couldn't find "${title}".`);
  const rest = text.slice(at + title.length);
  const end = rest.indexOf(`${OSTCHEGA.notEstimated} Standard error`);
  if (end < 0) throw new BuildError(`Ostchega: ${sex} table has no "${OSTCHEGA.notEstimated}" footnote.`);
  const body = rest.slice(0, end).split("\n");

  const header = body.find((l) => /\bAge group\b/.test(l));
  const cols = header?.trim().split(/\s+/).slice(-OSTCHEGA.percentiles.length) ?? [];
  const expected = OSTCHEGA.percentiles.map((p) => `${p}${p === 1 ? "st" : p === 2.5 ? "th" : "th"}`);
  if (cols.join(" ") !== expected.join(" ")) throw new BuildError(`Ostchega: ${sex} table's columns are "${cols.join(" ")}", expected "${expected.join(" ")}".`);

  const out: Record<string, OstchegaRow> = {};
  for (const line of body) {
    const label = Object.keys(OSTCHEGA.ages).find((a) => line.trimStart().startsWith(a));
    if (!label) continue;
    const where = `${sex} ${label}`;
    // Everything after the dot leader: n, mean, SE mean, then one cell per percentile.
    const cells = line
      .slice(line.indexOf(label) + label.length)
      .replace(/^[\s.]+/, "")
      .trim()
      .split(/\s+/);
    if (cells.length !== 3 + OSTCHEGA.percentiles.length) throw new BuildError(`Ostchega: ${where} has ${cells.length} cells, expected ${3 + OSTCHEGA.percentiles.length}.`);
    const n = count(cells[0], where);
    const points: [number, number][] = [];
    OSTCHEGA.percentiles.forEach((p, i) => {
      const c = cells[3 + i];
      if (c === OSTCHEGA.notEstimated) return;
      points.push([p, bpm(c, `${where} p${p}`)]);
    });
    for (let i = 1; i < points.length; i++)
      if (!(points[i][1] >= points[i - 1][1])) throw new BuildError(`Ostchega: ${where} isn't ascending: ${JSON.stringify(points)}`);
    if (out[label]) throw new BuildError(`Ostchega: ${where} appears twice.`);
    out[label] = { n, points };
  }
  for (const a of Object.keys(OSTCHEGA.ages)) if (!out[a]) throw new BuildError(`Ostchega: the ${sex} table is missing "${a}".`);
  return out;
}

/** Tables 2 and 3 as sex → printed age label → n and points. */
export function parseOstchegaTables(text: string): Record<"female" | "male", Record<string, OstchegaRow>> {
  return { female: parseOne(text, "female"), male: parseOne(text, "male") };
}

export function buildOstchega(text: string, meta: BuildMeta): ReferenceTable {
  const t = parseOstchegaTables(text);
  const rows: Row[] = [];
  for (const sex of ["female", "male"] as const)
    for (const [printed, age] of Object.entries(OSTCHEGA.ages)) {
      const r = t[sex][printed];
      rows.push({ source_id: OSTCHEGA_SOURCE_ID, metric: OSTCHEGA.metric, sex, age_group: age.label, age_min: age.min, age_max: age.max, bw_band: null, n: r.n, q: r.points });
    }
  rows.sort(compareRows);

  return assembleTable({
    tableId: OSTCHEGA.tableId,
    sourceId: OSTCHEGA_SOURCE_ID,
    kind: "published_percentiles",
    interp: "z_linear",
    builder: "scripts/reference-data/build.ts --source ostchega-2011",
    builderVersion: OSTCHEGA_BUILDER_VERSION,
    meta,
    filters: {
      tables: OSTCHEGA.tables,
      percentiles: OSTCHEGA.percentiles,
      ages: OSTCHEGA.ages,
      text: "pdftotext -layout (poppler) on the cached PDF",
    },
    cleaning: [],
    tailK: null,
    metrics: metricInfo([OSTCHEGA.metric], () => "Seated resting radial pulse, beats per minute: counted for 30 seconds and doubled, after about 4 minutes seated"),
    notes: [
      "Each stored point is a printed percentile from Table 2 (males) or Table 3 (females). Cells marked † (no standard error calculated) have no value and are skipped.",
      "NHANES 1999–2008, a national sample of the US population. The report excludes people with a current medical condition or medication use that would affect the resting pulse rate.",
      "Pulse was counted at the wrist for 30 seconds while seated and doubled. A watch's overnight or all-day resting heart rate usually reads lower than this.",
      "Ages are the report's bands (16–19, 20–39, 40–59, 60–79, 80 and over), not the Open's age groups.",
    ],
    rows,
  });
}
