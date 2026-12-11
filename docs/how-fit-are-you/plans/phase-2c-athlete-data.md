# Plan: Phase 2c, anonymous athlete data and manual entry

**Status:** Done (2026-12-10). D-055 to D-058, D-067 and D-068 are Decided (approved by Sarah, 2026-12-10); details settled while building are Proposed (D-069 to D-084). What's true now lives in [data-and-privacy.md](../data-and-privacy.md), [product.md](../product.md) and [scoring-model.md](../scoring-model.md#self-reported-evidence); this plan is the record of how it was built.

The current state and principles are in [data-and-privacy.md](../data-and-privacy.md). This plan covers how to get from today's two inconsistent consent models (v1 opt-out, import opt-in) and per-path ids to one anonymous athlete, saved from every path.

## Goal

Sarah, 2026-12-10:
- Save everything athletes enter except PII (name, email), keyed to an auto-generated anonymous id per browser, so it feeds analytics and ShredStack's own population data.
- Sex and bodyweight alone are worth saving too.
- Accounts come later and are the only way a name or email is ever stored.
- Every flow (test week, import, manual entry, the questionnaire) must fit without new tables or rewritten code per flow.

## Decisions needed first

| # | Question | Recommendation |
|---|---|---|
| D-055 | Consent: (A) save by default with an opt-out; (B) a required yes/no before the first save; (C) an unticked checkbox | **B**, for v1 too. A is what was asked for, but Washington's and Nevada's consumer-health-data laws require opt-in before collection (research.md §7). B still gets a deliberate answer from everyone. Have a privacy lawyer confirm. |
| D-056 | One id per browser, every path saves to the same tables; health markers get separate consent; nothing from under-13s | Yes |
| D-057 | Months, not days, for stored dates | Yes |
| D-058 | Manual entry is built here, as the questionnaire's edit table | Yes |
| D-067 | Exact bodyweight, or a 10-lb band? | Exact (Sarah asked for it, and v1 already stores it). Bands are derived when aggregating. |
| D-068 | Retention for inactive ids | Delete after 36 months with no activity (the job is deferred) |
| new | Order: 2c before 2b? | Either works; they're independent. Do 2c first if collecting data sooner matters more than showing percentiles sooner. |

## Design

### In the browser

**`ft.athlete.v1`:**

    {
      version: 1,
      athlete_id,                    // v1's anonId when present, else a new random UUID; written back to v1's state
      about: { sex, age_group, age?, bodyweight?, units, is_13_or_older?,
               persona?, training_days?, training_age? },   // last three from the questionnaire
      consent: { save: "yes" | "no" | null, version, decided_at },
      updated_at
    }

**`ft.selfReport.v1`:** manual entries now, questionnaire answers later.

    {
      version: 1,
      lifts:      [{ id, lift, reps, load, unit, month, max_effort: boolean }],
      benchmarks: [{ id, slug, division: "rx"|"scaled", score, month }],
      levels:     [{ slug, step_id, rx_frequency?: "sometimes"|"most", month }],
      answers:    {},              // questionnaire item id → answer (Phase Q)
      updated_at
    }

**Migration of existing local data:** on first load, the import store's `athlete` block moves into `about`, and its `contribution_id` is retired (the server copy is re-saved under `athlete_id`).

### On the server

The migration is applied to the dev branch only during development; production runs migrations on deploy.

**`fitness_athletes`:**

| Column | Type / notes |
|---|---|
| `athlete_id` | uuid, primary key |
| `sex`, `age_group`, `age` | `age` is an integer, nullable |
| `bodyweight_lb` | nullable |
| `units` | |
| `persona`, `training_days`, `training_age` | nullable |
| `consent_version`, `consented_at` | |
| `user_id` | nullable, FK to `crossfit_users`, for accounts later |
| `created_at`, `updated_at`, `last_active_at` | |

**`fitness_athlete_sources`:** one row per athlete per path.

| Column | Type / notes |
|---|---|
| `id` | |
| `athlete_id` | FK, cascade |
| `kind` | `test_week` \| `import` \| `manual` \| `questionnaire` |
| `generator`, `schema_version`, `model_version`, `library_version` | |
| `window_start`, `window_end` | months |
| `created_at`, `updated_at` | |

Unique on (`athlete_id`, `kind`). A save replaces that source's evidence.

**`fitness_athlete_evidence`:** the athlete's inputs, not scorer outputs, so a future model can re-score them.

| Column | Type / notes |
|---|---|
| `id` | |
| `source_id` | FK, cascade |
| `athlete_id` | |
| `kind` | `lift_set` \| `benchmark` \| `movement_exposure` \| `movement_level` \| `open_score` \| `answer` \| `micro_test` |
| `key` | lift, benchmark or movement slug, Open id, or item id |
| `step_id` | nullable |
| `value`, `unit`, `reps`, `division`, `month` | `value` is double |
| `confidence` | |
| `provenance` | `logged` \| `self_report` \| `tested_now` |
| `quality` | nullable |
| `flags` | jsonb: a closed set of booleans such as `made`, `gym_modified`, `heavy_rx`, `max_effort`. **Never text.** |

**Indexes:** (`kind`, `key`), (`athlete_id`).

**Existing contribution tables:**
- Copy any rows into the new tables (each `contribution_id` becomes its own athlete).
- Switch the code over.
- Drop the old tables in a **later** migration, after production is verified.
- Back up production before the drop.

**v1 test week:**
- Its tables and percentile engine stay. They work, and rewriting them buys nothing yet.
- Its `anon_id` *is* the `athlete_id`, so the data joins.
- Its consent box changes to the D-055 model.
- Mirroring test-week results into `fitness_athlete_evidence` (kind `test_week_result`) can come later, if analytics need one table.

### Endpoints

Thin routes over pure, dependency-injected handlers, as in Phase 3:

| Request | Body | Does |
|---|---|---|
| `POST /api/fitness-profile/athlete` | `{ athlete_id, about, consent }` | upserts `fitness_athletes`; rejected unless consent is `yes` |
| `POST /api/fitness-profile/athlete/source` | `{ athlete_id, kind, versions, window, evidence[] }` | replaces that source's evidence |
| `DELETE /api/fitness-profile/athlete` | `{ athlete_id }` | deletes the athlete, every source and its evidence, plus v1 rows with that `anon_id` |

Ids go in the body, never the URL, so they stay out of logs.

**Validation and limits:**
- Strict zod; known slugs and step ids (library); plausibility bounds (v1's `HARD_LIMITS`, the contribution `PLAUSIBLE` table).
- At most 2,000 evidence rows.
- An in-memory IP speed bump. **No IP is stored.**
- Anyone holding the random id can write and delete, like v1 today.

### Screens

- **Consent card,** shown the first time anything would be saved, on any path:
  - **What's kept:** "your answers and results, without your name or email".
  - **Why:** "to build fairer comparisons for everyone".
  - **What isn't kept:** comments, dates (months only), anything identifying.
  - **"Delete any time"**, and a link to the policy.
  - Under D-055 B, two equal buttons and nothing pre-selected. Under A, the notice with a toggle that's on. If the age group is u18, it asks "Are you 13 or older?" first.
- **Data & confidence** on every results page: "Saving: on/off · Delete my data".
- **Manual entry** (`/tools/fitness-test/manual`): as in [product.md](../product.md#manual-entry-enter-or-edit-your-numbers).
  - The results page links to it ("Add or edit entries").
  - Each "Not enough evidence" movement card deep-links to its picker (`#movement-<slug>`).
- **Consumer Health Data Privacy Policy** page, linked from the site footer, next to `/disclosure`.

### Scoring of self-reports

As in [scoring-model.md § Self-reported evidence](../scoring-model.md#self-reported-evidence):
- Self-reported lifts and benchmarks become ordinary entries in an **in-memory** profile, with a provenance map alongside, so the contract doesn't change.
- A self-reported level becomes a `LadderMovementResult` with `currentBy: "self_report"`. This is a new, additive value in Half 1's types; Half 1's own scoring of imported data doesn't change.

## Build order

Run `npm test`, `npx tsc --noEmit` and `npm run lint` after each step.

1. Pure modules: athlete store schema, self-report schema, evidence builder (from an import, a manual store or v1 state), consent model. Tests.
2. Migration (`npm run db:generate -- --name add-fitness-athletes`). Review the SQL, then apply it to the **dev branch only**.
3. Handlers and routes, with handler tests (in-memory store, fake clock).
4. Browser wiring: the shared athlete id with v1, the consent card, the save after scoring, delete.
5. Manual entry page and self-report scoring; both stores render on the results page.
6. The privacy policy page; the methodology `#privacy` copy; the connector FAQ if anything it says changes.
7. Browser checks: each path saves once after consent, "No" sends nothing, delete clears everything, and the u18 gate works. Desktop and mobile.
8. Fold into the docs and mark this plan Done.

## Before merging

- Back up production. Migrations run on deploy (`vercel-build`).
- Sarah confirms the consent copy and the policy page, ideally after a lawyer's review.
- Check that no third-party script loads on tool pages.

## How it went

- **Order.** Every build step ran in order, with `npm test`, `npx tsc --noEmit` and `npm run lint` after each: tests went from 208 to 235 passing, tsc stayed clean, and lint stayed at its 37 pre-existing warnings (none new).
- **Goldens.** Regenerated before step 1 and again after the self-report work: the Half 1 and population goldens are byte-identical. `MODEL_VERSION` moved to `2.0.0-alpha.3` (D-076); its assertion is the only edit to an existing test.
- **Migration.** `0023_add-fitness-athletes` (generated; the two foreign keys are named explicitly because the generated names exceed Postgres's 63-character limit) and `0024_copy-fitness-contributions` (a drizzle custom migration, D-072). Both are additive. The copy was tested on a local Postgres 15: run twice, a deleted athlete stays deleted. Applied to the **dev branch only** after confirming `.env.local` targets it; dev had 0 contributions, so nothing was copied there.
- **Ids and consent.** One id per browser: v1's `anonId`, else the import's old id, else new (D-069). Everyone is asked again, including earlier sharers (D-070).
- **Not in the plan, added:** the analytics script is kept off tool pages (the docs and the code disagreed, D-077). The old contributions route keeps DELETE until the drop migration (D-082). A source with no evidence removes itself (D-074), so the plan's three endpoints were enough.
- **Browser checks (step 7)** ran in headless Chrome over the DevTools protocol, at 1280 px and 375 px, against the dev server on the dev branch:
  - each path (test week, import, manual) showed the card once and saved once after "Yes", with rows checked by read-only queries;
  - "No" sent nothing to `/api/fitness-profile/athlete*` on any path;
  - delete cleared the athlete, its sources, its evidence and the matching v1 rows;
  - the u18 question appeared, and "No" stored nothing;
  - the local migration worked;
  - manual entries showed "You told us", "Add or edit entries" and the "Not enough evidence" deep link worked;
  - the v1 page's DOM differed from `main`'s only in the intended places (the consent wording and card, the saving line, the manual-entry link and the privacy FAQ).
  The synthetic rows were then deleted through the app's own endpoint.
- **Afterwards (Phase 2d):** the drop migration (`0025`, D-087) removed the retired tables, the `/api/fitness-profile/contributions` route and `contribution.ts`; `PLAUSIBLE` moved to `athlete/plausible.ts`.
- **Left for later:** the drop migration, the retention job, accounts, the questionnaire, the lawyer's review, community percentiles, and one copy string (D-084). See [roadmap.md](../roadmap.md).

