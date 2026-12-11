/**
 * Validation for imported fitness profiles (phase-3-import-spec.md §6.1, decision D8).
 *
 * Layer 1 (this file, strict): the contract's Zod schema for the file's own schema_version (1.0, 1.1 or 1.2,
 * D-145). Any violation rejects the file; so does a version ShredStack doesn't read.
 * Layer 2 (semantic.ts): references checked against the bundled movement library; misses are listed
 * as "Couldn't use" and excluded from scoring, never a rejection.
 *
 * Pure: safe in the browser and on the server.
 */
import type { z } from "zod";
import { FITNESS_PROFILE_SCHEMA_VERSIONS, PROFILE_SCHEMAS, type FitnessProfile, type FitnessProfileSchemaVersion } from "@/lib/contracts/fitness-profile.schema";

export const MAX_ISSUES = 50;

export interface SchemaIssue {
  /** Dot-joined Zod path, array indices as numbers: "movements.0.exposures.3.confidence". */
  path: string;
  code: string;
  message: string;
}

export type Layer1Result = { ok: true; profile: FitnessProfile } | { ok: false; issues: SchemaIssue[]; truncated: boolean };

export function formatIssues(issues: readonly z.core.$ZodIssue[], max = MAX_ISSUES): { issues: SchemaIssue[]; truncated: boolean } {
  const all = issues.map((i) => ({ path: i.path.map(String).join("."), code: i.code, message: i.message }));
  return { issues: all.slice(0, max), truncated: all.length > max };
}

const isVersion = (v: unknown): v is FitnessProfileSchemaVersion => (FITNESS_PROFILE_SCHEMA_VERSIONS as readonly unknown[]).includes(v);

/** The one issue for a schema_version ShredStack doesn't read (its shape is unknown, so nothing else is checked). */
export const unsupportedVersionIssue = (): SchemaIssue => ({
  path: "schema_version",
  code: "invalid_value",
  message: `Invalid option: expected one of ${FITNESS_PROFILE_SCHEMA_VERSIONS.map((v) => `"${v}"`).join("|")}`,
});

/** Layer 1: the strict contract for the file's schema_version. A non-object goes to the 1.0 schema, as before. */
export function validateLayer1(value: unknown): Layer1Result {
  const object = typeof value === "object" && value !== null && !Array.isArray(value);
  const version = object ? (value as Record<string, unknown>).schema_version : undefined;
  if (object && "schema_version" in value && !isVersion(version)) return { ok: false, issues: [unsupportedVersionIssue()], truncated: false };
  const result = PROFILE_SCHEMAS[isVersion(version) ? version : "1.0"].safeParse(value);
  if (result.success) return { ok: true, profile: result.data };
  return { ok: false, ...formatIssues(result.error.issues) };
}
