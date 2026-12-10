/** Spec §4.1 validation rules: unique IDs, one RX, increasing difficulty, alias conflicts, source IDs. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { validateLibrary } from "@/lib/movement-library/validate";
import { cloneLibrary, movement, step } from "./helpers";

const issuesMatching = (issues: string[], pattern: RegExp) => {
  assert.ok(issues.some((i) => pattern.test(i)), `expected an issue matching ${pattern}, got:\n${issues.join("\n")}`);
};

test("the real library has no rule issues", () => {
  assert.deepEqual(validateLibrary(cloneLibrary()), []);
});

test("step ids must be unique across the library", () => {
  const lib = cloneLibrary();
  step(lib, "c2b.strict").id = "pu.kipping";
  issuesMatching(validateLibrary(lib), /step pu\.kipping: step id is also used in .* \(step ids must be unique across the library\)/);
});

test("a step id must start with its movement's prefix", () => {
  const lib = cloneLibrary();
  step(lib, "ls.tuck").id = "lsit.tuck";
  issuesMatching(validateLibrary(lib), /l-sit: step lsit\.tuck: id must start with the movement prefix "ls\."/);
});

test("rx.step_id must name an own step with is_rx: true", () => {
  const lib = cloneLibrary();
  movement(lib, "push-up").rx.step_id = "pup.nope";
  issuesMatching(validateLibrary(lib), /push-up: rx\.step_id "pup\.nope" must be one of this movement's own ladder steps/);

  const lib2 = cloneLibrary();
  step(lib2, "pup.full").is_rx = false;
  issuesMatching(validateLibrary(lib2), /rx step pup\.full must have is_rx: true/);
});

test("only one RX step, unless the extra one is a variant_of it", () => {
  const lib = cloneLibrary();
  step(lib, "pup.knees").is_rx = true;
  issuesMatching(validateLibrary(lib), /pup\.knees: only rx\.step_id \(pup\.full\) may have is_rx: true/);
  // Burpee variants are allowed: same level, declared with variant_of.
  assert.equal(step(cloneLibrary(), "bur.bar-facing").variant_of, "bur.standard");
});

test("difficulty must strictly increase along the ladder", () => {
  const lib = cloneLibrary();
  step(lib, "pu.negative").difficulty = 30;
  issuesMatching(validateLibrary(lib), /pull-up: step pu\.negative: difficulty must increase along the ladder: 30 after pu\.jumping \(35\)/);

  const equal = cloneLibrary();
  step(equal, "pu.negative").difficulty = 35;
  issuesMatching(validateLibrary(equal), /pu\.negative: difficulty must increase/);
});

test("steps above RX must be marked beyond_rx", () => {
  const lib = cloneLibrary();
  delete step(lib, "pu.butterfly").beyond_rx;
  issuesMatching(validateLibrary(lib), /pu\.butterfly: difficulty 110 is above RX \(100\), so set beyond_rx: true/);
});

test("an alias shared by two movements must be declared with ambiguous_with on both steps", () => {
  const lib = cloneLibrary();
  step(lib, "bmu.jumping").aliases.push("Box MU");
  issuesMatching(validateLibrary(lib), /alias_to_step: "box mu" matches bmu\.jumping, rmu\.box/);

  const oneSided = cloneLibrary();
  step(oneSided, "bmu.jumping").aliases.push("box mu");
  step(oneSided, "bmu.jumping").ambiguous_with = ["rmu.box"];
  issuesMatching(validateLibrary(oneSided), /ambiguous_with "rmu\.box", so rmu\.box must list bmu\.jumping too/);
});

test("a movement-level alias can't point at two movements", () => {
  const lib = cloneLibrary();
  movement(lib, "bar-muscle-up").aliases.push("muscle up");
  issuesMatching(validateLibrary(lib), /alias_to_movement: "muscle up" maps to both/);
});

test("every source_id must exist in sources.yaml", () => {
  const lib = cloneLibrary();
  movement(lib, "pistol").sources.push("made-up-source");
  movement(lib, "pull-up").prerequisites[0].source_id = "also-made-up";
  const issues = validateLibrary(lib);
  issuesMatching(issues, /pistol: sources: source_id "made-up-source" isn't in tables\/sources\.yaml/);
  issuesMatching(issues, /pull-up: prerequisites\[0\]: source_id "also-made-up"/);
});

test("refs must point at another movement's step; deprecated steps need a replacement", () => {
  const lib = cloneLibrary();
  movement(lib, "strict-handstand-push-up").ladder[0] = { ref: "hspu.nope", difficulty: 15 };
  issuesMatching(validateLibrary(lib), /ref "hspu\.nope" isn't a step in any movement/);

  const dep = cloneLibrary();
  step(dep, "du.attempts").deprecated = true;
  issuesMatching(validateLibrary(dep), /du\.attempts: a deprecated step needs replaced_by/);
});

test("table references must resolve", () => {
  const lib = cloneLibrary();
  lib.tables.abbreviations.push({ abbr: "zzz", expands_to: "nothing", step_id: "pu.nope" });
  lib.tables.loaded_movements[0].related_lift = "not-a-lift";
  lib.tables.bands.step_map[0].light = ["rd.banded"];
  const issues = validateLibrary(lib);
  issuesMatching(issues, /abbreviations "zzz": step_id "pu\.nope" isn't a step/);
  issuesMatching(issues, /related_lift "not-a-lift" isn't in lifts/);
  issuesMatching(issues, /bands: pull-up\.light "rd\.banded" isn't in that movement's ladder/);
});

test("signal phrases must be written normalized", () => {
  const lib = cloneLibrary();
  lib.tables.signals.struggle.push("Couldn't");
  issuesMatching(validateLibrary(lib), /signals\.struggle: "Couldn't" must be written normalized, as "couldnt"/);
});
