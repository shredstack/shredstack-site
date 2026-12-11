/**
 * Phase Q: the questionnaire config (src/data/questionnaire/). Shape is checked by zod when it loads; this
 * checks what zod can't: library slugs, data minimization (only what the scorer uses), gates and sources.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import bundle from "../../public/data/movement-library/2026.12.json";
import { QUESTIONNAIRE, QUESTIONNAIRE_VERSION } from "@/data/questionnaire";
import { QUESTIONNAIRE_CONFIG } from "@/data/questionnaire/items";
import { REFERENCE_SOURCES } from "@/data/reference-data/sources";
import { bundledLibrary } from "@/lib/fitness-profile/bundled-library";
import { METRIC_MAP } from "@/lib/fitness-profile/population/config";
import { ABOUT_KINDS, QuestionnaireConfigSchema } from "@/lib/fitness-profile/questionnaire/schema";

const lib = bundledLibrary();
const librarySources = new Set(((bundle as unknown as { tables: { sources: { id: string }[] } }).tables.sources).map((s) => s.id));
const referenceSources = new Set(REFERENCE_SOURCES.map((s) => s.source_id));

test("the config parses, and its version is the exported one", () => {
  assert.equal(QUESTIONNAIRE.version, QUESTIONNAIRE_VERSION);
  assert.ok(QUESTIONNAIRE.items.length > 20);
});

test("ids are unique; About you has each field exactly once, in the about module", () => {
  const ids = QUESTIONNAIRE.items.map((i) => i.id);
  assert.equal(new Set(ids).size, ids.length);
  const about = QUESTIONNAIRE.items.filter((i) => i.module === "about").map((i) => i.kind);
  assert.deepEqual([...about].sort(), [...ABOUT_KINDS].sort());
});

test("every slug is in the library, and only what the scorer uses is asked (D-092)", () => {
  for (const i of QUESTIONNAIRE.items) {
    if (i.kind === "lift") {
      assert.ok(lib.lifts.has(i.slug!), `${i.id}: unknown lift ${i.slug}`);
      assert.ok(METRIC_MAP[i.slug!], `${i.id}: no population data for ${i.slug}, so it isn't asked`);
    }
    if (i.kind === "benchmark") {
      assert.ok(lib.benchmarks.has(i.slug!), `${i.id}: unknown benchmark ${i.slug}`);
      assert.ok(METRIC_MAP[i.slug!], `${i.id}: no population data for ${i.slug}, so it isn't asked`);
    }
    if (i.kind === "ladder") assert.ok(lib.ladders.has(i.slug!), `${i.id}: ${i.slug} has no ladder`);
  }
  // D-044: a power snatch is never offered as a snatch; no other lift stands in for one with data.
  assert.ok(!QUESTIONNAIRE.items.some((i) => i.slug === "power-snatch" || i.slug === "power-clean" || i.slug === "clean"));
  // Every lift and benchmark with population data is asked somewhere.
  for (const slug of Object.keys(METRIC_MAP)) assert.ok(QUESTIONNAIRE.items.some((i) => i.slug === slug), `${slug} has population data but no question`);
});

test("gates list their follow-ups, and every follow-up names its gate", () => {
  for (const g of QUESTIONNAIRE.items.filter((i) => i.kind === "gate")) {
    for (const o of g.options!) assert.equal(QUESTIONNAIRE.items.find((i) => i.id === o)?.requires?.gate, g.id);
  }
  for (const f of QUESTIONNAIRE.items.filter((i) => i.requires)) assert.ok(QUESTIONNAIRE.items.find((i) => i.id === f.requires!.gate)?.options?.includes(f.id));
});

test("every 'Why we ask' source is a registered reference source or a movement library source", () => {
  for (const i of QUESTIONNAIRE.items) {
    for (const s of i.why.sources) assert.ok(referenceSources.has(s) || librarySources.has(s), `${i.id}: unknown source ${s}`);
  }
});

test("the schema refuses duplicate ids, a dangling gate option and About you kinds outside About you", () => {
  const items = QUESTIONNAIRE_CONFIG.items;
  const dup = { ...QUESTIONNAIRE_CONFIG, items: [...items, items[0]] };
  assert.equal(QuestionnaireConfigSchema.safeParse(dup).success, false);
  const gate = items.find((i) => i.kind === "gate")!;
  const dangling = { ...QUESTIONNAIRE_CONFIG, items: items.map((i) => (i === gate ? { ...i, options: [...i.options!, "bm-murph"] } : i)) };
  assert.equal(QuestionnaireConfigSchema.safeParse(dangling).success, false);
  const misplaced = { ...QUESTIONNAIRE_CONFIG, items: items.map((i) => (i.id === "sex" ? { ...i, module: "strength" as const } : i)) };
  assert.equal(QuestionnaireConfigSchema.safeParse(misplaced).success, false);
});

test("prompts and 'Why we ask' lines pass the no-shaming word list", () => {
  const banned = /\b(can['’]t|cannot|failed|bad|poor|worst|bottom|behind|lacking|weak\w*)\b|below table/i;
  for (const i of QUESTIONNAIRE.items) {
    for (const s of [i.prompt, i.why.text]) assert.doesNotMatch(s.replace(/Fight Gone Bad/g, ""), banned, `${i.id}: ${s}`);
  }
});
