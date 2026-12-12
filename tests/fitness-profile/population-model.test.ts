/**
 * Population layer, the domain model (Phase 2b plan, tests 4, 6, 7, 10): the posterior, the worked examples
 * in scoring-model.md, caps, confidence, drift, the e1RM term, the gates, missing data never lowering a
 * score, and purity.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import * as C from "@/lib/fitness-profile/population/config";
import { itemVariance, zOf } from "@/lib/fitness-profile/population/items";
import { confidenceOf, domainScores, overallRange, posterior, roomToGrow } from "@/lib/fitness-profile/population/model";
import type { DomainKey, DomainScore, PopulationItem } from "@/lib/fitness-profile/population";
import { normCdf } from "@/lib/reference-data/lookup";
import { allTables, ASOF, bench, FEMALE_35, fixture, lift, population, profileWith } from "./population-helpers";

const P = (z: number) => 100 * normCdf(z);
const fresh = (p: number, cls: C.MetricClass, reps = 1, date = ASOF, weight = 1) => ({ z: zOf(p), precision: weight / itemVariance(cls, reps, date, ASOF).total, modelEstimate: false });

// ── 4. Domain math ──────────────────────────────────────────────────────────────────────────

test("worked examples (scoring-model.md 'Effect, compared with the first draft') reproduce to 0.1", () => {
  const cases: [string, ReturnType<typeof fresh>[], number, string][] = [
    ["one fresh tested 1RM at the 8th", [fresh(8, "lift")], 13.0, "medium"],
    ["one fresh 5RM e1RM at the 8th", [fresh(8, "lift", 5)], 14.0, "medium"],
    ["the same 5RM, 6 months old", [fresh(8, "lift", 5, "2026-06-11")], 16.2, "low"],
    ["fresh squat at the 45th + deadlift at the 41.5th", [fresh(45, "lift"), fresh(41.5, "lift")], 44.0, "high"],
    ["one fresh 5 km at the 54th (cardio)", [fresh(54, "run")], 52.2, "low"],
  ];
  for (const [label, inputs, expected, confidence] of cases) {
    const post = posterior(inputs);
    assert.ok(Math.abs(P(post.theta) - expected) <= 0.1, `${label}: ${P(post.theta).toFixed(2)} vs ${expected}`);
    assert.equal(confidenceOf(post.sd, false), confidence, label);
  }
  const one = posterior([fresh(8, "lift")]);
  assert.deepEqual([Math.round(P(one.theta - one.sd)), Math.round(P(one.theta + one.sd))], [6, 25], "likely range 6th–25th");
});

test("posterior: θ̂ = Σπz/(Σπ+1), V = 1/(Σπ+1); the prior is the population N(0, 1)", () => {
  const r = posterior([
    { z: 1, precision: 2, modelEstimate: false },
    { z: -0.5, precision: 1, modelEstimate: false },
  ]);
  assert.ok(Math.abs(r.theta - (2 * 1 + 1 * -0.5) / 4) < 1e-12);
  assert.ok(Math.abs(r.variance - 1 / 4) < 1e-12);
  assert.deepEqual(posterior([]), { theta: 0, variance: 1, sd: 1, effective: [], total: 0 });
});

test("model-estimate cap (D-043): estimates in one domain add at most precision 1.0, scaled proportionally", () => {
  const r = posterior([
    { z: 0.5, precision: 0.8, modelEstimate: true },
    { z: -0.2, precision: 0.8, modelEstimate: true },
    { z: 0.1, precision: 4, modelEstimate: false },
  ]);
  assert.ok(Math.abs(r.effective[0] - 0.5) < 1e-12 && Math.abs(r.effective[1] - 0.5) < 1e-12);
  assert.equal(r.effective[2], 4, "measured results aren't capped");
  const under = posterior([{ z: 0.5, precision: 0.6, modelEstimate: true }]);
  assert.equal(under.effective[0], 0.6, "under the cap nothing is scaled");
});

test("confidence thresholds (D-052), and a model-only domain is always low", () => {
  assert.equal(confidenceOf(C.CONFIDENCE_HIGH_MAX_SD, false), "high");
  assert.equal(confidenceOf(C.CONFIDENCE_HIGH_MAX_SD + 1e-9, false), "medium");
  assert.equal(confidenceOf(C.CONFIDENCE_MEDIUM_MAX_SD, false), "medium");
  assert.equal(confidenceOf(C.CONFIDENCE_MEDIUM_MAX_SD + 1e-9, false), "low");
  assert.equal(confidenceOf(0.1, true), "low");
  const pop = population(fixture("synthetic-full"));
  // D-199: balance is fed only by movement ladders here (no measured result weighs it).
  assert.equal(pop.domains!.balance!.modelOnly, true);
  assert.equal(pop.domains!.balance!.confidence, "low");
});

test("drift (D-050): variance grows linearly with age; a 1-year-old lift keeps half a fresh single's weight", () => {
  const v0 = itemVariance("lift", 1, ASOF, ASOF);
  const v1 = itemVariance("lift", 1, "2025-12-11", ASOF);
  assert.equal(v0.drift, 0);
  assert.ok(Math.abs(v1.drift - C.DRIFT_Z2_PER_YEAR * (365 / C.DAYS_PER_YEAR)) < 1e-12);
  assert.ok(Math.abs(v0.total / v1.total - 0.5) < 0.01, "research.md §4 table: 0.50 at 1 year");
  assert.ok(Math.abs(v0.total / itemVariance("lift", 1, "2024-12-11", ASOF).total - 0.33) < 0.01, "0.33 at 2 years");
  assert.equal(itemVariance("lift", 1, "2027-01-01", ASOF).drift, 0, "a future date never adds negative drift");
});

test("e1RM conversion term (D-049): (0.012 × (reps − 1) / 0.21)², lifts only", () => {
  assert.equal(itemVariance("lift", 1, ASOF, ASOF).e1rm, 0);
  assert.ok(Math.abs(itemVariance("lift", 2, ASOF, ASOF).e1rm - 0.003265) < 1e-5);
  assert.ok(Math.abs(itemVariance("lift", 5, ASOF, ASOF).e1rm - 0.052245) < 1e-5);
  assert.equal(itemVariance("benchmark", 5, ASOF, ASOF).e1rm, 0);
});

// ── 6. Missing data never lowers a score by itself ───────────────────────────────────────────

/** Deterministic PRNG (mulberry32), so the property test is reproducible. */
function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test("property: a domain with no items is null; every domain lies between 50 and its items' precision-weighted mean; removing items removes the domain", () => {
  const base = fixture("synthetic-2b-population");
  const rand = rng(20261210);
  for (let trial = 0; trial < 60; trial++) {
    const p = structuredClone(base);
    p.lifts = p.lifts.filter(() => rand() < 0.5);
    p.benchmarks = p.benchmarks.filter(() => rand() < 0.5);
    p.movements = p.movements.filter(() => rand() < 0.5);
    const pop = population(p);
    assert.equal(pop.status, "ok");
    for (const def of C.DOMAIN_DEFS) {
      const d = pop.domains![def.key];
      const feeding = pop.items.filter((i) => (i.status === "ok" || i.status === "estimate") && (i.precision[def.key] ?? 0) > 0);
      if (!feeding.length) {
        assert.equal(d, null, `trial ${trial}: ${def.key} with no items must be null, never 50`);
        continue;
      }
      const sumP = feeding.reduce((s, i) => s + i.precision[def.key]!, 0);
      const meanZ = feeding.reduce((s, i) => s + i.precision[def.key]! * i.z!, 0) / sumP;
      const [lo, hi] = [Math.min(0, meanZ), Math.max(0, meanZ)];
      assert.ok(d!.theta >= lo - 1e-12 && d!.theta <= hi + 1e-12, `trial ${trial}: ${def.key} θ ${d!.theta} outside [${lo}, ${hi}]`);
    }
    // Ineligible items never enter a domain.
    for (const i of pop.items.filter((x) => x.status !== "ok" && x.status !== "estimate")) assert.deepEqual(i.precision, {}, i.id);
    // Domains in the overall / most room to grow all exist and are medium or better.
    if (pop.overall?.status === "ok") for (const k of pop.overall.domains) assert.ok(["high", "medium"].includes(pop.domains![k]!.confidence));
    if (pop.roomToGrow?.status === "stands_out" || pop.roomToGrow?.status === "close_together") assert.ok(pop.domains![pop.roomToGrow.domain] !== null);
  }
});

test("removing a domain's items removes it from the overall and from 'most room to grow'", () => {
  const full = population(fixture("synthetic-2b-population"));
  assert.equal(full.overall!.status, "ok");
  const lowest = full.roomToGrow!.status !== "not_enough_data" ? full.roomToGrow!.domain : null;
  assert.ok(lowest);
  const p = fixture("synthetic-2b-population");
  // Drop every result that feeds the chosen domain.
  const feeding = new Set(full.items.filter((i) => (i.precision[lowest!] ?? 0) > 0).map((i) => i.key));
  p.lifts = p.lifts.filter((l) => !feeding.has(l.lift));
  p.benchmarks = p.benchmarks.filter((b) => !feeding.has(b.slug ?? ""));
  p.movements = p.movements.filter((m) => !feeding.has(m.slug));
  const less = population(p);
  assert.equal(less.domains![lowest!], null);
  if (less.overall!.status === "ok") assert.ok(!less.overall!.domains.includes(lowest!));
  if (less.roomToGrow!.status !== "not_enough_data") assert.notEqual(less.roomToGrow!.domain, lowest);
});

test("no-reference, Scaled and not-enough-evidence items change no domain score", () => {
  const core = [lift("back-squat", 1, 185), lift("deadlift", 1, 225)];
  const a = population(profileWith(core, [bench("fran", "5:05")]));
  const b = population(
    profileWith([...core, lift("front-squat", 1, 150), lift("strict-press", 3, 75)], [bench("fran", "5:05"), bench("fran", "3:30", { division: "scaled" }), bench("murph", "45:00"), bench("grace", "2:30", { format: "interval" })])
  );
  assert.deepEqual(b.domains, a.domains);
});

// ── 7. Gates ────────────────────────────────────────────────────────────────────────────────

test("gates: no overall range or 'most room to grow' with fewer than 3 skill domains at medium or better", () => {
  const two = population(profileWith([lift("back-squat", 1, 185), lift("deadlift", 1, 225), lift("snatch", 1, 85), lift("clean-and-jerk", 1, 125)]));
  const qualifying = C.SKILL_DOMAINS.filter((k) => two.domains![k] && ["high", "medium"].includes(two.domains![k]!.confidence));
  assert.ok(qualifying.length < 3, qualifying.join(","));
  assert.equal(two.overall!.status, "not_enough_data");
  assert.match(two.overall!.text, /^Not enough data for an overall range yet\. The two most useful things to add: .+ and .+\.$/);
  assert.equal(two.roomToGrow!.status, "not_enough_data");

  const full = population(fixture("synthetic-2b-population"));
  assert.equal(full.overall!.status, "ok");
  if (full.overall!.status === "ok") {
    assert.ok(full.overall!.domains.length >= 3);
    assert.equal(full.overall!.low % 5 === 0 || full.overall!.low === 1, true, "ends rounded outward to 5");
    assert.equal(full.overall!.high % 5 === 0 || full.overall!.high === 99, true);
    assert.match(full.overall!.text, /^About the \d+(st|nd|rd|th)–\d+(st|nd|rd|th) percentile of women 35–39 in the groups we compare you with\.$/);
  }
});

test("overall range (D-051): re-normed for domain correlation and rounded outward", () => {
  const d = (key: DomainKey, theta: number, variance: number) => ({ key, theta, variance }) as DomainScore;
  const r = overallRange([d("strength", -0.5, 0.1), d("power", 0, 0.2), d("stamina", 0.3, 0.2)]);
  const m = 3;
  const c = (-0.5 + 0 + 0.3) / m;
  const se = Math.sqrt(0.5) / m;
  const S = Math.sqrt((1 + (m - 1) * 0.5) / m);
  assert.ok(Math.abs(r.lowRaw - P((c - se) / S)) < 1e-9 && Math.abs(r.highRaw - P((c + se) / S)) < 1e-9);
  assert.equal(r.low, Math.floor(r.lowRaw / 5) * 5);
  assert.equal(r.high, Math.ceil(r.highRaw / 5) * 5);
});

test("a model-only skill is never chosen, even when it's the lowest (D-053, D-199)", () => {
  const dom = (key: DomainKey, p: number, sd: number, modelOnly = false): DomainScore => ({
    key,
    label: C.domainLabel(key),
    group: "skills",
    theta: zOf(p),
    variance: sd * sd,
    sd,
    percentile: p,
    range: [p, p],
    confidence: confidenceOf(sd, modelOnly),
    modelOnly,
    precision: 1,
    contributors: [],
  });
  const domains = Object.fromEntries(C.DOMAIN_DEFS.map((x) => [x.key, null])) as Record<DomainKey, DomainScore | null>;
  domains.strength = dom("strength", 60, 0.3);
  domains.power = dom("power", 55, 0.3);
  domains.stamina = dom("stamina", 50, 0.3);
  domains.balance = dom("balance", 5, 0.3, true);
  const r = roomToGrow(domains, []);
  assert.notEqual(r.status, "not_enough_data");
  if (r.status !== "not_enough_data") assert.notEqual(r.domain, "balance");
});

test("'stands out' only when the gap exceeds one standard error; otherwise 'close together'", () => {
  const dom = (key: DomainKey, theta: number, variance: number): DomainScore => ({
    key,
    label: C.domainLabel(key),
    group: "skills",
    theta,
    variance,
    sd: Math.sqrt(variance),
    percentile: P(theta),
    range: [0, 0],
    confidence: confidenceOf(Math.sqrt(variance), false),
    modelOnly: false,
    precision: 1,
    contributors: [{ itemId: "lift:snatch", name: "Snatch", precision: 1, share: 1, percentile: P(theta), modelEstimate: false }],
  });
  const domains = Object.fromEntries(C.DOMAIN_DEFS.map((x) => [x.key, null])) as Record<DomainKey, DomainScore | null>;
  domains.strength = dom("strength", 0.2, 0.1);
  domains.stamina = dom("stamina", 0.1, 0.1);
  // SE of the gap = √(0.1 + (0.1 + 0.1)/4) = √0.15 ≈ 0.387.
  domains.power = dom("power", 0.15 - 0.38, 0.1);
  const snatch = { id: "lift:snatch", name: "Snatch", valueText: "85 lb" } as PopulationItem;
  assert.equal(roomToGrow(domains, [snatch]).status, "close_together");
  domains.power = dom("power", 0.15 - 0.4, 0.1);
  const out = roomToGrow(domains, [snatch]);
  assert.equal(out.status, "stands_out");
  if (out.status === "stands_out") {
    assert.equal(out.heading, "Most room to grow: Power");
    assert.match(out.text, /^\(~\d+(st|nd|rd|th)\)\. Your snatch \(85 lb\) is the lowest result in it\. That's where focused work will move your profile most\.$/);
  }
});

test("domain scores keep the capped precision on each item (the 'What fed this' shares add up to 1)", () => {
  const pop = population(fixture("synthetic-full"));
  for (const d of Object.values(pop.domains!)) {
    if (!d) continue;
    assert.ok(Math.abs(d.contributors.reduce((s, c) => s + c.share, 0) - 1) < 1e-9, d.key);
    for (const c of d.contributors) assert.ok(Math.abs((pop.items.find((i) => i.id === c.itemId)!.precision[d.key] ?? 0) - c.precision) < 1e-12);
  }
  assert.deepEqual(domainScores([]).items, []);
});

// ── 10. Purity ──────────────────────────────────────────────────────────────────────────────

test("purity: nothing in population/ reads the clock, fetches or imports node:; same inputs give the same output", () => {
  const dir = path.join(process.cwd(), "src/lib/fitness-profile/population");
  for (const f of readdirSync(dir)) {
    const src = readFileSync(path.join(dir, f), "utf8");
    assert.doesNotMatch(src, /Date\.now|new Date\(\s*\)|performance\.now|Math\.random|from "node:|fetch\(/, f);
  }
  const p = fixture("synthetic-2b-population");
  assert.deepEqual(population(p, FEMALE_35, allTables()), population(p, FEMALE_35, allTables()));
});
