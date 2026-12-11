/**
 * The movement pages' own copy passes product.md's no-shaming word list (a sibling of
 * tests/fitness-profile/athlete-copy.test.ts). Library text is shown as published (D-132): it uses "bottom"
 * and "behind" for positions ("the bottom of every rep"), so it's removed before the scan, and everything
 * left (ShredStack's framing, labels, FAQ questions, the registry entry) must pass.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import * as React from "react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import MovementLibraryPage from "@/app/tools/crossfit-movements/page";
import { MovementPage } from "@/components/tools/movements/MovementPage";
import { getTool } from "@/data/tools";
import { bundledMovementLibrary } from "@/lib/movement-pages/bundle";
import { INDEX_COPY, LADDER_COPY, NOT_YET, PAGE_COPY } from "@/lib/movement-pages/copy";
import { movementSlugs, movementView } from "@/lib/movement-pages/view";

(globalThis as { React?: typeof React }).React = React; // the test runner compiles JSX in classic mode

const BANNED = /\b(can['’]t|cannot|failed|bad|poor|worst|bottom|behind|lacking|weak\w*)\b|below table/i;
const lib = bundledMovementLibrary();
const tool = getTool("crossfit-movements")!;

const decode = (s: string) => s.replace(/&#x27;|&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
const text = (html: string) => decode(html.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<[^>]+>/g, "\n"));

/** Every string the library publishes that a page can show, longest first. */
const libraryText = [
  ...new Set(
    lib.movements.flatMap((m) => [
      m.name,
      m.rx.standard,
      m.rx.notes ?? "",
      ...m.aliases,
      ...m.abbreviations,
      ...m.ladder.flatMap((e) => ("ref" in e ? [] : [e.name, e.cue ?? "", ...e.aliases])),
      ...m.prerequisites.flatMap((p) => [p.label, p.target]),
      ...(m.drills ?? []).flatMap((d) => [d.name, d.note ?? ""]),
    ])
  ),
  ...lib.tables.sources.flatMap((s) => [s.title, s.publisher]),
]
  .filter(Boolean)
  .sort((a, b) => b.length - a.length);

function withoutLibraryText(s: string): string {
  let out = s;
  for (const t of libraryText) out = out.split(t).join(" ");
  return out;
}

function assertClean(s: string, where: string) {
  for (const line of s.split("\n").map((l) => l.trim()).filter(Boolean)) assert.doesNotMatch(line, BANNED, `${where}: ${line}`);
}

test("every movement page's own copy passes the word list (FAQ included)", () => {
  for (const slug of movementSlugs(lib)) {
    const view = movementView(lib, slug)!;
    assertClean(withoutLibraryText(text(renderToStaticMarkup(createElement(MovementPage, { view, tool })))), slug);
    for (const f of view.faq) {
      assertClean(f.q, `${slug} FAQ`);
      assertClean(withoutLibraryText(f.a), `${slug} FAQ answer`);
    }
    assertClean(withoutLibraryText(view.quickAnswer), `${slug} quick answer`);
  }
});

test("the index page, the registry entry and the og images pass the word list", () => {
  assertClean(withoutLibraryText(text(renderToStaticMarkup(createElement(MovementLibraryPage)))), "index");
  const entry = [tool.name, tool.tagline, tool.metaTitle, tool.metaDescription, tool.quickAnswer, ...tool.howTo, ...tool.howItWorks, ...tool.howIBuiltIt, ...tool.faq.flatMap((f) => [f.q, f.a]), tool.sarahsBoxTodo ?? ""];
  for (const s of entry) assertClean(s, "registry");
  for (const p of ["src/app/tools/crossfit-movements/og/route.tsx", "src/app/tools/crossfit-movements/[slug]/og/route.tsx", "src/components/tools/movements/MovementLadder.tsx", "src/components/tools/movements/MovementIndex.tsx", "src/components/tools/movements/MovementPage.tsx"]) {
    const src = readFileSync(p, "utf8");
    const strings = [...src.matchAll(/>([^<>{}]*[A-Za-z][^<>{}]*)</g), ...src.matchAll(/"([^"\n]*[A-Za-z ][^"\n]*)"/g), ...src.matchAll(/`([^`\n]*[A-Za-z ][^`\n]*)`/g)].map((m) => m[1]);
    for (const s of strings) assertClean(decode(s), p);
  }
});

test("missing data says 'yet' or 'add', never 'can't'", () => {
  for (const s of [...Object.values(NOT_YET), PAGE_COPY.prereqNone, PAGE_COPY.drillsNone, INDEX_COPY.none, LADDER_COPY.cueNotYet, LADDER_COPY.noCue]) assert.match(s, /\byet\b|\badd/i, s);
});

test("every number on the pages is labelled: difficulty is ShredStack judgment, the profile rule names its constant's value", () => {
  assert.match(LADDER_COPY.difficultyNote, /ShredStack judgment/);
  assert.match(LADDER_COPY.nextStepJudgment, /ShredStack judgment/);
  assert.doesNotMatch(LADDER_COPY.nextStep("X"), /\d/, "the next-step sentence has no invented numbers");
  for (const slug of movementSlugs(lib)) assert.match(movementView(lib, slug)!.quickAnswer, /difficulty numbers are ShredStack judgment/);
});
