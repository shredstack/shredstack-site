/**
 * "Health and habits" copy (Phase 5 PR B): product.md's word list, missing data says "yet" or "add", no "you should",
 * never "anonymous", and D-166's nutrition safety rules. The REDs links are the checked list and nothing else.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import * as T from "@/lib/fitness-profile/health/copy";
import { SUPPORT_LINKS } from "@/lib/fitness-profile/health/config";
import { NUTRITION_OPTIONS, NUTRITION_QUESTIONS } from "@/lib/fitness-profile/health/answers";
import { everyHealthString } from "./health-helpers";

/** product.md "Copy rules" (the same list as population-copy.test.ts and athlete-copy.test.ts). */
export const BANNED = /\b(can['’]t|cannot|failed|bad|poor|worst|bottom|behind|lacking|weak\w*)\b|below table/i;
/** Health copy only: never tell people what to do, never say "anonymous" (D-167: "not linked to your name or email"). */
const HEALTH_BANNED = /\byou should\b|\byou must\b|anonym/i;
/** D-166: no weight, calorie or body-fat targets, no g/kg, no good or bad foods, no ranking against others, no screening. */
const NUTRITION_BANNED = /calori|deficit|g\/kg|grams? per kilo|body[- ]?fat|weight (goal|loss|target)|lose weight|good food|bad food|junk|clean eating|cheat|diet score|rank|percentile|LEAF-Q|SCOFF|screen/i;

test("every health string: no banned words, no 'you should', never 'anonymous'", () => {
  const all = everyHealthString();
  assert.ok(all.length > 150, `found ${all.length}`);
  for (const { text } of all) {
    // The severe blood-pressure text quotes heart.org's symptom list ("numbness, weakness"): a symptom, not a judgment. The one exemption.
    assert.doesNotMatch(text === T.BP_SEVERE_TEXT ? text.replace("numbness, weakness,", "numbness,") : text, BANNED, text);
    assert.doesNotMatch(text, HEALTH_BANNED, text);
  }
});

test("missing-data messages say 'yet' or 'add'", () => {
  for (const { text, missingData } of everyHealthString()) if (missingData) assert.match(text, /\byet\b|\badd\b/i, text);
});

test("nutrition safety (D-166): questions, options, notes, the lead and the REDs note carry no targets, foods judged or rankings", () => {
  const strings = [
    T.NUTRITION_LEAD,
    T.REDS_TITLE,
    T.REDS_TEXT,
    T.REDS_EMERGENCY,
    ...Object.values(T.SUPPORT_LINK_TEXT),
    ...Object.values(T.NUTRITION_NOTES),
    ...NUTRITION_QUESTIONS.flatMap((q) => [T.NUTRITION_QUESTION_COPY[q].label, ...Object.values(T.NUTRITION_QUESTION_COPY[q].options)]),
  ];
  for (const s of strings) assert.doesNotMatch(s, NUTRITION_BANNED, s);
  assert.match(T.NUTRITION_LEAD, /isn't a validated dietary assessment/);
  assert.match(T.NUTRITION_LEAD, /nothing here is scored or compared with anyone else's diet/);
  // Every option the schema accepts has words, and nothing more.
  for (const q of NUTRITION_QUESTIONS) assert.deepEqual(Object.keys(T.NUTRITION_QUESTION_COPY[q].options).sort(), [...NUTRITION_OPTIONS[q]].sort(), q);
  // Feedback compares with US adults or names a guideline; it never says "you should".
  for (const s of Object.values(T.NUTRITION_NOTES)) assert.match(s, /US adults|Guidelines|guidelines|ISSN|Information only/, s);
});

test("the REDs note: a static note with the checked links only (NEDA's helpline closed in 2023)", () => {
  assert.deepEqual(SUPPORT_LINKS.map((l) => l.key).sort(), Object.keys(T.SUPPORT_LINK_TEXT).sort());
  for (const l of SUPPORT_LINKS) assert.match(l.url, /^https:\/\//);
  assert.ok(!SUPPORT_LINKS.some((l) => /nationaleatingdisorders|anad\.org|scaninfo/.test(l.url)));
  assert.match(T.REDS_TEXT, /REDs/);
  assert.match(T.SUPPORT_LINK_TEXT.alliance, /not a crisis line/);
  assert.match(T.SUPPORT_LINK_TEXT["988"], /call or text 988/);
});

test("the consent card: drafts, 'not linked to your name or email', equal choices, the opt-in separate and off", () => {
  const C = T.HEALTH_CONSENT_COPY;
  assert.match(C.draft, /Draft/);
  assert.match(C.notKept, /Not linked to your name or email/);
  assert.match(C.optInNote, /off unless you tick it/);
  assert.match(C.delete, /sends nothing/);
  const section = readFileSync("src/components/tools/fitness-test/health/HealthSection.tsx", "utf8");
  // Two equal buttons, same class; the opt-in is an unticked checkbox bound to the stored value (false by default).
  assert.equal((section.match(/className="btn-secondary" onClick=\{\(\) => void answerCard\("(yes|no)"\)\}/g) ?? []).length, 2);
  assert.match(section, /type="checkbox"[\s\S]{0,80}checked=\{health\.consent\.model_opt_in\}/);
});

test("blood pressure: urgent wording only at the severe level; 'worth discussing with your doctor' outside Normal", () => {
  assert.match(T.BP_SEVERE_TEXT, /180\/120/);
  assert.match(T.BP_SEVERE_TEXT, /call 911/);
  assert.equal(T.BP_DISCUSS, "Worth discussing with your doctor.");
  for (const s of [T.BP_DISCUSS, ...Object.values(T.BP_NAMES), T.BP_OLD, T.BP_ON_MEDS, T.BP_POPULATION]) assert.doesNotMatch(s, /911|emergency|urgent|immediately/i, s);
});

test("the summary is unbranded: 'published AHA thresholds', never the Life's Essential 8 name", () => {
  assert.match(T.SUMMARY_SOURCE, /published AHA thresholds/);
  for (const { text } of everyHealthString()) assert.doesNotMatch(text, /Essential 8|LE8|Life's Essential/i, text);
  const section = readFileSync("src/components/tools/fitness-test/health/HealthSection.tsx", "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
  assert.doesNotMatch(section, /Essential 8|LE8/);
});

test("the cardio estimate from answers (PR B-2): 'about' and 'rough', never 'your VO2max is', the label and notes as drafted", () => {
  const est = T.huntEstimateText(38.4, 49.9, "waist", false);
  assert.match(est, /^Estimated VO2max about 38–50 mL\/kg\/min, from your answers \(age, waist, resting heart rate, exercise\)\.$/);
  assert.match(T.huntEstimateText(38.4, 49.9, "bmi", true), /\(age, height and weight, a typical resting heart rate, exercise\)/);
  assert.match(T.HUNT_ALWAYS_NOTE, /\brough\b/);
  assert.match(T.huntIncomplete(["exercise_days"]), /\brough\b/);
  assert.match(T.HUNT_POINTER, /\brough\b/);
  assert.equal(T.HUNT_LABEL, "Estimated from your answers");
  for (const { text } of everyHealthString()) assert.doesNotMatch(text, /your VO2max is|your fitness is/i, text);
  // The typical-RHR note names the row and a whole-number shift, at least 1.
  assert.equal(T.huntTypicalRhrNote("female", "20-39", 1.35), "You didn't add a resting heart rate, so this uses the typical one for US women aged 20–39. Adding yours can move it by about 1.");
  assert.match(T.huntTypicalRhrNote("male", "40-59", 1.84), /about 2\.$/);
  assert.match(T.huntTypicalRhrNote("male", "40-59", 0.2), /about 1\.$/);
  // Lists read as English.
  assert.equal(T.huntIncomplete(["exercise_minutes", "exercise_intensity", "body"]), "Add a 5 km or 1-mile run time, or add how long a session lasts, how hard you usually go and your waist (or your height, with your bodyweight in About you) in Health and habits below for a rough estimate.");
});

test("the section lead and the policy page (D-197 drafts): CrossFitter scores never change; the estimate isn't saved or sent", () => {
  assert.match(T.SECTION_LEAD, /never change your CrossFitter scores\. With no run time, a few of them give a rough cardio estimate above\./);
  assert.doesNotMatch(T.SECTION_LEAD, /never change any fitness number/);
  assert.equal(T.NEVER_CHANGES_FITNESS, "None of these answers changes your fitness scores, areas or overall.");
  const policy = readFileSync("src/app/health-data-privacy/page.tsx", "utf8").replace(/\s+/g, " ");
  assert.match(policy, /never change your CrossFitter results\. If you have no run time, your browser uses your exercise and body answers to show a rough cardio estimate; that estimate isn&apos;t saved or sent\./);
});
