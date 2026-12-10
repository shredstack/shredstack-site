/**
 * OpenPowerlifting → "opl-raw-sbd" (spec §1.2, §5). Streaming accumulator: feed every CSV record to
 * add(), then finish(). Identity columns (Name, meet, federation, location) are read only to build the
 * in-memory dedupe key and are never written.
 */
import { BODYWEIGHT_LB, LB_PER_KG, OPL, TAIL_K, type AgeGroup, type MetricSlug } from "../config";
import { ageGroupOf, buildEmpiricalRows, type Observation } from "../aggregate";
import type { ReferenceTable } from "../format";
import { assembleTable, Cleaner, metricInfo, positiveNumber, type BuildMeta } from "./common";

export const OPL_SOURCE_ID = "openpowerlifting";
export const OPL_BUILDER_VERSION = 1;

/**
 * v1 age group from OPL's AgeClass (exact age on meet day) or Age. A ".5" age means "n or n+1"
 * (OPL README); it's used only if both possible ages fall in the same group.
 */
export function oplAgeGroup(ageClass: string, age: string): AgeGroup | null {
  const fromClass = OPL.ageClassToGroup[ageClass];
  if (fromClass) return fromClass;
  if (!age.trim()) return null;
  const a = Number(age);
  if (!Number.isFinite(a) || a <= 0) return null;
  if (Number.isInteger(a)) return ageGroupOf(a);
  const lo = ageGroupOf(Math.floor(a));
  return lo !== null && lo === ageGroupOf(Math.floor(a) + 1) ? lo : null;
}

function better(a: Observation, b: Observation): boolean {
  if (a.value !== b.value) return a.value > b.value;
  return (a.bodyweightLb ?? Infinity) < (b.bodyweightLb ?? Infinity);
}

export function createOplBuilder() {
  const cleaner = new Cleaner();
  /** person × lift × age group → that lifter's best raw single there. */
  const best = new Map<string, Observation>();
  const liftEntries = Object.entries(OPL.lifts) as [MetricSlug, string][];

  return {
    add(rec: Record<string, string>) {
      if (cleaner.check("row.equipment_not_raw", null, !(OPL.equipment as readonly string[]).includes(rec.Equipment))) return;
      if (cleaner.check("row.event_not_sbd", null, !(OPL.events as readonly string[]).includes(rec.Event))) return;
      const sex = (OPL.sexes as Record<string, "female" | "male">)[rec.Sex];
      if (cleaner.check("row.sex_not_f_or_m", null, !sex)) return;
      if (cleaner.check("row.place_dq_dd_ns", null, (OPL.excludePlaces as readonly string[]).includes(rec.Place))) return;

      const ageGroup = oplAgeGroup(rec.AgeClass ?? "", rec.Age ?? "");
      cleaner.check("row.age_unknown_or_ambiguous_all_ages_only", null, ageGroup === null);
      const bwKg = positiveNumber(rec.BodyweightKg);
      const bwLb = bwKg === null ? null : bwKg * LB_PER_KG;
      const inRange = bwLb !== null && bwLb >= BODYWEIGHT_LB.min && bwLb <= BODYWEIGHT_LB.max;
      cleaner.check("row.bodyweight_missing_or_out_of_range_no_band", null, !inRange);

      const person = `${rec.Name}\u0000${sex}`;
      for (const [metric, col] of liftEntries) {
        const kg = positiveNumber(rec[col]);
        if (cleaner.check("blank.no_successful_best3", metric, kg === null)) continue;
        const obs: Observation = { metric, sex, ageGroup, bodyweightLb: inRange ? bwLb : null, value: kg! * LB_PER_KG, person };
        const key = `${person}\u0000${metric}\u0000${ageGroup ?? ""}`;
        const cur = best.get(key);
        if (!cur || better(obs, cur)) best.set(key, obs);
      }
    },

    finish(meta: BuildMeta): ReferenceTable {
      const rows = buildEmpiricalRows(OPL_SOURCE_ID, best.values());
      return assembleTable({
        tableId: OPL.tableId,
        sourceId: OPL_SOURCE_ID,
        kind: "empirical_quantiles",
        interp: "linear",
        builder: "scripts/reference-data/build.ts --source openpowerlifting",
        builderVersion: OPL_BUILDER_VERSION,
        meta,
        filters: {
          equipment: OPL.equipment,
          events: OPL.events,
          exclude_places: OPL.excludePlaces,
          tested: OPL.tested,
          sexes: OPL.sexes,
          lifts: OPL.lifts,
          age_class_to_group: OPL.ageClassToGroup,
          bodyweight_lb: BODYWEIGHT_LB,
          lb_per_kg: LB_PER_KG,
        },
        cleaning: cleaner.report(),
        tailK: TAIL_K,
        metrics: metricInfo(
          liftEntries.map(([m]) => m),
          () => "Best successful raw competition single (lb), one per lifter per row: their best while in that age group"
        ),
        notes: [
          "Raw powerlifters, not CrossFitters: competitive lifters are much stronger at these three lifts than a typical CrossFit population.",
          "Competition standards: judged squat depth, paused bench press, sumo or conventional deadlift (not recorded).",
          "A meet single after a peak, not a gym 1RM. Tested and untested federations both included.",
        ],
        rows,
      });
    },
  };
}
