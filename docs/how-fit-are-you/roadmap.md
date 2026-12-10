# Roadmap

What's next, in order, and what each phase needs. Status per phase is in the [README](README.md#status-by-phase).

## Next

1. **Ship 2c safely** ([plans/phase-2c-athlete-data.md](plans/phase-2c-athlete-data.md), built):
   - a privacy lawyer reviews the consent card (`athlete/copy.ts`) and the policy page (`/health-data-privacy`), both drafts; Sarah confirms them;
   - back up production before merging: `vercel-build` runs `drizzle-kit migrate`, and preview deploys use the production branch, so pushing the branch migrates production;
   - confirm the Proposed decisions D-069 to D-084.
2. **Drop the retired contribution tables** in a later migration, once production is verified (after a backup): `fitness_profile_contributions` and `fitness_profile_contribution_points`, the `/api/fitness-profile/contributions` route, `contribution.ts`'s retired parts and their tests (D-082).
3. **Retention job (D-068).** A scheduled deletion of athletes whose `last_active_at` is over 36 months old (sources, evidence and v1 rows with them). `last_active_at` is already stored.
4. **Copy fixes queued:**
   - Half 1's prerequisite note "the data can't show how many unbroken" breaks the copy word list; rewording it is a deliberate Half 1 change (regenerate the Half 1 goldens in the same change).
   - The population layer's "Add your sex on the review screen…" is wrong on the manual-entry page (it has its own "About you"). `tests/fitness-profile/population-items.test.ts` asserts the text, so the rewording updates that test in the same change (D-084).
5. **Community percentiles.** Once stored data reaches `MIN_N` in some buckets:
   - a nightly aggregate in the reference-table format (source `shredstack-community`, quantile rows, n ≥ 10 for early reads, n ≥ 30 for full percentiles);
   - served as a cached, versioned static-shaped response;
   - the **Community (n)** badge.
   It's the primary source where no reference exists (row, ski, bike, the other 15 lifts and 12 benchmarks), and a context line elsewhere.
6. **Questionnaire path.** Draft: [plans/questionnaire.md](plans/questionnaire.md). It reuses 2c's storage, consent and self-report scoring.
7. **Accounts.** Linking an anonymous athlete id to an email account, with fresh consent (`fitness_athletes.user_id` is ready).

## Also queued

- **MCP link mode** (PushPress MCP repo). It builds against the [contract](import-endpoint-contract.md). Also fix its file-mode note to point at `/tools/fitness-test/import`.
- **Real-export review.** Run one real export through the import and re-check the MCP feedback findings. The file stays in `test_data/fitness-profile/`; fixtures come from `scripts/anonymize-fitness-profile.ts` and are reviewed before commit.
- **Phase C: movement pages** ([movement-library.md](movement-library.md#phase-c-the-browsable-pages-planned)).

## Phase 4: Open readiness (planned)

"If the Open were today, which movements could you do Rx'd, and what division fits?" Shown for everyone (D-013).

- **Inputs, best first:**
  1. Open workouts logged in PushPress. The MCP detects them by title and description. A capped score shows the cap, so total reps come from the comment, or are marked unknown.
  2. The athlete's public CrossFit Games profile (optional link). The server fetches their public Open scores and caches only the result.
  3. A two-tap "which division did you do?".
- **Open catalog (data job):** for each Open workout since 2019, the ordered movement segments with cumulative rep ranges per division. A rep total then says "reached and did at least one rep of X" (strong evidence) or "didn't reach X" (no evidence either way; never "can't").
- **Prevalence table (data job):** from Open leaderboards, the share of athletes per sex × age group × division who passed the rep where each movement starts. Reported among Rx entrants and among all entrants (a lower bound). Aggregates only, never names. This replaces the gymnastics tier bands (D-043).
- **Output:**
  - movement chips for movements in at least 25% of recent Opens, coloured by readiness tier, with their Open frequency;
  - a suggested division, worded as a suggestion;
  - the last Opens, with a source badge;
  - the top two blockers, linked to their library pages.
- **Before any collection:** a terms review of games.crossfit.com and its leaderboard API; polite, cached, rate-limited fetching; a refresh after each Open.

## Phase 5: Health markers (planned)

CrossFit's "sickness–wellness–fitness" continuum, from optional health markers.

- **Markers and their references:**

  | Marker | Reference |
  |---|---|
  | VO2max | estimated from a 5 km or 2 km row, or the HUNT non-exercise model; placed on FRIEND percentiles by sex and decade |
  | Blood pressure | current AHA/ACC categories |
  | Body fat % | NHANES DXA percentiles, with a method warning |
  | Bone density | T-score, or Z-score where appropriate |
  | Grip strength | context line |
  | Protein | g/kg against the ISSN range |

- **Guardrails:**
  - Separate consent; never in community data without its own opt-in.
  - No diagnosis: out-of-range markers say "worth discussing with your doctor".
  - No weight-loss, calorie or body-fat targets.
  - Never affects the fitness domain scores.
- **Open data questions:** FRIEND's licence and version (D-032); exact age, since FRIEND uses decades; NHANES survey weights; the HUNT calculator's terms.

## What the tool still can't show

| Missing | Why | When |
|---|---|---|
| Row, ski and bike percentiles; oxidative scores for athletes who only row | No licensed source (Concept2 needs written consent, D-031) | Concept2 consent, or community data |
| 15 of the 20 lifts, 12 named benchmarks, the mile | No reference table | Community data, or a future source |
| Gymnastics percentiles from a real population | Needs Open prevalence data | Phase 4 |
| Open readiness, Games profile | | Phase 4 |
| Estimated VO2max, health markers | Deferred (D-032) | Phase 5 |
| Community percentiles | No stored data yet (the dev database had 0 contributions and 0 athletes on 2026-12-10, after the 2c checks were cleaned up) | Once saved athletes fill buckets |

## Waiting on someone outside the code

- **Concept2:** written consent for rankings data (D-031).
- **A privacy lawyer:** the consent card's wording (D-055), the policy page, keeping earlier sharers' rows until they answer (D-070), and account sync regardless of the card (D-080).
- **The MCP repo:** link mode, the note fix, and (later) contract 1.1.
