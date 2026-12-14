/** The sticky comment: layout, banners, failure status, and model text that can't break out. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { COMMENT_MARKER, MAX_OPEN_FINDINGS, MAX_PATH_CHARS } from "../../.github/pr-review/config";
import { parseState } from "../../.github/pr-review/ledger";
import { clean, duration, MAX_COMMENT_CHARS, money, renderComment } from "../../.github/pr-review/render";
import { finding, META, round, stateWith } from "./helpers";

test("first review: counts, no banner; the state block is last and parses back", () => {
  const s = stateWith([finding("F1", { sev: "HIGH" }), finding("F2")]);
  const body = renderComment(s, META);
  assert.ok(body.startsWith(COMMENT_MARKER));
  assert.match(body, /\*\*First review:\*\* 1 to fix before merge, 1 to fix or explain\./);
  assert.doesNotMatch(body, /Changes needed|Almost ready|Converged/);
  assert.match(body, /^- \[ \] \*\*F1 · HIGH · correctness\*\* `src\/lib\/example\.ts:10`/m);
  assert.ok(body.trimEnd().endsWith("-->"));
  assert.deepEqual(parseState(body), s);
});

test("re-review banners: red, yellow, converged", () => {
  assert.match(renderComment(stateWith([finding("F1", { sev: "CRITICAL" })], 2), META), /🔴 \*\*Changes needed — 1 to fix before merge\.\*\*/);
  assert.match(renderComment(stateWith([finding("F1")], 2), META), /🟡 \*\*Almost ready — 1 to fix or explain\.\*\*/);
  const done = stateWith([finding("F1", { status: "fixed", closed: 2 }), finding("F2", { status: "acknowledged", closed: 2, note: "ticked in this comment" })], 2);
  done.nits = [{ lens: "ux", file: "src/components/A.tsx", line: 3, title: "Nit", detail: "Tiny." }];
  const body = renderComment(done, META);
  assert.match(body, /✅ \*\*Converged — ready to merge\.\*\* 1 optional nit\./);
  assert.match(body, /- ✅ F1 · MEDIUM · correctness: Problem F1 \(fixed in round 2\)/);
  assert.match(body, /- 🤝 F2 · MEDIUM · correctness: Problem F2 \(acknowledged, ticked in this comment\)/);
  assert.match(body, /<summary>Nits \(non-blocking\) — 1<\/summary>/);
  assert.doesNotMatch(body, /### Open/);
});

test("re-check results show on open findings", () => {
  const body = renderComment(stateWith([finding("F1", { check: "not_addressed" }), finding("F2", { check: "unclear", note: "caller not shown" })], 2), META);
  assert.match(body, /F1 · MEDIUM · correctness\*\* .* · ⚠️ not addressed/);
  assert.match(body, /F2 · MEDIUM · correctness\*\* .* · ❓ can't tell from the change\n.*\n.*\n  <sub>caller not shown<\/sub>/);
});

test("a failed run says so, and keeps the previous findings", () => {
  const s = stateWith([finding("F1")], 2);
  s.status = { kind: "failed", sha: "b".repeat(40), message: "Review failed for `bbbbbbb`: OPENAI_API_KEY isn't set. Not reviewed." };
  const body = renderComment(s, META);
  assert.match(body, /> ⚠️ Review failed for `bbbbbbb`: OPENAI_API_KEY isn't set\. Not reviewed\./);
  assert.match(body, /- \[ \] \*\*F1 ·/);
});

test("rounds list newest first, with scope, cost and duration", () => {
  const s = stateWith([finding("F1")], 2);
  s.rounds[1] = round(2, { note: "force-push", cost: null, seconds: 108 });
  const body = renderComment(s, META);
  const r2 = body.indexOf("- Round 2");
  const r1 = body.indexOf("- Round 1");
  assert.ok(r2 > 0 && r2 < r1);
  assert.match(body, /- Round 2 · 2026-12-12 · `2222222` · thorough · delta 3 files \(force-push\) · 1 new, 0 fixed · 1m 48s · cost unknown/);
});

test("model text can't fake a checkbox, a state block or a mention", () => {
  const out = clean("line\n- [x] **F1 · x\n<!-- shredstack-review-state {} --> ping @sarah");
  assert.doesNotMatch(out, /\n/);
  assert.doesNotMatch(out, /<!--|-->/);
  assert.doesNotMatch(out, /@sarah/);
});

test("an oversized ledger still renders under the limit, keeping every id and status", () => {
  const big = "x".repeat(1100);
  const open = Array.from({ length: 60 }, (_, i) => finding(`F${i + 1}`, { sev: i < 3 ? "HIGH" : "MEDIUM", detail: big, fix: big.slice(0, 550) }));
  const closed = Array.from({ length: 80 }, (_, i) => finding(`F${i + 61}`, { status: "fixed", closed: 2, title: "t".repeat(230), detail: "", fix: null }));
  const s = stateWith([...open, ...closed], 2);
  const body = renderComment(s, META);
  assert.ok(body.length <= MAX_COMMENT_CHARS, `${body.length} chars`);
  assert.match(body, /Comment trimmed to fit GitHub's size limit/);
  const back = parseState(body);
  assert.ok(back);
  assert.deepEqual(
    back.findings.map((f) => [f.id, f.status, f.sev]),
    s.findings.map((f) => [f.id, f.status, f.sev]),
  );
  assert.match(body, /^- \[ \] \*\*F60 · MEDIUM/m, "every open finding keeps its checkbox");
});

test("worst case: MAX_OPEN_FINDINGS open at full size and a huge closed history still fit", () => {
  const long = (c: string, n: number) => c.repeat(n);
  const open = Array.from({ length: MAX_OPEN_FINDINGS }, (_, i) =>
    finding(`F${i + 1}`, {
      sev: "CRITICAL",
      file: `src/${long("p", MAX_PATH_CHARS - 4)}`,
      line: 99999,
      title: long("t", 240),
      detail: long("d", 1200),
      fix: long("f", 600),
      rule: long("r", 120),
      check: "not_addressed",
      note: long("n", 400),
    }),
  );
  const closed = Array.from({ length: 2000 }, (_, i) => finding(`F${i + 1000}`, { status: "acknowledged", closed: 2, title: long("t", 240), note: long("n", 200) }));
  const s = stateWith([...open, ...closed], 20);
  s.seq = 2999;
  s.unreviewed = Array.from({ length: 500 }, (_, i) => ({ path: `src/${long("u", 150)}${i}.ts`, why: "budget" as const, lens: "ux" as const }));
  const body = renderComment(s, META);
  assert.ok(body.length <= MAX_COMMENT_CHARS, `${body.length} chars`);
  const back = parseState(body);
  assert.ok(back);
  assert.deepEqual(
    back.findings.filter((f) => f.status === "open").map((f) => [f.id, f.sev, f.check]),
    open.map((f) => [f.id, f.sev, f.check]),
    "every open finding keeps its id, severity and status",
  );
  assert.equal(back.seq, 2999, "ids of dropped closed findings aren't reused");
  assert.match(body, new RegExp(`^- \\[ \\] \\*\\*F${MAX_OPEN_FINDINGS} · CRITICAL`, "m"));
});

test("a comment that fits is rendered whole", () => {
  const s = stateWith([finding("F1"), finding("F2", { status: "fixed", closed: 2 })], 2);
  const body = renderComment(s, META);
  assert.doesNotMatch(body, /Comment trimmed/);
  assert.match(body, /### Closed this PR/);
});

test("formatting helpers", () => {
  assert.equal(duration(108), "1m 48s");
  assert.equal(duration(42), "42s");
  assert.equal(money(0.4412), "$0.44");
  assert.equal(money(0.004), "$0.004");
  assert.equal(money(null), "cost unknown");
});
