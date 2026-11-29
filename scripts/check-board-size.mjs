#!/usr/bin/env node
// Known-answer checks for src/lib/tools/board-size.ts. Every expected value is read straight
// off the cited chart (see BOARD_SOURCES). Run: node scripts/check-board-size.mjs
// (Node 22.6+ strips the TypeScript types natively.)
import assert from "node:assert/strict";
import {
  formatRange,
  sizeSkateboard,
  sizeSnowboard,
  toMensShoe,
  widthAdvice,
} from "../src/lib/tools/board-size.ts";

let passed = 0;
function check(name, fn) {
  fn();
  passed++;
  console.log(`ok  ${name}`);
}

const answer = (result, source) => result.answers.find((a) => a.source === source);

// Nike: youth Y = same number in men's; women's = men's + 1.5
check("shoe conversion (Nike)", () => {
  assert.equal(toMensShoe(5, "youth"), 5);
  assert.equal(toMensShoe(8.5, "womens"), 7);
});

// evo: men's 6-8 → 7"-7.5" (row 2); men's 6 also matches row 1 (≤7") → union "up to 7.5"
check("evo skate: 10-year-old, youth 7 → rows 2+3 → 7–8\"", () => {
  const r = sizeSkateboard({ age: 10, shoeSize: 7, shoeUnit: "youth" });
  // men's 7 sits in evo rows 2 (6–8) and 3 (7–9) as printed → 7–8
  assert.deepEqual(answer(r, "evoSkate").range, { min: 7, max: 8 });
  assert.equal(answer(r, "evoSkate").matchedOn, "shoe size");
});

check("evo skate: age only, 8 → ≤7\"", () => {
  const r = sizeSkateboard({ age: 8 });
  assert.deepEqual(answer(r, "evoSkate").range, { min: null, max: 7 });
});

// Element: 6 to 12 → 7.375–8.0; men's 4–6
check("element skate: youth 5 → 7.375–8.0\"", () => {
  const r = sizeSkateboard({ age: 9, shoeSize: 5, shoeUnit: "youth" });
  assert.deepEqual(answer(r, "elementSkate").range, { min: 7.375, max: 8 });
});

// Warehouse: 6–8 years → Mini 7.0"; 9–14 → Mid 7.3–7.6"
check("warehouse skate: age 7 → Mini 7.0\"", () => {
  const r = sizeSkateboard({ age: 7 });
  assert.equal(answer(r, "warehouseSkate").category, "Mini");
  assert.deepEqual(answer(r, "warehouseSkate").range, { min: 7, max: 7 });
});
check("warehouse skate: age 13 → Mid + Full (rows overlap at 13–14)", () => {
  const r = sizeSkateboard({ age: 13 });
  assert.equal(answer(r, "warehouseSkate").category, "Mid / Full");
});

// Blue Tomato: under 5 micro 6–7", length 23–26"; under 10: 7–7.5", 26–30"
check("blue tomato: age 4 → 6–7\" micro, 23–26\" long", () => {
  const r = sizeSkateboard({ age: 4 });
  assert.deepEqual(answer(r, "blueTomatoSkate").range, { min: 6, max: 7 });
  assert.deepEqual(r.length.range, { min: 23, max: 26 });
});
check("blue tomato: no row for ages 10–12", () => {
  const r = sizeSkateboard({ age: 11 });
  assert.equal(answer(r, "blueTomatoSkate"), undefined);
});

check("overlap: age 7 → most charts agree at 7\"", () => {
  const r = sizeSkateboard({ age: 7 });
  assert.equal(r.overlap.range.min, 7);
  assert.equal(formatRange({ min: 7.375, max: 8 }, "in"), '7 3/8–8"');
});

// evo kids' snowboard: 4'7" (age 10) → 110–125 cm; Jones 70 lb → middle of matching rows
check("kids snowboard: 4'7\", 70 lb → evo 110–125", () => {
  const r = sizeSnowboard({ heightIn: 55, weightLb: 70 });
  assert.equal(r.kid, true);
  assert.deepEqual(answer(r, "evoKidsSnow").range, { min: 110, max: 125 });
  // Jones rows containing 70 lb: 37–63? no; 44–70, 50–77, 57–83, 66–92 → middle = 50–77 → 105–119
  assert.deepEqual(answer(r, "jonesSnow").range, { min: 105, max: 119 });
});

// evo adult: 150–170 lb at 5'8" → 148–162; Jones 160 lb → rows 145–160 & 155–170 → middle (first) 150–155
check("adult snowboard: 5'8\", 160 lb", () => {
  const r = sizeSnowboard({ heightIn: 68, weightLb: 160 });
  assert.equal(r.kid, false);
  assert.deepEqual(answer(r, "evoAdultSnow").range, { min: 148, max: 162 });
  assert.deepEqual(answer(r, "jonesSnow").range, { min: 150, max: 155 });
});

// Jones: park 2–3 cm shorter
check("park adjustment −2 to −3 cm (Jones)", () => {
  const r = sizeSnowboard({ heightIn: 68, weightLb: 160, style: "park" });
  assert.deepEqual(r.adjusted, { min: r.base.min - 3, max: r.base.max - 2 });
});

// Width: Jones above men's 10 → wide, min waist 26.1 at 10.5; Burton boots women's = men's + 1
check("wide board thresholds", () => {
  assert.equal(widthAdvice(10.5, "mens").verdict, "wide");
  assert.equal(widthAdvice(10.5, "mens").minWaistCm, 26.1);
  assert.equal(widthAdvice(9.5, "mens").verdict, "consider-wide");
  assert.equal(widthAdvice(8, "mens").verdict, "regular");
  assert.equal(widthAdvice(9, "womens").verdict, "regular");
});

console.log(`\ncheck-board-size: ${passed} checks passed`);
