/** Spec §10: determinism, committed output = build (contract snapshot), and immutability. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { LIBRARY_CONFIG } from "@/data/movement-library/library.config";
import { buildArtifacts, paths, sha256 } from "@/lib/movement-library/build";
import { immutabilityViolations } from "@/lib/movement-library/published";
import { BundleSchema } from "@/lib/movement-library/schema";
import { cloneLibrary } from "./helpers";

const p = paths(LIBRARY_CONFIG);

test("building twice gives identical bytes and checksum", () => {
  const a = buildArtifacts(cloneLibrary(), LIBRARY_CONFIG);
  const b = buildArtifacts(cloneLibrary(), LIBRARY_CONFIG);
  assert.deepEqual(Object.keys(a).sort(), Object.keys(b).sort());
  for (const key of Object.keys(a)) assert.equal(a[key], b[key], key);
  assert.equal(a[p.checksum], b[p.checksum]);
});

test("the checksum file and latest.json match the bundle bytes", () => {
  const out = buildArtifacts(cloneLibrary(), LIBRARY_CONFIG);
  const digest = sha256(out[p.bundle]);
  assert.equal(out[p.checksum], `${digest}  ${LIBRARY_CONFIG.version}.json\n`);
  const latest = JSON.parse(out[p.latest]);
  assert.equal(latest.sha256, digest);
  assert.equal(latest.version, LIBRARY_CONFIG.version);
  assert.equal(latest.url, `https://www.shredstack.net/data/movement-library/${LIBRARY_CONFIG.version}.json`);
});

test("the bundle validates and only contains published movements", () => {
  const bundle = BundleSchema.parse(JSON.parse(buildArtifacts(cloneLibrary(), LIBRARY_CONFIG)[p.bundle]));
  assert.equal(bundle.library, "shredstack.movement-library");
  assert.equal(bundle.contracts.fitness_profile, LIBRARY_CONFIG.fitness_profile_schema_version);
  assert.ok(bundle.movements.every((m) => m.status === "published"));

  const lib = cloneLibrary();
  lib.movements[0].status = "draft";
  const withDraft = BundleSchema.parse(JSON.parse(buildArtifacts(lib, LIBRARY_CONFIG)[p.bundle]));
  assert.equal(withDraft.movements.length, bundle.movements.length - 1);
});

test("committed public/ files match a fresh build (snapshot of the bundle and both schemas)", () => {
  const out = buildArtifacts(cloneLibrary(), LIBRARY_CONFIG);
  for (const [file, content] of Object.entries(out)) {
    assert.ok(existsSync(file), `${file} is missing: run npm run movement-library:build`);
    assert.equal(readFileSync(file, "utf8"), content, `${file} is stale: run npm run movement-library:build`);
  }
});

test("the immutability guard catches a changed or deleted published file", () => {
  const root = mkdtempSync(path.join(tmpdir(), "ml-git-"));
  const git = (...args: string[]) => execFileSync("git", args, { cwd: root, stdio: "ignore" });
  git("init", "-q");
  mkdirSync(path.join(root, "public/data/movement-library"), { recursive: true });
  mkdirSync(path.join(root, "public/schemas"), { recursive: true });
  writeFileSync(path.join(root, "public/data/movement-library/2026.12.json"), "{}\n");
  writeFileSync(path.join(root, "public/data/movement-library/latest.json"), "{}\n");
  writeFileSync(path.join(root, "public/schemas/fitness-profile-1.0.json"), "{}\n");
  git("add", ".");
  git("-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-qm", "publish");

  assert.deepEqual(immutabilityViolations("HEAD", root), []);
  writeFileSync(path.join(root, "public/data/movement-library/latest.json"), '{"v":2}\n'); // latest.json may change
  writeFileSync(path.join(root, "public/data/movement-library/2026.12.json"), '{"changed":true}\n');
  rmSync(path.join(root, "public/schemas/fitness-profile-1.0.json"));
  assert.deepEqual(immutabilityViolations("HEAD", root)?.sort(), [
    "public/data/movement-library/2026.12.json was published on HEAD and has changed",
    "public/schemas/fitness-profile-1.0.json was published on HEAD and has been deleted",
  ]);
  assert.equal(immutabilityViolations("no-such-ref", root), null);
});

test("published versioned files are never changed or deleted", (t) => {
  const violations = immutabilityViolations();
  if (violations === null) {
    t.skip("origin/main isn't available here (fetch it to run this check)");
    return;
  }
  assert.deepEqual(violations, []);
});
