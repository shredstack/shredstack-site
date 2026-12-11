/** Library 2027.02's basic movements (D-151, D-152) and new loaded movements (D-153). */
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildIndexes } from "@/lib/movement-library/indexes";
import { validateLibrary } from "@/lib/movement-library/validate";
import { cloneLibrary } from "./helpers";

const issuesMatching = (issues: string[], pattern: RegExp) => {
  assert.ok(issues.some((i) => pattern.test(i)), `expected an issue matching ${pattern}, got:\n${issues.join("\n")}`);
};
const basic = (lib: ReturnType<typeof cloneLibrary>, slug: string) => lib.tables.basic_movements!.find((b) => b.slug === slug)!;

test("every name the PushPress MCP reported as 'not in our library' now resolves to a basic or loaded movement", () => {
  const { indexes } = buildIndexes(cloneLibrary());
  // The MCP's tags.py names that fell into other_movements before 2027.02.
  const expected: Record<string, [string, string]> = {
    "v up": ["basic", "v-up"],
    "air squat": ["basic", "air-squat"],
    bike: ["basic", "bike"],
    carry: ["basic", "carry"],
    "clean and jerk": ["loaded", "clean-and-jerk"],
    "dumbbell press": ["loaded", "dumbbell-generic"],
    "goblet squat": ["loaded", "kettlebell-generic"],
    "ground to overhead": ["loaded", "ground-to-overhead"],
    "hip extension": ["basic", "hip-extension"],
    "hollow rock": ["basic", "hollow-rock"],
    jerk: ["loaded", "jerk"],
    "jumping pull up": ["basic", "jumping-pull-up"],
    "kettlebell clean": ["loaded", "kettlebell-generic"],
    "kettlebell snatch": ["loaded", "kettlebell-generic"],
    "kettlebell deadlift": ["loaded", "kettlebell-generic"],
    lunge: ["basic", "lunge"],
    plank: ["basic", "plank"],
    "ring row": ["basic", "ring-row"],
    row: ["basic", "row"],
    run: ["basic", "run"],
    "single under": ["basic", "single-under"],
    "sit up": ["basic", "sit-up"],
    ski: ["basic", "ski"],
    sled: ["basic", "sled"],
    "step up": ["basic", "step-up"],
    "sumo deadlift high pull": ["loaded", "sumo-deadlift-high-pull"],
    "turkish get up": ["loaded", "turkish-get-up"],
  };
  for (const [phrase, [kind, slug]] of Object.entries(expected)) {
    const got = kind === "basic" ? indexes.alias_to_basic_movement?.[phrase] : indexes.alias_to_loaded_movement[phrase];
    assert.equal(got, slug, phrase);
  }
});

test("a basic phrase can also be a step alias (what was done when scaling), never a ladder or loaded movement name", () => {
  const { indexes } = buildIndexes(cloneLibrary());
  assert.equal(indexes.alias_to_basic_movement?.["ring rows"], "ring-row");
  assert.deepEqual(indexes.alias_to_step["ring rows"], ["pu.ring-row-feet-back", "pu.ring-row-feet-under"], "still reads a scaled pull-up");
  assert.deepEqual(indexes.alias_to_step["singles"], ["du.single"]);

  const lib = cloneLibrary();
  basic(lib, "ring-row").aliases.push("toes to bar");
  issuesMatching(validateLibrary(lib), /alias_to_basic_movement: "toes to bar" \(ring-row\) also names the ladder movement toes-to-bar/);
  const lib2 = cloneLibrary();
  basic(lib2, "run").aliases.push("thruster");
  issuesMatching(validateLibrary(lib2), /alias_to_basic_movement: "thruster" \(run\) also names the loaded movement thruster/);
});

test("basic-movement rules: unique slugs, no clash with a ladder or loaded slug, a real related step, domains that sum to 1, a known source", () => {
  const lib = cloneLibrary();
  lib.tables.basic_movements!.push(structuredClone(basic(lib, "run")));
  issuesMatching(validateLibrary(lib), /basic-movements: slug "run" is used more than once/);

  const lib2 = cloneLibrary();
  basic(lib2, "plank").slug = "thruster";
  issuesMatching(validateLibrary(lib2), /basic-movements thruster: slug is also a loaded movement/);

  const lib3 = cloneLibrary();
  basic(lib3, "ring-row").related_step = "pu.nope";
  issuesMatching(validateLibrary(lib3), /basic-movements ring-row: related_step "pu\.nope" isn't a step/);

  const lib4 = cloneLibrary();
  basic(lib4, "sit-up").domains = { stamina: 0.5 };
  issuesMatching(validateLibrary(lib4), /basic-movements sit-up: domains sum to 0\.50/);

  const lib5 = cloneLibrary();
  basic(lib5, "ski").source_id = "nowhere";
  issuesMatching(validateLibrary(lib5), /basic-movements ski: source_id "nowhere" isn't in tables\/sources\.yaml/);

  const lib6 = cloneLibrary();
  basic(lib6, "single-under").related_step = "pis.heel-wrapped";
  issuesMatching(validateLibrary(lib6), /related_step "pis\.heel-wrapped" is retired/);
});

test("the new loaded movements' sourced loads and related lifts", () => {
  const lib = cloneLibrary();
  const loaded = new Map(lib.tables.loaded_movements.map((l) => [l.slug, l]));
  assert.deepEqual(loaded.get("clean-and-jerk")!.common_rx_lb, { female: 95, male: 135 }, "Grace");
  assert.equal(loaded.get("clean-and-jerk")!.source_id, "crossfit-wod-260921-grace");
  assert.deepEqual(loaded.get("sumo-deadlift-high-pull")!.common_rx_lb, { female: 55, male: 75 }, "Fight Gone Bad");
  assert.equal(loaded.get("jerk")!.related_lift, "jerk");
  assert.equal(loaded.get("jerk")!.common_rx_lb, undefined, "no source for a jerk's common RX");
  assert.equal(loaded.get("kettlebell-generic")!.implement, "kettlebell");
  assert.equal(loaded.get("turkish-get-up")!.implement, "kettlebell");
});
