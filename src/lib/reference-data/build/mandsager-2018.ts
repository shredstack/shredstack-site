/**
 * Mandsager et al. 2018 (JAMA Netw Open, CC BY) → "mandsager-2018-crf" (Phase 5, D-173). Parses Table 2,
 * "Classification of Cardiorespiratory Fitness by Age and Sex", from the cached PMC page; nothing is typed in
 * by hand.
 *
 * Each cell is a performance group's range of peak estimated METs. A group's lower bound is a percentile
 * (the footnote: below average starts at the 25th, above average at the 50th, high at the 75th, elite at the
 * 97.7th), so each row stores four points. The paper defines the groups by percentile, not by a fitted curve,
 * so the table is `published_percentiles`; the lookup reads between points in probit space (`z_linear`), as for
 * Mangine. Outside the 25th–97.7th the lookup clamps and says so ("below the 25th", "above the 97.7th").
 */
import { MANDSAGER } from "../config";
import { compareRows } from "../aggregate";
import type { ReferenceTable, Row } from "../format";
import { assembleTable, BuildError, metricInfo, type BuildMeta } from "./common";
import { htmlTables } from "./mangine-2018";

export const MANDSAGER_SOURCE_ID = "mandsager-2018";
export const MANDSAGER_BUILDER_VERSION = 1;

const num = (s: string, where: string): number => {
  const v = Number(s);
  if (!/^\d+(\.\d+)?$/.test(s) || !Number.isFinite(v)) throw new BuildError(`Mandsager: "${s}" isn't a number (${where})`);
  return v;
};

/** "<10.0" → 10; "10-11.0" → [10, 11]; "≥15.0" → 15. Accepts a hyphen or an en dash. */
function parseCell(cell: string, kind: "below" | "range" | "atLeast", where: string): { lo: number | null; hi: number | null } {
  const c = cell.replace(/\s+/g, "");
  if (kind === "below") {
    const m = /^<(.+)$/.exec(c);
    if (!m) throw new BuildError(`Mandsager: expected "<x", got "${cell}" (${where})`);
    return { lo: null, hi: num(m[1], where) };
  }
  if (kind === "atLeast") {
    const m = /^(?:≥|>=)(.+)$/.exec(c);
    if (!m) throw new BuildError(`Mandsager: expected "≥x", got "${cell}" (${where})`);
    return { lo: num(m[1], where), hi: null };
  }
  const m = /^([\d.]+)[-–]([\d.]+)$/.exec(c);
  if (!m) throw new BuildError(`Mandsager: expected "a-b", got "${cell}" (${where})`);
  return { lo: num(m[1], where), hi: num(m[2], where) };
}

/** Table 2 as sex → age label → each group's lower bound (below average, above average, high, elite), in METs. */
export function parseMandsagerTable2(html: string): Record<"female" | "male", Record<string, number[]>> {
  const at = html.indexOf(MANDSAGER.caption);
  if (at < 0) throw new BuildError(`Mandsager: couldn't find Table 2 ("${MANDSAGER.caption}").`);
  const table = htmlTables(html.slice(at))[0];
  if (!table) throw new BuildError("Mandsager: no table after Table 2's caption.");
  const header = table.find((r) => r.length === MANDSAGER.columns.length && r[0] === MANDSAGER.columns[0].heading);
  if (!header || header.join("|") !== MANDSAGER.columns.map((c) => c.heading).join("|"))
    throw new BuildError(`Mandsager: Table 2's columns aren't ${MANDSAGER.columns.map((c) => c.heading).join(", ")}.`);

  const out: Record<"female" | "male", Record<string, number[]>> = { female: {}, male: {} };
  let sex: "female" | "male" | null = null;
  for (const r of table) {
    if (r[0] in MANDSAGER.sexes && r.slice(1).every((c) => c === "")) {
      sex = MANDSAGER.sexes[r[0]];
      continue;
    }
    if (!(r[0] in MANDSAGER.ages)) continue;
    if (!sex) throw new BuildError(`Mandsager: age row "${r[0]}" before any Women/Men heading.`);
    const where = `${sex} ${r[0]}`;
    const cells = r.slice(1);
    if (cells.length !== MANDSAGER.columns.length) throw new BuildError(`Mandsager: ${where} has ${cells.length} cells, expected ${MANDSAGER.columns.length}.`);
    const parsed = cells.map((c, i) => parseCell(c, i === 0 ? "below" : i === cells.length - 1 ? "atLeast" : "range", where));
    // Consistency: low's "<x" is below average's lower bound, and each range ends below the next one's start.
    if (parsed[0].hi !== parsed[1].lo) throw new BuildError(`Mandsager: ${where}: low ends at ${parsed[0].hi} but below average starts at ${parsed[1].lo}.`);
    for (let i = 1; i < parsed.length - 1; i++)
      if (!(parsed[i].lo! <= parsed[i].hi! && parsed[i].hi! < parsed[i + 1].lo!)) throw new BuildError(`Mandsager: ${where}: "${cells[i]}" doesn't sit below "${cells[i + 1]}".`);
    if (out[sex][r[0]]) throw new BuildError(`Mandsager: ${where} appears twice.`);
    out[sex][r[0]] = parsed.slice(1).map((p) => p.lo!);
  }
  for (const s of ["female", "male"] as const)
    for (const age of Object.keys(MANDSAGER.ages)) if (!out[s][age]) throw new BuildError(`Mandsager: Table 2 is missing ${s} ${age}.`);
  return out;
}

export function buildMandsager(html: string, meta: BuildMeta): ReferenceTable {
  const t2 = parseMandsagerTable2(html);
  const percentiles = MANDSAGER.columns.flatMap((c) => (c.lowerBoundPercentile === null ? [] : [c.lowerBoundPercentile]));
  const rows: Row[] = [];
  for (const sex of ["female", "male"] as const) {
    for (const [printed, age] of Object.entries(MANDSAGER.ages)) {
      const bounds = t2[sex][printed];
      const q = percentiles.map((p, i) => [p, bounds[i]] as [number, number]);
      for (let i = 1; i < q.length; i++) if (!(q[i][1] > q[i - 1][1])) throw new BuildError(`Mandsager: ${sex} ${printed} isn't strictly increasing: ${JSON.stringify(q)}`);
      rows.push({ source_id: MANDSAGER_SOURCE_ID, metric: MANDSAGER.metric, sex, age_group: age.label, age_min: age.min, age_max: age.max, bw_band: null, n: MANDSAGER.wholeStudyN, q });
    }
  }
  rows.sort(compareRows);

  return assembleTable({
    tableId: MANDSAGER.tableId,
    sourceId: MANDSAGER_SOURCE_ID,
    kind: "published_percentiles",
    interp: "z_linear",
    builder: "scripts/reference-data/build.ts --source mandsager-2018",
    builderVersion: MANDSAGER_BUILDER_VERSION,
    meta,
    filters: {
      table: `Table 2: ${MANDSAGER.caption}`,
      columns: MANDSAGER.columns,
      ages: MANDSAGER.ages,
      n_whole_study: MANDSAGER.wholeStudyN,
      ml_kg_min_per_met: MANDSAGER.mlKgMinPerMet,
    },
    cleaning: [],
    tailK: null,
    metrics: metricInfo([MANDSAGER.metric], () => "Peak estimated METs on a symptom-limited clinical treadmill test, from treadmill speed and grade at peak exercise (1 MET = 3.5 mL/kg/min)"),
    notes: [
      "Each stored point is a performance group's lower bound from Table 2: below average starts at the 25th percentile, above average at the 50th, high at the 75th, elite at the 97.7th (the table's footnote).",
      "Adults referred for a symptom-limited exercise treadmill test at the Cleveland Clinic, 1991–2014: a clinical, referred group, less fit than a healthy sample.",
      "METs are estimated from treadmill speed and grade at peak exercise, not measured from expired gas.",
      "Table 2 gives no n per cell, so every row carries the whole study's 122,007 patients: an upper bound for each cell.",
      "Ages are the paper's decades (18–19, 20–29 … 70–79, 80 and over), not the Open's age groups.",
    ],
    rows,
  });
}
