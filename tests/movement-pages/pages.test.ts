/**
 * Stage C: every library slug has a page, and what a page shows (steps, sources, structured data) comes from
 * the library. Pages are rendered on the server like results-render.test.ts.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import * as React from "react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MovementPage } from "@/components/tools/movements/MovementPage";
import { stepDomId } from "@/components/tools/movements/MovementLadder";
import { NO_SCRIPT_PREFIXES, beforeSend } from "@/components/SiteAnalytics";
import { getTool, getLandingTools, tools } from "@/data/tools";
import { bundledMovementLibrary } from "@/lib/movement-pages/bundle";
import { movementSitemapEntries } from "@/lib/movement-pages/sitemap";
import { movementView } from "@/lib/movement-pages/view";
import { absoluteUrl } from "@/lib/site";

(globalThis as { React?: typeof React }).React = React; // the test runner compiles JSX in classic mode

const lib = bundledMovementLibrary();
const tool = getTool("crossfit-movements")!;
const published = lib.movements.filter((m) => m.status === "published");
const libraryUrls = new Set(lib.tables.sources.map((s) => s.url));
const libraryStepIds = new Set(lib.movements.flatMap((m) => m.ladder.map((e) => ("ref" in e ? e.ref : e.id))));

const render = (slug: string) => renderToStaticMarkup(createElement(MovementPage, { view: movementView(lib, slug)!, tool }));
const jsonLd = (html: string) => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap((m) => JSON.parse(m[1]) as Record<string, unknown>[]);

test("the route generates exactly the published slugs and nothing else", async () => {
  const route = await import("@/app/tools/crossfit-movements/[slug]/page");
  assert.equal(route.dynamicParams, false, "an unknown slug is a 404");
  assert.deepEqual(route.generateStaticParams().map((p) => p.slug).sort(), published.map((m) => m.slug).sort());
  const og = await import("@/app/tools/crossfit-movements/[slug]/og/route");
  assert.equal(og.dynamicParams, false);
  assert.deepEqual(og.generateStaticParams(), route.generateStaticParams());
});

test("the library is a registered custom tool (D-123), with a canonical path and metadata", async () => {
  assert.equal(tool.customPage, true);
  assert.ok(!getLandingTools().some((t) => t.slug === "crossfit-movements"), "not rendered by the shared /tools/[slug] template");
  assert.ok(getTool("fitness-test")!.related.tools.includes("crossfit-movements"));
  for (const r of tool.related.tools) assert.ok(getTool(r), r);
  const index = await import("@/app/tools/crossfit-movements/page");
  const meta = index.metadata as { alternates: { canonical: string }; openGraph: { images: { url: string }[] } };
  assert.equal(meta.alternates.canonical, absoluteUrl("/tools/crossfit-movements"));
  assert.equal(meta.openGraph.images[0].url, "/tools/crossfit-movements/og");
  const route = await import("@/app/tools/crossfit-movements/[slug]/page");
  const m = (await route.generateMetadata({ params: Promise.resolve({ slug: "pull-up" }) })) as typeof meta;
  assert.equal(m.alternates.canonical, absoluteUrl("/tools/crossfit-movements/pull-up"));
  assert.equal(m.openGraph.images[0].url, "/tools/crossfit-movements/pull-up/og");
});

test("every movement page: its steps are library steps, its external links are library sources, its JSON-LD matches", () => {
  for (const m of published) {
    const html = render(m.slug);
    assert.match(html, new RegExp(`<h1[^>]*>${m.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}: RX standard`));
    const shownSteps = [...html.matchAll(/id="(ladder-[^"]+)-button"/g)].map((x) => x[1]);
    const expected = m.ladder.map((e) => stepDomId("ref" in e ? e.ref : e.id));
    assert.deepEqual(shownSteps, expected, m.slug);
    for (const id of m.ladder.map((e) => ("ref" in e ? e.ref : e.id))) assert.ok(libraryStepIds.has(id));

    const external = [...html.matchAll(/href="(https?:\/\/[^"]+)"/g)].map((x) => x[1].replace(/&amp;/g, "&"));
    assert.ok(external.length > 0, m.slug);
    for (const url of external) assert.ok(libraryUrls.has(url), `${m.slug}: ${url} isn't a library source`);

    const ld = jsonLd(html);
    const article = ld.find((x) => x["@type"] === "Article") as { url: string; citation: { url: string }[] };
    assert.equal(article.url, absoluteUrl(`/tools/crossfit-movements/${m.slug}`));
    for (const c of article.citation) assert.ok(libraryUrls.has(c.url));
    assert.ok(ld.some((x) => x["@type"] === "BreadcrumbList"));
    assert.ok(ld.some((x) => x["@type"] === "FAQPage"));
    assert.match(html, /href="\/tools\/fitness-test"/, "links out to the tool");
    assert.doesNotMatch(html, />You are here</, "the static HTML never has a mark");
    assert.doesNotMatch(html, /aria-current/);
    assert.match(html, /Free tool · CrossFit movement library/);
    assert.match(html, /aria-label="Breadcrumb"/);
  }
});

test("the results page's movement cards link to the movement pages", () => {
  const src = readFileSync("src/components/tools/fitness-test/import/Results.tsx", "utf8");
  assert.match(src, /MOVEMENTS_PATH = "\/tools\/crossfit-movements"/);
  assert.match(src, /href=\{`\$\{MOVEMENTS_PATH\}\/\$\{m\.slug\}`\}/);
  assert.doesNotMatch(src, /Movement page coming soon/);
});

test("sitemap: one canonical entry per movement page; the index comes from the registry", () => {
  const entries = movementSitemapEntries(lib, tool.lastModified);
  assert.deepEqual(entries.map((e) => e.url).sort(), published.map((m) => absoluteUrl(`/tools/crossfit-movements/${m.slug}`)).sort());
  assert.ok(tools.some((t) => t.slug === "crossfit-movements"));
});

test("no analytics script and no page views on the movement pages (D-128)", () => {
  assert.ok(NO_SCRIPT_PREFIXES.includes("/tools/crossfit-movements"));
  const event = (url: string) => beforeSend({ type: "pageview", url } as Parameters<typeof beforeSend>[0]);
  assert.equal(event("https://www.shredstack.net/tools/crossfit-movements/pull-up"), null);
  assert.equal(event("https://www.shredstack.net/tools/crossfit-movements"), null);
  assert.notEqual(event("https://www.shredstack.net/tools/board-size"), null);
});
