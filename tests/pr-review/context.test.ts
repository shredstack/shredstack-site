/** Context building: exclusions, lens routing, priority and the budget (never a silent cut). */
import assert from "node:assert/strict";
import { test } from "node:test";
import { byPriority, changedRanges, changeItem, featureDocsFor, isExcluded, lensesFor, localImports, numbered, pack, reviewable } from "../../.github/pr-review/context";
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

test("a file too large to read counts as diff only, even when it fits, whether modified or added", () => {
  const p = pack([changeItem(change("src/lib/huge.ts", { content: null })), changeItem(change("src/lib/new-huge.ts", { status: "added", content: null }))], 100_000);
  assert.deepEqual([p.included, p.diffOnly], [[], ["src/lib/huge.ts", "src/lib/new-huge.ts"]]);
});

test("changed lines: added lines and the edges of a pure deletion, not the hunks' context", () => {
  const patch = [
    "@@ -10,3 +12,5 @@ fn",
    " ctx", // 12
    "+a", // 13
    "+b", // 14
    " ctx", // 15
    "@@ -40,3 +44,3 @@",
    " ctx", // 44
    "-x",
    "+y", // 45: a replacement counts only the new line
    " ctx", // 46
    "@@ -60,4 +64,2 @@",
    " ctx", // 64
    "-gone",
    "-gone",
    " ctx", // 65: the lines either side of the gap
    "\\ No newline at end of file",
  ].join("\n");
  assert.deepEqual(changedRanges(change("src/lib/x.ts", { patch })), [
    [13, 14],
    [45, 45],
    [64, 65],
  ]);
  // A zero-count hunk (no context) gives the line before the gap.
  assert.deepEqual(changedRanges(change("src/lib/x.ts", { patch: "@@ -8,2 +7,0 @@\n-a\n-b" })), [[7, 8]]);
  assert.equal(changedRanges(change("src/lib/new.ts", { status: "added" })), null);
});

test("local imports: relative and @/ imports that exist, not packages or folders", () => {
  const files = new Set(["src/lib/blog/links.ts", "src/components/Card.tsx", "src/lib/util/index.ts", "src/components/BlogMarkdown.tsx"]);
  const content = [
    `import Markdown from "react-markdown";`,
    `import { internalPostSlug } from "@/lib/blog/links";`,
    `import Card from './Card';`,
    `import { x } from "../lib/util";`,
    `const lazy = await import("@/lib/missing");`,
  ].join("\n");
  assert.deepEqual(localImports("src/components/BlogMarkdown.tsx", content, (p) => files.has(p)), ["src/lib/blog/links.ts", "src/components/Card.tsx", "src/lib/util/index.ts"]);
  assert.deepEqual(localImports("docs/x.md", content, () => true), [], "only source files");
});
