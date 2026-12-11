"use client";

/**
 * The browser side of "Health and habits" (Phase 5 PR B): reads and writes `ft.health.v1`, and talks to
 * /api/fitness-profile/health only when saving is switched on and `canSaveHealth()` (a current yes to the main card
 * and a current yes to the health card, D-167). Nothing is sent before that yes. The athlete id travels in the
 * `x-ft-anon` header, never the body or the URL. Never read by the community build, analytics or the funnel counters.
 */
import { useCallback, useEffect, useState } from "react";
import { HEALTH_KEY, emptyHealthStore, parseHealthStore, type HealthAnswers, type HealthStore } from "@/lib/fitness-profile/health";
import { ACCOUNT_ANON_HEADER } from "@/lib/fitness-profile/account/route-core";
import type { HealthBody } from "@/lib/fitness-profile/health/handlers";
import { read, write } from "../athlete-client";

export const HEALTH_URL = "/api/fitness-profile/health";

export function loadHealth(): HealthStore {
  return parseHealthStore(read(HEALTH_KEY)) ?? emptyHealthStore(new Date().toISOString());
}

export function saveHealthLocal(h: HealthStore) {
  write(HEALTH_KEY, { ...h, updated_at: new Date().toISOString() });
}

/** Clearing works on its own: no network, no consent needed. */
export function clearHealthLocal() {
  try {
    window.localStorage.removeItem(HEALTH_KEY);
  } catch {
    // Private mode: nothing was stored.
  }
}

export const healthBody = (h: HealthStore): HealthBody => ({
  health_consent: { save: "yes", version: h.consent.version ?? "" },
  model_opt_in: h.consent.model_opt_in,
  answers: h.answers as HealthAnswers,
});

async function call(method: "POST" | "DELETE", athleteId: string, body?: unknown): Promise<{ ok: boolean; code: string | null }> {
  try {
    const res = await fetch(HEALTH_URL, {
      method,
      headers: { "Content-Type": "application/json", [ACCOUNT_ANON_HEADER]: athleteId },
      body: body === undefined ? undefined : JSON.stringify(body),
      keepalive: method === "DELETE",
    });
    if (res.ok) return { ok: true, code: null };
    const err = (await res.json().catch(() => null)) as { error?: { code?: unknown } } | null;
    return { ok: false, code: typeof err?.error?.code === "string" ? err.error.code : null };
  } catch {
    return { ok: false, code: "network" };
  }
}

/** Callers check `canSaveHealth()` first. */
export const saveHealthRemote = (athleteId: string, h: HealthStore) => call("POST", athleteId, healthBody(h));
export const deleteHealthRemote = async (athleteId: string) => (await call("DELETE", athleteId)).ok;

/** The health store for a page: loaded after mount; every update is written back. */
export function useHealth(): [HealthStore | null, (fn: (h: HealthStore) => HealthStore) => void, () => void] {
  const [health, setHealth] = useState<HealthStore | null>(null);
  useEffect(() => setHealth(loadHealth()), []);
  const update = useCallback((fn: (h: HealthStore) => HealthStore) => {
    setHealth((h) => {
      if (!h) return h;
      const next = fn(h);
      saveHealthLocal(next);
      return next;
    });
  }, []);
  const clear = useCallback(() => {
    clearHealthLocal();
    setHealth(emptyHealthStore(new Date().toISOString()));
  }, []);
  return [health, update, clear];
}
