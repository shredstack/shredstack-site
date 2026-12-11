/** Stage B: the ladder component, rendered on the server like results-render.test.ts. */
import assert from "node:assert/strict";
import { test } from "node:test";
import * as React from "react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LOCAL_PROFILE_KEYS, LadderWithProfile } from "@/components/tools/movements/LadderWithProfile";
import { MovementLadder, stepDomId } from "@/components/tools/movements/MovementLadder";
import { IMPORT_KEY } from "@/components/tools/fitness-test/import/storage";
import { SELF_REPORT_KEY } from "@/lib/fitness-profile/athlete/local";
import { LADDER_COPY } from "@/lib/movement-pages/copy";
import { bundledMovementLibrary } from "@/lib/movement-pages/bundle";
import { movementView } from "@/lib/movement-pages/view";
import { syntheticLibrary } from "./fixture";

(globalThis as { React?: typeof React }).React = React; // the test runner compiles JSX in classic mode

const view = movementView(syntheticLibrary(), "alpha-pull")!;
const render = (currentStepId?: string | null) =>
  renderToStaticMarkup(createElement(MovementLadder, { movementName: view.name, steps: view.steps, rxStepId: view.rx.stepId, currentStepId, prerequisitesHref: "#prerequisites", drillsHref: "#drills" }));

test("every step is a button with aria-expanded and aria-controls naming its panel, with a visible focus ring", () => {
  const html = render();
  const buttons = [...html.matchAll(/<button type="button" id="([^"]+)-button" aria-expanded="(true|false)" aria-controls="([^"]+)-panel" class="([^"]+)"/g)];
  assert.equal(buttons.length, view.steps.length);
  for (const [, id, , controls, cls] of buttons) {
    assert.equal(id, controls);
    assert.match(html, new RegExp(`id="${controls}-panel" role="region" aria-labelledby="${id}-button"`));
    assert.match(cls, /focus-visible:ring-2/);
  }
  assert.deepEqual(
    buttons.map((b) => b[2]),
    view.steps.map((s) => String(s.id === view.rx.stepId)),
    "only the RX step starts open"
  );
});

test("closed panels stay in the HTML (hidden), so cues read without JavaScript", () => {
  const html = render();
  assert.match(html, new RegExp(`id="${stepDomId("ap.easy")}-panel"[^>]*hidden`));
  assert.match(html, /Easy cue\./);
  assert.match(html, /No coaching cue for this step yet\./, "a step without a cue says so; nothing is invented");
  assert.match(html, /Ready to try Mid pull when/);
  assert.match(html, /This is the hardest step in the library/);
  assert.match(html, /href="#prerequisites"/);
});

test("badges: RX standard, RX variant, Beyond RX", () => {
  const html = render();
  assert.equal((html.match(new RegExp(`>${LADDER_COPY.rxBadge}<`, "g")) ?? []).length, 1);
  assert.equal((html.match(new RegExp(`>${LADDER_COPY.rxVariantBadge}<`, "g")) ?? []).length, 1);
  assert.equal((html.match(new RegExp(`>${LADDER_COPY.beyondBadge}<`, "g")) ?? []).length, 1);
});

test("'You are here' only with a currentStepId; it opens that step and sets aria-current", () => {
  const plain = render();
  assert.doesNotMatch(plain, /You are here/);
  assert.doesNotMatch(plain, /aria-current/);
  assert.equal(render(null), plain);
  const here = render("ap.mid");
  assert.equal((here.match(/aria-current="step"/g) ?? []).length, 1);
  assert.match(here, />You are here</);
});

test("the profile wrapper's first render (the static HTML) is the plain ladder, for everyone", () => {
  const real = movementView(bundledMovementLibrary(), "pull-up")!;
  const props = { movementName: real.name, steps: real.steps, rxStepId: real.rx.stepId, prerequisitesHref: "#prerequisites", drillsHref: "#drills" };
  assert.equal(renderToStaticMarkup(createElement(LadderWithProfile, { slug: real.slug, ...props })), renderToStaticMarkup(createElement(MovementLadder, props)));
});

test("the keys the wrapper checks are the stores' own keys", () => {
  assert.deepEqual([...LOCAL_PROFILE_KEYS], [IMPORT_KEY, SELF_REPORT_KEY]);
});
