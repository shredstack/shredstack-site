/**
 * The committed reference-table format (spec §3.2) and the manifest. Every object is strict, so a key the
 * format doesn't know (a name, an athlete id…) fails validation: that's the first half of the leak guard.
 *
 * Convention: `q` holds quantiles of the raw VALUE distribution, ascending ([p, value] with value rising
 * as p rises), whatever the metric's direction. The lookup applies the direction (for times, faster =
 * lower value = higher percentile).
 */
import { z } from "zod";
import { FORMAT, FORMAT_VERSION, MANIFEST_FORMAT } from "./config";

const Slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);
const Sha256 = z.string().regex(/^[0-9a-f]{64}$/);
const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const VersionSchema = z.string().regex(/^\d{4}\.\d{2}(\.\d+)?$/, 'must look like "2026.12" or "2026.12.1"');
export const BwBandSchema = z.string().regex(/^\d{2,3}-\d{2,3}lb$/);
export const SexSchema = z.enum(["female", "male"]);
export type Sex = z.infer<typeof SexSchema>;

export const PointSchema = z.tuple([z.number().gt(0).lt(100), z.number().finite()]);

export const RowSchema = z.strictObject({
  source_id: Slug,
  metric: Slug,
  sex: SexSchema,
  /** A v1 age group key, a merge ("55+", "50+", "35+"), "all", or a published band like "20-29". */
  age_group: z.string().regex(/^(u18|\d{2}-\d{2}|\d{2}\+|all)$/),
  age_min: z.number().int().min(0),
  age_max: z.number().int().max(200),
  bw_band: BwBandSchema.nullable(),
  n: z.number().int().positive(),
  q: z.array(PointSchema).min(2),
});
export type Row = z.infer<typeof RowSchema>;

export const RawFileSchema = z.strictObject({
  file: z.string(),
  sha256: Sha256,
  url: z.string().url(),
  source_version: z.string(),
  fetched: Day,
  obtained: z.string(),
});
export type RawFile = z.infer<typeof RawFileSchema>;

export const CleaningSchema = z.strictObject({
  rule: z.string(),
  metric: Slug.nullable(),
  dropped: z.number().int().min(0),
  /** Values (or rows, for row rules) the rule was applied to. */
  of: z.number().int().min(0),
});
export type Cleaning = z.infer<typeof CleaningSchema>;

export const MetricInfoSchema = z.strictObject({
  /** "mets" (D-176), "bpm" (Phase 5 PR B), "kg" and "cm" (PR C) are additive: FORMAT_VERSION is unchanged and every older table still validates. */
  unit: z.enum(["lb", "s", "reps", "mets", "bpm", "kg", "cm"]),
  direction: z.enum(["higher_is_better", "lower_is_better"]),
  bodyweight: z.boolean(),
  /** What one value is, in plain words. */
  measure: z.string(),
});

export const TableSchema = z.strictObject({
  format: z.literal(FORMAT),
  format_version: z.literal(FORMAT_VERSION),
  table_id: Slug,
  version: VersionSchema,
  source_id: Slug,
  /** empirical_quantiles: computed by us from person-level raw data. published_percentiles: the paper's printed points. */
  kind: z.enum(["empirical_quantiles", "published_percentiles"]),
  /** How the lookup reads between points: value-linear, or linear in probit z against the value (or its log). */
  interp: z.enum(["linear", "z_linear", "z_log"]),
  built: Day,
  builder: z.string(),
  builder_version: z.number().int().positive(),
  raw: z.array(RawFileSchema).min(1),
  filters: z.record(z.string(), z.unknown()),
  cleaning: z.array(CleaningSchema),
  min_n: z.number().int().positive(),
  /** The tail rule's k (empirical tables only). */
  tail_k: z.number().int().positive().nullable(),
  metrics: z.record(Slug, MetricInfoSchema),
  notes: z.array(z.string()),
  rows: z.array(RowSchema).min(1),
});
export type ReferenceTable = z.infer<typeof TableSchema>;

export const ManifestEntrySchema = z.strictObject({
  table_id: Slug,
  version: VersionSchema,
  path: z.string(),
  sha256: Sha256,
  source_id: Slug,
  kind: z.enum(["empirical_quantiles", "published_percentiles"]),
  built: Day,
  metrics: z.array(Slug),
  rows: z.number().int().positive(),
  min_n: z.number().int().positive(),
});
export type ManifestEntry = z.infer<typeof ManifestEntrySchema>;

export const ManifestSchema = z.strictObject({
  format: z.literal(MANIFEST_FORMAT),
  tables: z.array(ManifestEntrySchema),
  /** table_id → newest version. */
  latest: z.record(Slug, VersionSchema),
});
export type Manifest = z.infer<typeof ManifestSchema>;

/** Row keys in their written order: the only keys a row may have. */
export const ROW_KEYS = ["source_id", "metric", "sex", "age_group", "age_min", "age_max", "bw_band", "n", "q"] as const;

/**
 * Deterministic text for a table: the header pretty-printed, then one row per line (diff-friendly).
 * Key order comes from construction (`orderTable`), so the same table always gives the same bytes.
 */
export function serializeTable(table: ReferenceTable): string {
  const t = orderTable(table);
  const { rows, ...head } = t;
  const headJson = JSON.stringify(head, null, 2);
  const rowLines = rows.map((r) => `    ${JSON.stringify(r)}`).join(",\n");
  return `${headJson.slice(0, -2)},\n  "rows": [\n${rowLines}\n  ]\n}\n`;
}

function orderTable(t: ReferenceTable): ReferenceTable {
  return {
    format: t.format,
    format_version: t.format_version,
    table_id: t.table_id,
    version: t.version,
    source_id: t.source_id,
    kind: t.kind,
    interp: t.interp,
    built: t.built,
    builder: t.builder,
    builder_version: t.builder_version,
    raw: t.raw.map((r) => ({ file: r.file, sha256: r.sha256, url: r.url, source_version: r.source_version, fetched: r.fetched, obtained: r.obtained })),
    filters: t.filters,
    cleaning: t.cleaning.map((c) => ({ rule: c.rule, metric: c.metric, dropped: c.dropped, of: c.of })),
    min_n: t.min_n,
    tail_k: t.tail_k,
    metrics: Object.fromEntries(
      Object.keys(t.metrics)
        .sort()
        .map((k) => [k, { unit: t.metrics[k].unit, direction: t.metrics[k].direction, bodyweight: t.metrics[k].bodyweight, measure: t.metrics[k].measure }])
    ),
    notes: t.notes,
    rows: t.rows.map((r) => Object.fromEntries(ROW_KEYS.map((k) => [k, r[k]])) as Row),
  };
}

export function tablePath(sourceId: string, tableId: string, version: string): string {
  return `${sourceId}/${tableId}-${version}.json`;
}

/** "2026-12-11" → "2026.12". */
export function versionFromBuilt(built: string): string {
  return built.slice(0, 7).replace("-", ".");
}
