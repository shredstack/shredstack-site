/** Methodology → #population-model (Phase 2b plan, step 6): present, generated from the config, and within the copy rules. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import * as React from "react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PopulationModel } from "@/components/tools/fitness-test/PopulationModel";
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
