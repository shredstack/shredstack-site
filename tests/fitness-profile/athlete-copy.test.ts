/** Phase 2c: the consent card, saving line and manual entry copy pass product.md's no-shaming word list. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { CONSENT_COPY, SAVING_COPY } from "@/lib/fitness-profile/athlete/copy";
import { SCORE_HINT } from "@/lib/fitness-profile/athlete/manual";

const BANNED = /\b(can['’]t|cannot|failed|bad|poor|worst|bottom|behind|lacking|weak\w*)\b|below table/i;

test("consent and saving copy: no banned words; the card says what's kept, why, what isn't, and how to delete", () => {
  for (const s of [...Object.values(CONSENT_COPY), ...Object.values(SAVING_COPY), ...Object.values(SCORE_HINT)]) assert.doesNotMatch(s, BANNED, s);
  assert.match(CONSENT_COPY.kept, /without your name or email/);
  assert.match(CONSENT_COPY.why, /fairer comparisons for everyone/);
  assert.match(CONSENT_COPY.notKept, /comments/);
  assert.match(CONSENT_COPY.notKept, /month/);
  assert.match(CONSENT_COPY.delete, /Delete/);
  assert.equal(CONSENT_COPY.ageQuestion, "Are you 13 or older?");
});

test("manual entry and the new results strings: no banned words; missing-data messages say what to add", () => {
  const src = ["src/components/tools/fitness-test/manual/ManualEntry.tsx", "src/components/tools/fitness-test/Consent.tsx", "src/components/tools/fitness-test/Account.tsx"].map((p) => readFileSync(p, "utf8")).join("\n");
  // Visible text: JSX text nodes and string literals.
  const strings = [...src.matchAll(/>([^<>{}]*[A-Za-z][^<>{}]*)</g), ...src.matchAll(/"([^"\n]*[A-Za-z ][^"\n]*)"/g)].map((m) => m[1]);
  for (const s of strings) assert.doesNotMatch(s.replace(/&apos;/g, "'"), BANNED, s);
  assert.match(src, /Nothing to show yet\. Add/);
});

test("the questionnaire and landing copy: no banned words; I don't know and Never tried never read as can't", () => {
  const files = [
    "src/components/tools/fitness-test/questions/Questionnaire.tsx",
    "src/components/tools/fitness-test/questions/QuestionCard.tsx",
    "src/components/tools/fitness-test/PathChooser.tsx",
    "src/app/tools/fitness-test/questions/page.tsx",
    "src/lib/fitness-profile/questionnaire/drafts.ts",
    "src/lib/fitness-profile/questionnaire/answers.ts",
  ];
  const src = files.map((p) => readFileSync(p, "utf8")).join("\n");
  const strings = [...src.matchAll(/>([^<>{}]*[A-Za-z][^<>{}]*)</g), ...src.matchAll(/"([^"\n]*[A-Za-z ][^"\n]*)"/g), ...src.matchAll(/`([^`\n]*[A-Za-z ][^`\n]*)`/g)].map((m) => m[1]);
  for (const s of strings) assert.doesNotMatch(s.replace(/&apos;/g, "'"), BANNED, s);
  assert.match(src, /I don&apos;t know|I don't know/);
  assert.match(CONSENT_COPY.kept, /how you train/);
});

test("the health consent card (D-167, Phase 5 PR B): no banned words; 'not linked to your name or email', never 'anonymous'; marked as a draft", async () => {
  const { HEALTH_CONSENT_COPY } = await import("@/lib/fitness-profile/health/copy");
  for (const s of Object.values(HEALTH_CONSENT_COPY)) {
    assert.doesNotMatch(s, BANNED, s);
    assert.doesNotMatch(s, /anonym/i, s);
  }
  assert.match(HEALTH_CONSENT_COPY.notKept, /not linked to your name or email/i);
  assert.match(HEALTH_CONSENT_COPY.draft, /Draft/);
});
