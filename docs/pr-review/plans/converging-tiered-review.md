# Plan: a converging, tiered AI PR review

**Status:** In progress. Phase 1 is built (2026-12-14) and described in [reviewer.md](../reviewer.md). Phase 2 (calibration) is next. D-001, D-002, D-004 to D-008 and D-012 are decided (D-003 was superseded by D-011, then D-012). D-013 to D-026 came up while building and in the first three reviews; D-017 was superseded by D-019, part of D-022 by D-025, and the rest are *Proposed* in [decisions.md](../decisions.md). Cost and latency below are still estimates.

## Goal

Replace the current one-shot reviewer with one that:

1. **Actually reads the change.** Code, docs, copy and UX, not just the first 80 KB of the diff.
2. **Holds a "best in class for a personal site" bar** for code quality, security, documentation, user experience and content.
3. **Converges.** One thorough first pass, then later pushes are checked only for what changed. Findings that were fixed or declined aren't re-argued (as built, an acknowledged finding is never re-checked or reopened, and a new finding with the same file, line and title is dropped. The same issue reported at a different line or with a different title can come back under a new id, as can a fixed one that regresses: [reviewer.md](../reviewer.md#severity-and-the-contract)), and the review ends in "ready" rather than a fresh list of issues every round.
4. **Stays cheap and quick.** Target: under 3 minutes wall-clock per run and roughly $5 to $20 a month at the current PR rate (estimates below).
5. **Is configurable per pull request.** Skip, light or thorough, picked automatically and overridable with one label.

## Why the current review says "Merge it" in 15 seconds

Measured on 2026-12-11 from the last ten merged PRs and the last ten review runs:

| Cause | Evidence |
|---|---|
| **It sees a small, unrepresentative slice of the PR.** `MAX_DIFF_BYTES` is 80 KB. Recent PRs are 300 to 950 KB of diff after the lockfile and `drizzle/meta` are excluded. | PR 52: 438 KB (18% seen). PR 49: 712 KB (11% seen). PR 48: 955 KB (8% seen). |
| **The slice it sees is mostly docs.** `git diff` sorts files by path, so `.github/`, `CLAUDE.md`, `docs/` and `drizzle/` fill the budget before `src/` begins. | PR 49 and PR 50: **no file under `src/` was in the visible 80 KB.** PR 52: four `src/app` files, none of `src/lib`. |
| **It can't check anything it can't see.** It's one API call with the diff text only: no full files, no callers, no docs it didn't change. | [`.github/workflows/claude_pr_review.yml`](https://github.com/shredstack/shredstack-site/blob/de4e786f0f2feb3b6f2571a0d40bab9cd3709477/.github/workflows/claude_pr_review.yml) (removed in Phase 1; link is to the last version) |
| **It's told to approve.** System prompt: "Default to approving." Instructions: "Default to 'merge it.'", "Never flag … missing tests", 250-word limit. | [`claude_pr_instructions.md`](https://github.com/shredstack/shredstack-site/blob/de4e786f0f2feb3b6f2571a0d40bab9cd3709477/claude_pr_instructions.md) (removed in Phase 1) |
| **Docs-only PRs are never reviewed.** A PR that changes only `.md` files sets `reviewable=false`. | Same workflow, "Collect PR diff" step. |
| **The model is a small, older one.** `claude-haiku-4-5` with `max_tokens: 3000`. | Same workflow, `CLAUDE_MODEL`. |
| **Every run is stateless.** Each push re-reviews the whole PR with no memory of the last round. That's the mechanism behind "fix the list, get a new list": the obvious issues go, and the next run reaches one tier deeper. | Each run overwrites one comment and keeps no state. |

Run durations were 15 to 20 seconds each. It isn't fast because it's efficient; it's fast because it reads very little and is told to say yes.

## What carries over from the work-repo reviewer, and what doesn't

Sarah built a heavily measured converging reviewer for a larger work repository. Its lessons are the backbone of this plan. Its apparatus is mostly not, because it was sized for a team, an agentic reviewer and a corporate budget.

**Carried over (these are what made it converge):**

- **A stamp of the last reviewed commit**, so a re-review diffs `last_sha..HEAD` instead of re-reading the whole PR.
- **One sticky comment per PR** that carries the whole state (open, fixed, declined findings and a round changelog) and is edited in place. Re-reading a growing thread of old reviews is what made late rounds slow and expensive there.
- **A high-signal contract:** a HIGH or CRITICAL finding must state a concrete failure (what breaks, under what input) or quote the repo rule it breaks; hedged wording ("could", "may", "worth considering") disqualifies it from blocking; at most five nits, collapsed, never tracked between rounds.
- **A re-review scope fence:** verify prior findings, look for problems *introduced by the fixes*, and only raise new issues in unchanged code if they're HIGH or CRITICAL. Zero new findings is the expected result of a re-review, not a lazy one.
- **Author decisions are final:** a reply or a ticked checkbox marks a finding 🤝 acknowledged, and it isn't re-argued.
- **A convergence banner** (🔴 / 🟡 / ✅) picked from the worst open finding, and a **circuit-breaker** that goes status-only after a few rounds.
- **A refute pass:** before posting, try to disprove each HIGH or CRITICAL and drop what doesn't survive.
- **Operational guards:** per-PR concurrency with cancel-in-progress (out-of-order runs there corrupted the stamp and caused re-reviews of already-reviewed code), skip drafts and bots, skip a push that is only a merge from `main` *unless the PR has never been reviewed*, and never let a failed run look like a clean one.

**Deliberately not carried over:**

| Work-repo feature | Why not here |
|---|---|
| Agentic reviewer (`claude-code-action`, up to 150 turns) | Median runs there were around 9 minutes and cost dollars each. That breaks both the 3-minute target and the budget. This plan pre-builds the context and makes a few single API calls instead (see D-002). |
| The model posts its own comment via `gh pr comment` | It sometimes finished without posting, which needed a post-condition check, a retry and a failure classifier. Here the model returns structured JSON and the workflow posts, so that failure mode can't happen. |
| The model carries the finding ledger forward in prose | There, the reviewer dropped roughly a third of its own findings between rounds without saying so. Here the **workflow** owns the ledger as JSON, and a finding can only leave it with an explicit status. |
| Telemetry scripts, monthly baselines, snapshot commits, Slack summaries | Sized for a team spending real money. A per-run cost line in the job summary is enough here. |
| Path-class rubric routing, tool allowlist tuning, "what's new in reviews" glossary | They solve problems of a 1,700-line rubric and an agent with shell access. This rubric is short and the model has no tools. |

## Design

### Overview

    PR event ──► guards (draft? bot? fork? skip label? merge-from-main?)
             ──► read sticky comment: last stamp, ledger, ticked boxes, tier of last review
             ──► pick tier (label wins, else auto) and scope (full or last_sha..HEAD)
             ──► build context per lens (diff + full modified files + rules), within a byte budget
             ──► light:    1 call (all lenses, gpt-6-luna)
                 thorough: 3 parallel calls (one per lens) ──► merge ──► refute pass on HIGH/CRITICAL only
             ──► update ledger, render sticky comment, post, write cost to job summary
             ──► job fails (red X, not required) only if a HIGH or CRITICAL is open

### Tiers, and how to pick one per PR

Three tiers. The tier is chosen **automatically**, and a **label** overrides it. Labels are the right control for a solo public repo: one click in the GitHub sidebar or `gh pr create --label review:light`, only people with triage access can add them, and adding one fires a `labeled` event, so switching tiers re-runs the review straight away.

| Label | Effect |
|---|---|
| `review:skip` | No review at all. For typo fixes, copy tweaks, a dependency bump you've already checked. |
| `review:light` | Light tier. |
| `review:thorough` | Thorough tier, even on a small change. |
| `review:full` | One-shot: a **full, non-incremental** thorough pass that ignores the stamp (the work repo's `@claude full re-review`, without the privileged `issue_comment` trigger). The workflow removes the label after the run. Prior 🤝 and ✅ findings stay closed. |

**Auto rules when no `review:*` label is present** (thresholds are **ShredStack judgment**, tuned in Phase 2):

1. Nothing reviewable after exclusions (see [Context](#context-what-each-call-sees)) → skip, with a one-line note in the sticky comment.
2. Any **high-risk path** changed → thorough:
   - `src/app/api/**`, `src/lib/admin-auth.ts`, `src/lib/smart-cfd-auth.ts`, `src/lib/rate-limit.ts`, `src/lib/safe-redirect.ts`
   - `src/db/schema.ts`, `drizzle/*.sql`
   - `.github/workflows/**`, `next.config.*`, `vercel.json`, `package.json` dependency changes
   - anything that reads `process.env` or adds a `NEXT_PUBLIC_` variable
3. More than about 300 changed lines in reviewable files → thorough.
4. Otherwise → light. This includes docs-only PRs, which today get no review.

**Re-reviews keep the PR's tier.** If the tier goes *up* (a light-reviewed PR gets `review:thorough`), the next run is a full pass, because the light review never covered the PR at the thorough bar.

**The free tier: open as a draft.** Drafts are never reviewed. Iterating as a draft and marking it ready when it's done gets one thorough first pass instead of one per push. No configuration needed.

### Lenses (thorough tier)

The thorough tier runs three focused calls **in parallel**. Parallel calls keep wall-clock near the slowest single call instead of the sum. Separate lenses also stop the reviewer from spending its whole attention on the code and skimming the docs, which is what happens to a single long prompt.

| Lens | Reads | Checks (the rubric files hold the full lists) |
|---|---|---|
| **Correctness and security** | `src/**` (except components' markup-only changes), `scripts/**`, `drizzle/*.sql`, `.github/**`, config | Logic bugs traced through the code shown; admin and API routes keep their auth check; input validation; Drizzle queries; secrets or server-only data reaching the client; open redirects; rate limiting on public write endpoints; error handling on network and DB calls; migrations (destructive changes, `NOT NULL` without default or backfill, missing index for a new query column, remembering migrations run automatically on deploy); server/client component boundaries; caching and revalidation; heavy imports in client bundles; new pure logic in `src/lib` with no test (see D-007). |
| **UX, accessibility and content** | `src/app/**/page.tsx`, `src/components/**`, `src/content/**`, user-facing strings anywhere, `public/**/*.html` | Accessibility (labels, alt text, headings, keyboard and focus, colour contrast where classes make it visible); mobile layout; loading, empty and error states; copy that is accurate, consistent with the rest of the site and free of typos; SEO metadata, sitemap and Open Graph for new pages; affiliate links disclosed and claims of personal use true; privacy and analytics promises kept. |
| **Docs** | `docs/**`, `CLAUDE.md`, `README.md`, and the doc folders of any feature whose code changed | The living-docs rules in [`docs/README.md`](../../README.md) and `CLAUDE.md`: behaviour changes update the topic doc in the same PR; decisions get a `decisions.md` entry and old entries are superseded, never rewritten; plan status lines; constants named, not copied; every number sourced or marked ShredStack judgment; **the repo is public, so no real user data, Sarah's own training data, secrets, env values or database branch ids**; links to moved files updated; docs that the diff makes false. |

The light tier sends everything to one call with all three checklists, limited to CRITICAL, HIGH and MEDIUM findings plus at most three nits.

**Refute pass (thorough only).** If the merged findings include any HIGH or CRITICAL, one more call receives just those findings and the full files they cite, and is asked to disprove each one. Findings it refutes are dropped or downgraded. No HIGH or CRITICAL, no extra call.

### Severity and the high-signal contract

| Severity | Meaning | Banner effect |
|---|---|---|
| **CRITICAL / HIGH** | Must fix before merge: a bug a visitor or the admin will hit, data loss, a security or privacy hole (including real data in this public repo), a broken build, a docs claim that is now false about privacy or data handling. Must state the concrete failure, or quote the rule it breaks with its file. | 🔴 Changes needed |
| **MEDIUM** | Fix or explain: a real defect with limited blast radius, an accessibility failure on a main flow, a docs page the diff made stale, a missing test for new scoring logic. One reply clears it. | 🟡 Almost ready |
| **LOW** | Nit. At most five per review, in a collapsed block, never carried to the next round, never tracked as "not addressed". | none |

Rules that apply to every finding:

- If the reviewer isn't certain it's real, it isn't reported. A false alarm costs more than a missed nit.
- Every finding cites `file:line` from the context it was given, and names the rubric section that owns it. A finding with no owning section (PR description wording, commit hygiene) is at most one LOW nit, once per PR.
- "Not a bug but worth noting" isn't a finding.
- Pre-existing problems in code the PR didn't touch are reportable only at HIGH or CRITICAL, labelled "pre-existing".
- [`declined-patterns.md`](#files) lists finding classes Sarah has declined repeatedly. The reviewer drops anything it covers. Starts empty; an entry needs the same class declined on at least two PRs.

### Converging across rounds

**First review** (no stamp, or `review:full`, or a tier upgrade, or the stamped commit is no longer an ancestor of `HEAD` after a force-push): review everything in scope at the tier's bar. Exhaustive within the contract. No banner.

**Re-review** (a stamp exists and is an ancestor of `HEAD`):

1. Scope is `git diff <stamp>..HEAD`. The full PR diff is not sent again; for modified files, the current full file is.
2. The model receives the open findings from the ledger and returns a status for **every** one: ✅ fixed, ⚠️ not addressed, or ❓ can't tell from the delta. The workflow keeps any finding the model didn't answer as ⚠️ rather than letting it vanish.
3. Before the call, the workflow marks as 🤝 acknowledged any finding whose checkbox Sarah ticked in the sticky comment, or that a reply since the last round acknowledges with an `ack` line (for example "ack F3: intentional, the guard is in middleware"; as built, a plain mention doesn't count: D-016). Acknowledged findings aren't sent for re-checking.
4. New findings are allowed only (a) in the delta, at any severity within the nit budget, especially problems the fixes introduced, or (b) in unchanged code at HIGH or CRITICAL, labelled as missed earlier.
5. **Circuit-breaker:** from round 4 onward (**ShredStack judgment**; the work repo uses 6 for a team), new findings only for HIGH or CRITICAL in the delta. Everything else is status-only. `review:full` re-arms a complete pass.

**Banner** (re-reviews only), from the worst open finding:

- 🔴 **Changes needed — K to fix before merge.**
- 🟡 **Almost ready — M to fix or explain.**
- ✅ **Converged — ready to merge.** N optional nits.

### The ledger lives in the sticky comment

The sticky comment ends with a hidden state block that only the workflow reads and writes:

    <!-- shredstack-review-state
    {"v":1,"sha":"<head sha>","tier":"thorough","round":2,
     "findings":[{"id":"F1","sev":"HIGH","lens":"security","file":"src/app/api/x/route.ts","line":42,
                  "title":"…","status":"fixed","raised":1,"closed":2}, …]}
    -->

- The workflow only trusts a state block in a comment authored by `github-actions[bot]`.
- Ids are assigned by the workflow (`F1`, `F2`, …), never by the model, so they're stable across rounds and safe to reply to.
- The markdown above the state block is rendered by the workflow from the ledger. The model never writes the comment layout, so the format can't drift.
- Each open finding renders as a GitHub checkbox. Ticking it is how Sarah declines or acknowledges a finding without writing a reply.

Example of a rendered round-2 comment (synthetic):

    ## PR review · thorough

    🟡 **Almost ready — 1 to fix or explain.**

    ### Open
    - [ ] **F4 · MEDIUM · docs** `docs/example-feature/model.md:88`
      The doc says results expire after 90 days; `EXAMPLE_TTL_DAYS` now sets 60.
      **Fix:** name the constant instead of the number (docs rule 4).

    ### Closed this PR
    - ✅ F1 · HIGH · security: admin route lost its auth check (fixed in round 2)
    - 🤝 F2 · MEDIUM · ux: no empty state on the leaderboard (acknowledged)

    <details><summary>Nits (non-blocking) — 2</summary>
    …
    </details>

    ### Rounds
    - Round 2 · 2026-12-12 · `a1b2c3d` · delta 3 files · 0 new, 1 fixed · 1m 48s · $0.07
    - Round 1 · 2026-12-12 · `9f8e7d6` · full 41 files · 4 new · 2m 31s · $0.44

### Context: what each call sees

The fix for "it can't see the change" is deliberate context building, not a bigger cap.

- **Excluded everywhere** (generated or data, never reviewed by a model): `package-lock.json`, `drizzle/meta/**`, `tests/fixtures/**` (golden JSON), `public/**/*.json` and other data files the movement-library and analytics checks in CI already cover. Measured: excluding fixtures alone takes PR 52 from 438 KB to 147 KB of code plus 61 KB of docs.
- **Per file:** for an added file, the diff *is* the file. For a modified file, send the diff and the current full file, so "this guard is missing" can be checked against the whole file instead of the hunk.
- **Always:** `CLAUDE.md`, the lens's rubric file, the PR title and description (wrapped and marked as untrusted data, as today).
- **Docs lens extra:** the `README.md` and `decisions.md` of any `docs/<feature>/` whose code area changed, so "behaviour changed but the doc didn't" is checkable.
- **Budget, not truncation:** each lens has an input budget (start at about 150K tokens, **ShredStack judgment**). If a lens's files don't fit, they're included in priority order (API routes and schema first, then `src/lib`, then components, then the rest) and **the comment lists every file that wasn't reviewed.** Never a silent cut.
- **Prompt caching:** OpenAI caches a repeated prompt prefix automatically (1,024 tokens or more, no code needed). So each call puts the stable parts first, in a fixed order: the contract, the lens rubric and `CLAUDE.md`, then the PR-specific context. Pushes a few minutes apart then reuse the prefix. A small saving; not something the budget depends on.

### Models, cost and latency

Provider and models are decided in D-012. Prices are from [OpenAI's pricing page](https://developers.openai.com/api/docs/pricing), read 2026-12-11, per million input / cached input / output tokens:

- `gpt-6.2-sol`: $2.00 / $0.10 / $10.00. OpenAI's everyday coding model, the counterpart of Claude Sonnet.
- `gpt-6-luna`: $0.10 / $0.01 / $0.50. Its cheapest current model.
- `gpt-6.2-astra`: $8.00 / $0.40 / $40.00. The flagship, for comparison only.

Reasoning tokens are billed as output. Token counts are **estimates** (about 4 bytes per token) from the PR sizes measured above; Phase 2 replaces them with measured numbers, including reasoning tokens.

| Run | Model (D-012) | Input tokens | Est. cost | Est. wall-clock |
|---|---|---|---|---|
| Light, any size | `gpt-6-luna`, effort `low` | 5K–100K | under $0.02 | 30–60 s |
| Thorough first review, small PR (~10 files) | `gpt-6.2-sol`, effort `medium` | ~20K | ~$0.10 | 1–1.5 min |
| Thorough first review, large PR (~50 files) | `gpt-6.2-sol`, effort `medium` | ~100K–150K across 3 lenses | ~$0.40–0.55 | 2–3 min |
| Thorough re-review (delta) | `gpt-6.2-sol`, effort `medium` | ~10K–40K | ~$0.05–0.15 | 1–1.5 min |
| For comparison: thorough on `gpt-6.2-astra` | `gpt-6.2-astra` | same | about 4× | similar or slower |

**Model retirement.** OpenAI retires models on a published schedule: the GPT-5 family it replaces was shut down on 2026-12-11, per its [deprecations page](https://developers.openai.com/api/docs/deprecations). Each model id is one constant in the review package. A run against a retired model fails loudly, under [Failure behaviour](#failure-behaviour), and never posts a clean review. Check the deprecations page when a run fails with a model error.

**Monthly estimate.** 14 PRs and 15 review runs between 2026-11-11 and 2026-12-11 (from `gh pr list` and `gh run list`). Assuming half are thorough with two re-reviews each and half light: about **$4–8 a month**, and pennies for the light ones. Even every PR thorough stays near $10.

**Latency budget** (estimates, measured in Phase 2): checkout and `npm ci` of the review package ~20–30 s, context build ~5 s, three parallel lens calls ~60–120 s, refute pass (only with HIGH/CRITICAL) ~30–45 s, render and post ~5 s. `timeout-minutes: 8` is a runaway guard, not a target. If thorough runs regularly exceed 3 minutes, the levers are lower effort on the UX and docs lenses and a smaller per-lens budget, not fewer lenses.

**Cost guards:**

1. **A dedicated API key in its own OpenAI project with a monthly budget** (suggested $30). This is the ceiling, enforced by OpenAI rather than by this code. In Phase 1, confirm in the OpenAI dashboard whether the project budget blocks requests or only alerts. If it only alerts, the hard ceiling is prepaid credit with auto-recharge off.
2. Drafts, bots, forks and `review:skip` cost nothing.
3. Concurrency cancels a superseded run, so a burst of pushes is billed once.
4. Re-reviews send the delta, not the PR.
5. Per-lens input budget, so one huge PR can't become a huge bill.
6. Every run writes tokens and dollars to the job summary and the Rounds line, so cost is visible per PR.

### Security

- **No tools.** The model receives text and returns JSON. The worst a prompt injection in a diff or PR description can do is produce a misleading comment, which Sarah reads anyway. That's the main reason not to give it shell access.
- **`pull_request` trigger only**, never `pull_request_target` or `issue_comment`. Fork PRs get no secrets, so the workflow skips them up front with a clear note instead of failing on a missing key (the repo is public).
- **Least privilege:** `contents: read`, `pull-requests: write`, `issues: write` (PR conversation comments are issue comments). The API key is read only by the review step.
- **Untrusted text** (PR title, body, branch name, comment replies) is passed through environment variables or files, never interpolated into `run:` scripts.
- **What leaves the repo:** diffs, files and the PR text go to OpenAI's API. This repository is already public, so nothing in a PR is secret that isn't already a leak. The docs lens exists to catch that kind of leak.
- A PR that edits the review scripts is reviewed by its own edited scripts. Acceptable for a solo repo; say so in the README rather than build the work repo's self-edit check.

### Failure behaviour

- On an API error, an unknown or retired model, a refusal, an incomplete response (`max_output_tokens` hit) or invalid JSON, the run retries once. If that also fails, it updates the sticky comment's status line to "Review failed for `abc1234`: <reason>. Not reviewed." and fails the job. Never post a review that looks clean when it didn't run. A previous round's findings stay in the comment.
- `max_output_tokens` leaves room for reasoning as well as the findings. OpenAI suggests reserving about 25,000 tokens to start; Phase 2 tunes it. Lens output uses Structured Outputs on the Responses API (`text.format` with `type: "json_schema"`, `strict: true`). Strict mode needs every property in `required` and `additionalProperties: false`, so optional fields are nullable rather than omitted. [`src/lib/blog/ai.ts`](../../../src/lib/blog/ai.ts) already handles refusals and invalid JSON from the same SDK. Follow its pattern.
- The job's check is red only while a HIGH or CRITICAL is open or the run failed (D-008). It isn't a required check, so it informs and doesn't block.

## Files

    .github/workflows/claude_pr_review.yml   Rewritten and renamed to ai_pr_review.yml: guards, tier, scope, runs the review package, posts
      (as built, also: config.ts for every tunable constant, git.ts, github.ts, llm.ts, prompts.ts)
    .github/pr-review/
      package.json, package-lock.json        Own pinned openai SDK (same major as the app's) and tsx (D-012)
      review.ts                              Entry point; also runs locally with --pr N --dry-run
      context.ts                             Exclusions, per-lens file selection, byte budget, priority order
      tier.ts                                Label and auto-tier rules, high-risk paths
      ledger.ts                              Parse and write the state block, ids, checkbox and reply acks
      render.ts                              Ledger → sticky comment markdown
      schema.ts                              JSON schema for lens output (structured outputs)
      rubric/
        contract.md                          Severity, high-signal contract, re-review rules (shared by all lenses)
        correctness-security.md
        ux-content.md
        docs.md
        declined-patterns.md                 Starts empty
    tests/pr-review/                         Unit tests for tier, ledger, render, context (no API calls)
    claude_pr_instructions.md                Deleted; its content moves into rubric/

`npm test` already globs `tests/**/*.test.ts`, so the deterministic parts are tested with no extra setup. Nothing in `tests/pr-review` calls the API.

## Build phases

### Phase 1: the converging thorough reviewer

- [x] Review package: context, tier, ledger, render, schema; lens and refute calls with structured outputs. Also a `--plan` flag that prints what each call would see, with no API call.
- [x] Rubric files, written for this site (the table under [Lenses](#lenses-thorough-tier) is the outline).
- [x] Workflow rewrite with guards, labels, concurrency, cost summary, failure behaviour.
- [x] Create the four `review:*` labels (`gh label create`).
- [x] Unit tests for tier selection, ledger round-trips (including "model omitted a finding"), checkbox acks and rendering.
- [ ] New OpenAI API key in a budget-limited project, saved as the `OPENAI_API_KEY` repo secret (Sarah). Delete the `ANTHROPIC_API_KEY` repo secret after merge; no workflow reads it anymore.
- [x] Update [README.md](../README.md) "What runs today", and fold decisions from Proposed to Decided. How it works now is in [reviewer.md](../reviewer.md).

### Phase 2: calibrate on real PRs, without posting

`review.ts --pr <n> --dry-run` prints the comment and the cost instead of posting. Run it on 3 to 5 merged PRs (suggested: 52, 49, 45, 40, 46, which span 7 KB to 712 KB), then:

- [ ] Record measured cost and wall-clock per tier here and replace the estimates above.
- [ ] Read every HIGH and CRITICAL. A false one means tightening the contract or the rubric, not the model.
- [ ] Simulate a re-review: run on the PR's first commit, then on its merge head, and check that fixed findings close and nothing old reappears.
- [ ] Tune the auto-tier line threshold and the lens budget.

Estimated Phase 2 spend: under $10.

**First measurements** (2026-12-14, Phase 1 smoke test, `--dry-run` job summaries; two small PRs, not yet the suggested set):

| Run | Input tokens (cached) | Output (reasoning) | Wall-clock | Cost |
|---|---|---|---|---|
| PR 36, light (2 files) | 7,385 (0) | 944 (676) | 13 s | $0.001 |
| PR 46, thorough first review (2 files), with a refute pass | 55,359 (0) | 2,468 (1,270) | 27 s | $0.14 |
| PR 46, thorough re-review of the same code (status check only) | 52,383 (11,206) | 384 (33) | 6 s | $0.09 |

On the re-review, all six open findings came back ⚠️ not addressed with a line of evidence each, and no new findings. The PR 46 first review raised one HIGH (upheld by the refute pass), five MEDIUM and one nit. `--plan` sizes for larger PRs: PR 52 about 260K input tokens across the three lenses, PR 59 about 390K with 15 files over the correctness budget.

### Phase 3: only if the evidence asks for it

- **A stronger setting for one lens** (D-012): if Phase 2 shows the correctness lens missing real issues, try effort `high` on `gpt-6.2-sol` first, then `gpt-6.2-astra` (about 4× the price), on the same PRs. Move that lens only if the stronger setting finds what the default missed.
- **Read-only tool access for the correctness lens** (a capped Read/Grep loop of a few turns), only if Phase 2 shows false findings caused by code the context didn't include.
- **Deterministic checks in CI instead of the model**, for anything the reviewer flags repeatedly that a script could catch (for example broken relative links in `docs/`). Cheaper, faster and never wrong.
- **`declined-patterns.md` entries**, once a class has been declined on two PRs.

## Testing (when built)

- [ ] `npm test` passes, including `tests/pr-review`.
- [ ] Draft PR: no run. Mark ready: one thorough or light run, per the auto rules.
- [ ] Add `review:skip`, `review:light`, `review:thorough`, `review:full` in turn: each behaves as the table says; `review:full` removes itself.
- [ ] Push a fix for one finding: the next round is delta-scoped, the finding shows ✅, no old finding reappears, the Rounds line shows cost and duration.
- [ ] Tick a finding's checkbox, push: it shows 🤝 and isn't re-checked.
- [ ] Force-push a rebase: the run falls back to a full review and says why.
- [ ] Set a model constant to an unknown id on a test branch: the run fails with a model error, says "not reviewed", and the check is red.
- [ ] Unset the API key on a test branch: the sticky comment says "not reviewed" and the check is red.
- [ ] Docs-only PR: reviewed (light) instead of skipped.
