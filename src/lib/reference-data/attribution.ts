/**
 * The "Data sources & licenses" rows (design spec §13.1): the sources registry joined with the manifest,
 * so build dates and table versions are never typed by hand. Pure; the methodology page renders it.
 */
import manifestJson from "../../../public/data/reference/manifest.json";
import { REFERENCE_SOURCES, type ReferenceSource } from "@/data/reference-data/sources";
import { NOT_FOR_FITNESS_TABLES } from "./config";
import type { Manifest } from "./format";

export const BUNDLED_MANIFEST = manifestJson as Manifest;

/** The latest version of every table the fitness model can read: the manifest without `NOT_FOR_FITNESS_TABLES`. Recorded in the goldens. */
export function fitnessTableVersions(manifest: Manifest = BUNDLED_MANIFEST): Record<string, string> {
  return Object.fromEntries(Object.entries(manifest.latest).filter(([id]) => !NOT_FOR_FITNESS_TABLES.includes(id)));
}

export interface DataSourceRow {
  source: ReferenceSource;
  /** Newest version of each table built from this source; empty = not built yet. */
  tables: { table_id: string; version: string; built: string; metrics: string[]; rows: number }[];
  anchor: string;
}

export const sourceAnchor = (sourceId: string) => `source-${sourceId}`;

export function dataSourceRows(sources: readonly ReferenceSource[] = REFERENCE_SOURCES, manifest: Manifest = BUNDLED_MANIFEST): DataSourceRow[] {
  return sources.map((source) => ({
    source,
    anchor: sourceAnchor(source.source_id),
    tables: manifest.tables
      .filter((t) => t.source_id === source.source_id && manifest.latest[t.table_id] === t.version)
      .map((t) => ({ table_id: t.table_id, version: t.version, built: t.built, metrics: t.metrics, rows: t.rows })),
  }));
}
