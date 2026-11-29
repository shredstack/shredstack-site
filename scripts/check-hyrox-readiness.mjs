#!/usr/bin/env node
// Known-answer checks for src/lib/tools/hyrox-readiness.ts and the shared HYROX model.
// Expected values come from the cited sources (see src/lib/hyrox/standards.ts).
// Run: node --import ./scripts/lib/register-ts.mjs scripts/check-hyrox-readiness.mjs
import assert from "node:assert/strict";
import { raceTotalSeconds, TRANSITION_SECONDS } from "@/lib/hyrox/model";
import { REFERENCE_TIMES, doublesWeights, singlesWeights } from "@/lib/hyrox/standards";
import {
  assessReadiness,
  mileToFiveK,
  parseReadinessParams,
  readinessParams,
  runBand,
  splitDoubles,
} from "@/lib/tools/hyrox-readiness";

let passed = 0;
const check = (name, fn) => { fn(); passed++; console.log(`ok  ${name}`); };

// Rulebook 26/27 p.8: Women Open 102/78 kg sleds, 2×16 kg, 10 kg, 4 kg @ 2.70 m;
// Men Open = Women Pro loads; Men Pro 202/153, 2×32, 30, 9 kg @ 3.00 m.
check("rulebook weights", () => {
  assert.deepEqual(singlesWeights("women", "open"), { sledPushKg: 102, sledPullKg: 78, farmersKgEach: 16, sandbagKg: 10, wallBallKg: 4, wallBallTargetM: 2.7 });
  assert.equal(singlesWeights("women", "pro").sledPushKg, singlesWeights("men", "open").sledPushKg);
  assert.equal(singlesWeights("women", "pro").wallBallTargetM, 2.7);
  assert.deepEqual(singlesWeights("men", "pro"), { sledPushKg: 202, sledPullKg: 153, farmersKgEach: 32, sandbagKg: 30, wallBallKg: 9, wallBallTargetM: 3 });
  // Doubles Mixed = Men Open loads for both partners.
  assert.equal(doublesWeights("mixed", "open").wallBallKg, 6);
});

// Roxlyfe "average" men add up to their printed 1:29:14 total.
check("Roxlyfe reference adds up (men 1:29:14)", () => {
  const r = REFERENCE_TIMES.men.average;
  const stations = r.skierg + r.sled_push + r.sled_pull + r.burpee_broad_jump + r.rowing + r.farmers_carry + r.sandbag_lunges + r.wall_balls;
  assert.equal(r.run_total + stations + r.roxzone, 1 * 3600 + 29 * 60 + 14);
  const w = REFERENCE_TIMES.women.average;
  const ws = w.skierg + w.sled_push + w.sled_pull + w.burpee_broad_jump + w.rowing + w.farmers_carry + w.sandbag_lunges + w.wall_balls;
  assert.equal(w.run_total + ws + w.roxzone, 1 * 3600 + 30 * 60 + 11); // women 1:30:11
});

// The tracker's model: run × 8 + stations + 5 min.
check("shared model matches the tracker formula", () => {
  const st = { skierg: 240, sled_push: 120, sled_pull: 180, burpee_broad_jump: 240, rowing: 250, farmers_carry: 120, sandbag_lunges: 240, wall_balls: 300 };
  assert.equal(raceTotalSeconds(300, st), 300 * 8 + 1690 + TRANSITION_SECONDS);
});

// FitnessVolt: 15–30 s/km slower than 5K pace. 25:00 5K = 300 s/km → 315–330 s/km × 8.
check("run band from a 25:00 5K", () => {
  assert.deepEqual(runBand(1500), { lo: 2520, hi: 2640, open: false });
});

// Riegel: 7:00 mile → 5K = 420 × (5000/1609.344)^1.06 = 420 × 3.3255 ≈ 1397 s (23:17)
check("Riegel mile → 5K", () => {
  assert.equal(Math.round(mileToFiveK(420)), 1397);
});

check("finish band: 25:00 5K, women, nothing else", () => {
  const r = assessReadiness({ level: "open", doubles: false, a: { sex: "women", fiveKSeconds: 1500 } });
  const ref = REFERENCE_TIMES.women.average;
  const stations = r.stations.reduce((s, x) => s + x.band.lo, 0);
  assert.equal(stations, ref.skierg + ref.sled_push + ref.sled_pull + ref.burpee_broad_jump + ref.rowing + ref.farmers_carry + ref.sandbag_lunges + ref.wall_balls);
  assert.equal(r.finish.lo, 2520 + stations + 240);
  assert.equal(r.finish.hi, 2640 + stations + 420);
  assert.equal(r.finish.open, false);
});

check("SkiErg benchmark + 3–8% fatigue", () => {
  const r = assessReadiness({ level: "open", doubles: false, a: { sex: "men", fiveKSeconds: 1500, skiSeconds: 240 } });
  const ski = r.stations.find((s) => s.id === "skierg");
  assert.deepEqual(ski.band, { lo: Math.round(240 * 1.03), hi: Math.round(240 * 1.08), open: false });
});

check("never pushed a sled → open-ended band and sled risk", () => {
  const r = assessReadiness({ level: "open", doubles: false, a: { sex: "men", fiveKSeconds: 1200, sled: "never" } });
  assert.equal(r.finish.open, true);
  assert.ok(r.risks.some((x) => x.id === "sled_pull"));
  assert.equal(r.archetype.key, "engine"); // 20:00 5K is faster than the reference run
});

check("slow run → run is the top risk and one thing", () => {
  const r = assessReadiness({ level: "open", doubles: false, a: { sex: "women", fiveKSeconds: 2100, sled: "comfortable" } });
  assert.equal(r.risks[0].id, "run");
  assert.equal(r.oneThing.title, "Build your running volume");
  assert.equal(r.archetype.key, "sled-dog");
});

check("risk list fills with Hyranking's biggest-gap stations", () => {
  const r = assessReadiness({ level: "open", doubles: false, a: { sex: "men", fiveKSeconds: 1200 } });
  assert.equal(r.risks.length, 2); // wall balls + BBJ fill; fast runner, nothing flagged
  assert.deepEqual(r.risks.map((x) => x.id), ["wall_balls", "burpee_broad_jump"]);
});

check("doubles split: stronger ratio takes 3 of 4 sled push lengths; best wall-baller 60–70", () => {
  const split = splitDoubles({
    level: "open", doubles: true,
    a: { sex: "women", fiveKSeconds: 1500, deadliftLb: 225, bodyweightLb: 140, wallBallMax: 30 },
    b: { sex: "men", fiveKSeconds: 1400, deadliftLb: 315, bodyweightLb: 210, wallBallMax: 50 },
  });
  assert.equal(split.find((s) => s.station === "sled_push").lead, "A"); // 1.61 vs 1.50
  assert.equal(split.find((s) => s.station === "wall_balls").lead, "B");
  assert.equal(split.find((s) => s.station === "skierg").lead, "B"); // faster 5K
});

check("share params round-trip and clamp", () => {
  const input = parseReadinessParams(new URLSearchParams("lvl=pro&sex=m&k5=1500&ski=240&sled=n&wb=999&dbl=1&b_sex=w&b_k5=1600"));
  assert.equal(input.level, "pro");
  assert.equal(input.a.wallBallMax, undefined); // 999 is out of range → dropped
  assert.equal(input.b.sex, "women");
  const again = parseReadinessParams(readinessParams(input));
  assert.deepEqual(again, input);
  // Bad params fall back to defaults.
  assert.equal(parseReadinessParams(new URLSearchParams("k5=abc")).a.fiveKSeconds, 27 * 60);
});

console.log(`\ncheck-hyrox-readiness: ${passed} checks passed`);
