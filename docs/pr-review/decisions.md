# PR review: decisions

Numbered decision log for the automated PR review. Newest at the bottom. Entries are never rewritten, only superseded. See [the docs rules](../README.md#rules).

D-001 to D-012 were proposed on 2026-12-11 with the plan [converging-tiered-review.md](plans/converging-tiered-review.md). Sarah decided D-011 and D-012 on 2026-12-11; D-012 superseded D-009, D-010 and D-011. On 2026-12-14 she approved D-001, D-002 and D-004 to D-008 by asking for the plan to be built as proposed. D-003 had already been superseded by D-011. D-013 onward came up while building Phase 1 and in its first three reviews. D-019 superseded D-017.

---

## D-001: Replace the one-shot reviewer with a converging one

- **Status:** Decided (Sarah, 2026-12-14: build the plan as proposed)
- **Decision:** Rewrite `.github/workflows/claude_pr_review.yml` around a stamped last-reviewed commit, a workflow-owned finding ledger in one sticky comment, and delta-scoped re-reviews.
- **Why:** The current reviewer sees 8–18% of a typical PR (no `src/` at all on PRs 49 and 50), is told to approve, and keeps no state between rounds. Statelessness is what produces a new list of issues after every fix. Measured in the plan's [diagnosis](plans/converging-tiered-review.md#why-the-current-review-says-merge-it-in-15-seconds).
- **Applies to:** the whole plan.

## D-002: Pre-built context and single API calls, not an agentic reviewer

- **Status:** Decided (Sarah, 2026-12-14: build the plan as proposed). The calls go to OpenAI's Responses API, per D-012.
- **Decision:** The workflow assembles each call's context (diffs, full modified files, rules, relevant docs) and makes plain Messages API calls with structured output. The model gets no tools.
- **Why:** An agentic reviewer can look things up, but in the work-repo reviewer it took around 9 minutes at the median and several dollars a run, against a 3-minute target and a personal budget. No tools also means a prompt injection in a diff can only produce a misleading comment, and the workflow (not the model) posts, so "ran but posted nothing" can't happen. Revisit in Phase 3 only if Phase 2 shows false findings caused by missing context.
- **Alternatives:** `anthropics/claude-code-action` with a low turn cap.

## D-003: Models per tier

- **Status:** Superseded by D-011
- **Decision:** Light tier uses `claude-haiku-5-5` at effort `low`. Thorough tier uses `claude-opus-5-5` at effort `medium` for all three lenses and the refute pass. The model id is one constant per lens in the review package, so switching is a one-line change.
- **Why:** Light runs should cost cents whatever the size. For thorough runs the estimated difference between Opus 5.5 and Sonnet 5.5 is roughly $4–7 a month at the current PR rate (ShredStack estimate, see the plan's cost table), small next to the aim of a best-in-class review.
- **Open:** whether Sonnet 5.5 is as good on the UX and docs lenses. Settled by the Phase 3 comparison on the same PRs, not by price.

## D-004: Per-PR control with labels, auto-tier by default

- **Status:** Decided (Sarah, 2026-12-14: build the plan as proposed)
- **Decision:** Four labels: `review:skip`, `review:light`, `review:thorough`, `review:full` (one-shot full pass, removed after the run). Without a label the tier is picked from the changed paths and size. Re-reviews keep the PR's tier; raising the tier forces a full pass.
- **Why:** Labels are one click or one `gh pr create --label` flag, can only be set by people with triage access on this public repo, and trigger a run when added. A PR-description checkbox or title prefix would be untrusted text and would fire on every description edit. `issue_comment` triggers (`@claude …`) run in a privileged context and need extra guarding.

## D-005: High-risk paths and the 300-line threshold for auto-thorough

- **Status:** Decided (Sarah, 2026-12-14: build the plan as proposed)
- **Decision:** Auto-thorough when a PR touches API routes, auth, rate limiting, redirects, the schema or migrations, workflows, Next or Vercel config, dependencies, or env handling, or changes more than about 300 reviewable lines. The path list is in the plan.
- **Why:** These are where a bug reaches the database, leaks data or breaks the deploy without a manual step (migrations run on deploy). The 300-line line is **ShredStack judgment**, tuned in Phase 2.

## D-006: Circuit-breaker after round 3

- **Status:** Decided (Sarah, 2026-12-14: build the plan as proposed)
- **Decision:** From round 4 on, re-reviews report only statuses and new HIGH or CRITICAL findings in the delta. `review:full` re-arms a complete pass.
- **Why:** On a solo personal site, three rounds is enough to close real issues. Past that, a reviewer mostly repeats itself. **ShredStack judgment**; the work repo uses six for a team.

## D-007: Missing tests become reviewable at MEDIUM

- **Status:** Decided (Sarah, 2026-12-14: build the plan as proposed)
- **Decision:** Reverse the current "never flag missing tests" rule for one case: new or changed pure logic in `src/lib/**` (scoring, parsing, aggregation) with no test in `tests/**`. MEDIUM, so a reply explaining why clears it. UI and glue code are still exempt.
- **Why:** The repo now has a real test suite and golden fixtures for its scoring logic, and the instructions predate it. Best-in-class here means logic that computes what people see is tested.

## D-008: Red check only for open HIGH or CRITICAL findings or a failed run

- **Status:** Decided (Sarah, 2026-12-14: build the plan as proposed)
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

## D-013: Only the owner, members and collaborators can acknowledge by reply

- **Status:** Proposed (Claude, 2026-12-14). Built this way in Phase 1; confirm or reverse in review.
- **Decision:** A reply that mentions a finding's id (for example "F3: intentional") marks it 🤝 only if its author's association with the repo is `OWNER`, `MEMBER` or `COLLABORATOR` (`ACK_ASSOCIATIONS` in `.github/pr-review/config.ts`). Replies by bots and anyone else are ignored. Ticking a checkbox needs edit rights on the comment, so it's already limited.
- **Why:** The repo is public, so anyone can comment on a PR. Without this, a drive-by "F1 is fine" would close a HIGH finding.
- **Applies to:** `replyAcks` in `.github/pr-review/ledger.ts`; [reviewer.md](reviewer.md#converging-across-rounds).

## D-014: The delta is the PR's own files, and the docs lens re-reads decision logs only on full passes

- **Status:** Proposed (Claude, 2026-12-14). Built this way in Phase 1; confirm or reverse in review.
- **Decision:**
  - A re-review's scope is the files that changed since the stamp **and** are part of the PR's own diff against its base. A push that only merges the base branch in makes no model call (from the plan's guards).
  - On a delta, the docs lens gets the changed feature's `README.md` but not its `decisions.md`. Full passes get both.
  - Renames are treated as a delete plus an add, so a renamed file is reviewed whole.
- **Why:**
  - `git diff <stamp>..HEAD` alone would include everything merged in from `main`, and the PR would be billed to re-review other PRs' code.
  - `docs/how-fit-are-you/decisions.md` is over 100 KB. Re-sending it on every push roughly tripled the docs lens's input on a measured delta (PR 58, `--plan`: about 36K tokens with it, 12K without). A new decision shows up in the delta anyway, because the PR edits `decisions.md`.
  - Rename detection adds parsing edge cases for little gain at this repo's size.
- **Applies to:** `review.ts` and `git.ts` in `.github/pr-review/`; [reviewer.md](reviewer.md#converging-across-rounds).

## D-015: A light review uses the same per-call budget as a lens

- **Status:** Proposed (Claude, 2026-12-14). Built this way in Phase 1; revisit in Phase 2.
- **Decision:** The light tier's single call has the same `LENS_BUDGET_BYTES` as one thorough lens. A large PR forced to light with `review:light` can overflow it. The files that don't fit are listed under "Not fully reviewed" in the comment.
- **Why:** Auto-light only applies to small PRs (no high-risk paths, at most `AUTO_THOROUGH_LINES` lines), which fit easily. A large PR on light is a deliberate choice, and the comment says what it skipped. Measured with `--plan` on PR 58 (a large merged PR) with `review:light`: about 147K tokens, 37 files whole, 3 as diffs only, 20 not reviewed.
- **Applies to:** `review.ts` in `.github/pr-review/`.

## D-016: Acknowledging by reply needs an explicit `ack` line

- **Status:** Proposed (Claude, 2026-12-14). Built this way after the first review of the Phase 1 PR; confirm or reverse in review.
- **Decision:** A reply acknowledges a finding only through a line that starts with `ack` followed by one or more ids, for example "ack F3: intentional, the guard is in middleware" or "ack F1, F2". A plain mention of an id, a question about it, or a quoted `ack` line (starting with `>`) changes nothing. Ticking the box in the comment still works. Builds on D-013, which limits who can acknowledge.
- **Why:** Phase 1 treated any mention as an acknowledgement, so "F1 is still broken, please fix it" would close F1 before it was re-checked, and the check could turn green without a fix.
- **Applies to:** `ackCommandIds` and `replyAcks` in `.github/pr-review/ledger.ts`; the comment's footer in `render.ts`; [reviewer.md](reviewer.md#converging-across-rounds).

## D-017: The reviewer runs from the PR head; its instructions come from the base

- **Status:** Superseded by D-019 (was Proposed by Claude, 2026-12-14).
- **Decision:**
  - The workflow checks out, installs and runs the reviewer from the PR head, as Phase 1 did.
  - The repo instructions given to the model as developer text (`CLAUDE.md`, `docs/README.md`) are read from the PR's merge base, not its head.
  - The rubric files stay with the reviewer code.
- **Why:**
  - On `pull_request`, GitHub runs the PR's own copy of the workflow file. A same-repo PR author can already change what runs, so a "trusted" checkout of the reviewer wouldn't stop them. Fork PRs, the untrusted case, are skipped and never get the key.
  - Reading the instructions from the base is free and stops a PR from quietly rewriting the rules it's reviewed against. Its edits to those files are still reviewed, as changes.
  - Reconsider if the repo ever takes outside contributors with write access.
- **Applies to:** `.github/workflows/ai_pr_review.yml`; `review.ts` in `.github/pr-review/`; [reviewer.md](reviewer.md#security).

## D-018: The scope fence checks changed lines and the final severity

- **Status:** Proposed (Claude, 2026-12-14). Refines how D-006 is enforced; confirm or reverse in review. Its definition of a changed line is superseded by D-020.
- **Decision:**
  - On a re-review, "in the delta" means on a changed line: inside a hunk of the delta's diff, context lines included. Every line of an added file counts, and so does a finding with no line.
  - From the circuit-breaker round on, the docs lens's stale-doc exception doesn't apply.
  - A finding the refute pass downgrades goes back through the fence at its new severity.
- **Why:** Phase 1 checked only file membership. So from the circuit-breaker round on, a HIGH on an untouched line of a modified file, or a stale-doc finding outside the delta, still got in. A HIGH let in off the changed lines also stayed in after being downgraded, which D-006 doesn't allow.
- **Applies to:** `fenceReason` and `admitFindings` in `.github/pr-review/ledger.ts`; the refute pass in `review.ts`; [reviewer.md](reviewer.md#severity-and-the-contract).

## D-019: The reviewer runs from the base branch; the PR head is data only

- **Status:** Proposed (Claude, 2026-12-14). Supersedes D-017; confirm or reverse in review.
- **Decision:**
  - The workflow checks out the PR head only for git to diff and read. It never installs or runs anything from it.
  - The reviewer's code, lockfile and rubrics are extracted with `git archive` from the base branch's commit (`pull_request.base.sha`), installed with `npm ci` and run from there.
  - The repo instructions given to the model (`CLAUDE.md`, `docs/README.md`) still come from the PR's merge base (unchanged from D-017).
  - When the base has no reviewer yet (the PR that adds it), it runs from the head, and the job summary says so.
- **Why:**
  - The second review of the Phase 1 PR flagged that the job ran the PR's own reviewer code with the API key and a write token. D-017 argued that a same-repo author controls the workflow file anyway. That's still true, but running from the base means changing what runs takes an edit to `ai_pr_review.yml` itself: a high-risk path that gets a thorough review and is plain in the diff. An edit to the reviewer's TypeScript or rubrics can no longer quietly change how its own PR is reviewed.
  - Cost: a PR that changes the reviewer is reviewed by the old one. Local runs (`--dry-run`, `--plan`) use the working copy, so changes can still be tried before merging.
- **Applies to:** `.github/workflows/ai_pr_review.yml`; [reviewer.md](reviewer.md#security).

## D-020: "Changed line" means an added line or the edge of a deletion

- **Status:** Proposed (Claude, 2026-12-14). Refines D-018; confirm or reverse in review.
- **Decision:**
  - The scope fence's changed lines are the lines the delta adds, plus the line either side of a pure deletion. A hunk's unchanged context lines no longer count.
  - In a modified file, a finding with no line is treated as off the changed lines, since it can't be placed on one. In an added file every line still counts.
- **Why:** D-018 counted whole hunks, context included, and any finding with no line. That let a finding on an untouched line next to a change, or one with no line at all, through the fence and past the circuit-breaker.
- **Applies to:** `changedRanges` in `.github/pr-review/context.ts`; `onChangedLine` in `ledger.ts`; [reviewer.md](reviewer.md#severity-and-the-contract).

## D-021: `LENS_BUDGET_BYTES` is a hard cap on each request

- **Status:** Proposed (Claude, 2026-12-14). Confirm or reverse in review.
- **Decision:** No request over `LENS_BUDGET_BYTES` is sent. When a call's fixed text (instructions, PR text, file list, open findings) would take more than half of it, that text is shortened in steps: a shorter PR description, open findings without their detail, a cut file list. If it's still over, the run fails with "Not reviewed". The refute call is held to the same cap.
- **Why:** Before, the files were packed to fit what the fixed text left, but the fixed text itself was never bounded. A long description or a large ledger could push a request past the cap, which is the per-call cost guard.
- **Applies to:** `review.ts` and `prompts.ts` in `.github/pr-review/`; [reviewer.md](reviewer.md#context-and-budget).

## D-022: At most `MAX_OPEN_FINDINGS` open, so the ledger always fits

- **Status:** Proposed (Claude, 2026-12-14). Confirm or reverse in review. Its dropping of new HIGH and CRITICAL findings past the cap is superseded by D-025.
- **Decision:**
  - At most `MAX_OPEN_FINDINGS` findings are open at once. New ones past it are dropped, worst kept first, and listed in the job summary.
  - When the comment is too big, the stored ledger is slimmed further than before: closed findings are cut to id, severity and status, then dropped. The ledger keeps the highest id issued (`seq`), so ids are never reused.
- **Why:** GitHub rejects a comment over 65,536 characters. The ledger grew with every finding ever raised, so a long PR could reach a point where even the slimmest comment didn't fit and every run failed. With the open findings capped and closed ones droppable, the slimmest form is bounded; a test checks the worst case. The cost is that an acknowledged finding dropped this way could be raised again.
- **Applies to:** `capNew` and `addFindings` in `.github/pr-review/ledger.ts`; `renderComment` in `render.ts`; [reviewer.md](reviewer.md#the-sticky-comment).

## D-023: A fully reverted PR re-checks its open findings instead of skipping

- **Status:** Proposed (Claude, 2026-12-14). Confirm or reverse in review.
- **Decision:** When a push leaves the PR with nothing reviewable but findings are still open, the run re-checks them at the PR's last tier, against the reverting delta, instead of skipping. `review:skip` still skips.
- **Why:** Before, the "nothing reviewable" skip came before the delta was built, so reverting the last reviewable change left a HIGH finding on code that no longer exists open, and the check red, for good.
- **Applies to:** `review.ts` in `.github/pr-review/`; [reviewer.md](reviewer.md#converging-across-rounds).

## D-024: A blocker kept open is re-checked against its original failure

- **Status:** Proposed (Claude, 2026-12-14). Confirm or reverse in review.
- **Decision:**
  - An open finding is judged on the failure it describes. `fixed` means that failure no longer happens. A different way to break the same code is a new finding, not a reason to keep the old one open (`contract.md`, the status schema).
  - On a thorough run, every open HIGH or CRITICAL that a lens keeps open goes to the refute call with the lens's reason. `refuted` (the original failure no longer happens) closes it as fixed; `downgraded` lowers it, never below MEDIUM; `upheld` leaves it open.
- **Why:** On PR #62 the re-checks kept HIGH findings open after their reported failure was fixed, each time citing a narrower edge case than the finding described. A re-check had no definition of "fixed", so the bar rose every round, and a finding kept open skipped the refute pass, the scope fence and the circuit-breaker that a new HIGH has to pass. The check stayed red with nothing left that matched the findings as written.
- **Applies to:** `keptOpenBlockers` and `applyRechecks` in `.github/pr-review/ledger.ts`; the refute call in `review.ts`; `refuteDeveloper` and `refuteUser` in `prompts.ts`; `rubric/contract.md`; [reviewer.md](reviewer.md#severity-and-the-contract).

## D-025: A new HIGH or CRITICAL is never dropped by the open-findings cap

- **Status:** Proposed (Claude, 2026-12-14). Confirm or reverse in review. Supersedes D-022's dropping of new blockers past the cap.
- **Decision:** `capNew` always keeps new HIGH and CRITICAL findings, even past `MAX_OPEN_FINDINGS`. Only MEDIUM findings are dropped for room.
- **Why:** With the ledger full of MEDIUM findings, a new HIGH was listed only in the job summary and the check passed. A red check that can't post (the comment over GitHub's limit fails the run) is better than a green one that hides a blocker. Reaching it needs about 60 open findings, which no PR has come near.
- **Applies to:** `capNew` in `.github/pr-review/ledger.ts`; [reviewer.md](reviewer.md#severity-and-the-contract).

## D-026: The contract says who can cause what

- **Status:** Proposed (Claude, 2026-12-14). Confirm or reverse in review.
- **Decision:** `contract.md` separates untrusted input (site visitors and anything from the internet) from trusted input (Sarah: the PR, its file names, the repo's docs and her own PR comments, since the repo has one maintainer and only same-repo PRs are reviewed). A failure that needs a trusted person to write crafted or unusual input on purpose is at most MEDIUM. A limit of the platform that no change in the PR could remove isn't a finding.
- **Why:** The severity table says HIGH is "a bug a visitor or the admin will hit", but nothing told the model who the actors are. On PR #62 it held HIGH findings open for an `ack` line written as a lazy quote continuation, and for 60 file names of 200 `<` characters each: inputs only Sarah could write, and only on purpose.
- **Applies to:** `.github/pr-review/rubric/contract.md`; [reviewer.md](reviewer.md#severity-and-the-contract).
