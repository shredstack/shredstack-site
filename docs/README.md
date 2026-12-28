# ShredStack docs

These docs are the source of truth for how a feature works and why. They're checked in and reviewed like code, and they change in the **same pull request** as the code they describe.

`claude_instructions/` (gitignored) is for local scratch only: drafts, screenshots, raw notes. Once a design or decision is agreed, it moves here.

## Features with living docs

| Feature | Start here |
|---|---|
| "How Fit Are You?" (`/tools/fitness-test`) and the CrossFit movement library | [how-fit-are-you/README.md](how-fit-are-you/README.md) |
| Automated PR review (`.github/workflows/ai_pr_review.yml`, `.github/pr-review/`) | [pr-review/README.md](pr-review/README.md) |
| Games (`/games`), read live from Game Stack (`games.shredstack.net`) | [games.md](games.md) |
| 3D-printable toys (`/3d-printing`), read live from the `toy-stack` repo | [3d-printing.md](3d-printing.md) |
| Partners ("Brands I Support", `/partners`), paid and unpaid, and the disclosure | [partners.md](partners.md) |

Other site features still have their specs in `claude_instructions/` and move here as they're worked on.

## How a feature's docs are organized

    docs/<feature>/
      README.md        Start here: what it is, status by phase, map of docs and code, glossary
      decisions.md     Numbered decision log (newest at the bottom). Never rewritten, only superseded
      <topic>.md       One file per area (model, data, UI…). Describes what is true now
      research.md      Evidence behind the decisions, with citations (optional)
      plans/           Build plans for work that isn't finished yet

A small feature can be a single `docs/<feature>.md`. Give it a folder once it needs more than one file.

## Rules

1. **Topic docs describe the current state.** Write what is built, plus what is decided but not built yet, marked **Planned**. Proposals waiting for a decision are marked **Proposed** and link to the open question. Don't leave plans written in the past tense or history that's no longer true in a topic doc. That belongs in `decisions.md`.
2. **Every decision gets a `decisions.md` entry:** id, date, decision, why, status (`Decided`, `Proposed`, `Superseded by D-0xx`) and where it's applied. Changing your mind means a new entry that supersedes the old one; the old entry stays.
3. **Plans are temporary.** A plan in `plans/` carries a status line (`Draft`, `Waiting for decisions`, `Approved`, `In progress`, `Done`). When the work merges, fold what's now true into the topic docs and mark the plan `Done`. The plan stays as a record of how the work was built, not as a spec.
4. **Don't copy constants out of code.** Name the constant and link the file that holds it (for example `HALF_LIFE_DAYS_SKILLS` in `src/lib/fitness-profile/score/config.ts`). Repeating a number is fine only when the code doesn't exist yet (a plan or a Planned section), or when a test checks that the doc matches the code (like the import contract).
5. **Label judgment.** Every number is either sourced (link it) or marked **ShredStack judgment**. Never present an invented standard as official.
6. **This repository is public.** Docs never contain real users' data, the owner's own training data, secrets, environment values, database branch or endpoint ids, or anything a member typed. Examples are synthetic.
7. **Ground claims in data.** A number in a doc comes from a committed file, a script in `scripts/` (say which one), or a cited source. If it's an estimate, say so.

## Pull request checklist

- [ ] Behavior changed: the topic doc says so (and the Planned or Proposed marker came off if it shipped).
- [ ] A decision was made or reversed: `decisions.md` has the entry.
- [ ] A plan finished: its status is `Done` and the topic docs absorbed it.
- [ ] Links to moved files are updated (`grep -rn "old/path" src tests scripts docs`).
