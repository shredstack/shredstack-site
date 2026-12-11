/**
 * Saving health answers (Phase 5 step 5d, D-167) as pure handlers; the route in src/app/api/fitness-profile/health/
 * only reads the request (health/route-core.ts):
 *
 *   POST   /api/fitness-profile/health  { health_consent, model_opt_in, answers }   upsert, only with a current health yes
 *   DELETE /api/fitness-profile/health  (no body)                                    the server copy of the health answers
 *
 * The athlete id comes from the `x-ft-anon` header, never the body or the URL. Same origin only. Saving needs the
 * server switch (`HEALTH_SAVING_ENV`), a saved athlete under a current main consent (D-184), an adult (D-182) and a
 * current yes to the health card. Deleting always works, switch or not. Responses never echo what was sent.
 */
import { z } from "zod";
import { CONSENT_VERSION } from "../athlete/consent";
import type { HandlerResult } from "../import-handler";
import { HealthAnswersSchema, answerIssues, type HealthAnswers } from "./answers";
import { healthAllowed } from "./compare";
import { HEALTH_CONSENT_VERSION } from "./consent";

/** Version of the stored answers' shape (`ft.health.v1`). */
export const HEALTH_ANSWERS_VERSION = 1;

export const HealthBodySchema = z.strictObject({
  health_consent: z.strictObject({ save: z.enum(["yes", "no"]), version: z.string().max(64) }),
  model_opt_in: z.boolean(),
  answers: HealthAnswersSchema,
});
export type HealthBody = z.infer<typeof HealthBodySchema>;

export interface HealthRow {
  athleteId: string;
  healthConsentVersion: string;
  modelOptIn: boolean;
  answers: HealthAnswers;
  answersVersion: number;
}

export interface HealthAthlete {
  consentVersion: string;
  age: number | null;
  ageGroup: string | null;
}

export interface HealthStore {
  /** The saved athlete's main consent version and age, touching `last_active_at`; null when nothing is saved under this id. */
  athleteForHealth(athleteId: string, now: Date): Promise<HealthAthlete | null>;
  /** Insert or replace the athlete's health row. `consented_at` is kept unless the health card's version changed. */
  upsertHealth(row: HealthRow, now: Date): Promise<void>;
  /** Delete the athlete's health row only. */
  deleteHealth(athleteId: string): Promise<boolean>;
}

export interface HealthDeps {
  store: HealthStore;
  now: () => number;
  /** The server switch (`healthSavingEnabled(process.env)`). */
  enabled: boolean;
}

export interface HealthContext {
  /** From `x-ft-anon`. */
  anonId: string | null;
  sameOrigin: boolean;
}

export type HealthErrorCode =
  | "not_available"
  | "cross_origin"
  | "no_athlete_id"
  | "invalid_request"
  | "invalid_values"
  | "no_consent"
  | "consent_outdated"
  | "main_consent_outdated"
  | "not_saved"
  | "under_18"
  | "server_error";

const MESSAGES: Record<HealthErrorCode, string> = {
  not_available: "Saving health answers isn't available here yet.",
  cross_origin: "Requests come from ShredStack's own pages only.",
  no_athlete_id: "This browser's profile id is missing.",
  invalid_request: "That request isn't in the expected shape.",
  invalid_values: "Some values don't pass validation.",
  no_consent: "Health answers are saved only after a yes on the health card.",
  consent_outdated: "The health card has changed. Answer it again to keep saving.",
  main_consent_outdated: "The saving question has changed. Answer it again first.",
  not_saved: "Nothing is saved for this browser yet. Say yes to saving your profile first.",
  under_18: "Health answers are for adults only.",
  server_error: "Couldn't do that right now.",
};

export function healthFail(status: number, code: HealthErrorCode, extra: Record<string, unknown> = {}): HandlerResult {
  return { status, body: { error: { code, message: MESSAGES[code], ...extra } } };
}

function gate(ctx: HealthContext): HandlerResult | null {
  if (!ctx.sameOrigin) return healthFail(403, "cross_origin");
  if (ctx.anonId === null) return healthFail(400, "no_athlete_id");
  return null;
}

/** POST /api/fitness-profile/health */
export async function handleHealthSave(body: unknown, ctx: HealthContext, deps: HealthDeps): Promise<HandlerResult> {
  if (!deps.enabled) return healthFail(404, "not_available");
  const g = gate(ctx);
  if (g) return g;
  const parsed = HealthBodySchema.safeParse(body);
  // Paths only, never the values sent.
  if (!parsed.success) return healthFail(400, "invalid_request", { issues: parsed.error.issues.slice(0, 20).map((i) => ({ path: i.path.join("."), message: i.message })) });
  const { health_consent, model_opt_in, answers } = parsed.data;
  if (health_consent.save !== "yes") return healthFail(403, "no_consent");
  if (health_consent.version !== HEALTH_CONSENT_VERSION) return healthFail(409, "consent_outdated");
  const issues = answerIssues(answers);
  if (issues.length) return healthFail(422, "invalid_values", { issues: issues.map((message) => ({ path: "answers", message })) });
  try {
    const now = new Date(deps.now());
    const athlete = await deps.store.athleteForHealth(ctx.anonId!, now);
    if (!athlete) return healthFail(404, "not_saved");
    if (athlete.consentVersion !== CONSENT_VERSION) return healthFail(409, "main_consent_outdated");
    if (!healthAllowed({ sex: null, age: athlete.age, age_group: athlete.ageGroup })) return healthFail(403, "under_18");
    await deps.store.upsertHealth(
      { athleteId: ctx.anonId!, healthConsentVersion: HEALTH_CONSENT_VERSION, modelOptIn: model_opt_in, answers, answersVersion: HEALTH_ANSWERS_VERSION },
      now
    );
    return { status: 200, body: { saved: true } };
  } catch {
    return healthFail(500, "server_error");
  }
}

/** DELETE /api/fitness-profile/health: withdrawing the health consent, or clearing answers, deletes the server copy. */
export async function handleHealthDelete(_body: unknown, ctx: HealthContext, deps: HealthDeps): Promise<HandlerResult> {
  const g = gate(ctx);
  if (g) return g;
  try {
    return { status: 200, body: { deleted: await deps.store.deleteHealth(ctx.anonId!) } };
  } catch {
    return healthFail(500, "server_error");
  }
}
