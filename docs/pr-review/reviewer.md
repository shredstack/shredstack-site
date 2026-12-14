# How the PR reviewer works

The converging, tiered reviewer: what it does on each pull request, how to steer it, and where each rule lives in code. Why it's built this way is in [decisions.md](decisions.md) and the [plan](plans/converging-tiered-review.md).

| Piece | Where |
|---|---|
| Workflow | [`.github/workflows/ai_pr_review.yml`](../../.github/workflows/ai_pr_review.yml) |
| Review package (own `package.json` and lockfile) | [`.github/pr-review/`](../../.github/pr-review/) |
| Every threshold, size limit, model id and price | [`.github/pr-review/config.ts`](../../.github/pr-review/config.ts) |
| What the model is told | [`.github/pr-review/rubric/`](../../.github/pr-review/rubric/) |
| Unit tests (no API calls) | [`tests/pr-review/`](../../tests/pr-review/) |

## On each pull request

1. **Guards.** Drafts, bot PRs and fork PRs aren't reviewed (forks get no secrets on `pull_request`; the run says so in its job summary). A `labeled` event runs only for the `review:*` labels. Replies and ticked boxes don't start a run: they're read on the next one.
2. **Tier.** Picked by [`pickTier`](../../.github/pr-review/tier.ts) (below).
3. **Scope.** A full pass on the first review, otherwise only what changed since the last reviewed commit (below).
4. **Context.** Each call gets its files in priority order within a byte budget (below).
5. **Calls.** Light: one call. Thorough: up to three lens calls in parallel. A lens is called when it has files in scope, a feature doc to check, or open findings to re-check, so a thorough review of a plain script may call correctness only. Then one refute call, only if a new HIGH or CRITICAL finding passed the scope fence.
6. **Ledger.** New findings pass the scope fence, get ids, and join the ledger. The workflow renders the sticky comment from the ledger and posts it.
7. **Check.** The job is red while a HIGH or CRITICAL finding is open, or when the review failed (D-008). The log's last line names the open blocking ids. A deliberate skip (draft, `review:skip`, nothing reviewable) is green with no review. It isn't a required check.

## Tiers and labels

| Label | Effect |
|---|---|
| `review:skip` | No review. |
| `review:light` | Light tier: one call with all three checklists, CRITICAL to MEDIUM plus a few nits. |
| `review:thorough` | Thorough tier, even on a small change. |
| `review:full` | One full thorough pass that ignores the stamp. The workflow removes the label after a successful run. Closed findings stay closed. |

Adding a `review:*` label starts the workflow straight away, but it makes a model call only when there's something to review. On a commit that was already reviewed, the run records acknowledgements and stops, except when the label forces a full pass (`review:full`) or raises the tier (light to thorough). So adding `review:light` to a PR already reviewed at thorough changes nothing until the next push.

When several labels are on the PR, the first match wins: `review:skip`, then `review:full`, then `review:thorough`, then `review:light` (`pickTier` in [`tier.ts`](../../.github/pr-review/tier.ts)).

With no label, the **auto rules** apply:

1. Nothing reviewable after exclusions: skipped, with a one-line note in the comment.
2. A high-risk change: thorough. The paths are `HIGH_RISK_PATHS` in [`tier.ts`](../../.github/pr-review/tier.ts); also a dependency change in `package.json`, an added `process.env` read, or a new `NEXT_PUBLIC_` variable.
3. More than `AUTO_THOROUGH_LINES` changed lines in reviewable files: thorough.
4. Otherwise light, including docs-only PRs.

An auto pick never lowers a PR's tier. If the tier goes up (light to thorough), the next run is a full pass.

**The free tier is a draft.** Iterate as a draft, mark it ready when it's done, and get one first pass instead of one per push.

## Lenses (thorough)

| Lens | Reads | Rubric |
|---|---|---|
| Correctness and security | code, scripts, tests, migrations, workflows, config | [`correctness-security.md`](../../.github/pr-review/rubric/correctness-security.md) |
| UX, accessibility and content | pages, components, `src/data`, `src/content`, static pages in `public/` | [`ux-content.md`](../../.github/pr-review/rubric/ux-content.md) |
| Docs | Markdown and `docs/`, plus the PR's code diffs and the changed feature's `README.md` (and `decisions.md` on full passes) as reference | [`docs.md`](../../.github/pr-review/rubric/docs.md) |

Routing is `lensesFor` and `FEATURE_DOCS` in [`context.ts`](../../.github/pr-review/context.ts). Every call also gets the shared [`contract.md`](../../.github/pr-review/rubric/contract.md), [`declined-patterns.md`](../../.github/pr-review/rubric/declined-patterns.md) and `CLAUDE.md`. The docs lens also gets `docs/README.md`. Those two repo files come from the PR's merge base, not its head, so a PR can't rewrite the reviewer's instructions for its own review (D-017). A PR that edits them has the edits reviewed as changes.

## Severity and the contract

CRITICAL and HIGH must state a concrete failure or quote the rule they break; MEDIUM is "fix or explain"; LOW is a nit. The full contract is [`contract.md`](../../.github/pr-review/rubric/contract.md). The model is asked to keep re-review findings to the changed lines. The workflow then enforces the scope fence itself, in `fenceReason` and `admitFindings` in [`ledger.ts`](../../.github/pr-review/ledger.ts) (D-018):

- Pre-existing problems are kept only at HIGH or CRITICAL.
- On a re-review, a finding that isn't on a changed line of the delta is kept only at HIGH or CRITICAL. "Changed line" means inside a hunk of the delta's diff (context lines included). A finding with no line counts as on a changed line of its file, and every line of an added file counts. The exception is a docs-lens finding at MEDIUM that a doc is now stale, since a stale doc is usually a file the change didn't touch.
- From round `CIRCUIT_BREAKER_ROUND` on, a re-review keeps only HIGH or CRITICAL findings on the delta's changed lines, with no stale-doc exception.
- LOW findings become nits, at most `MAX_NITS` per tier. They're shown for the current round only and never tracked.
- A new finding with the same file, line and title as an open or acknowledged one is dropped. A fixed one can be raised again (under a new id) if it comes back.

Everything dropped is listed in the run's job summary, for calibration.

**Refute pass.** When a thorough run admits a new HIGH or CRITICAL, one more call sees just those findings and the files they cite, and tries to disprove each. Refuted findings are dropped. A downgraded finding goes back through the scope fence at its new severity, so a HIGH let in off the changed lines (or past the circuit-breaker) is dropped once it's no longer HIGH. The job summary lists all three outcomes.

## Converging across rounds

- **Stamp.** The ledger records the last successfully reviewed commit.
- **Full pass:** no stamp, `review:full`, a raised tier, or a stamp that's no longer an ancestor of the head (force-push or rebase). The Rounds line says why.
- **Delta pass:** otherwise. The scope is the files that changed since the stamp and belong to the PR, either in its diff now or in its diff at the stamp. The second part keeps a file whose PR change was reverted since the stamp, so the revert is re-checked. Each file is sent as the diff since the stamp plus the full current file.
- **Path-level, not hunk-level.** Files that changed only because `main` was merged in aren't part of the delta. But a file that both the PR and a merged-in `main` commit touched is in the delta with its whole stamp-to-head diff, `main`'s hunks included. The refute call reads a cited file's whole PR diff, not just the delta.
- **Nothing new:** a push that only merges the base branch in, or a re-run on an already-reviewed commit, makes no model call. If boxes were ticked or replies posted, the comment is updated to record them.
- **Statuses.** Each open finding goes back to its lens's call, which runs whenever there's a delta. Each call can only set statuses for the findings it was asked about. The call also gets the current text of the file the finding cites, when that file exists, isn't excluded and fits the budget. The finding comes back ✅ fixed, ⚠️ not addressed or ❓ can't tell. A finding the model doesn't answer stays open as ⚠️. It can't vanish. On a run that makes no call, open findings keep their last status, and only a finding still marked new becomes ⚠️.
- **Acknowledging.** Tick a finding's box in the comment, or post a reply on the PR (conversation or inline) with a line that starts `ack` and the id, for example "ack F3: intentional, the guard is in middleware" or "ack F1, F2". Just mentioning an id ("F1 is still broken"), or quoting an ack line, doesn't count (D-016). Acknowledged findings are marked 🤝, aren't re-checked, and an identical finding isn't raised again. Only replies from the repo's owner, members or collaborators count (D-013).
- **When an ack counts.** A reply doesn't start a run. It's applied on the next eligible run (a push, or adding a `review:*` label), and only if it was posted after the last round. Editing an older reply to add an `ack` line doesn't count, so post a new reply.
- **Banner** (from the second round): 🔴 changes needed, 🟡 almost ready, ✅ converged, from the worst open finding.

## The sticky comment

One comment per PR, by `github-actions[bot]`, edited in place. It ends with a hidden `shredstack-review-state` JSON block: the ledger. Only a block in a comment by that bot is trusted. Ids (`F1`, `F2`, …) are assigned by the workflow and are stable across rounds. The markdown is rendered from the ledger by [`render.ts`](../../.github/pr-review/render.ts). Model text is flattened to one line, and HTML comments and `@mentions` are neutralized, so it can't fake a checkbox, a state block or a ping.

**Size.** GitHub rejects a comment over 65,536 characters (`MAX_COMMENT_CHARS` in `config.ts` leaves a margin). When the comment would be over the limit, `renderComment` trims it in steps until it fits, and a note at the top says what was left out. First the closed list goes, then open findings' detail (titles stay), then nits, the coverage list and older rounds. As a last resort the stored ledger is slimmed: open findings' detail is shortened, then dropped. Every id, status and severity is always kept. If even that doesn't fit, the run fails with "Not reviewed" instead of posting a broken comment.

## Context and budget

- **Excluded everywhere:** `EXCLUDED_PATHS` in [`context.ts`](../../.github/pr-review/context.ts). That's lockfiles, `drizzle/meta`, test fixtures, data JSON in `public/`, and binaries. The exclusion covers changed files, files cited by findings, feature docs and the refute pass's files: an excluded or binary file is never sent. Renames count as a delete plus an add.
- **Per file:** an added file is sent whole. A modified file is sent as its diff plus the full current file, with line numbers. A file larger than `MAX_CONTENT_BYTES` (in `config.ts`) isn't read, and is sent as its diff only.
- **Budget, not truncation:** each request (developer plus user message) is kept within `LENS_BUDGET_BYTES`. The fixed text (rubric, `CLAUDE.md`, PR text, file list, open findings, and room for the "not shown" notice) is measured first, and the files fill what's left. The PR description is clipped at `MAX_PR_BODY_CHARS`. Files go in priority order (API routes, auth and schema, then `src/lib`, then pages and components, then docs, then the rest). A file that doesn't fit whole goes in as its diff, and one that doesn't fit at all is skipped.
- **Not fully reviewed:** the comment lists every file a call read only as its diff or not at all, with the call that missed it (for example `src/lib/x.ts (ux)`). A delta keeps earlier entries for files it didn't touch, and a full pass starts the list again. The docs lens also reads code diffs as background for checking the docs; background diffs that don't fit aren't listed, since that lens doesn't review the code itself.
- **Prompt caching:** the stable parts (contract, rubric, `CLAUDE.md`) go first, so OpenAI's automatic caching reuses them across pushes.

## Models and cost

Model ids and reasoning effort per call kind are `MODELS` in [`config.ts`](../../.github/pr-review/config.ts) (D-012). Prices are `PRICES_PER_MILLION` in the same file, sourced from OpenAI's pricing page. A model missing from that table prices as "cost unknown" instead of a guess. Each round's cost and duration is on its Rounds line. The job summary breaks it down per call: input, cached and output tokens (reasoning included).

The costs shown are estimates from the successful responses only. When an attempt fails and is retried, the failed attempt's tokens aren't counted. OpenAI's usage dashboard has the billed total.

**Cost guards:** the dedicated, budget-limited API key (D-012); no spend on drafts, bots, forks or `review:skip`; concurrency cancels a superseded run; re-reviews send the delta (the refute call excepted, above); the per-request budget.

## Failure behaviour

An API error, a retired or unknown model, a refusal, an incomplete response or invalid JSON is retried once. A rejected API key (401) isn't retried. If the call still fails, the comment's status line says "Review failed for `abc1234`: <reason>. Not reviewed.", the previous round's findings stay, and the job is red. A missing `OPENAI_API_KEY` fails the same way. When a run fails with a model error, check OpenAI's [deprecations page](https://developers.openai.com/api/docs/deprecations).

Where the failure is reported depends on how far the run got:

- **After the reviewer read the PR comment:** the comment gets the "Not reviewed" status line, and the job summary says FAILED.
- **Before that** (a failed PR lookup, missing commits, a GitHub error loading comments): only the job summary says FAILED. The comment is left alone, because the run hasn't read the ledger and could overwrite it.
- **Before the reviewer started** (checkout, Node setup or `npm ci` failed): a final workflow step writes FAILED to the job summary.
- **The comment can't be posted:** the error is logged, and the job summary still says FAILED.

A deliberate skip (draft, bot, fork, `review:skip`, nothing reviewable) isn't a failure. The job is green and nothing was reviewed.

If removing the `review:full` label fails after a review was posted, the review stands. The job summary says to remove the label by hand.

## Security

- `pull_request` trigger only. Least-privilege tokens set per job: the review job has `contents: read` and `pull-requests: write` (enough to edit the PR comment and remove a label), and the fork note has none. The API key is visible only to the review step.
- The model has no tools: it receives text and returns JSON. The PR title, body and branch come from the GitHub pull request lookup (the event file supplies only the PR number and head commit), so they can reflect an edit made after the triggering event. They go into the user message between "untrusted" markers, never into a `run:` script or the developer instructions.
- Diffs, files and PR text go to OpenAI's API, with `store: false`. The repo is public, so nothing in a PR is secret that isn't already a leak.
- A PR that edits `.github/pr-review/` is reviewed by its own edited code, as is this workflow file: on `pull_request`, GitHub runs the PR's own copy of the workflow. Running a trusted copy of the reviewer wouldn't stop a same-repo PR author, who can edit the workflow too. Fork PRs, the untrusted case, never get the key (D-017). The repo instructions the model is given (`CLAUDE.md`, `docs/README.md`) do come from the merge base.

## Running it locally

From the repo root, after `npm ci` (the root install provides the Node types the package type-checks against) and `npm ci --prefix .github/pr-review`:

    # What each call would see and its size. No API call, posts nothing.
    .github/pr-review/node_modules/.bin/tsx .github/pr-review/review.ts --pr 52 --plan

    # A real review, printed instead of posted (needs OPENAI_API_KEY in your shell).
    .github/pr-review/node_modules/.bin/tsx .github/pr-review/review.ts --pr 52 --dry-run

    # Simulate a re-review: review an earlier commit from an empty ledger (--fresh ignores the
    # PR's live comment), save the ledger, then review the head from it.
    .github/pr-review/node_modules/.bin/tsx .github/pr-review/review.ts --pr 52 --dry-run --fresh --head <first-sha> --save-state /tmp/s.json
    .github/pr-review/node_modules/.bin/tsx .github/pr-review/review.ts --pr 52 --dry-run --state-file /tmp/s.json

`--label review:thorough` (repeatable) replaces the PR's labels for the run. GitHub reads use `GITHUB_TOKEN`, `GH_TOKEN` or `gh auth token`. Type-check the package with `npx tsc --noEmit -p .github/pr-review`.
