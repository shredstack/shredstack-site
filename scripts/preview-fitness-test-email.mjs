#!/usr/bin/env node
// Renders sample "Email me my results" reports to HTML files so the design can be checked in a
// browser without Resend or a database. Percentiles are made up for the preview.
// Run: node --import ./scripts/lib/register-ts.mjs scripts/preview-fitness-test-email.mjs [out-dir]
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { buildResultsEmail } from "@/lib/fitness-test/email";

const outDir = resolve(process.argv[2] ?? "test_data/email-preview");
mkdirSync(outDir, { recursive: true });

const ok = (percentile, n = 42, extra = {}) => ({ status: "ok", percentile, n, bucket: "age", ...extra });
const base = {
  profile: { sex: "female", ageGroup: "35-39", bodyweightLb: 140 },
  division: "rx",
  units: "lb",
  showEstimate: true,
  today: "2026-12-09",
  retestDate: "2027-03-09",
  icsAttached: true,
  links: {
    tool: "https://www.shredstack.net/tools/fitness-test",
    methodology: "https://www.shredstack.net/tools/fitness-test/methodology",
    allTools: "https://www.shredstack.net/tools",
    home: "https://www.shredstack.net",
  },
  moreTools: [
    { emoji: "🔥", name: "CrossFit → HYROX Readiness", tagline: "Enter a few CrossFit benchmarks: get an estimated HYROX finish band and the stations likely to cost you most.", url: "https://www.shredstack.net/tools/hyrox-readiness" },
    { emoji: "📋", name: "HYROX Division Standards", tagline: "Every division's exact weights, distances and race rules.", url: "https://www.shredstack.net/tools/hyrox-division-standards" },
    { emoji: "🏋️‍♀️", name: "PushPress AI Connector", tagline: "Ask Claude or ChatGPT about your PushPress WODs, scores and lift PRs.", url: "https://www.shredstack.net/tools/pushpress-ai-connector" },
    { emoji: "🏄‍♀️", name: "Wakesurf Setup", tagline: "Starting ballast, speed, rope and board for your rider.", url: "https://www.shredstack.net/tools/wakesurf-setup" },
  ],
};

const inputs = {
  1: { test: 1, benchLb: 105, pullups: 14, variant: "kipping_or_butterfly" },
  2: { test: 2, loadLb: 85, variant: "unbroken" },
  3: { test: 3, squatLowest: 14, variant: "bar_mu", reps: 9 },
  4: { test: 4, deadliftLb: 205, reps: 3, variant: "deficit_hspu" },
  5: { test: 5, timeSeconds: 461, runMeters: 800, thrusterLb: 55, variant: "pullup" },
};

const samples = {
  full: buildResultsEmail({
    ...base,
    inputs,
    percentiles: {
      1: { score: ok(38), components: { load: ok(22, 64, { pooled: true }), reps: ok(71), load_bw: ok(31, 50, { pooled: true }) } },
      2: { score: ok(46, 14, { bucket: "all_ages", early: true }), components: { load_bw: ok(52, 14, { bucket: "all_ages", early: true }) } },
      3: { score: ok(57), components: { squat: ok(63, 80, { pooled: true }), reps: ok(51) } },
      4: { score: ok(49), components: { load: ok(66, 70, { pooled: true }), reps: ok(29), load_bw: ok(68, 70, { pooled: true }) } },
      5: { score: { status: "insufficient", n: 4, nAllAges: 7 }, components: {} },
    },
  }),
  partial: buildResultsEmail({ ...base, showEstimate: false, inputs: { 1: inputs[1], 4: inputs[4] }, percentiles: {} }),
};

for (const [name, email] of Object.entries(samples)) {
  writeFileSync(join(outDir, `${name}.html`), email.html);
  writeFileSync(join(outDir, `${name}.txt`), `Subject: ${email.subject}\nPreheader: ${email.preheader}\n\n${email.text}\n`);
  console.log(`${name}: ${join(outDir, `${name}.html`)}  (${(email.html.length / 1024).toFixed(1)} KB)`);
}
