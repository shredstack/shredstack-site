/**
 * The finding ledger. It lives as JSON in a hidden block at the end of the sticky comment; the
 * workflow owns it, and the model never writes it. A finding leaves "open" only with an explicit
 * status (fixed or acknowledged), so findings can't silently disappear between rounds.
 * Pure: no git, no network.
 */

import {
  ACK_ASSOCIATIONS,
  BOT_LOGIN,
  CIRCUIT_BREAKER_ROUND,
  COMMENT_MARKER,
  MAX_NITS,
  MAX_OPEN_FINDINGS,
  MAX_PATH_CHARS,
  STATE_OPEN,
  STATE_VERSION,
  type Lens,
  type Severity,
  type Tier,
} from "./config";
import type { RawFinding, RawStatus } from "./schema";

export interface Finding {
  id: string;
  sev: Severity;
  lens: Lens;
  file: string;
  line: number | null;
  title: string;
  detail: string;
  fix: string | null;
  rule: string;
  preexisting: boolean;
  status: "open" | "fixed" | "acknowledged";
  /** The latest re-check of an open finding. "new" in the round it was raised. */
  check: "new" | "not_addressed" | "unclear";
  /** Evidence for the latest status, or who acknowledged it. */
  note: string | null;
  raised: number;
  closed: number | null;
}

/** A LOW finding. Shown for the current round only, never tracked or carried forward. */
export interface Nit {
  lens: Lens;
  file: string;
  line: number | null;
  title: string;
  detail: string;
}

export interface Round {
  round: number;
  at: string;
  sha: string;
  scope: "full" | "delta";
  tier: Tier;
  files: number;
  newCount: number;
  fixedCount: number;
  seconds: number;
  cost: number | null;
  /** Why this round was full when a delta was possible, e.g. a force-push. */
  note: string | null;
}

export interface Gap {
  path: string;
  why: "budget" | "diff only";
  /** The call that didn't see the file whole. Absent in ledgers written before it was tracked. */
  lens?: Lens | "light";
}

export interface State {
  v: number;
  /**
   * The highest finding number ever assigned. Ids never repeat, even when the comment had to drop
   * closed findings from the stored ledger to fit GitHub's size limit.
   */
  seq: number;
  /** The last successfully reviewed commit (the stamp). */
  sha: string | null;
  tier: Tier | null;
  tierReason: string | null;
  round: number;
  findings: Finding[];
  nits: Nit[];
  /**
   * Files a call read only as a diff, or not at all, per call kind. Kept across delta rounds until
   * a later round covers the file; replaced on a full pass.
   */
  unreviewed: Gap[];
  rounds: Round[];
  /** Set when the latest run didn't produce a review. Cleared by the next successful round. */
  status: { kind: "failed" | "skipped"; sha: string; message: string } | null;
}

export function emptyState(): State {
  return { v: STATE_VERSION, seq: 0, sha: null, tier: null, tierReason: null, round: 0, findings: [], nits: [], unreviewed: [], rounds: [], status: null };
}

// ---------------------------------------------------------------------------------------------
// The state block
// ---------------------------------------------------------------------------------------------

/** JSON with < and > escaped, so no string in it can close the HTML comment. */
export function serializeState(state: State): string {
  const json = JSON.stringify(state).replace(/</g, "\\u003c").replace(/>/g, "\\u003e");
  return `${STATE_OPEN}\n${json}\n-->`;
}

/** The last state block in a comment body, or null if there's none or it's unreadable. */
export function parseState(body: string): State | null {
  const start = body.lastIndexOf(STATE_OPEN);
  if (start < 0) return null;
  const end = body.indexOf("-->", start);
  if (end < 0) return null;
  try {
    const raw = JSON.parse(body.slice(start + STATE_OPEN.length, end).trim()) as Partial<State>;
    if (raw.v !== STATE_VERSION || !Array.isArray(raw.findings) || !Array.isArray(raw.rounds)) return null;
    return { ...emptyState(), ...raw } as State;
  } catch {
    return null;
  }
}

export interface IssueComment {
  id: number;
  body?: string | null;
  html_url?: string;
  created_at: string;
  user: { login: string; type?: string } | null;
  author_association?: string;
}

/** The workflow's sticky comment. Only one written by the Actions bot is trusted. */
export function findSticky<T extends IssueComment>(comments: readonly T[]): T | null {
  const mine = comments.filter((c) => c.user?.login === BOT_LOGIN && (c.body ?? "").includes(COMMENT_MARKER));
  return mine.length ? mine[mine.length - 1] : null;
}

// ---------------------------------------------------------------------------------------------
// Acknowledgements: ticked boxes and replies (D-013)
// ---------------------------------------------------------------------------------------------

/** Ids whose checkbox is ticked in the rendered comment. Matches only lines render.ts writes. */
export function tickedIds(body: string): Set<string> {
  const ids = new Set<string>();
  for (const m of body.matchAll(/^- \[[xX]\] \*\*(F\d+) ·/gm)) ids.add(m[1]);
  return ids;
}

/**
 * Ids acknowledged by an explicit command in a comment: a line that starts with `ack` followed by
 * one or more ids ("ack F3: intentional, …", "ack F1, F2"). A plain mention ("F1 is still broken")
 * is not an acknowledgement, and neither is an `ack` line that Markdown shows as quoted or code
 * rather than as the reply's own text: a blockquote ("> ack F1"), a fenced or indented code block,
 * or an HTML comment (D-016).
 */
export function ackCommandIds(body: string): string[] {
  const ids: string[] = [];
  let fence: string | null = null;
  let inComment = false;
  for (const line of body.replace(/\r\n?/g, "\n").split("\n")) {
    if (inComment) {
      if (line.includes("-->")) inComment = false;
      continue;
    }
    // A fence closes on the same character, at least as long, with nothing after it.
    const f = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (fence) {
      if (f && f[1][0] === fence[0] && f[1].length >= fence.length && !f[2].trim()) fence = null;
      continue;
    }
    if (f && !(f[1][0] === "`" && f[2].includes("`"))) {
      fence = f[1];
      continue;
    }
    if (/^ {0,3}<!--/.test(line)) {
      if (!line.includes("-->")) inComment = true;
      continue;
    }
    if (/^\s*>/.test(line)) continue;
    // At most three spaces of indent: four or more (or a tab) is an indented code block.
    const cmd = /^ {0,3}ack\s+((?:F\d+\b[\s,&]*(?:and\s+)?)+)/i.exec(line);
    if (!cmd) continue;
    for (const m of cmd[1].matchAll(/F(\d+)/gi)) ids.push(`F${m[1]}`);
  }
  return ids;
}

/**
 * Ids acknowledged in replies posted after `since` by someone who can acknowledge (owner, member,
 * collaborator). Anyone can comment on a public PR, so other authors are ignored. An edit to an
 * older reply doesn't count: only the creation time is checked.
 */
export function replyAcks(comments: readonly IssueComment[], since: string | null, openIds: ReadonlySet<string>): Map<string, string> {
  const acks = new Map<string, string>();
  const after = since ? Date.parse(since) : 0;
  for (const c of comments) {
    if (!c.user || c.user.type === "Bot" || c.user.login === BOT_LOGIN) continue;
    if (!ACK_ASSOCIATIONS.includes(c.author_association ?? "")) continue;
    if (Date.parse(c.created_at) <= after) continue;
    for (const id of ackCommandIds(c.body ?? "")) {
      if (openIds.has(id) && !acks.has(id)) acks.set(id, `reply by @${c.user.login}`);
    }
  }
  return acks;
}

/** Mark findings acknowledged. Returns how many changed. */
export function applyAcks(state: State, acks: ReadonlyMap<string, string>, round: number): number {
  let n = 0;
  for (const f of state.findings) {
    const why = acks.get(f.id);
    if (f.status === "open" && why) {
      f.status = "acknowledged";
      f.note = why;
      f.closed = round;
      n++;
    }
  }
  return n;
}

export const openFindings = (state: State) => state.findings.filter((f) => f.status === "open");

// ---------------------------------------------------------------------------------------------
// Statuses from the model
// ---------------------------------------------------------------------------------------------

/**
 * Apply the model's statuses to the findings it was asked about. A finding it didn't answer
 * stays open as "not addressed": it never just disappears. Returns how many were fixed.
 */
export function applyStatuses(state: State, statuses: readonly RawStatus[], askedIds: ReadonlySet<string>, round: number): number {
  const byId = new Map(statuses.map((s) => [s.id.trim().toUpperCase(), s]));
  let fixed = 0;
  for (const f of state.findings) {
    if (f.status !== "open" || !askedIds.has(f.id)) continue;
    const s = byId.get(f.id);
    if (!s) {
      f.check = "not_addressed";
      f.note = "not re-checked by the reviewer this round";
    } else if (s.status === "fixed") {
      f.status = "fixed";
      f.closed = round;
      f.note = s.note || null;
      fixed++;
    } else {
      f.check = s.status;
      f.note = s.note || null;
    }
  }
  return fixed;
}

/**
 * Open HIGH or CRITICAL findings that a lens was asked about this round and kept open (not
 * addressed, or unclear). The refute pass checks each against its original failure (D-024).
 */
export function keptOpenBlockers(state: State, statuses: readonly RawStatus[], askedIds: ReadonlySet<string>): Finding[] {
  const answered = new Map(statuses.map((s) => [s.id.trim().toUpperCase(), s.status]));
  return openFindings(state).filter((f) => isBlocking(f.sev) && askedIds.has(f.id) && answered.has(f.id) && answered.get(f.id) !== "fixed");
}

export interface RecheckVerdict {
  id: string;
  verdict: "upheld" | "downgraded" | "refuted";
  severity: Severity | null;
  reason: string;
}

/**
 * Apply the refute pass's verdicts on re-checked blockers (D-024): `refuted` means the original
 * failure no longer happens, so the finding is fixed; `downgraded` lowers it, never below MEDIUM
 * (an open finding stays something to fix or explain); `upheld` leaves it as the lens left it.
 * Returns how many were fixed, and a line per change for the job summary.
 */
export function applyRechecks(state: State, verdicts: readonly RecheckVerdict[], round: number): { fixed: number; log: string[] } {
  const byId = new Map(verdicts.map((v) => [v.id, v]));
  let fixed = 0;
  const log: string[] = [];
  for (const f of openFindings(state)) {
    const v = byId.get(f.id);
    if (!v || v.verdict === "upheld") continue;
    if (v.verdict === "refuted") {
      f.status = "fixed";
      f.closed = round;
      f.note = `The original failure no longer happens: ${v.reason}`;
      fixed++;
      log.push(`re-check ${f.id}: original failure no longer happens, fixed (${v.reason})`);
    } else {
      const sev: Severity = v.severity === "CRITICAL" || v.severity === "HIGH" ? v.severity : "MEDIUM";
      if (sev === f.sev) continue;
      log.push(`re-check ${f.id}: ${f.sev}→${sev} (${v.reason})`);
      f.note = `Downgraded from ${f.sev} on re-check: ${v.reason}`;
      f.sev = sev;
    }
  }
  return { fixed, log };
}

/** Open findings that weren't sent for re-checking (their lens had nothing new) stay as they were, marked not addressed. */
export function markUnchecked(state: State, askedIds: ReadonlySet<string>): void {
  for (const f of openFindings(state)) {
    if (!askedIds.has(f.id) && f.check === "new") f.check = "not_addressed";
  }
}

// ---------------------------------------------------------------------------------------------
// New findings: the contract, enforced in code
// ---------------------------------------------------------------------------------------------

const BLOCKING: ReadonlySet<Severity> = new Set(["CRITICAL", "HIGH"]);
export const isBlocking = (sev: Severity) => BLOCKING.has(sev);

export function normalizePath(p: string): string {
  return p.trim().replace(/^`|`$/g, "").replace(/^(\.\/|a\/|b\/)/, "");
}

export interface AdmitContext {
  round: number;
  scope: "full" | "delta";
  tier: Exclude<Tier, "skip">;
  /** Files of the PR changed in this scope (the delta on a re-review). */
  scopeFiles: ReadonlySet<string>;
  /**
   * Changed new-side line ranges per scope file (`changedRanges` in context.ts: added lines, and the
   * lines either side of a deletion; not the hunks' unchanged context). A file with no entry, or a
   * null entry, counts as changed on every line (an added or deleted file).
   */
  ranges?: ReadonlyMap<string, readonly (readonly [number, number])[] | null>;
}

/**
 * The finding cites a changed line of a file in scope. In a modified file a finding with no line
 * can't be placed on a changed line, so it doesn't count as on one.
 */
export function onChangedLine(f: { file: string; line: number | null }, ctx: AdmitContext): boolean {
  if (!ctx.scopeFiles.has(f.file)) return false;
  const ranges = ctx.ranges?.get(f.file);
  if (!ranges) return true;
  if (f.line === null) return false;
  return ranges.some(([a, b]) => f.line! >= a && f.line! <= b);
}

/**
 * Why the scope fence drops a finding at its (final) severity, or null if it passes:
 * - pre-existing problems only at HIGH or CRITICAL;
 * - on a re-review, findings off the delta's changed lines only at HIGH or CRITICAL, except a
 *   docs-lens finding that a doc is now stale (a doc the change didn't touch, at MEDIUM);
 * - from the circuit-breaker round on, only HIGH or CRITICAL on the delta's changed lines, with no
 *   stale-doc exception (D-006).
 * Called on the model's severity at admission, and again after a refute downgrade.
 */
export function fenceReason(f: RawFinding, ctx: AdmitContext): string | null {
  const blocking = isBlocking(f.severity);
  if (f.preexisting && !blocking) return "pre-existing below HIGH";
  if (ctx.scope !== "delta") return null;
  const inScope = onChangedLine(f, ctx);
  if (ctx.round >= CIRCUIT_BREAKER_ROUND) return blocking && inScope ? null : `circuit-breaker (round ${ctx.round})`;
  const staleDoc = f.lens === "docs" && !f.preexisting && f.severity !== "LOW";
  if (!inScope && !staleDoc && !blocking) return "outside the delta's changed lines, below HIGH";
  return null;
}

export interface Admitted {
  tracked: RawFinding[];
  nits: Nit[];
  dropped: { finding: RawFinding; why: string }[];
}

const key = (f: { file: string; line: number | null; title: string }) =>
  `${f.file}:${f.line ?? ""}:${f.title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().slice(0, 48)}`;

/**
 * Apply the scope fence (`fenceReason`) and the nit budget to the model's new findings:
 * - LOW findings become nits, capped per tier;
 * - duplicates (same file, line and title) of each other, of an open finding or of an
 *   acknowledged one are merged. A fixed finding can be raised again if it regresses.
 */
export function admitFindings(raw: readonly RawFinding[], ctx: AdmitContext, existing: readonly Finding[] = []): Admitted {
  const out: Admitted = { tracked: [], nits: [], dropped: [] };
  const seen = new Set(existing.filter((f) => f.status !== "fixed").map(key));

  for (const r of raw) {
    const f = { ...r, file: normalizePath(r.file) };
    let why = fenceReason(f, ctx);
    if (!why && seen.has(key(f))) why = "duplicate";
    if (why) {
      out.dropped.push({ finding: f, why });
      continue;
    }
    seen.add(key(f));
    if (f.severity === "LOW") {
      if (out.nits.length < MAX_NITS[ctx.tier]) out.nits.push({ lens: f.lens, file: f.file, line: f.line, title: f.title, detail: f.detail });
      else out.dropped.push({ finding: f, why: "nit budget" });
    } else {
      out.tracked.push(f);
    }
  }
  return out;
}

export function nextId(state: State): number {
  return state.findings.reduce((n, f) => Math.max(n, Number(f.id.slice(1)) || 0), state.seq ?? 0) + 1;
}

const SEVERITY_ORDER: readonly Severity[] = ["CRITICAL", "HIGH", "MEDIUM", "LOW"];

/**
 * Keep the open findings at most `MAX_OPEN_FINDINGS`, so the ledger fits in one comment. A new HIGH
 * or CRITICAL is always kept, even past the cap: dropping one would let the check pass with a
 * blocker nobody sees (D-025). MEDIUM findings fill the room that's left, worst first; the rest are
 * returned as over the cap.
 */
export function capNew<T extends { severity: Severity }>(tracked: readonly T[], openNow: number): { kept: T[]; over: T[] } {
  const blockers = tracked.filter((f) => isBlocking(f.severity));
  const room = Math.max(0, MAX_OPEN_FINDINGS - openNow - blockers.length);
  const rest = tracked
    .filter((f) => !isBlocking(f.severity))
    .sort((a, b) => SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity));
  const kept = new Set([...blockers, ...rest.slice(0, room)]);
  return { kept: tracked.filter((f) => kept.has(f)), over: tracked.filter((f) => !kept.has(f)) };
}

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** Add admitted findings with workflow-assigned ids (F1, F2, …), stable across rounds. */
export function addFindings(state: State, admitted: readonly RawFinding[], round: number): Finding[] {
  let id = nextId(state);
  const added = admitted.map<Finding>((r) => ({
    id: `F${id++}`,
    sev: r.severity,
    lens: r.lens,
    file: clip(r.file, MAX_PATH_CHARS),
    line: r.line,
    title: clip(r.title, 240),
    detail: clip(r.detail, 1200),
    fix: r.fix ? clip(r.fix, 600) : null,
    rule: clip(r.rule, 120),
    preexisting: r.preexisting,
    status: "open",
    check: "new",
    note: null,
    raised: round,
    closed: null,
  }));
  state.findings.push(...added);
  state.seq = Math.max(state.seq ?? 0, id - 1);
  return added;
}

/** Key for `mergeGaps`' `covered` set: this call kind read this file whole. */
export const coverKey = (path: string, kind: Lens | "light") => `${path}\0${kind}`;

/**
 * The coverage gaps to record after a round. A full pass replaces them. A delta keeps an earlier
 * gap until a call of the same kind reads that file whole (`covered`, keyed by `coverKey`): a light
 * call doesn't clear a lens's gap, and a lens that didn't run clears nothing. A gap from before
 * gaps had a kind is cleared by any call that read the file whole.
 */
export function mergeGaps(previous: readonly Gap[], current: readonly Gap[], scope: "full" | "delta", covered: ReadonlySet<string>): Gap[] {
  const coveredPaths = new Set([...covered].map((k) => k.split("\0")[0]));
  const isCovered = (g: Gap) => (g.lens ? covered.has(coverKey(g.path, g.lens)) : coveredPaths.has(g.path));
  const kept = scope === "full" ? [] : previous.filter((g) => !isCovered(g));
  const out = new Map<string, Gap>();
  for (const g of [...kept, ...current]) out.set(`${g.path}\0${g.lens ?? ""}`, g);
  return [...out.values()];
}

/** Closed findings keep only what the comment shows, so the state block stays small. */
export function compact(state: State): void {
  for (const f of state.findings) {
    if (f.status !== "open") {
      f.detail = "";
      f.fix = null;
    }
  }
  state.rounds = state.rounds.slice(-20);
}

export type Banner = "changes" | "almost" | "converged";

export function banner(state: State): { kind: Banner; blocking: number; medium: number } {
  const open = openFindings(state);
  const blocking = open.filter((f) => isBlocking(f.sev)).length;
  const medium = open.length - blocking;
  return { kind: blocking ? "changes" : medium ? "almost" : "converged", blocking, medium };
}

export const hasBlockingOpen = (state: State) => openFindings(state).some((f) => isBlocking(f.sev));
