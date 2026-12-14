/**
 * Converging, tiered PR review. Entry point for the workflow and for local runs.
 *
 *   In CI:   tsx review.ts                     (reads the pull_request event)
 *   Locally: tsx review.ts --pr 52 --dry-run   (prints the comment and the cost; posts nothing)
 *
 * Local flags:
 *   --pr N               the pull request
 *   --dry-run            print instead of posting; never removes labels
 *   --plan               print what each call would see (files, bytes) and stop: no API calls, posts nothing
 *   --head SHA           review this commit instead of the PR head (simulate an earlier push)
 *   --label NAME         use these labels instead of the PR's (repeatable), e.g. --label review:thorough
 *   --state-file PATH    start from this saved state instead of the sticky comment's
 *   --save-state PATH    write the new state here (feed it to --state-file to simulate a re-review)
 *   --repo OWNER/NAME    defaults to GITHUB_REPOSITORY or the origin remote
 *
 * See docs/pr-review/README.md for how it behaves and why.
 */

import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { DOCS_BACKGROUND_BUDGET_BYTES, LABELS, LENS_BUDGET_BYTES, LENSES, MAX_NITS, MODELS, type Lens, type Severity, type Tier } from "./config";
import {
  backgroundItem,
  byPriority,
  changeItem,
  featureDocsFor,
  type FileChange,
  isExcluded,
  lensesFor,
  pack,
  type Packed,
  type PackItem,
  referenceSection,
  reviewable,
} from "./context";
import { changedPaths, collectChanges, commitExists, ensureCommits, isAncestor, isMergeFromBaseOnly, mergeBase, readAt } from "./git";
import { GitHub, type Pull } from "./github";
import {
  addFindings,
  admitFindings,
  applyAcks,
  applyStatuses,
  compact,
  emptyState,
  findSticky,
  hasBlockingOpen,
  markUnchecked,
  type Nit,
  openFindings,
  parseState,
  replyAcks,
  type State,
  tickedIds,
} from "./ledger";
import { call, type CallResult, costOf, ReviewError } from "./llm";
import { type CallKind, developerPrompt, fileList, loadRubrics, refuteDeveloper, refuteUser, type RepoRules, userPrompt } from "./prompts";
import { duration, money, renderComment } from "./render";
import { type LensOutput, lensOutputSchema, type RawFinding, type RefuteOutput, refuteOutputSchema } from "./schema";
import { pickTier, tierRaised } from "./tier";

// ---------------------------------------------------------------------------------------------
// Arguments and environment
// ---------------------------------------------------------------------------------------------

interface Args {
  pr: number | null;
  dryRun: boolean;
  plan: boolean;
  head: string | null;
  labels: string[] | null;
  stateFile: string | null;
  saveState: string | null;
  repo: string | null;
}

function parseArgs(argv: string[]): Args {
  const a: Args = { pr: null, dryRun: false, plan: false, head: null, labels: null, stateFile: null, saveState: null, repo: null };
  for (let i = 0; i < argv.length; i++) {
    const v = () => {
      const next = argv[++i];
      if (next === undefined) throw new Error(`${argv[i - 1]} needs a value`);
      return next;
    };
    switch (argv[i]) {
      case "--pr": a.pr = Number(v()); break;
      case "--dry-run": a.dryRun = true; break;
      case "--plan": a.plan = a.dryRun = true; break;
      case "--head": a.head = v(); break;
      case "--label": (a.labels ??= []).push(v()); break;
      case "--state-file": a.stateFile = v(); break;
      case "--save-state": a.saveState = v(); break;
      case "--repo": a.repo = v(); break;
      default: throw new Error(`Unknown argument ${argv[i]}`);
    }
  }
  return a;
}

function githubToken(): string | null {
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN;
  if (process.env.GH_TOKEN) return process.env.GH_TOKEN;
  try {
    return execFileSync("gh", ["auth", "token"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim() || null;
  } catch {
    return null;
  }
}

function repoFromRemote(): string {
  const url = execFileSync("git", ["remote", "get-url", "origin"], { encoding: "utf8" }).trim();
  const m = /github\.com[:/](.+?)(\.git)?$/.exec(url);
  if (!m) throw new Error(`Can't tell the repo from origin (${url}); pass --repo owner/name`);
  return m[1];
}

const short = (sha: string) => sha.slice(0, 7);

/** Job summary in CI, stderr locally. */
function summary(lines: string[]): void {
  const text = lines.join("\n") + "\n";
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, text);
  else process.stderr.write(text);
}

// ---------------------------------------------------------------------------------------------
// Building the calls
// ---------------------------------------------------------------------------------------------

interface PlannedCall {
  kind: CallKind;
  packed: Packed;
  asked: Set<string>;
  developer: string;
  user: string;
}

/** Full current text of files cited by open findings, so "fixed" is checkable. */
function citedReferences(state: State, kind: CallKind, alreadyIn: Set<string>, head: string): PackItem[] {
  const files = new Set(openFindings(state).filter((f) => kind === "light" || f.lens === kind).map((f) => f.file));
  const out: PackItem[] = [];
  for (const path of files) {
    if (alreadyIn.has(path)) continue;
    const content = readAt(head, path);
    if (content !== null) out.push({ path, full: referenceSection(path, content), optional: true });
  }
  return out;
}

function featureDocItems(paths: string[], alreadyIn: Set<string>, head: string, withDecisions: boolean): PackItem[] {
  return featureDocsFor(paths, withDecisions)
    .filter((p) => !alreadyIn.has(p))
    .flatMap((p) => {
      const content = readAt(head, p);
      return content === null ? [] : [{ path: p, full: referenceSection(p, content), optional: true }];
    });
}

// ---------------------------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------------------------

async function main(): Promise<number> {
  const started = Date.now();
  const args = parseArgs(process.argv.slice(2));
  const event = process.env.GITHUB_EVENT_PATH ? JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8")) : null;
  const repo = args.repo ?? process.env.GITHUB_REPOSITORY ?? repoFromRemote();
  const prNumber = args.pr ?? event?.pull_request?.number;
  if (!prNumber) throw new Error("No pull request: pass --pr N, or run from a pull_request event");

  const gh = new GitHub(repo, githubToken());
  const pr: Pull = await gh.pull(prNumber);
  const head: string = args.head ?? event?.pull_request?.head?.sha ?? pr.head.sha;
  const labels = args.labels ?? pr.labels.map((l) => l.name);
  const models = `light \`${MODELS.light.model}\`, thorough \`${MODELS.correctness.model}\``;

  // Guards the workflow also applies, repeated so a local run behaves the same.
  if (pr.draft) return skipQuietly("draft PR");
  if (pr.head.repo?.full_name !== repo) return skipQuietly("fork PR: no secrets, so no review");
  if (pr.user?.type === "Bot") return skipQuietly("opened by a bot");

  ensureCommits(prNumber, [head, pr.base.sha]);
  const comments = await gh.issueComments(prNumber);
  const sticky = findSticky(comments);
  const loaded = args.stateFile ? (JSON.parse(readFileSync(args.stateFile, "utf8")) as State) : sticky ? parseState(sticky.body ?? "") : null;
  const state: State = loaded ?? emptyState();

  // Acknowledgements first, so every comment this run writes keeps a box Sarah just ticked,
  // including a failure or skip notice.
  const round = state.round + 1;
  const openIds = new Set(openFindings(state).map((f) => f.id));
  const acks = new Map<string, string>();
  if (sticky) for (const id of tickedIds(sticky.body ?? "")) if (openIds.has(id)) acks.set(id, "ticked in this comment");
  if (openIds.size) {
    const since = state.rounds.at(-1)?.at ?? null;
    const replies = replyAcks([...comments, ...(await gh.reviewComments(prNumber))], since, openIds);
    for (const [id, why] of replies) if (!acks.has(id)) acks.set(id, why);
  }
  const acked = applyAcks(state, acks, round);
  /** The ledger as of the last round plus these acknowledgements: what a failed run leaves behind. */
  const before: State = structuredClone(state);

  async function publish(s: State): Promise<void> {
    const body = renderComment(s, { repo, models });
    if (args.saveState) writeFileSync(args.saveState, JSON.stringify(s, null, 2));
    if (args.dryRun) {
      process.stdout.write(body + "\n");
      return;
    }
    if (sticky) await gh.updateComment(sticky.id, body);
    else await gh.createComment(prNumber, body);
  }

  function skipQuietly(why: string): number {
    summary([`### PR review: skipped`, ``, `PR #${prNumber}: ${why}.`]);
    return 0;
  }

  try {
    // ── Files and tier ────────────────────────────────────────────────────────────────────
    const base = mergeBase(pr.base.sha, head);
    const prAll = collectChanges(base, head);
    const prFiles = reviewable(prAll);
    const excludedCount = prAll.length - prFiles.length;
    const choice = pickTier(labels, prFiles, state.tier);

    if (choice.tier === "skip") {
      if (labels.includes(LABELS.skip)) return skipQuietly(`\`${LABELS.skip}\` label`);
      state.status = { kind: "skipped", sha: head, message: `Skipped for \`${short(head)}\`: nothing reviewable after exclusions (lockfiles, generated files, data and binaries).` };
      await publish(state);
      return skipQuietly(choice.reason);
    }
    const tier: Exclude<Tier, "skip"> = choice.tier;

    // ── Scope: full or delta ──────────────────────────────────────────────────────────────
    let scope: "full" | "delta" = "delta";
    let note: string | null = null;
    if (!state.sha) scope = "full";
    else if (choice.forceFull) [scope, note] = ["full", `\`${LABELS.full}\``];
    else if (tierRaised(state.tier, tier)) [scope, note] = ["full", "tier raised to thorough"];
    else if (!commitExists(state.sha) || !isAncestor(state.sha, head)) {
      [scope, note] = ["full", `last reviewed \`${short(state.sha)}\` is no longer in the branch (force-push or rebase)`];
    }

    let scopeFiles: FileChange[] = prFiles;
    if (scope === "delta" && state.sha) {
      const nothingNew = async (why: string) => {
        if (acked) {
          state.status = null;
          await publish(state);
        }
        summary([`### PR review: nothing new`, ``, `PR #${prNumber} at \`${short(head)}\`: ${why}.${acked ? ` Recorded ${acked} acknowledgement(s).` : ""}`]);
        return hasBlockingOpen(state) ? 1 : 0;
      };
      if (state.sha === head) return nothingNew(`\`${short(head)}\` was already reviewed`);
      if (isMergeFromBaseOnly(state.sha, head, pr.base.sha)) return nothingNew(`only merges \`${pr.base.ref}\` in since \`${short(state.sha)}\``);
      const prPaths = new Set(prFiles.map((f) => f.path));
      const delta = new Set(changedPaths(state.sha, head).filter((p) => prPaths.has(p)));
      scopeFiles = reviewable(collectChanges(state.sha, head, delta));
      if (!scopeFiles.length) return nothingNew(`no reviewable change to this PR's files since \`${short(state.sha)}\``);
    }

    if (!process.env.OPENAI_API_KEY && !args.plan) throw new ReviewError("OPENAI_API_KEY isn't set");

    // ── Plan the calls ────────────────────────────────────────────────────────────────────
    const rubrics = loadRubrics();
    const rules: RepoRules = { claudeMd: readAt(head, "CLAUDE.md"), docsReadme: readAt(head, "docs/README.md") };
    const prText = { number: prNumber, title: pr.title, body: pr.body, headRef: pr.head.ref, baseRef: pr.base.ref };
    const list = fileList(prFiles, excludedCount);
    const open = openFindings(state);
    const scopePaths = scopeFiles.map((f) => f.path);
    const kinds: CallKind[] = tier === "light" ? ["light"] : [...LENSES];

    const planned: PlannedCall[] = [];
    for (const kind of kinds) {
      const primary = kind === "light" ? scopeFiles : scopeFiles.filter((f) => lensesFor(f.path).includes(kind));
      const featureDocs = kind === "light" || kind === "docs" ? featureDocsFor(scopePaths) : [];
      const lensOpen = open.filter((f) => kind === "light" || f.lens === kind);
      if (!primary.length && !featureDocs.length) continue; // nothing for this lens to read

      const items: PackItem[] = byPriority(primary).map(changeItem);
      const inPack = new Set(primary.map((f) => f.path));
      items.push(...citedReferences(state, kind, inPack, head));
      if (kind === "light" || kind === "docs") items.push(...featureDocItems(scopePaths, inPack, head, scope === "full"));
      const background = kind === "docs" ? byPriority(scopeFiles.filter((f) => !inPack.has(f.path))).map(backgroundItem) : [];

      const developer = developerPrompt(kind, rubrics, rules);
      const budget = LENS_BUDGET_BYTES - Buffer.byteLength(developer) - Buffer.byteLength(list) - 16_000;
      const main = pack(items, budget);
      const bg = pack(background, Math.min(DOCS_BACKGROUND_BUDGET_BYTES, budget - main.bytes));
      const packed: Packed = { ...main, text: [main.text, bg.text].filter(Boolean).join("\n\n"), bytes: main.bytes + bg.bytes, references: [...main.references, ...bg.references] };
      const task = { tier, kind, round, scope, stamp: scope === "delta" ? state.sha : null };
      planned.push({ kind, packed, asked: new Set(lensOpen.map((f) => f.id)), developer, user: userPrompt(task, prText, list, lensOpen, packed) });
    }

    if (args.plan) {
      const kb = (n: number) => `${Math.round(n / 1024)} KB`;
      summary([
        `### PR review plan: round ${round} · ${tier} · ${scope}${note ? ` (${note})` : ""}`,
        ``,
        `PR #${prNumber} at \`${short(head)}\`. Tier: ${choice.reason}. ${scopeFiles.length} file(s) in scope, ${excludedCount} excluded.`,
        ...planned.map((p) => {
          const bytes = Buffer.byteLength(p.developer) + Buffer.byteLength(p.user);
          return `- ${p.kind} (${MODELS[p.kind].model}): ${kb(bytes)} ≈ ${Math.round(bytes / 4000)}K tokens · ${p.packed.included.length} whole, ${p.packed.diffOnly.length} diff only, ${p.packed.skipped.length} skipped, ${p.packed.references.length} reference · ${p.asked.size} to re-check`;
        }),
      ]);
      return 0;
    }

    // ── Run the lenses in parallel ────────────────────────────────────────────────────────
    const results = await Promise.all(
      planned.map((p) =>
        call<LensOutput>({ name: `review_${p.kind}`, choice: MODELS[p.kind], developer: p.developer, user: p.user, schema: lensOutputSchema }),
      ),
    );
    const usageRows: { name: string; r: CallResult<unknown> }[] = results.map((r, i) => ({ name: planned[i].kind, r }));

    const raw: RawFinding[] = results.flatMap((r, i) =>
      r.data.findings.map((f) => ({ ...f, lens: planned[i].kind === "light" ? (LENSES.includes(f.lens) ? f.lens : "correctness") : (planned[i].kind as Lens) })),
    );
    const admitted = admitFindings(raw, { round, scope, tier, scopeFiles: new Set(scopePaths) }, state.findings);

    // ── Refute pass (thorough, only when there's a new HIGH or CRITICAL) ─────────────────
    let tracked = admitted.tracked;
    let nits: Nit[] = admitted.nits;
    const refuteLog: string[] = [];
    const blockers = tracked.filter((f) => f.severity === "HIGH" || f.severity === "CRITICAL");
    if (tier === "thorough" && blockers.length) {
      const byPath = new Map(prAll.map((f) => [f.path, f]));
      const items: PackItem[] = [...new Set(blockers.map((f) => f.file))].flatMap((path) => {
        const change = byPath.get(path);
        if (change && !isExcluded(path)) return [changeItem(change)];
        const content = readAt(head, path);
        return content === null ? [] : [{ path, full: referenceSection(path, content) }];
      });
      const developer = refuteDeveloper(rubrics, rules);
      const packed = pack(items, LENS_BUDGET_BYTES - Buffer.byteLength(developer) - 16_000);
      const r = await call<RefuteOutput>({ name: "refute", choice: MODELS.refute, developer, user: refuteUser(blockers, packed), schema: refuteOutputSchema });
      usageRows.push({ name: "refute", r });
      const verdicts = new Map(r.data.verdicts.map((v) => [v.ref, v]));
      const keep: RawFinding[] = [];
      for (const f of tracked) {
        const i = blockers.indexOf(f);
        const v = i >= 0 ? verdicts.get(i) : undefined;
        if (!v || v.verdict === "upheld") {
          keep.push(f);
        } else if (v.verdict === "refuted") {
          refuteLog.push(`refuted ${f.severity} \`${f.file}\`: ${f.title} (${v.reason})`);
        } else {
          const sev: Severity = v.severity && v.severity !== f.severity ? v.severity : "MEDIUM";
          refuteLog.push(`downgraded \`${f.file}\` ${f.severity}→${sev}: ${f.title}`);
          if (sev === "LOW") nits = [...nits, { lens: f.lens, file: f.file, line: f.line, title: f.title, detail: f.detail }].slice(0, MAX_NITS[tier]);
          else keep.push({ ...f, severity: sev });
        }
      }
      tracked = keep;
    }

    // ── Update the ledger ─────────────────────────────────────────────────────────────────
    const asked = new Set(planned.flatMap((p) => [...p.asked]));
    const fixed = applyStatuses(state, results.flatMap((r) => r.data.statuses), asked, round);
    markUnchecked(state, asked);
    const added = addFindings(state, tracked, round);
    state.nits = nits;

    // Per file, the best outcome across the calls that read it as a change.
    const outcome = new Map<string, number>(); // 2 included, 1 diff only, 0 skipped
    for (const p of planned) {
      for (const path of p.packed.included) outcome.set(path, 2);
      for (const path of p.packed.diffOnly) outcome.set(path, Math.max(outcome.get(path) ?? 0, 1));
      for (const path of p.packed.skipped) outcome.set(path, Math.max(outcome.get(path) ?? 0, 0));
    }
    state.unreviewed = [...outcome]
      .filter(([, o]) => o < 2)
      .map(([path, o]) => ({ path, why: o === 1 ? ("diff only" as const) : ("budget" as const) }));

    const cost = usageRows.reduce<number | null>((sum, { r }) => {
      const c = costOf(r.model, r.usage);
      return sum === null || c === null ? null : sum + c;
    }, 0);
    const seconds = (Date.now() - started) / 1000;
    state.rounds.push({ round, at: new Date(started).toISOString(), sha: head, scope, tier, files: scopeFiles.length, newCount: added.length, fixedCount: fixed, seconds, cost, note });
    state.sha = head;
    state.tier = tier;
    state.tierReason = choice.reason;
    state.round = round;
    state.status = null;
    compact(state);

    await publish(state);
    if (!args.dryRun && labels.includes(LABELS.full)) await gh.removeLabel(prNumber, LABELS.full);

    // ── Job summary: what it cost, what it dropped ────────────────────────────────────────
    const lines = [
      `### PR review: round ${round} · ${tier} · ${scope}`,
      ``,
      `PR #${prNumber} at \`${short(head)}\`. Tier: ${choice.reason}.${note ? ` Full because: ${note}.` : ""}`,
      `${scopeFiles.length} file(s) in scope · ${added.length} new · ${fixed} fixed · ${acked} acknowledged · ${nits.length} nit(s) · ${duration(seconds)} · ${money(cost)}`,
      ``,
      `| Call | Model | Input | Cached | Output (reasoning) | Seconds | Cost |`,
      `|---|---|---|---|---|---|---|`,
      ...usageRows.map(
        ({ name, r }) =>
          `| ${name} | ${r.model} | ${r.usage.input} | ${r.usage.cached} | ${r.usage.output} (${r.usage.reasoning}) | ${r.seconds.toFixed(0)} | ${money(costOf(r.model, r.usage))} |`,
      ),
    ];
    if (admitted.dropped.length) {
      lines.push(``, `Dropped by the scope fence or nit budget:`, ...admitted.dropped.map((d) => `- ${d.why}: ${d.finding.severity} \`${d.finding.file}\` ${d.finding.title}`));
    }
    if (refuteLog.length) lines.push(``, `Refute pass:`, ...refuteLog.map((l) => `- ${l}`));
    if (state.unreviewed.length) lines.push(``, `Not fully reviewed: ${state.unreviewed.map((u) => `${u.path} (${u.why})`).join(", ")}`);
    summary(lines);

    return hasBlockingOpen(state) ? 1 : 0;
  } catch (error) {
    const reason = (error as Error).message.replace(/\s+/g, " ").slice(0, 400);
    console.error(error);
    const failed: State = { ...before, status: { kind: "failed", sha: head, message: `Review failed for \`${short(head)}\`: ${reason}. Not reviewed.` } };
    try {
      await publish(failed);
    } catch (postError) {
      console.error("Couldn't post the failure to the PR either:", postError);
    }
    summary([`### PR review: FAILED`, ``, `PR #${prNumber} at \`${short(head)}\`: ${reason}`]);
    return 1;
  }
}

main().then(
  (code) => process.exit(code),
  (error) => {
    console.error(error);
    process.exit(1);
  },
);
