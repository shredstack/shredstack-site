/**
 * Kaggle "CrossFit Athletes" (Sam Swift's March 2015 scrape of CrossFit Games profiles) →
 * "crossfit-profiles-2015" (spec §1.1, §5). Only `athlete_id` (in-memory dedupe key), `gender`, `age`,
 * `weight` and the metric columns are read; name, region, team, affiliate, height and the free-text
 * survey columns are never touched.
 */
import { BODYWEIGHT_LB, KAGGLE, METRICS, TAIL_K, type MetricSlug } from "../config";
import { ageGroupOf, buildEmpiricalRows, type Observation } from "../aggregate";
import type { ReferenceTable } from "../format";
import { assembleTable, Cleaner, metricInfo, type BuildMeta } from "./common";

export const KAGGLE_SOURCE_ID = "kaggle-crossfit-athletes";
export const KAGGLE_BUILDER_VERSION = 1;

const SENTINELS: ReadonlySet<number> = new Set(KAGGLE.sentinels);

const MEASURE: Partial<Record<MetricSlug, string>> = {
  "back-squat": "Self-reported max back squat (lb)",
  deadlift: "Self-reported max deadlift (lb)",
  "clean-and-jerk": "Self-reported max clean and jerk (lb)",
  snatch: "Self-reported max snatch (lb; squat or power not recorded)",
  fran: "Self-reported Fran time (s)",
  grace: "Self-reported Grace time (s)",
  helen: "Self-reported Helen time (s)",
  "filthy-fifty": "Self-reported Filthy Fifty time (s)",
  "fight-gone-bad": "Self-reported Fight Gone Bad total (reps)",
  "run-400m": "Self-reported 400 m run time (s)",
  "run-5k": "Self-reported 5 km run time (s)",
};

export function createKaggleBuilder() {
  const cleaner = new Cleaner();
  const obs: Observation[] = [];
  const columns = Object.entries(KAGGLE.columns) as [string, MetricSlug][];

  /** A usable number: blank, non-numeric, ≤ 0 and the file's "no value" sentinels count as blank. */
  const read = (rec: Record<string, string>, col: string, metric: MetricSlug | null): number | null => {
    const s = rec[col];
    if (s === undefined || s.trim() === "") return null;
    const v = Number(s);
    if (!Number.isFinite(v)) return null;
    if (SENTINELS.has(v)) {
      cleaner.check("blank.sentinel_value", metric, true);
      return null;
    }
    return v > 0 ? v : (cleaner.check("blank.zero_or_negative", metric, true), null);
  };

  return {
    add(rec: Record<string, string>) {
      const sex = (KAGGLE.sexes as Record<string, "female" | "male">)[rec.gender];
      if (cleaner.check("row.sex_missing_or_other", null, !sex)) return;
      const age = read(rec, "age", null);
      if (cleaner.check("row.age_missing_or_out_of_range", null, age === null || age < KAGGLE.age.min || age > KAGGLE.age.max)) return;
      const ageGroup = ageGroupOf(age!);

      const w = read(rec, "weight", null);
      const wOk = w !== null && w >= BODYWEIGHT_LB.min && w <= BODYWEIGHT_LB.max;
      cleaner.check("row.bodyweight_missing_or_out_of_range_no_band", null, !wOk);

      const values = new Map<MetricSlug, number>();
      for (const [col, metric] of columns) {
        const v = read(rec, col, metric);
        if (cleaner.check("blank.missing", metric, v === null)) continue;
        const [lo, hi] = KAGGLE.bounds[metric]!;
        if (cleaner.check("value.below_plausible_range", metric, v! < lo)) continue;
        if (cleaner.check("value.above_plausible_range", metric, v! > hi)) continue;
        const cap = KAGGLE.maxPerBodyweight[metric];
        if (cap !== undefined && wOk && cleaner.check("value.over_bodyweight_ratio_cap", metric, v! / w! > cap)) continue;
        values.set(metric, v!);
      }
      const sn = values.get("snatch");
      const cj = values.get("clean-and-jerk");
      if (KAGGLE.dropSnatchAboveCleanAndJerk && sn !== undefined && cj !== undefined) {
        const bad = sn > cj;
        cleaner.check("value.snatch_above_clean_and_jerk", "snatch", bad);
        cleaner.check("value.snatch_above_clean_and_jerk", "clean-and-jerk", bad);
        if (bad) {
          values.delete("snatch");
          values.delete("clean-and-jerk");
        }
      }

      const person = rec.athlete_id;
      for (const [metric, value] of values) {
        obs.push({ metric, sex, ageGroup, bodyweightLb: METRICS[metric].bodyweight && wOk ? w : null, value, person });
      }
    },

    finish(meta: BuildMeta): ReferenceTable {
      const rows = buildEmpiricalRows(KAGGLE_SOURCE_ID, obs);
      return assembleTable({
        tableId: KAGGLE.tableId,
        sourceId: KAGGLE_SOURCE_ID,
        kind: "empirical_quantiles",
        interp: "linear",
        builder: "scripts/reference-data/build.ts --source kaggle-crossfit-athletes",
        builderVersion: KAGGLE_BUILDER_VERSION,
        meta,
        filters: {
          sexes: KAGGLE.sexes,
          age: KAGGLE.age,
          sentinels: KAGGLE.sentinels,
          columns: KAGGLE.columns,
          bounds: KAGGLE.bounds,
          max_per_bodyweight: KAGGLE.maxPerBodyweight,
          drop_snatch_above_clean_and_jerk: KAGGLE.dropSnatchAboveCleanAndJerk,
          bodyweight_lb: BODYWEIGHT_LB,
        },
        cleaning: cleaner.report(),
        tailK: TAIL_K,
        metrics: metricInfo(columns.map(([, m]) => m), (m) => MEASURE[m] ?? m),
        notes: [
          "CrossFit Games athletes (2012–2015 Open entrants with a profile), profiles scraped in March 2015: more motivated and competitive than a typical gym member.",
          "Every value is self-reported and unverified; a lift may predate 2015, and age is age at the scrape.",
          "Benchmarks aren't marked Rx or scaled in the profile; Games profiles imply Rx, but that's an assumption.",
        ],
        rows,
      });
    },
  };
}
