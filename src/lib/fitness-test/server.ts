/**
 * Database side of the fitness-test scorer (server only). The pure scoring lives next door;
 * this file only reads and writes rows and hands them to those functions.
 */
import { and, eq, inArray, isNull, ne, notInArray, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { fitnessTestDailyCounts, fitnessTestEvents, fitnessTestResults, fitnessTestSubmissions } from "@/db/schema";
import { verifySession } from "@/lib/smart-cfd-auth";
import { EARLY_MIN_N, EVENTS, MIN_N, TESTS, type Sex, type TestId } from "./config";
import { testPercentiles, type BucketRow, type TestPercentiles } from "./percentile";
import { flagsFor, scoreTest, type AthleteProfile, type Components, type TestInput } from "./scoring";

/** Header an anonymous contributor sends with their random id (never a cookie, never logged). */
export const ANON_HEADER = "x-ft-anon";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isAnonId(v: unknown): v is string {
  return typeof v === "string" && UUID_RE.test(v);
}

export interface Requester {
  userId?: number;
  email?: string;
  anonId?: string;
}

/** Who is asking: the signed-in ShredStack user (magic-link session) and/or an anonymous id. */
export async function getRequester(request: Request, bodyAnonId?: unknown): Promise<Requester> {
  const session = await verifySession();
  const header = request.headers.get(ANON_HEADER);
  const anonId = isAnonId(bodyAnonId) ? bodyAnonId : isAnonId(header) ? header : undefined;
  return { ...(session ? { userId: session.userId, email: session.email } : {}), ...(anonId ? { anonId } : {}) };
}

/** The event's row id, created from config on first use. */
export async function ensureEvent(slug: string): Promise<number | null> {
  const def = EVENTS.find((e) => e.slug === slug);
  if (!def) return null;
  const existing = await db.select({ id: fitnessTestEvents.id }).from(fitnessTestEvents).where(eq(fitnessTestEvents.slug, slug)).limit(1);
  if (existing.length) return existing[0].id;
  const inserted = await db
    .insert(fitnessTestEvents)
    .values({ slug: def.slug, name: def.name, startDate: def.startDate, endDate: def.endDate })
    .onConflictDoNothing()
    .returning({ id: fitnessTestEvents.id });
  if (inserted.length) return inserted[0].id;
  const again = await db.select({ id: fitnessTestEvents.id }).from(fitnessTestEvents).where(eq(fitnessTestEvents.slug, slug)).limit(1);
  return again[0]?.id ?? null;
}

function profileValues(profile: AthleteProfile) {
  return {
    sex: profile.sex,
    age: profile.age ?? null,
    ageGroup: profile.ageGroup,
    bodyweightLb: profile.bodyweightLb ?? null,
  };
}

/**
 * Upserts the athlete's submission for an event and returns its id. A signed-in athlete who
 * also sends an anonymous id claims that anonymous submission (so opting in before signing
 * in doesn't leave a duplicate behind).
 */
export async function upsertSubmission({
  eventId,
  who,
  profile,
  contribute,
}: {
  eventId: number;
  who: Requester;
  profile: AthleteProfile;
  contribute: boolean;
}): Promise<number> {
  const values = { ...profileValues(profile), contribute, updatedAt: new Date() };

  if (who.userId) {
    const mine = await db
      .select({ id: fitnessTestSubmissions.id })
      .from(fitnessTestSubmissions)
      .where(and(eq(fitnessTestSubmissions.eventId, eventId), eq(fitnessTestSubmissions.userId, who.userId)))
      .limit(1);
    if (who.anonId) {
      const anon = await db
        .select({ id: fitnessTestSubmissions.id })
        .from(fitnessTestSubmissions)
        .where(and(eq(fitnessTestSubmissions.eventId, eventId), eq(fitnessTestSubmissions.anonId, who.anonId)))
        .limit(1);
      if (anon.length && !mine.length) {
        await db.update(fitnessTestSubmissions).set({ ...values, userId: who.userId, anonId: null }).where(eq(fitnessTestSubmissions.id, anon[0].id));
        return anon[0].id;
      }
      if (anon.length) await db.delete(fitnessTestSubmissions).where(eq(fitnessTestSubmissions.id, anon[0].id));
    }
    if (mine.length) {
      await db.update(fitnessTestSubmissions).set(values).where(eq(fitnessTestSubmissions.id, mine[0].id));
      return mine[0].id;
    }
    const [row] = await db
      .insert(fitnessTestSubmissions)
      .values({ eventId, userId: who.userId, ...values })
      .onConflictDoUpdate({ target: [fitnessTestSubmissions.eventId, fitnessTestSubmissions.userId], set: values })
      .returning({ id: fitnessTestSubmissions.id });
    return row.id;
  }

  if (!who.anonId) throw new Error("upsertSubmission needs a user or an anonymous id");
  const [row] = await db
    .insert(fitnessTestSubmissions)
    .values({ eventId, anonId: who.anonId, ...values })
    .onConflictDoUpdate({ target: [fitnessTestSubmissions.eventId, fitnessTestSubmissions.anonId], set: values })
    .returning({ id: fitnessTestSubmissions.id });
  return row.id;
}

/** Saves results (one per test). With `replaceAll`, tests not in the list are removed. */
export async function upsertResults(submissionId: number, inputs: TestInput[], bodyweightLb: number | undefined, replaceAll: boolean) {
  const flagged: Partial<Record<TestId, string[]>> = {};
  for (const input of inputs) {
    const scored = scoreTest(input, bodyweightLb);
    const flags = flagsFor(input, bodyweightLb);
    if (flags.length) flagged[input.test] = flags;
    const values = {
      variantKey: scored.variantKey,
      raw: input,
      score: scored.score,
      scoreUnit: scored.unit,
      components: scored.components,
      flagged: flags.length > 0,
      flagReason: flags.length ? flags.join(" ") : null,
      updatedAt: new Date(),
    };
    await db
      .insert(fitnessTestResults)
      .values({ submissionId, testId: input.test, ...values })
      .onConflictDoUpdate({ target: [fitnessTestResults.submissionId, fitnessTestResults.testId], set: values });
  }
  if (replaceAll) {
    const keep = inputs.map((i) => i.test as number);
    await db
      .delete(fitnessTestResults)
      .where(and(eq(fitnessTestResults.submissionId, submissionId), keep.length ? notInArray(fitnessTestResults.testId, keep) : sql`true`));
  }
  return flagged;
}

/** Excludes the requester's own rows so you never "beat yourself". */
function notMine(who: Requester) {
  const conds = [];
  if (who.userId) conds.push(or(isNull(fitnessTestSubmissions.userId), ne(fitnessTestSubmissions.userId, who.userId)));
  if (who.anonId) conds.push(or(isNull(fitnessTestSubmissions.anonId), ne(fitnessTestSubmissions.anonId, who.anonId)));
  return conds;
}

/**
 * Opted-in, unflagged results for one test × sex, across every variant, event and age. The
 * percentile code splits them by variant key itself, so pooled components (bench, deadlift,
 * Tabata squats) can rank across variants while scores stay within one variant.
 */
export async function fetchTestRows(testId: TestId, sex: Sex, who: Requester): Promise<BucketRow[]> {
  const rows = await db
    .select({
      ageGroup: fitnessTestSubmissions.ageGroup,
      variantKey: fitnessTestResults.variantKey,
      score: fitnessTestResults.score,
      components: fitnessTestResults.components,
    })
    .from(fitnessTestResults)
    .innerJoin(fitnessTestSubmissions, eq(fitnessTestResults.submissionId, fitnessTestSubmissions.id))
    .where(
      and(
        eq(fitnessTestResults.testId, testId),
        eq(fitnessTestResults.flagged, false),
        eq(fitnessTestSubmissions.sex, sex),
        eq(fitnessTestSubmissions.contribute, true),
        ...notMine(who)
      )
    );
  return rows.map((r) => ({ ageGroup: r.ageGroup, variantKey: r.variantKey, score: r.score, components: (r.components ?? {}) as Components }));
}

export async function percentilesFor(
  profile: Pick<AthleteProfile, "sex" | "ageGroup">,
  scored: { test: TestId; score: number; variantKey: string; components: Components }[],
  who: Requester
): Promise<Partial<Record<TestId, TestPercentiles>>> {
  const out: Partial<Record<TestId, TestPercentiles>> = {};
  await Promise.all(
    scored.map(async (s) => {
      const rows = await fetchTestRows(s.test, profile.sex, who);
      out[s.test] = testPercentiles(
        rows,
        { test: s.test, variantKey: s.variantKey, ageGroup: profile.ageGroup, score: s.score, components: s.components, lowerIsBetter: TESTS[s.test].lowerIsBetter },
        MIN_N,
        EARLY_MIN_N
      );
    })
  );
  return out;
}

/** Every submission (with results) the requester owns, newest event first. */
export async function loadOwnSubmissions(who: Requester, submissionId?: number) {
  const owner = who.userId ? eq(fitnessTestSubmissions.userId, who.userId) : who.anonId ? eq(fitnessTestSubmissions.anonId, who.anonId) : null;
  if (!owner) return [];
  const subs = await db
    .select({
      id: fitnessTestSubmissions.id,
      eventSlug: fitnessTestEvents.slug,
      sex: fitnessTestSubmissions.sex,
      age: fitnessTestSubmissions.age,
      ageGroup: fitnessTestSubmissions.ageGroup,
      bodyweightLb: fitnessTestSubmissions.bodyweightLb,
      contribute: fitnessTestSubmissions.contribute,
      updatedAt: fitnessTestSubmissions.updatedAt,
    })
    .from(fitnessTestSubmissions)
    .innerJoin(fitnessTestEvents, eq(fitnessTestSubmissions.eventId, fitnessTestEvents.id))
    .where(submissionId ? and(owner, eq(fitnessTestSubmissions.id, submissionId)) : owner);
  if (!subs.length) return [];
  const results = await db
    .select()
    .from(fitnessTestResults)
    .where(inArray(fitnessTestResults.submissionId, subs.map((s) => s.id)));
  return subs
    .map((s) => ({
      ...s,
      profile: {
        sex: s.sex as Sex,
        ageGroup: s.ageGroup as AthleteProfile["ageGroup"],
        ...(s.age !== null ? { age: s.age } : {}),
        ...(s.bodyweightLb !== null ? { bodyweightLb: s.bodyweightLb } : {}),
      } satisfies AthleteProfile,
      results: results
        .filter((r) => r.submissionId === s.id)
        .map((r) => ({ test: r.testId as TestId, input: r.raw as TestInput, flagged: r.flagged, flagReason: r.flagReason, updatedAt: r.updatedAt })),
    }))
    .sort((a, b) => b.eventSlug.localeCompare(a.eventSlug));
}

export async function deleteOwn(who: Requester): Promise<number> {
  let deleted = 0;
  if (who.userId) {
    const r = await db.delete(fitnessTestSubmissions).where(eq(fitnessTestSubmissions.userId, who.userId)).returning({ id: fitnessTestSubmissions.id });
    deleted += r.length;
  }
  if (who.anonId) {
    const r = await db.delete(fitnessTestSubmissions).where(eq(fitnessTestSubmissions.anonId, who.anonId)).returning({ id: fitnessTestSubmissions.id });
    deleted += r.length;
  }
  return deleted;
}

export async function deleteAnonForEvent(eventId: number, anonId: string): Promise<void> {
  await db.delete(fitnessTestSubmissions).where(and(eq(fitnessTestSubmissions.eventId, eventId), eq(fitnessTestSubmissions.anonId, anonId)));
}

/** Funnel events the client may count (anything else is rejected). */
export const METRIC_EVENTS = [
  "profile_saved",
  "test_saved",
  "summary_partial",
  "summary_full",
  "opt_in",
  "opt_out",
  "sign_in_started",
  "estimate_on",
  "ics_download",
  "export",
  /** Counted by /api/fitness-test/email after a report is sent. */
  "email_report",
] as const;
export type MetricEvent = (typeof METRIC_EVENTS)[number];

export async function countMetric(event: MetricEvent, day = new Date().toISOString().slice(0, 10)) {
  await db
    .insert(fitnessTestDailyCounts)
    .values({ day, event, count: 1 })
    .onConflictDoUpdate({ target: [fitnessTestDailyCounts.day, fitnessTestDailyCounts.event], set: { count: sql`${fitnessTestDailyCounts.count} + 1` } });
}
