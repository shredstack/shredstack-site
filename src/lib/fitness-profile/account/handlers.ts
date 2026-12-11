/**
 * The account endpoints as pure handlers (plans/accounts.md, D-110 to D-121). The routes in
 * src/app/api/fitness-profile/account/ only check the origin, rate-limit, read the session and the
 * `x-ft-anon` header, and pass them in (account/route-core.ts).
 *
 *   GET    /api/fitness-profile/account          link status (signed out: { signed_in: false })
 *   POST   /api/fitness-profile/account/link     { link_consent: { version } }   session + this browser's id
 *   DELETE /api/fitness-profile/account/link     session + the linked athlete's id
 *   POST   /api/fitness-profile/account/restore  { link_consent? }               session only
 *
 * Only the session's numeric user id reaches a handler: never the email. No response carries the user id or an
 * email. Dependencies (store, clock, library) are injected so tests need no database.
 */
import { z } from "zod";
import type { HandlerResult } from "../import-handler";
import type { LibraryView } from "../library";
import { CONSENT_VERSION, LINK_CONSENT_VERSION } from "../athlete/consent";
import { LinkConsentSchema, restoredAthlete, type AccountStatus, type RestoreAthleteRow, type RestoreEvidenceRow, type RestoreHealthRow } from "./link";

export interface AthleteLinkRow {
  /** The main card's version this athlete agreed to. */
  consentVersion: string;
  /** The account it's linked to, if any (compared, never returned). */
  userId: number | null;
}

export interface AccountLink {
  athleteId: string;
  linkConsentVersion: string | null;
}

export type LinkOutcome = "linked" | "account_taken" | "athlete_taken" | "missing";

export interface AccountStore {
  /** The athlete's consent version and link, or null when nothing is saved under this id. */
  athlete(athleteId: string): Promise<AthleteLinkRow | null>;
  /** The athlete linked to this account, if any. */
  linkedTo(userId: number): Promise<AccountLink | null>;
  /**
   * Link (or re-confirm) an athlete to an account under a link-card version, touching `last_active_at` (D-116).
   * Never moves a link: "athlete_taken" when it's linked to another account, "account_taken" when the account
   * has another athlete (the unique index decides a race), "missing" when the athlete row is gone.
   */
  link(athleteId: string, userId: number, linkConsentVersion: string, now: Date): Promise<LinkOutcome>;
  /** Clear the link when this athlete is this account's; touches `last_active_at`. */
  unlink(athleteId: string, userId: number, now: Date): Promise<boolean>;
  /**
   * The linked athlete's row, its `manual` source evidence, whether an import is saved and its health row if any
   * (D-185: the handler keeps it only under the current health card); touches `last_active_at`.
   */
  restore(userId: number, now: Date): Promise<{ athlete: RestoreAthleteRow; manual: RestoreEvidenceRow[]; importSaved: boolean; health?: RestoreHealthRow | null } | null>;
}

export interface AccountDeps {
  store: AccountStore;
  now: () => number;
  lib: LibraryView;
}

/** What the route learned from the request. `userId` comes from the magic-link session; `anonId` from `x-ft-anon`. */
export interface AccountContext {
  userId: number | null;
  anonId: string | null;
  sameOrigin: boolean;
}

export type AccountErrorCode =
  | "cross_origin"
  | "signed_out"
  | "invalid_request"
  | "no_athlete_id"
  | "not_saved"
  | "consent_outdated"
  | "link_consent_outdated"
  | "account_linked_elsewhere"
  | "athlete_linked_elsewhere"
  | "not_linked"
  | "server_error";

const MESSAGES: Record<AccountErrorCode, string> = {
  cross_origin: "Requests come from ShredStack's own pages only.",
  signed_out: "Sign in first.",
  invalid_request: "That request isn't in the expected shape.",
  no_athlete_id: "This browser's profile id is missing.",
  not_saved: "Nothing is saved for this browser yet. Say yes to saving first.",
  consent_outdated: "The saving question has changed. Answer it again first.",
  link_consent_outdated: "The account link card has changed. Answer it again first.",
  account_linked_elsewhere: "Your account already has a different saved profile.",
  athlete_linked_elsewhere: "This profile is linked to a different account.",
  not_linked: "This browser's profile isn't the one linked to your account.",
  server_error: "Couldn't do that right now.",
};

export function accountFail(status: number, code: AccountErrorCode): HandlerResult {
  return { status, body: { error: { code, message: MESSAGES[code] } } };
}

export const LinkBodySchema = z.strictObject({ link_consent: LinkConsentSchema });
export const RestoreBodySchema = z.strictObject({ link_consent: LinkConsentSchema.optional() });

/** Same origin and a session, for every endpoint that changes or returns saved data. */
function gate(ctx: AccountContext): HandlerResult | null {
  if (!ctx.sameOrigin) return accountFail(403, "cross_origin");
  if (ctx.userId === null) return accountFail(401, "signed_out");
  return null;
}

/** GET /api/fitness-profile/account: whether this account is linked, and to this browser's athlete. Reads only. */
export async function handleAccountStatus(ctx: AccountContext, deps: AccountDeps): Promise<HandlerResult> {
  if (ctx.userId === null) return { status: 200, body: { signed_in: false } satisfies AccountStatus };
  try {
    const linked = await deps.store.linkedTo(ctx.userId);
    const link = !linked ? "none" : ctx.anonId !== null && linked.athleteId === ctx.anonId ? "this" : "other";
    return { status: 200, body: { signed_in: true, link, link_current: linked?.linkConsentVersion === LINK_CONSENT_VERSION } satisfies AccountStatus };
  } catch {
    return accountFail(500, "server_error");
  }
}

/** POST /api/fitness-profile/account/link: link this browser's saved athlete, after a yes on the link card. */
export async function handleLink(body: unknown, ctx: AccountContext, deps: AccountDeps): Promise<HandlerResult> {
  const g = gate(ctx);
  if (g) return g;
  if (ctx.anonId === null) return accountFail(400, "no_athlete_id");
  const parsed = LinkBodySchema.safeParse(body);
  if (!parsed.success) return accountFail(400, "invalid_request");
  if (parsed.data.link_consent.version !== LINK_CONSENT_VERSION) return accountFail(409, "link_consent_outdated");
  try {
    const athlete = await deps.store.athlete(ctx.anonId);
    if (!athlete) return accountFail(404, "not_saved");
    // A link rests on a current "yes" to the main card too (D-112).
    if (athlete.consentVersion !== CONSENT_VERSION) return accountFail(409, "consent_outdated");
    if (athlete.userId !== null && athlete.userId !== ctx.userId) return accountFail(409, "athlete_linked_elsewhere");
    const current = await deps.store.linkedTo(ctx.userId!);
    if (current && current.athleteId !== ctx.anonId) return accountFail(409, "account_linked_elsewhere");
    const outcome = await deps.store.link(ctx.anonId, ctx.userId!, LINK_CONSENT_VERSION, new Date(deps.now()));
    if (outcome === "missing") return accountFail(404, "not_saved");
    if (outcome === "account_taken") return accountFail(409, "account_linked_elsewhere");
    if (outcome === "athlete_taken") return accountFail(409, "athlete_linked_elsewhere");
    return { status: 200, body: { linked: true } };
  } catch {
    return accountFail(500, "server_error");
  }
}

/** DELETE /api/fitness-profile/account/link: unlink, from a browser that holds the linked athlete's id (D-111). */
export async function handleUnlink(ctx: AccountContext, deps: AccountDeps): Promise<HandlerResult> {
  const g = gate(ctx);
  if (g) return g;
  if (ctx.anonId === null) return accountFail(400, "no_athlete_id");
  try {
    if (!(await deps.store.unlink(ctx.anonId, ctx.userId!, new Date(deps.now())))) return accountFail(404, "not_linked");
    return { status: 200, body: { unlinked: true } };
  } catch {
    return accountFail(500, "server_error");
  }
}

/**
 * POST /api/fitness-profile/account/restore: the account's linked athlete, for a new device (D-119). A link made
 * under an older link card waits for the new one: the body may carry the yes (`link_consent`).
 */
export async function handleRestore(body: unknown, ctx: AccountContext, deps: AccountDeps): Promise<HandlerResult> {
  const g = gate(ctx);
  if (g) return g;
  const parsed = RestoreBodySchema.safeParse(body ?? {});
  if (!parsed.success) return accountFail(400, "invalid_request");
  try {
    const now = new Date(deps.now());
    const linked = await deps.store.linkedTo(ctx.userId!);
    if (!linked) return { status: 200, body: { athlete: null } };
    if (linked.linkConsentVersion !== LINK_CONSENT_VERSION) {
      if (parsed.data.link_consent?.version !== LINK_CONSENT_VERSION) return accountFail(409, "link_consent_outdated");
      if ((await deps.store.link(linked.athleteId, ctx.userId!, LINK_CONSENT_VERSION, now)) !== "linked") return accountFail(409, "not_linked");
    }
    const r = await deps.store.restore(ctx.userId!, now);
    if (!r) return { status: 200, body: { athlete: null } };
    return { status: 200, body: { athlete: restoredAthlete(r.athlete, r.manual, r.importSaved, deps.lib, r.health ?? null) } };
  } catch {
    return accountFail(500, "server_error");
  }
}
