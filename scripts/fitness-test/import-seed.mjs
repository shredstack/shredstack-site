#!/usr/bin/env node
/**
 * Import a seed CSV from the command line: the same steps as POST /api/admin/fitness-test/seed,
 * for when the admin page isn't handy. The athlete column only groups rows; it is never stored.
 *
 *   NEON_DATABASE_URL=… node --import ./scripts/lib/register-ts.mjs scripts/fitness-test/import-seed.mjs \
 *     <file.csv> <label> [--replace] [--dry-run]
 *
 * Without NEON_DATABASE_URL in the environment it falls back to .env.local (the dev branch).
 */
import fs from "node:fs";

const [file, label, ...flags] = process.argv.slice(2);
if (!file || !/^[a-z0-9][a-z0-9-]{1,60}$/.test(label ?? "")) {
  console.error("usage: import-seed.mjs <file.csv> <label> [--replace] [--dry-run]");
  process.exit(1);
}
if (!process.env.NEON_DATABASE_URL) process.loadEnvFile(".env.local");

// server.ts pulls in next/headers (auth), which doesn't load outside Next, so the two helpers
// the route uses are inlined here on top of the same scoring code.
const { eq } = await import("drizzle-orm");
const { db } = await import("@/db");
const { fitnessTestEvents, fitnessTestResults, fitnessTestSubmissions } = await import("@/db/schema");
const { CURRENT_EVENT } = await import("@/lib/fitness-test/config");
const { parseSeedCsv } = await import("@/lib/fitness-test/seed-csv");
const { flagsFor, scoreTest } = await import("@/lib/fitness-test/scoring");

async function ensureEvent(def) {
  await db
    .insert(fitnessTestEvents)
    .values({ slug: def.slug, name: def.name, startDate: def.startDate, endDate: def.endDate })
    .onConflictDoNothing();
  const [row] = await db.select({ id: fitnessTestEvents.id }).from(fitnessTestEvents).where(eq(fitnessTestEvents.slug, def.slug)).limit(1);
  return row.id;
}

async function upsertResults(submissionId, inputs, bodyweightLb) {
  const flagged = {};
  for (const input of inputs) {
    const scored = scoreTest(input, bodyweightLb);
    const flags = flagsFor(input, bodyweightLb);
    if (flags.length) flagged[input.test] = flags;
    await db.insert(fitnessTestResults).values({
      submissionId,
      testId: input.test,
      variantKey: scored.variantKey,
      raw: input,
      score: scored.score,
      scoreUnit: scored.unit,
      components: scored.components,
      flagged: flags.length > 0,
      flagReason: flags.length ? flags.join(" ") : null,
    });
  }
  return flagged;
}

const parsed = parseSeedCsv(fs.readFileSync(file, "utf8"));
const results = parsed.athletes.reduce((n, a) => n + a.results.length, 0);
console.log(`${file}: ${parsed.athletes.length} athletes, ${results} results`);
for (const e of parsed.errors) console.log(`  skipped line ${e.line}: ${e.message}`);
if (flags.includes("--dry-run")) process.exit(0);

const source = `seed:${label}`;
const eventId = await ensureEvent(CURRENT_EVENT);
const existing = await db.select({ id: fitnessTestSubmissions.id }).from(fitnessTestSubmissions).where(eq(fitnessTestSubmissions.source, source)).limit(1);
if (existing.length && !flags.includes("--replace")) {
  console.error(`${source} already exists. Pass --replace to swap it for this CSV.`);
  process.exit(1);
}
if (existing.length) {
  const gone = await db.delete(fitnessTestSubmissions).where(eq(fitnessTestSubmissions.source, source)).returning({ id: fitnessTestSubmissions.id });
  console.log(`Replaced ${gone.length} existing ${source} submissions.`);
}
let flagged = 0;
for (const athlete of parsed.athletes) {
  const [sub] = await db
    .insert(fitnessTestSubmissions)
    .values({
      eventId,
      sex: athlete.profile.sex,
      age: athlete.profile.age ?? null,
      ageGroup: athlete.profile.ageGroup,
      bodyweightLb: athlete.profile.bodyweightLb ?? null,
      contribute: true,
      source,
    })
    .returning({ id: fitnessTestSubmissions.id });
  flagged += Object.keys(await upsertResults(sub.id, athlete.results, athlete.profile.bodyweightLb)).length;
}
console.log(`Imported ${source}: ${parsed.athletes.length} athletes, ${results} results (${flagged} flagged as unusual, excluded from percentiles).`);
