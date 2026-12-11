/**
 * No-shaming copy (Phase 2b plan, test 8): every string the population copy module can produce is checked
 * against product.md's word list, and missing-data messages say "yet" or "add".
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { AGE_GROUPS } from "@/lib/fitness-test/config";
import * as C from "@/lib/fitness-profile/population/config";
import * as T from "@/lib/fitness-profile/population/copy";
import type { ItemReason } from "@/lib/fitness-profile/population";
import type { Level } from "@/lib/reference-data/lookup";
import { REFERENCE_SOURCES } from "@/data/reference-data/sources";
import { allTables, bench, fixture, lift, population, profileWith } from "./population-helpers";

/** product.md "Copy rules": never these. ("weak" is allowed only in the methodology's "weakest link" note.) */
const BANNED = /\b(can['’]t|cannot|failed|bad|poor|worst|bottom|behind|lacking|weak\w*)\b|below table/i;
const REASONS: ItemReason[] = ["no_reference", "needs_sex", "singles_only", "no_short_set", "scaled", "modified", "interval", "unreadable", "no_slug", "not_enough_evidence"];
const LEVELS: Level[] = ["age_bw", "age", "nearest_age_bw", "nearest_age", "all_ages_bw", "all_ages"];
const SEXES = ["female", "male"] as const;
const AGES = [null, ...AGE_GROUPS.map((g) => g.key)];
const ROW_AGES = ["all", "u18", "18-34", "35-39", "55-59", "55+", "50+", "35+"];

function everyString(): { text: string; missingData: boolean }[] {
  const out: { text: string; missingData: boolean }[] = [];
  const add = (text: string, missingData = false) => out.push({ text, missingData });
  for (const s of [T.POPULATION_CAVEAT, T.ROOM_TO_GROW_HEADING, T.LOADING_TEXT, T.LOWER_BOUND_NOTE, T.RETRY_LABEL, T.MODEL_ONLY_NOTE, T.CLOSE_TOGETHER_HEADING, T.ROOM_NOT_ENOUGH_HEADING, T.LEFT_OUT_UNTIL_LOADED, T.RADAR_LEGEND]) add(s);
  add(T.RADAR_NO_DATA, true);
  for (const b of Object.values(C.TIER_BANDS)) add(T.modelEstimateText(b!.band));
  add(T.ENGINE_LEAD);
  add(T.BENCHMARKS_LEAD);
  add(T.overallFromText(C.DOMAIN_DEFS.slice(0, 3).map((d) => d.label)));
  add(T.NO_DATA_YET, true);
  add(T.OVERALL_NOT_ENOUGH, true);
  add(T.ROOM_NOT_ENOUGH, true);
  for (const reason of REASONS)
    for (const kind of ["lift", "benchmark", "movement"] as const)
      for (const slug of ["snatch", "row-2000m", "murph", "pull-up"]) add(T.reasonText(reason, { name: "Snatch", slug, kind }), true);
  for (const p of [0.4, 1, 2, 3, 11, 12, 13, 21, 22, 23, 50, 99, 99.6])
    for (const clamped of [null, "below_range", "above_range"] as const) for (const lb of [false, true]) add(T.headline(p, clamped, lb));
  for (const sex of SEXES) {
    for (const age of ROW_AGES) for (const band of [null, "140-149lb"]) add(T.comparedWithLine(sex, age, band, "CrossFit Games athletes (2015 profiles)", 12345));
    for (const level of LEVELS)
      for (const athleteAge of AGES)
        for (const rowAge of ROW_AGES)
          for (const oldest of [false, true])
            for (const youngest of [false, true])
              for (const [usesBodyweight, bodyweightKnown, rowBand] of [
                [false, false, null],
                [true, false, null],
                [true, true, null],
                [true, true, "140-149lb"],
              ] as const)
                for (const note of T.matchNotes({ sex, level, athleteAge, rowAge, rowIsOldest: oldest, rowIsYoungest: youngest, usesBodyweight, bodyweightKnown, rowBand }))
                  add(note, /^Add|Add your|yet/.test(note) || /Add/.test(note));
    for (const age of AGES) add(T.overallText(35, 55, sex, age));
  }
  for (const s of REFERENCE_SOURCES) {
    add(T.loadFailedText(s.population_label));
    add(T.contextLoadingText(s.population_label));
    add(T.contextText(s.population_label, T.headline(40, null, false)));
    add(T.fallbackNote(s.population_label));
  }
  const labels = C.DOMAIN_DEFS.map((d) => d.label);
  for (const l of labels) {
    add(T.domainNoDataText(l), true);
    add(T.roomHeading(l));
    add(T.closeTogetherText(l, 45));
    add(T.roomText(30, T.namedResult("Snatch", "85 lb")));
    add(T.roomText(30, null));
  }
  for (let n = 1; n <= labels.length; n++) add(T.addDataText(labels.slice(0, n)), true);
  const suggestions = Object.entries(C.METRIC_MAP).map(([slug, d]) => T.suggestionFor(slug, slug, d.class, Boolean(d.singlesOnly)));
  for (const s of suggestions) add(s);
  for (let n = 0; n <= 2; n++) {
    const s = T.suggestionsText(suggestions.slice(0, n));
    if (s) add(s, true);
  }
  // Among everyone your age (Phase 5 PR A): every label, range shape, note and status message.
  for (const s of [T.EVERYONE_TITLE, T.CROSSFITTERS_TITLE, T.EVERYONE_LEAD, T.EVERYONE_CARDIO_TITLE, T.EVERYONE_GROUP_NOTE, T.EVERYONE_MILE_NOTE, T.EVERYONE_ADD_RUN_LINK, T.EVERYONE_METHOD_LINK]) add(s);
  for (const s of [T.EVERYONE_NO_RUN, T.EVERYONE_NEEDS_SEX, T.EVERYONE_NEEDS_AGE, T.EVERYONE_UNDER_18]) add(s, true);
  for (const l of Object.values(T.EVERYONE_BAND_LABEL)) [l, T.everyoneHeadline(l)].forEach((s) => add(s));
  for (const slug of ["run-5k", "run-1-mile"]) add(T.everyoneEstimateText(33.3, 43.3, slug, "25:00"));
  const ends = [null, "below_range", "above_range"] as const;
  for (const sex of SEXES)
    for (const row of ["18-19", "20-29", "30-39", "60-69", "80+"]) {
      add(T.everyoneComparedWith(sex, row, "Adults referred for a clinical treadmill test (Cleveland Clinic, 1991–2014)", 122007));
      for (const lowEnd of ends) for (const highEnd of ends) add(T.everyoneRangeText({ low: 25, high: 95, lowEnd, highEnd }, sex, row, [25, 97.7]));
      for (const g of ["18-34", "60+"]) add(T.everyoneSpansDecadesNote(sex, row, g));
    }
  // And everything a real run produces, across several athletes and table states.
  const runs = [bench("run-5k", "16:00"), bench("run-5k", "25:00"), bench("run-5k", "55:00")];
  const profiles = [
    fixture("synthetic-full"),
    fixture("synthetic-2b-population"),
    profileWith([lift("snatch", 3, 95), lift("back-squat", 5, 150, "2026-12-01", "strength_part")]),
    ...runs.map((r) => profileWith([], [r])),
    profileWith([], [bench("run-1-mile", "7:30")]),
  ];
  const athletes = [
    { sex: "female", age_group: "35-39", bodyweight: 140, units: "lb" },
    { sex: "female", age_group: "60+", bodyweight: null, units: "lb" },
    { sex: "male", age_group: "18-34", bodyweight: null, units: "lb" },
    { sex: "female", age_group: "u18", bodyweight: null, units: "lb" },
    { sex: "male", age_group: null, bodyweight: null, units: "kg" },
    { sex: null, age_group: null, bodyweight: null, units: "lb" },
  ] as const;
  for (const p of profiles)
    for (const a of athletes)
      for (const tables of [allTables(), allTables({ failed: [C.TABLE.crossfit, C.TABLE.powerlifting, C.TABLE.everyone] }), allTables({ loading: [C.TABLE.everyone] })]) {
        const pop = population(p, { ...a }, tables);
        add(pop.caveat);
        const e = pop.everyone.cardio;
        if (e.message) add(e.message, ["no_run", "needs_sex", "needs_age", "under_18"].includes(e.status));
        [e.headline, e.estimateText, e.rangeText, e.comparison?.comparedWith, e.comparison?.label, ...e.notes].forEach((s) => s && add(s));
        for (const i of pop.items) {
          if (i.message) add(i.message, i.status === "not_eligible");
          if (i.comparison) [i.comparison.headline, i.comparison.comparedWith, ...i.comparison.matchNotes].forEach((s) => add(s));
          i.context.forEach((c) => c.text && add(c.text));
        }
        if (pop.overall) add(pop.overall.text, pop.overall.status === "not_enough_data");
        if (pop.roomToGrow) [pop.roomToGrow.heading, pop.roomToGrow.text].forEach((s) => add(s));
        if (pop.addData) add(pop.addData.text, true);
      }
  return out;
}

test("every population string passes the no-shaming word list", () => {
  const all = everyString();
  assert.ok(all.length > 500, `checked ${all.length} strings`);
  // "Fight Gone Bad" is a benchmark's proper name, the only allowed use of "bad".
  for (const { text } of all) assert.doesNotMatch(text.replace(/Fight Gone Bad|fight-gone-bad/gi, ""), BANNED, text);
});

test("missing-data messages say 'yet' or 'add'", () => {
  for (const { text, missingData } of everyString()) if (missingData) assert.match(text, /\byet\b|\badd\b/i, text);
});

test("the caveat is D-178's wording (D-059 plus a sentence pointing up), the section titles are D-178's, and the heading is 'Most room to grow'", () => {
  const decisions = readFileSync("docs/how-fit-are-you/decisions.md", "utf8");
  assert.ok(decisions.includes(T.POPULATION_CAVEAT), "the caveat matches D-178 word for word");
  const d178 = decisions.split("\n").find((l) => l.includes("**D-178"))!;
  assert.ok(d178.includes(T.POPULATION_CAVEAT) && d178.includes(`“${T.EVERYONE_TITLE}”`) && d178.includes(`“${T.CROSSFITTERS_TITLE}”`), "D-178 quotes the caveat and both titles");
  assert.equal(T.ROOM_TO_GROW_HEADING, "Most room to grow");
});

test("ordinals", () => {
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 111].map(T.ordinal), ["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd", "23rd", "101st", "111th"]);
});

test("Health and habits (Phase 5 PR B): every health string passes the same word list; missing data says what to add", async () => {
  const { everyHealthString } = await import("./health-helpers");
  const { BP_SEVERE_TEXT } = await import("@/lib/fitness-profile/health/copy");
  for (const { text, missingData } of everyHealthString()) {
    // heart.org's symptom list ("numbness, weakness") in the severe blood-pressure text is the one exemption.
    assert.doesNotMatch(text === BP_SEVERE_TEXT ? text.replace("numbness, weakness,", "numbness,") : text, BANNED, text);
    if (missingData) assert.match(text, /\byet\b|\badd\b/i, text);
  }
});
