/**
 * scoring-model.md repeats two tables from population/config.ts for readers (docs/README.md rule 4 allows it
 * only with a test): the metric map and the gymnastics tier bands. This keeps them in step with the code.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import * as C from "@/lib/fitness-profile/population/config";

const doc = readFileSync("docs/how-fit-are-you/scoring-model.md", "utf8");
const rows = doc.split("\n").filter((l) => /^\| `[a-z0-9-]+`/.test(l));

const parseWeights = (cell: string) =>
  Object.fromEntries(
    cell
      .split("·")
      .map((x) => x.trim().split(/\s+/))
      .map(([k, v]) => [k, Number(v)])
  );

test("the metric map table matches METRIC_MAP (slugs, sources, fallbacks, context lines, singles, weights)", () => {
  const seen = new Set<string>();
  for (const row of rows) {
    const cells = row.split("|").map((c) => c.trim());
    const slug = /`([a-z0-9-]+)`/.exec(cells[1])![1];
    const def = C.METRIC_MAP[slug];
    assert.ok(def, `${slug} is in the doc but not in METRIC_MAP`);
    seen.add(slug);
    const source = cells[2];
    const expectPrimary = /^raw powerlifters/.test(source) ? C.TABLE.powerlifting : C.TABLE.crossfit;
    assert.equal(def.primary, expectPrimary, slug);
    assert.equal(Boolean(def.fallback), /Mangine|^same$/.test(source), `${slug} fallback`);
    const ctx = [...(/→ raw powerlifters/.test(source) ? [C.TABLE.powerlifting] : []), ...(/→ recreational runners/.test(source) ? [C.TABLE.runners] : [])];
    assert.deepEqual(def.context ?? [], ctx, `${slug} context`);
    assert.equal(Boolean(def.singlesOnly), /singles only/.test(source), `${slug} singles`);
    assert.deepEqual(parseWeights(cells[cells.length - 2]), def.weights, `${slug} weights`);
  }
  assert.deepEqual([...seen].sort(), Object.keys(C.METRIC_MAP).sort(), "every metric is in the doc");
});

test("the tier bands table matches TIER_BANDS", () => {
  const labels: Record<string, string> = { "Not started": "not_started", Building: "building", Close: "close", "RX sometimes": "rx_sometimes", "RX reliable": "rx_reliable", "Beyond RX": "beyond_rx" };
  const found: Record<string, unknown> = {};
  for (const line of doc.split("\n")) {
    const m = /^\| (Not started|Building|Close|RX sometimes|RX reliable|Beyond RX) \| (\d+)–(\d+) \| (\d+) \|$/.exec(line);
    if (m) found[labels[m[1]]] = { band: [Number(m[2]), Number(m[3])], point: Number(m[4]) };
  }
  assert.deepEqual(found, C.TIER_BANDS);
});
