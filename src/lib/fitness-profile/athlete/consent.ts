/**
 * The consent model for saving athlete data (Phase 2c, D-055 option B and D-056).
 * Design: docs/how-fit-are-you/data-and-privacy.md#consent.
 *
 * - Nothing leaves the browser until the athlete answers the consent card's required yes/no (nothing is
 *   pre-selected). "No" sends nothing.
 * - Nothing is saved from anyone under 13 (COPPA, research.md §7). The u18 age group is asked
 *   "Are you 13 or older?" before saving.
 * - A new CONSENT_VERSION asks again; an earlier "no" stays "no".
 *
 * Pure: no storage, no clock (callers pass ISO timestamps).
 */

/**
 * Version of the consent card's wording, stored with every saved athlete. Bump it when the card's text
 * changes in a way that changes what someone agreed to; the card is then shown again to everyone who said
 * yes. The current wording is a DRAFT for Sarah and a privacy lawyer to review (D-055).
 */
// "2026-12-10.draft" (2c) → "2026-12-10.q.draft" (Phase Q, D-095): the questionnaire also saves how you train
// (persona, training days, training age), and the policy page promises to ask again when what's kept changes.
export const CONSENT_VERSION = "2026-12-10.q.draft";

/**
 * Version of the link card's wording (accounts, D-112): the separate, fresh consent to link this browser's saved
 * athlete to a ShredStack email account. Stored on the athlete row as `link_consent_version`. Bump it when the
 * link card changes what someone agrees to; a linked athlete then sees the card again and restoring waits for
 * the answer. Independent of CONSENT_VERSION: linking always also needs a current "yes" to the main card.
 * DRAFT wording for Sarah and a privacy lawyer to review.
 */
export const LINK_CONSENT_VERSION = "2026-12-11.link.draft";

/** COPPA: persistent identifiers from under-13s are personal information (research.md §7). */
export const MIN_AGE_TO_SAVE = 13;

export type SaveChoice = "yes" | "no" | null;

export interface ConsentState {
  save: SaveChoice;
  version: string | null;
  /** ISO timestamp of the answer (local only; the server records its own time). */
  decided_at: string | null;
}

export const NO_DECISION: ConsentState = { save: null, version: null, decided_at: null };

/** The parts of "About you" the age gate reads. */
export interface AgeFacts {
  age: number | null;
  age_group: string | null;
  is_13_or_older: boolean | null;
}

/** "ok": may save; "ask": the card must ask "Are you 13 or older?" first; "under_13": never save. */
export type AgeGate = "ok" | "ask" | "under_13";

export function ageGate(about: AgeFacts): AgeGate {
  if (about.age !== null) return about.age < MIN_AGE_TO_SAVE ? "under_13" : "ok";
  if (about.is_13_or_older === false) return "under_13";
  if (about.age_group === "u18" && about.is_13_or_older !== true) return "ask";
  return "ok";
}

/** Whether this browser may send anything to /api/fitness-profile/athlete*. */
export function canSave(consent: ConsentState, about: AgeFacts): boolean {
  return consent.save === "yes" && consent.version === CONSENT_VERSION && ageGate(about) === "ok";
}

/**
 * Whether the consent card must be shown before the first save: no answer yet, a "yes" to an older
 * version of the card, or a "yes" from the u18 group that hasn't answered the age question.
 * Under-13s never see it (nothing is saved, and the card says so instead).
 */
export function cardNeeded(consent: ConsentState, about: AgeFacts): boolean {
  if (ageGate(about) === "under_13") return false;
  if (consent.save === null) return true;
  if (consent.save === "yes" && consent.version !== CONSENT_VERSION) return true;
  return consent.save === "yes" && ageGate(about) === "ask";
}

export function decide(save: "yes" | "no", nowIso: string): ConsentState {
  return { save, version: CONSENT_VERSION, decided_at: nowIso };
}
