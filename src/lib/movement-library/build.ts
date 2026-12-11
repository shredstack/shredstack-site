/**
 * Builds everything the movement library publishes (spec §5): the versioned bundle, its checksum,
 * latest.json, and the two JSON Schemas generated from Zod. Pure: returns file contents keyed by
 * repo-relative path; scripts/build-movement-library.ts writes or checks them.
 */
import { createHash } from "node:crypto";
import { z } from "zod";
import { LIBRARY_CONFIG } from "@/data/movement-library/library.config";
import { PROFILE_SCHEMAS, type FitnessProfileSchemaVersion } from "../contracts/fitness-profile.schema";
import { buildIndexes } from "./indexes";
import type { Library } from "./load";
import { NORMALIZATION_DESCRIPTION, NORMALIZATION_STEPS } from "./normalize";
import { BundleSchema, type Bundle } from "./schema";

export type BuildConfig = Pick<
  typeof LIBRARY_CONFIG,
  "library" | "version" | "schema_version" | "generated_at" | "fitness_profile_schema_version" | "base_url"
>;

export const DATA_DIR = "public/data/movement-library";
export const SCHEMA_DIR = "public/schemas";

export const paths = (config: BuildConfig) => ({
  bundle: `${DATA_DIR}/${config.version}.json`,
  checksum: `${DATA_DIR}/${config.version}.sha256`,
  latest: `${DATA_DIR}/latest.json`,
  librarySchema: `${SCHEMA_DIR}/movement-library-${config.version}.json`,
  profileSchema: profileSchemaPath(config.fitness_profile_schema_version),
});

/** Where a fitness-profile contract version's JSON Schema is published. */
export const profileSchemaPath = (version: string) => `${SCHEMA_DIR}/fitness-profile-${version}.json`;

/** URL path a repo file under public/ is served at. */
export const publicUrl = (config: BuildConfig, repoPath: string) => `${config.base_url}${repoPath.replace(/^public/, "")}`;

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    return Object.fromEntries(
      Object.keys(obj)
        .sort()
        .filter((k) => obj[k] !== undefined)
        .map((k) => [k, sortKeys(obj[k])])
    );
  }
  return value;
}

/** Deterministic JSON: sorted keys, 2-space indent, trailing newline. */
export function stableStringify(value: unknown): string {
  return `${JSON.stringify(sortKeys(value), null, 2)}\n`;
}

export const sha256 = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");

export function buildBundle(library: Library, config: BuildConfig): Bundle {
  const { indexes, conflicts } = buildIndexes(library);
  if (conflicts.length) throw new Error(`Alias conflicts:\n  - ${conflicts.join("\n  - ")}`);
  const bundle: Bundle = {
    library: config.library,
    version: config.version,
    schema_version: config.schema_version,
    generated_at: config.generated_at,
    contracts: { fitness_profile: config.fitness_profile_schema_version },
    normalization: { description: NORMALIZATION_DESCRIPTION, steps: [...NORMALIZATION_STEPS] },
    movements: library.movements.filter((m) => m.status === "published"),
    tables: library.tables,
    indexes,
  };
  return BundleSchema.parse(bundle);
}

function jsonSchema(schema: z.ZodType, id: string, title: string): Record<string, unknown> {
  const generated = z.toJSONSchema(schema, { target: "draft-2020-12" }) as Record<string, unknown>;
  return { ...generated, $id: id, title };
}

export function buildArtifacts(library: Library, config: BuildConfig): Record<string, string> {
  const p = paths(config);
  const bundleText = stableStringify(buildBundle(library, config));
  const digest = sha256(bundleText);
  return {
    [p.bundle]: bundleText,
    // sha256sum format, so `shasum -a 256 -c 2026.12.sha256` works in that folder.
    [p.checksum]: `${digest}  ${config.version}.json\n`,
    [p.latest]: stableStringify({
      version: config.version,
      url: publicUrl(config, p.bundle),
      sha256: digest,
      schema_url: publicUrl(config, p.librarySchema),
      fitness_profile_schema_url: publicUrl(config, p.profileSchema),
    }),
    [p.librarySchema]: stableStringify(
      jsonSchema(BundleSchema, publicUrl(config, p.librarySchema), `ShredStack Movement Library ${config.version}`)
    ),
    // Every contract version, not only the one this library pairs with: the older files are immutable,
    // so rebuilding them from Zod on every run catches any edit to an older version's shape (D-145).
    ...Object.fromEntries(
      (Object.keys(PROFILE_SCHEMAS) as FitnessProfileSchemaVersion[]).map((version) => {
        const file = profileSchemaPath(version);
        return [file, stableStringify(jsonSchema(PROFILE_SCHEMAS[version], publicUrl(config, file), `ShredStack fitness profile ${version}`))];
      })
    ),
  };
}

/** Files that are immutable once published (everything but latest.json). */
export const isVersionedFile = (repoPath: string) => !repoPath.endsWith("/latest.json");
