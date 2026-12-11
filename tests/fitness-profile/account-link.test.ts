/**
 * Accounts, stage A (plans/accounts.md, D-110 to D-120): the pure linking logic, the link card's consent, the
 * restore shapes and the redirect allowlist. Synthetic values only; no database.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  accountView,
  athleteFromRestore,
  formatBenchmarkScore,
  hasLocalData,
  RestoredAthleteSchema,
  RestoreResponseSchema,
  restoredAbout,
  restoredAthlete,
  selfReportEntries,
  selfReportFromRestore,
  type AccountStatus,
  type RestoreAthleteRow,
  type RestoreEvidenceRow,
} from "@/lib/fitness-profile/account/link";
import {
  CONSENT_VERSION,
  LINK_CONSENT_VERSION,
  athleteBody,
  benchmarkOptions,
  canSave,
  cardNeeded,
  emptySelfReport,
  evidenceFromSelfReport,
  ladderMovements,
  ladderOptions,
  latestMonth,
  parseAthleteStore,
  type AthleteStore,
  type SelfReport,
} from "@/lib/fitness-profile/athlete";
import { ACCOUNT_COPY, LINK_COPY, SAVING_COPY } from "@/lib/fitness-profile/athlete/copy";
import { bundledLibrary } from "@/lib/fitness-profile/bundled-library";
import { benchmarkValue } from "@/lib/fitness-profile/score/points";
import { isSafeRedirect } from "@/lib/safe-redirect";

const lib = bundledLibrary();
const ID = "66666666-6666-4666-8666-666666666666";
const NOW = "2026-12-11T18:00:00.000Z";
const BANNED = /\b(can['’]t|cannot|failed|bad|poor|worst|bottom|behind|lacking|weak\w*)\b|below table/i;

const athlete = (o: Partial<AthleteStore> = {}): AthleteStore => ({
  version: 1,
  athlete_id: ID,
  about: { sex: "female", age_group: "35-39", age: null, bodyweight: 140, units: "lb", is_13_or_older: null },
  consent: { save: null, version: null, decided_at: null },
  retired_ids: [],
  updated_at: NOW,
  ...o,
});

// ── Consent ───────────────────────────────────────────────────────────────────────────────────

test("link consent has its own version; the main card's version is unchanged (D-112)", () => {
  assert.equal(CONSENT_VERSION, "2026-12-10.q.draft", "accounts don't bump the main consent card");
  assert.notEqual(LINK_CONSENT_VERSION, CONSENT_VERSION);
  assert.match(LINK_CONSENT_VERSION, /draft/, "the link card is a draft for the lawyer");
});

test("link card and account copy: no banned words; the card says what changes, what doesn't, and how to undo", () => {
  for (const s of [...Object.values(LINK_COPY), ...Object.values(ACCOUNT_COPY), ...Object.values(SAVING_COPY)]) assert.doesNotMatch(s, BANNED, s);
  assert.match(LINK_COPY.what, /email/);
  assert.match(LINK_COPY.notChanged, /community percentiles/);
  assert.match(LINK_COPY.undo, /Unlink/);
  assert.match(LINK_COPY.undo, /Delete my data/);
  assert.match(LINK_COPY.undo, /Signing out keeps everything on this device/);
  assert.match(SAVING_COPY.confirmDeleteLinked, /link to your account/);
});

// ── What the account box shows ────────────────────────────────────────────────────────────────

test("account view: every state (D-110, D-120)", () => {
  const status = (link: "none" | "this" | "other", link_current = true): AccountStatus => ({ signed_in: true, link, link_current });
  const local = (o = {}) => ({ canSave: true, under13: false, hasLocalData: true, ...o });
  assert.equal(accountView(null, local()), "loading");
  assert.equal(accountView({ signed_in: false }, local()), "signed_out");
  assert.equal(accountView({ signed_in: false }, local({ under13: true })), "hidden", "under 13: nothing to link");
  assert.equal(accountView(status("none"), local()), "link_card");
  assert.equal(accountView(status("none"), local({ canSave: false })), "needs_saving", "linking waits for a yes to saving");
  assert.equal(accountView(status("this"), local()), "linked");
  assert.equal(accountView(status("this", false), local()), "link_card", "a newer link card asks again");
  assert.equal(accountView(status("other"), local()), "conflict", "this browser has its own data: the athlete chooses");
  assert.equal(accountView(status("other"), local({ hasLocalData: false, canSave: false })), "restore");
});

test("local data: a yes, entries, an import or test-week results count; an empty browser doesn't", () => {
  const sr: SelfReport = { ...emptySelfReport(NOW), lifts: [{ id: "a", lift: "back-squat", reps: 1, load: 200, unit: "lb", month: "2026-10", max_effort: true }] };
  assert.equal(hasLocalData(athlete(), null, false, false), false);
  assert.equal(hasLocalData(athlete(), emptySelfReport(NOW), false, false), false);
  assert.equal(hasLocalData(athlete({ consent: { save: "yes", version: CONSENT_VERSION, decided_at: NOW } }), null, false, false), true);
  assert.equal(hasLocalData(athlete({ consent: { save: "no", version: CONSENT_VERSION, decided_at: NOW } }), null, false, false), false);
  assert.equal(hasLocalData(athlete(), sr, false, false), true);
  assert.equal(hasLocalData(athlete(), null, true, false), true);
  assert.equal(hasLocalData(athlete(), null, false, true), true);
});

// ── Restore (D-119) ───────────────────────────────────────────────────────────────────────────

const row = (o: Partial<RestoreAthleteRow> = {}): RestoreAthleteRow => ({
  athleteId: ID,
  sex: "female",
  ageGroup: "35-39",
  age: null,
  bodyweightLb: 140,
  units: "lb",
  persona: "crossfit",
  trainingDays: 4,
  trainingAge: "2_5yr",
  consentVersion: CONSENT_VERSION,
  ...o,
});

test("restored About you: units as the athlete uses them; the 13-or-older answer only where the server implies it", () => {
  assert.deepEqual(restoredAbout(row()), { sex: "female", age_group: "35-39", age: null, bodyweight: 140, units: "lb", is_13_or_older: null, persona: "crossfit", training_days: 4, training_age: "2_5yr" });
  assert.equal(restoredAbout(row({ units: "kg", bodyweightLb: 140 })).bodyweight, 63.5);
  assert.equal(restoredAbout(row({ ageGroup: "u18", age: null })).is_13_or_older, true, "a stored u18 without an age said yes to the question");
  assert.equal(restoredAbout(row({ ageGroup: "u18", age: 16 })).is_13_or_older, null);
  assert.equal(restoredAbout(row({ persona: "astronaut", trainingAge: "forever" })).persona, null, "an unknown stored value is left out");
});

/** A synthetic answer store with an entry of every kind and score type manual entry offers. */
function syntheticSelfReport(): SelfReport {
  const benchmarks = benchmarkOptions(lib);
  const pick = (t: string) => benchmarks.find((b) => b.scoreType === t)!;
  const score: Record<string, string> = { time: "4:35", reps: "312", rounds_reps: "15+7", calories: "52" };
  const move = ladderMovements(lib)[0];
  const rx = ladderOptions(lib, move.slug).find((s) => s.isRx)!;
  const move2 = ladderMovements(lib)[1];
  const step2 = ladderOptions(lib, move2.slug)[0];
  return {
    ...emptySelfReport(NOW),
    lifts: [
      { id: "l1", lift: "back-squat", reps: 1, load: 225, unit: "lb", month: "2026-10", max_effort: true },
      { id: "l2", lift: "deadlift", reps: 5, load: 120, unit: "kg", month: "2026-08", max_effort: false, origin: "questionnaire" },
    ],
    benchmarks: ["time", "reps", "rounds_reps", "calories"].map((t, i) => ({ id: `b${i}`, slug: pick(t).slug, division: i % 2 ? "scaled" : "rx", score: score[t], month: "2026-09" })),
    levels: [
      { slug: move.slug, step_id: rx.id, rx_frequency: "most", month: "2026-11" },
      { slug: move2.slug, step_id: step2.id, rx_frequency: null, month: "2026-07" },
    ],
  };
}

const asStored = (sr: SelfReport): RestoreEvidenceRow[] =>
  evidenceFromSelfReport(sr, lib, latestMonth(Date.parse(NOW))).map((r) => ({ kind: r.kind, key: r.key, stepId: r.step_id, value: r.value, unit: r.unit, reps: r.reps, division: r.division, month: r.month, flags: r.flags as Record<string, boolean> }));

test("restored entries are the saved answers: every kind round-trips, ids are new, origin stays on the first device", () => {
  const sr = syntheticSelfReport();
  const back = selfReportEntries(asStored(sr), lib);
  const strip = <T extends { id?: string; origin?: string }>(xs: T[]) => xs.map(({ id: _id, origin: _o, ...x }) => x);
  const byMonth = <T extends { month: string; slug?: string; lift?: string }>(xs: T[]) => [...xs].sort((a, b) => (a.month + (a.slug ?? a.lift)).localeCompare(b.month + (b.slug ?? b.lift)));
  assert.deepEqual(byMonth(strip(back.lifts)), byMonth(strip(sr.lifts)));
  assert.deepEqual(byMonth(strip(back.benchmarks)), byMonth(strip(sr.benchmarks)));
  assert.deepEqual(byMonth(back.levels), byMonth(sr.levels));
  assert.ok(back.lifts.every((l) => /^r-l\d+$/.test(l.id) && !("origin" in l)));
  // And the restored store saves exactly the same evidence as the original.
  const restored = selfReportFromRestore(restoredAthlete(row(), asStored(sr), false, lib), NOW);
  assert.deepEqual(new Set(asStored(restored).map((r) => JSON.stringify(r))), new Set(asStored(sr).map((r) => JSON.stringify(r))));
});

test("benchmark scores are written back as typed: the inverse of the scorer's parser", () => {
  for (const [type, s] of [["time", "0:59"], ["time", "4:35"], ["time", "1:02:03"], ["rounds_reps", "15+7"], ["rounds_reps", "3+0"], ["reps", "312"], ["calories", "52"]] as const) {
    const v = benchmarkValue(s, type)!;
    assert.equal(benchmarkValue(formatBenchmarkScore(v, type)!, type), v, `${type} ${s}`);
  }
  assert.equal(formatBenchmarkScore(4 * 60 + 5, "time"), "4:05");
  assert.equal(formatBenchmarkScore(1, "product"), null);
});

test("the restore response is strict: no email, user id or anything else can ride along", () => {
  const r = restoredAthlete(row(), asStored(syntheticSelfReport()), true, lib);
  assert.ok(RestoredAthleteSchema.safeParse(r).success);
  assert.deepEqual(Object.keys(r).sort(), ["about", "athlete_id", "consent_version", "import_saved", "self_report"]);
  for (const extra of [{ email: "pat@example.com" }, { user_id: 7 }, { import: [] }]) {
    assert.equal(RestoredAthleteSchema.safeParse({ ...r, ...extra }).success, false, JSON.stringify(extra));
  }
  assert.equal(RestoredAthleteSchema.safeParse({ ...r, about: { ...r.about, email: "pat@example.com" } }).success, false);
  assert.equal(RestoreResponseSchema.safeParse({ athlete: null }).success, true);
});

test("the browser after a restore: the account's id and answers, saving on only under the current card, marked was_linked", () => {
  const r = restoredAthlete(row(), [], false, lib);
  const a = athleteFromRestore(r, NOW);
  assert.equal(a.athlete_id, ID);
  assert.equal(a.was_linked, true);
  assert.deepEqual(a.retired_ids, []);
  assert.equal(canSave(a.consent, a.about), true);
  assert.ok(parseAthleteStore(a), "the restored store parses");
  const older = athleteFromRestore(restoredAthlete(row({ consentVersion: "2026-12-10.draft" }), [], false, lib), NOW);
  assert.equal(canSave(older.consent, older.about), false);
  assert.equal(cardNeeded(older.consent, older.about), true, "a yes to an older card shows the card again");
});

test("was_linked: optional in the local store; a linked browser's saves only update (D-115)", () => {
  const a = athlete({ consent: { save: "yes", version: CONSENT_VERSION, decided_at: NOW } });
  const { was_linked: _w, ...old } = a;
  assert.ok(parseAthleteStore(old), "a store from before accounts still parses");
  assert.equal("existing_only" in athleteBody(a), false);
  assert.equal(athleteBody({ ...a, was_linked: true }).existing_only, true);
  assert.equal("existing_only" in athleteBody({ ...a, was_linked: false }), false);
});

// ── Redirects (D-120) ─────────────────────────────────────────────────────────────────────────

test("sign-in may return to the tool's v2 pages, never to an import token link or off-site", () => {
  for (const ok of [
    "/tools/fitness-test",
    "/tools/fitness-test?x=1",
    "/tools/fitness-test#privacy",
    "/tools/fitness-test/manual",
    "/tools/fitness-test/manual?view=results",
    "/tools/fitness-test/questions?view=results",
    "/tools/fitness-test/import",
    "/playground/hyrox-tracker",
  ])
    assert.equal(isSafeRedirect(ok), true, ok);
  for (const bad of [
    "/tools/fitness-test/import/abc123token",
    "/tools/fitness-test/methodology",
    "/tools/fitness-testx",
    "/tools/fitness-test/manualx",
    "//evil.example.com",
    "https://evil.example.com/tools/fitness-test",
    "/tools/fitness-test/manual\\@evil",
    "/tools/fitness-test/manual\n",
    "/",
    null,
    42,
    `/tools/fitness-test/manual?${"a".repeat(200)}`,
  ])
    assert.equal(isSafeRedirect(bad), false, String(bad));
});
