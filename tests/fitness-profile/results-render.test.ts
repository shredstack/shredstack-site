/** The v2 results page with the population layer, rendered on the server: section order, states and copy. */
import assert from "node:assert/strict";
import { test } from "node:test";
import * as React from "react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Results } from "@/components/tools/fitness-test/import/Results";
import { scorePopulation, type ReferenceTables } from "@/lib/fitness-profile/population";
import * as C from "@/lib/fitness-profile/population/config";
import { POPULATION_CAVEAT } from "@/lib/fitness-profile/population/copy";
import { score } from "@/lib/fitness-profile/score";
import { allTables, ASOF, FEMALE_35, fixture, lib } from "./population-helpers";

(globalThis as { React?: typeof React }).React = React; // the test runner compiles JSX in classic mode

function render(tables: ReferenceTables, athlete = FEMALE_35, name = "synthetic-2b-population") {
  const result = score(fixture(name), {}, athlete, lib, ASOF);
  const population = scorePopulation(result, lib, tables, ASOF);
  const noop = () => undefined;
  return renderToStaticMarkup(createElement(Results, { result, population, onRetry: noop, onEdit: noop, onDelete: noop, saveNote: null, syncNote: null }));
}
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");

test("sections in the 2b order; the caveat once; radars, the table alternative and the reference badge links", () => {
  const html = render(allTables());
  const ids = [...html.matchAll(/<h2 id="(fp-[a-z]+)"/g)].map((m) => m[1]);
  assert.deepEqual(ids, ["fp-profile", "fp-strength", "fp-engine", "fp-gymnastics", "fp-loads", "fp-benchmarks", "fp-open", "fp-data"]);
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
