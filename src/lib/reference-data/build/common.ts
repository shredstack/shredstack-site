/** Shared pieces of the per-source builders (spec §5, §7). Pure: no I/O, no clock. */
import { FORMAT, FORMAT_VERSION, MAX_VALUE_RULE_DROP_SHARE, METRICS, MIN_N, type MetricSlug } from "../config";
import type { Cleaning, RawFile, ReferenceTable, Row } from "../format";

/** What the CLI hands every builder: nothing here may come from the clock. */
export interface BuildMeta {
  built: string;
  version: string;
  raw: RawFile[];
}

export class BuildError extends Error {}

/**
 * Counts each cleaning rule. `of` is how many rows/values the rule looked at.
 *   row.*    drops (or narrows) a whole raw row: no sex, wrong equipment… Counted, not capped.
 *   value.*  drops one metric's value as implausible: capped at MAX_VALUE_RULE_DROP_SHARE of that metric,
 *            because a rule dropping more than that is a sign the rule or the parsing is wrong.
 *   blank.*  the value simply isn't there. Counted, not capped.
 */
export class Cleaner {
  private counts = new Map<string, { rule: string; metric: MetricSlug | null; dropped: number; of: number }>();

  private entry(rule: string, metric: MetricSlug | null) {
    const k = `${rule}\u0000${metric ?? ""}`;
    let e = this.counts.get(k);
    if (!e) this.counts.set(k, (e = { rule, metric, dropped: 0, of: 0 }));
    return e;
  }

  /** Record that `rule` looked at one row/value; returns `drop` so it can be used inline. */
  check(rule: string, metric: MetricSlug | null, drop: boolean): boolean {
    const e = this.entry(rule, metric);
    e.of++;
    if (drop) e.dropped++;
    return drop;
  }

  report(): Cleaning[] {
    const out = [...this.counts.values()].map((e) => ({ rule: e.rule, metric: e.metric, dropped: e.dropped, of: e.of }));
    out.sort((a, b) => (a.rule < b.rule ? -1 : a.rule > b.rule ? 1 : 0) || ((a.metric ?? "") < (b.metric ?? "") ? -1 : (a.metric ?? "") > (b.metric ?? "") ? 1 : 0));
    for (const c of out) {
      if (c.rule.startsWith("value.") && c.of > 0 && c.dropped / c.of > MAX_VALUE_RULE_DROP_SHARE)
        throw new BuildError(
          `Cleaning rule "${c.rule}" dropped ${c.dropped} of ${c.of} ${c.metric} values (${((100 * c.dropped) / c.of).toFixed(1)}%), over the ${MAX_VALUE_RULE_DROP_SHARE * 100}% limit. Check the rule or the parsing.`
        );
    }
    return out;
  }
}

export function metricInfo(slugs: Iterable<MetricSlug>, measure: (slug: MetricSlug) => string): ReferenceTable["metrics"] {
  const out: ReferenceTable["metrics"] = {};
  for (const s of [...new Set(slugs)].sort()) out[s] = { ...METRICS[s], measure: measure(s) };
  return out;
}

export function assembleTable(args: {
  tableId: string;
  sourceId: string;
  kind: ReferenceTable["kind"];
  interp: ReferenceTable["interp"];
  builder: string;
  builderVersion: number;
  meta: BuildMeta;
  filters: Record<string, unknown>;
  cleaning: Cleaning[];
  tailK: number | null;
  metrics: ReferenceTable["metrics"];
  notes: string[];
  rows: Row[];
}): ReferenceTable {
  if (args.rows.length === 0) throw new BuildError(`${args.tableId}: no bucket reached n = ${MIN_N}; nothing to write.`);
  return {
    format: FORMAT,
    format_version: FORMAT_VERSION,
    table_id: args.tableId,
    version: args.meta.version,
    source_id: args.sourceId,
    kind: args.kind,
    interp: args.interp,
    built: args.meta.built,
    builder: args.builder,
    builder_version: args.builderVersion,
    raw: args.meta.raw,
    filters: args.filters,
    cleaning: args.cleaning,
    min_n: MIN_N,
    tail_k: args.tailK,
    metrics: args.metrics,
    notes: args.notes,
    rows: args.rows,
  };
}

/** A positive finite number, or null for blank / non-numeric / ≤ 0 (OPL docs: negative = failed). */
export function positiveNumber(s: string | undefined): number | null {
  if (s === undefined || s.trim() === "") return null;
  const v = Number(s);
  return Number.isFinite(v) && v > 0 ? v : null;
}
