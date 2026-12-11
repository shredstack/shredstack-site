/**
 * The three Phase 2c endpoints as pure handlers (plans/phase-2c-athlete-data.md "Endpoints"; the routes in
 * src/app/api/fitness-profile/athlete/ only read the body and rate-limit):
 *
 *   POST   /api/fitness-profile/athlete         { athlete_id, about, consent }  upsert; only with a current "yes"
 *   POST   /api/fitness-profile/athlete/source  { athlete_id, kind, versions, window, evidence[] }  replace a source
 *   DELETE /api/fitness-profile/athlete         { athlete_id }  the athlete, its sources and evidence, and the
 *                                               v1 rows with that anon_id
 *
 * Ids travel in the body, never the URL. Responses never echo what was sent. Anyone holding the random id can
 * write and delete, like v1. Dependencies (store, clock, library) are injected so tests need no database.
 */
import { z } from "zod";
import { FITNESS_PROFILE_SCHEMA_VERSIONS } from "@/lib/contracts/fitness-profile.schema";
import { LibraryVersionSchema } from "@/lib/movement-library/schema";
import type { HandlerResult } from "../import-handler";
import type { LibraryView } from "../library";
import { WireAboutSchema, aboutIssues, bodyweightLb } from "./about";
import { CONSENT_VERSION, ageGate } from "./consent";
import { EvidenceRowSchema, MAX_EVIDENCE, MonthDateSchema, EARLIEST_MONTH, checkEvidenceRow, latestMonth, type EvidenceRow } from "./evidence";

/** Paths that save today. `test_week` results stay in v1's tables; `questionnaire` comes with Phase Q. */
export const SOURCE_KINDS = ["import", "manual"] as const;
export type SourceKind = (typeof SOURCE_KINDS)[number];

/** `<known generator or "other">@<version>`: never the file's free text (D-073). */
export const KNOWN_GENERATORS = ["shredstack-pushpress-mcp", "shredstack-manual"] as const;
export const GeneratorSchema = z.string().regex(/^(shredstack-pushpress-mcp|shredstack-manual|other)@([0-9A-Za-z.+-]{1,24}|unknown)$/);
const ModelVersionSchema = z.string().regex(/^\d+\.\d+\.\d+(?:-[a-z0-9.]+)?$/).max(32);
const UUID = z.uuid();

export const AthleteBodySchema = z.strictObject({
  athlete_id: UUID,
  about: WireAboutSchema,
  consent: z.strictObject({ save: z.enum(["yes", "no"]), version: z.string().max(64) }),
  /**
   * Accounts (D-115): sent by a browser whose profile was linked to an account or restored from one, so other
   * devices may hold the same id. The save then only updates an existing athlete: a profile deleted on another
   * device is never re-created silently (404 `profile_deleted`, and the browser asks again).
   */
  existing_only: z.literal(true).optional(),
});
export const SourceBodySchema = z.strictObject({
  athlete_id: UUID,
  kind: z.enum(SOURCE_KINDS),
  versions: z.strictObject({
    generator: GeneratorSchema,
    schema_version: z.enum(FITNESS_PROFILE_SCHEMA_VERSIONS).nullable(),
    model_version: ModelVersionSchema,
    library_version: LibraryVersionSchema,
  }),
  window: z.strictObject({ start: MonthDateSchema, end: MonthDateSchema }).nullable(),
  evidence: z.array(EvidenceRowSchema).max(MAX_EVIDENCE),
});
export const DeleteBodySchema = z.strictObject({ athlete_id: UUID });

export type AthleteBody = z.infer<typeof AthleteBodySchema>;
export type SourceBody = z.infer<typeof SourceBodySchema>;

export interface AthleteRow {
  athleteId: string;
  sex: string | null;
  ageGroup: string | null;
  age: number | null;
  bodyweightLb: number | null;
  units: "lb" | "kg";
  persona: string | null;
  trainingDays: number | null;
  trainingAge: string | null;
  consentVersion: string;
}

export interface SourceRow {
  athleteId: string;
  kind: SourceKind;
  generator: string;
  schemaVersion: string | null;
  modelVersion: string;
  libraryVersion: string;
  windowStart: string | null;
  windowEnd: string | null;
}

export interface AthleteStore {
  /** Insert or update; `consented_at` is set on insert and whenever the consent version changes. Touches `last_active_at`. */
  upsertAthlete(row: AthleteRow, now: Date): Promise<void>;
  /** Whether the athlete exists (they said yes); touches `last_active_at` when it does. */
  touchAthlete(athleteId: string, now: Date): Promise<boolean>;
  /** Replace a source's evidence. No evidence removes the source (D-074). */
  replaceSource(source: SourceRow, evidence: EvidenceRow[], now: Date): Promise<void>;
  /** Delete everything kept for this id: the athlete (its sources and evidence cascade) and v1 rows with that anon_id. */
  deleteAthlete(athleteId: string): Promise<{ athlete: boolean; testWeek: number }>;
}

export interface AthleteDeps {
  store: AthleteStore;
  now: () => number;
  lib: LibraryView;
}

export type AthleteErrorCode =
  | "invalid_request"
  | "invalid_values"
  | "no_consent"
  | "consent_outdated"
  | "under_13"
  | "age_question"
  | "not_saved"
  | "profile_deleted"
  | "library_outdated"
  | "server_error";

const MESSAGES: Record<AthleteErrorCode, string> = {
  invalid_request: "That request isn't in the expected shape.",
  invalid_values: "Some values don't pass validation.",
  no_consent: "Nothing is saved without a yes on the consent card.",
  consent_outdated: "The consent card has changed. Answer it again to keep saving.",
  under_13: "Nothing is saved for anyone under 13.",
  age_question: "Answer \"Are you 13 or older?\" before saving.",
  not_saved: "Nothing is saved for this browser yet. Save \"About you\" first.",
  profile_deleted: "This profile was deleted. Answer the saving question again to save it.",
  library_outdated: "This page is out of date. Reload it and try again.",
  server_error: "Couldn't save right now.",
};

export function fail(status: number, code: AthleteErrorCode, extra: Record<string, unknown> = {}): HandlerResult {
  return { status, body: { error: { code, message: MESSAGES[code], ...extra } } };
}

/** Shape problems as paths and messages only (never the values sent). */
function shapeIssues(error: z.ZodError) {
  return error.issues.slice(0, 20).map((i) => ({ path: i.path.join("."), message: i.message }));
}

/** POST /api/fitness-profile/athlete */
export async function handleAthleteSave(body: unknown, deps: AthleteDeps): Promise<HandlerResult> {
  const parsed = AthleteBodySchema.safeParse(body);
  if (!parsed.success) return fail(400, "invalid_request", { issues: shapeIssues(parsed.error) });
  const { athlete_id, about, consent, existing_only } = parsed.data;
  if (consent.save !== "yes") return fail(403, "no_consent");
  if (consent.version !== CONSENT_VERSION) return fail(409, "consent_outdated");
  const gate = ageGate(about);
  if (gate === "under_13") return fail(403, "under_13");
  if (gate === "ask") return fail(422, "age_question");
  const issues = aboutIssues(about);
  if (issues.length) return fail(422, "invalid_values", { issues: issues.map((message) => ({ path: "about", message })) });
  const lb = bodyweightLb(about);
  try {
    if (existing_only && !(await deps.store.touchAthlete(athlete_id, new Date(deps.now())))) return fail(404, "profile_deleted");
    await deps.store.upsertAthlete(
      {
        athleteId: athlete_id,
        sex: about.sex,
        ageGroup: about.age_group,
        age: about.age,
        bodyweightLb: lb === null ? null : Math.round(lb * 10) / 10,
        units: about.units,
        persona: about.persona ?? null,
        trainingDays: about.training_days ?? null,
        trainingAge: about.training_age ?? null,
        consentVersion: CONSENT_VERSION,
      },
      new Date(deps.now())
    );
    return { status: 200, body: { saved: true } };
  } catch {
    return fail(500, "server_error");
  }
}

/** POST /api/fitness-profile/athlete/source */
export async function handleSourceSave(body: unknown, deps: AthleteDeps): Promise<HandlerResult> {
  const parsed = SourceBodySchema.safeParse(body);
  if (!parsed.success) return fail(400, "invalid_request", { issues: shapeIssues(parsed.error) });
  const b = parsed.data;
  if (b.versions.library_version !== deps.lib.version) return fail(409, "library_outdated");
  const latest = latestMonth(deps.now());
  const issues: { path: string; message: string }[] = [];
  if (b.window) {
    if (b.window.start > b.window.end) issues.push({ path: "window", message: "start must not be after end" });
    if (b.window.start < EARLIEST_MONTH || b.window.end > latest) issues.push({ path: "window", message: "must be from 2000 to this month" });
  }
  b.evidence.forEach((r, i) => {
    for (const message of checkEvidenceRow(r, deps.lib, latest)) issues.push({ path: `evidence.${i}`, message });
  });
  if (issues.length) return fail(422, "invalid_values", { issues: issues.slice(0, 50), issues_truncated: issues.length > 50 });
  try {
    const now = new Date(deps.now());
    if (!(await deps.store.touchAthlete(b.athlete_id, now))) return fail(404, "not_saved");
    await deps.store.replaceSource(
      {
        athleteId: b.athlete_id,
        kind: b.kind,
        generator: b.versions.generator,
        schemaVersion: b.versions.schema_version,
        modelVersion: b.versions.model_version,
        libraryVersion: b.versions.library_version,
        windowStart: b.evidence.length ? b.window?.start ?? null : null,
        windowEnd: b.evidence.length ? b.window?.end ?? null : null,
      },
      b.evidence,
      now
    );
    return { status: 200, body: { saved: true, evidence: b.evidence.length } };
  } catch {
    return fail(500, "server_error");
  }
}

/** DELETE /api/fitness-profile/athlete */
export async function handleAthleteDelete(body: unknown, deps: AthleteDeps): Promise<HandlerResult> {
  const parsed = DeleteBodySchema.safeParse(body);
  if (!parsed.success) return fail(400, "invalid_request", { issues: shapeIssues(parsed.error) });
  try {
    const r = await deps.store.deleteAthlete(parsed.data.athlete_id);
    return { status: 200, body: { deleted: r.athlete || r.testWeek > 0 } };
  } catch {
    return fail(500, "server_error");
  }
}
