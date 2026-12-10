/**
 * Vickers & Vertosick 2016, Additional file 2 (CC0) → "recreational-5k" (spec §1.7, §5). Reads the data
 * sheet converted to CSV by scripts/reference-data/xlsx_to_csv.py. Only id (in-memory dedupe key),
 * female, age and the 5K columns are read.
 */
import { VICKERS, TAIL_K } from "../config";
import { ageGroupOf, buildEmpiricalRows, type Observation } from "../aggregate";
import type { ReferenceTable } from "../format";
import { assembleTable, Cleaner, metricInfo, positiveNumber, type BuildMeta } from "./common";

export const VICKERS_SOURCE_ID = "vickers-vertosick-2016";
export const VICKERS_BUILDER_VERSION = 1;

export function createVickersBuilder() {
  const cleaner = new Cleaner();
  const obs: Observation[] = [];

  return {
    add(rec: Record<string, string>) {
      const t = positiveNumber(rec.k5_ti);
      if (cleaner.check("row.no_5k_time", null, t === null)) return;
      if (cleaner.check("row.not_a_5000m_race", null, positiveNumber(rec.k5_d) !== VICKERS.distanceM)) return;
      if (cleaner.check("row.very_fast_or_very_difficult_course", null, (VICKERS.excludeCourseDifficulty as readonly string[]).includes(rec.k5_di))) return;
      const sex = (VICKERS.sexes as Record<string, "female" | "male">)[rec.female];
      if (cleaner.check("row.sex_missing", null, !sex)) return;
      const age = positiveNumber(rec.age);
      if (cleaner.check("row.age_missing_or_out_of_range", null, age === null || age < VICKERS.age.min || age > VICKERS.age.max)) return;
      const [lo, hi] = VICKERS.bounds;
      if (cleaner.check("value.below_plausible_range", "run-5k", t! < lo)) return;
      if (cleaner.check("value.above_plausible_range", "run-5k", t! > hi)) return;
      obs.push({ metric: "run-5k", sex, ageGroup: ageGroupOf(age!), bodyweightLb: null, value: t!, person: rec.id });
    },

    finish(meta: BuildMeta): ReferenceTable {
      return assembleTable({
        tableId: VICKERS.tableId,
        sourceId: VICKERS_SOURCE_ID,
        kind: "empirical_quantiles",
        interp: "linear",
        builder: "scripts/reference-data/build.ts --source vickers-vertosick-2016",
        builderVersion: VICKERS_BUILDER_VERSION,
        meta,
        filters: {
          csv: VICKERS.csv,
          sexes: VICKERS.sexes,
          distance_m: VICKERS.distanceM,
          exclude_course_difficulty: VICKERS.excludeCourseDifficulty,
          bounds_s: VICKERS.bounds,
          age: VICKERS.age,
        },
        cleaning: cleaner.report(),
        tailK: TAIL_K,
        metrics: metricInfo(["run-5k"], () => "Self-reported 5 km race time, raw (s), one race per runner"),
        notes: [
          "Recreational runners who answered a Slate.com reader survey (2,303 runners, 1,387 with a 5 km time): people who race, so faster than the general population.",
          "Times are as reported, not adjusted for course difficulty; races the runner called very fast or very difficult are left out, as the authors did.",
        ],
        rows: buildEmpiricalRows(VICKERS_SOURCE_ID, obs),
      });
    },
  };
}
