/** Synthetic inputs for the PR reviewer's tests. No git, no network. */
import type { FileChange } from "../../.github/pr-review/context";
import type { Finding, Round, State } from "../../.github/pr-review/ledger";
import { emptyState } from "../../.github/pr-review/ledger";
import type { RawFinding } from "../../.github/pr-review/schema";

export function change(path: string, o: Partial<FileChange> = {}): FileChange {
  return { path, status: "modified", additions: 5, deletions: 1, binary: false, patch: "@@ -1,1 +1,1 @@\n-old\n+new", content: "line one\nline two\n", ...o };
}

export function raw(o: Partial<RawFinding> = {}): RawFinding {
  return {
    severity: "MEDIUM",
    lens: "correctness",
    file: "src/lib/example.ts",
    line: 10,
    title: "Example problem",
    detail: "Example detail.",
    fix: "Example fix.",
    rule: "correctness: logic",
    preexisting: false,
    ...o,
  };
}

export function finding(id: string, o: Partial<Finding> = {}): Finding {
  return {
    id,
    sev: "MEDIUM",
    lens: "correctness",
    file: "src/lib/example.ts",
    line: 10,
    title: `Problem ${id}`,
    detail: "Detail.",
    fix: "Fix.",
    rule: "correctness: logic",
    preexisting: false,
    status: "open",
    check: "new",
    note: null,
    raised: 1,
    closed: null,
    ...o,
  };
}

export function round(n: number, o: Partial<Round> = {}): Round {
  return { round: n, at: `2026-12-1${n}T10:00:00.000Z`, sha: `${n}`.repeat(40), scope: n === 1 ? "full" : "delta", tier: "thorough", files: 3, newCount: 1, fixedCount: 0, seconds: 95, cost: 0.12, note: null, ...o };
}

export function stateWith(findings: Finding[], rounds = 1): State {
  const s = emptyState();
  s.findings = findings;
  s.rounds = Array.from({ length: rounds }, (_, i) => round(i + 1));
  s.round = rounds;
  s.sha = "a".repeat(40);
  s.tier = "thorough";
  s.tierReason = "auto: high-risk path";
  return s;
}

export const META = { repo: "example/site", models: "light `m-light`, thorough `m-thorough`" };
