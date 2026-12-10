"use client";

/**
 * The browser side of Phase 2c (docs/how-fit-are-you/data-and-privacy.md): reads and writes ft.athlete.v1
 * and ft.selfReport.v1, runs the one-time migration of the older stores, and talks to the three
 * /api/fitness-profile/athlete* endpoints. Nothing is sent unless `canSave()` (a current "yes" from someone
 * 13 or older); a "No" sends nothing at all.
 */
import { useCallback, useEffect, useState } from "react";
import {
  ATHLETE_KEY,
  SELF_REPORT_KEY,
  athleteBody,
  canSave,
  migrateLocal,
  parseAthleteStore,
  parseSelfReport,
  type AthleteStore,
  type ImportLocal,
  type SelfReport,
  type V1Local,
} from "@/lib/fitness-profile/athlete";
import type { SourceBody } from "@/lib/fitness-profile/athlete/handlers";
import { IMPORT_KEY } from "./import/storage";

const V1_KEY = "shredstack:fitness-test:v1";

function read(key: string): unknown {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private mode or full storage: this visit still works.
  }
}

export function newUuid(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  // RFC 4122 v4 fallback for browsers without randomUUID (e.g. iOS Safari before 15.4).
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/**
 * The athlete store, migrating the older stores on first load (local.ts `migrateLocal`): v1's `anonId` is
 * rewritten to the athlete id, and the import store's `contribution_id` is retired.
 */
export function loadAthlete(): AthleteStore {
  const v1 = read(V1_KEY) as (V1Local & Record<string, unknown>) | null;
  const importStore = read(IMPORT_KEY) as (ImportLocal & Record<string, unknown>) | null;
  const m = migrateLocal({ athlete: parseAthleteStore(read(ATHLETE_KEY)), v1, importStore, newId: newUuid, nowIso: new Date().toISOString() });
  if (m.changed) write(ATHLETE_KEY, m.athlete);
  if (v1 && typeof v1 === "object" && v1.anonId !== m.v1AnonId) write(V1_KEY, { ...v1, anonId: m.v1AnonId });
  if (importStore && typeof importStore === "object" && m.dropContributionId) {
    const rest = { ...importStore };
    delete rest.contribution_id;
    write(IMPORT_KEY, rest);
  }
  return m.athlete;
}

export function saveAthleteLocal(a: AthleteStore) {
  write(ATHLETE_KEY, { ...a, updated_at: new Date().toISOString() });
}

export function loadSelfReport(): SelfReport | null {
  return parseSelfReport(read(SELF_REPORT_KEY));
}

export function saveSelfReport(s: SelfReport) {
  write(SELF_REPORT_KEY, { ...s, updated_at: new Date().toISOString() });
}

async function send(method: "POST" | "DELETE", url: string, body: unknown): Promise<boolean> {
  try {
    const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), keepalive: method === "DELETE" });
    return res.ok;
  } catch {
    return false;
  }
}

export type SaveOutcome = { status: "skipped" } | { status: "saved"; retiredCleared: boolean } | { status: "error" };

/**
 * Save "About you" and then each source, only when this browser may save. Afterwards, any retired id's server
 * copy is deleted (D-069). The ids go in the body, never the URL.
 */
export async function saveRemote(a: AthleteStore, sources: SourceBody[]): Promise<SaveOutcome> {
  if (!canSave(a.consent, a.about)) return { status: "skipped" };
  if (!(await send("POST", "/api/fitness-profile/athlete", athleteBody(a)))) return { status: "error" };
  for (const s of sources) if (!(await send("POST", "/api/fitness-profile/athlete/source", s))) return { status: "error" };
  let retiredCleared = false;
  if (a.retired_ids.length) {
    const results = await Promise.all(a.retired_ids.map((id) => send("DELETE", "/api/fitness-profile/athlete", { athlete_id: id })));
    retiredCleared = results.every(Boolean);
  }
  return { status: "saved", retiredCleared };
}

/** Delete everything kept for this browser's id (and any retired id): every path, including v1's rows. */
export async function deleteRemote(a: AthleteStore): Promise<boolean> {
  const results = await Promise.all([a.athlete_id, ...a.retired_ids].map((id) => send("DELETE", "/api/fitness-profile/athlete", { athlete_id: id })));
  return results.every(Boolean);
}

/** The athlete store for a page: loaded (and migrated) after mount; every update is written back. */
export function useAthlete(): [AthleteStore | null, (fn: (a: AthleteStore) => AthleteStore) => void] {
  const [athlete, setAthlete] = useState<AthleteStore | null>(null);
  useEffect(() => setAthlete(loadAthlete()), []);
  const update = useCallback((fn: (a: AthleteStore) => AthleteStore) => {
    setAthlete((a) => {
      if (!a) return a;
      const next = fn(a);
      saveAthleteLocal(next);
      return next;
    });
  }, []);
  return [athlete, update];
}
