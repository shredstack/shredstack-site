/** The v2 results page with the population layer, rendered on the server: section order, states and copy. */
import assert from "node:assert/strict";
import { test } from "node:test";
import * as React from "react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Results } from "@/components/tools/fitness-test/import/Results";
import { scorePopulation, type ReferenceTables } from "@/lib/fitness-profile/population";
import * as C from "@/lib/fitness-profile/population/config";
import { CROSSFITTERS_TITLE, EVERYONE_GROUP_NOTE, EVERYONE_NO_RUN, EVERYONE_TITLE, POPULATION_CAVEAT } from "@/lib/fitness-profile/population/copy";
import { score } from "@/lib/fitness-profile/score";
import { allTables, ASOF, bench, FEMALE_35, fixture, lib, profileWith } from "./population-helpers";
import type { FitnessProfile } from "@/lib/contracts/fitness-profile.schema";
import type { SelfReportTest } from "@/lib/fitness-profile/athlete/local";

(globalThis as { React?: typeof React }).React = React; // the test runner compiles JSX in classic mode

function render(tables: ReferenceTables, athlete = FEMALE_35, name: string | FitnessProfile = "synthetic-2b-population", tests?: SelfReportTest[]) {
  const result = score(typeof name === "string" ? fixture(name) : name, {}, athlete, lib, ASOF);
  const population = scorePopulation(result, lib, tables, ASOF, undefined, { tests });
  const noop = () => undefined;
  return renderToStaticMarkup(createElement(Results, { result, population, onRetry: noop, onEdit: noop, onDelete: noop, saveNote: null, syncNote: null }));
}
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");

test("sections in order (Among everyone, your ten skills, then Among CrossFitters); the caveat once; radars, the table alternative and the reference badge links", () => {
  const html = render(allTables());
  const ids = [...html.matchAll(/<h2 id="(fp-[a-z]+)"/g)].map((m) => m[1]);
  assert.deepEqual(ids, ["fp-everyone", "fp-skills", "fp-profile", "fp-strength", "fp-engine", "fp-gymnastics", "fp-loads", "fp-benchmarks", "fp-open", "fp-data"]);
  assert.match(html, new RegExp(`<h2 id="fp-everyone"[^>]*>${EVERYONE_TITLE}</h2>`));
  assert.match(html, new RegExp(`<h2 id="fp-profile"[^>]*>${CROSSFITTERS_TITLE}</h2>`));
  assert.doesNotMatch(html, />Your profile</);
  assert.equal(text(html).split(POPULATION_CAVEAT.replace(/'/g, "'")).length - 1, 1, "caveat shown exactly once");
  assert.match(html, /Most room to grow/);
  assert.equal((html.match(/<svg /g) ?? []).length, 2);
  assert.match(html, /What fed this/);
  assert.match(html, /href="\/tools\/fitness-test\/methodology#source-kaggle-crossfit-athletes"/);
  assert.match(html, /href="\/tools\/fitness-test\/methodology#population-model"/);
  assert.match(text(html), /Reference tables used: crossfit-profiles-2015 2026\.12/);
  assert.doesNotMatch(html, /Population comparisons are coming/);
});

test("loading: Half 1 renders at once with placeholders, and no domain scores yet", () => {
  const html = render({});
  assert.match(html, /Loading comparison data…/);
  assert.match(html, /id="fp-gymnastics"/);
  assert.doesNotMatch(html, /<svg /, "no radar until the tables settle");
});

test("a table that didn't load shows a Retry, is listed in Data & confidence, and never reads as a low score", () => {
  const html = render(allTables({ failed: [C.TABLE.powerlifting] }));
  const t = text(html);
  assert.match(t, /Couldn't load the Raw powerlifters, not CrossFitters comparison\./);
  assert.match(html, />Retry</);
  assert.match(t, /didn't load: opl-raw-sbd/);
});

/**
 * Half 1's prerequisite note, reworded in Phase 2d (D-085) so it passes the word list like everything else.
 * It's pinned by the Half 1 goldens; this checks it still renders.
 */
const HALF1_PREREQ_NOTE = "Seen in your history (your log doesn't show how many unbroken yet).";

test("rendered copy passes the no-shaming word list (the benchmark name 'Fight Gone Bad' aside)", () => {
  const banned = /\b(can['’]t|cannot|failed|bad|poor|worst|bottom|behind|lacking|weak\w*)\b|below table/i;
  assert.match(text(render(allTables(), FEMALE_35, "synthetic-full")), new RegExp(HALF1_PREREQ_NOTE.replace(/[()]/g, "\\$&")));
  for (const html of [render(allTables()), render(allTables({ failed: [C.TABLE.crossfit] })), render(allTables(), { sex: "male", age_group: "60+", bodyweight: null, units: "lb" }), render(allTables(), FEMALE_35, "synthetic-full")]) {
    assert.doesNotMatch(text(html).replace(/Fight Gone Bad/g, ""), banned);
  }
});

test("community (D-106): Community badges link to the methodology, early reads say so, context lines carry a badge", async () => {
  const { readFileSync } = await import("node:fs");
  const { parseCommunityTable } = await import("@/lib/fitness-profile/community/format");
  const { COMMUNITY_TABLE_ID } = await import("@/lib/fitness-profile/community/config");
  const { COMMUNITY_NOTE } = await import("@/lib/fitness-profile/population/copy");
  const table = parseCommunityTable(JSON.parse(readFileSync("tests/fixtures/community/community-synthetic.json", "utf8")));
  const html = render({ ...allTables(), [COMMUNITY_TABLE_ID]: { status: "ok", table } });
  const t = text(html);
  assert.match(html, /href="\/tools\/fitness-test\/methodology#community-profile"/);
  assert.match(t, /Community · n = 36/, "row 2000 m: a full community percentile");
  assert.match(t, /Community · early read · n = 15/, "Cindy: an early read");
  assert.match(t, /Early read: 15 ShredStack athletes so far/);
  assert.match(t, /Among ShredStack athletes: 44th percentile/, "a context line next to a reference result");
  assert.match(t, /Reference tables used: .*community-profiles 2026\.12\.1/);
  assert.equal(t.split(COMMUNITY_NOTE).length - 1, 1, "the community note shows once");
  assert.doesNotMatch(t, /No population data for rowing, ski or bike yet/);
  const without = text(render(allTables()));
  assert.doesNotMatch(without, /Community ·|ShredStack athletes/, "nothing community without a table");
});

// ── Among everyone your age (Phase 5 PR A) ──────────────────────────────────────────────────

test("Among everyone: the cardio card with its label, band, range, compared-with line, both badges and the methodology link", () => {
  const t = text(render(allTables()));
  const html = render(allTables());
  assert.match(t, /Cardio fitness: well above typical/);
  assert.match(t, /Estimated VO2max about 34–44 mL\/kg\/min, from your 5 km \(24:40\)/);
  assert.match(t, /About the 55th–95th percentile of women 30–39 in this group\./);
  assert.match(t, /Compared with women 30–39 · Adults referred for a clinical treadmill test \(Cleveland Clinic, 1991–2014\) · n = 122,007 \(whole study\)/);
  assert.match(t, /Reference · n = 122,007 \(whole study\)/);
  assert.match(html, /href="\/tools\/fitness-test\/methodology#source-mandsager-2018"/);
  assert.match(html, /href="\/tools\/fitness-test\/methodology#everyone-cardio"/);
  assert.ok(t.includes(EVERYONE_GROUP_NOTE.replace(/'/g, "'")));
  assert.match(t, /Reference tables used: .*mandsager-2018-crf 2026\.12/, "listed in Data & confidence");
  assert.ok(t.indexOf("Cardio fitness: well above typical") < t.indexOf(POPULATION_CAVEAT), "Among everyone comes first");
});

test("Among everyone with no run: the 'add a run' line links to manual entry; a mile-only profile shows its note", () => {
  const none = render(allTables(), FEMALE_35, profileWith([], [bench("fran", "6:30")]));
  assert.ok(text(none).includes(EVERYONE_NO_RUN));
  assert.match(none, /href="\/tools\/fitness-test\/manual#mf-benchmarks"[^>]*>Add a run time</);
  const mileOnly = text(render(allTables(), FEMALE_35, profileWith([], [bench("run-1-mile", "7:30")])));
  assert.match(mileOnly, /from your 1-mile run \(7:30\)/);
  assert.match(mileOnly, /From a mile/);
});

test("Among everyone: no sex, under 18, and a table that didn't load (with Retry, on its own card only)", () => {
  assert.match(text(render(allTables(), { ...FEMALE_35, sex: null })), /Add your sex in About you to compare with women or men your age\./);
  assert.match(text(render(allTables(), { ...FEMALE_35, age_group: "u18" })), /The adult comparison starts at 18/);
  const failed = text(render(allTables({ failed: [C.TABLE.everyone] })));
  assert.match(failed, /Couldn't load the Adults referred for a clinical treadmill test \(Cleveland Clinic, 1991–2014\) comparison\. Retry/);
  assert.doesNotMatch(failed, /Results that need it are left out of your profile/, "the CrossFitter sections don't repeat it");
  assert.match(failed, /Most room to grow/, "the CrossFitter sections still score");
});

// ── Among everyone: quick tests, thresholds and the overall (Phase 5 PR C) ──────────────────────

const TESTS: SelfReportTest[] = [
  { test: "grip", value: 64, month: "2026-12" },
  { test: "push_ups", value: 14, month: "2026-12" },
  { test: "sit_and_reach", value: 5, month: "2026-12" },
  { test: "one_leg_stand", value: 1, month: "2026-12" },
  { test: "sitting_rising", value: 8.5, month: "2026-12" },
];

test("quick tests: a card per measure with its reference and Tested now badges, the thresholds, and the overall among everyone", () => {
  const html = render(allTables(), FEMALE_35, "synthetic-2b-population", TESTS);
  const t = text(html);
  assert.match(t, /Overall among everyone your age/);
  assert.match(t, /Overall: (building|typical|above typical|well above typical|exceptional)/);
  assert.match(t, /From 4 skills: Cardio endurance, Stamina, Strength, Flexibility\./);
  assert.match(t, /Strength \(grip\): /);
  assert.match(t, /Compared with women 30–39 · US adults \(NHANES 2011–2014, survey-weighted\) · n = /);
  assert.match(t, /Stamina \(push-ups\): /);
  assert.match(t, /Flexibility \(sit-and-reach\): /);
  assert.match(t, /Sitting-rising test: 8\.5 of 10 \(the 8–10 group\)/);
  assert.match(t, /One-leg stand: held for 10 seconds/);
  assert.match(t, /Tested now/);
  assert.match(html, /href="\/tools\/fitness-test\/methodology#source-nhanes-2011-2014"/);
  assert.match(html, /href="\/tools\/fitness-test\/methodology#everyone-tests"/);
  assert.match(t, /Reference tables used: .*kjaer-2016-msmf 2026\.12/);
  assert.match(t, /Reference tables used: .*nhanes-grip 2026\.12/);
  assert.doesNotMatch(t, /Do the quick tests/, "every measure done: no prompt");
});

test("no quick tests yet: a link to them, and no overall card until a skill besides cardio exists", () => {
  const html = render(allTables());
  assert.match(html, /href="\/tools\/fitness-test\/questions\?open=tests"[^>]*>Do the quick tests</);
  assert.match(text(html), /An overall among everyone needs your cardio fitness and at least one more skill/);
});

test("your ten skills: all ten listed, with everyone and CrossFitter columns and 'not measured yet'", () => {
  const t = text(render(allTables(), FEMALE_35, "synthetic-2b-population", TESTS));
  for (const label of ["Cardio endurance", "Stamina", "Strength", "Flexibility", "Power", "Speed", "Coordination", "Agility", "Balance", "Accuracy"]) assert.ok(t.includes(label), label);
  assert.match(t, /Among everyone Among CrossFitters/);
  assert.match(t, /Not measured yet/);
});

test("quick-test copy passes the no-shaming word list", () => {
  const banned = /\b(can['’]t|cannot|failed|bad|poor|worst|bottom|behind|lacking|weak\w*)\b|below table/i;
  const low: SelfReportTest[] = [
    { test: "grip", value: 20, month: "2026-12" },
    { test: "push_ups", value: 0, month: "2026-12" },
    { test: "sit_and_reach", value: -30, month: "2026-12" },
    { test: "one_leg_stand", value: 0, month: "2026-12" },
    { test: "sitting_rising", value: 2, month: "2026-12" },
  ];
  for (const tests of [TESTS, low]) assert.doesNotMatch(text(render(allTables(), FEMALE_35, "synthetic-2b-population", tests)).replace(/Fight Gone Bad/g, ""), banned);
});
