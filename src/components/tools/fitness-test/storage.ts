"use client";

import type { TestId } from "@/lib/fitness-test/config";
import type { AthleteProfile, TestInput } from "@/lib/fitness-test/scoring";

/**
 * Everything the scorer remembers lives in this one localStorage entry. Anonymous athletes'
 * results leave the browser only after a "Yes" on the consent card (D-055), which lives in
 * ft.athlete.v1 with the athlete id this state's `anonId` mirrors (D-056, athlete-client.ts).
 */
const KEY = "shredstack:fitness-test:v1";
/** Set by ?analytics=off (see SiteAnalytics.tsx); while set, no funnel counts are sent. */
const ANALYTICS_OPT_OUT_KEY = "shredstack_exclude_analytics";

export type Division = "rx" | "scaled" | "masters";
export type Units = "lb" | "kg";

export interface StoredProfile extends AthleteProfile {
  division: Division;
}

export interface StoredEntry {
  input: TestInput;
  /** ISO timestamp; the newest copy wins when merging with the server. */
  savedAt: string;
}

export interface StoredState {
  v: 1;
  anonId: string;
  units: Units;
  profile?: StoredProfile;
  contribute: boolean;
  /** The consent answer (its `decided_at`) last applied to `contribute`: a new "Yes" turns sharing on once. */
  consentAt?: string;
  /**
   * Shared under the old pre-ticked box (D-003) and not yet re-confirmed: a "No" on the consent card deletes
   * those rows (D-070). Set once, on the first load after Phase 2c.
   */
  legacyShared?: boolean;
  showEstimate: boolean;
  retestMonths: number;
  /** Results per event slug, per test. */
  events: Record<string, Partial<Record<TestId, StoredEntry>>>;
}

function newId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  // RFC 4122 v4 fallback for browsers without randomUUID (e.g. iOS Safari before 15.4).
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export function freshState(): StoredState {
  // Nothing is shared until the consent card's "Yes" (D-055; it replaced the pre-ticked box of D-003).
  return { v: 1, anonId: newId(), units: "lb", contribute: false, showEstimate: false, retestMonths: 3, events: {} };
}

export function loadState(): StoredState {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return freshState();
    const parsed = JSON.parse(raw) as StoredState;
    if (parsed?.v !== 1 || typeof parsed.anonId !== "string") return freshState();
    return { ...freshState(), ...parsed, events: parsed.events ?? {} };
  } catch {
    return freshState();
  }
}

export function saveState(state: StoredState) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Private mode or full storage: the app still works for this visit.
  }
}

export function clearState() {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}

/** Fire-and-forget first-party funnel count; skipped when analytics are opted out. */
export function countMetric(event: string) {
  try {
    if (window.localStorage.getItem(ANALYTICS_OPT_OUT_KEY) === "1") return;
    if (process.env.NODE_ENV !== "production") return;
  } catch {
    // ignore
  }
  fetch("/api/fitness-test/metric", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ event }),
    keepalive: true,
  }).catch(() => {});
}

export function downloadFile(name: string, type: string, content: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
