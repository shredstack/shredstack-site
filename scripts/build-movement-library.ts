#!/usr/bin/env -S npx tsx
/**
 * Builds the ShredStack Movement Library into public/ (spec §5, §9 Phase B):
 *   public/data/movement-library/<version>.json, <version>.sha256, latest.json
 *   public/schemas/movement-library-<version>.json, fitness-profile-<v>.json
 *
 *   npm run movement-library:build   validate the YAML and write the files (commit them)
 *   npm run movement-library:check   fail if the committed files are stale or a published file changed
 *
 * Versioned files are immutable once on origin/main: the build refuses to overwrite one with
 * different bytes and tells you to bump the version in library.config.ts.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { LIBRARY_CONFIG } from "@/data/movement-library/library.config";
import { buildArtifacts, isVersionedFile, paths } from "@/lib/movement-library/build";
import { LibraryValidationError, loadLibrary } from "@/lib/movement-library/load";
import { PUBLISHED_REF, immutabilityViolations, publishedFiles } from "@/lib/movement-library/published";

const root = process.cwd();
const check = process.argv.includes("--check");

function fail(message: string): never {
  console.error(`\n✗ ${message}\n`);
  process.exit(1);
}

let artifacts: Record<string, string>;
try {
  artifacts = buildArtifacts(loadLibrary(), LIBRARY_CONFIG);
} catch (error) {
  fail(error instanceof LibraryValidationError || error instanceof Error ? error.message : String(error));
}

const published = publishedFiles();
if (!published) console.warn(`! ${PUBLISHED_REF} isn't available here; skipping the published-file immutability check.`);

const bumpHint = `Bump "version" in src/data/movement-library/library.config.ts (and the fitness-profile schema version if the contract changed), add a CHANGELOG.md entry, then rebuild.`;
const overwrites = Object.entries(artifacts)
  .filter(([p, content]) => isVersionedFile(p) && published?.has(p) && published.get(p) !== content)
  .map(([p]) => p);
if (overwrites.length) fail(`These files are already published on ${PUBLISHED_REF} and would change:\n  ${overwrites.join("\n  ")}\n${bumpHint}`);

if (check) {
  const stale = Object.entries(artifacts)
    .filter(([p, content]) => {
      const file = path.join(root, p);
      return !existsSync(file) || readFileSync(file, "utf8") !== content;
    })
    .map(([p]) => p);
  if (stale.length) fail(`Movement library output is out of date:\n  ${stale.join("\n  ")}\nRun: npm run movement-library:build, then commit public/.`);
  const violations = immutabilityViolations();
  if (violations?.length) fail(`Published files changed:\n  ${violations.join("\n  ")}\n${bumpHint}`);
  console.log(`✓ Movement library ${LIBRARY_CONFIG.version} is valid and public/ is up to date.`);
} else {
  for (const [p, content] of Object.entries(artifacts)) {
    const file = path.join(root, p);
    mkdirSync(path.dirname(file), { recursive: true });
    const same = existsSync(file) && readFileSync(file, "utf8") === content;
    if (!same) writeFileSync(file, content);
    console.log(`${same ? "  unchanged" : "  wrote    "} ${p}`);
  }
  const digest = artifacts[paths(LIBRARY_CONFIG).checksum].split(" ")[0];
  console.log(`✓ Movement library ${LIBRARY_CONFIG.version} built (sha256 ${digest}).`);
}
