/** Stage A: the movement pages' data, from the real bundled library and from a synthetic one. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { bundledMovementLibrary } from "@/lib/movement-pages/bundle";
import { CUE_NOT_YET, movementPath } from "@/lib/movement-pages/copy";
import { categoryOptions, indexEntries, librarySources, movementSlugs, movementView, searchEntries } from "@/lib/movement-pages/view";
import { syntheticLibrary } from "./fixture";

const real = bundledMovementLibrary();

test("synthetic: drafts are left out; entries are sorted and carry the RX step and step count", () => {
  const entries = indexEntries(syntheticLibrary());
  assert.deepEqual(entries.map((e) => e.slug), ["alpha-pull", "beta-push"]);
  const a = entries[0];
  assert.equal(a.rxStepName, "Full pull");
  assert.equal(a.stepCount, 5, "the deprecated step isn't counted");
  assert.equal(a.href, "/tools/crossfit-movements/alpha-pull");
  assert.equal(a.categoryLabel, "Pulling");
  assert.deepEqual(categoryOptions(entries).map((c) => [c.id, c.count]), [["pull", 1], ["push", 1]]);
});

test("synthetic: search matches names, aliases, abbreviations and step names, word by word", () => {
  const entries = indexEntries(syntheticLibrary());
  const slugs = (q: string, c: Parameters<typeof searchEntries>[2] = null) => searchEntries(entries, q, c).map((e) => e.slug);
  assert.deepEqual(slugs(""), ["alpha-pull", "beta-push"]);
  assert.deepEqual(slugs("ZZ"), ["alpha-pull"]);
  assert.deepEqual(slugs("ap"), ["alpha-pull"]);
  assert.deepEqual(slugs("mid pull"), ["alpha-pull"], "a step alias");
  assert.deepEqual(slugs("green band"), ["alpha-pull", "beta-push"], "a shared step's alias belongs to both ladders");
  assert.deepEqual(slugs("easy"), ["alpha-pull", "beta-push"], "a shared step's name finds both ladders");
  assert.deepEqual(slugs("easy", "push"), ["beta-push"]);
  assert.deepEqual(slugs("full nothing"), []);
});

test("synthetic: the movement view resolves refs, variants, beyond-RX, next steps and sources", () => {
  const v = movementView(syntheticLibrary(), "alpha-pull")!;
  assert.deepEqual(v.steps.map((s) => s.id), ["ap.easy", "ap.mid", "ap.full", "ap.full-alt", "ap.hard"]);
  const by = Object.fromEntries(v.steps.map((s) => [s.id, s]));
  assert.equal(by["ap.full"].isRx, true);
  assert.deepEqual(by["ap.full-alt"].rxVariantOf, { id: "ap.full", name: "Full pull" });
  assert.equal(by["ap.hard"].beyondRx, true);
  assert.equal(by["ap.mid"].cue, null, "no cue in the library, none invented");
  assert.deepEqual(by["ap.easy"].next, { id: "ap.mid", name: "Mid pull" });
  assert.deepEqual(by["ap.full"].next, { id: "ap.hard", name: "Hard pull" }, "a same-level variant is never the next step");
  assert.equal(by["ap.hard"].next, null);
  assert.deepEqual(v.rx, { stepId: "ap.full", stepName: "Full pull", standard: "Pull all the way up.", notes: "A synthetic note." });
  assert.deepEqual(v.sources.map((s) => s.id), ["s-alpha", "s-beta", "s-gamma"], "movement sources, then prerequisite and drill sources, once");
  assert.equal(v.prerequisites[0].evidenceLabel, "Coach consensus");
  assert.deepEqual(v.drills.map((d) => [d.name, d.source?.id ?? null]), [["Hang drill", "s-gamma"], ["Plain drill", null]]);
  assert.match(v.quickAnswer, /scales through 2 steps, from Easy pull up to the RX standard, Full pull, with 1 beyond-RX step after it/);
  assert.equal(v.libraryVersion, "2099.01");

  const b = movementView(syntheticLibrary(), "beta-push")!;
  assert.deepEqual(b.steps[0].sharedFrom, { slug: "alpha-pull", name: "Alpha pull", href: movementPath("alpha-pull") });
  assert.equal(b.steps[0].difficulty, 10, "a shared step takes this ladder's difficulty");
  assert.equal(b.steps[0].isRx, false);
  assert.equal(b.prerequisites.length, 0);

  assert.equal(movementView(syntheticLibrary(), "gamma-draft"), null, "a draft has no page");
  assert.equal(movementView(syntheticLibrary(), "nope"), null);
});

test("synthetic: a source id missing from the sources table is an error, never a made-up link", () => {
  const lib = syntheticLibrary();
  lib.movements[0].sources.push("s-missing");
  assert.throws(() => movementView(lib, "alpha-pull"), /s-missing/);
});

test("real library: every published slug has a view, and every step id a page shows is a library step", () => {
  const slugs = movementSlugs(real);
  assert.equal(slugs.length, real.movements.filter((m) => m.status === "published").length);
  assert.deepEqual(indexEntries(real).map((e) => e.slug).sort(), [...slugs].sort());
  const libraryStepIds = new Set(real.movements.flatMap((m) => m.ladder.flatMap((e) => ("ref" in e ? [] : [e.id]))));
  for (const slug of slugs) {
    const v = movementView(real, slug)!;
    assert.ok(v, slug);
    const ladderIds = real.movements.find((m) => m.slug === slug)!.ladder.map((e) => ("ref" in e ? e.ref : e.id));
    assert.deepEqual(v.steps.map((s) => s.id), ladderIds, `${slug}: the page's ladder is the library's, in order`);
    for (const s of v.steps) {
      assert.ok(libraryStepIds.has(s.id), `${slug}: ${s.id}`);
      if (s.next) assert.ok(libraryStepIds.has(s.next.id));
    }
    assert.equal(v.steps.filter((s) => s.isRx).length, 1, `${slug}: one RX step`);
  }
});

test("real library: every source URL a page shows comes from the library's sources table", () => {
  const urls = new Set(real.tables.sources.map((s) => s.url));
  for (const slug of movementSlugs(real)) for (const s of movementView(real, slug)!.sources) assert.ok(urls.has(s.url), `${slug}: ${s.url}`);
  for (const s of librarySources(real)) assert.ok(urls.has(s.url));
});

test("real library: cues and standards are the library's own text, and the held-back cue isn't shown", () => {
  for (const m of real.movements) {
    const v = movementView(real, m.slug)!;
    assert.equal(v.rx.standard, m.rx.standard);
    for (const s of v.steps) {
      const own = real.movements.flatMap((x) => x.ladder).find((e) => !("ref" in e) && e.id === s.id) as { cue?: string };
      if (CUE_NOT_YET.has(s.id)) {
        assert.equal(s.cue, null);
        assert.equal(s.cueNotYet, true);
      } else assert.equal(s.cue, own.cue ?? null, s.id);
    }
  }
  const pistol = movementView(real, "pistol")!;
  assert.ok(pistol.steps.some((s) => s.id === "pis.heel-wrapped"), "the step stays on the ladder");
});

test("real library: Open frequency is absent in 2026.12, so every page says it's not added yet", () => {
  for (const slug of movementSlugs(real)) {
    const v = movementView(real, slug)!;
    assert.equal(v.notYet.length, 2);
    assert.ok(v.notYet.every((l) => /not added yet|coming once/.test(l)));
  }
});

test("real library: search finds movements by abbreviation and alias", () => {
  const e = indexEntries(real);
  const first = (q: string) => searchEntries(e, q)[0]?.slug;
  assert.equal(first("t2b"), "toes-to-bar");
  assert.equal(first("hspu")?.endsWith("handstand-push-up"), true);
  assert.equal(searchEntries(e, "ring mu").some((x) => x.slug === "ring-muscle-up"), true);
  assert.equal(searchEntries(e, "", "climb").length, 2);
});
