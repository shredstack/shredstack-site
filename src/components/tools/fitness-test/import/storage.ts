"use client";

/**
 * Imported profiles live in the browser (local-first, spec §6.3, decision D3):
 *   localStorage["ft.profileImport.v1"] = { profile, overrides, athlete, contribution_id?, imported_at, source }
 * If it doesn't fit, workout excerpts are dropped first; if it still doesn't fit, it's kept in memory for
 * this visit only and the page says so.
 */
import type { FitnessProfile } from "@/lib/contracts/fitness-profile.schema";
import { parseProfileFile } from "@/lib/fitness-profile/pipeline";
import type { AthleteAnswers, Overrides } from "@/lib/fitness-profile/score";

export const IMPORT_KEY = "ft.profileImport.v1";

export interface StoredImport {
  profile: FitnessProfile;
  overrides: Overrides;
  athlete: AthleteAnswers;
  contribution_id?: string;
  /** Whether community sharing is on for this import. */
  contribute: boolean;
  imported_at: string;
  source: "upload" | "link";
}

export type SaveOutcome = "saved" | "saved_without_excerpts" | "memory_only";

let memory: StoredImport | null = null;

function trySet(value: StoredImport): boolean {
  try {
    window.localStorage.setItem(IMPORT_KEY, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function saveImport(value: StoredImport): SaveOutcome {
  memory = value;
  if (trySet(value)) return "saved";
  const slim: StoredImport = {
    ...value,
    profile: { ...value.profile, movements: value.profile.movements.map((m) => ({ ...m, exposures: m.exposures.map((e) => ({ ...e, workout_excerpt: "" })) })) },
  };
  if (trySet(slim)) return "saved_without_excerpts";
  try {
    window.localStorage.removeItem(IMPORT_KEY);
  } catch {
    // ignore
  }
  return "memory_only";
}

/** The stored import, re-validated (a hand-edited or stale entry is ignored). */
export function loadImport(): StoredImport | null {
  if (memory) return memory;
  try {
    const raw = window.localStorage.getItem(IMPORT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredImport;
    const check = parseProfileFile(parsed?.profile);
    if (!check.ok || !parsed.athlete || typeof parsed.overrides !== "object") return null;
    return { ...parsed, profile: check.profile, contribute: Boolean(parsed.contribute) };
  } catch {
    return null;
  }
}

export function clearImport() {
  memory = null;
  try {
    window.localStorage.removeItem(IMPORT_KEY);
  } catch {
    // ignore
  }
}

export function newContributionId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Local calendar date, YYYY-MM-DD: the scorer's asOf. */
export function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
