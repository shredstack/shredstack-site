/**
 * Every tunable of the PR reviewer in one place. Docs name these constants instead of copying
 * the numbers (docs/README.md rule 4). Thresholds marked "ShredStack judgment" are tuned in
 * Phase 2 of docs/pr-review/plans/converging-tiered-review.md.
 */

export type Tier = "skip" | "light" | "thorough";
export type Lens = "correctness" | "ux" | "docs";
export type Severity = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";
export type Effort = "low" | "medium" | "high";

export const LENSES: readonly Lens[] = ["correctness", "ux", "docs"];
export const SEVERITIES: readonly Severity[] = ["CRITICAL", "HIGH", "MEDIUM", "LOW"];

export const LENS_LABELS: Record<Lens, string> = {
  correctness: "correctness and security",
  ux: "UX, accessibility and content",
  docs: "docs",
};

/** One model per call kind (D-012). Changing a lens's model is a one-line change here. */
export interface ModelChoice {
  model: string;
  effort: Effort;
}

export const MODELS: Record<"light" | Lens | "refute", ModelChoice> = {
  light: { model: "gpt-6-luna", effort: "low" },
  correctness: { model: "gpt-6.2-sol", effort: "medium" },
  ux: { model: "gpt-6.2-sol", effort: "medium" },
  docs: { model: "gpt-6.2-sol", effort: "medium" },
  refute: { model: "gpt-6.2-sol", effort: "medium" },
};

/**
 * USD per million tokens: input, cached input, output (reasoning is billed as output).
 * Source: https://developers.openai.com/api/docs/pricing, read 2026-12-11. An unknown model
 * prices at null and the comment says "cost unknown" rather than guessing.
 */
export const PRICES_PER_MILLION: Record<string, { input: number; cached: number; output: number }> = {
  "gpt-6.2-sol": { input: 2.0, cached: 0.1, output: 10.0 },
  "gpt-6-luna": { input: 0.1, cached: 0.01, output: 0.5 },
  "gpt-6.2-astra": { input: 8.0, cached: 0.4, output: 40.0 },
};

/** Room for reasoning plus the findings. OpenAI suggests starting near 25,000. */
export const MAX_OUTPUT_TOKENS = 25_000;

/** Per-request timeout. The workflow's timeout-minutes is the runaway guard. */
export const REQUEST_TIMEOUT_MS = 4 * 60 * 1000;

/**
 * Hard cap on one request (developer plus user message), in bytes (about 4 bytes a token, so ~150K
 * tokens). A request over it is never sent. ShredStack judgment.
 */
export const LENS_BUDGET_BYTES = 600_000;

/**
 * Of that budget, the most the docs lens spends on code diffs it reads only to check the docs
 * still match. Uncapped, they can be the largest part of the docs call. ShredStack judgment.
 */
export const DOCS_BACKGROUND_BUDGET_BYTES = 150_000;

/** Files larger than this aren't read whole; they go in as a diff only. ShredStack judgment. */
export const MAX_CONTENT_BYTES = 400_000;

/** The PR description is clipped to this many characters in the prompt. ShredStack judgment. */
export const MAX_PR_BODY_CHARS = 20_000;

/** GitHub rejects comments over 65,536 characters; this leaves a margin. */
export const MAX_COMMENT_CHARS = 65_000;

/** More reviewable changed lines than this makes the auto tier thorough. ShredStack judgment (D-005). */
export const AUTO_THOROUGH_LINES = 300;

/** From this round on, re-reviews are status-only plus new HIGH/CRITICAL in the delta. ShredStack judgment (D-006). */
export const CIRCUIT_BREAKER_ROUND = 4;

/**
 * The most findings open at once. New findings past it are dropped, worst kept first, and listed in
 * the job summary. It bounds the ledger so the sticky comment always fits under
 * `MAX_COMMENT_CHARS` (tests/pr-review/render.test.ts checks the worst case). ShredStack judgment.
 */
export const MAX_OPEN_FINDINGS = 60;

/** A finding's file path is stored clipped to this many characters. */
export const MAX_PATH_CHARS = 200;

/** Nit (LOW) cap per review. */
export const MAX_NITS: Record<Exclude<Tier, "skip">, number> = { thorough: 5, light: 3 };

/** Labels that control the review (D-004). */
export const LABELS = {
  skip: "review:skip",
  light: "review:light",
  thorough: "review:thorough",
  full: "review:full",
} as const;

/** Marks the sticky comment. The state block follows STATE_OPEN. */
export const COMMENT_MARKER = "<!-- shredstack-review -->";
export const STATE_OPEN = "<!-- shredstack-review-state";
export const STATE_VERSION = 1;

/** Only a state block in a comment by this login is trusted. */
export const BOT_LOGIN = "github-actions[bot]";

/** Who can acknowledge a finding by replying with its id (D-013). Anyone can comment on a public PR. */
export const ACK_ASSOCIATIONS = ["OWNER", "MEMBER", "COLLABORATOR"];
