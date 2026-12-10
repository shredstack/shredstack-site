/** Spec §10 "Schema": every YAML file validates; invalid fixtures fail with readable errors. */
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { LibraryValidationError, loadLibrary } from "@/lib/movement-library/load";
import { isRef } from "@/lib/movement-library/schema";
import { copyDataDir } from "./helpers";

test("every movement and table YAML file validates", () => {
  const lib = loadLibrary();
  assert.equal(lib.movements.length, 20);
  assert.ok(lib.movements.every((m) => m.status === "published"));
  for (const m of lib.movements) {
    assert.ok(m.ladder.some((e) => !isRef(e) && e.id === m.rx.step_id && e.is_rx), `${m.slug} has an RX step`);
    assert.ok(m.sources.length > 0, `${m.slug} cites sources`);
  }
  assert.ok(lib.tables.sources.length > 0);
  assert.ok(lib.tables.benchmarks.some((b) => b.slug === "fran"));
});

function expectIssues(dir: string): string[] {
  try {
    loadLibrary(dir);
  } catch (error) {
    assert.ok(error instanceof LibraryValidationError, `expected LibraryValidationError, got ${error}`);
    return error.issues;
  }
  assert.fail("expected the library to be invalid");
}

test("a schema error names the file, line and field", () => {
  const dir = copyDataDir();
  const file = path.join(dir, "movements", "pull-up.yaml");
  writeFileSync(file, readFileSync(file, "utf8").replace("difficulty: 35", 'difficulty: "hard"'));
  const issues = expectIssues(dir);
  const issue = issues.find((i) => i.includes("ladder[4].difficulty"));
  assert.ok(issue, issues.join("\n"));
  assert.match(issue, /^movements\/pull-up\.yaml:\d+ ladder\[4\]\.difficulty: /);
});

test("unknown keys are rejected", () => {
  const dir = copyDataDir();
  const file = path.join(dir, "movements", "l-sit.yaml");
  writeFileSync(file, readFileSync(file, "utf8").replace("status: published", "status: published\nfavourite: true"));
  assert.ok(expectIssues(dir).some((i) => i.startsWith("movements/l-sit.yaml") && /favourite/.test(i)));
});

test("YAML syntax errors and a file name that isn't the slug are reported", () => {
  const dir = copyDataDir();
  writeFileSync(path.join(dir, "tables", "signals.yaml"), "pr: [unclosed\n");
  const moved = readFileSync(path.join(dir, "movements", "burpee.yaml"), "utf8");
  writeFileSync(path.join(dir, "movements", "burpee.yaml"), moved.replace("slug: burpee", "slug: burpees"));
  const issues = expectIssues(dir);
  assert.ok(issues.some((i) => i.startsWith("tables/signals.yaml: YAML syntax")), issues.join("\n"));
  assert.ok(issues.some((i) => i.includes('must be "burpees.yaml"')), issues.join("\n"));
});
