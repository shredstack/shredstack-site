/**
 * Ledger → sticky comment markdown. The model never writes the layout, so it can't drift.
 * Pure: no git, no network.
 */

import { COMMENT_MARKER, LABELS, STATE_OPEN, type Lens } from "./config";
import { banner, openFindings, serializeState, type Finding, type State } from "./ledger";

/** GitHub rejects comments over 65,536 characters. */
export const MAX_COMMENT_CHARS = 65_000;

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

function openItem(f: Finding): string {
  const check = f.check === "not_addressed" ? " · ⚠️ not addressed" : f.check === "unclear" ? " · ❓ can't tell from the change" : "";
  const pre = f.preexisting ? " · pre-existing" : "";
  const lines = [
    `- [ ] **${f.id} · ${f.sev} · ${SHORT_LENS[f.lens]}** ${where(f.file, f.line)}${pre}${check}`,
    `  **${clean(f.title)}** ${clean(f.detail)}`,
  ];
  if (f.fix) lines.push(`  **Fix:** ${clean(f.fix)}`);
  if (f.note && f.check !== "new") lines.push(`  <sub>${clean(f.note)}</sub>`);
  return lines.join("\n");
}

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

export function renderComment(state: State, meta: RenderMeta): string {
  const out: string[] = [COMMENT_MARKER, `## PR review${state.tier && state.tier !== "skip" ? ` · ${state.tier}` : ""}`, ""];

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
      out.push("### Open", ...open.map(openItem), "");
      out.push(`<sub>Tick a box, or reply with the id (for example "${open[0].id}: intentional, because …"), to acknowledge a finding. It won't be raised again.</sub>`, "");
    }

    const closed = state.findings.filter((f) => f.status !== "open");
    if (closed.length) out.push("### Closed this PR", ...closed.map(closedItem), "");

    if (state.nits.length) {
      out.push(`<details><summary>Nits (non-blocking) — ${state.nits.length}</summary>`, "");
      out.push(...state.nits.map((n) => `- ${where(n.file, n.line)} **${clean(n.title)}** ${clean(n.detail)}`));
      out.push("", "</details>", "");
    }

    if (state.unreviewed.length) {
      const skipped = state.unreviewed.filter((u) => u.why === "budget");
      const diffOnly = state.unreviewed.filter((u) => u.why === "diff only");
      out.push("### Not fully reviewed");
      if (skipped.length) out.push(`Didn't fit the input budget, **not reviewed**: ${skipped.map((u) => `\`${clean(u.path)}\``).join(", ")}`);
      if (diffOnly.length) out.push(`Reviewed from the diff only (the full file didn't fit): ${diffOnly.map((u) => `\`${clean(u.path)}\``).join(", ")}`);
      out.push("");
    }

    out.push("### Rounds");
    for (const r of [...state.rounds].reverse()) {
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

  let body = out.join("\n");
  if (body.length > MAX_COMMENT_CHARS) {
    // Last resort: drop the closed list's titles. The state block keeps the record.
    const trimmed = { ...state, findings: state.findings.filter((f) => f.status === "open") };
    const note = `${COMMENT_MARKER}\n> Comment trimmed to fit GitHub's size limit: closed findings aren't listed.\n`;
    body = renderComment(trimmed, meta).replace(COMMENT_MARKER, note);
    // The trimmed render dropped closed findings from its state block too; restore the full one.
    body = body.slice(0, body.lastIndexOf(STATE_OPEN)) + serializeState(state);
  }
  return body;
}
