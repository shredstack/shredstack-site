/** Tier selection: labels win, then the auto rules (docs/pr-review D-004, D-005). */
import assert from "node:assert/strict";
import { test } from "node:test";
import { AUTO_THOROUGH_LINES, LABELS } from "../../.github/pr-review/config";
import { highRiskReason, pickTier, tierRaised } from "../../.github/pr-review/tier";
import { change } from "./helpers";

const small = [change("src/components/Footer.tsx")];

test("review:skip wins over every other label", () => {
  const c = pickTier([LABELS.thorough, LABELS.skip, LABELS.full], small, null);
  assert.equal(c.tier, "skip");
});

test("nothing reviewable is a skip, whatever the label", () => {
  assert.equal(pickTier([LABELS.thorough], [], null).tier, "skip");
});

test("review:full is a thorough, forced full pass", () => {
  const c = pickTier([LABELS.full], small, "light");
  assert.deepEqual([c.tier, c.forceFull], ["thorough", true]);
});

test("review:light and review:thorough set the tier", () => {
  assert.equal(pickTier([LABELS.light], [change("src/app/api/x/route.ts")], "thorough").tier, "light");
  assert.equal(pickTier([LABELS.thorough], small, null).tier, "thorough");
});

test("high-risk paths make the auto tier thorough", () => {
  for (const path of [
    "src/app/api/contact/route.ts",
    "src/lib/admin-auth.ts",
    "src/lib/rate-limit.ts",
    "src/db/schema.ts",
    "drizzle/0030_add-thing.sql",
    ".github/workflows/ci.yml",
    "next.config.ts",
    "vercel.json",
  ]) {
    assert.equal(pickTier([], [change(path)], null).tier, "thorough", path);
  }
  assert.equal(pickTier([], [change("drizzle/meta/0030_snapshot.json")], null).tier, "light");
});

test("package.json is high-risk only for a dependency change", () => {
  const dep = change("package.json", { patch: '@@ -1 +1 @@\n-    "openai": "^7.65.0",\n+    "openai": "^7.74.0",' });
  const script = change("package.json", { patch: '@@ -1 +1 @@\n-    "test": "tsx --test",\n+    "test": "tsx --test tests/**/*.test.ts",' });
  assert.match(highRiskReason(dep) ?? "", /dependency/);
  assert.equal(highRiskReason(script), null);
});

test("reading process.env or adding NEXT_PUBLIC_ is high-risk; removing it isn't", () => {
  assert.match(highRiskReason(change("src/lib/x.ts", { patch: "+const k = process.env.SECRET;" })) ?? "", /process\.env/);
  assert.match(highRiskReason(change(".env.example", { patch: "+NEXT_PUBLIC_FLAG=1" })) ?? "", /NEXT_PUBLIC_/);
  assert.equal(highRiskReason(change("src/lib/x.ts", { patch: "-const k = process.env.SECRET;" })), null);
  assert.equal(highRiskReason(change("docs/x.md", { patch: "+set `process.env.X` in Vercel" })), null);
});

test("more than the line threshold makes it thorough", () => {
  const big = [change("src/components/A.tsx", { additions: AUTO_THOROUGH_LINES, deletions: 1 })];
  assert.equal(pickTier([], big, null).tier, "thorough");
  const edge = [change("src/components/A.tsx", { additions: AUTO_THOROUGH_LINES, deletions: 0 })];
  assert.equal(pickTier([], edge, null).tier, "light");
});

test("small and docs-only PRs are light (docs-only used to get no review)", () => {
  assert.equal(pickTier([], small, null).tier, "light");
  assert.equal(pickTier([], [change("docs/how-fit-are-you/README.md")], null).tier, "light");
});

test("re-reviews keep a thorough tier; a raise is detected", () => {
  assert.equal(pickTier([], small, "thorough").tier, "thorough");
  assert.equal(tierRaised("light", "thorough"), true);
  assert.equal(tierRaised("thorough", "light"), false);
  assert.equal(tierRaised(null, "thorough"), false);
});

test("a doc that mentions env handling isn't high-risk", () => {
  assert.equal(highRiskReason(change("docs/x/plan.md", { patch: "+Add `NEXT_PUBLIC_SITE_URL` and read `process.env.X`." })), null);
});
