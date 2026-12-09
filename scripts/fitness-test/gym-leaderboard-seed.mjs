#!/usr/bin/env node
/**
 * Seed data for the "How Fit Are You?" scorer from a gym's own test-week leaderboards.
 *
 * Inputs, all under test_data/fitness-test/gym/ (gitignored: they contain member names):
 *   leaderboards/*.json  One file per leaderboard, saved from the PushPress connector
 *                        (get_leaderboard). Shape: { test, part, leaderboard: [{ name, score, division }] }
 *                        part = bench | pullups (test 1), load (test 2), product (test 3),
 *                        deadlift | hspu (test 4), time (test 5).
 *   roster.csv           One row per athlete, filled in by the coach:
 *                          name, sex (F/M), age or age_group, bodyweight_lb (optional),
 *                          share (yes/no: "no" leaves that athlete out entirely)
 *                        Run once without it and a template with every name is written for you.
 *   overrides.csv        Optional, one row per athlete × test, for what a leaderboard can't say:
 *                          name, test, variant, squat_lowest, reps, breaks, run_m, thruster_lb
 *                        Needed for Scaled entries (which variant: banded, jumping, …) and for
 *                        test 3, whose leaderboard only has the product, not the lowest squat
 *                        round and muscle-up count.
 *
 * Output: test_data/fitness-test/gym/seed-gym.csv (athlete = a salted hash, never the name) plus
 * a list of what's missing. The CSV goes through the same parser as the admin import.
 *
 * Run: node --import ./scripts/lib/register-ts.mjs scripts/fitness-test/gym-leaderboard-seed.mjs
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { parseCsv, parseSeedCsv } from "@/lib/fitness-test/seed-csv";

const DIR = "test_data/fitness-test/gym";
const RX_VARIANT = { 1: "kipping_or_butterfly", 2: "unbroken", 3: "ring_mu", 4: "deficit_hspu", 5: "l_pullup" };

const norm = (name) => name.trim().toLowerCase().replace(/\s+/g, " ");

function readCsv(file) {
  if (!fs.existsSync(file)) return null;
  const [header, ...rows] = parseCsv(fs.readFileSync(file, "utf8"));
  const h = header.map((x) => x.trim().toLowerCase());
  return rows.map((r) => Object.fromEntries(h.map((k, i) => [k, (r[i] ?? "").trim()])));
}

/** "1 @ 285" → 285, "15 @ 105" → 105, "52" → 52, "7:41" → "7:41". */
function value(score, part) {
  const at = /@\s*([\d.]+)/.exec(score);
  if (at) return Number(at[1]);
  if (part === "time") return score.trim();
  const n = Number(score);
  return Number.isFinite(n) ? n : undefined;
}

const salt = (() => {
  const p = path.join(DIR, "salt.txt");
  if (!fs.existsSync(p)) fs.writeFileSync(p, crypto.randomBytes(16).toString("hex"));
  return fs.readFileSync(p, "utf8").trim();
})();
const anon = (name) => `gym-${crypto.createHash("sha256").update(`${salt}:${norm(name)}`).digest("hex").slice(0, 12)}`;

// ── Load leaderboards ─────────────────────────────────────────────────────────────────────
const boardsDir = path.join(DIR, "leaderboards");
const boards = fs
  .readdirSync(boardsDir)
  .filter((f) => f.endsWith(".json"))
  .map((f) => JSON.parse(fs.readFileSync(path.join(boardsDir, f), "utf8")));

/** name → test → { part → { value, division } } */
const people = new Map();
for (const b of boards) {
  for (const e of b.leaderboard) {
    const key = norm(e.name);
    if (!people.has(key)) people.set(key, { name: e.name, tests: {} });
    const t = (people.get(key).tests[b.test] ??= {});
    t[b.part] = { value: value(e.score, b.part), division: e.division };
  }
}

// ── Roster ────────────────────────────────────────────────────────────────────────────────
const rosterPath = path.join(DIR, "roster.csv");
const roster = readCsv(rosterPath);
if (!roster) {
  const names = [...people.values()].map((p) => p.name).sort();
  fs.writeFileSync(rosterPath, ["name,sex,age,age_group,bodyweight_lb,share", ...names.map((n) => `${n},,,,,yes`)].join("\n") + "\n");
  console.log(`Wrote a roster template with ${names.length} names to ${rosterPath}.`);
  console.log("Fill in sex (F/M) and age or age_group for each athlete (share=no to leave someone out), then run this again.");
  process.exit(0);
}
const rosterBy = new Map(roster.map((r) => [norm(r.name), r]));
const overrides = new Map((readCsv(path.join(DIR, "overrides.csv")) ?? []).map((o) => [`${norm(o.name)}|${o.test}`, o]));

// ── Build seed rows ───────────────────────────────────────────────────────────────────────
const HEADER = ["athlete", "sex", "age", "age_group", "bodyweight_lb", "test", "division", "variant", "load_lb", "reps", "squat_lowest", "breaks", "time", "run_m", "thruster_lb"];
const rows = [];
const missing = [];

for (const [key, p] of people) {
  const r = rosterBy.get(key);
  if (!r) {
    missing.push(`${p.name}: not in roster.csv`);
    continue;
  }
  if (r.share?.toLowerCase() === "no") continue;
  if (!r.sex || (!r.age && !r.age_group)) {
    missing.push(`${p.name}: needs sex and age/age_group in roster.csv`);
    continue;
  }
  for (const [testStr, parts] of Object.entries(p.tests)) {
    const test = Number(testStr);
    const o = overrides.get(`${key}|${test}`) ?? {};
    const divisions = Object.values(parts).map((x) => x.division);
    const scaled = divisions.some((d) => /scaled/i.test(d));
    const base = {
      athlete: anon(p.name),
      sex: r.sex,
      age: r.age,
      age_group: r.age ? "" : r.age_group,
      bodyweight_lb: r.bodyweight_lb,
      test,
      division: scaled ? "scaled" : "rx",
      variant: o.variant || (scaled ? "" : RX_VARIANT[test]),
    };
    const need = (what) => missing.push(`${p.name}: test ${test} ${what}`);
    if (test === 1) {
      if (parts.bench?.value === undefined || parts.pullups?.value === undefined) {
        need(`needs both the bench and the pull-up leaderboard entry (has ${Object.keys(parts).join(", ")})`);
        continue;
      }
      if (scaled && !o.variant) need("is Scaled: add its pull-up variant (assisted_machine, banded, jumping, ring_row, strict) in overrides.csv");
      rows.push({ ...base, load_lb: parts.bench.value, reps: parts.pullups.value });
    } else if (test === 2) {
      if (scaled && !o.variant) need("is Scaled: add its variant in overrides.csv (broken + breaks), or share=no if it was a different movement");
      rows.push({ ...base, load_lb: parts.load?.value, breaks: o.breaks });
    } else if (test === 3) {
      if (!o.squat_lowest || !o.reps) {
        need(`leaderboard has only the product (${parts.product?.value}); add squat_lowest and reps${scaled ? " and variant" : ""} in overrides.csv`);
        continue;
      }
      if (Number(o.squat_lowest) * Number(o.reps) !== parts.product?.value) need(`overrides ${o.squat_lowest} × ${o.reps} doesn't match the leaderboard's ${parts.product?.value}`);
      rows.push({ ...base, squat_lowest: o.squat_lowest, reps: o.reps });
    } else if (test === 4) {
      if (parts.deadlift?.value === undefined || parts.hspu?.value === undefined) {
        need("needs both the deadlift and the HSPU leaderboard entry");
        continue;
      }
      rows.push({ ...base, load_lb: parts.deadlift.value, reps: parts.hspu.value });
    } else if (test === 5) {
      rows.push({ ...base, time: parts.time?.value, run_m: o.run_m || 800, thruster_lb: o.thruster_lb || (r.sex.toLowerCase().startsWith("f") ? 55 : 75) });
    }
  }
}

const cell = (v) => {
  const s = v === undefined || v === null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const csv = [HEADER.join(","), ...rows.map((r) => HEADER.map((h) => cell(r[h])).join(","))].join("\n") + "\n";
const check = parseSeedCsv(csv);
fs.writeFileSync(path.join(DIR, "seed-gym.csv"), csv);

console.log(`Wrote ${DIR}/seed-gym.csv: ${check.athletes.length} athletes, ${check.athletes.reduce((n, a) => n + a.results.length, 0)} results.`);
if (check.errors.length) console.log(`Rows the import will reject:\n${check.errors.map((e) => `  line ${e.line}: ${e.message}`).join("\n")}`);
if (missing.length) console.log(`Needs your input:\n${missing.map((m) => `  - ${m}`).join("\n")}`);
