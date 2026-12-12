/**
 * NHANES 2011–2014 grip strength (public domain) → "nhanes-grip" (Phase 5 PR C, "Among everyone" strength). Reads the
 * grip and demographics files of both cycles, each converted from .xpt to CSV by scripts/reference-data/xpt_to_csv.py,
 * joined on SEQN in memory. Nothing is typed in by hand.
 *
 * The value is MGDCGSZ, NHANES's own combined grip strength: the best reading of each hand, added (kg). Percentiles are
 * survey-weighted with the MEC exam weight, divided by the number of cycles combined (the NHANES Analytic Guidelines),
 * so each row describes the US population its age, not just the people examined. The tail rule (TAIL_K) still counts
 * people, so no stored point rests on fewer than TAIL_K of them.
 */
import { MIN_N, NHANES_GRIP, QUANTILE_GRID, TAIL_K } from "../config";
import { compareRows, roundValue, storedGrid } from "../aggregate";
import { parseCsvRecords } from "../csv";
import type { ReferenceTable, Row, Sex } from "../format";
import { assembleTable, BuildError, Cleaner, metricInfo, type BuildMeta } from "./common";

export const NHANES_SOURCE_ID = "nhanes-2011-2014";
export const NHANES_BUILDER_VERSION = 1;

/**
 * The weighted percentile p (0–100) of `values` with `weights`: each person sits at the midpoint of their share of the
 * cumulative weight, and p is read linearly between neighbours (below the first midpoint, the smallest value; above the
 * last, the largest). With equal weights this is Hazen's rule (Hyndman–Fan type 5).
 */
export function weightedQuantile(sorted: readonly { value: number; weight: number }[], p: number): number {
  if (sorted.length === 0) throw new BuildError("weighted quantile of an empty list");
  const total = sorted.reduce((s, x) => s + x.weight, 0);
  const target = (p / 100) * total;
  let cum = 0;
  let prev: { mid: number; value: number } | null = null;
  for (const x of sorted) {
    const mid = cum + x.weight / 2;
    if (target <= mid) {
      if (!prev) return x.value;
      return prev.value + ((target - prev.mid) / (mid - prev.mid)) * (x.value - prev.value);
    }
    prev = { mid, value: x.value };
    cum += x.weight;
  }
  return sorted[sorted.length - 1].value;
}

interface Person {
  sex: Sex;
  age: number;
  weight: number;
  value: number;
}

/** files: CSV text by file name (the names in NHANES_GRIP.cycles). */
export function buildNhanesGrip(files: Record<string, string>, meta: BuildMeta): ReferenceTable {
  const cleaner = new Cleaner();
  const people: Person[] = [];
  for (const c of NHANES_GRIP.cycles) {
    const gripText = files[c.grip];
    const demoText = files[c.demo];
    if (gripText === undefined || demoText === undefined) throw new BuildError(`NHANES: missing ${c.grip} or ${c.demo} (cycle ${c.cycle}).`);
    const demo = new Map<string, Record<string, string>>();
    for (const r of parseCsvRecords(demoText)) {
      for (const col of NHANES_GRIP.demoColumns) if (!(col in r)) throw new BuildError(`NHANES: ${c.demo} has no column ${col}.`);
      if (demo.has(r.SEQN)) throw new BuildError(`NHANES: SEQN ${r.SEQN} appears twice in ${c.demo}.`);
      demo.set(r.SEQN, r);
    }
    for (const g of parseCsvRecords(gripText)) {
      for (const col of NHANES_GRIP.gripColumns) if (!(col in g)) throw new BuildError(`NHANES: ${c.grip} has no column ${col}.`);
      if (cleaner.check("row.not_tested_on_both_hands", null, g.MGDEXSTS !== NHANES_GRIP.bothHands)) continue;
      if (cleaner.check("blank.no_combined_grip", null, g.MGDCGSZ.trim() === "")) continue;
      const d = demo.get(g.SEQN);
      if (!d) throw new BuildError(`NHANES: SEQN ${g.SEQN} in ${c.grip} isn't in ${c.demo}.`);
      const age = Number(d.RIDAGEYR);
      if (cleaner.check("row.under_18", null, !Number.isFinite(age) || age < NHANES_GRIP.minAge)) continue;
      const sex = NHANES_GRIP.sexes[d.RIAGENDR];
      if (cleaner.check("row.sex_missing", null, !sex)) continue;
      const weight = Number(d.WTMEC2YR);
      if (cleaner.check("row.no_exam_weight", null, !(weight > 0))) continue;
      const value = Number(g.MGDCGSZ);
      const [lo, hi] = NHANES_GRIP.bounds;
      if (cleaner.check("value.outside_plausible_range", NHANES_GRIP.metric, !Number.isFinite(value) || value < lo || value > hi)) continue;
      people.push({ sex, age, weight: weight / NHANES_GRIP.cyclesCombined, value });
    }
  }

  const rows: Row[] = [];
  for (const sex of ["female", "male"] as const) {
    for (const a of NHANES_GRIP.ages) {
      const group = people.filter((p) => p.sex === sex && p.age >= a.min && p.age <= a.max);
      // Every bucket needs MIN_N people (reference-data.md); the 2011–2014 decades all have hundreds.
      if (group.length < MIN_N) continue;
      const grid = storedGrid(group.length);
      if (grid.length < 2) continue;
      // Ties keep a stable order (value, then weight), so the output never depends on file order.
      const sorted = group.map((p) => ({ value: p.value, weight: p.weight })).sort((x, y) => x.value - y.value || x.weight - y.weight);
      const q = grid.map((p) => [p, roundValue(weightedQuantile(sorted, p))] as [number, number]);
      rows.push({ source_id: NHANES_SOURCE_ID, metric: NHANES_GRIP.metric, sex, age_group: a.label, age_min: a.min, age_max: a.max, bw_band: null, n: group.length, q });
    }
  }
  rows.sort(compareRows);

  return assembleTable({
    tableId: NHANES_GRIP.tableId,
    sourceId: NHANES_SOURCE_ID,
    kind: "empirical_quantiles",
    interp: "linear",
    builder: "scripts/reference-data/build.ts --source nhanes-2011-2014",
    builderVersion: NHANES_BUILDER_VERSION,
    meta,
    filters: {
      cycles: NHANES_GRIP.cycles,
      grip_columns: NHANES_GRIP.gripColumns,
      demo_columns: NHANES_GRIP.demoColumns,
      sexes: NHANES_GRIP.sexes,
      grip_test_status: `MGDEXSTS = ${NHANES_GRIP.bothHands} (completed test on both hands)`,
      min_age: NHANES_GRIP.minAge,
      ages: NHANES_GRIP.ages,
      weights: `WTMEC2YR / ${NHANES_GRIP.cyclesCombined}`,
      quantiles: "survey-weighted; each person at the midpoint of their cumulative weight, linear between neighbours",
      grid: QUANTILE_GRID,
      bounds_kg: NHANES_GRIP.bounds,
    },
    cleaning: cleaner.report(),
    tailK: TAIL_K,
    metrics: metricInfo([NHANES_GRIP.metric], () => "Combined grip strength (kg): the best of three squeezes with each hand on a handgrip dynamometer, both hands added (NHANES MGDCGSZ)"),
    notes: [
      "A nationally representative sample of US adults (NHANES 2011–2012 and 2013–2014), weighted with the MEC exam weights so each row describes the population, not just the people examined.",
      "Examined standing with a handgrip dynamometer, the grip size set to the hand, three tries per hand alternating, 60 seconds between tries on the same hand (the NHANES protocol). A few people with a physical limitation were tested seated.",
      "People who completed the test on only one hand have no combined value in the files, so they aren't in the table.",
      "Age 80 in the files means 80 and over (top-coded).",
    ],
    rows,
  });
}
