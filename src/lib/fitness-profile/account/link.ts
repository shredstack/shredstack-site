/**
 * Accounts (plans/accounts.md, D-110 to D-122): the pure side of linking an anonymous athlete to a ShredStack
 * email account. What the account box shows, and the restore shapes: what the server sends a new device (D-119)
 * and how the browser turns it back into its local stores.
 *
 * Never here: an email or a `user_id`. The handlers know only the session's numeric user id, and no response or
 * local store carries it. Pure: no clock (callers pass ISO times), no I/O.
 */
import { z } from "zod";
import type { LibraryView } from "../library";
import { LB_PER_KG } from "../score/config";
import { CONSENT_VERSION, LINK_CONSENT_VERSION, ageGate } from "../athlete/consent";
import { contractScoreType } from "../athlete/evidence";
import { HealthAnswersSchema, NO_HEALTH_DECISION, emptyHealthStore, type HealthStore } from "../health/answers";
import { HEALTH_CONSENT_VERSION } from "../health/consent";
import {
  AboutSchema,
  PERSONAS,
  SelfReportBenchmarkSchema,
  SelfReportLevelSchema,
  SelfReportLiftSchema,
  TRAINING_AGES,
  selfReportIsEmpty,
  type About,
  type AthleteStore,
  type SelfReport,
  type SelfReportBenchmark,
  type SelfReportLevel,
  type SelfReportLift,
} from "../athlete/local";

// ── Link status and what the account box shows (D-110, D-120) ────────────────────────────────

/** The account's link, as seen from this browser: no link, this browser's athlete, or a different one. */
export type LinkStatus = "none" | "this" | "other";

export const AccountStatusSchema = z.union([
  z.strictObject({ signed_in: z.literal(false) }),
  z.strictObject({ signed_in: z.literal(true), link: z.enum(["none", "this", "other"]), link_current: z.boolean() }),
]);
export type AccountStatus = z.infer<typeof AccountStatusSchema>;

/**
 * What the account box shows:
 * - `hidden`: under 13, nothing is saved, so there's nothing to link;
 * - `signed_out`: "Save to my account" (emails a sign-in link);
 * - `needs_saving`: signed in, but saving is off here, so there's nothing saved to link yet;
 * - `link_card`: signed in, saving on, not linked (or linked under an older link card);
 * - `linked`: this browser's athlete is the account's, under the current link card;
 * - `restore`: the account has a profile and this browser has nothing of its own;
 * - `conflict`: the account has a profile and this browser holds a different one (the athlete chooses, D-110).
 */
export type AccountView = "loading" | "hidden" | "signed_out" | "needs_saving" | "link_card" | "linked" | "restore" | "conflict";

export interface LocalFacts {
  /** canSave(): a current "yes" from someone 13 or older. */
  canSave: boolean;
  under13: boolean;
  /** hasLocalData(): anything of this browser's own (a "yes", entries, an import, test-week results). */
  hasLocalData: boolean;
}

export function accountView(status: AccountStatus | null, local: LocalFacts): AccountView {
  if (local.under13) return "hidden";
  if (!status) return "loading";
  if (!status.signed_in) return "signed_out";
  if (status.link === "this") return status.link_current ? "linked" : "link_card";
  if (status.link === "other") return local.hasLocalData ? "conflict" : "restore";
  return local.canSave ? "link_card" : "needs_saving";
}

/**
 * Whether this browser holds anything of its own that restoring would replace: a "yes" (so a saved copy may
 * exist), manual or questionnaire entries, an imported profile, or v1 test-week results.
 */
export function hasLocalData(a: AthleteStore, selfReport: SelfReport | null, hasImport: boolean, hasTestWeekResults: boolean): boolean {
  return a.consent.save === "yes" || !selfReportIsEmpty(selfReport) || hasImport || hasTestWeekResults;
}

// ── Restore (D-119) ───────────────────────────────────────────────────────────────────────────

/** Exactly what a new device gets back. Strict: nothing else may appear in the response. */
export const RestoredAthleteSchema = z.strictObject({
  athlete_id: z.uuid(),
  about: AboutSchema.strict(),
  /** The main card's version this athlete agreed to; an older one shows the card again. */
  consent_version: z.string().max(64),
  self_report: z.strictObject({
    lifts: z.array(SelfReportLiftSchema.strict()).max(2000),
    benchmarks: z.array(SelfReportBenchmarkSchema.strict()).max(2000),
    levels: z.array(SelfReportLevelSchema.strict()).max(2000),
  }),
  /** Whether an import is saved (its file never is, so it can't be rebuilt; the page says to import again). */
  import_saved: z.boolean(),
  /**
   * Saved health answers (D-167), present only when they were saved under the current HEALTH_CONSENT_VERSION (D-185).
   * An older health yes isn't carried over: the health card asks again on the new device. Optional, so a restore
   * without health answers is unchanged.
   */
  health: z.strictObject({ answers: HealthAnswersSchema, model_opt_in: z.boolean() }).optional(),
});
export type RestoredAthlete = z.infer<typeof RestoredAthleteSchema>;
export const RestoreResponseSchema = z.strictObject({ athlete: RestoredAthleteSchema.nullable() });

/** The athlete row as the restore store reads it (no `user_id`, no email, no timestamps). */
export interface RestoreAthleteRow {
  athleteId: string;
  sex: string | null;
  ageGroup: string | null;
  age: number | null;
  bodyweightLb: number | null;
  units: string;
  persona: string | null;
  trainingDays: number | null;
  trainingAge: string | null;
  consentVersion: string;
}

/** The health row as the restore store reads it (no timestamps). */
export interface RestoreHealthRow {
  healthConsentVersion: string;
  modelOptIn: boolean;
  answers: unknown;
}

/** A `manual` source evidence row as the restore store reads it. */
export interface RestoreEvidenceRow {
  kind: string;
  key: string;
  stepId: string | null;
  value: number;
  unit: string | null;
  reps: number | null;
  division: string | null;
  /** "YYYY-MM-01" */
  month: string;
  flags: Record<string, boolean>;
}

const oneOf = <T extends string>(list: readonly T[], v: string | null): T | null => (v !== null && (list as readonly string[]).includes(v) ? (v as T) : null);

/** "About you" from the stored row, in the athlete's own units (D-067 keeps lb on the server). */
export function restoredAbout(row: RestoreAthleteRow): About {
  const units = row.units === "kg" ? "kg" : "lb";
  const bodyweight = row.bodyweightLb === null ? null : units === "kg" ? Math.round((row.bodyweightLb / LB_PER_KG) * 10) / 10 : row.bodyweightLb;
  // The server refuses the u18 group without an exact age until "Are you 13 or older?" is yes (D-083), so a
  // stored row in that state implies the answer; anywhere else the question doesn't apply.
  const is_13_or_older = row.ageGroup === "u18" && row.age === null ? true : null;
  const parsed = AboutSchema.strict().safeParse({
    sex: row.sex === "female" || row.sex === "male" ? row.sex : null,
    age_group: row.ageGroup,
    age: row.age,
    bodyweight,
    units,
    is_13_or_older,
    persona: oneOf(PERSONAS, row.persona),
    training_days: row.trainingDays,
    training_age: oneOf(TRAINING_AGES, row.trainingAge),
  });
  if (parsed.success) return parsed.data;
  // A stored value the local schema no longer accepts is left out rather than failing the restore.
  return { sex: null, age_group: null, age: null, bodyweight: null, units, is_13_or_older: null };
}

/** A stored benchmark value written back as the athlete would type it: the inverse of `benchmarkValue`. */
export function formatBenchmarkScore(value: number, scoreType: string): string | null {
  if (!Number.isFinite(value) || value < 0) return null;
  if (scoreType === "time") {
    const s = Math.round(value);
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = String(s % 60).padStart(2, "0");
    return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
  }
  if (scoreType === "rounds_reps") {
    const v = Math.round(value);
    return `${Math.floor(v / 1000)}+${v % 1000}`;
  }
  if (scoreType === "reps" || scoreType === "calories") return String(value);
  return null;
}

const monthOf = (m: string) => m.slice(0, 7);

/**
 * The `manual` source's evidence as `ft.selfReport.v1` entries (the inverse of `evidenceFromSelfReport`). Ids
 * are made up (`r-l1`, `r-b1`, …); `origin` is left off (it never left the first device). Rows that don't make a
 * valid entry are dropped.
 */
export function selfReportEntries(rows: readonly RestoreEvidenceRow[], lib: LibraryView): { lifts: SelfReportLift[]; benchmarks: SelfReportBenchmark[]; levels: SelfReportLevel[] } {
  const lifts: SelfReportLift[] = [];
  const benchmarks: SelfReportBenchmark[] = [];
  const levels = new Map<string, SelfReportLevel>();
  for (const r of rows) {
    if (r.kind === "lift_set") {
      const p = SelfReportLiftSchema.safeParse({
        id: `r-l${lifts.length + 1}`,
        lift: r.key,
        reps: r.reps,
        load: r.value,
        unit: r.unit,
        month: monthOf(r.month),
        max_effort: r.flags.max_effort !== false,
      });
      if (p.success) lifts.push(p.data);
    } else if (r.kind === "benchmark") {
      const def = lib.benchmarks.get(r.key);
      const score = def ? formatBenchmarkScore(r.value, contractScoreType(def.score_type)) : null;
      if (score === null) continue;
      const p = SelfReportBenchmarkSchema.safeParse({ id: `r-b${benchmarks.length + 1}`, slug: r.key, division: r.division, score, month: monthOf(r.month) });
      if (p.success) benchmarks.push(p.data);
    } else if (r.kind === "movement_level") {
      const rx = r.flags.rx_most;
      const p = SelfReportLevelSchema.safeParse({ slug: r.key, step_id: r.stepId, rx_frequency: rx === undefined ? null : rx ? "most" : "sometimes", month: monthOf(r.month) });
      // One level per movement: the newest month wins.
      if (p.success && (!levels.has(p.data.slug) || levels.get(p.data.slug)!.month < p.data.month)) levels.set(p.data.slug, p.data);
    }
  }
  return { lifts, benchmarks, levels: [...levels.values()] };
}

/** The restore response for a linked athlete (server side). */
export function restoredAthlete(row: RestoreAthleteRow, manual: readonly RestoreEvidenceRow[], importSaved: boolean, lib: LibraryView, health: RestoreHealthRow | null = null): RestoredAthlete {
  const out: RestoredAthlete = {
    athlete_id: row.athleteId,
    about: restoredAbout(row),
    consent_version: row.consentVersion,
    self_report: selfReportEntries(manual, lib),
    import_saved: importSaved,
  };
  // D-185: health answers come back only under the current health card; answers the schema no longer reads are left out.
  if (health && health.healthConsentVersion === HEALTH_CONSENT_VERSION) {
    const answers = HealthAnswersSchema.safeParse(health.answers);
    if (answers.success) out.health = { answers: answers.data, model_opt_in: health.modelOptIn };
  }
  return out;
}

/**
 * The browser's health store after a restore (D-185): the account's saved health answers under the current health
 * card when the restore carries them; otherwise this browser's own answers stay on the device, with the health card
 * asking again before anything is saved under the restored id.
 */
export function healthFromRestore(r: RestoredAthlete, prior: HealthStore | null, nowIso: string): HealthStore {
  if (r.health)
    return {
      version: 1,
      opened: true,
      answers: r.health.answers,
      consent: { save: "yes", version: HEALTH_CONSENT_VERSION, decided_at: nowIso, model_opt_in: r.health.model_opt_in },
      updated_at: nowIso,
    };
  const base = prior ?? emptyHealthStore(nowIso);
  return { ...base, consent: { ...NO_HEALTH_DECISION }, updated_at: nowIso };
}

/**
 * The browser's athlete store after a restore: the account's id, "About you" and consent version (a "yes" to an
 * older card shows the card again), marked `was_linked` so a profile deleted elsewhere is never re-created
 * silently (D-115). No retired ids: this browser's own were deleted before the switch.
 */
export function athleteFromRestore(r: RestoredAthlete, nowIso: string): AthleteStore {
  return {
    version: 1,
    athlete_id: r.athlete_id,
    about: r.about,
    consent: { save: "yes", version: r.consent_version, decided_at: nowIso },
    retired_ids: [],
    updated_at: nowIso,
    was_linked: true,
  };
}

export function selfReportFromRestore(r: RestoredAthlete, nowIso: string): SelfReport {
  // Micro-test results are never on the server (D-202), so a restore has none.
  return { version: 1, ...r.self_report, answers: {}, tests: [], updated_at: nowIso };
}

/** Whether a restored athlete's consent still counts here (the same rule as `canSave`). */
export const restoredCanSave = (r: RestoredAthlete) => r.consent_version === CONSENT_VERSION && ageGate(r.about) === "ok";

/** The body of a link request, and of a restore that also answers a newer link card. */
export const LinkConsentSchema = z.strictObject({ version: z.string().max(64) });
export const linkBody = () => ({ link_consent: { version: LINK_CONSENT_VERSION } });
