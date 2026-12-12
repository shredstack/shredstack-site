# Roadmap

What's next, in order, and what each phase needs. Status per phase is in the [README](README.md#status-by-phase).

## Next

1. **Ship 2c, 2d and Q safely** ([phase 2c](plans/phase-2c-athlete-data.md) and the [questionnaire](plans/questionnaire.md), built):
   - **back up production immediately before pushing:** `vercel-build` runs `drizzle-kit migrate`, preview deploys use the production branch, and migration `0025` drops `fitness_profile_contributions` and `fitness_profile_contribution_points` (D-087);
   - a privacy lawyer reviews the consent card (`athlete/copy.ts`, bumped for the questionnaire, D-095) and the policy page (`/health-data-privacy`), both drafts; Sarah confirms them;
   - confirm the Proposed decisions D-069 to D-099.
2. **Ship community percentiles safely** ([plan](plans/community-percentiles.md), built): back up production before pushing (migration `0026` is additive, and `vercel-build` runs it); Sarah confirms D-100 to D-109 and the draft policy page's new lines. Until real buckets reach `EARLY_MIN_N` in production, the feature shows nothing. Then the plan's Later list: outlier screening before buckets get large (D-109), self-reports as their own table, the test week in the nightly table.
3. **Ship accounts safely** ([plan](plans/accounts.md), built): back up production before pushing (migration `0027` is additive: two nullable columns and a unique index, and `vercel-build` runs it); Sarah confirms D-110 to D-122; the lawyer reviews the link card (`LINK_COPY`) and the policy page's account lines. Then the plan's Later list: deleting the sign-in account itself, and restoring an import's results without a re-import.
4. **Confirm the movement pages** ([plan](plans/movement-pages.md), built; no migration, no database): Sarah confirms D-123 to D-134 and the page copy (`src/lib/movement-pages/copy.ts`, the `crossfit-movements` registry entry), and writes "Why I built it". After deploy, check the new URLs in Search Console. Then the plan's Later list.
5. **Ship contract 1.1 and library 2027.01** ([plan](plans/contract-1-1.md), built; no migration, no database change): deploy the site first, then merge the MCP's change (D-149); send one profile end to end in link mode; Sarah confirms D-140 to D-149. Then the plan's Later list.
6. **Ship contract 1.2 and library 2027.02** ([plan](plans/contract-1-2.md), built on the site; no migration): build the MCP side (the plan's "The MCP side"), deploy the site first, then the MCP (D-158); send one real profile end to end and check that run, row and the rest land under "Also in your training"; Sarah confirms D-151 to D-158. Then the plan's Later list, starting with whether and how basic movements should score (D-155).
7. **Ship Phase 5 PR A** ([plan](plans/phase-5-fitness-level.md#pr-a-among-everyone-your-age-5a), built; no migration, no contract or MCP change, D-174): Sarah confirms D-175 to D-179 and the new copy (the caveat and section titles, D-178; the cardio card's strings in `population/copy.ts`), and checks the age-row note for 18- and 19-year-olds (D-179). Then PR B. In parallel: FRIEND permission (D-032), the AHA's answer on Life's Essential 8, and every *(unverified)* number in research.md §8 to §10.
8. **Ship Phase 5 PR B** ([plan](plans/phase-5-fitness-level.md#pr-b-health-and-habits-5b--5d), built; migration `0028` is additive and `vercel-build` runs it; no contract or MCP change): the section works on the device everywhere, but **saving health answers stays off in production** (the server switch, D-188) until a privacy lawyer reviews the health card (`HEALTH_CONSENT_COPY`) and the policy page's health section, both drafts (D-167). Sarah confirms D-180 to D-189 and the section's copy (`src/lib/fitness-profile/health/copy.ts`). Then: fitness age (D-187) and the AHA's answer on Life's Essential 8.
9. **Ship Phase 5 PR B-2** ([plan](plans/phase-5-fitness-level.md#pr-b-2-hunt-vo2max-estimate), built; no migration, model, consent-version or contract change): the cardio estimate from health answers for athletes with no run. **Before merging:** the lawyer reviews the two copy changes (`SECTION_LEAD` and the policy page sentence, D-167), and Sarah decides whether to merge before reading Nes 2011 and Nes 2014 (D-207). When they're read: check every `verifiedInPaper: false` constant in `health/config.ts`, and correct it, its goldens and the docs if a paper differs.
10. **Ship Phase 5 PR C** ([plan](plans/phase-5-fitness-level.md#pr-c-ten-skills-micro-tests-among-everyone-overall-5c), built; no migration, no contract or MCP change; `MODEL_VERSION` `2.0.0-alpha.6`): Sarah confirms D-199 to D-205, the new copy (the ten-skills section, the quick tests' screens and readiness check in `src/lib/fitness-profile/microtests.ts`, the cards' strings in `population/copy.ts`, the landing strip and FAQ) and whether the CrossFitter overall should move to ten skills (D-199). Before relying on the threshold tests' wording, read the full Brito 2014 and Araújo 2022 papers (research.md §8.6). The quick tests' results stay on the device, so nothing changes for the lawyer.
11. **The questionnaire's Later list** ([plans/questionnaire.md](plans/questionnaire.md#later-with-the-reason)): each item waits on what's named there (a reference table, Phase 4 or 5, or a scorer that uses it).

Done (2026-12-11): contract 1.1 and library 2027.01 (D-140 to D-149), and MCP link mode with its file-mode note (D-150). Done (2026-12-11): Phase C, the movement pages (D-123 to D-134). Done (2026-12-11): accounts (D-110 to D-122). Done (2026-12-10): community percentiles (D-100 to D-109). Done in Phase 2d (2026-12-10): the copy fixes (D-085, D-086), the drop of the retired contribution tables (D-087) and the retention job (D-068, D-088, D-089). Done in Phase Q: the questionnaire (D-090 to D-099).

## Also queued

- **Real-export review.** Run one real export through the import and re-check the MCP feedback findings. The file stays in `test_data/fitness-profile/`; fixtures come from `scripts/anonymize-fitness-profile.ts` and are reviewed before commit.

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

## Phase 5: A real fitness level (draft)

**Plan:** [plans/phase-5-fitness-level.md](plans/phase-5-fitness-level.md) (three PRs, D-171; PRs A, B, B-2 and C built). PR A placed estimated VO2max from a 5 km or mile on Mandsager 2018 rather than FRIEND (D-173). PR B built health and habits without body-fat %, bone density or protein targets (D-165, D-166), and left HUNT's non-exercise model and fitness age for later (D-180, D-187); PR B-2 then built the HUNT estimate for athletes with no run, on the cardio card only (D-190 to D-198, D-206), before its papers were read (D-207). PR C built the ten skills, five quick tests (grip on NHANES 2011–2014, push-ups and sit-and-reach on Kjær 2016, and two thresholds) and the overall among everyone (D-199 to D-205). It widens the original Phase 5 below into four answers: among everyone your age, the ten skills, among CrossFitters, and optional health and habits (including nutrition). The list below was the original sketch; where they differ, the plan wins.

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
| Row, ski and bike percentiles; oxidative scores for athletes who only row | No licensed source (Concept2 needs written consent, D-031). The community table covers them once buckets fill | Concept2 consent, or enough saved athletes |
| 16 of the 21 lifts, 12 named benchmarks, the mile | No reference table. The community table covers them once buckets fill | Enough saved athletes, or a future source |
| Gymnastics percentiles from a real population | Needs Open prevalence data | Phase 4 |
| Open readiness, Games profile | | Phase 4 |
| Open frequency and RX prevalence on the movement pages | Open frequency isn't verified against games.crossfit.com yet; prevalence needs Open data | A library version with `open_frequency`; Phase 4 |
| A measured flexibility, agility, balance or accuracy among CrossFitters | Only model estimates from movement readiness (D-199); no CrossFit population data for those skills | Phase 4 prevalence, or a reference that fits |
| Power, speed, agility, coordination and balance among everyone | No adult general-population percentiles for a test anyone can do at home (research.md §8.2); the eyes-closed stand, toe touch, deep-squat hold and broad jump wait for one (D-202) | A usable reference |
| Fitness age | Its source and terms aren't checked (D-187) | Later |
| Cardio among everyone from a row | Needs a 2 km row equation; FRIEND norms need the authors' permission (D-032). Without a run, the HUNT estimate from answers is built (PR B-2, D-190) | A follow-up to Phase 5 |
| Community percentiles in practice | Built, but a bucket needs `EARLY_MIN_N` consented athletes with logged imports (the dev database had 0 athletes on 2026-12-10 after the browser checks were cleaned up) | Once saved athletes fill buckets |

## Waiting on someone outside the code

- **Concept2:** written consent for rankings data (D-031).
- **A privacy lawyer:** the health card, its model opt-in and the policy page's health section (D-167; saving stays switched off until then, D-188), the consent card's wording (D-055) and its questionnaire bump (D-095), the policy page (including its community-percentile lines, D-107, and its account lines), the account link card and its separate version (D-112), keeping earlier sharers' rows until they answer (D-070), and account sync regardless of the card (D-080).
- **The MCP repo:** deploy its contract 1.1 change after the site's (D-149). Build and deploy contract 1.2 and library 2027.02 after the site's (D-158).
