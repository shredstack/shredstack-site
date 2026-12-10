# Roadmap

What's next, in order, and what each phase needs. Status per phase is in the [README](README.md#status-by-phase).

## Next

1. **Phase 2b: population layer.** Waiting for decisions D-047 to D-054, D-059 and D-060. Plan: [plans/phase-2b-population-layer.md](plans/phase-2b-population-layer.md). Pure code with no database changes.
2. **Phase 2c: anonymous athlete data and manual entry.** Waiting for decisions D-055 to D-058 (consent above all). Plan: [plans/phase-2c-athlete-data.md](plans/phase-2c-athlete-data.md). Needs a migration. 2c can go before 2b if saving data is the priority: they don't depend on each other.
3. **Community percentiles.** Once stored data reaches `MIN_N` in some buckets:
   - a nightly aggregate in the reference-table format (source `shredstack-community`, quantile rows, n ≥ 10 for early reads, n ≥ 30 for full percentiles);
   - served as a cached, versioned static-shaped response;
   - the **Community (n)** badge.
   It's the primary source where no reference exists (row, ski, bike, the other 15 lifts and 12 benchmarks), and a context line elsewhere.
4. **Questionnaire path.** Draft: [plans/questionnaire.md](plans/questionnaire.md). It reuses 2c's storage and self-report scoring.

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
| Community percentiles | No stored data yet (the dev database had 0 contributions on 2026-12-10) | After 2c, once buckets fill |

## Waiting on someone outside the code

- **Concept2:** written consent for rankings data (D-031).
- **A privacy lawyer:** the consent model (D-055) and the privacy policy page.
- **The MCP repo:** link mode, the note fix, and (later) contract 1.1.
