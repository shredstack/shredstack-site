/**
 * Ledger → sticky comment markdown. The model never writes the layout, so it can't drift.
 * Pure: no git, no network.
 */

import { COMMENT_MARKER, LABELS, MAX_COMMENT_CHARS, type Lens } from "./config";
import { banner, openFindings, serializeState, type Finding, type Gap, type State } from "./ledger";

export { MAX_COMMENT_CHARS };

/**
 * Model text goes into the comment as one line: no newlines (so it can't fake a checkbox line),
 * no HTML comments (so it can't fake a state block), no @mentions (so it can't ping anyone).
 */
export function clean(s: string): string {
  return s
    .replace(/\s+/g, " ")
    .replace(/<!--/g, "&lt;!--")
    .replace(/-->/g, "--&gt;")
    .replace(/@(?=[A-Za-z0-9])/g, "@​")
    .trim();
}

const SHORT_LENS: Record<Lens, string> = { correctness: "correctness", ux: "ux", docs: "docs" };

const where = (file: string, line: number | null) => `\`${clean(file)}${line ? `:${line}` : ""}\``;

const short = (sha: string) => sha.slice(0, 7);

export function duration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return m ? `${m}m ${s}s` : `${s}s`;
}

export const money = (usd: number | null) => (usd === null ? "cost unknown" : `$${usd < 0.01 && usd > 0 ? usd.toFixed(3) : usd.toFixed(2)}`);

function openItem(f: Finding, withDetail = true): string {
  const check = f.check === "not_addressed" ? " · ⚠️ not addressed" : f.check === "unclear" ? " · ❓ can't tell from the change" : "";
  const pre = f.preexisting ? " · pre-existing" : "";
  const lines = [
    `- [ ] **${f.id} · ${f.sev} · ${SHORT_LENS[f.lens]}** ${where(f.file, f.line)}${pre}${check}`,
    withDetail ? `  **${clean(f.title)}** ${clean(f.detail)}` : `  **${clean(f.title)}**`,
  ];
  if (withDetail && f.fix) lines.push(`  **Fix:** ${clean(f.fix)}`);
  if (withDetail && f.note && f.check !== "new") lines.push(`  <sub>${clean(f.note)}</sub>`);
  return lines.join("\n");
}

const gapName = (g: Gap) => `\`${clean(g.path)}\`${g.lens ? ` (${g.lens})` : ""}`;

function closedItem(f: Finding): string {
  const how = f.status === "fixed" ? `✅ ${f.id} · ${f.sev} · ${SHORT_LENS[f.lens]}: ${clean(f.title)} (fixed in round ${f.closed})` : `🤝 ${f.id} · ${f.sev} · ${SHORT_LENS[f.lens]}: ${clean(f.title)} (acknowledged${f.note ? `, ${clean(f.note)}` : ""})`;
  return `- ${how}`;
}

function headline(state: State): string {
  const b = banner(state);
  const isReReview = state.rounds.length > 1;
  if (isReReview) {
    if (b.kind === "changes") return `🔴 **Changes needed — ${b.blocking} to fix before merge.**`;
    if (b.kind === "almost") return `🟡 **Almost ready — ${b.medium} to fix or explain.**`;
    return `✅ **Converged — ready to merge.**${state.nits.length ? ` ${state.nits.length} optional nit${state.nits.length === 1 ? "" : "s"}.` : ""}`;
  }
  // First review: no banner, just the count.
  const parts: string[] = [];
  if (b.blocking) parts.push(`${b.blocking} to fix before merge`);
  if (b.medium) parts.push(`${b.medium} to fix or explain`);
  if (state.nits.length) parts.push(`${state.nits.length} nit${state.nits.length === 1 ? "" : "s"}`);
  return `**First review:** ${parts.length ? parts.join(", ") : "no findings"}.`;
}

export interface RenderMeta {
  /** owner/name, for the docs link. */
  repo: string;
  models: string;
}

/** How much of the comment to show. Each step down drops more of the visible text. */
interface Detail {
  closedList: boolean;
  openDetail: boolean;
  extras: boolean;
  /**
   * 0: the ledger as is. 1: open findings' text clipped. 2: open text dropped, closed titles clipped.
   * 3: closed findings keep only id, severity, lens and status. 4: closed findings are dropped from
   * the stored ledger (`seq` keeps their ids from being reused).
   */
  slim: 0 | 1 | 2 | 3 | 4;
  note: string | null;
}

const LEVELS: readonly Detail[] = [
  { closedList: true, openDetail: true, extras: true, slim: 0, note: null },
  { closedList: false, openDetail: true, extras: true, slim: 0, note: "closed findings aren't listed" },
  { closedList: false, openDetail: false, extras: true, slim: 0, note: "closed findings aren't listed, and open findings show their title only" },
  { closedList: false, openDetail: false, extras: false, slim: 0, note: "only open findings' titles are shown" },
  { closedList: false, openDetail: false, extras: false, slim: 1, note: "only open findings' titles are shown, and their stored detail is shortened" },
  { closedList: false, openDetail: false, extras: false, slim: 2, note: "only open findings' titles are shown, and their stored detail is dropped" },
  { closedList: false, openDetail: false, extras: false, slim: 3, note: "only open findings' titles are shown, and closed findings are stored by id only" },
  {
    closedList: false,
    openDetail: false,
    extras: false,
    slim: 4,
    note: "only open findings' titles are shown, and closed findings were dropped from the stored ledger (their ids aren't reused, but an acknowledged one could be raised again)",
  },
];

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/**
 * The ledger to store, and render, at a slim level. Open findings' ids, statuses, severities, files
 * and lines always survive; so does every closed id up to level 3, and `seq` at level 4. With at
 * most `MAX_OPEN_FINDINGS` open, level 4 is bounded whatever the ledger's history.
 */
function slimmed(state: State, slim: Detail["slim"]): State {
  if (slim === 0) return state;
  const openTitle = slim >= 4 ? 80 : slim === 3 ? 120 : Infinity;
  const findings = state.findings
    .filter((f) => slim < 4 || f.status === "open")
    .map((f) => {
      if (f.status === "open") {
        return {
          ...f,
          title: clip(f.title, openTitle),
          detail: slim === 1 ? clip(f.detail, 300) : "",
          fix: slim === 1 && f.fix ? clip(f.fix, 150) : null,
          rule: slim >= 3 ? "" : f.rule,
          note: slim >= 4 ? null : f.note && clip(f.note, slim === 3 ? 80 : 120),
        };
      }
      if (slim === 3) return { ...f, title: "", file: "", rule: "", detail: "", fix: null, note: null, line: null };
      return { ...f, title: clip(f.title, slim === 1 ? 120 : 60), note: f.note && clip(f.note, 60) };
    });
  return {
    ...state,
    nits: [],
    // Coverage gaps are capped too: the comment says it was trimmed, and a full pass rebuilds them.
    unreviewed: slim >= 3 ? [] : state.unreviewed.slice(0, slim === 1 ? 50 : 20),
    rounds: state.rounds.slice(slim >= 3 ? -1 : -5),
    findings,
  };
}

function render(full: State, meta: RenderMeta, d: Detail): string {
  const state = slimmed(full, d.slim);
  const out: string[] = [COMMENT_MARKER, `## PR review${state.tier && state.tier !== "skip" ? ` · ${state.tier}` : ""}`, ""];
  if (d.note) out.push(`> Comment trimmed to fit GitHub's size limit: ${d.note}.`, "");

  if (state.status) {
    const icon = state.status.kind === "failed" ? "⚠️" : "⏭️";
    out.push(`> ${icon} ${clean(state.status.message)}`, "");
  }

  if (state.rounds.length) {
    out.push(headline(state), "");

    const open = openFindings(state);
    const order = ["CRITICAL", "HIGH", "MEDIUM", "LOW"];
    open.sort((a, b) => order.indexOf(a.sev) - order.indexOf(b.sev) || Number(a.id.slice(1)) - Number(b.id.slice(1)));
    if (open.length) {
      out.push("### Open", ...open.map((f) => openItem(f, d.openDetail)), "");
      out.push(`<sub>Tick a box, or reply with a line starting \`ack\` and the id (for example "ack ${open[0].id}: intentional, because …"), to acknowledge a finding. It closes, and isn't re-checked or reopened.</sub>`, "");
    }

    const closed = state.findings.filter((f) => f.status !== "open");
    if (closed.length && d.closedList) out.push("### Closed this PR", ...closed.map(closedItem), "");

    if (state.nits.length && d.extras) {
      out.push(`<details><summary>Nits (non-blocking) — ${state.nits.length}</summary>`, "");
      out.push(...state.nits.map((n) => `- ${where(n.file, n.line)} **${clean(n.title)}** ${clean(n.detail)}`));
      out.push("", "</details>", "");
    }

    if (state.unreviewed.length && d.extras) {
      const skipped = state.unreviewed.filter((u) => u.why === "budget");
      const diffOnly = state.unreviewed.filter((u) => u.why === "diff only");
      out.push("### Not fully reviewed");
      if (skipped.length) out.push(`Didn't fit the input budget, **not reviewed**: ${skipped.map(gapName).join(", ")}`);
      if (diffOnly.length) out.push(`Reviewed from the diff only (the full file didn't fit, or is too large to read): ${diffOnly.map(gapName).join(", ")}`);
      out.push("");
    }

    out.push("### Rounds");
    for (const r of [...state.rounds].reverse().slice(0, d.extras ? undefined : 5)) {
      const counts = r.round === 1 || r.scope === "full" ? `${r.newCount} new` : `${r.newCount} new, ${r.fixedCount} fixed`;
      const note = r.note ? ` (${clean(r.note)})` : "";
      out.push(`- Round ${r.round} · ${r.at.slice(0, 10)} · \`${short(r.sha)}\` · ${r.tier} · ${r.scope} ${r.files} file${r.files === 1 ? "" : "s"}${note} · ${counts} · ${duration(r.seconds)} · ${money(r.cost)}`);
    }
    out.push("");
  }

  const docs = `https://github.com/${meta.repo}/blob/main/docs/pr-review/README.md`;
  out.push(
    `<sub>${state.tierReason ? `Tier: ${clean(state.tierReason)}. ` : ""}Models: ${meta.models}. ` +
      `Labels: \`${LABELS.skip}\` · \`${LABELS.light}\` · \`${LABELS.thorough}\` · \`${LABELS.full}\`. ` +
      `Advisory, not a required check. [How this review works](${docs}).</sub>`,
    "",
    serializeState(state),
  );
  return out.join("\n");
}

/**
 * The sticky comment. If it's over `MAX_COMMENT_CHARS`, it steps down through `LEVELS` (less
 * visible text first, then a slimmer stored ledger) until the final body fits. The last level is
 * bounded by `MAX_OPEN_FINDINGS`, so the throw is only for a ledger that broke that cap (one
 * written before it existed); it fails the run loudly instead of posting a broken comment.
 */
export function renderComment(state: State, meta: RenderMeta): string {
  for (const d of LEVELS) {
    const body = render(state, meta, d);
    if (body.length <= MAX_COMMENT_CHARS) return body;
  }
  throw new Error(`The review comment doesn't fit GitHub's size limit even trimmed (${state.findings.length} findings in the ledger)`);
}
