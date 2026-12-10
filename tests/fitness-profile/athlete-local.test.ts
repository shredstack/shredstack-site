/** Phase 2c step 1: the consent model, the two new browser stores, "About you" and the local migration. */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CONSENT_VERSION,
  NO_DECISION,
  aboutForSave,
  aboutIssues,
  ageGate,
  canSave,
  cardNeeded,
  decide,
  migrateLocal,
  parseAthleteStore,
  parseSelfReport,
  type About,
  type AthleteStore,
} from "@/lib/fitness-profile/athlete";

const NOW = "2026-12-10T12:00:00.000Z";
const V1_ID = "11111111-1111-4111-8111-111111111111";
const CONTRIB_ID = "22222222-2222-4222-8222-222222222222";
const NEW_ID = "33333333-3333-4333-8333-333333333333";
const about = (a: Partial<About> = {}): About => ({ sex: "female", age_group: "35-39", age: null, bodyweight: 140, units: "lb", is_13_or_older: null, ...a });

test("consent: nothing is pre-selected, and only a current yes from someone 13 or older may save", () => {
  assert.deepEqual(NO_DECISION, { save: null, version: null, decided_at: null });
  assert.equal(canSave(NO_DECISION, about()), false);
  assert.equal(cardNeeded(NO_DECISION, about()), true);
  const yes = decide("yes", NOW);
  assert.equal(yes.version, CONSENT_VERSION);
  assert.equal(canSave(yes, about()), true);
  assert.equal(cardNeeded(yes, about()), false);
  const no = decide("no", NOW);
  assert.equal(canSave(no, about()), false);
  assert.equal(cardNeeded(no, about()), false, "an answered no isn't asked again");
  const old = { ...yes, version: "2020-01-01" };
  assert.equal(canSave(old, about()), false, "a yes to an older card doesn't save");
  assert.equal(cardNeeded(old, about()), true, "and the card is shown again");
});

test("age gate: under-13s never save; the u18 group is asked first", () => {
  assert.equal(ageGate(about({ age: 12, age_group: "u18" })), "under_13");
  assert.equal(ageGate(about({ age: 13, age_group: "u18" })), "ok");
  assert.equal(ageGate(about({ age_group: "u18" })), "ask");
  assert.equal(ageGate(about({ age_group: "u18", is_13_or_older: true })), "ok");
  assert.equal(ageGate(about({ age_group: "u18", is_13_or_older: false })), "under_13");
  assert.equal(ageGate(about({ age_group: null })), "ok");
  const yes = decide("yes", NOW);
  assert.equal(canSave(yes, about({ age_group: "u18" })), false, "u18 without an answer to the age question");
  assert.equal(cardNeeded(yes, about({ age_group: "u18" })), true);
  assert.equal(canSave(yes, about({ age: 11, age_group: "u18" })), false);
  assert.equal(cardNeeded(NO_DECISION, about({ age: 11, age_group: "u18" })), false, "under-13s get a 'nothing is saved' note, not the card");
});

test("About you: tidied before a save, never failing on an implausible bodyweight", () => {
  assert.deepEqual(aboutIssues(about()), []);
  assert.deepEqual(aboutIssues(about({ age: 40, age_group: "35-39" })), ["age and age group disagree"]);
  assert.equal(aboutIssues(about({ bodyweight: 20 })).length, 1);
  const tidy = aboutForSave(about({ age: 41, age_group: "35-39", bodyweight: 20, is_13_or_older: true }));
  assert.equal(tidy.age_group, "40-44");
  assert.equal(tidy.bodyweight, null);
  assert.equal(tidy.is_13_or_older, null, "the age question is dropped when it doesn't apply");
  assert.equal(aboutForSave(about({ age_group: "u18", is_13_or_older: true })).is_13_or_older, true);
  assert.equal(aboutForSave(about({ bodyweight: 70, units: "kg" })).bodyweight, 70);
});

test("migration: a returning v1 athlete keeps their anonId as the athlete id", () => {
  const m = migrateLocal({ athlete: null, v1: { anonId: V1_ID, units: "lb", profile: { sex: "male", age: 41, ageGroup: "40-44", bodyweightLb: 180 } }, importStore: null, newId: () => NEW_ID, nowIso: NOW });
  assert.equal(m.athlete.athlete_id, V1_ID);
  assert.equal(m.v1AnonId, V1_ID);
  assert.deepEqual(m.athlete.about, { sex: "male", age_group: "40-44", age: 41, bodyweight: 180, units: "lb", is_13_or_older: null });
  assert.deepEqual(m.athlete.consent, NO_DECISION, "consent starts unanswered, even for earlier sharers (D-070)");
  assert.deepEqual(m.athlete.retired_ids, []);
  assert.equal(m.changed, true);
});

test("migration: an import's contribution_id becomes the athlete id when there is no v1 id", () => {
  const m = migrateLocal({ athlete: null, v1: null, importStore: { contribution_id: CONTRIB_ID, athlete: { sex: "female", age_group: "35-39", bodyweight: 63.5, units: "kg" } }, newId: () => NEW_ID, nowIso: NOW });
  assert.equal(m.athlete.athlete_id, CONTRIB_ID);
  assert.equal(m.athlete.about.units, "kg");
  assert.equal(m.athlete.about.bodyweight, 63.5);
  assert.equal(m.dropContributionId, true, "the import store no longer carries its own id");
  assert.deepEqual(m.athlete.retired_ids, []);
});

test("migration: with both ids, v1's wins and the contribution_id is retired (D-069)", () => {
  const m = migrateLocal({ athlete: null, v1: { anonId: V1_ID }, importStore: { contribution_id: CONTRIB_ID, athlete: { sex: "female", age_group: null, bodyweight: null, units: "lb" } }, newId: () => NEW_ID, nowIso: NOW });
  assert.equal(m.athlete.athlete_id, V1_ID);
  assert.deepEqual(m.athlete.retired_ids, [CONTRIB_ID]);
});

test("migration: a fresh browser gets a new id; an existing athlete store is kept and v1 follows it", () => {
  const fresh = migrateLocal({ athlete: null, v1: null, importStore: null, newId: () => NEW_ID, nowIso: NOW });
  assert.equal(fresh.athlete.athlete_id, NEW_ID);
  const again = migrateLocal({ athlete: fresh.athlete, v1: { anonId: V1_ID }, importStore: null, newId: () => "x", nowIso: NOW });
  assert.equal(again.changed, false);
  assert.equal(again.v1AnonId, NEW_ID, "v1's state is rewritten to the athlete id");
  assert.equal(again.athlete, fresh.athlete);
});

test("stores: hand-edited entries are dropped one by one, never the whole store", () => {
  const athlete: AthleteStore = { version: 1, athlete_id: NEW_ID, about: about(), consent: decide("yes", NOW), retired_ids: [], updated_at: NOW };
  assert.deepEqual(parseAthleteStore(JSON.parse(JSON.stringify(athlete))), athlete);
  assert.equal(parseAthleteStore({ ...athlete, athlete_id: "not-a-uuid" }), null);
  const sr = parseSelfReport({
    version: 1,
    lifts: [
      { id: "a", lift: "back-squat", reps: 5, load: 185, unit: "lb", month: "2026-11", max_effort: true },
      { id: "b", lift: "back-squat", reps: 4, load: 185, unit: "lb", month: "2026-11", max_effort: true },
      { id: "c", lift: "deadlift", reps: 1, load: 225, unit: "lb", month: "2026-11-05", max_effort: true },
    ],
    benchmarks: [{ id: "d", slug: "fran", division: "rx", score: "4:30", month: "2026-10" }],
    levels: [
      { slug: "pull-up", step_id: "pu.band-heavy", rx_frequency: null, month: "2026-09" },
      { slug: "pull-up", step_id: "pu.kipping", rx_frequency: "sometimes", month: "2026-12" },
    ],
    answers: [],
    updated_at: NOW,
  })!;
  assert.deepEqual(sr.lifts.map((l) => l.id), ["a"], "4 reps and a day-level month are rejected");
  assert.equal(sr.benchmarks.length, 1);
  assert.deepEqual(sr.levels.map((l) => l.step_id), ["pu.kipping"], "one level per movement, the last wins");
  assert.deepEqual(sr.answers, {});
  assert.equal(parseSelfReport({ version: 2 }), null);
});
