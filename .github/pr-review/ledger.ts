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

export interface State {
  v: number;
  /** The last successfully reviewed commit (the stamp). */
  sha: string | null;
  tier: Tier | null;
  tierReason: string | null;
  round: number;
  findings: Finding[];
  nits: Nit[];
  /** Files of the last round that didn't fit the budget, or went in as a diff only. */
  unreviewed: { path: string; why: "budget" | "diff only" }[];
  rounds: Round[];
  /** Set when the latest run didn't produce a review. Cleared by the next successful round. */
  status: { kind: "failed" | "skipped"; sha: string; message: string } | null;
}

export function emptyState(): State {
  return { v: STATE_VERSION, sha: null, tier: null, tierReason: null, round: 0, findings: [], nits: [], unreviewed: [], rounds: [], status: null };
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
 * Ids mentioned in replies since `since` by someone who can acknowledge (owner, member,
 * collaborator). Anyone can comment on a public PR, so other authors are ignored.
 */
export function replyAcks(comments: readonly IssueComment[], since: string | null, openIds: ReadonlySet<string>): Map<string, string> {
  const acks = new Map<string, string>();
  const after = since ? Date.parse(since) : 0;
  for (const c of comments) {
    if (!c.user || c.user.type === "Bot" || c.user.login === BOT_LOGIN) continue;
    if (!ACK_ASSOCIATIONS.includes(c.author_association ?? "")) continue;
    if (Date.parse(c.created_at) <= after) continue;
    for (const m of (c.body ?? "").matchAll(/\b(F\d+)\b/g)) {
      if (openIds.has(m[1]) && !acks.has(m[1])) acks.set(m[1], `reply by @${c.user.login}`);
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
}

export interface Admitted {
  tracked: RawFinding[];
  nits: Nit[];
  dropped: { finding: RawFinding; why: string }[];
}

const key = (f: { file: string; line: number | null; title: string }) =>
  `${f.file}:${f.line ?? ""}:${f.title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().slice(0, 48)}`;

/**
 * Apply the scope fence and the nit budget to the model's new findings:
 * - pre-existing problems only at HIGH or CRITICAL;
 * - on a re-review, findings outside the delta only at HIGH or CRITICAL;
 * - from the circuit-breaker round on, only HIGH or CRITICAL in the delta;
 * - LOW findings become nits, capped per tier;
 * - duplicates (same file, line and title) are merged.
 */
export function admitFindings(raw: readonly RawFinding[], ctx: AdmitContext, existing: readonly Finding[] = []): Admitted {
  const out: Admitted = { tracked: [], nits: [], dropped: [] };
  const seen = new Set(existing.filter((f) => f.status === "open").map(key));
  const breaker = ctx.scope === "delta" && ctx.round >= CIRCUIT_BREAKER_ROUND;

  for (const r of raw) {
    const f = { ...r, file: normalizePath(r.file) };
    const blocking = isBlocking(f.severity);
    // A doc the change made stale is usually a file the change didn't touch: the docs lens may
    // cite it at MEDIUM. Everywhere else, unchanged files only at HIGH or CRITICAL.
    const staleDoc = f.lens === "docs" && !f.preexisting && f.severity !== "LOW";
    const inScope = ctx.scopeFiles.has(f.file) || staleDoc;
    let why: string | null = null;
    if (f.preexisting && !blocking) why = "pre-existing below HIGH";
    else if (ctx.scope === "delta" && !inScope && !blocking) why = "outside the delta, below HIGH";
    else if (breaker && !(blocking && inScope)) why = `circuit-breaker (round ${ctx.round})`;
    else if (seen.has(key(f))) why = "duplicate";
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
  return state.findings.reduce((n, f) => Math.max(n, Number(f.id.slice(1)) || 0), 0) + 1;
}

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** Add admitted findings with workflow-assigned ids (F1, F2, …), stable across rounds. */
export function addFindings(state: State, admitted: readonly RawFinding[], round: number): Finding[] {
  let id = nextId(state);
  const added = admitted.map<Finding>((r) => ({
    id: `F${id++}`,
    sev: r.severity,
    lens: r.lens,
    file: r.file,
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
  return added;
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
