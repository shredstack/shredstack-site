/**
 * What each call sees: exclusions, which lens reads which file, priority order and the byte
 * budget. Pure: the caller (review.ts) reads git and passes FileChange objects in.
 *
 * The rule is "budget, not truncation": a file either goes in whole (diff plus full current
 * file), goes in as its diff only, or is listed as not reviewed. Never a silent cut.
 */

import type { Lens } from "./config";

export interface FileChange {
  path: string;
  status: "added" | "modified" | "deleted";
  additions: number;
  deletions: number;
  binary: boolean;
  /** Unified diff for this file in the current scope (full PR or delta), hunks only. */
  patch: string;
  /** The file at HEAD, or null when deleted, binary or too large to read. */
  content: string | null;
}

/** Generated files, lockfiles and data. Never sent to a model. CI's own checks cover the data. */
export const EXCLUDED_PATHS: readonly RegExp[] = [
  /(^|\/)package-lock\.json$/,
  /(^|\/)pnpm-lock\.yaml$/,
  /(^|\/)yarn\.lock$/,
  /^drizzle\/meta\//,
  /^tests\/fixtures\//,
  /^public\/.*\.json$/,
  /^public\/documents\//,
  /\.(png|jpe?g|gif|webp|avif|ico|svg|bmp|pdf|woff2?|ttf|otf|eot|mp3|mp4|mov|webm|zip|gz|tgz|csv|tsv|xlsx?)$/i,
];

export function isExcluded(path: string): boolean {
  return EXCLUDED_PATHS.some((re) => re.test(path));
}

export function reviewable(files: readonly FileChange[]): FileChange[] {
  return files.filter((f) => !f.binary && !isExcluded(f.path));
}

const isMarkdown = (p: string) => /\.mdx?$/i.test(p);
const isUserFacingContent = (p: string) => /^src\/content\//.test(p);

/** The lenses that read a file as one of their own (a primary file). */
export function lensesFor(path: string): Lens[] {
  if (isUserFacingContent(path)) return ["ux"];
  if (isMarkdown(path) || /^docs\//.test(path)) return ["docs"];

  const out: Lens[] = [];
  const ux =
    /^src\/app\/.*\.(tsx|jsx|css)$/.test(path) ||
    /^src\/app\/(sitemap|robots|manifest)\.ts$/.test(path) ||
    /^src\/components\//.test(path) ||
    /^src\/data\//.test(path) ||
    /^src\/lib\/(seo|site)\.ts$/.test(path) ||
    /^public\/.*\.(html?|css|js|txt|xml)$/.test(path);
  const correctness = !/^public\//.test(path) || /\.(js|mjs)$/.test(path);
  if (correctness) out.push("correctness");
  if (ux) out.push("ux");
  return out.length ? out : ["correctness"];
}

/**
 * Feature doc folders and the code each one documents. The docs lens gets the folder's README.md
 * (and, on a full pass, its decisions.md) when its code changes, so "behaviour changed but the doc
 * didn't" is checkable.
 */
export const FEATURE_DOCS: readonly { dir: string; code: readonly RegExp[] }[] = [
  {
    dir: "docs/how-fit-are-you",
    code: [
      /^src\/(app|lib|components)\/.*(fitness|movement|reference-data|questionnaire)/i,
      /^src\/data\/(movement-library|reference-data|questionnaire)\//,
      /^scripts\/(reference-data|fitness-test|build-movement-library)/,
      /^public\/data\/(movement-library|reference)\//,
    ],
  },
  {
    dir: "docs/pr-review",
    code: [/^\.github\/pr-review\//, /^\.github\/workflows\/ai_pr_review\.yml$/],
  },
];

export function featureDocsFor(paths: readonly string[], withDecisions = true): string[] {
  const dirs = FEATURE_DOCS.filter((f) => paths.some((p) => f.code.some((re) => re.test(p)))).map((f) => f.dir);
  return dirs.flatMap((d) => (withDecisions ? [`${d}/README.md`, `${d}/decisions.md`] : [`${d}/README.md`]));
}

/**
 * Lower goes first when the budget is tight: API routes, auth and schema, then src/lib, then the
 * app and components, then docs, then the rest.
 */
export function priority(path: string): number {
  if (
    /^src\/app\/api\//.test(path) ||
    /^src\/db\/schema\.ts$/.test(path) ||
    /^drizzle\/[^/]+\.sql$/.test(path) ||
    /^src\/lib\/(admin-auth|smart-cfd-auth|rate-limit|safe-redirect)\.ts$/.test(path) ||
    /^\.github\/workflows\//.test(path)
  ) {
    return 0;
  }
  if (/^src\/lib\//.test(path)) return 1;
  if (/^src\/(app|components)\//.test(path)) return 2;
  if (/^docs\//.test(path) || isMarkdown(path)) return 3;
  return 4;
}

export function byPriority<T extends { path: string }>(files: readonly T[]): T[] {
  return [...files].sort((a, b) => priority(a.path) - priority(b.path) || a.path.localeCompare(b.path));
}

// ---------------------------------------------------------------------------------------------
// Rendering files into the prompt
// ---------------------------------------------------------------------------------------------

/** Number every line so the model can cite file:line from what it was shown. */
export function numbered(content: string): string {
  const lines = content.replace(/\n$/, "").split("\n");
  const width = String(lines.length).length;
  return lines.map((l, i) => `${String(i + 1).padStart(width)}| ${l}`).join("\n");
}

function header(f: FileChange, note = ""): string {
  const counts = f.status === "deleted" ? `−${f.deletions}` : `+${f.additions} −${f.deletions}`;
  return `=== FILE ${f.path} (${f.status}, ${counts})${note} ===`;
}

/** The whole entry: for an added file the file is the diff; for a modified one, both. */
export function fullSection(f: FileChange): string {
  if (f.status === "deleted") return `${header(f)}\n--- diff ---\n${f.patch}`;
  if (f.content === null) return diffSection(f);
  if (f.status === "added") return `${header(f)}\n--- file, numbered ---\n${numbered(f.content)}`;
  return `${header(f)}\n--- diff ---\n${f.patch}\n--- current file, numbered ---\n${numbered(f.content)}`;
}

export function diffSection(f: FileChange, note = " [diff only]"): string {
  return `${header(f, note)}\n--- diff ---\n${f.patch}`;
}

/** A file that isn't part of the change but is given for reference (feature docs, cited files). */
export function referenceSection(path: string, content: string): string {
  return `=== REFERENCE ${path} (unchanged in this scope, numbered) ===\n${numbered(content)}`;
}

export interface PackItem {
  path: string;
  /** Preferred rendering, then a smaller fallback, if any. */
  full: string;
  fallback?: string;
  /** Not counted as "not reviewed" when it doesn't fit (reference material). */
  optional?: boolean;
  /** `full` is itself only the diff (the file was too large to read), so it counts as diff only. */
  diffOnly?: boolean;
}

export interface Packed {
  text: string;
  bytes: number;
  /** Files of the change that went in whole. */
  included: string[];
  /** Files of the change that went in as their diff only. */
  diffOnly: string[];
  /** Optional reference and background items that fit (not counted as reviewed). */
  references: string[];
  /** Files of the change that didn't fit at all. */
  skipped: string[];
}

const bytesOf = (s: string) => Buffer.byteLength(s, "utf8");

/** Fill the budget in the order given. Items that don't fit fall back, then are skipped and listed. */
export function pack(items: readonly PackItem[], budgetBytes: number): Packed {
  const parts: string[] = [];
  const out: Packed = { text: "", bytes: 0, included: [], diffOnly: [], references: [], skipped: [] };
  for (const item of items) {
    const full = bytesOf(item.full) + 2;
    if (out.bytes + full <= budgetBytes) {
      parts.push(item.full);
      out.bytes += full;
      (item.optional ? out.references : item.diffOnly ? out.diffOnly : out.included).push(item.path);
      continue;
    }
    if (item.fallback !== undefined) {
      const small = bytesOf(item.fallback) + 2;
      if (out.bytes + small <= budgetBytes) {
        parts.push(item.fallback);
        out.bytes += small;
        out.diffOnly.push(item.path);
        continue;
      }
    }
    if (!item.optional) out.skipped.push(item.path);
  }
  out.text = parts.join("\n\n");
  return out;
}

/** A changed file as a pack item: whole if it fits, else its diff. */
export function changeItem(f: FileChange): PackItem {
  const full = fullSection(f);
  const fallback = f.status === "modified" && f.content !== null ? diffSection(f) : undefined;
  // A modified file too large to read goes in as its diff even when it fits: say so.
  const diffOnly = f.status === "modified" && f.content === null;
  return { path: f.path, full, fallback, ...(diffOnly ? { diffOnly } : {}) };
}

/**
 * The new-side line ranges a file's diff touches (hunk headers, context lines included), or null
 * when every line counts as changed (an added file) or no line can be cited (a deleted file).
 */
export function changedRanges(f: FileChange): [number, number][] | null {
  if (f.status !== "modified") return null;
  const out: [number, number][] = [];
  for (const m of f.patch.matchAll(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/gm)) {
    const start = Number(m[1]);
    const count = m[2] === undefined ? 1 : Number(m[2]);
    if (count > 0) out.push([start, start + count - 1]);
    else out.push([start, start]); // a pure deletion: the line it sits next to
  }
  return out;
}

/** A changed file the lens reads only as background (the docs lens reading code): diff only. */
export function backgroundItem(f: FileChange): PackItem {
  return { path: f.path, full: diffSection(f, " [code change, diff only, for checking the docs]"), optional: true };
}
