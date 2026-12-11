/**
 * Health and habits on the results page (Phase 5 PR B, step 5b): rendered on the server with synthetic stores.
 * Where the section sits, what it shows with no answers, full answers and "I don't know" everywhere, that it
 * hides under 18, that the consent card appears only when saving is switched on, and that no fitness number
 * changes. Every value here is synthetic.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import * as React from "react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Results } from "@/components/tools/fitness-test/import/Results";
import { HealthSection } from "@/components/tools/fitness-test/health/HealthSection";
import { HealthSavingProvider } from "@/components/tools/fitness-test/health/HealthSaving";
import { CONSENT_VERSION } from "@/lib/fitness-profile/athlete/consent";
import type { AthleteStore, About } from "@/lib/fitness-profile/athlete/local";
import { emptyHealthStore, type HealthAnswers, type HealthStore } from "@/lib/fitness-profile/health";
import { HEALTH_CONSENT_VERSION } from "@/lib/fitness-profile/health/consent";
import { SUPPORT_LINKS } from "@/lib/fitness-profile/health/config";
import * as T from "@/lib/fitness-profile/health/copy";
import { scorePopulation } from "@/lib/fitness-profile/population";
import { score } from "@/lib/fitness-profile/score";
import { ALL_UNKNOWN, FULL } from "./health-helpers";
import { allTables, ASOF, FEMALE_35, fixture, lib } from "./population-helpers";

(globalThis as { React?: typeof React }).React = React; // the test runner compiles JSX in classic mode

const ABOUT: About = { sex: "female", age_group: "35-39", age: 37, bodyweight: 140, units: "lb", is_13_or_older: null };
const athlete = (o: { about?: Partial<About>; saved?: boolean } = {}): AthleteStore => ({
  version: 1,
  athlete_id: "00000000-0000-4000-8000-0000000000b5",
  about: { ...ABOUT, ...o.about },
  consent: o.saved ? { save: "yes", version: CONSENT_VERSION, decided_at: `${ASOF}T00:00:00.000Z` } : { save: null, version: null, decided_at: null },
  retired_ids: [],
  updated_at: `${ASOF}T00:00:00.000Z`,
});
const store = (answers: HealthAnswers | null, o: Partial<HealthStore> = {}): HealthStore => ({
  ...emptyHealthStore(`${ASOF}T00:00:00.000Z`),
  opened: answers !== null,
  ...(answers ? { answers } : {}),
  ...o,
});

const noop = () => undefined;
function render(o: { health?: HealthStore; athlete?: AthleteStore; enabled?: boolean; withHealth?: boolean } = {}) {
  const result = score(fixture("synthetic-2b-population"), {}, FEMALE_35, lib, ASOF);
  const population = scorePopulation(result, lib, allTables(), ASOF);
  const section = createElement(HealthSavingProvider, {
    enabled: o.enabled ?? false,
    children: createElement(HealthSection, { athlete: o.athlete ?? athlete(), health: o.health ?? store(null), updateHealth: noop, clearHealth: noop }),
  });
  return renderToStaticMarkup(
    createElement(Results, { result, population, onRetry: noop, onEdit: noop, onDelete: noop, saveNote: null, syncNote: null, ...(o.withHealth === false ? {} : { health: section }) }),
  );
}
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/\s+/g, " ");
const BANNED = /\b(can['’]t|cannot|failed|bad|poor|worst|bottom|behind|lacking|weak\w*|anonym\w*)\b/i;
const healthPart = (html: string) => html.match(/<section aria-labelledby="fp-health"[\s\S]*?<\/section>(?=\s*<section aria-labelledby="fp-data")/)?.[0] ?? "";
const withoutHealth = (html: string) => html.replace(/<section aria-labelledby="fp-health"[\s\S]*?<\/section>(?=\s*<section aria-labelledby="fp-data")/, "");

test("the section sits just before Data & confidence, collapsed until chosen", () => {
  const html = render();
  const ids = [...html.matchAll(/<h2 id="(fp-[a-z]+)"/g)].map((m) => m[1]);
  assert.deepEqual(ids.slice(-2), ["fp-health", "fp-data"]);
  assert.match(html, new RegExp(`>${T.OPEN_BUTTON}<`));
  assert.doesNotMatch(html, /id="h-rhr"/, "no questions until the athlete opens the section");
  assert.doesNotMatch(html, /data-testid="health-consent"/);
});

test("it never changes a fitness number: the page is identical with and without it, the section aside", () => {
  for (const health of [store(null), store(FULL), store(ALL_UNKNOWN)]) {
    assert.equal(withoutHealth(render({ health, enabled: true, athlete: athlete({ saved: true }) })), render({ withHealth: false }));
  }
});

test("opened with no answers: every group, the empty summary, the REDs note with its checked links, and no consent card", () => {
  const html = render({ health: store(emptyHealthStore(ASOF).answers), enabled: true, athlete: athlete({ saved: true }) });
  const t = text(healthPart(html));
  for (const g of Object.values(T.GROUPS)) assert.ok(t.includes(g), g);
  assert.ok(t.includes(T.SUMMARY_EMPTY));
  assert.ok(t.includes(T.REDS_TITLE));
  for (const l of SUPPORT_LINKS) assert.ok(html.includes(`href="${l.url}"`), l.key);
  assert.doesNotMatch(html, /data-testid="health-consent"/, "nothing to save yet");
  assert.doesNotMatch(t, BANNED);
});

test("full answers: a readout for each answered group, 'n of 8', and the population lines; the RHR line waits for its table", () => {
  const t = text(healthPart(render({ health: store(FULL) })));
  assert.ok(t.includes(T.RHR_LOADING), "before the table loads, RHR reads as loading, never as unavailable");
  assert.doesNotMatch(t, new RegExp(T.RETRY));
  assert.match(t, /of 8/);
  assert.ok(t.includes(T.BP_POPULATION));
  assert.ok(t.includes(T.ACTIVITY_POPULATION));
  assert.ok(t.includes(T.SUMMARY_NOT_COMPARED));
  assert.doesNotMatch(t, BANNED);
});

test("'I don't know' everywhere: nothing is compared, the summary stays empty, and nothing reads as a low score", () => {
  const t = text(healthPart(render({ health: store(ALL_UNKNOWN) })));
  assert.ok(t.includes(T.SUMMARY_EMPTY));
  assert.doesNotMatch(t, /of 8/);
  assert.doesNotMatch(t, BANNED);
});

test("under 18 (an exact age or the u18 group): no section at all", () => {
  for (const about of [{ age: 16, age_group: "u18" as const }, { age: null, age_group: "u18" as const }]) {
    const html = render({ health: store(FULL), athlete: athlete({ about, saved: true }), enabled: true });
    assert.doesNotMatch(html, /fp-health/);
    assert.doesNotMatch(html, /health-section/);
  }
});

test("the consent card: only with saving switched on, the main card a yes, and answers to save; two equal buttons, a draft, nothing pre-ticked", () => {
  const off = render({ health: store(FULL), enabled: false, athlete: athlete({ saved: true }) });
  assert.doesNotMatch(off, /data-testid="health-consent"/, "switch off: no card");
  const notSaved = render({ health: store(FULL), enabled: true, athlete: athlete({ saved: false }) });
  assert.doesNotMatch(notSaved, /data-testid="health-consent"/, "the main card isn't a yes: no card (D-184)");

  const on = render({ health: store(FULL), enabled: true, athlete: athlete({ saved: true }) });
  const card = on.match(/<div[^>]*data-testid="health-consent"[\s\S]*?<\/div><\/div>/)?.[0] ?? "";
  assert.ok(card, "the card shows");
  const t = text(card);
  assert.ok(t.includes(T.HEALTH_CONSENT_COPY.draft));
  assert.match(t, /not linked to your name or email/i);
  assert.doesNotMatch(t, /anonym/i);
  const buttons = [...card.matchAll(/<button type="button" class="([^"]+)"[^>]*>([^<]+)<\/button>/g)];
  assert.deepEqual(buttons.map((b) => b[2]), [T.HEALTH_CONSENT_COPY.yes, T.HEALTH_CONSENT_COPY.no]);
  assert.equal(buttons[0][1], buttons[1][1], "equal weight");
  assert.doesNotMatch(card, /checked/, "nothing pre-ticked");
});

test("after a yes: the opt-in starts unticked and Withdraw is offered; after a no, only the change link", () => {
  const yes = { save: "yes" as const, version: HEALTH_CONSENT_VERSION, decided_at: `${ASOF}T00:00:00.000Z`, model_opt_in: false };
  const html = render({ health: store(FULL, { consent: yes }), enabled: true, athlete: athlete({ saved: true }) });
  assert.match(html, /<input type="checkbox"[^>]*\/>/);
  assert.doesNotMatch(html, /<input type="checkbox"[^>]*checked/);
  assert.ok(text(html).includes(T.HEALTH_CONSENT_COPY.withdraw));

  const no = { ...yes, save: "no" as const };
  const t = text(render({ health: store(FULL, { consent: no }), enabled: true, athlete: athlete({ saved: true }) }));
  assert.ok(t.includes(T.HEALTH_CONSENT_COPY.changeYes));
  assert.doesNotMatch(t, new RegExp(T.HEALTH_CONSENT_COPY.withdraw));
});
