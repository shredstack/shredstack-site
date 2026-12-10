/** v1's test-week results page renders exactly as before Phase 2b: Radar and Tag with v1 inputs match the pre-2b snapshot. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { V1_MARKUP_PATH, v1SharedMarkup } from "./v1-markup";

test("Radar and Tag render v1's inputs exactly as before the population layer", () => {
  const before = JSON.parse(readFileSync(V1_MARKUP_PATH, "utf8")) as Record<string, string>;
  assert.deepEqual(v1SharedMarkup(), before);
});
