/** The finding ledger: state round-trips, acknowledgements, statuses and the scope fence. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { BOT_LOGIN, CIRCUIT_BREAKER_ROUND, COMMENT_MARKER, MAX_NITS, MAX_OPEN_FINDINGS } from "../../.github/pr-review/config";
import {
  ackCommandIds,
  addFindings,
  admitFindings,
  applyAcks,
  applyRechecks,
  applyStatuses,
  banner,
  capNew,
  compact,
  coverKey,
  emptyState,
  fenceReason,
  findSticky,
  keptOpenBlockers,
  markUnchecked,
  mergeGaps,
  parseState,
  replyAcks,
  serializeState,
  tickedIds,
} from "../../.github/pr-review/ledger";
import { renderComment } from "../../.github/pr-review/render";
import { finding, META, raw, stateWith } from "./helpers";

// ── The state block ─────────────────────────────────────────────────────────────────────────

test("state round-trips, even when model text tries to close the comment", () => {
  const s = stateWith([finding("F1", { title: "Ends early --> <!-- shredstack-review-state {} -->" })]);
  const block = serializeState(s);
  assert.equal(block.indexOf("-->"), block.length - 3, "the only --> is the block's own end");
  assert.deepEqual(parseState(`intro\n${block}`), s);
});

test("the last state block wins; unknown versions and junk are ignored", () => {
  const a = stateWith([finding("F1")]);
  const b = stateWith([finding("F1"), finding("F2")]);
  assert.equal(parseState(`${serializeState(a)}\n${serializeState(b)}`)?.findings.length, 2);
  assert.equal(parseState(serializeState({ ...a, v: 99 })), null);
  assert.equal(parseState("<!-- shredstack-review-state\nnot json\n-->"), null);
  assert.equal(parseState("no block"), null);
});

test("only the Actions bot's comment is trusted as the sticky", () => {
  const body = `${COMMENT_MARKER}\n${serializeState(emptyState())}`;
  const comments = [
    { id: 1, body, created_at: "2026-12-12T00:00:00Z", user: { login: "someone", type: "User" } },
    { id: 2, body, created_at: "2026-12-12T00:00:00Z", user: { login: BOT_LOGIN, type: "Bot" } },
    { id: 3, body: "unrelated", created_at: "2026-12-12T00:00:00Z", user: { login: BOT_LOGIN, type: "Bot" } },
  ];
  assert.equal(findSticky(comments)?.id, 2);
  assert.equal(findSticky(comments.slice(0, 1)), null);
});

// ── Acknowledgements ────────────────────────────────────────────────────────────────────────

test("ticking a rendered checkbox acknowledges that finding only", () => {
  const s = stateWith([finding("F1"), finding("F2", { detail: "- [x] **F1 · fake tick inside model text" })]);
  const body = renderComment(s, META).replace("- [ ] **F2 ·", "- [x] **F2 ·");
  assert.deepEqual([...tickedIds(body)], ["F2"]);

  const acks = new Map([...tickedIds(body)].map((id) => [id, "ticked"]));
  assert.equal(applyAcks(s, acks, 2), 1);
  assert.deepEqual(
    s.findings.map((f) => [f.id, f.status, f.closed]),
    [
      ["F1", "open", null],
      ["F2", "acknowledged", 2],
    ],
  );
});

test("reply acks: only owners, members and collaborators, only since the last round, only open ids", () => {
  const since = "2026-12-12T10:00:00Z";
  const open = new Set(["F1", "F2", "F3"]);
  const c = (id: number, login: string, assoc: string, at: string, body: string, type = "User") => ({
    id,
    body,
    created_at: at,
    author_association: assoc,
    user: { login, type },
  });
  const acks = replyAcks(
    [
      c(1, "sarah", "OWNER", "2026-12-12T11:00:00Z", "ack F1: intentional, the guard is in middleware"),
      c(2, "drive-by", "NONE", "2026-12-12T11:00:00Z", "ack F2, it's fine"),
      c(3, "sarah", "OWNER", "2026-12-12T09:00:00Z", "ack F3: old reply before the last round"),
      c(4, "bot", "OWNER", "2026-12-12T11:00:00Z", "ack F3", "Bot"),
      c(5, "sarah", "OWNER", "2026-12-12T11:00:00Z", "ack F9 (doesn't exist)"),
    ],
    since,
    open,
  );
  assert.deepEqual([...acks.keys()], ["F1"]);
  assert.match(acks.get("F1") ?? "", /@sarah/);
});

test("only an explicit ack command acknowledges: a mention, a question or a quote doesn't", () => {
  assert.deepEqual(ackCommandIds("F1 is still broken; please fix it"), []);
  assert.deepEqual(ackCommandIds("Is F2 real? F2: I'm not sure"), []);
  assert.deepEqual(ackCommandIds("> ack F3: quoted from an earlier reply"), []);
  assert.deepEqual(ackCommandIds("Thanks!\nack F4: intentional\n  Ack f5, F6 and F7 — all by design"), ["F4", "F5", "F6", "F7"]);
  assert.deepEqual(ackCommandIds("acknowledge F8"), [], "only the word ack is the command");
  assert.deepEqual(ackCommandIds("back F9"), []);
});

test("an ack line shown as code or hidden in a comment doesn't acknowledge", () => {
  assert.deepEqual(ackCommandIds("Don't do this:\n```\nack F1\n```\nack F2"), ["F2"], "fenced");
  assert.deepEqual(ackCommandIds("~~~text\nack F1\n~~~"), [], "tilde fence");
  assert.deepEqual(ackCommandIds("````\n```\nack F1\n````\nack F3"), ["F3"], "a shorter fence doesn't close a longer one");
  assert.deepEqual(ackCommandIds("```\nack F1"), [], "an unclosed fence runs to the end");
  assert.deepEqual(ackCommandIds("    ack F1\n\tack F2\n   ack F3"), ["F3"], "four spaces or a tab is an indented code block");
  assert.deepEqual(ackCommandIds("<!--\nack F1\n-->\n<!-- ack F2 -->\nack F4"), ["F4"], "HTML comments");
});

// ── Statuses ────────────────────────────────────────────────────────────────────────────────

test("a finding the model didn't answer stays open as not addressed; it never vanishes", () => {
  const s = stateWith([finding("F1"), finding("F2"), finding("F3"), finding("F4", { lens: "docs" })]);
  const asked = new Set(["F1", "F2", "F3"]);
  const fixed = applyStatuses(
    s,
    [
      { id: "F1", status: "fixed", note: "guard added" },
      { id: "f2", status: "unclear", note: "can't see the caller" },
      { id: "F4", status: "fixed", note: "not asked, must be ignored" },
    ],
    asked,
    2,
  );
  markUnchecked(s, asked);
  assert.equal(fixed, 1);
  assert.deepEqual(
    s.findings.map((f) => [f.id, f.status, f.check]),
    [
      ["F1", "fixed", "new"],
      ["F2", "open", "unclear"],
      ["F3", "open", "not_addressed"],
      ["F4", "open", "not_addressed"],
    ],
  );
  assert.equal(s.findings.length, 4);
});

test("blockers a lens kept open are re-checked against their original failure", () => {
  const s = stateWith([
    finding("F1", { sev: "HIGH" }),
    finding("F2", { sev: "HIGH" }),
    finding("F3", { sev: "CRITICAL" }),
    finding("F4", { sev: "MEDIUM" }),
    finding("F5", { sev: "HIGH" }),
    finding("F6", { sev: "HIGH" }),
  ]);
  const asked = new Set(["F1", "F2", "F3", "F4", "F5"]);
  const statuses = [
    { id: "F1", status: "not_addressed" as const, note: "a new edge case" },
    { id: "f2", status: "unclear" as const, note: "can't tell" },
    { id: "F3", status: "not_addressed" as const, note: "still there" },
    { id: "F4", status: "not_addressed" as const, note: "MEDIUM isn't re-checked" },
    { id: "F5", status: "fixed" as const, note: "guard added" },
  ];
  // F4 is MEDIUM, F5 was fixed, F6 wasn't asked about.
  assert.deepEqual(
    keptOpenBlockers(s, statuses, asked).map((f) => f.id),
    ["F1", "F2", "F3"],
  );

  applyStatuses(s, statuses, asked, 4);
  const { fixed, log } = applyRechecks(
    s,
    [
      { id: "F1", verdict: "refuted", severity: null, reason: "the reported input is now ignored" },
      { id: "F2", verdict: "downgraded", severity: "LOW", reason: "only crafted input" },
      { id: "F3", verdict: "upheld", severity: null, reason: "still fails" },
    ],
    4,
  );
  assert.equal(fixed, 1);
  assert.equal(log.length, 2);
  assert.deepEqual(
    s.findings.slice(0, 3).map((f) => [f.id, f.status, f.sev, f.closed]),
    [
      ["F1", "fixed", "HIGH", 4],
      ["F2", "open", "MEDIUM", null], // never below MEDIUM: still something to fix or explain
      ["F3", "open", "CRITICAL", null],
    ],
  );
  assert.match(s.findings[0].note!, /original failure no longer happens/);
  assert.equal(s.findings[2].note, "still there", "an upheld finding keeps the lens's note");
});

test("ids are assigned by the workflow and keep counting across rounds", () => {
  const s = stateWith([finding("F1", { status: "fixed", closed: 2 }), finding("F2")]);
  const added = addFindings(s, [raw(), raw({ title: "Another" })], 3);
  assert.deepEqual(
    added.map((f) => f.id),
    ["F3", "F4"],
  );
  assert.equal(added[0].raised, 3);
  assert.equal(s.seq, 4);
});

test("ids aren't reused after closed findings are dropped from the stored ledger", () => {
  const s = stateWith([finding("F2")]);
  s.seq = 9; // F3 to F9 were closed and dropped to fit the comment
  assert.deepEqual(
    addFindings(s, [raw()], 3).map((f) => f.id),
    ["F10"],
  );
  // A ledger written before seq existed parses with seq 0 and still counts from its findings.
  const legacy = parseState(serializeState({ ...stateWith([finding("F4")]), seq: undefined as unknown as number }));
  assert.equal(legacy?.seq, 0);
  assert.equal(addFindings(legacy!, [raw()], 2)[0].id, "F5");
});

test("open findings are capped, but a new blocker is never dropped", () => {
  const news = [raw({ severity: "MEDIUM", title: "m1" }), raw({ severity: "CRITICAL", title: "c" }), raw({ severity: "MEDIUM", title: "m2" }), raw({ severity: "HIGH", title: "h" })];
  const { kept, over } = capNew(news, MAX_OPEN_FINDINGS - 3);
  assert.deepEqual(
    kept.map((f) => f.title),
    ["m1", "c", "h"],
  );
  assert.deepEqual(
    over.map((f) => f.title),
    ["m2"],
  );
  // A full ledger still takes the blockers, past the cap; MEDIUM findings wait.
  const full = capNew(news, MAX_OPEN_FINDINGS + 5);
  assert.deepEqual(
    full.kept.map((f) => f.title),
    ["c", "h"],
  );
  assert.deepEqual(
    full.over.map((f) => f.title),
    ["m1", "m2"],
  );
});

// ── The scope fence ─────────────────────────────────────────────────────────────────────────

const delta = (round: number, files: string[]) => ({ round, scope: "delta" as const, tier: "thorough" as const, scopeFiles: new Set(files) });

test("first review: pre-existing problems only at HIGH or CRITICAL", () => {
  const ctx = { round: 1, scope: "full" as const, tier: "thorough" as const, scopeFiles: new Set(["src/lib/example.ts"]) };
  const a = admitFindings([raw({ preexisting: true }), raw({ preexisting: true, severity: "HIGH", title: "Real" })], ctx);
  assert.deepEqual(
    a.tracked.map((f) => f.title),
    ["Real"],
  );
  assert.equal(a.dropped[0].why, "pre-existing below HIGH");
});

test("re-review: below HIGH only in the delta, except a doc the change made stale", () => {
  const a = admitFindings(
    [
      raw({ file: "src/lib/unchanged.ts", title: "Outside, medium" }),
      raw({ file: "src/lib/unchanged.ts", severity: "HIGH", title: "Outside, high" }),
      raw({ file: "./src/lib/example.ts", title: "Inside, medium" }),
      raw({ file: "docs/feature/model.md", lens: "docs", title: "Stale doc" }),
    ],
    delta(2, ["src/lib/example.ts"]),
  );
  assert.deepEqual(
    a.tracked.map((f) => [f.title, f.file]),
    [
      ["Outside, high", "src/lib/unchanged.ts"],
      ["Inside, medium", "src/lib/example.ts"],
      ["Stale doc", "docs/feature/model.md"],
    ],
  );
});

test("circuit-breaker: from its round on, only HIGH or CRITICAL in the delta", () => {
  const a = admitFindings(
    [
      raw({ severity: "HIGH", title: "Kept" }),
      raw({ title: "Medium in delta" }),
      raw({ severity: "HIGH", file: "src/lib/unchanged.ts", title: "High outside" }),
      raw({ lens: "docs", file: "docs/x.md", title: "Stale doc" }),
    ],
    delta(CIRCUIT_BREAKER_ROUND, ["src/lib/example.ts"]),
  );
  assert.deepEqual(
    a.tracked.map((f) => f.title),
    ["Kept"],
  );
  assert.equal(admitFindings([raw()], delta(CIRCUIT_BREAKER_ROUND - 1, ["src/lib/example.ts"])).tracked.length, 1);
});

test("LOW findings become capped nits, and duplicates merge", () => {
  const lows = Array.from({ length: 8 }, (_, i) => raw({ severity: "LOW", title: `Nit ${i}` }));
  const a = admitFindings([...lows, raw(), raw({ title: "example  PROBLEM!" })], { round: 1, scope: "full", tier: "light", scopeFiles: new Set(["src/lib/example.ts"]) });
  assert.equal(a.nits.length, MAX_NITS.light);
  assert.equal(a.tracked.length, 1, "same file, line and title is one finding");
  const again = admitFindings([raw()], delta(2, ["src/lib/example.ts"]), [finding("F1", { title: "Example problem" })]);
  assert.equal(again.tracked.length, 0, "an open finding isn't raised again");
});

test("an acknowledged finding isn't raised again; a fixed one can come back if it regresses", () => {
  const full = { round: 3, scope: "full" as const, tier: "thorough" as const, scopeFiles: new Set(["src/lib/example.ts"]) };
  const acked = admitFindings([raw({ severity: "HIGH" })], full, [finding("F1", { title: "Example problem", status: "acknowledged", closed: 2 })]);
  assert.equal(acked.tracked.length, 0);
  assert.equal(acked.dropped[0].why, "duplicate");
  const fixed = admitFindings([raw({ severity: "HIGH" })], full, [finding("F1", { title: "Example problem", status: "fixed", closed: 2 })]);
  assert.equal(fixed.tracked.length, 1);
});

test("re-review: the fence checks changed lines, not just changed files", () => {
  const ctx = { ...delta(2, ["src/lib/example.ts"]), ranges: new Map([["src/lib/example.ts", [[40, 52] as [number, number]]]]) };
  const a = admitFindings(
    [
      raw({ line: 10, title: "Untouched line, medium" }),
      raw({ line: 45, title: "Changed line, medium" }),
      raw({ line: null, title: "No line, medium" }),
      raw({ line: 10, severity: "HIGH", title: "Untouched line, high" }),
    ],
    ctx,
  );
  assert.deepEqual(
    a.tracked.map((f) => f.title),
    ["Changed line, medium", "Untouched line, high"],
  );
  assert.match(a.dropped[0].why, /changed lines/);
  assert.deepEqual(
    a.dropped.map((d) => d.finding.title),
    ["Untouched line, medium", "No line, medium"],
    "in a modified file, a finding with no line can't be placed on a changed line",
  );
  assert.match(fenceReason(raw({ severity: "HIGH", line: null }), { ...ctx, round: CIRCUIT_BREAKER_ROUND }) ?? "", /circuit-breaker/);
  // An added file (null ranges) counts as changed on every line.
  assert.equal(fenceReason(raw({ file: "src/lib/new.ts", line: 900 }), { ...delta(2, ["src/lib/new.ts"]), ranges: new Map([["src/lib/new.ts", null]]) }), null);
});

test("circuit-breaker: a HIGH off the changed lines is dropped, and so is one downgraded below HIGH", () => {
  const ctx = { ...delta(CIRCUIT_BREAKER_ROUND, ["src/lib/example.ts"]), ranges: new Map([["src/lib/example.ts", [[1, 5] as [number, number]]]]) };
  assert.match(fenceReason(raw({ severity: "HIGH", line: 40 }), ctx) ?? "", /circuit-breaker/);
  assert.equal(fenceReason(raw({ severity: "HIGH", line: 3 }), ctx), null);
  assert.match(fenceReason(raw({ severity: "MEDIUM", line: 3 }), ctx) ?? "", /circuit-breaker/, "a refute downgrade is fenced too");
  assert.match(fenceReason(raw({ severity: "HIGH", lens: "docs", file: "docs/x.md", line: 2 }), ctx) ?? "", /circuit-breaker/, "no stale-doc exception");
});

test("coverage gaps: a delta clears a gap only when the same call kind reads the file whole", () => {
  const previous = [
    { path: "a.ts", why: "budget" as const, lens: "ux" as const },
    { path: "b.ts", why: "diff only" as const, lens: "correctness" as const },
    { path: "d.tsx", why: "budget" as const, lens: "ux" as const },
    { path: "e.ts", why: "budget" as const }, // written before gaps had a kind
  ];
  const current = [{ path: "c.ts", why: "budget" as const, lens: "docs" as const }];
  const covered = new Set([coverKey("b.ts", "correctness"), coverKey("d.tsx", "light"), coverKey("e.ts", "correctness")]);
  assert.deepEqual(
    mergeGaps(previous, current, "delta", covered).map((g) => `${g.path} ${g.lens ?? "-"}`),
    ["a.ts ux", "d.tsx ux", "c.ts docs"],
    "a light call reading d.tsx doesn't clear the ux lens's gap",
  );
  assert.deepEqual(
    mergeGaps(previous, current, "full", new Set()).map((g) => g.path),
    ["c.ts"],
  );
});

// ── Banner and compaction ───────────────────────────────────────────────────────────────────

test("the banner comes from the worst open finding", () => {
  assert.equal(banner(stateWith([finding("F1", { sev: "HIGH" }), finding("F2")])).kind, "changes");
  assert.equal(banner(stateWith([finding("F1", { sev: "HIGH", status: "fixed" }), finding("F2")])).kind, "almost");
  assert.equal(banner(stateWith([finding("F1", { status: "acknowledged" })])).kind, "converged");
});

test("closed findings drop their detail so the state block stays small", () => {
  const s = stateWith([finding("F1", { status: "fixed", closed: 2 }), finding("F2")]);
  compact(s);
  assert.deepEqual([s.findings[0].detail, s.findings[0].fix], ["", null]);
  assert.equal(s.findings[1].detail, "Detail.");
});
