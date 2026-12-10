/**
 * Immutability guard (spec §2, §10): a versioned file that's already on the published branch
 * (origin/main by default, which is what Vercel deploys) must never change or disappear.
 * Uses git; returns null when the ref isn't available (e.g. a shallow clone without main),
 * so callers can skip with a warning instead of failing.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { DATA_DIR, SCHEMA_DIR, isVersionedFile } from "./build";

export const PUBLISHED_REF = process.env.MOVEMENT_LIBRARY_PUBLISHED_REF ?? "origin/main";

const git = (args: string[], cwd: string) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 64 * 1024 * 1024 });

/** Versioned files on `ref`, as repo path → content. null when git or the ref is unavailable. */
export function publishedFiles(ref = PUBLISHED_REF, root = process.cwd()): Map<string, string> | null {
  try {
    git(["rev-parse", "--verify", "--quiet", `${ref}^{commit}`], root);
  } catch {
    return null;
  }
  const listed = git(["ls-tree", "-r", "--name-only", ref, "--", DATA_DIR, SCHEMA_DIR], root)
    .split("\n")
    .filter((p) => p && isVersionedFile(p));
  return new Map(listed.map((p) => [p, git(["show", `${ref}:${p}`], root)]));
}

/** Published versioned files that are missing or changed in the working tree. null = couldn't check. */
export function immutabilityViolations(ref = PUBLISHED_REF, root = process.cwd()): string[] | null {
  const published = publishedFiles(ref, root);
  if (!published) return null;
  const out: string[] = [];
  for (const [p, content] of published) {
    const file = path.join(root, p);
    if (!existsSync(file)) out.push(`${p} was published on ${ref} and has been deleted`);
    else if (readFileSync(file, "utf8") !== content) out.push(`${p} was published on ${ref} and has changed`);
  }
  return out;
}
