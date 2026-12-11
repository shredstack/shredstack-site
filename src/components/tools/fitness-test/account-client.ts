"use client";

/**
 * The browser side of accounts (docs/how-fit-are-you/plans/accounts.md): the account endpoints, the existing
 * magic-link sign-in, and writing a restored profile into the local stores. Every request goes to ShredStack's
 * own endpoints. The athlete id travels in the `x-ft-anon` header only where the endpoint needs it (status, link,
 * unlink); a restore sends nothing but the session cookie. No request carries an email except the sign-in form's.
 */
import {
  AccountStatusSchema,
  athleteFromRestore,
  healthFromRestore,
  hasLocalData,
  linkBody,
  RestoreResponseSchema,
  selfReportFromRestore,
  type AccountStatus,
  type RestoredAthlete,
} from "@/lib/fitness-profile/account/link";
import { ATHLETE_KEY, SELF_REPORT_KEY, type AthleteStore } from "@/lib/fitness-profile/athlete";
import { HEALTH_KEY, parseHealthStore } from "@/lib/fitness-profile/health";
import { QUESTIONNAIRE_KEY } from "@/lib/fitness-profile/questionnaire/flow";
import { FITNESS_TEST_PATH, isSafeRedirect } from "@/lib/safe-redirect";
import { deleteRemote, loadSelfReport, read, V1_KEY, write } from "./athlete-client";
import { IMPORT_KEY } from "./import/storage";

const ANON = "x-ft-anon";

async function json(res: Response): Promise<unknown> {
  return res.json().catch(() => null);
}

/**
 * The account's link as seen from this browser, or null when ShredStack couldn't be reached. `athleteId` is sent
 * only when the browser has said yes to saving (only a saved athlete can be linked): before a yes, nothing about
 * the athlete leaves the browser (D-055), and the request carries only the session cookie, if any.
 */
export async function fetchAccountStatus(athleteId: string | null): Promise<AccountStatus | null> {
  try {
    const res = await fetch("/api/fitness-profile/account", { headers: athleteId ? { [ANON]: athleteId } : {}, cache: "no-store" });
    if (!res.ok) return null;
    const p = AccountStatusSchema.safeParse(await json(res));
    return p.success ? p.data : null;
  } catch {
    return null;
  }
}

/** The signed-in email, for "Signed in as …" (the user's own session response; never sent anywhere else). */
export async function fetchSessionEmail(): Promise<string | null> {
  try {
    const res = await fetch("/api/smart-cfd/auth/session", { cache: "no-store" });
    if (!res.ok) return null;
    const data = (await json(res)) as { authenticated?: unknown; email?: unknown } | null;
    return data?.authenticated === true && typeof data.email === "string" ? data.email : null;
  } catch {
    return null;
  }
}

/** Where the magic link brings the athlete back: this page, if the allowlist takes it. */
export function returnPath(): string {
  const here = `${window.location.pathname}${window.location.search}`;
  return isSafeRedirect(here) ? here : FITNESS_TEST_PATH;
}

/** Email a sign-in link (the existing magic-link login). */
export async function requestSignIn(email: string): Promise<boolean> {
  try {
    const res = await fetch("/api/smart-cfd/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, redirectTo: returnPath() }) });
    return res.ok;
  } catch {
    return false;
  }
}

export async function signOut(): Promise<void> {
  await fetch("/api/smart-cfd/auth/logout", { method: "POST" }).catch(() => {});
}

type Result = { ok: true } | { ok: false; code: string | null };

async function call(method: "POST" | "DELETE", url: string, athleteId: string | null, body?: unknown): Promise<Result & { data?: unknown }> {
  try {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (athleteId) headers[ANON] = athleteId;
    const res = await fetch(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), cache: "no-store" });
    const data = await json(res);
    if (res.ok) return { ok: true, data };
    const code = (data as { error?: { code?: unknown } } | null)?.error?.code;
    return { ok: false, code: typeof code === "string" ? code : null };
  } catch {
    return { ok: false, code: "network" };
  }
}

/** Link this browser's saved athlete (after a yes on the link card). */
export const linkAccount = (athleteId: string) => call("POST", "/api/fitness-profile/account/link", athleteId, linkBody());

/** Unlink this browser's athlete from the account. */
export const unlinkAccount = (athleteId: string) => call("DELETE", "/api/fitness-profile/account/link", athleteId);

/** The account's saved profile. `answerLinkCard`: the athlete said yes to a newer link card on this screen. */
export async function fetchRestore(answerLinkCard: boolean): Promise<{ ok: true; athlete: RestoredAthlete | null } | { ok: false; code: string | null }> {
  const r = await call("POST", "/api/fitness-profile/account/restore", null, answerLinkCard ? linkBody() : {});
  if (!r.ok) return r;
  const p = RestoreResponseSchema.safeParse(r.data);
  return p.success ? { ok: true, athlete: p.data.athlete } : { ok: false, code: "invalid_response" };
}

/** Whether this browser holds anything of its own (D-110): a "yes", entries, an import, test-week results. */
export function localDataPresent(a: AthleteStore): boolean {
  // v1 keeps test-week results per event slug, per test (storage.ts `StoredState.events`).
  const v1 = read(V1_KEY) as { events?: unknown } | null;
  const events = v1 && typeof v1 === "object" && v1.events && typeof v1.events === "object" ? Object.values(v1.events as Record<string, unknown>) : [];
  const v1Results = events.some((e) => e && typeof e === "object" && Object.keys(e).length > 0);
  return hasLocalData(a, loadSelfReport(), read(IMPORT_KEY) !== null, v1Results);
}

/**
 * Put the account's profile on this browser (D-110, D-119). When this browser said yes before, its own saved
 * copy is deleted first, through the usual Delete (if that doesn't go through, nothing changes). Then this
 * browser's tool data is replaced: the import, the answer store, the questionnaire's flow and v1's local state
 * (a signed-in test-week page reloads the account's own test week, D-080). Nothing is merged.
 */
export async function applyRestore(current: AthleteStore, r: RestoredAthlete): Promise<boolean> {
  if (current.consent.save === "yes" && current.athlete_id !== r.athlete_id && !(await deleteRemote(current))) return false;
  try {
    for (const key of [IMPORT_KEY, QUESTIONNAIRE_KEY, V1_KEY]) window.localStorage.removeItem(key);
  } catch {
    return false;
  }
  const now = new Date().toISOString();
  write(SELF_REPORT_KEY, selfReportFromRestore(r, now));
  write(ATHLETE_KEY, athleteFromRestore(r, now));
  write(HEALTH_KEY, healthFromRestore(r, parseHealthStore(read(HEALTH_KEY)), now));
  return true;
}
