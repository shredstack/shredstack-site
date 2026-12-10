/**
 * Turns person-level observations into the committed empirical rows (spec §3.2, §4). Pure and
 * deterministic: the output depends only on the set of observations, not their order.
 *
 *   - one value per person per bucket (their best; ties broken by bodyweight so the choice is stable);
 *   - an age-group row when it has ≥ MIN_N people, else the first AGE_MERGES entry that reaches MIN_N;
 *   - an all-ages row;
 *   - for bodyweight metrics, a 10-lb band row under each age row and the all-ages row when the band
 *     has ≥ MIN_N people (a person sits in the band of their best result);
 *   - each row stores QUANTILE_GRID points that pass the tail rule.
 */
import {
  AGE_GROUPS,
  AGE_MERGES,
  ALL_AGES,
  BODYWEIGHT_LB,
  BW_BAND_LB,
  METRICS,
  MIN_N,
  QUANTILE_GRID,
  TAIL_K,
  VALUE_DECIMALS,
  type AgeGroup,
  type MetricSlug,
} from "./config";
import type { Row, Sex } from "./format";

export interface Observation {
  metric: MetricSlug;
  sex: Sex;
  /** null: age unknown or ambiguous; counts in the all-ages rows only. */
  ageGroup: AgeGroup | null;
  /** null: unknown or outside BODYWEIGHT_LB; counts in rows without a band only. */
  bodyweightLb: number | null;
  value: number;
  /** Dedupe key, held in memory only. Never written. */
  person: string;
}

/** Hyndman–Fan type 7 (R's and numpy's default) on ascending values; p in [0, 100]. */
export function quantile7(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) throw new Error("quantile of an empty list");
  const h = (sorted.length - 1) * (p / 100);
  const lo = Math.floor(h);
  const hi = Math.ceil(h);
  return sorted[lo] + (h - lo) * (sorted[hi] - sorted[lo]);
}

/** The grid points a bucket of n people may store (tail rule). */
export function storedGrid(n: number): number[] {
  return QUANTILE_GRID.filter((p) => (n * Math.min(p, 100 - p)) / 100 >= TAIL_K);
}

export function roundValue(v: number): number {
  const f = 10 ** VALUE_DECIMALS;
  return Math.round(v * f) / f;
}

/** "150-159lb", or null outside BODYWEIGHT_LB. */
export function bwBand(lb: number | null | undefined): string | null {
  if (lb == null || !Number.isFinite(lb) || lb < BODYWEIGHT_LB.min || lb > BODYWEIGHT_LB.max) return null;
  const lo = Math.floor(lb / BW_BAND_LB) * BW_BAND_LB;
  return `${lo}-${lo + BW_BAND_LB - 1}lb`;
}

export function ageGroupOf(age: number): AgeGroup | null {
  if (!Number.isFinite(age)) return null;
  const a = Math.floor(age);
  return AGE_GROUPS.find((g) => a >= g.min && a <= g.max)?.key ?? null;
}

interface AgeRowDef {
  label: string;
  min: number;
  max: number;
  groups: ReadonlySet<AgeGroup> | null; // null = all ages (including unknown)
}

const GROUP_DEFS: AgeRowDef[] = AGE_GROUPS.map((g) => ({ label: g.key, min: g.min, max: g.max, groups: new Set([g.key]) }));
const MERGE_DEFS: AgeRowDef[] = AGE_MERGES.map((m) => {
  const defs = AGE_GROUPS.filter((g) => m.groups.includes(g.key));
  return { label: m.key, min: Math.min(...defs.map((d) => d.min)), max: Math.max(...defs.map((d) => d.max)), groups: new Set(m.groups) };
});
const ALL_DEF: AgeRowDef = { label: ALL_AGES, min: AGE_GROUPS[0].min, max: AGE_GROUPS[AGE_GROUPS.length - 1].max, groups: null };
/** Groups that never merge (spec §4). */
const NEVER_MERGE: ReadonlySet<string> = new Set(["u18", "18-34"]);

function better(metric: MetricSlug, a: Observation, b: Observation): boolean {
  if (a.value !== b.value) return METRICS[metric].direction === "higher_is_better" ? a.value > b.value : a.value < b.value;
  // Stable tie-break: the lighter bodyweight, unknown last.
  const aw = a.bodyweightLb ?? Infinity;
  const bw = b.bodyweightLb ?? Infinity;
  return aw < bw;
}

/** Each person's best observation among `obs`. */
function bestPerPerson(metric: MetricSlug, obs: Iterable<Observation>): Observation[] {
  const best = new Map<string, Observation>();
  for (const o of obs) {
    const cur = best.get(o.person);
    if (!cur || better(metric, o, cur)) best.set(o.person, o);
  }
  return [...best.values()];
}

function makeRow(sourceId: string, metric: MetricSlug, sex: Sex, def: AgeRowDef, band: string | null, people: Observation[]): Row {
  const values = people.map((p) => p.value).sort((a, b) => a - b);
  return {
    source_id: sourceId,
    metric,
    sex,
    age_group: def.label,
    age_min: def.min,
    age_max: def.max,
    bw_band: band,
    n: values.length,
    q: storedGrid(values.length).map((p) => [p, roundValue(quantile7(values, p))] as [number, number]),
  };
}

function bandLow(band: string | null): number {
  return band === null ? -1 : Number(band.split("-")[0]);
}

export function compareRows(a: Row, b: Row): number {
  return (
    (a.metric < b.metric ? -1 : a.metric > b.metric ? 1 : 0) ||
    (a.sex < b.sex ? -1 : a.sex > b.sex ? 1 : 0) ||
    a.age_min - b.age_min ||
    a.age_max - b.age_max ||
    bandLow(a.bw_band) - bandLow(b.bw_band)
  );
}

/** All empirical rows for one source. */
export function buildEmpiricalRows(sourceId: string, observations: Iterable<Observation>): Row[] {
  const byKey = new Map<string, Observation[]>();
  for (const o of observations) {
    const k = `${o.metric}\u0000${o.sex}`;
    let list = byKey.get(k);
    if (!list) byKey.set(k, (list = []));
    list.push(o);
  }

  const rows: Row[] = [];
  for (const list of byKey.values()) {
    const { metric, sex } = list[0];
    const people = (def: AgeRowDef) => bestPerPerson(metric, def.groups === null ? list : list.filter((o) => o.ageGroup !== null && def.groups!.has(o.ageGroup)));

    const written: { def: AgeRowDef; people: Observation[] }[] = [];
    const usedMerges = new Set<string>();
    for (const def of GROUP_DEFS) {
      const ppl = people(def);
      if (ppl.length >= MIN_N) {
        written.push({ def, people: ppl });
        continue;
      }
      if (ppl.length === 0 || NEVER_MERGE.has(def.label)) continue;
      for (const m of MERGE_DEFS) {
        if (!m.groups!.has(def.label as AgeGroup)) continue;
        if (usedMerges.has(m.label)) break;
        const mp = people(m);
        if (mp.length >= MIN_N) {
          usedMerges.add(m.label);
          written.push({ def: m, people: mp });
          break;
        }
      }
    }
    const all = people(ALL_DEF);
    if (all.length >= MIN_N) written.push({ def: ALL_DEF, people: all });

    for (const { def, people: ppl } of written) {
      rows.push(makeRow(sourceId, metric, sex, def, null, ppl));
      if (!METRICS[metric].bodyweight) continue;
      const bands = new Map<string, Observation[]>();
      for (const p of ppl) {
        const b = bwBand(p.bodyweightLb);
        if (!b) continue;
        let l = bands.get(b);
        if (!l) bands.set(b, (l = []));
        l.push(p);
      }
      for (const [b, l] of bands) if (l.length >= MIN_N) rows.push(makeRow(sourceId, metric, sex, def, b, l));
    }
  }
  return rows.sort(compareRows);
}
