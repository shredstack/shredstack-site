/** Thin git wrappers. Arguments go to execFile, never through a shell. */

import { execFileSync } from "node:child_process";
import type { FileChange } from "./context";
import { isExcluded } from "./context";
import { MAX_CONTENT_BYTES } from "./config";

export function git(args: string[], opts: { allowFail?: boolean } = {}): string {
  try {
    return execFileSync("git", ["-c", "core.quotePath=false", ...args], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });
  } catch (error) {
    if (opts.allowFail) return "";
    throw error;
  }
}

export function commitExists(sha: string): boolean {
  try {
    execFileSync("git", ["cat-file", "-e", `${sha}^{commit}`], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

export function isAncestor(ancestor: string, of: string): boolean {
  try {
    execFileSync("git", ["merge-base", "--is-ancestor", ancestor, of], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

export const mergeBase = (a: string, b: string) => git(["merge-base", a, b]).trim();

/** Make sure the PR's commits are present (local runs, shallow clones). */
export function ensureCommits(prNumber: number, shas: string[]): void {
  if (shas.every(commitExists)) return;
  git(["fetch", "--no-tags", "--quiet", "origin", `+refs/pull/${prNumber}/head:refs/remotes/origin/pr/${prNumber}`], { allowFail: true });
  for (const sha of shas) {
    if (!commitExists(sha)) git(["fetch", "--no-tags", "--quiet", "origin", sha], { allowFail: true });
  }
  const missing = shas.filter((s) => !commitExists(s));
  if (missing.length) throw new Error(`Commits not available locally: ${missing.join(", ")}. Fetch them and retry.`);
}

/** Paths changed between two commits (no rename detection: a rename is a delete plus an add). */
export function changedPaths(from: string, to: string): string[] {
  return git(["diff", "--no-renames", "--name-only", "-z", from, to]).split("\0").filter(Boolean);
}

/** Commits on the branch's own line (first parents) after `from`. */
export const firstParentCommits = (from: string, to: string) => git(["rev-list", "--first-parent", `${from}..${to}`]).split("\n").filter(Boolean);

export const parentsOf = (sha: string) => git(["rev-list", "--parents", "-n", "1", sha]).trim().split(" ").slice(1);

/**
 * A push that only merges the base branch in: every new first-parent commit is a merge whose other
 * parents are already on the base branch.
 */
export function isMergeFromBaseOnly(stamp: string, head: string, baseSha: string): boolean {
  const commits = firstParentCommits(stamp, head);
  if (!commits.length) return false;
  return commits.every((c) => {
    const parents = parentsOf(c);
    return parents.length > 1 && parents.slice(1).every((p) => isAncestor(p, baseSha));
  });
}

/** Hunks only: drops the diff --git / index / --- / +++ header lines. */
function hunksOnly(patch: string): string {
  const at = patch.indexOf("\n@@");
  if (patch.startsWith("@@")) return patch.trimEnd();
  return at >= 0 ? patch.slice(at + 1).trimEnd() : patch.trimEnd();
}

/**
 * The changed files between two commits, limited to `only` when given. Excluded paths (lockfiles,
 * generated data) are listed but never read.
 */
export function collectChanges(from: string, to: string, only?: ReadonlySet<string>): FileChange[] {
  const stats = new Map<string, { add: number; del: number; binary: boolean }>();
  // --numstat -z: "added\tdeleted\tpath\0"
  for (const rec of git(["diff", "--no-renames", "--numstat", "-z", from, to]).split("\0")) {
    const m = /^(-|\d+)\t(-|\d+)\t(.+)$/s.exec(rec);
    if (!m) continue;
    stats.set(m[3], { add: m[1] === "-" ? 0 : Number(m[1]), del: m[2] === "-" ? 0 : Number(m[2]), binary: m[1] === "-" });
  }
  const status = new Map<string, string>();
  const ns = git(["diff", "--no-renames", "--name-status", "-z", from, to]).split("\0");
  for (let i = 0; i + 1 < ns.length; i += 2) status.set(ns[i + 1], ns[i]);

  const out: FileChange[] = [];
  for (const [path, s] of stats) {
    if (only && !only.has(path)) continue;
    const code = status.get(path) ?? "M";
    const kind: FileChange["status"] = code.startsWith("A") ? "added" : code.startsWith("D") ? "deleted" : "modified";
    const skipRead = s.binary || isExcluded(path);
    let content: string | null = null;
    if (!skipRead && kind !== "deleted") {
      const size = Number(git(["cat-file", "-s", `${to}:${path}`], { allowFail: true }).trim() || 0);
      if (size <= MAX_CONTENT_BYTES) content = git(["show", `${to}:${path}`], { allowFail: true });
    }
    out.push({
      path,
      status: kind,
      additions: s.add,
      deletions: s.del,
      binary: s.binary,
      // --literal-pathspecs: a path like "app/[slug]/page.tsx" is a name, not a glob.
      patch: skipRead ? "" : hunksOnly(git(["--literal-pathspecs", "diff", "--no-renames", "-U3", from, to, "--", path])),
      content,
    });
  }
  return out;
}

/** Whether `path` is a file (not a folder) at `sha`. */
export function isFileAt(sha: string, path: string): boolean {
  return git(["cat-file", "-t", `${sha}:${path}`], { allowFail: true }).trim() === "blob";
}

/** Git's empty tree (SHA-1 repos), for diffing a file against nothing. */
const EMPTY_TREE = "4b825dc642cb6eb9a060e54bf8d69288fbee4904";

/**
 * Whether git classifies the file at `sha` as binary: the same test (content and .gitattributes)
 * that marks a changed file binary in `collectChanges`. A missing file counts as binary, so it's
 * never read.
 */
export function isBinaryAt(sha: string, path: string): boolean {
  const out = git(["--literal-pathspecs", "diff", "--no-renames", "--numstat", EMPTY_TREE, sha, "--", path], { allowFail: true });
  return !out.trim() || out.startsWith("-\t-\t");
}

/** A file at a commit, or null if it doesn't exist there. */
export function readAt(sha: string, path: string): string | null {
  try {
    return execFileSync("git", ["show", `${sha}:${path}`], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] });
  } catch {
    return null;
  }
}
