/**
 * Kjær et al. 2016, Additional file 2 (CC BY 4.0; data CC0) → "kjaer-2016-msmf" (Phase 5 PR C, "Among everyone" stamina
 * and flexibility). Reads the "Data" sheet converted to CSV by scripts/reference-data/xlsx_to_csv.py. Only the id (an
 * in-memory dedupe key), sex, age and the two test columns are read.
 *
 * Rows are the paper's 10-year age groups. A group with fewer than MIN_N people is served by the first merge in
 * KJAER.merges that holds it and reaches MIN_N (ShredStack judgment, like AGE_MERGES); the lookup then picks the
 * narrowest row containing the athlete's age.
 */
import { KJAER, MIN_N, TAIL_K, type MetricSlug } from "../config";
import { compareRows, quantile7, roundValue, storedGrid } from "../aggregate";
import type { ReferenceTable, Row, Sex } from "../format";
import { assembleTable, BuildError, Cleaner, metricInfo, type BuildMeta } from "./common";

export const KJAER_SOURCE_ID = "kjaer-2016";
export const KJAER_BUILDER_VERSION = 1;

interface Obs {
  metric: MetricSlug;
  sex: Sex;
  age: number;
  value: number;
  person: string;
}

const MEASURES: Partial<Record<MetricSlug, string>> = {
  "modified-push-ups-40s":
    "Modified push-ups in 40 seconds (Additional file 1): from lying face down with the arms by the sides, touch the hips, do a push-up with the body straight, and at the top place one hand on the other; each one counts",
  "sit-and-reach":
    "Sit-and-reach (cm): legs straight, heels against the box, reach along it with one hand on the other and hold 2 seconds; 23 cm is level with the feet, so 30 means 7 cm past them",
};

export function createKjaerBuilder() {
  const cleaner = new Cleaner();
  const obs: Obs[] = [];
  const seen = new Set<string>();

  return {
    add(rec: Record<string, string>) {
      const id = (rec[KJAER.columns.id] ?? "").trim();
      // The sheet's trailing blank lines have no id.
      if (cleaner.check("blank.no_id", null, id === "")) return;
      if (seen.has(id)) throw new BuildError(`Kjær: ID ${id} appears twice.`);
      seen.add(id);
      const sex = KJAER.sexes[(rec[KJAER.columns.sex] ?? "").trim()];
      if (cleaner.check("row.sex_missing", null, !sex)) return;
      const age = Number(rec[KJAER.columns.age]);
      if (cleaner.check("row.age_missing_or_out_of_range", null, !Number.isFinite(age) || age < KJAER.ages[0].min || age >= KJAER.ages[KJAER.ages.length - 1].max + 1)) return;
      for (const [column, metric] of Object.entries(KJAER.metrics)) {
        if (!(column in rec)) throw new BuildError(`Kjær: no column "${column}".`);
        const raw = rec[column].trim();
        if (cleaner.check("blank.no_value", metric, raw === "")) continue;
        const value = Number(raw);
        const [lo, hi] = KJAER.bounds[metric]!;
        if (cleaner.check("value.outside_plausible_range", metric, !Number.isFinite(value) || value < lo || value > hi)) continue;
        obs.push({ metric, sex, age, value, person: id });
      }
    },

    finish(meta: BuildMeta): ReferenceTable {
      const rows: Row[] = [];
      const metrics = [...new Set(Object.values(KJAER.metrics))].sort();
      for (const metric of metrics) {
        for (const sex of ["female", "male"] as const) {
          const list = obs.filter((o) => o.metric === metric && o.sex === sex);
          // Ages are exact (e.g. 29.97): a row holds everyone from its lower bound up to (not including) the next year after its upper bound.
          const inRow = (r: { min: number; max: number }) => list.filter((o) => o.age >= r.min && o.age < r.max + 1);
          const usedMerges = new Set<string>();
          for (const a of KJAER.ages) {
            const own = inRow(a);
            const pick = own.length >= MIN_N ? { def: a, people: own } : (() => {
              for (const m of KJAER.merges) {
                if (m.min > a.min || m.max < a.max) continue;
                if (usedMerges.has(m.label)) return null;
                const mp = inRow(m);
                if (mp.length >= MIN_N) {
                  usedMerges.add(m.label);
                  return { def: m, people: mp };
                }
              }
              return null;
            })();
            if (!pick || storedGrid(pick.people.length).length < 2) continue;
            const values = pick.people.map((p) => p.value).sort((x, y) => x - y);
            rows.push({
              source_id: KJAER_SOURCE_ID,
              metric,
              sex,
              age_group: pick.def.label,
              age_min: pick.def.min,
              age_max: pick.def.max,
              bw_band: null,
              n: values.length,
              q: storedGrid(values.length).map((p) => [p, roundValue(quantile7(values, p))] as [number, number]),
            });
          }
        }
      }
      rows.sort(compareRows);
      return assembleTable({
        tableId: KJAER.tableId,
        sourceId: KJAER_SOURCE_ID,
        kind: "empirical_quantiles",
        interp: "linear",
        builder: "scripts/reference-data/build.ts --source kjaer-2016",
        builderVersion: KJAER_BUILDER_VERSION,
        meta,
        filters: { csv: KJAER.csv, columns: KJAER.columns, sexes: KJAER.sexes, metrics: KJAER.metrics, ages: KJAER.ages, merges: KJAER.merges, bounds: KJAER.bounds },
        cleaning: cleaner.report(),
        tailK: TAIL_K,
        metrics: metricInfo(metrics, (m) => MEASURES[m] ?? m),
        notes: [
          "A random sample of Norwegian adults aged 20–64 (2009; 726 people), tested at nine regional centres. 32% of those first invited took part, and they were better educated than those who didn't, so the values may overstate the population's fitness (the paper's own caveat).",
          "Modified push-ups: only 150 of the 350 women could do them with the body straight; the others did them on their knees and aren't in this table. So the women's rows describe the women able to do the full version, a fitter group than all women.",
          "Sit-and-reach is measured from a box whose zero is 23 cm short of the feet: 23 cm means the fingertips reach the feet.",
          "Women's push-up rows merge 20–39 and 50–64, because a single decade has fewer than 30 women.",
        ],
        rows,
      });
    },
  };
}
