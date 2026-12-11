/** The bundled library is current, and ladders keep refs at their own difficulty. (Moved from the retired contribution tests, Phase 2d.) */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LIBRARY_CONFIG } from "@/data/movement-library/library.config";
import { PLAUSIBLE } from "@/lib/fitness-profile/athlete/plausible";
import { BUNDLED_LIBRARY_VERSION, bundledLibrary } from "@/lib/fitness-profile/bundled-library";
import { buildLibraryView, difficulty } from "@/lib/fitness-profile/library";
import { cloneLibrary } from "../movement-library/helpers";

const lib = bundledLibrary();

test("the bundled library is the current LIBRARY_CONFIG.version and matches the YAML", () => {
  assert.equal(BUNDLED_LIBRARY_VERSION, LIBRARY_CONFIG.version, "update the import in src/lib/fitness-profile/bundled-library.ts");
  const fromYaml = buildLibraryView({ version: LIBRARY_CONFIG.version, ...cloneLibrary() });
  assert.deepEqual([...fromYaml.ladders], [...lib.ladders]);
});

test("ladders keep refs at this ladder's difficulty (strict HSPU)", () => {
  const strict = lib.ladders.get("strict-handstand-push-up")!;
  const kipping = strict.find((e) => e.id === "hspu.kipping");
  assert.ok(kipping, "strict HSPU reuses kipping HSPU by ref");
  assert.ok(kipping!.difficulty < 100);
  assert.equal(difficulty(lib, "handstand-push-up", "hspu.kipping"), 100);
});

test("plausibility bounds: the ladder's full range, and lift loads from 5 lb", () => {
  assert.deepEqual([PLAUSIBLE.movement_level.min, PLAUSIBLE.movement_level.max], [0, 140]);
  assert.equal(PLAUSIBLE.lift_e1rm.min, 5);
});
