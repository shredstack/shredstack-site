/** Context building: exclusions, lens routing, priority and the budget (never a silent cut). */
import assert from "node:assert/strict";
import { test } from "node:test";
import { byPriority, changedRanges, changeItem, featureDocsFor, isExcluded, lensesFor, numbered, pack, reviewable } from "../../.github/pr-review/context";
import { change } from "./helpers";

test("generated files, lockfiles, data and binaries are excluded", () => {
  for (const p of [
    "package-lock.json",
    ".github/pr-review/package-lock.json",
    "drizzle/meta/0028_snapshot.json",
    "tests/fixtures/fitness-profile/golden/x.json",
    "public/data/movement-library/2027.02.json",
    "public/documents/Arrow",
    "public/shredstack_logo.png",
  ]) {
    assert.equal(isExcluded(p), true, p);
  }
  for (const p of ["package.json", "drizzle/0028_x.sql", "src/data/partners.ts", "public/pta/index.html", "tests/pr-review/tier.test.ts"]) {
    assert.equal(isExcluded(p), false, p);
  }
  assert.deepEqual(
    reviewable([change("a.ts"), change("b.ts", { binary: true }), change("package-lock.json")]).map((f) => f.path),
    ["a.ts"],
  );
});

test("each file goes to the lenses that own it", () => {
  assert.deepEqual(lensesFor("docs/pr-review/README.md"), ["docs"]);
  assert.deepEqual(lensesFor("CLAUDE.md"), ["docs"]);
  assert.deepEqual(lensesFor("src/content/blog-drafts/post.md"), ["ux"]);
  assert.deepEqual(lensesFor("src/app/tools/page.tsx"), ["correctness", "ux"]);
  assert.deepEqual(lensesFor("src/components/Footer.tsx"), ["correctness", "ux"]);
  assert.deepEqual(lensesFor("src/lib/rate-limit.ts"), ["correctness"]);
  assert.deepEqual(lensesFor("src/app/api/contact/route.ts"), ["correctness"]);
  assert.deepEqual(lensesFor("public/pta/index.html"), ["ux"]);
  assert.deepEqual(lensesFor("drizzle/0030_x.sql"), ["correctness"]);
  assert.deepEqual(lensesFor(".github/workflows/ci.yml"), ["correctness"]);
});

test("feature docs come along when their code changes", () => {
  assert.deepEqual(featureDocsFor(["src/lib/fitness-profile/score/config.ts"]), ["docs/how-fit-are-you/README.md", "docs/how-fit-are-you/decisions.md"]);
  assert.deepEqual(featureDocsFor([".github/pr-review/tier.ts"]), ["docs/pr-review/README.md", "docs/pr-review/decisions.md"]);
  assert.deepEqual(featureDocsFor(["src/lib/fitness-profile/x.ts"], false), ["docs/how-fit-are-you/README.md"]);
  assert.deepEqual(featureDocsFor(["src/components/Footer.tsx"]), []);
});

test("priority: API and schema, then src/lib, then app and components, then docs, then the rest", () => {
  const order = byPriority([
    change("scripts/x.ts"),
    change("docs/a.md"),
    change("src/components/B.tsx"),
    change("src/lib/c.ts"),
    change("src/db/schema.ts"),
    change("src/app/api/z/route.ts"),
  ]).map((f) => f.path);
  assert.deepEqual(order, ["src/app/api/z/route.ts", "src/db/schema.ts", "src/lib/c.ts", "src/components/B.tsx", "docs/a.md", "scripts/x.ts"]);
});

test("numbered lines start at 1 and pad to the widest number", () => {
  const text = Array.from({ length: 10 }, (_, i) => `l${i + 1}`).join("\n");
  const lines = numbered(text).split("\n");
  assert.equal(lines[0], " 1| l1");
  assert.equal(lines[9], "10| l10");
});

test("an added file is sent once; a modified one as diff plus the full file", () => {
  const added = changeItem(change("src/lib/new.ts", { status: "added", content: "export const x = 1;\n" }));
  assert.doesNotMatch(added.full, /--- diff ---/);
  assert.equal(added.fallback, undefined);
  const modified = changeItem(change("src/lib/old.ts"));
  assert.match(modified.full, /--- diff ---[\s\S]*--- current file, numbered ---/);
  assert.match(modified.fallback ?? "", /\[diff only\]/);
});

test("budget: whole, then diff only, then listed as skipped; reference items never listed", () => {
  const big = "x".repeat(5000);
  const items = [
    changeItem(change("src/app/api/a/route.ts", { content: big })),
    changeItem(change("src/lib/b.ts", { content: big })),
    changeItem(change("src/lib/c.ts", { status: "added", content: big })),
    { path: "docs/ref.md", full: "y".repeat(200), optional: true },
  ];
  const p = pack(items, 6000);
  assert.deepEqual(p.included, ["src/app/api/a/route.ts"]);
  assert.deepEqual(p.diffOnly, ["src/lib/b.ts"]);
  assert.deepEqual(p.skipped, ["src/lib/c.ts"]);
  assert.deepEqual(p.references, ["docs/ref.md"]);
  assert.ok(p.bytes <= 6000);

  const tight = pack([{ path: "docs/ref.md", full: "y".repeat(9000), optional: true }], 100);
  assert.deepEqual([tight.skipped, tight.references], [[], []]);
});

test("a modified file too large to read counts as diff only, even when it fits", () => {
  const p = pack([changeItem(change("src/lib/huge.ts", { content: null }))], 100_000);
  assert.deepEqual([p.included, p.diffOnly], [[], ["src/lib/huge.ts"]]);
});

test("changed ranges come from the hunk headers' new side", () => {
  const patch = "@@ -10,3 +12,5 @@ fn\n ctx\n+a\n+b\n ctx\n@@ -40 +44 @@\n-x\n+y\n@@ -60,2 +64,0 @@\n-gone\n-gone";
  assert.deepEqual(changedRanges(change("src/lib/x.ts", { patch })), [
    [12, 16],
    [44, 44],
    [64, 64],
  ]);
  assert.equal(changedRanges(change("src/lib/new.ts", { status: "added" })), null);
});
