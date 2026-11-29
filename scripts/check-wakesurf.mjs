#!/usr/bin/env node
// Known-answer checks for src/lib/tools/wakesurf.ts (sources: WAKESURF_SOURCES).
// Run: node --import ./scripts/lib/register-ts.mjs scripts/check-wakesurf.mjs
import assert from "node:assert/strict";
import {
  buildSetup, driveVerdict, formatBoardRange, parseWakeParams, sideForStance, wakeBoardSize, wakeParams, DEFAULT_WAKE_INPUT,
} from "@/lib/tools/wakesurf";

let passed = 0;
const check = (name, fn) => { fn(); passed++; console.log(`ok  ${name}`); };

check("drive gate: inboards ok, sterndrive/outboard stop, FD/jet caution", () => {
  assert.equal(driveVerdict("v-drive").verdict, "ok");
  assert.equal(driveVerdict("direct-drive").verdict, "ok");
  assert.equal(driveVerdict("sterndrive").verdict, "stop");
  assert.equal(driveVerdict("outboard").verdict, "stop");
  assert.equal(driveVerdict("jet").verdict, "caution");
  assert.equal(driveVerdict("unsure").verdict, "unknown");
});

// Discover Boating: left-foot-forward (regular) → port; right-foot-forward (goofy) → starboard.
check("regular → port, goofy → starboard", () => {
  assert.equal(sideForStance("regular"), "left");
  assert.equal(sideForStance("goofy"), "right");
});

// evo chart: 100–170 lb surf 4'–4'8"; 150–200 surf 4'8"–5'; overlap at 150–170 → 4'–5'
check("evo board chart", () => {
  assert.equal(formatBoardRange(wakeBoardSize(120, "surf").range), "4'–4'8\"");
  assert.equal(formatBoardRange(wakeBoardSize(160, "surf").range), "4'–5'");
  assert.equal(formatBoardRange(wakeBoardSize(80, "surf").range), "up to 4'");
  assert.equal(formatBoardRange(wakeBoardSize(230, "skim").range), "4'10\"+");
});

check("setup: no surf system → surf-side rear gets most ballast; preset otherwise", () => {
  const s = buildSetup({ ...DEFAULT_WAKE_INPUT, surfSystem: "none" });
  assert.equal(s.ballast[0].level, "most");
  assert.equal(buildSetup({ ...DEFAULT_WAKE_INPUT, surfSystem: "yes" }).ballast[0].level, "per-preset");
  assert.deepEqual(s.rope.ft, [20, 25]); // Wakeboarding Mag
  assert.deepEqual(s.speed.spanMph, [9, 12]); // Malibu 9–12; Axis/Boating Mag 10–12
});

check("kid notes include life-jacket rules", () => {
  const s = buildSetup({ ...DEFAULT_WAKE_INPUT, ageGroup: "kid" });
  assert.ok(s.kidNotes[0].includes("under 13") && s.kidNotes[0].includes("12 and under"));
});

check("params round-trip and clamp", () => {
  const input = parseWakeParams(new URLSearchParams("drive=sd&w=9999&lvl=rope&age=kid&side=R&sys=yes&cap=2500"));
  assert.equal(input.drive, "sterndrive");
  assert.equal(input.riderWeightLb, 350); // clamped
  assert.deepEqual(parseWakeParams(wakeParams(input)), input);
  assert.equal(parseWakeParams(new URLSearchParams("drive=zzz")).drive, "v-drive");
});

console.log(`\ncheck-wakesurf: ${passed} checks passed`);
