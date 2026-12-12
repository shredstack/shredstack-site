/**
 * The two browser stores Phase 2c adds, and the one-time migration of the older ones
 * (docs/how-fit-are-you/data-and-privacy.md#in-the-browser-localstorage):
 *
 *   ft.athlete.v1     one anonymous athlete id per browser (D-056), "About you" shared by every path,
 *                     and the consent answer (D-055)
 *   ft.selfReport.v1  manual entries and questionnaire answers, one answer store (D-058, D-091), and the
 *                     micro-tests' results ("Tested now", D-202: on this device only, never sent)
 *
 * Pure: parsing, defaults and the migration. The browser wrapper that reads and writes localStorage is
 * src/components/tools/fitness-test/athlete-storage.ts.
 */
import { z } from "zod";
import { AGE_GROUPS, HARD_LIMITS } from "@/lib/fitness-test/config";
import { SlugSchema, StepIdSchema } from "@/lib/movement-library/schema";
import { LB_PER_KG } from "../score/config";
import { NO_DECISION, type ConsentState } from "./consent";

export const ATHLETE_KEY = "ft.athlete.v1";
export const SELF_REPORT_KEY = "ft.selfReport.v1";

const AGE_GROUP_KEYS = AGE_GROUPS.map((g) => g.key) as [string, ...string[]];
const UUID = z.uuid();

/** Questionnaire context fields (plans/questionnaire.md "Item bank", About you). Collected by the questionnaire (Phase Q). */
export const PERSONAS = ["crossfit", "gym", "endurance", "sport", "new"] as const;
export const TRAINING_AGES = ["lt_6mo", "6_24mo", "2_5yr", "5yr_plus"] as const;

export const AboutSchema = z.object({
  sex: z.enum(["female", "male"]).nullable(),
  age_group: z.enum(AGE_GROUP_KEYS).nullable(),
  age: z.int().min(HARD_LIMITS.age.min).max(HARD_LIMITS.age.max).nullable(),
  /** In `units`. Exact (D-067). */
  bodyweight: z.number().positive().nullable(),
  units: z.enum(["lb", "kg"]),
  /** Asked only of the u18 age group without an exact age (D-056). */
  is_13_or_older: z.boolean().nullable(),
  persona: z.enum(PERSONAS).nullable().optional(),
  training_days: z.int().min(0).max(7).nullable().optional(),
  training_age: z.enum(TRAINING_AGES).nullable().optional(),
});
export type About = z.infer<typeof AboutSchema>;

export const EMPTY_ABOUT: About = { sex: null, age_group: null, age: null, bodyweight: null, units: "lb", is_13_or_older: null };

const ConsentSchema = z.object({
  save: z.enum(["yes", "no"]).nullable(),
  version: z.string().max(64).nullable(),
  decided_at: z.string().max(40).nullable(),
});

export const AthleteStoreSchema = z.object({
  version: z.literal(1),
  athlete_id: UUID,
  about: AboutSchema,
  consent: ConsentSchema,
  /**
   * Older ids whose server copy belongs to this athlete and is deleted on the next save or delete: an
   * import's `contribution_id` when the browser already had a v1 `anonId` (D-069).
   */
  retired_ids: z.array(UUID).max(5),
  updated_at: z.string().max(40),
  /**
   * Accounts (D-115): this id has been linked to an account or restored from one, so other devices may hold it
   * too. Saves then send `existing_only`, so a profile deleted on another device is never silently re-created.
   * Optional, so stores written before accounts still parse. Local only.
   */
  was_linked: z.boolean().optional(),
});
export type AthleteStore = z.infer<typeof AthleteStoreSchema>;

// ── Self-reports (manual entry; the questionnaire later) ──────────────────────────────────────

/** "YYYY-MM": the month an entry is from (D-057: months, never days). */
export const MonthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "must look like 2026-11");
/**
 * Which path wrote an entry (Phase Q, D-091). Optional, so entries stored before it existed still parse; an
 * entry without it came from manual entry. Kept on the device only: evidence rows don't carry it.
 */
export const OriginSchema = z.enum(["manual", "questionnaire"]).optional();
/** Manual entry offers 1, 3 and 5 reps (product.md, manual entry): ≤ E1RM_MAX_REPS, so every entry gets an e1RM. */
export const SELF_REPORT_REPS = [1, 3, 5] as const;

export const SelfReportLiftSchema = z.object({
  id: z.string().min(1).max(40),
  lift: SlugSchema,
  reps: z.union([z.literal(1), z.literal(3), z.literal(5)]),
  load: z.number().positive().max(2000),
  unit: z.enum(["lb", "kg"]),
  month: MonthSchema,
  /** "Was this a max effort?" No → treated like a class strength-part set: a floor (D-062). */
  max_effort: z.boolean(),
  origin: OriginSchema,
});
export const SelfReportBenchmarkSchema = z.object({
  id: z.string().min(1).max(40),
  slug: SlugSchema,
  division: z.enum(["rx", "scaled"]),
  /** As typed, in the benchmark's score type: "3:45", "12+5" or "312". */
  score: z.string().trim().min(1).max(20),
  month: MonthSchema,
  origin: OriginSchema,
});
export const SelfReportLevelSchema = z.object({
  slug: SlugSchema,
  step_id: StepIdSchema,
  /** Asked only when the RX step is picked: "How often do you do it as written?" */
  rx_frequency: z.enum(["sometimes", "most"]).nullable(),
  month: MonthSchema,
  origin: OriginSchema,
});
/**
 * Phase 5 PR C micro-tests ("Tested now", D-202), done in the questionnaire. Ranges and units:
 * src/lib/fitness-profile/microtests.ts. One result per test (the newest wins). On this device only: no evidence row,
 * no server column, never in a save (D-092 data minimisation; data-and-privacy.md).
 */
export const MICRO_TEST_IDS = ["grip", "push_ups", "sit_and_reach", "one_leg_stand", "sitting_rising"] as const;
export type MicroTestId = (typeof MICRO_TEST_IDS)[number];
export const SelfReportTestSchema = z.object({
  test: z.enum(MICRO_TEST_IDS),
  /** grip: kg, both hands added; push_ups: reps in 40 s; sit_and_reach: cm past (+) or short of (−) the toes; one_leg_stand: 1 held, 0 not; sitting_rising: points 0–10. */
  value: z.number().min(-100).max(500),
  month: MonthSchema,
});
export type SelfReportTest = z.infer<typeof SelfReportTestSchema>;

export type SelfReportLift = z.infer<typeof SelfReportLiftSchema>;
export type SelfReportBenchmark = z.infer<typeof SelfReportBenchmarkSchema>;
export type SelfReportLevel = z.infer<typeof SelfReportLevelSchema>;

export interface SelfReport {
  version: 1;
  lifts: SelfReportLift[];
  benchmarks: SelfReportBenchmark[];
  levels: SelfReportLevel[];
  /**
   * Reserved for questionnaire answers that aren't entries. Unused: the questionnaire writes entries above,
   * and keeps its flow state in its own key (ft.questionnaire.v1, D-091).
   */
  answers: Record<string, unknown>;
  /** Micro-test results (D-202). Missing in stores written before Phase 5 PR C: parsed as []. */
  tests: SelfReportTest[];
  updated_at: string;
}

export const emptySelfReport = (nowIso: string): SelfReport => ({ version: 1, lifts: [], benchmarks: [], levels: [], answers: {}, tests: [], updated_at: nowIso });

/** No entries to save. Micro-test results don't count: they never leave the device (D-202). */
export const selfReportIsEmpty = (s: SelfReport | null): boolean => !s || (s.lifts.length === 0 && s.benchmarks.length === 0 && s.levels.length === 0);

/** A stored self-report, keeping every valid entry and dropping invalid ones (a hand-edited entry never breaks the page). */
export function parseSelfReport(raw: unknown): SelfReport | null {
  if (!raw || typeof raw !== "object" || (raw as { version?: unknown }).version !== 1) return null;
  const r = raw as Record<string, unknown>;
  const keep = <T>(schema: z.ZodType<T>, list: unknown): T[] =>
    Array.isArray(list) ? list.flatMap((x) => { const p = schema.safeParse(x); return p.success ? [p.data] : []; }) : [];
  const levels = keep(SelfReportLevelSchema, r.levels);
  return {
    version: 1,
    lifts: keep(SelfReportLiftSchema, r.lifts),
    benchmarks: keep(SelfReportBenchmarkSchema, r.benchmarks),
    // One level per movement: the last one wins.
    levels: [...new Map(levels.map((l) => [l.slug, l])).values()],
    answers: r.answers && typeof r.answers === "object" && !Array.isArray(r.answers) ? (r.answers as Record<string, unknown>) : {},
    // One result per test: the last one wins.
    tests: [...new Map(keep(SelfReportTestSchema, r.tests).map((t) => [t.test, t])).values()],
    updated_at: typeof r.updated_at === "string" ? r.updated_at.slice(0, 40) : "",
  };
}

export function parseAthleteStore(raw: unknown): AthleteStore | null {
  const p = AthleteStoreSchema.safeParse(raw);
  return p.success ? p.data : null;
}

// ── Migration of the older local stores (plan "Migration of existing local data") ─────────────

/** What the migration reads from v1's `shredstack:fitness-test:v1`. */
export interface V1Local {
  anonId?: unknown;
  units?: unknown;
  profile?: { sex?: unknown; age?: unknown; ageGroup?: unknown; bodyweightLb?: unknown } | null;
}

/** What the migration reads from the import's `ft.profileImport.v1`. */
export interface ImportLocal {
  athlete?: { sex?: unknown; age_group?: unknown; bodyweight?: unknown; units?: unknown } | null;
  contribution_id?: unknown;
}

const isUuid = (v: unknown): v is string => UUID.safeParse(v).success;

/** "About you" from the import's athlete block, else v1's profile, else empty. */
export function aboutFrom(v1: V1Local | null, imp: ImportLocal | null): About {
  const a = imp?.athlete;
  if (a) {
    const units = a.units === "kg" ? "kg" : "lb";
    const parsed = AboutSchema.safeParse({ ...EMPTY_ABOUT, sex: a.sex ?? null, age_group: a.age_group ?? null, bodyweight: a.bodyweight ?? null, units });
    if (parsed.success) return parsed.data;
  }
  const p = v1?.profile;
  if (p) {
    const units = v1?.units === "kg" ? "kg" : "lb";
    const lb = typeof p.bodyweightLb === "number" ? p.bodyweightLb : null;
    const bodyweight = lb === null ? null : units === "kg" ? Math.round((lb / LB_PER_KG) * 10) / 10 : lb;
    const parsed = AboutSchema.safeParse({ ...EMPTY_ABOUT, sex: p.sex ?? null, age_group: p.ageGroup ?? null, age: typeof p.age === "number" ? p.age : null, bodyweight, units });
    if (parsed.success) return parsed.data;
  }
  return { ...EMPTY_ABOUT };
}

export interface Migration {
  athlete: AthleteStore;
  /** Whether ft.athlete.v1 must be written. */
  changed: boolean;
  /** The id v1's state must carry from now on (its `anonId`). */
  v1AnonId: string;
  /** The import store's `contribution_id` is retired: remove it from ft.profileImport.v1. */
  dropContributionId: boolean;
}

/**
 * First load after 2c (and every load after, as a no-op):
 * - The athlete id is v1's `anonId` when there is one, else the import's `contribution_id`, else a new
 *   random UUID. So a returning v1 athlete keeps their id, and a returning importer keeps the id their
 *   shared contribution was copied under by the migration.
 * - When both existed, the `contribution_id` is retired: its server copy is deleted on the next save or
 *   delete (D-069).
 * - "About you" comes from the import's athlete block, else v1's profile.
 * - Consent starts unanswered even for earlier sharers: neither v1's pre-ticked box (D-003) nor the import's
 *   old toggle (D-018) was the D-055 card (D-070).
 */
export function migrateLocal(input: { athlete: AthleteStore | null; v1: V1Local | null; importStore: ImportLocal | null; newId: () => string; nowIso: string }): Migration {
  const { v1, importStore, nowIso } = input;
  const contributionId = isUuid(importStore?.contribution_id) ? importStore!.contribution_id : null;
  if (input.athlete) {
    const athlete = input.athlete;
    let changed = false;
    let retired = athlete.retired_ids;
    if (contributionId && contributionId !== athlete.athlete_id && !retired.includes(contributionId)) {
      retired = [...retired, contributionId].slice(-5);
      changed = true;
    }
    return {
      athlete: changed ? { ...athlete, retired_ids: retired, updated_at: nowIso } : athlete,
      changed,
      v1AnonId: athlete.athlete_id,
      dropContributionId: contributionId !== null,
    };
  }
  const v1Id = isUuid(v1?.anonId) ? (v1!.anonId as string) : null;
  const athleteId = v1Id ?? contributionId ?? input.newId();
  const athlete: AthleteStore = {
    version: 1,
    athlete_id: athleteId,
    about: aboutFrom(v1, importStore),
    consent: { ...NO_DECISION } satisfies ConsentState,
    retired_ids: contributionId && contributionId !== athleteId ? [contributionId] : [],
    updated_at: nowIso,
  };
  return { athlete, changed: true, v1AnonId: athleteId, dropContributionId: contributionId !== null };
}
