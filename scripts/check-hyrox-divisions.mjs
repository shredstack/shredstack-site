#!/usr/bin/env node
// Known-answer checks for src/lib/hyrox/divisions.ts (HYROX Division Standards tool).
// Every expected value is typed in from the rulebook tables, not computed from the module.
// Run: node --import ./scripts/lib/register-ts.mjs scripts/check-hyrox-divisions.mjs
import assert from "node:assert/strict";
import { DIVISIONS, divisionsInGroup, formatLoad, formatTarget, getDivision, isBySex } from "@/lib/hyrox/divisions";
import { HYROX_DIVISION_STATS } from "@/data/hyrox-division-stats";

let passed = 0;
const check = (name, fn) => { fn(); passed++; console.log(`ok  ${name}`); };

/** Station by slot id; returns the load for one sex when the load is split by sex. */
const station = (slug, id) => {
  const d = getDivision(slug);
  assert.ok(d, `missing division ${slug}`);
  const s = d.stations.find((x) => x.id === id);
  assert.ok(s, `${slug} missing ${id}`);
  return s;
};
const kg = (slug, id, sex) => {
  const l = station(slug, id).load;
  return isBySex(l) ? l[sex].kg : l.kg;
};

check("division counts: 4 singles, 5 doubles, 3 relay, 26 adaptive, 8 youngstars", () => {
  assert.equal(divisionsInGroup("singles").length, 4);
  assert.equal(divisionsInGroup("doubles").length, 5);
  assert.equal(divisionsInGroup("relay").length, 3);
  assert.equal(divisionsInGroup("adaptive").length, 26);
  assert.equal(divisionsInGroup("youngstars").length, 8);
  assert.equal(new Set(DIVISIONS.map((d) => d.slug)).size, DIVISIONS.length, "slugs unique");
  assert.equal(new Set(DIVISIONS.map((d) => d.key)).size, DIVISIONS.length, "keys unique");
});

check("every division has 8 stations in race order and a flow that visits each once", () => {
  const order = ["skierg", "sled_push", "sled_pull", "burpee_broad_jump", "rowing", "farmers_carry", "sandbag_lunges", "wall_balls"];
  for (const d of DIVISIONS) {
    assert.deepEqual(d.stations.map((s) => s.id), order, d.slug);
    const visited = d.flow.filter((f) => f.kind === "station").map((f) => f.index);
    assert.deepEqual(visited, [0, 1, 2, 3, 4, 5, 6, 7], d.slug);
  }
});

// Singles rulebook 26/27 §4.1 and §8.
check("singles loads (rulebook §4.1)", () => {
  const rows = {
    "women-open": [102, 78, 16, 10, 4, 2.7],
    "men-open": [152, 103, 24, 20, 6, 3.0],
    "women-pro": [152, 103, 24, 20, 6, 2.7],
    "men-pro": [202, 153, 32, 30, 9, 3.0],
  };
  for (const [slug, [push, pull, kb, bag, ball, target]] of Object.entries(rows)) {
    assert.equal(kg(slug, "sled_push"), push, slug);
    assert.equal(kg(slug, "sled_pull"), pull, slug);
    assert.equal(kg(slug, "farmers_carry"), kb, slug);
    assert.equal(station(slug, "farmers_carry").load.count, 2, slug);
    assert.equal(kg(slug, "sandbag_lunges"), bag, slug);
    assert.equal(kg(slug, "wall_balls"), ball, slug);
    assert.equal(station(slug, "wall_balls").targetM, target, slug);
    assert.equal(station(slug, "wall_balls").reps, 100, slug);
    assert.equal(station(slug, "skierg").distanceM, 1000);
    assert.equal(station(slug, "burpee_broad_jump").distanceM, 80);
    assert.equal(station(slug, "farmers_carry").distanceM, 200);
    assert.equal(station(slug, "sandbag_lunges").distanceM, 100);
  }
});

// Doubles rulebook 26/27 §4.1: DOUBLES WOMEN | DOUBLES MEN / WOMEN PRO / MIXED | DOUBLES MEN PRO.
check("doubles loads: Mixed and Women Pro = Men Open; no Mixed Pro", () => {
  assert.equal(kg("doubles-women", "sled_push"), 102);
  for (const slug of ["doubles-men", "doubles-mixed", "doubles-women-pro"]) {
    assert.equal(kg(slug, "sled_push"), 152, slug);
    assert.equal(kg(slug, "wall_balls"), 6, slug);
  }
  assert.equal(kg("doubles-men-pro", "sled_pull"), 153);
  assert.equal(getDivision("doubles-mixed-pro"), undefined);
  // Each partner throws to their own target (2.70 W / 3.00 M).
  assert.deepEqual(station("doubles-mixed", "wall_balls").targetM, { women: 2.7, men: 3.0 });
});

// Relay rulebook 26/27 §4.1: only WOMEN and MEN columns; Mixed = 2 + 2, each on their own loads.
check("relay loads: mixed members use their own sex's loads", () => {
  assert.equal(kg("relay-women", "sled_push"), 102);
  assert.equal(kg("relay-men", "sled_push"), 152);
  assert.equal(kg("relay-mixed", "sled_push", "women"), 102);
  assert.equal(kg("relay-mixed", "sled_push", "men"), 152);
  assert.equal(kg("relay-mixed", "wall_balls", "women"), 4);
  assert.equal(kg("relay-mixed", "wall_balls", "men"), 6);
});

// Adaptive rulebook 26/27 §8.3 and §9.1–9.8 — spot checks across every table.
check("adaptive: SkiErg/row distances (§9.1, §9.5)", () => {
  const ski = {
    "lower-limb-minor": 1000, "lower-limb-major": 1000, "upper-limb-minor": 1000, "upper-limb-major": 750,
    "short-stature": 500, "vision-impairment": 1000, "deaf-hard-of-hearing": 1000, "neuro-minor": 1000,
    "neuro-moderate": 750, "neuro-major": 500, "seated-with-hip-function": 900, "seated-without-hip-function": 800,
    "seated-without-core-function": 500,
  };
  for (const [id, m] of Object.entries(ski)) {
    for (const sex of ["women", "men"]) {
      assert.equal(station(`adaptive-${id}-${sex}`, "skierg").distanceM, m, id);
      assert.equal(station(`adaptive-${id}-${sex}`, "rowing").distanceM, m, id);
    }
  }
});

check("adaptive: sleds (§9.2, §9.3)", () => {
  assert.equal(kg("adaptive-lower-limb-minor-women", "sled_push"), 77);
  assert.equal(station("adaptive-lower-limb-minor-women", "sled_push").lanes, "4 × 12.5 m");
  assert.equal(station("adaptive-lower-limb-major-men", "sled_push").lanes, "2 × 12.5 m");
  assert.equal(kg("adaptive-upper-limb-major-men", "sled_push"), 152);
  const nmPush = station("adaptive-neuro-major-women", "sled_push").load;
  assert.deepEqual(nmPush, { kg: 50, note: "plain sled" });
  assert.equal(kg("adaptive-neuro-major-men", "sled_push"), 77);
  assert.equal(station("adaptive-seated-with-hip-function-men", "sled_push").lanes, "4 × 12.5 m");
  assert.equal(station("adaptive-seated-with-hip-function-women", "sled_push").lanes, "2 × 12.5 m");
  assert.equal(kg("adaptive-seated-with-hip-function-women", "sled_pull"), 53);
  assert.equal(kg("adaptive-seated-with-hip-function-men", "sled_pull"), 78);
  assert.equal(kg("adaptive-neuro-moderate-women", "sled_pull"), 25);
  assert.equal(kg("adaptive-neuro-minor-men", "sled_pull"), 78);
  assert.equal(station("adaptive-neuro-minor-men", "sled_pull").lanes, "4 × 12.5 m");
  assert.equal(station("adaptive-seated-without-core-function-men", "sled_pull").lanes, "4 × 12.5 m");
});

check("adaptive: farmers, lunges, wall balls (§9.6–9.8)", () => {
  assert.equal(station("adaptive-upper-limb-minor-men", "farmers_carry").load.count, 1);
  assert.equal(kg("adaptive-upper-limb-minor-men", "farmers_carry"), 24);
  assert.equal(station("adaptive-short-stature-women", "farmers_carry").distanceM, 100);
  assert.equal(kg("adaptive-neuro-minor-women", "sandbag_lunges"), 5);
  assert.equal(station("adaptive-neuro-moderate-men", "sandbag_lunges").distanceM, 50);
  assert.equal(station("adaptive-seated-with-hip-function-men", "wall_balls").reps, 85);
  assert.equal(station("adaptive-seated-without-hip-function-men", "wall_balls").reps, 75);
  assert.equal(station("adaptive-seated-without-core-function-women", "wall_balls").reps, 65);
  assert.equal(station("adaptive-short-stature-men", "wall_balls").reps, 50);
  assert.equal(station("adaptive-short-stature-men", "wall_balls").targetM, 2.3);
  assert.equal(station("adaptive-neuro-moderate-women", "wall_balls").targetM, 2.0);
  assert.equal(kg("adaptive-lower-limb-major-women", "wall_balls"), 2);
  assert.equal(station("adaptive-deaf-hard-of-hearing-men", "wall_balls").targetM, 3.0);
});

check("adaptive: run/push per segment (§8.3)", () => {
  assert.equal(getDivision("adaptive-short-stature-men").flow[0].distance, "1 lap");
  assert.equal(getDivision("adaptive-neuro-minor-women").flow[0].distance, "2 laps");
  assert.equal(getDivision("adaptive-neuro-major-women").flow[0].distance, "1 lap");
  assert.equal(getDivision("adaptive-seated-without-hip-function-men").flow[0].distance, "1 km");
  assert.match(getDivision("adaptive-seated-with-hip-function-women").format, /push/);
});

// Youngstars rulebook 25/26 §4.1, §5.2, §6.
check("youngstars (25/26 rulebook)", () => {
  assert.equal(station("youngstars-8-9-girls", "skierg").distanceM, 300);
  assert.equal(station("youngstars-8-9-boys", "burpee_broad_jump").name, "Frogger Jumps");
  assert.equal(station("youngstars-10-11-girls", "sled_pull").name, "Sled Drag");
  assert.equal(kg("youngstars-10-11-boys", "sled_pull"), 40);
  assert.equal(kg("youngstars-8-9-girls", "farmers_carry"), 4);
  assert.equal(station("youngstars-8-9-girls", "farmers_carry").load.count, 2);
  assert.equal(kg("youngstars-12-13-girls", "sled_push"), 60);
  assert.equal(kg("youngstars-12-13-boys", "sled_push"), 70);
  assert.equal(kg("youngstars-14-15-boys", "sled_push"), 102);
  assert.equal(kg("youngstars-14-15-girls", "sled_pull"), 50);
  assert.equal(kg("youngstars-12-13-boys", "sandbag_lunges"), 7.5);
  assert.equal(station("youngstars-14-15-boys", "wall_balls").targetM, 2.7);
  assert.equal(station("youngstars-14-15-girls", "wall_balls").targetM, 2.4);
  assert.equal(station("youngstars-10-11-girls", "wall_balls").targetM, undefined);
  assert.equal(getDivision("youngstars-8-9-girls").flow.filter((f) => f.kind === "run").length, 3);
  assert.equal(getDivision("youngstars-12-13-boys").flow.filter((f) => f.kind === "run").length, 2);
  assert.equal(getDivision("youngstars-14-15-girls").flow.filter((f) => f.kind === "run").length, 8);
});

check("formatting", () => {
  assert.equal(formatLoad({ kg: 16, count: 2 }, "kg"), "2 × 16 kg");
  assert.equal(formatLoad({ kg: 16, count: 2 }, "lb"), "2 × 35 lb");
  assert.equal(formatLoad({ kg: 102, note: "incl. sled" }, "lb"), "225 lb incl. sled");
  assert.equal(formatLoad({ kg: 7.5 }, "kg"), "7.5 kg");
  assert.equal(formatTarget(2.7), "2.70 m (8 ft 10 in)");
  assert.equal(formatTarget(3.0), "3.00 m (9 ft 10 in)");
});

check("every statsPool exists in the generated stats; pooled ones carry a caveat", () => {
  for (const d of DIVISIONS) {
    if (!d.statsPool) continue;
    const pool = HYROX_DIVISION_STATS.pools[d.statsPool];
    assert.ok(pool, `${d.slug} → ${d.statsPool}`);
    if (d.statsPool.endsWith("_all")) assert.ok(pool.caveat, d.statsPool);
    for (let i = 1; i < 5; i++) assert.ok(pool.finish[i] >= pool.finish[i - 1], `${d.statsPool} quantiles ordered`);
  }
  // Sanity vs Box Life's independent medians (±5%): Men Open 1:27:56, Women Open 1:36:20.
  const near = (a, b) => Math.abs(a - b) / b < 0.05;
  assert.ok(near(HYROX_DIVISION_STATS.pools.men_open.finish[2], 5276));
  assert.ok(near(HYROX_DIVISION_STATS.pools.women_open.finish[2], 5780));
});

console.log(`\n${passed} checks passed`);
