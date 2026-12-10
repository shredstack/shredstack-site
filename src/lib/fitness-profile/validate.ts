/**
 * Validation for imported fitness profiles (phase-3-import-spec.md §6.1, decision D8).
 *
 * Layer 1 (this file, strict): the contract's Zod schema. Any violation rejects the file.
 * Layer 2 (semantic.ts): references checked against the bundled movement library; misses are listed
 * as "Couldn't use" and excluded from scoring, never a rejection.
 *
 * Pure: safe in the browser and on the server.
 */
import type { z } from "zod";
import { FitnessProfileSchema, type FitnessProfile } from "@/lib/contracts/fitness-profile.schema";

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

/** Layer 1: the strict contract. */
export function validateLayer1(value: unknown): Layer1Result {
  const result = FitnessProfileSchema.safeParse(value);
  if (result.success) return { ok: true, profile: result.data };
  return { ok: false, ...formatIssues(result.error.issues) };
}
