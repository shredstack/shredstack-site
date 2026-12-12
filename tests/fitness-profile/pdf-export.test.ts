/**
 * Save as PDF on the results page (docs/how-fit-are-you/product.md#save-as-pdf): the printed element, the print-only
 * header, the button and the "Include health and habits" tick box, what stays out of the PDF, and the scoped print
 * rules. Rendered on the server with synthetic data; the printed look itself is checked by hand (see the doc).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import * as React from "react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Results } from "@/components/tools/fitness-test/import/Results";
import { HealthSection } from "@/components/tools/fitness-test/health/HealthSection";
import { HealthSavingProvider } from "@/components/tools/fitness-test/health/HealthSaving";
import { PDF_COPY, PDF_ROOT, pdfTitle } from "@/components/tools/fitness-test/PdfExport";
import { CONSENT_VERSION } from "@/lib/fitness-profile/athlete/consent";
import type { AthleteStore } from "@/lib/fitness-profile/athlete/local";
import { emptyHealthStore, type HealthStore } from "@/lib/fitness-profile/health";
import * as T from "@/lib/fitness-profile/health/copy";
import { scorePopulation } from "@/lib/fitness-profile/population";
import { score } from "@/lib/fitness-profile/score";
import { allTables, ASOF, FEMALE_35, fixture, lib } from "./population-helpers";

(globalThis as { React?: typeof React }).React = React; // the test runner compiles JSX in classic mode

const noop = () => undefined;
type ResultsProps = Parameters<typeof Results>[0];

function renderResults(extra: Partial<ResultsProps> = {}) {
  const result = score(fixture("synthetic-2b-population"), {}, FEMALE_35, lib, ASOF);
  const population = scorePopulation(result, lib, allTables(), ASOF);
  return renderToStaticMarkup(createElement(Results, { result, population, onRetry: noop, onEdit: noop, onDelete: noop, saveNote: null, syncNote: null, ...extra }));
}

const athlete: AthleteStore = {
  version: 1,
  athlete_id: "00000000-0000-4000-8000-0000000000d1",
  about: { sex: "female", age_group: "35-39", age: 37, bodyweight: 140, units: "lb", is_13_or_older: null },
  consent: { save: "yes", version: CONSENT_VERSION, decided_at: `${ASOF}T00:00:00.000Z` },
  retired_ids: [],
  updated_at: `${ASOF}T00:00:00.000Z`,
};

/** One answer only (a synthetic resting heart rate): everything else unanswered. */
function healthWithOneAnswer(): HealthStore {
  const base = emptyHealthStore(`${ASOF}T00:00:00.000Z`);
  return { ...base, opened: true, answers: { ...base.answers, resting_hr: 58 } };
}

test("the results are the printed element, with a print-only header that carries the note and the link", () => {
  const html = renderResults();
  assert.match(html, new RegExp(`^<div class="${PDF_ROOT} space-y-10">`));
  // `hidden`, so the on-screen spacing (space-y) skips it; the print rules show it.
  assert.match(html, /<header hidden="" class="pdf-only /);
  assert.ok(html.includes(PDF_COPY.note));
  assert.ok(html.includes(PDF_COPY.url));
});

test("Save as PDF sits with the page's actions, all of which stay out of the PDF", () => {
  const html = renderResults();
  assert.match(html, /<span class="[^"]*print:hidden"><span class="[^"]*print:hidden"><button type="button"[^>]*>Save as PDF<\/button>/);
  assert.doesNotMatch(html, new RegExp(PDF_COPY.includeHealth), "no tick box when there are no health answers to include");
});

test("with health answers, an 'Include health and habits' tick box, unticked unless chosen", () => {
  const off = renderResults({ pdfHealth: { checked: false, onChange: noop } });
  assert.match(off, /<input [^>]*type="checkbox"(?![^>]*checked)[^>]*\/>Include health and habits/);
  const on = renderResults({ pdfHealth: { checked: true, onChange: noop } });
  assert.match(on, /<input [^>]*type="checkbox"[^>]*checked=""[^>]*\/>Include health and habits/);
});

test("saving, the account box and the save notes stay out of the PDF", () => {
  const html = renderResults({ saving: createElement("p", null, "SAVING-LINE"), saveNote: "SAVE-NOTE" });
  assert.match(html, /<div class="print:hidden"><p>SAVING-LINE<\/p><\/div>/);
  assert.match(html, /<div class="[^"]*print:hidden" aria-live="polite"><p>SAVE-NOTE<\/p>/);
});

test("health and habits, when included: unanswered questions and empty groups stay out, answered ones print", () => {
  const html = renderToStaticMarkup(
    createElement(HealthSavingProvider, {
      enabled: true,
      children: createElement(HealthSection, { athlete, health: healthWithOneAnswer(), updateHealth: noop, clearHealth: noop }),
    })
  );
  // The answered resting heart rate prints; its unanswered source question doesn't.
  assert.match(html, /<div class="space-y-1 "><label for="h-rhr"/);
  assert.match(html, /<fieldset class="space-y-1.5 print:hidden"><legend id="h-rhr-src"/);
  // A group with nothing answered stays out; the heart group, with an answer, prints.
  assert.match(html, new RegExp(`<div class="[^"]*print:hidden"><h3 class="[^"]*">${T.GROUPS.nicotine}</h3>`));
  assert.doesNotMatch(html, new RegExp(`<div class="[^"]*print:hidden"><h3 class="[^"]*">${T.GROUPS.heart}</h3>`));
  // The health card never prints.
  assert.match(html, /<div class="[^"]*print:hidden" data-testid="health-consent">/);
});

test("the file name the browser suggests", () => {
  assert.equal(pdfTitle("2026-12-11"), "How Fit Are You - ShredStack - 2026-12-11");
});

test("the print rules apply only to a page with the results on it", () => {
  const css = readFileSync("src/app/globals.css", "utf8");
  const print = css.slice(css.indexOf("@media print"));
  assert.match(print, /@page pdf \{\s*margin: 0;/, "a named page, so other pages keep their margins");
  assert.match(print, /\.pdf-root \{\s*page: pdf;/);
  assert.match(print, /html:has\(\.pdf-root\) body \*:not\(:has\(\.pdf-root\)\):not\(\.pdf-root\):not\(\.pdf-root \*\)/);
  // Every rule in the block is scoped to the results.
  const rules = print.match(/^\s{2}[^\s@/}][^{]*\{/gm) ?? [];
  assert.ok(rules.length >= 10, `found ${rules.length} rules`);
  for (const rule of rules) assert.match(rule, /pdf-root/, rule.trim());
});
