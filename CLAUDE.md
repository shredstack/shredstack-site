# ShredStack Site

## Project Directory Structure

- **`src/`** — Application source code (Next.js app, components, lib, db)
- **`docs/`** — **Living docs (committed): the source of truth** for how a feature works, why, and what's planned. See "Living docs" below.
- **`scripts/`** — Utility scripts (Python, shell) committed to the repo. Put reusable data processing, migration helpers, and dev tools here.
- **`test_data/`** — Test/sample data files (CSV exports, fixtures). **Gitignored** — never commit real user data. Full PushPress exports and sample subsets live here.
- **`claude_instructions/`** — **Gitignored local scratch**: rough drafts, screenshots, raw notes. Older features' specs still live here until they move to `docs/`. Nothing in it is authoritative once a `docs/` page exists for that feature.
- **`drizzle/`** — Generated SQL migration files (committed to git, but don't edit manually).

### Where to put things

| What | Where |
|------|-------|
| Decided design, decisions, build plans for a feature | `docs/<feature>/` (committed) |
| Rough drafts, screenshots, scratch notes | `claude_instructions/` (gitignored) |
| Python/shell utility scripts | `scripts/` |
| CSV exports, test fixtures, sample data | `test_data/` (gitignored) |
| Application code | `src/` |
| SQL migrations | `drizzle/` (auto-generated) |

## Living docs

Docs are as important as code: they're checked in, reviewed, and changed **in the same change as the code they describe**. Full rules: `docs/README.md`.

- **Before working on a feature that has a `docs/<feature>/` folder, read its `README.md`.** Then read the topic docs and `decisions.md` entries your change touches. "How Fit Are You?" (`/tools/fitness-test`, the movement library, reference data, the PushPress import) lives in `docs/how-fit-are-you/`. The automated PR review (`.github/workflows/ai_pr_review.yml`, `.github/pr-review/`) lives in `docs/pr-review/`. The `/3d-printing` page, which reads its toys live from the `toy-stack` repo, is in `docs/3d-printing.md`. The `/games` page, which reads its games live from Game Stack (the `game-stack` repo), is in `docs/games.md`. Partners (`/partners`, `/go`, the disclosure) are in `docs/partners.md`.
- **When a change alters behavior, update the topic doc in the same change.** When a decision is made or reversed (by Sarah, or proposed by you), add a numbered entry to `decisions.md`. Never rewrite an old entry; supersede it.
- **New feature work starts as a plan** in `docs/<feature>/plans/` with a status line. Open questions go in `decisions.md` as *Proposed*. When the work is done, fold what's now true into the topic docs and mark the plan `Done`.
- **Don't copy constants out of code into docs.** Name the constant and its file. Label every number as sourced (with a link) or "ShredStack judgment".
- **The repo is public.** Docs never include real user data, Sarah's own training data, secrets, env values or database branch and endpoint ids. Use synthetic examples.
- **Keep links working.** When a doc moves, update every reference (`grep -rn "old/path" src tests scripts docs CLAUDE.md`). A test reads `docs/how-fit-are-you/import-endpoint-contract.md`.
- **In commit and PR messages,** list the docs changed alongside the code.

## Commit and PR Messages

When work is finished and ready to commit or open as a PR, end the reply with copy-paste-ready messages:

- **Always:** a commit title and commit message. Include them even when Claude made the commit itself (show the message it used).
- **When the branch is ready for a PR:** also a PR title and PR description.

Format them so they paste cleanly into git and GitHub:

- Put each piece in its **own fenced code block**: title separate from body. This copies the raw text and Markdown, not the rendered chat formatting, which loses headings, bullets and backticks.
  - Commit title and message: ` ```text ` blocks.
  - PR title: a ` ```text ` block. PR description: a ` ```markdown ` block.
  - If the content itself contains ` ``` ` fences, wrap it in four backticks (` ```` `) instead.
- Commit message: an imperative title of about 72 characters or fewer, a blank line, then a body wrapped at about 72 columns that says what changed and why. No AI attribution trailer (see the global style rules).
- PR description: GitHub Markdown written for reviewers, using whichever of **Summary**, **Changes**, **Testing** and **After merge** (manual steps) apply.

## Database Migrations

This project uses [Drizzle ORM](https://orm.drizzle.team/) with Neon PostgreSQL for database management.

### How It Works

- **`src/db/schema.ts`** — The source of truth. Define all tables here using Drizzle's TypeScript API. This file is used by your application code (queries, inserts) and by Drizzle Kit to generate migrations.

- **`drizzle/`** — Generated SQL migration files. When you run `db:generate`, Drizzle reads your schema and creates SQL files here. These get applied to your database and should be committed to git.

You only edit `src/db/schema.ts`. The `drizzle/` folder is generated output.

### Available Commands

```bash
npm run db:generate   # Generate migration files from schema changes
npm run db:migrate    # Run pending migrations against the database
npm run db:push       # Push schema directly (dev only, skips migration files)
npm run db:studio     # Open Drizzle Studio GUI to browse/edit data
```

### Development Workflow

1. **Make schema changes** in `src/db/schema.ts`

2. **Generate a migration**:
   ```bash
   npm run db:generate -- --name describe-your-change
   ```
   This creates a new SQL file in `drizzle/` folder.

3. **Review the generated SQL** in `drizzle/XXXX_describe-your-change.sql`

4. **Apply the migration**:
   ```bash
   npm run db:migrate
   ```

**Quick iteration (dev only)**: Use `npm run db:push` to push schema changes directly without generating migration files. Useful for rapid prototyping, but doesn't create a migration history.

### Production Workflow

1. **Never use `db:push` in production** - always use migrations

2. **Generate migration locally**:
   ```bash
   npm run db:generate -- --name add-user-preferences
   ```

3. **Commit the migration file** to git along with your schema changes

4. **Migrations run automatically on Vercel deploy** via the `vercel-build` script:
   ```bash
   drizzle-kit migrate && next build
   ```

   Make sure `NEON_DATABASE_URL` is set in Vercel environment variables.

### Viewing Data

Run Drizzle Studio to browse your database:
```bash
npm run db:studio
```
Opens a web UI at `https://local.drizzle.studio`

### Migration Files

All migrations live in the `drizzle/` directory:
- `0000_init.sql` - Initial schema (blog_posts, contact_messages)
- `meta/` - Drizzle metadata (don't edit manually)

### Tips

- Always review generated SQL before running migrations
- Back up production data before running destructive migrations
- Test migrations on a staging database first when possible

## Data Analysis Guidelines

When analyzing user data (CSV exports, database records, etc.), ground all claims in the actual source data. Inferences are welcome — but they must be supported by evidence in the data (e.g., a workout on 11/29 with benchmark "Girls" names can reasonably be called "Thanksgiving With The Girls" since it's the day after Thanksgiving). Never fabricate names, labels, or metadata that contradict the data or have no basis in it. If a field is empty or ambiguous, say so explicitly and explain the reasoning behind any inference.
