#!/usr/bin/env node
/**
 * Seed data for the "How Fit Are You?" scorer from CrossFit.com's own test week.
 *
 * CrossFit.com programmed the five tests as its main-site workouts on 2026-12-07 → 12-11 and
 * asked people to "post score to comments". This script turns those public comments into a
 * seed CSV for /admin/fitness-test (see src/lib/fitness-test/seed-csv.ts). Nothing here writes
 * to the database: you review the output, then import it by hand.
 *
 *   fetch    Download each day's workout text and comments (public, unauthenticated JSON)
 *            to test_data/fitness-test/crossfit-com/raw-YYYYMMDD.json. Raw files contain
 *            commenter names; test_data/ is gitignored and they never leave this machine.
 *   extract  Send the comments to Claude, grouped per commenter (names replaced by batch-local
 *            labels, no account ids), and write:
 *              seed-crossfit-com-2026.csv   import this (athlete = salted hash, not reversible
 *                                           without the local salt file)
 *              review.md                    every kept and dropped result with the quote it came from
 *              extracted.json               the model's raw structured output, for debugging
 *
 * Grounding rules (enforced in code, not just the prompt):
 *   - Sex, age and bodyweight are kept only when the athlete stated them and the quoted evidence
 *     appears verbatim in their own comments. Never inferred from names (names aren't sent).
 *   - An athlete with no stated sex is dropped: every percentile bucket is split by sex.
 *   - No stated age → age_group "unknown" (counted in all-ages buckets only).
 *   - Every result needs a verbatim evidence quote, and the final CSV goes through the same
 *     parser and validation as the admin import.
 *
 * Usage:
 *   node --import ./scripts/lib/register-ts.mjs scripts/fitness-test/crossfit-com-comments.mjs fetch
 *   node --import ./scripts/lib/register-ts.mjs scripts/fitness-test/crossfit-com-comments.mjs extract [--limit N] [--batch 12]
 *
 * Re-run both after Friday's test (and again a few days later: comments keep coming in), then
 * import with label "crossfit-com-2026" and "Replace" ticked.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import dotenv from "dotenv";
import Anthropic from "@anthropic-ai/sdk";
import { T1_PULLUP_VARIANTS, T2_STYLES, T3_MU_VARIANTS, T4_HSPU_VARIANTS, T5_PULLUP_VARIANTS, LB_PER_KG } from "@/lib/fitness-test/config";
import { parseSeedCsv } from "@/lib/fitness-test/seed-csv";

dotenv.config({ path: ".env.local" });

const OUT = "test_data/fitness-test/crossfit-com";
const DAYS = [
  { date: "2026-12-07", test: 1 },
  { date: "2026-12-08", test: 2 },
  { date: "2026-12-09", test: 3 },
  { date: "2026-12-10", test: 4 },
  { date: "2026-12-11", test: 5 },
];
const UA = "Mozilla/5.0 (compatible; fitness-test-seed-script)";
const MODEL = "claude-opus-5-5";

const VARIANTS = {
  1: T1_PULLUP_VARIANTS,
  2: T2_STYLES,
  3: T3_MU_VARIANTS,
  4: T4_HSPU_VARIANTS,
  5: T5_PULLUP_VARIANTS,
};

const args = process.argv.slice(2);
const cmd = args[0];
const flag = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? Number(args[i + 1]) : def;
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ymd = (date) => date.replace(/-/g, "");

function htmlToText(html) {
  return String(html ?? "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

async function getJson(url, headers = {}) {
  const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json", ...headers } });
  if (!res.ok) throw new Error(`${res.status} for ${url}`);
  return res.json();
}

// ── fetch ──────────────────────────────────────────────────────────────────────────────────

async function fetchAll() {
  fs.mkdirSync(OUT, { recursive: true });
  for (const day of DAYS) {
    const [y, m, d] = day.date.split("-");
    let workoutText = "";
    try {
      const wod = await getJson(`https://www.crossfit.com/workout/${y}/${m}/${d}`);
      workoutText = htmlToText(wod?.wods?.wodHtml);
    } catch (e) {
      console.log(`${day.date}: no workout yet (${e.message})`);
    }
    await sleep(1000);
    const q = new URLSearchParams({
      approved: "true",
      depth: "0",
      detail: "full",
      newest_first: "true",
      recurse_depth: "1",
      removed: "false",
      tile_id: `mainsite.${ymd(day.date)}`,
    });
    const comments = await getJson(`https://c3po.crossfit.com/api/comments/v2/comments?${q}`);
    const flat = flatten(comments);
    fs.writeFileSync(path.join(OUT, `raw-${ymd(day.date)}.json`), JSON.stringify({ ...day, fetchedAt: new Date().toISOString(), workoutText, comments }, null, 2));
    const published = comments[0]?.topic?.published_comment_count;
    console.log(`${day.date} (test ${day.test}): ${flat.length} comments${published !== undefined ? ` (site says ${published})` : ""}${workoutText ? "" : ", workout not posted"}`);
    await sleep(1000);
  }
}

function flatten(list, out = []) {
  for (const c of list ?? []) {
    out.push(c);
    flatten(c.replies, out);
  }
  return out;
}

// ── extract ────────────────────────────────────────────────────────────────────────────────

function loadSalt() {
  const p = path.join(OUT, "salt.txt");
  if (!fs.existsSync(p)) fs.writeFileSync(p, crypto.randomBytes(16).toString("hex"));
  return fs.readFileSync(p, "utf8").trim();
}

function loadDays() {
  return DAYS.map((day) => {
    const p = path.join(OUT, `raw-${ymd(day.date)}.json`);
    if (!fs.existsSync(p)) return null;
    return JSON.parse(fs.readFileSync(p, "utf8"));
  }).filter(Boolean);
}

/** Comments grouped by commenter, across all days (a reply on Tuesday can carry Monday's sex/age). */
function byCommenter(days, salt) {
  const map = new Map();
  for (const day of days) {
    for (const c of flatten(day.comments)) {
      const uid = c?.commenter?.userid;
      const text = htmlToText(c.text);
      if (uid === undefined || !text) continue;
      const key = `cf-${crypto.createHash("sha256").update(`${salt}:${uid}`).digest("hex").slice(0, 12)}`;
      if (!map.has(key)) map.set(key, { key, comments: [] });
      map.get(key).comments.push({ test_page: day.test, date: day.date, text });
    }
  }
  // Only commenters who posted at least one number can have a result.
  return [...map.values()].filter((a) => a.comments.some((c) => /\d/.test(c.text)));
}

// Structured outputs allow at most 16 union-typed fields, so "not stated" is a sentinel instead
// of null: -1 for numbers, "" for strings, "unknown" for enums. fromSentinel() maps them back.
const NUM = { type: "number" };
const INT = { type: "integer" };
const STR = { type: "string" };
const UNIT = { type: "string", enum: ["lb", "kg", "unknown"] };
const fromSentinel = (v) => (v === -1 || v === "" || v === "unknown" || v === undefined || v === null ? null : v);

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["athletes"],
  properties: {
    athletes: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["label", "sex", "sex_evidence", "age", "age_evidence", "bodyweight", "bodyweight_unit", "bodyweight_evidence", "results"],
        properties: {
          label: { type: "string" },
          sex: { type: "string", enum: ["female", "male", "unknown"] },
          sex_evidence: STR,
          age: INT,
          age_evidence: STR,
          bodyweight: NUM,
          bodyweight_unit: UNIT,
          bodyweight_evidence: STR,
          results: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: [
                "test",
                "usable",
                "skip_reason",
                "variant",
                "variant_assumed",
                "load",
                "load_unit",
                "reps",
                "squat_lowest",
                "pullups",
                "dips",
                "press_load",
                "breaks",
                "time",
                "run_m",
                "thruster_load",
                "evidence",
              ],
              properties: {
                test: { type: "integer", enum: [1, 2, 3, 4, 5] },
                usable: { type: "boolean" },
                skip_reason: STR,
                variant: STR,
                variant_assumed: { type: "boolean" },
                load: NUM,
                load_unit: UNIT,
                reps: INT,
                squat_lowest: INT,
                pullups: INT,
                dips: INT,
                press_load: NUM,
                breaks: INT,
                time: STR,
                run_m: INT,
                thruster_load: NUM,
                evidence: { type: "string" },
              },
            },
          },
        },
      },
    },
  },
};

function systemPrompt(days) {
  const variantList = Object.entries(VARIANTS)
    .map(([t, list]) => `Test ${t}: ${list.map((v) => `${v.key} (${v.label})`).join("; ")}`)
    .join("\n");
  const workouts = days.map((d) => `### Test ${d.test} page, ${d.date}\n${d.workoutText || "(workout text not available)"}`).join("\n\n");
  return `You extract fitness-test results from public comments on CrossFit.com's "How Fit Are You?" week, for an anonymized research dataset. Accuracy matters more than coverage: a wrong or invented number is much worse than a skipped one.

The five tests and the scaling options CrossFit.com published each day:

${workouts}

Fields per test (loads in the unit the athlete used; set load_unit):
- Test 1: load = bench 1-rep max, reps = pull-ups in the max set.
- Test 2: load = the load for 15 clean and jerks. Variant unbroken unless they say the bar rested on the floor (then broken, with breaks if stated).
- Test 3: squat_lowest = the LOWEST round of the 8 Tabata squat rounds, reps = muscle-ups (or the substitute) in 4:00. For pull-ups + dips, set pullups and dips and reps = their sum.
- Test 4: load = deadlift 1-rep max, reps = handstand push-ups (or the substitute) in the max set. For a strict-press substitute, press_load = the press load.
- Test 5: time = finishing time as m:ss, run_m = 800 or 600, thruster_load = the thruster load.

Allowed variant keys (use exactly one of these, or "" when none fits):
${variantList}

Output conventions: anything not stated is -1 for numbers, "" for text and "unknown" for sex and units. 0 means a real zero (e.g. 0 muscle-ups).

Rules:
1. A result is usable only when every number the score needs is stated (or is a clear product, e.g. "185 x 20 = 3700" gives load 185 and reps 20). If a comment gives only the product, only points ("4 points"), only some of the numbers, a different workout, or a substitution outside the allowed variants (e.g. lat pull-downs, sit-ups), set usable=false with a short skip_reason. Never back-solve a number from points or a product.
2. Test 1 "Beginner" (5 bench presses + ring rows) is not a 1-rep max: usable=false. Test 2 "Beginner" (hang clean and jerk) has no allowed variant: usable=false.
3. Variant: use what the athlete says. If they say nothing about scaling, or say Rx, use the day's Rx movement's variant and set variant_assumed=true. Map "Intermediate"/"Beginner" options to the closest allowed variant only when it really is that movement; otherwise usable=false.
4. Attribute a result to the test it describes, even if it's posted on another day's page.
5. sex/age/bodyweight: ONLY what the athlete explicitly states about themselves, e.g. "F", "M/53/215", "62yo female", "29y/o female", "as a 40-year-old woman", "M 54/77kg". Shorthand like "M/53/215" means male, 53 years old, 215 lb bodyweight. Do not infer sex from anything else (writing style, which loads they used, spouses, etc.). If not stated: "unknown" / -1 and an empty evidence string.
6. Every *_evidence and evidence field must be a short substring copied character-for-character from that athlete's comments (it will be checked by exact match). No paraphrase.
7. One result per test per athlete: if they posted twice for the same test, use their latest complete one.
8. Return one entry per athlete label you were given, even if results is empty.`;
}

/** Sentinels → null, recursively through the athlete and their results. */
function normalize(o) {
  const out = {};
  for (const [k, v] of Object.entries(o)) {
    if (k === "results") out.results = v.map(normalize);
    else if (typeof v === "boolean" || k === "label" || k === "test") out[k] = v;
    else out[k] = fromSentinel(v);
  }
  return out;
}

function convertLb(v, unit) {
  if (v === null || v === undefined) return undefined;
  return unit === "kg" ? Math.round(v * LB_PER_KG * 10) / 10 : v;
}

function contains(haystackParts, needle) {
  if (!needle) return false;
  const n = needle.replace(/\s+/g, " ").trim().toLowerCase();
  return n.length > 0 && haystackParts.some((t) => t.replace(/\s+/g, " ").toLowerCase().includes(n));
}

async function extract() {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY missing (expected in .env.local)");
  const days = loadDays();
  if (!days.length) throw new Error(`No raw files in ${OUT}. Run "fetch" first.`);
  const salt = loadSalt();
  let athletes = byCommenter(days, salt);
  const limit = flag("limit", 0);
  if (limit > 0) athletes = athletes.slice(0, limit);
  const batchSize = flag("batch", 12);
  console.log(`${athletes.length} commenters with numbers; ${Math.ceil(athletes.length / batchSize)} requests to ${MODEL}`);

  const client = new Anthropic();
  const system = systemPrompt(days);
  const extracted = [];
  let usage = { input: 0, output: 0 };

  for (let i = 0; i < athletes.length; i += batchSize) {
    const batch = athletes.slice(i, i + batchSize);
    const labels = new Map(batch.map((a, j) => [`A${j + 1}`, a]));
    const payload = [...labels.entries()].map(([label, a]) => ({ label, comments: a.comments }));
    const response = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "high", format: { type: "json_schema", schema: SCHEMA } },
      system,
      messages: [{ role: "user", content: `Athletes and their comments (JSON):\n${JSON.stringify(payload, null, 1)}` }],
    });
    usage.input += response.usage?.input_tokens ?? 0;
    usage.output += response.usage?.output_tokens ?? 0;
    if (response.stop_reason === "refusal" || response.stop_reason === "max_tokens") {
      console.warn(`  batch ${i / batchSize + 1}: stopped (${response.stop_reason}); skipping these ${batch.length} athletes`);
      continue;
    }
    const text = response.content.find((b) => b.type === "text")?.text ?? "";
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      console.warn(`  batch ${i / batchSize + 1}: output wasn't JSON; skipping`);
      continue;
    }
    for (const raw of parsed.athletes ?? []) {
      const out = normalize(raw);
      const a = labels.get(out.label);
      if (a) extracted.push({ key: a.key, comments: a.comments, out });
    }
    console.log(`  batch ${i / batchSize + 1}: ${parsed.athletes?.length ?? 0} athletes`);
  }

  fs.writeFileSync(
    path.join(OUT, "extracted.json"),
    JSON.stringify(
      extracted.map((e) => ({ key: e.key, out: e.out })),
      null,
      2
    )
  );
  writeOutputs(extracted);
  console.log(`Tokens: ${usage.input} in, ${usage.output} out.`);
}

const HEADER = ["athlete", "sex", "age", "age_group", "bodyweight_lb", "test", "division", "variant", "load_lb", "reps", "squat_lowest", "pullups", "dips", "press_lb", "breaks", "time", "run_m", "thruster_lb"];

function csvCell(v) {
  const s = v === undefined || v === null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function writeOutputs(extracted) {
  const rows = [];
  const review = ["# CrossFit.com comments → seed CSV: review", "", "Every kept result shows the quote it came from. Check a sample before importing.", ""];
  const counts = { athletes: extracted.length, noSex: 0, kept: 0, dropped: 0 };

  for (const { key, comments, out } of extracted) {
    const texts = comments.map((c) => c.text);
    const sexOk = out.sex && contains(texts, out.sex_evidence);
    const ageOk = Number.isInteger(out.age) && contains(texts, out.age_evidence);
    const bwOk = typeof out.bodyweight === "number" && contains(texts, out.bodyweight_evidence);
    const bodyweightLb = bwOk ? convertLb(out.bodyweight, out.bodyweight_unit ?? "lb") : undefined;

    review.push(`## ${key}`);
    review.push(
      `- sex: ${sexOk ? `${out.sex} ("${out.sex_evidence}")` : `not stated${out.sex ? ` (model said ${out.sex}, evidence not found)` : ""}`}` +
        ` · age: ${ageOk ? `${out.age} ("${out.age_evidence}")` : "not stated"}` +
        ` · bodyweight: ${bwOk ? `${bodyweightLb} lb ("${out.bodyweight_evidence}")` : "not stated"}`
    );

    for (const r of out.results ?? []) {
      const evidenceOk = contains(texts, r.evidence);
      const allowed = VARIANTS[r.test]?.some((v) => v.key === r.variant);
      let why = !r.usable ? r.skip_reason || "not usable" : !evidenceOk ? "evidence quote not found in their comments" : !allowed ? `variant "${r.variant}" isn't allowed` : !sexOk ? "no stated sex" : null;
      const line = `T${r.test} ${r.variant ?? "?"}${r.variant_assumed ? " (assumed Rx)" : ""}: "${r.evidence}"`;
      if (why) {
        counts.dropped++;
        review.push(`  - dropped ${line} — ${why}`);
        continue;
      }
      counts.kept++;
      review.push(`  - kept ${line}`);
      rows.push({
        athlete: key,
        sex: out.sex,
        age: ageOk ? out.age : "",
        age_group: ageOk ? "" : "unknown",
        bodyweight_lb: bodyweightLb ?? "",
        test: r.test,
        division: r.variant_assumed ? "rx" : "",
        variant: r.variant,
        load_lb: convertLb(r.load, r.load_unit ?? "lb"),
        reps: r.reps,
        squat_lowest: r.squat_lowest,
        pullups: r.pullups,
        dips: r.dips,
        press_lb: convertLb(r.press_load, r.load_unit ?? "lb"),
        breaks: r.breaks,
        time: r.time,
        run_m: r.run_m,
        thruster_lb: convertLb(r.thruster_load, r.load_unit ?? "lb"),
      });
    }
    if (!sexOk) counts.noSex++;
    review.push("");
  }

  const csv = [HEADER.join(","), ...rows.map((r) => HEADER.map((h) => csvCell(r[h])).join(","))].join("\n") + "\n";
  // Same parser + validation the admin import uses, so what we report is what will import.
  const check = parseSeedCsv(csv);
  review.splice(
    3,
    0,
    `Commenters with numbers: ${counts.athletes}. No stated sex (all their results dropped): ${counts.noSex}.`,
    `Results kept: ${counts.kept}, dropped: ${counts.dropped}. Import check: ${check.athletes.length} athletes, ${check.athletes.reduce((n, a) => n + a.results.length, 0)} results, ${check.errors.length} rows rejected.`,
    ...check.errors.map((e) => `- CSV line ${e.line}: ${e.message}`),
    ""
  );
  fs.writeFileSync(path.join(OUT, "seed-crossfit-com-2026.csv"), csv);
  fs.writeFileSync(path.join(OUT, "review.md"), review.join("\n"));
  console.log(review.slice(3, 5).join("\n"));
  console.log(`Wrote ${OUT}/seed-crossfit-com-2026.csv and review.md`);
}

if (cmd === "fetch") await fetchAll();
else if (cmd === "extract") await extract();
else {
  console.log("Usage: node --import ./scripts/lib/register-ts.mjs scripts/fitness-test/crossfit-com-comments.mjs fetch|extract [--limit N] [--batch N]");
  process.exit(1);
}
