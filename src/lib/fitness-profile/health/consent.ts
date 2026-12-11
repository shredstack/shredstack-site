/**
 * The health consent (D-167): a separate yes/no to save health and habit answers, beside the main card
 * (`CONSENT_VERSION`) and the link card (`LINK_CONSENT_VERSION`), plus a third, separate opt-in to use saved answers,
 * not linked to a name or email, to improve the model. Nothing is pre-ticked, and the answers work on the device
 * without any of them. Pure: no storage, no clock.
 *
 * Docs: docs/how-fit-are-you/data-and-privacy.md#health-and-habits.
 */
import { canSave, type AgeFacts, type ConsentState } from "../athlete/consent";
import type { HealthConsent } from "./answers";
import { healthAllowed } from "./compare";

/**
 * Version of the health card's wording, stored with every saved health row. Bump it when the card changes what
 * someone agreed to; the card is then shown again, and a restore brings health answers back only under the current
 * version (D-185). DRAFT wording for Sarah and a privacy lawyer to review; saving stays switched off in production
 * until then (`HEALTH_SAVING_ENV`). Independent of CONSENT_VERSION, which this doesn't change.
 */
export const HEALTH_CONSENT_VERSION = "2026-12-11.health.draft";

/** Whether the health card may be shown at all: saving is switched on, the main card is a current yes (D-184), and an adult. */
export function healthCardAvailable(enabled: boolean, main: ConsentState, about: AgeFacts & { sex?: unknown }): boolean {
  return enabled && canSave(main, about) && healthAllowed({ sex: null, age: about.age, age_group: about.age_group });
}

/** Whether this browser may send health answers to /api/fitness-profile/health. */
export function canSaveHealth(enabled: boolean, main: ConsentState, about: AgeFacts, health: HealthConsent): boolean {
  return healthCardAvailable(enabled, main, about) && health.save === "yes" && health.version === HEALTH_CONSENT_VERSION;
}

/** Whether the health card must ask: no answer yet, or a yes to an older version. An earlier "no" stays "no". */
export function healthCardNeeded(health: HealthConsent): boolean {
  if (health.save === null) return true;
  return health.save === "yes" && health.version !== HEALTH_CONSENT_VERSION;
}

/** The answer to the health card. "No" also clears the model opt-in (it needs a saved copy). */
export function decideHealth(prior: HealthConsent, save: "yes" | "no", nowIso: string): HealthConsent {
  return { save, version: HEALTH_CONSENT_VERSION, decided_at: nowIso, model_opt_in: save === "yes" ? prior.model_opt_in : false };
}

/** The model opt-in on its own; only meaningful with a current yes to save. */
export function setModelOptIn(prior: HealthConsent, optIn: boolean): HealthConsent {
  return { ...prior, model_opt_in: prior.save === "yes" ? optIn : false };
}
