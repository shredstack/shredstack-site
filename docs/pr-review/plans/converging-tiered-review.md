# Plan: a converging, tiered Claude PR review

**Status:** Waiting for decisions. Open questions are *Proposed* entries D-001 to D-010 in [decisions.md](../decisions.md); the model choice is decided (D-011: Sonnet 5.5 for thorough). Nothing here is built yet; the reviewer that runs today is described in [README.md](../README.md#what-runs-today).

## Goal

Replace the current one-shot reviewer with one that:

1. **Actually reads the change.** Code, docs, copy and UX, not just the first 80 KB of the diff.
2. **Holds a "best in class for a personal site" bar** for code quality, security, documentation, user experience and content.
3. **Converges.** One thorough first pass, then later pushes are checked only for what changed. Findings that were fixed or declined never come back, and the review ends in "ready" rather than a fresh list of issues every round.
4. **Stays cheap and quick.** Target: under 3 minutes wall-clock per run and roughly $5 to $20 a month at the current PR rate (estimates below).
5. **Is configurable per pull request.** Skip, light or thorough, picked automatically and overridable with one label.

## Why the current review says "Merge it" in 15 seconds

Measured on 2026-12-11 from the last ten merged PRs and the last ten review runs:

| Cause | Evidence |
|---|---|
| **It sees a small, unrepresentative slice of the PR.** `MAX_DIFF_BYTES` is 80 KB. Recent PRs are 300 to 950 KB of diff after the lockfile and `drizzle/meta` are excluded. | PR 52: 438 KB (18% seen). PR 49: 712 KB (11% seen). PR 48: 955 KB (8% seen). |
| **The slice it sees is mostly docs.** `git diff` sorts files by path, so `.github/`, `CLAUDE.md`, `docs/` and `drizzle/` fill the budget before `src/` begins. | PR 49 and PR 50: **no file under `src/` was in the visible 80 KB.** PR 52: four `src/app` files, none of `src/lib`. |
| **It can't check anything it can't see.** It's one API call with the diff text only: no full files, no callers, no docs it didn't change. | [`.github/workflows/claude_pr_review.yml`](../../../.github/workflows/claude_pr_review.yml) |
| **It's told to approve.** System prompt: "Default to approving." Instructions: "Default to 'merge it.'", "Never flag … missing tests", 250-word limit. | [`claude_pr_instructions.md`](../../../claude_pr_instructions.md) |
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
             ──► light:    1 call (all lenses, Haiku)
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
3. Before the call, the workflow marks as 🤝 acknowledged any finding whose checkbox Sarah ticked in the sticky comment, or that a reply since the last round mentions by id (for example "F3: intentional, the guard is in middleware"). Acknowledged findings aren't sent for re-checking.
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

    ## Claude PR review · thorough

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
- **Prompt caching:** the rubric and `CLAUDE.md` go first and are marked cacheable, so pushes a few minutes apart reuse them. A small saving; not something the budget depends on.

### Models, cost and latency

Prices from Anthropic's model table as of 2026-11-03 (Opus 5.5 $4 / $20 per million input / output tokens, Sonnet 5.5 $2 / $10, Haiku 5.5 $0.10 / $0.50). Token counts are **estimates** (about 4 bytes per token) from the PR sizes measured above; Phase 2 replaces them with measured numbers.

| Run | Model (D-011) | Input tokens | Est. cost | Est. wall-clock |
|---|---|---|---|---|
| Light, any size | Haiku 5.5, effort `low` | 5K–100K | under $0.02 | 30–60 s |
| Thorough first review, small PR (~10 files) | Sonnet 5.5, effort `medium` | ~20K | ~$0.10 | 1–1.5 min |
| Thorough first review, large PR (~50 files) | Sonnet 5.5, effort `medium` | ~100K–150K across 3 lenses | ~$0.40–0.55 | 2–3 min |
| Thorough re-review (delta) | Sonnet 5.5, effort `medium` | ~10K–40K | ~$0.05–0.15 | 1–1.5 min |
| For comparison: thorough on Opus 5.5 | Opus 5.5 | same | about double | similar or slower |

**Monthly estimate.** 14 PRs and 15 review runs between 2026-11-11 and 2026-12-11 (from `gh pr list` and `gh run list`). Assuming half are thorough with two re-reviews each and half light: about **$4–8 a month**, and pennies for the light ones. Even every PR thorough stays near $10.

**Latency budget** (estimates, measured in Phase 2): checkout and `npm ci` of the review package ~20–30 s, context build ~5 s, three parallel lens calls ~60–120 s, refute pass (only with HIGH/CRITICAL) ~30–45 s, render and post ~5 s. `timeout-minutes: 8` is a runaway guard, not a target. If thorough runs regularly exceed 3 minutes, the levers are lower effort on the UX and docs lenses and a smaller per-lens budget, not fewer lenses.

**Cost guards:**

1. **A dedicated API key in its own Anthropic Console workspace with a monthly spend limit** (suggested $30). The hard ceiling, enforced by Anthropic rather than by this code.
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
- A PR that edits the review scripts is reviewed by its own edited scripts. Acceptable for a solo repo; say so in the README rather than build the work repo's self-edit check.

### Failure behaviour

- API error, refusal, or invalid JSON: retry once, then update the sticky comment's status line to "Review failed for `abc1234`: <reason>. Not reviewed." and fail the job. Never post a review that looks clean when it didn't run. A previous round's findings stay in the comment.
- Sonnet 5.5 calls send the server-side refusal fallback (`fallbacks: "default"`), so a safety-classifier false positive on, say, auth code falls back instead of failing.
- The job's check is red only while a HIGH or CRITICAL is open or the run failed (D-008). It isn't a required check, so it informs and doesn't block.

## Files

    .github/workflows/claude_pr_review.yml   Rewritten: guards, tier, scope, runs the review package, posts
    .github/pr-review/
      package.json, package-lock.json        Own pinned @anthropic-ai/sdk and tsx (D-009)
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

- [ ] Review package: context, tier, ledger, render, schema; lens and refute calls with structured outputs.
- [ ] Rubric files, written for this site (the table under [Lenses](#lenses-thorough-tier) is the outline).
- [ ] Workflow rewrite with guards, labels, concurrency, cost summary, failure behaviour.
- [ ] Create the four `review:*` labels (`gh label create`).
- [ ] Unit tests for tier selection, ledger round-trips (including "model omitted a finding"), checkbox acks and rendering.
- [ ] New API key in a spend-limited workspace; replace the `ANTHROPIC_API_KEY` repo secret.
- [ ] Update [README.md](../README.md) "What runs today", and fold decisions from Proposed to Decided.

### Phase 2: calibrate on real PRs, without posting

`review.ts --pr <n> --dry-run` prints the comment and the cost instead of posting. Run it on 3 to 5 merged PRs (suggested: 52, 49, 45, 40, 46, which span 7 KB to 712 KB), then:

- [ ] Record measured cost and wall-clock per tier here and replace the estimates above.
- [ ] Read every HIGH and CRITICAL. A false one means tightening the contract or the rubric, not the model.
- [ ] Simulate a re-review: run on the PR's first commit, then on its merge head, and check that fixed findings close and nothing old reappears.
- [ ] Tune the auto-tier line threshold and the lens budget.

Estimated Phase 2 spend: under $10.

### Phase 3: only if the evidence asks for it

- **Opus for one lens** (D-011): if Phase 2 shows the correctness lens missing real issues, run Opus 5.5 on the same PRs and move that lens only if it finds what Sonnet missed.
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
- [ ] Unset the API key on a test branch: the sticky comment says "not reviewed" and the check is red.
- [ ] Docs-only PR: reviewed (light) instead of skipped.
