/** tools/sync/sync_movement_library.py, run against the local public/ folder through file:// URLs. */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { appendFileSync, cpSync, existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { test } from "node:test";
import { LIBRARY_CONFIG } from "@/data/movement-library/library.config";

const SCRIPT = path.resolve("tools/sync/sync_movement_library.py");
const python = ["python3", "python"].find((bin) => spawnSync(bin, ["--version"]).status === 0);
const version = LIBRARY_CONFIG.version;

function run(args: string[]) {
  const result = spawnSync(python!, [SCRIPT, ...args], { encoding: "utf8" });
  return { code: result.status, out: `${result.stdout}${result.stderr}` };
}

const tmp = (prefix: string) => mkdtempSync(path.join(tmpdir(), prefix));

test("syncs the bundle and schemas, verifies the checksum, and writes LOCK.json", { skip: !python && "python3 not found" }, () => {
  const vendor = tmp("ml-vendor-");
  const base = pathToFileURL(path.resolve("public")).href;
  const { code, out } = run(["--version", version, "--base-url", base, "--vendor-dir", vendor]);
  assert.equal(code, 0, out);

  const bundle = readFileSync(path.join(vendor, `movement-library-${version}.json`));
  assert.ok(bundle.equals(readFileSync(`public/data/movement-library/${version}.json`)), "vendored bundle is byte-identical");
  assert.ok(existsSync(path.join(vendor, `fitness-profile-${LIBRARY_CONFIG.fitness_profile_schema_version}.json`)));
  assert.ok(existsSync(path.join(vendor, `movement-library-${version}.schema.json`)));

  const lock = JSON.parse(readFileSync(path.join(vendor, "LOCK.json"), "utf8"));
  assert.equal(lock.version, version);
  assert.equal(lock.sha256, readFileSync(`public/data/movement-library/${version}.sha256`, "utf8").split(" ")[0]);
  assert.match(lock.synced_at, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
  assert.equal(lock.fitness_profile_schema_version, LIBRARY_CONFIG.fitness_profile_schema_version);

  assert.equal(run(["--verify", "--vendor-dir", vendor]).code, 0);
  appendFileSync(path.join(vendor, `movement-library-${version}.json`), " ");
  const tampered = run(["--verify", "--vendor-dir", vendor]);
  assert.equal(tampered.code, 1);
  assert.match(tampered.out, /doesn't match its sha256 in LOCK\.json/);
});

test("fails loudly and writes nothing on a checksum mismatch", { skip: !python && "python3 not found" }, () => {
  const site = tmp("ml-site-");
  cpSync("public/data", path.join(site, "data"), { recursive: true });
  cpSync("public/schemas", path.join(site, "schemas"), { recursive: true });
  appendFileSync(path.join(site, "data/movement-library", `${version}.json`), "\n");

  const vendor = tmp("ml-vendor-");
  const { code, out } = run(["--version", version, "--base-url", pathToFileURL(site).href, "--vendor-dir", vendor]);
  assert.equal(code, 1);
  assert.match(out, /CHECKSUM MISMATCH/);
  assert.equal(existsSync(path.join(vendor, "LOCK.json")), false);
});
