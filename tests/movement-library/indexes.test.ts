/** Spec §10 "Index build". */
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildIndexes } from "@/lib/movement-library/indexes";
import { normalizePhrase, phraseVariants, pluralize } from "@/lib/movement-library/normalize";
import { cloneLibrary } from "./helpers";

const { indexes } = buildIndexes(cloneLibrary());
const stepFor = (phrase: string) => indexes.alias_to_step[normalizePhrase(phrase)];
const movementFor = (phrase: string) => indexes.alias_to_movement[normalizePhrase(phrase)];

test('"Box MU", "box-mu" and "box mu" all resolve to rmu.box', () => {
  for (const phrase of ["Box MU", "box-mu", "box mu"]) assert.deepEqual(stepFor(phrase), ["rmu.box"], phrase);
  // The precomputed variants mean a plain lowercase lookup works too, without normalizing.
  for (const key of ["box mu", "box-mu", "boxmu", "box mus"]) assert.deepEqual(indexes.alias_to_step[key], ["rmu.box"], key);
});

test('"T2B" and "ttb" resolve to toes-to-bar', () => {
  assert.equal(movementFor("T2B"), "toes-to-bar");
  assert.equal(movementFor("ttb"), "toes-to-bar");
  assert.equal(indexes.alias_to_movement["t2b"], "toes-to-bar");
  assert.equal(indexes.alias_to_movement["toes-to-bars"], "toes-to-bar");
});

test("ambiguous phrases return every candidate step", () => {
  assert.deepEqual(stepFor("banded pull-ups"), ["pu.band-heavy", "pu.band-light"]);
  assert.deepEqual(stepFor("pike"), ["hspu.pike-box-feet", "hspu.pike-box-knees", "hspu.pike-floor"]);
  assert.deepEqual(stepFor("box pike HSPU"), ["hspu.pike-box-feet"]);
});

test("movement names map to their RX step", () => {
  assert.ok(stepFor("pull-ups").includes("pu.kipping"));
  assert.deepEqual(stepFor("ring dips"), ["rd.full"]);
});

test("abbreviations, lifts, loaded movements and benchmarks are indexed", () => {
  assert.deepEqual(stepFor("JMU"), ["rmu.jumping"]);
  assert.deepEqual(stepFor("su"), ["du.single"]);
  assert.equal(movementFor("DUs"), "double-under");
  assert.equal(indexes.alias_to_lift[normalizePhrase("C&J")], "clean-and-jerk");
  assert.equal(indexes.alias_to_loaded_movement[normalizePhrase("KBS")], "kettlebell-swing");
  assert.equal(indexes.alias_to_benchmark[normalizePhrase("row_2000m")], "row-2000m");
  assert.equal(indexes.alias_to_benchmark["fran"], "fran");
});

test("normalization", () => {
  assert.equal(normalizePhrase("  Toes-To-Bar’s  "), "toes to bars");
  assert.equal(normalizePhrase("C&J"), "c and j");
  assert.equal(normalizePhrase("couldn't"), "couldnt");
  assert.deepEqual(phraseVariants("Box MU").sort(), ["box mu", "box mus", "box-mu", "box-mus", "boxmu", "boxmus"]);
});

test("plurals follow English spelling (2027.01 onward)", () => {
  assert.equal(pluralize("pike push ups on box"), "pike push ups on boxes");
  assert.equal(pluralize("squat snatch"), "squat snatches");
  assert.equal(pluralize("bench"), "benches");
  assert.equal(pluralize("hand slash"), "hand slashes");
  assert.equal(pluralize("filthy fifty"), "filthy fifties");
  assert.equal(pluralize("toes to bar"), "toes to bars");
  assert.equal(pluralize("monkey"), "monkeys");
  assert.equal(pluralize("pull ups"), null, "a word already ending in s gets no plural");
  assert.equal(pluralize("row 500"), null, "a number gets no plural");
  assert.ok(phraseVariants("knees on box").includes("kneesonboxes"));
});

test("the current library has no misspelled plural keys", () => {
  for (const [name, index] of Object.entries(indexes))
    for (const key of Object.keys(index))
      assert.doesNotMatch(key, /(x|z|ch|sh)s$|[^aeiou]ys$/, `${name}: "${key}"`);
});
