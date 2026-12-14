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
 *   --fresh              start from an empty ledger, ignoring the sticky comment's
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
  changedRanges,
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
  type AdmitContext,
  addFindings,
  admitFindings,
  applyAcks,
  applyStatuses,
  compact,
  emptyState,
  fenceReason,
  findSticky,
  type Gap,
  hasBlockingOpen,
  type IssueComment,
  markUnchecked,
  mergeGaps,
  type Nit,
  openFindings,
  parseState,
  replyAcks,
  type State,
  tickedIds,
} from "./ledger";
import { call, type CallResult, costOf, ReviewError } from "./llm";
import { type CallKind, developerPrompt, fileList, loadRubrics, NO_FILES, refuteDeveloper, refuteUser, type RepoRules, userPrompt } from "./prompts";
import { duration, money, renderComment } from "./render";
import { type LensOutput, lensOutputSchema, type RawFinding, type RawStatus, type RefuteOutput, refuteOutputSchema } from "./schema";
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
  fresh: boolean;
  stateFile: string | null;
  saveState: string | null;
  repo: string | null;
}

function parseArgs(argv: string[]): Args {
  const a: Args = { pr: null, dryRun: false, plan: false, head: null, labels: null, fresh: false, stateFile: null, saveState: null, repo: null };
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
      case "--fresh": a.fresh = true; break;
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

/**
 * A file at `sha` to send as reference, or null. The context exclusions (lockfiles, generated
 * files, data, binaries) apply to references too, so a finding that cites an excluded path can't
 * pull it into a prompt.
 */
function readReference(sha: string, path: string): string | null {
  if (isExcluded(path)) return null;
  const content = readAt(sha, path);
  return content === null || content.includes("\0") ? null : content;
}

/** Full current text of files cited by open findings, so "fixed" is checkable. */
function citedReferences(state: State, kind: CallKind, alreadyIn: Set<string>, head: string): PackItem[] {
  const files = new Set(openFindings(state).filter((f) => kind === "light" || f.lens === kind).map((f) => f.file));
  const out: PackItem[] = [];
  for (const path of files) {
    if (alreadyIn.has(path)) continue;
    const content = readReference(head, path);
    if (content !== null) out.push({ path, full: referenceSection(path, content), optional: true });
  }
  return out;
}

function featureDocItems(paths: string[], alreadyIn: Set<string>, head: string, withDecisions: boolean): PackItem[] {
  return featureDocsFor(paths, withDecisions)
    .filter((p) => !alreadyIn.has(p))
    .flatMap((p) => {
      const content = readReference(head, p);
      return content === null ? [] : [{ path: p, full: referenceSection(p, content), optional: true }];
    });
}

/** Upper bound of the "Not shown" notice, so the budget can reserve room for it before packing. */
const skippedNoticeBytes = (paths: readonly string[]) => 200 + paths.reduce((n, p) => n + Buffer.byteLength(p) + 2, 0);

// ---------------------------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------------------------

async function main(): Promise<number> {
  const started = Date.now();
  const args = parseArgs(process.argv.slice(2));
  const event = process.env.GITHUB_EVENT_PATH ? JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8")) : null;
  const repo = args.repo ?? process.env.GITHUB_REPOSITORY ?? repoFromRemote();
  const prNumber: number | undefined = args.pr ?? event?.pull_request?.number;
  if (!prNumber) throw new Error("No pull request: pass --pr N, or run from a pull_request event");

  const gh = new GitHub(repo, githubToken());
  const models = `light \`${MODELS.light.model}\`, thorough \`${MODELS.correctness.model}\``;
  let head: string = args.head ?? event?.pull_request?.head?.sha ?? "";

  // Set once the ledger is loaded. Until then a failure can't safely touch the comment (it might
  // overwrite a ledger it never read), so it only writes the job summary.
  let sticky: IssueComment | null = null;
  let before: State | null = null;

  async function publish(s: State): Promise<void> {
    const body = renderComment(s, { repo, models });
    if (args.saveState) writeFileSync(args.saveState, JSON.stringify(s, null, 2));
    if (args.dryRun) {
      process.stdout.write(body + "\n");
      return;
    }
    if (sticky) await gh.updateComment(sticky.id, body);
    else await gh.createComment(prNumber!, body);
  }

  function skipQuietly(why: string): number {
    summary([`### PR review: skipped`, ``, `PR #${prNumber}: ${why}.`]);
    return 0;
  }

  try {
    // ── The PR, its commits and the ledger ────────────────────────────────────────────────
    const pr: Pull = await gh.pull(prNumber);
    head ||= pr.head.sha;
    const labels = args.labels ?? pr.labels.map((l) => l.name);

    // Guards the workflow also applies, repeated so a local run behaves the same.
    if (pr.draft) return skipQuietly("draft PR");
    if (pr.head.repo?.full_name !== repo) return skipQuietly("fork PR: no secrets, so no review");
    if (pr.user?.type === "Bot") return skipQuietly("opened by a bot");

    ensureCommits(prNumber, [head, pr.base.sha]);
    const comments = await gh.issueComments(prNumber);
    sticky = findSticky(comments);
    const loaded = args.fresh
      ? null
      : args.stateFile
        ? (JSON.parse(readFileSync(args.stateFile, "utf8")) as State)
        : sticky
          ? parseState(sticky.body ?? "")
          : null;
    const state: State = loaded ?? emptyState();

    // Acknowledgements first, so every comment this run writes keeps a box Sarah just ticked,
    // including a failure or skip notice.
    const round = state.round + 1;
    const openIds = new Set(openFindings(state).map((f) => f.id));
    const acks = new Map<string, string>();
    if (sticky && !args.fresh) for (const id of tickedIds(sticky.body ?? "")) if (openIds.has(id)) acks.set(id, "ticked in this comment");
    if (openIds.size) {
      const since = state.rounds.at(-1)?.at ?? null;
      const replies = replyAcks([...comments, ...(await gh.reviewComments(prNumber))], since, openIds);
      for (const [id, why] of replies) if (!acks.has(id)) acks.set(id, why);
    }
    const acked = applyAcks(state, acks, round);
    /** The ledger as of the last round plus these acknowledgements: what a failed run leaves behind. */
    before = structuredClone(state);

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
      const stamp = state.sha;
      const nothingNew = async (why: string) => {
        if (acked) {
          state.status = null;
          await publish(state);
        } else if (args.saveState) {
          writeFileSync(args.saveState, JSON.stringify(state, null, 2));
        }
        summary([`### PR review: nothing new`, ``, `PR #${prNumber} at \`${short(head)}\`: ${why}.${acked ? ` Recorded ${acked} acknowledgement(s).` : ""}`]);
        return finish(state);
      };
      if (stamp === head) return nothingNew(`\`${short(head)}\` was already reviewed`);
      if (isMergeFromBaseOnly(stamp, head, pr.base.sha)) return nothingNew(`only merges \`${pr.base.ref}\` in since \`${short(stamp)}\``);
      // The PR's own paths, now or at the stamp: a file whose PR change was reverted since the
      // stamp is no longer in the PR's diff, but the revert is still a change to re-check.
      const prPaths = new Set([...prFiles.map((f) => f.path), ...changedPaths(mergeBase(pr.base.sha, stamp), stamp)]);
      const delta = new Set(changedPaths(stamp, head).filter((p) => prPaths.has(p)));
      scopeFiles = reviewable(collectChanges(stamp, head, delta));
      if (!scopeFiles.length) return nothingNew(`no reviewable change to this PR's files since \`${short(stamp)}\``);
    }

    if (!process.env.OPENAI_API_KEY && !args.plan) throw new ReviewError("OPENAI_API_KEY isn't set");

    // ── Plan the calls ────────────────────────────────────────────────────────────────────
    const rubrics = loadRubrics();
    // Developer instructions come from the base side, not the PR head, so a PR can't rewrite the
    // reviewer's own instructions for its own review. Its edits to them are reviewed as changes.
    const rules: RepoRules = { claudeMd: readAt(base, "CLAUDE.md"), docsReadme: readAt(base, "docs/README.md") };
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
      // A lens runs when it has files to read or open findings to re-check: a change elsewhere
      // can still fix one of its findings.
      if (!primary.length && !featureDocs.length && !lensOpen.length) continue;

      const items: PackItem[] = byPriority(primary).map(changeItem);
      const inPack = new Set(primary.map((f) => f.path));
      items.push(...citedReferences(state, kind, inPack, head));
      if (kind === "light" || kind === "docs") items.push(...featureDocItems(scopePaths, inPack, head, scope === "full"));
      const background = kind === "docs" ? byPriority(scopeFiles.filter((f) => !inPack.has(f.path))).map(backgroundItem) : [];

      const developer = developerPrompt(kind, rubrics, rules);
      const task = { tier, kind, round, scope, stamp: scope === "delta" ? state.sha : null };
      // Measure everything but the files (PR text, file list, open findings), and reserve room for
      // the "Not shown" notice, so the finished request stays within LENS_BUDGET_BYTES.
      const fixed = Buffer.byteLength(developer) + Buffer.byteLength(userPrompt(task, prText, list, lensOpen, NO_FILES)) + skippedNoticeBytes(primary.map((f) => f.path));
      const budget = Math.max(0, LENS_BUDGET_BYTES - fixed);
      const main = pack(items, budget);
      const bg = pack(background, Math.min(DOCS_BACKGROUND_BUDGET_BYTES, budget - main.bytes));
      const packed: Packed = { ...main, text: [main.text, bg.text].filter(Boolean).join("\n\n"), bytes: main.bytes + bg.bytes, references: [...main.references, ...bg.references] };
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
    const ctx: AdmitContext = {
      round,
      scope,
      tier,
      scopeFiles: new Set(scopePaths),
      ranges: new Map(scopeFiles.map((f) => [f.path, changedRanges(f)])),
    };
    const admitted = admitFindings(raw, ctx, state.findings);

    // ── Refute pass (thorough, only when there's a new HIGH or CRITICAL) ─────────────────
    let tracked = admitted.tracked;
    let nits: Nit[] = admitted.nits;
    const refuteLog: string[] = [];
    const blockers = tracked.filter((f) => f.severity === "HIGH" || f.severity === "CRITICAL");
    if (tier === "thorough" && blockers.length) {
      const byPath = new Map(prAll.map((f) => [f.path, f]));
      const items: PackItem[] = [...new Set(blockers.map((f) => f.file))].flatMap((path) => {
        if (isExcluded(path)) return [];
        const change = byPath.get(path);
        if (change && !change.binary) return [changeItem(change)];
        const content = readReference(head, path);
        return content === null ? [] : [{ path, full: referenceSection(path, content) }];
      });
      const developer = refuteDeveloper(rubrics, rules);
      const fixed = Buffer.byteLength(developer) + Buffer.byteLength(refuteUser(blockers, NO_FILES));
      const packed = pack(items, Math.max(0, LENS_BUDGET_BYTES - fixed));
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
          const downgraded = { ...f, severity: sev };
          // The fence applies to the final severity: a HIGH let in off the changed lines (or past
          // the circuit-breaker) doesn't stay in once it's no longer HIGH.
          const fenced = fenceReason(downgraded, ctx);
          if (fenced) {
            refuteLog.push(`downgraded \`${f.file}\` ${f.severity}→${sev}, then dropped (${fenced}): ${f.title}`);
            continue;
          }
          refuteLog.push(`downgraded \`${f.file}\` ${f.severity}→${sev}: ${f.title}`);
          if (sev === "LOW") nits = [...nits, { lens: f.lens, file: f.file, line: f.line, title: f.title, detail: f.detail }].slice(0, MAX_NITS[tier]);
          else keep.push(downgraded);
        }
      }
      tracked = keep;
    }

    // ── Update the ledger ─────────────────────────────────────────────────────────────────
    // Each call's statuses count only for the ids that call was asked about.
    const statuses: RawStatus[] = results.flatMap((r, i) => r.data.statuses.filter((s) => planned[i].asked.has(s.id.trim().toUpperCase())));
    const asked = new Set(planned.flatMap((p) => [...p.asked]));
    const fixedCount = applyStatuses(state, statuses, asked, round);
    markUnchecked(state, asked);
    const added = addFindings(state, tracked, round);
    state.nits = nits;

    // Coverage per call: every file a call read only as a diff, or didn't fit at all.
    const gaps: Gap[] = planned.flatMap((p) => [
      ...p.packed.diffOnly.map((path) => ({ path, why: "diff only" as const, lens: p.kind })),
      ...p.packed.skipped.map((path) => ({ path, why: "budget" as const, lens: p.kind })),
    ]);
    state.unreviewed = mergeGaps(state.unreviewed, gaps, scope, new Set(scopePaths));

    const cost = usageRows.reduce<number | null>((sum, { r }) => {
      const c = costOf(r.model, r.usage);
      return sum === null || c === null ? null : sum + c;
    }, 0);
    const seconds = (Date.now() - started) / 1000;
    state.rounds.push({ round, at: new Date(started).toISOString(), sha: head, scope, tier, files: scopeFiles.length, newCount: added.length, fixedCount, seconds, cost, note });
    state.sha = head;
    state.tier = tier;
    state.tierReason = choice.reason;
    state.round = round;
    state.status = null;
    compact(state);

    await publish(state);

    // The review is posted. A failed label cleanup is reported, but never rolls the review back.
    let labelNote: string | null = null;
    if (!args.dryRun && labels.includes(LABELS.full)) {
      try {
        await gh.removeLabel(prNumber, LABELS.full);
      } catch (error) {
        labelNote = `Couldn't remove the \`${LABELS.full}\` label (${(error as Error).message.slice(0, 200)}). Remove it by hand, or the next push gets another full pass.`;
        console.warn(labelNote);
      }
    }

    // ── Job summary: what it cost, what it dropped ────────────────────────────────────────
    const lines = [
      `### PR review: round ${round} · ${tier} · ${scope}`,
      ``,
      `PR #${prNumber} at \`${short(head)}\`. Tier: ${choice.reason}.${note ? ` Full because: ${note}.` : ""}`,
      `${scopeFiles.length} file(s) in scope · ${added.length} new · ${fixedCount} fixed · ${acked} acknowledged · ${nits.length} nit(s) · ${duration(seconds)} · ${money(cost)}`,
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
    if (state.unreviewed.length) lines.push(``, `Not fully reviewed: ${state.unreviewed.map((u) => `${u.path}${u.lens ? ` [${u.lens}]` : ""} (${u.why})`).join(", ")}`);
    if (labelNote) lines.push(``, `⚠️ ${labelNote}`);
    summary(lines);

    return finish(state);
  } catch (error) {
    const reason = (error as Error).message.replace(/\s+/g, " ").slice(0, 400);
    console.error(error);
    const at = head ? ` at \`${short(head)}\`` : "";
    if (before) {
      const failed: State = { ...before, status: { kind: "failed", sha: head, message: `Review failed for \`${short(head)}\`: ${reason}. Not reviewed.` } };
      try {
        await publish(failed);
      } catch (postError) {
        console.error("Couldn't post the failure to the PR either:", postError);
      }
    } else {
      console.error("Failed before the ledger was read, so the PR comment is left as it was.");
    }
    summary([`### PR review: FAILED`, ``, `PR #${prNumber}${at}: ${reason}`, ``, `Not reviewed.${before ? "" : " The PR comment wasn't updated (the run failed before reading it)."}`]);
    return 1;
  }
}

/** The exit code for a finished review: red while a HIGH or CRITICAL finding is open (D-008). */
function finish(state: State): number {
  if (!hasBlockingOpen(state)) return 0;
  const ids = openFindings(state)
    .filter((f) => f.sev === "HIGH" || f.sev === "CRITICAL")
    .map((f) => f.id);
  console.log(`Review finished. Exiting 1 because ${ids.length} HIGH or CRITICAL finding(s) are open: ${ids.join(", ")}. Fix them, or acknowledge them in the PR comment.`);
  return 1;
}

// exitCode, not process.exit: a piped --dry-run comment gets to finish writing.
main().then(
  (code) => {
    process.exitCode = code;
  },
  (error) => {
    console.error(error);
    process.exitCode = 1;
  },
);
