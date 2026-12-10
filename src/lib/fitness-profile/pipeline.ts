/**
 * The pipeline shared by the upload and the claim link (phase-3-import-spec.md §6.1):
 *   read file (≤2 MiB, .json) → JSON.parse → envelope unwrap (D9) → layer 1 strict schema → layer 2 library check
 * The review screen and the scorer take it from there. Pure; browser-safe.
 */
import type { FitnessProfile } from "@/lib/contracts/fitness-profile.schema";
import { unwrapEnvelope, type Unwrapped } from "./envelope";
import type { LibraryView } from "./library";
import { checkLayer2, type Layer2Result } from "./semantic";
import { validateLayer1, type SchemaIssue } from "./validate";

export const MAX_FILE_BYTES = 2 * 1024 * 1024;

export type ParsedFile =
  | { ok: true; profile: FitnessProfile; envelope: Unwrapped["envelope"] }
  | { ok: false; stage: "json" | "schema"; issues: SchemaIssue[]; truncated: boolean };

/** Parse an uploaded file's text, or a claimed profile (already an object). Layer 1 only. */
export function parseProfileFile(input: string | unknown): ParsedFile {
  let value: unknown = input;
  if (typeof input === "string") {
    try {
      value = JSON.parse(input.replace(/^﻿/, ""));
    } catch {
      return { ok: false, stage: "json", issues: [], truncated: false };
    }
  }
  const { value: inner, envelope } = unwrapEnvelope(value);
  const l1 = validateLayer1(inner);
  if (!l1.ok) return { ok: false, stage: "schema", issues: l1.issues, truncated: l1.truncated };
  return { ok: true, profile: l1.profile, envelope };
}

/** Upload guard before reading: extension and size. Returns an error sentence or null. */
export function checkUpload(file: { name: string; size: number }): string | null {
  if (!/\.json$/i.test(file.name)) return "Choose the .json file Claude gave you (shredstack-fitness-profile.json).";
  if (file.size > MAX_FILE_BYTES) return "That file is bigger than 2 MB, so it isn't a ShredStack fitness profile.";
  if (file.size === 0) return "That file is empty.";
  return null;
}

export const layer2 = (profile: FitnessProfile, lib: LibraryView): Layer2Result => checkLayer2(profile, lib);
