/** Methodology → #population-model (Phase 2b plan, step 6): present, generated from the config, and within the copy rules. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import * as React from "react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PopulationModel } from "@/components/tools/fitness-test/PopulationModel";
import { EveryoneModel } from "@/components/tools/fitness-test/EveryoneModel";
import { bundledLibrary } from "@/lib/fitness-profile/bundled-library";
import * as C from "@/lib/fitness-profile/population/config";

(globalThis as { React?: typeof React }).React = React; // the test runner compiles JSX in classic mode

test("the methodology page has the #population-model section before Data sources", () => {
  const page = readFileSync("src/app/tools/fitness-test/methodology/page.tsx", "utf8");
  assert.match(page, /<SectionHeading id="population-model">/);
  assert.match(page, /<PopulationModel \/>/);
  assert.ok(page.indexOf('id="population-model"') < page.indexOf('id="data-sources"'));
});

test("the section lists every metric, links each table to its source anchor, and reads its numbers from the config", () => {
  const html = renderToStaticMarkup(createElement(PopulationModel));
  const lib = bundledLibrary();
  for (const slug of Object.keys(C.METRIC_MAP)) assert.ok(html.includes((lib.lifts.get(slug)?.name ?? lib.benchmarks.get(slug)!.name).replace(/&/g, "&amp;")), slug);
  assert.match(html, /href="#source-kaggle-crossfit-athletes"/);
  assert.match(html, /href="#source-openpowerlifting"/);
  assert.match(html, /href="#source-mangine-2018"/);
  assert.match(html, /href="#source-vickers-vertosick-2016"/);
  assert.ok(html.includes(`lift ${C.ITEM_VARIANCE.lift}`));
  assert.ok(html.includes(`${C.DRIFT_Z2_PER_YEAR} per year`));
  for (const b of Object.values(C.TIER_BANDS)) assert.ok(html.includes(`${b!.band[0]}–${b!.band[1]}`));
  // "weak" appears only in the explanation of CrossFit's "weakest link" (product.md copy rules).
  const text = html.replace(/<[^>]+>/g, " ").replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, "&");
  assert.equal((text.match(/\bweak\w*/gi) ?? []).length, 1);
  assert.match(text, /call this your “weakest link”/);
  assert.doesNotMatch(text.replace(/Fight Gone Bad/g, ""), /\b(can['’]t|cannot|failed|bad|poor|worst|bottom|behind|lacking)\b/i);
});

test("#everyone-cardio (Phase 5 PR A): before the population model, its numbers from the config, the source linked, within the copy rules", () => {
  const page = readFileSync("src/app/tools/fitness-test/methodology/page.tsx", "utf8");
  assert.match(page, /<SectionHeading id="everyone-cardio">/);
  assert.match(page, /<EveryoneModel \/>/);
  assert.ok(page.indexOf('id="everyone-cardio"') < page.indexOf('id="population-model"'));
  const html = renderToStaticMarkup(createElement(EveryoneModel));
  const text = html.replace(/<[^>]+>/g, " ").replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");
  assert.match(html, /href="#source-mandsager-2018"/);
  assert.ok(text.includes(`last ${C.VO2_MAX_AGE_MONTHS} months`));
  assert.ok(text.includes(`plus or minus ${C.VO2_BAND_ML_KG_MIN} mL/kg/min`));
  assert.ok(text.includes("about 38.3 mL/kg/min"), "the 25:00 example comes from the formula");
  for (const l of ["Building", "Typical", "Above typical", "Well above typical", "Exceptional"]) assert.ok(text.includes(l), l);
  assert.match(text, /18–34 → 20–29/);
  assert.match(text, /60\+ → 60–69|60 and over → 60–69/);
  assert.match(text, /isn.t .the average American./);
  assert.doesNotMatch(text, /\b(can['’]t|cannot|failed|bad|poor|worst|bottom|behind|lacking|weak\w*)\b/i);
});

test("#health-and-habits (Phase 5 PR B): before Data sources, its numbers from the config, the new source linked, within the copy rules", async () => {
  const { HealthModel } = await import("@/components/tools/fitness-test/HealthModel");
  const H = await import("@/lib/fitness-profile/health/config");
  const page = readFileSync("src/app/tools/fitness-test/methodology/page.tsx", "utf8");
  assert.match(page, /<SectionHeading id="health-and-habits">/);
  assert.match(page, /<HealthModel \/>/);
  assert.ok(page.indexOf('id="health-and-habits"') < page.indexOf('id="data-sources"'));
  assert.doesNotMatch(page, /FITNESS_HEALTH_SAVING/, "the switch's name stays off the public page");
  const html = renderToStaticMarkup(createElement(HealthModel));
  const text = html.replace(/<[^>]+>/g, " ").replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");
  assert.match(html, /href="#source-ostchega-2011"/);
  assert.ok(text.includes(`Normal under ${H.BP_CATEGORIES[0].systolicBelow}/${H.BP_CATEGORIES[0].diastolicBelow}`));
  assert.ok(text.includes(`above ${H.BP_SEVERE.systolicAbove}/${H.BP_SEVERE.diastolicAbove}`));
  assert.ok(text.includes(`${H.SLEEP_RECOMMENDED_HOURS} or more hours`));
  assert.ok(text.includes(`${H.PAG_AEROBIC_MINUTES} minutes a week`));
  assert.ok(text.includes(`${H.US_MEET_BOTH_PAG.percent}%`));
  assert.ok(text.includes(`n of ${H.HEART_MEASURES.length} measures`));
  assert.ok(text.includes(`at most ${H.HEART_MEASURES.length - H.NEVER_SCORED.length} of ${H.HEART_MEASURES.length}`));
  assert.ok(text.includes(H.SUPPORT_LINKS_CHECKED));
  assert.match(text, /never change a fitness score/);
  assert.match(text, /prediabetes range \( ?\d+–\d+, or \d\.\d–\d\.\d%\)/, "no floating-point noise in the A1c range");
  assert.doesNotMatch(text, /\b(can['’]t|cannot|failed|bad|poor|worst|bottom|behind|lacking|weak\w*)\b/i);
});

test("the health-data privacy page (Phase 5 PR B): a separate, draft health section that matches the tool", async () => {
  const { CLEAR_BUTTON } = await import("@/lib/fitness-profile/health/copy");
  const page = readFileSync("src/app/health-data-privacy/page.tsx", "utf8").replace(/&ldquo;|&rdquo;/g, '"').replace(/&apos;/g, "'").replace(/\s+/g, " ");
  const at = page.indexOf('<Section title="Health and habit answers (optional, separate)">');
  assert.ok(at > 0);
  const section = page.slice(at, page.indexOf("</Section>", at));
  assert.match(section, /Draft:/);
  assert.ok(section.includes(`"${CLEAR_BUTTON}"`), "quotes the real button");
  assert.match(section, /not linked to your name or email/);
  assert.match(section, /never pre-ticked/);
  assert.match(section, /isn't shown to anyone under 18/);
  assert.doesNotMatch(page, /anonymous/i);
  assert.match(page, /Stopping saving health answers also deletes their saved copy/);
});
