# Automated PR review

Every non-draft pull request gets an automated AI review posted as a PR comment. It's advisory: it isn't a required check.

## Status

| Piece | Status |
|---|---|
| One-shot Claude reviewer (below) | **Built**, runs today |
| Converging, tiered reviewer on OpenAI | **Proposed**: [plans/converging-tiered-review.md](plans/converging-tiered-review.md), decisions in [decisions.md](decisions.md). D-012 is decided: OpenAI, with `gpt-6.2-sol` for thorough reviews and `gpt-6-luna` for light ones. D-001 to D-008 are still open. |

## What runs today

- **Workflow:** [`.github/workflows/claude_pr_review.yml`](../../.github/workflows/claude_pr_review.yml), on `opened`, `synchronize`, `reopened` and `ready_for_review`. Drafts are skipped, and a newer push cancels an in-flight run.
- **Instructions:** [`claude_pr_instructions.md`](../../claude_pr_instructions.md) plus `CLAUDE.md`.
- **How it works:** one Messages API call to the model in `CLAUDE_MODEL` with the PR diff, capped at `MAX_DIFF_BYTES`. The lockfiles and `drizzle/meta` are excluded. PRs that change only Markdown, JSON or images are not reviewed. The result replaces a single comment on each push.
- **Known limits:** the diff cap means large PRs are mostly unreviewed, and each run has no memory of the last one. Both are measured in the plan's [diagnosis](plans/converging-tiered-review.md#why-the-current-review-says-merge-it-in-15-seconds).

## Map

| File | What it holds |
|---|---|
| [decisions.md](decisions.md) | Numbered decisions about the reviewer |
| [plans/converging-tiered-review.md](plans/converging-tiered-review.md) | Plan: tiers, labels, lenses, convergence, cost and latency |
