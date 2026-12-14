/**
 * Picks the review tier for a PR: a review:* label wins, otherwise the auto rules (D-004, D-005).
 * Pure: no git, no network.
 */

import { AUTO_THOROUGH_LINES, LABELS, type Tier } from "./config";
import type { FileChange } from "./context";

/** A change to any of these makes the auto tier thorough. */
export const HIGH_RISK_PATHS: readonly RegExp[] = [
  /^src\/app\/api\//,
  /^src\/lib\/(admin-auth|smart-cfd-auth|rate-limit|safe-redirect)\.ts$/,
  /^src\/db\/schema\.ts$/,
  /^drizzle\/[^/]+\.sql$/,
  /^\.github\/workflows\//,
  /^next\.config\.[cm]?[jt]s$/,
  /^vercel\.json$/,
];

export interface TierChoice {
  tier: Tier;
  /** Plain-language reason, shown in the comment and the job summary. */
  reason: string;
  /** review:full: ignore the stamp and review everything. */
  forceFull: boolean;
}

/** Lines the patch adds or removes, without the +/- marker or the file headers. */
export function changedLines(patch: string, kind: "+" | "-" | "both" = "both"): string[] {
  const out: string[] = [];
  for (const line of patch.split("\n")) {
    if (line.startsWith("+++") || line.startsWith("---")) continue;
    if ((kind === "+" || kind === "both") && line.startsWith("+")) out.push(line.slice(1));
    if ((kind === "-" || kind === "both") && line.startsWith("-")) out.push(line.slice(1));
  }
  return out;
}

/** A line shaped like a dependency entry: "name": "^1.2.3" (also ~, >=, workspace ranges starting with a digit). */
const DEPENDENCY_LINE = /^\s*"[^"]+"\s*:\s*"[\^~>=<]*\d/;

/** Why a file is high-risk, or null. */
export function highRiskReason(file: FileChange): string | null {
  if (HIGH_RISK_PATHS.some((re) => re.test(file.path))) return `high-risk path \`${file.path}\``;
  if (file.path === "package.json" && changedLines(file.patch).some((l) => DEPENDENCY_LINE.test(l))) {
    return "dependency change in `package.json`";
  }
  // Docs that mention env handling aren't env handling.
  if (/\.(mdx?|txt)$/i.test(file.path)) return null;
  const added = changedLines(file.patch, "+");
  if (added.some((l) => l.includes("NEXT_PUBLIC_"))) return `adds a \`NEXT_PUBLIC_\` variable in \`${file.path}\``;
  if (/\.(m|c)?[jt]sx?$/.test(file.path) && added.some((l) => l.includes("process.env"))) {
    return `reads \`process.env\` in \`${file.path}\``;
  }
  return null;
}

/**
 * @param labels    the PR's current labels
 * @param files     reviewable files of the whole PR (after exclusions), not just the delta
 * @param prevTier  the tier of the last successful review, if any
 */
export function pickTier(labels: readonly string[], files: readonly FileChange[], prevTier: Tier | null): TierChoice {
  const has = (l: string) => labels.includes(l);

  if (has(LABELS.skip)) return { tier: "skip", reason: `\`${LABELS.skip}\` label`, forceFull: false };
  if (files.length === 0) return { tier: "skip", reason: "nothing reviewable after exclusions", forceFull: false };
  if (has(LABELS.full)) return { tier: "thorough", reason: `\`${LABELS.full}\` label (one full pass)`, forceFull: true };
  if (has(LABELS.thorough)) return { tier: "thorough", reason: `\`${LABELS.thorough}\` label`, forceFull: false };
  if (has(LABELS.light)) return { tier: "light", reason: `\`${LABELS.light}\` label`, forceFull: false };

  for (const file of files) {
    const why = highRiskReason(file);
    if (why) return { tier: "thorough", reason: `auto: ${why}`, forceFull: false };
  }
  const lines = files.reduce((n, f) => n + f.additions + f.deletions, 0);
  if (lines > AUTO_THOROUGH_LINES) {
    return { tier: "thorough", reason: `auto: ${lines} changed lines (over ${AUTO_THOROUGH_LINES})`, forceFull: false };
  }
  // Re-reviews keep the PR's tier: an auto pick never lowers it.
  if (prevTier === "thorough") return { tier: "thorough", reason: "kept from the earlier review", forceFull: false };
  return { tier: "light", reason: `auto: ${lines} changed lines, no high-risk paths`, forceFull: false };
}

/** The tier went up since the last review, so the light review never covered the PR at this bar. */
export function tierRaised(prevTier: Tier | null, tier: Tier): boolean {
  return prevTier === "light" && tier === "thorough";
}
