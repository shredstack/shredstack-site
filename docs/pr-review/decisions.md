# PR review: decisions

Numbered decision log for the automated PR review. Newest at the bottom. Entries are never rewritten, only superseded. See [the docs rules](../README.md#rules).

All entries below were proposed on 2026-12-11 with the plan [converging-tiered-review.md](plans/converging-tiered-review.md) and are waiting for Sarah.

---

## D-001: Replace the one-shot reviewer with a converging one

- **Status:** Proposed
- **Decision:** Rewrite `.github/workflows/claude_pr_review.yml` around a stamped last-reviewed commit, a workflow-owned finding ledger in one sticky comment, and delta-scoped re-reviews.
- **Why:** The current reviewer sees 8–18% of a typical PR (no `src/` at all on PRs 49 and 50), is told to approve, and keeps no state between rounds. Statelessness is what produces a new list of issues after every fix. Measured in the plan's [diagnosis](plans/converging-tiered-review.md#why-the-current-review-says-merge-it-in-15-seconds).
- **Applies to:** the whole plan.

## D-002: Pre-built context and single API calls, not an agentic reviewer

- **Status:** Proposed
- **Decision:** The workflow assembles each call's context (diffs, full modified files, rules, relevant docs) and makes plain Messages API calls with structured output. The model gets no tools.
- **Why:** An agentic reviewer can look things up, but in the work-repo reviewer it took around 9 minutes at the median and several dollars a run, against a 3-minute target and a personal budget. No tools also means a prompt injection in a diff can only produce a misleading comment, and the workflow (not the model) posts, so "ran but posted nothing" can't happen. Revisit in Phase 3 only if Phase 2 shows false findings caused by missing context.
- **Alternatives:** `anthropics/claude-code-action` with a low turn cap.

## D-003: Models per tier

- **Status:** Superseded by D-011
- **Decision:** Light tier uses `claude-haiku-5-5` at effort `low`. Thorough tier uses `claude-opus-5-5` at effort `medium` for all three lenses and the refute pass. The model id is one constant per lens in the review package, so switching is a one-line change.
- **Why:** Light runs should cost cents whatever the size. For thorough runs the estimated difference between Opus 5.5 and Sonnet 5.5 is roughly $4–7 a month at the current PR rate (ShredStack estimate, see the plan's cost table), small next to the aim of a best-in-class review.
- **Open:** whether Sonnet 5.5 is as good on the UX and docs lenses. Settled by the Phase 3 comparison on the same PRs, not by price.

## D-004: Per-PR control with labels, auto-tier by default

- **Status:** Proposed
- **Decision:** Four labels: `review:skip`, `review:light`, `review:thorough`, `review:full` (one-shot full pass, removed after the run). Without a label the tier is picked from the changed paths and size. Re-reviews keep the PR's tier; raising the tier forces a full pass.
- **Why:** Labels are one click or one `gh pr create --label` flag, can only be set by people with triage access on this public repo, and trigger a run when added. A PR-description checkbox or title prefix would be untrusted text and would fire on every description edit. `issue_comment` triggers (`@claude …`) run in a privileged context and need extra guarding.

## D-005: High-risk paths and the 300-line threshold for auto-thorough

- **Status:** Proposed
- **Decision:** Auto-thorough when a PR touches API routes, auth, rate limiting, redirects, the schema or migrations, workflows, Next or Vercel config, dependencies, or env handling, or changes more than about 300 reviewable lines. The path list is in the plan.
- **Why:** These are where a bug reaches the database, leaks data or breaks the deploy without a manual step (migrations run on deploy). The 300-line line is **ShredStack judgment**, tuned in Phase 2.

## D-006: Circuit-breaker after round 3

- **Status:** Proposed
- **Decision:** From round 4 on, re-reviews report only statuses and new HIGH or CRITICAL findings in the delta. `review:full` re-arms a complete pass.
- **Why:** On a solo personal site, three rounds is enough to close real issues. Past that, a reviewer mostly repeats itself. **ShredStack judgment**; the work repo uses six for a team.

## D-007: Missing tests become reviewable at MEDIUM

- **Status:** Proposed
- **Decision:** Reverse the current "never flag missing tests" rule for one case: new or changed pure logic in `src/lib/**` (scoring, parsing, aggregation) with no test in `tests/**`. MEDIUM, so a reply explaining why clears it. UI and glue code are still exempt.
- **Why:** The repo now has a real test suite and golden fixtures for its scoring logic, and the instructions predate it. Best-in-class here means logic that computes what people see is tested.

## D-008: Red check only for open HIGH or CRITICAL findings or a failed run

- **Status:** Proposed
- **Decision:** The review job exits non-zero when a HIGH or CRITICAL finding is open or the review didn't run. It stays out of the required checks.
- **Why:** A red X is easier to notice before merging than a comment, without making the bot a gate. A failed run must never look like a clean review.

## D-009: The review code has its own pinned package

- **Status:** Superseded by D-012
- **Decision:** The review scripts live in `.github/pr-review/` with their own `package.json` and lockfile, pinning a current `@anthropic-ai/sdk`.
- **Why:** The app pins `@anthropic-ai/sdk` `^0.32.0`, which predates structured outputs (`output_config`) and adaptive thinking. Upgrading the app's SDK would touch `src/lib/crossfit-analysis.ts`, `src/lib/crossfit-insights.ts` and the insights chat route, which is a separate change. A small separate package also installs faster in CI.

## D-010: A dedicated, spend-limited API key

- **Status:** Superseded by D-012
- **Decision:** The workflow uses an API key from its own Anthropic Console workspace with a monthly spend limit (suggested $30).
- **Why:** The only cost guard that holds even if the code has a bug. It also separates review spend from the app's own Claude usage.

## D-011: Sonnet 5.5 for the thorough tier

- **Status:** Superseded by D-012 (was Decided by Sarah, 2026-12-11; supersedes D-003).
- **Decision:** Light tier uses `claude-haiku-5-5` at effort `low`. Thorough tier uses `claude-sonnet-5-5` for all three lenses and the refute pass, starting at effort `medium` and tuned in Phase 2. The model id stays one constant per lens, so moving a lens to `claude-opus-5-5` later is a one-line change.
- **Why:** About half the cost of Opus 5.5 at the current PR rate (estimated $4–8 a month instead of $8–15), and likely as fast or faster, which helps the 3-minute target. Revisit a lens only if Phase 2 shows it missing real issues.
- **Applies to:** [the plan's cost table](plans/converging-tiered-review.md#models-cost-and-latency).

## D-012: OpenAI as the review provider, `gpt-6.2-sol` for thorough

- **Status:** Decided (Sarah, 2026-12-11). Supersedes D-009, D-010 and D-011.
- **Decision:** The new reviewer calls OpenAI's Responses API, not Anthropic's.
  - **Light tier:** `gpt-6-luna` at reasoning effort `low`.
  - **Thorough tier:** `gpt-6.2-sol`, OpenAI's counterpart to Claude Sonnet, for all three lenses and the refute pass. Starts at effort `medium`, tuned in Phase 2.
  - **Model ids:** each lens's id is one constant.
  - **Code:** the review code stays in its own package in `.github/pr-review/` (from D-009). It pins the `openai` SDK at the same major version as the app and follows the response handling in `src/lib/blog/ai.ts`.
  - **API key:** the workflow uses a dedicated key from its own OpenAI project with a monthly budget (suggested $30), stored as the `OPENAI_API_KEY` repo secret. If the project budget turns out to only alert, the hard ceiling is prepaid credit with auto-recharge off (from D-010).
- **Why:**
  - Sarah chose OpenAI for this tool.
  - `gpt-6.2-sol` and `gpt-6-luna` cost the same per token as Sonnet 5.5 and Haiku 5.5 did, per [OpenAI's pricing page](https://developers.openai.com/api/docs/pricing) read 2026-12-11, so the plan's estimate of about $4–8 a month is unchanged.
  - The app already uses the `openai` SDK (`^7`) with Structured Outputs. That removes D-009's reason for a separate package, an SDK too old for structured outputs. The separate package stays for a faster CI install.
- **Watch:** OpenAI retires models on a schedule (the GPT-5 family shut down on 2026-12-11). When a run fails with a model error, check the [deprecations page](https://developers.openai.com/api/docs/deprecations).
- **Applies to:** the plan's [cost table](plans/converging-tiered-review.md#models-cost-and-latency), [Failure behaviour](plans/converging-tiered-review.md#failure-behaviour) and [Files](plans/converging-tiered-review.md#files).
