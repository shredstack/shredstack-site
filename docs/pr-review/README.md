# Automated PR review

Each eligible pull request (not a draft, not opened by a bot, not from a fork, not labelled `review:skip`, with something reviewable) gets an automated AI review. It's posted as one PR comment that is edited in place. The first review is a light or thorough pass over the whole PR, depending on its size and risk. Later pushes are normally checked only for what changed, and the review converges on "ready to merge" instead of producing a fresh list every round. A few cases get a full pass again (a raised tier, a rebase, `review:full`); see [reviewer.md](reviewer.md#converging-across-rounds). It's advisory: it isn't a required check.

## Status

| Piece | Status |
|---|---|
| Phase 1: converging, tiered reviewer on OpenAI | **Built** (2026-12-14): [reviewer.md](reviewer.md). Needs the `OPENAI_API_KEY` repo secret before it can run (see [Setup](#setup)). |
| Phase 2: calibrate on real PRs with `--dry-run` | **Planned**: [plan, Phase 2](plans/converging-tiered-review.md#phase-2-calibrate-on-real-prs-without-posting). Cost and latency figures are estimates until then. |
| Phase 3: only if Phase 2 asks for it | **Planned**: [plan, Phase 3](plans/converging-tiered-review.md#phase-3-only-if-the-evidence-asks-for-it) |
| One-shot Claude reviewer (`claude_pr_review.yml`, `claude_pr_instructions.md`) | **Removed**, replaced by the above (D-001) |

## What runs today

- **Workflow:** [`.github/workflows/ai_pr_review.yml`](../../.github/workflows/ai_pr_review.yml). It runs on `opened`, `synchronize`, `reopened`, `ready_for_review` and on adding a `review:*` label. Drafts, bots and forks are skipped. A newer push cancels an in-flight run.
- **Code:** [`.github/pr-review/`](../../.github/pr-review/), a small TypeScript package with its own pinned `openai` SDK. It calls OpenAI's Responses API with Structured Outputs. The model has no tools.
- **Tiers:** light (one call) or thorough (up to three lenses, plus a refute pass when a new HIGH or CRITICAL finding needs checking, or one a lens kept open needs re-checking against its original failure). Each tier's model is `MODELS` in [`config.ts`](../../.github/pr-review/config.ts). Picked automatically and overridden with a `review:skip`, `review:light`, `review:thorough` or `review:full` label.
- **How to read and steer it:** [reviewer.md](reviewer.md).

## Setup

One-time steps that live outside the code:

1. Create an OpenAI project for this reviewer, with a monthly budget (suggested $30, D-012). Check in the dashboard whether the budget blocks requests or only alerts. If it only alerts, use prepaid credit with auto-recharge off as the hard ceiling.
2. Create an API key in that project. Save it as the `OPENAI_API_KEY` repository secret (Settings → Secrets and variables → Actions).
3. The four `review:*` labels exist on the repo. If they're ever missing, recreate them with `gh label create review:skip` (and so on).
4. After this is merged, delete the `ANTHROPIC_API_KEY` repository secret. No workflow reads it anymore. The app's own Anthropic key lives in Vercel, not in repo secrets.

## Map

| File | What it holds |
|---|---|
| [reviewer.md](reviewer.md) | How the reviewer works: tiers, labels, lenses, convergence, the comment, cost, failure, local runs |
| [decisions.md](decisions.md) | Numbered decisions about the reviewer |
| [plans/converging-tiered-review.md](plans/converging-tiered-review.md) | The build plan: diagnosis of the old reviewer, design, cost estimates, phases |

## Glossary

- **Stamp:** the last commit the reviewer reviewed successfully. Re-reviews diff from it.
- **Ledger:** the list of findings and their statuses, kept as JSON at the end of the sticky comment.
- **Lens:** one focused review call (correctness and security, UX and content, docs).
- **Delta:** the PR's own files that changed since the stamp.
- **Circuit-breaker:** the round from which re-reviews only report statuses and new HIGH or CRITICAL findings.
