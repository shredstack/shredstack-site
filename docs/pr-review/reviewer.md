# How the PR reviewer works

The converging, tiered reviewer: what it does on each pull request, how to steer it, and where each rule lives in code. Why it's built this way is in [decisions.md](decisions.md) and the [plan](plans/converging-tiered-review.md).

| Piece | Where |
|---|---|
| Workflow | [`.github/workflows/ai_pr_review.yml`](../../.github/workflows/ai_pr_review.yml) |
| Review package (own `package.json` and lockfile) | [`.github/pr-review/`](../../.github/pr-review/) |
| Every threshold, model id and price | [`.github/pr-review/config.ts`](../../.github/pr-review/config.ts) |
| What the model is told | [`.github/pr-review/rubric/`](../../.github/pr-review/rubric/) |
| Unit tests (no API calls) | [`tests/pr-review/`](../../tests/pr-review/) |

## On each pull request

1. **Guards.** Drafts, bot PRs and fork PRs aren't reviewed (forks get no secrets on `pull_request`; the run says so in its job summary). A `labeled` event runs only for the `review:*` labels.
2. **Tier.** Picked by [`pickTier`](../../.github/pr-review/tier.ts) (below).
3. **Scope.** A full pass on the first review, otherwise only what changed since the last reviewed commit (below).
4. **Context.** Each call gets its files in priority order within a byte budget (below).
5. **Calls.** Light: one call. Thorough: three lens calls in parallel, then a refute pass if any new finding is HIGH or CRITICAL.
6. **Ledger.** New findings pass the scope fence, get ids, and join the ledger. The workflow renders the sticky comment from the ledger and posts it.
7. **Check.** The job is red while a HIGH or CRITICAL finding is open, or when the review didn't run (D-008). It isn't a required check.

## Tiers and labels

| Label | Effect |
|---|---|
| `review:skip` | No review. |
| `review:light` | Light tier: one call with all three checklists, CRITICAL to MEDIUM plus a few nits. |
| `review:thorough` | Thorough tier, even on a small change. |
| `review:full` | One full thorough pass that ignores the stamp. The workflow removes the label after a successful run. Closed findings stay closed. |

Adding a label re-runs the review straight away. With no label, the **auto rules** apply:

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

Routing is `lensesFor` and `FEATURE_DOCS` in [`context.ts`](../../.github/pr-review/context.ts). Every call also gets the shared [`contract.md`](../../.github/pr-review/rubric/contract.md), [`declined-patterns.md`](../../.github/pr-review/rubric/declined-patterns.md) and `CLAUDE.md` from the PR's head commit. The docs lens also gets `docs/README.md`.

## Severity and the contract

CRITICAL and HIGH must state a concrete failure or quote the rule they break; MEDIUM is "fix or explain"; LOW is a nit. The full contract is [`contract.md`](../../.github/pr-review/rubric/contract.md). Parts of it are enforced in code by `admitFindings` in [`ledger.ts`](../../.github/pr-review/ledger.ts), not just asked for:

- Pre-existing problems are kept only at HIGH or CRITICAL.
- On a re-review, a finding in a file the delta didn't change is kept only at HIGH or CRITICAL. The exception is a docs-lens finding that a doc is now stale.
- From round `CIRCUIT_BREAKER_ROUND` on, a re-review keeps only HIGH or CRITICAL findings in the delta.
- LOW findings become nits, at most `MAX_NITS` per tier. They're shown for the current round only and never tracked.
- A new finding with the same file, line and title as an open one is dropped.

Everything dropped is listed in the run's job summary, for calibration.

**Refute pass.** When a thorough run raises a new HIGH or CRITICAL, one more call sees just those findings and the files they cite, and tries to disprove each. Refuted findings are dropped, and downgraded ones change severity. The job summary lists both.

## Converging across rounds

- **Stamp.** The ledger records the last successfully reviewed commit.
- **Full pass:** no stamp, `review:full`, a raised tier, or a stamp that's no longer an ancestor of the head (force-push or rebase). The Rounds line says why.
- **Delta pass:** otherwise. The scope is the PR's own files that changed since the stamp, each sent as the diff since then plus the full current file. Files that changed only because `main` was merged in aren't part of the delta.
- **Nothing new:** a push that only merges the base branch in, or a re-run on an already-reviewed commit, makes no model call. If boxes were ticked or replies posted, the comment is updated to record them.
- **Statuses.** Each open finding goes back to its lens, with the current text of the file it cites, and gets ✅ fixed, ⚠️ not addressed or ❓ can't tell. A finding the model doesn't answer stays open as ⚠️. It can't vanish. Open findings whose lens had nothing new this round are marked ⚠️ without a call.
- **Acknowledging.** Tick a finding's box in the comment, or reply on the PR (conversation or inline) mentioning its id, for example "F3: intentional, the guard is in middleware". It's marked 🤝 and never re-argued. Only replies from the repo's owner, members or collaborators count (D-013).
- **Banner** (from the second round): 🔴 changes needed, 🟡 almost ready, ✅ converged, from the worst open finding.

## The sticky comment

One comment per PR, by `github-actions[bot]`, edited in place. It ends with a hidden `shredstack-review-state` JSON block: the ledger. Only a block in a comment by that bot is trusted. Ids (`F1`, `F2`, …) are assigned by the workflow and are stable across rounds. The markdown is rendered from the ledger by [`render.ts`](../../.github/pr-review/render.ts). Model text is flattened to one line, and HTML comments and `@mentions` are neutralized, so it can't fake a checkbox, a state block or a ping.

## Context and budget

- **Excluded everywhere:** `EXCLUDED_PATHS` in [`context.ts`](../../.github/pr-review/context.ts). That's lockfiles, `drizzle/meta`, test fixtures, data JSON in `public/`, and binaries. Renames count as a delete plus an add.
- **Per file:** an added file is sent whole. A modified file is sent as its diff plus the full current file, with line numbers.
- **Budget, not truncation:** each call has `LENS_BUDGET_BYTES` of context. Files go in priority order (API routes, auth and schema, then `src/lib`, then pages and components, then docs, then the rest). A file that doesn't fit whole goes in as its diff, and one that doesn't fit at all is skipped. The comment lists every file under **Not fully reviewed**.
- **Prompt caching:** the stable parts (contract, rubric, `CLAUDE.md`) go first, so OpenAI's automatic caching reuses them across pushes.

## Models and cost

Model ids and reasoning effort per call kind are `MODELS` in [`config.ts`](../../.github/pr-review/config.ts) (D-012). Prices are `PRICES_PER_MILLION` in the same file, sourced from OpenAI's pricing page. A model missing from that table prices as "cost unknown" instead of a guess. Each round's cost and duration is on its Rounds line. The job summary breaks it down per call: input, cached and output tokens (reasoning included).

**Cost guards:** the dedicated, budget-limited API key (D-012); no spend on drafts, bots, forks or `review:skip`; concurrency cancels a superseded run; re-reviews send the delta; the per-call budget.

## Failure behaviour

An API error, a retired or unknown model, a refusal, an incomplete response or invalid JSON is retried once. If the retry also fails, the comment's status line says "Review failed for `abc1234`: <reason>. Not reviewed.", the previous round's findings stay, and the job is red. A missing `OPENAI_API_KEY` fails the same way. When a run fails with a model error, check OpenAI's [deprecations page](https://developers.openai.com/api/docs/deprecations).

## Security

- `pull_request` trigger only. Least-privilege token (`contents: read`, `pull-requests: write`, `issues: write`). The API key is visible only to the review step.
- The model has no tools: it receives text and returns JSON. The PR title, body and branch go into the prompt between "untrusted" markers. They're read from the event file, never interpolated into a `run:` script.
- Diffs, files and PR text go to OpenAI's API, with `store: false`. The repo is public, so nothing in a PR is secret that isn't already a leak.
- A PR that edits `.github/pr-review/` is reviewed by its own edited code. That's accepted for a solo repo.

## Running it locally

From the repo root, after `npm ci --prefix .github/pr-review`:

    # What each call would see and its size. No API call, posts nothing.
    .github/pr-review/node_modules/.bin/tsx .github/pr-review/review.ts --pr 52 --plan

    # A real review, printed instead of posted (needs OPENAI_API_KEY in your shell).
    .github/pr-review/node_modules/.bin/tsx .github/pr-review/review.ts --pr 52 --dry-run

    # Simulate a re-review: review an earlier commit, save the ledger, then review the head from it.
    .github/pr-review/node_modules/.bin/tsx .github/pr-review/review.ts --pr 52 --dry-run --head <first-sha> --save-state /tmp/s.json
    .github/pr-review/node_modules/.bin/tsx .github/pr-review/review.ts --pr 52 --dry-run --state-file /tmp/s.json

`--label review:thorough` (repeatable) replaces the PR's labels for the run. GitHub reads use `GITHUB_TOKEN`, `GH_TOKEN` or `gh auth token`. Type-check the package with `npx tsc --noEmit -p .github/pr-review`.
