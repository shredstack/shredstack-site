# "How Fit Are You?": start here

**Live at:** https://www.shredstack.net/tools/fitness-test · **Owner:** ShredStack LLC
**Last reviewed:** 2026-12-11 (Phase 5 PR B-2, the cardio estimate from health answers, built; see [decisions.md](decisions.md) D-001 to D-210)

A free tool that tells an athlete how fit they are across CrossFit's ten general physical skills and three energy systems. It compares them with real populations and shows how ready they are for the RX standard on each gymnastics movement. It works from whatever evidence the athlete has: a CrossFit "How Fit Are You?" test week, their training history imported from PushPress, numbers they type in, or a short adaptive questionnaire. Every path ends on the same results page.

## Principles (they apply to every path)

1. **Never present an invented standard as official.** Anything that isn't from a cited source or real data is labelled *Model estimate* or *ShredStack judgment*.
2. **Never compare incompatible results.** Scaled is never ranked against Rx. A gym's variant is never treated as the CrossFit standard.
3. **Missing data is never a weakness.** "Not enough evidence yet" is not "can't". A domain with no data says "No data yet"; it is never scored as average or low.
4. **Diagnosis over grade.** The profile shape and the area with the most room to grow come first, and the overall result is a range, never one sharp number.
5. **Show where every number comes from:** a source badge (Reference, Community, Model estimate, Your history) and the group size n.
6. **One scoring module, deterministic.** ShredStack computes every score in pure, tested code that runs in the browser. Claude and the PushPress MCP only extract and classify history into a fixed contract. No LLM does math.
7. **Encouraging copy.** No shaming words. Compare people with the right group and say who that group is.

## Status by phase

| Phase | What | Status |
|---|---|---|
| v1 | Test-week scorer: the 5 tests, original points, community percentiles | **Built**, live |
| 1 | Movement library data: 20 ladder movements, loaded and basic movements, lifts, benchmarks, tables, published bundle and schemas, sync tool for the MCP | **Built** (2027.02; 2027.01 and 2026.12 still accepted, D-156) |
| 3 | Profile import (upload + MCP claim link), review screen, Half 1 scorer, opt-in community points | **Built**, link mode on both sides (D-150) |
| 1.1 | Contract `shredstack.fitness-profile` 1.1 (`exclusion_reason`, `prescribed_rx_by_sex`) and library 2027.01 (`hspu.abmat`, member-shorthand aliases, `pis.heel-wrapped` retired) | **Built** (no migration; model unchanged, `2.0.0-alpha.4`). Deploy the site before the MCP. Proposed: D-140 to D-149. Plan: [plans/contract-1-1.md](plans/contract-1-1.md) (Done) |
| 1.2 | Contract 1.2 (`basic_movements`) and library 2027.02: cardio, bodyweight accessories, carries and sleds as basic movements; clean and jerk, jerk, kettlebell, Turkish get-up, SDHP and ground-to-overhead as loaded movements; the review screen's "Also in your training" | **Built on the site** (no migration; model unchanged). The MCP side is still to build. Deploy the site first. Proposed: D-151 to D-158. Plan: [plans/contract-1-2.md](plans/contract-1-2.md) |
| 2a | Reference data: 4 versioned percentile tables (a fifth, Mandsager 2018, came with Phase 5 PR A, a sixth, Ostchega 2011's resting pulse, with PR B, and NHANES 2011–2014 grip and Kjær 2016 push-ups and sit-and-reach with PR C), lookup, "Data sources & licenses" | **Built** (2026.12) |
| 2b | Population layer: percentiles, domain radar, overall range, most room to grow | **Built** (model `2.0.0-alpha.2`; D-062 to D-066 approved as built). Plan: [plans/phase-2b-population-layer.md](plans/phase-2b-population-layer.md) (Done) |
| 2c | One anonymous athlete per browser, saved from every path after a consent card; deletion; manual entry; self-report scoring | **Built** (model `2.0.0-alpha.3`; migrations `0023`, `0024`, dev branch only so far). Consent copy and the privacy policy are **drafts** pending legal review. Decisions made while building are Proposed (D-069 to D-084). Plan: [plans/phase-2c-athlete-data.md](plans/phase-2c-athlete-data.md) (Done) |
| 2d | Finishing 2c: copy fixes, the retired contribution tables dropped (migration `0025`), the 36-month retention job in the daily cron | **Built** (dev branch only so far; back up production before pushing). Proposed: D-085 to D-089 |
| Q | Questionnaire path ("Answer a few questions", `/tools/fitness-test/questions`): item bank, adaptive engine, flow, summary, resume, gap-filling after an import, landing question | **Built** (core, deep dives, gap-filling; Phase 5 PR C added the Quick tests module, D-202). Health markers and the rest are on the plan's Later list. Proposed: D-090 to D-099. Plan: [plans/questionnaire.md](plans/questionnaire.md) (Done) |
| C2 | Community percentiles: a nightly table from saved, consented, logged data in the reference format (source `shredstack-community`), served whole by `/api/fitness-profile/community`, the **Community (n)** badge | **Built** (model `2.0.0-alpha.4`; migration `0026`, dev branch only so far). Shows nothing until real buckets reach `EARLY_MIN_N`. Consent card and policy page still **drafts**. Proposed: D-100 to D-109. Plan: [plans/community-percentiles.md](plans/community-percentiles.md) (Done) |
| A | Accounts: link the anonymous athlete to a ShredStack email account (existing magic-link sign-in) after a separate link card; restore on any device; unlink; the questionnaire's "save to my account" | **Built** (migration `0027`, additive, dev branch only so far). The link card, consent card and policy page are **drafts**. Proposed: D-110 to D-122. Plan: [plans/accounts.md](plans/accounts.md) (Done) |
| C | Movement pages: `/tools/crossfit-movements` (index with search and a category filter) and one static page per movement (RX standard, interactive ladder, prerequisites, drills, sources), "You are here" from this browser's own profile | **Built** (no database, no library change). Open frequency and prevalence say "not yet". Proposed: D-123 to D-134. Plan: [plans/movement-pages.md](plans/movement-pages.md) (Done) |
| 4 | Open catalog, gymnastics prevalence, Games profile, Open readiness | Planned ([roadmap.md](roadmap.md)) |
| 5 | A real fitness level: "among everyone your age" (estimated VO2max on general-population norms), the ten skills, "among CrossFitters" relabelled, and an optional health and habits section (health markers, nutrition habits) that never changes a fitness score | Three PRs (D-171). **A built:** "Among everyone your age" cardio (estimated VO2max from a 5 km or mile on Mandsager 2018, model `2.0.0-alpha.5`, no migration, no contract change) and the "Among CrossFitters" relabel. **B built:** Health and habits on the device (health markers compared with sourced guidelines and Ostchega 2011's resting pulse, an unbranded "*n* of 8" heart-health summary, nutrition habits and a REDs note), plus saving with its own draft consent (migration `0028`, additive, dev branch only so far) behind a server switch that's off unless set; no model change, no contract change. **B-2 built** (2026-12-11): with no run, the cardio card shows a rough VO2max estimate from the health answers (the HUNT non-exercise model, computed on the device, never saved or sent; cardio card only, D-206), built **before the Nes papers were read** (D-207: every coefficient is labelled unverified); no model, migration, consent-version or contract change. Fitness age stays in Later. **C built:** the ten skills as the skill domains (gymnastics now a readiness view), the CrossFitter overall over ten skills, five quick tests at home kept on the device (grip on NHANES 2011–2014, push-ups and sit-and-reach on Kjær 2016, sitting-rising and the one-leg stand as thresholds), the overall among everyone, and the "Your ten skills" section (model `2.0.0-alpha.6`, no migration, no contract change). D-171 to D-174 Decided; D-175 to D-189 (PR A's and B's build choices), D-199 to D-205 (PR C's build choices), D-208 to D-210 (B-2's build choices) and the rest of D-159 to D-169 Proposed; D-190 to D-198 (B-2's plan), D-206 and D-207 Decided. Plan: [plans/phase-5-fitness-level.md](plans/phase-5-fitness-level.md) |

Phase numbers are historical: the build order was 1 → 3 → 2a → 2b (D-015).

## Docs

| Doc | What's in it |
|---|---|
| [product.md](product.md) | Paths, routes, screens, results page, copy rules |
| [scoring-model.md](scoring-model.md) | Half 1 (standards-referenced), the population layer (2b) and its ten skills, "Among everyone your age" (Phase 5 PR A and C) and how Health and habits answers are compared (PR B), all built |
| [reference-data.md](reference-data.md) | Sources, licenses, table format, bucketing, lookup, immutability |
| [data-and-privacy.md](data-and-privacy.md) | What's stored where, consent, deletion, the import link's security, legal notes |
| [movement-library.md](movement-library.md) | The library data model, versioning, the contract, syncing to the MCP |
| [import-endpoint-contract.md](import-endpoint-contract.md) | The MCP-facing contract for link mode (drift-tested; don't edit casually) |
| [decisions.md](decisions.md) | Every decision, numbered, with status |
| [research.md](research.md) | Evidence behind the model's parameters and wording, with citations |
| [roadmap.md](roadmap.md) | What's next, what the tool still can't show, external dependencies |
| [plans/](plans/) | Build plans, one per phase: most are Done and kept as the record; open ones carry their status |

## Code map

| Area | Where |
|---|---|
| v1 test-week scoring (pure) | `src/lib/fitness-test/` (constants in `config.ts`; `scoring.ts`, `percentile.ts`, `summary.ts`) |
| v1 UI | `src/components/tools/fitness-test/` (`FitnessTestApp.tsx`, `TestCard.tsx`, `ResultPanel.tsx`, `Panels.tsx`, `Summary.tsx`, `Radar.tsx`, `EmailReport.tsx`, `ui.tsx`); methodology's "Data sources & licenses" is `DataSources.tsx` |
| v1 checks | `scripts/check-fitness-test.mjs`; seed scripts in `scripts/fitness-test/` |
| Pages | `src/app/tools/fitness-test/` (landing, `import/`, `import/[token]/`, `manual/`, `questions/`, `methodology/`, `og/`); policy `src/app/health-data-privacy/`; landing paths `src/components/tools/fitness-test/PathChooser.tsx` |
| API | `src/app/api/fitness-test/*` (v1), `src/app/api/fitness-profile/{imports,imports/claim}` (v2), `src/app/api/fitness-profile/athlete{,/source}` (2c), `src/app/api/fitness-profile/community` (community table), `src/app/api/fitness-profile/account{,/link,/restore}` (accounts), `src/app/api/fitness-profile/health` (health answers, PR B); sign-in `src/app/api/smart-cfd/auth/*`; daily cron `src/app/api/cron/fitness-profile-sweep` (import sweep, retention, community build) |
| Accounts | `src/lib/fitness-profile/account/` (`link.ts` view states and restore shapes, `handlers.ts`, `route-core.ts`); server `account-store.ts`, `account-route.ts`; link consent `LINK_CONSENT_VERSION` in `athlete/consent.ts`, `LINK_COPY` / `ACCOUNT_COPY` in `athlete/copy.ts`; redirect allowlist `src/lib/safe-redirect.ts`; browser `src/components/tools/fitness-test/Account.tsx`, `account-client.ts` |
| Community percentiles | `src/lib/fitness-profile/community/` (`config.ts`, `aggregate.ts`, `format.ts`, `build.ts`, `handler.ts`, `client.ts`); server `community-store.ts`; weights `COMMUNITY_WEIGHTS` in `population/config.ts`; registry `COMMUNITY_SOURCE`; manual dev run `scripts/fitness-profile-community-build.ts` |
| Athlete data and consent (2c, 2d) | `src/lib/fitness-profile/athlete/` (`consent.ts`, `local.ts` stores and migration, `evidence.ts`, `plausible.ts`, `about.ts`, `payload.ts`, `handlers.ts`, `manual.ts`, `copy.ts`, `retention.ts`); server `athlete-store.ts` (incl. `postgresRetentionStore`), `athlete-route.ts`; browser `src/components/tools/fitness-test/athlete-client.ts`, `Consent.tsx` |
| Questionnaire (Q) | items `src/data/questionnaire/`; engine, flow state, answers and drafts `src/lib/fitness-profile/questionnaire/`; UI `src/components/tools/fitness-test/questions/` |
| Self-report scoring (2c) | `src/lib/fitness-profile/self-report.ts`; constants `SELF_REPORT_*` in `population/config.ts` |
| Import, validation, Half 1 scorer | `src/lib/fitness-profile/` (`review.ts` the review screen's view model, including basic-movement totals; `envelope.ts` file-mode unwrap; `library.ts`; `http.ts` same-origin check; `store.ts` the import handler's Postgres side; `import-handler.ts`, `signing.ts`, `crypto.ts`, `validate.ts`, `semantic.ts`, `pipeline.ts`, `score/`) |
| Population layer (2b) | `src/lib/fitness-profile/population/` (`config.ts` constants, `items.ts`, `model.ts`, `copy.ts`); table loader `src/lib/reference-data/client.ts` |
| Among everyone your age (Phase 5 PR A) | `src/lib/fitness-profile/population/everyone.ts` (run choice, Daniels–Gilbert, row, placement); constants `VO2_*`, `DANIELS_GILBERT`, `EVERYONE_*` in `population/config.ts`; the card `EveryoneSection` in `import/PopulationSections.tsx`; methodology `#everyone-cardio` is `EveryoneModel.tsx`; the table's builder `src/lib/reference-data/build/mandsager-2018.ts` (constants `MANDSAGER` in `reference-data/config.ts`) |
| Ten skills and quick tests (Phase 5 PR C) | skill domains `DOMAIN_DEFS`, `MEASURABLE_SKILLS` and the quick tests' constants in `population/config.ts`; the tests `src/lib/fitness-profile/microtests.ts`; their cards, thresholds and the overall among everyone in `population/everyone.ts`; the answer store's `tests` in `athlete/local.ts`; the Quick tests module in `src/data/questionnaire/items.ts`, the timer `questions/TestTimer.tsx`; "Your ten skills" `TenSkillsSection` in `import/PopulationSections.tsx`; methodology `#everyone-tests` is `EveryoneTestsModel.tsx`; builders `src/lib/reference-data/build/nhanes-2011-2014.ts` and `kjaer-2016.ts` (constants `NHANES_GRIP`, `KJAER`), `.xpt` converter `scripts/reference-data/xpt_to_csv.py` |
| Health and habits (Phase 5 PR B) | `src/lib/fitness-profile/health/` (`config.ts` every constant with its source and the saving switch, `answers.ts` the store and schemas, `compare.ts`, `summary.ts` the heart-health summary, `consent.ts` `HEALTH_CONSENT_VERSION`, `handlers.ts`, `route-core.ts`, `copy.ts` every string); server `health-store.ts`, `health-route.ts`; browser `src/components/tools/fitness-test/health/` (`HealthSection.tsx`, `HealthSaving.tsx` the switch's context, `health-client.ts`); methodology `#health-and-habits` is `HealthModel.tsx`; the table's builder `src/lib/reference-data/build/ostchega-2011.ts` (constants `OSTCHEGA` in `reference-data/config.ts`) |
| Cardio from health answers (Phase 5 PR B-2) | `src/lib/fitness-profile/health/hunt.ts` (inputs, activity score, equations, band, `everyoneFromAnswers`); constants `HUNT_*` in `health/config.ts`; strings `HUNT_*` and `hunt*` in `health/copy.ts`; composed in `import/ProfileResults.tsx` and shown by `CardioCard` in `import/PopulationSections.tsx`; methodology `#everyone-cardio-answers` is `src/components/tools/fitness-test/EveryoneAnswersModel.tsx` |
| Import UI | `src/components/tools/fitness-test/import/` (`ImportFlow.tsx`, `ImportPageShell.tsx`, `ImportEntryCard.tsx`, `storage.ts`; `ReviewScreen.tsx` "Here's what we found"; `Results.tsx`, `ProfileResults.tsx` for 2c, `PopulationSections.tsx`, `useReferenceTables.ts` for 2b); methodology `#population-model` is `PopulationModel.tsx` |
| Manual entry UI | `src/components/tools/fitness-test/manual/ManualEntry.tsx` |
| Contract | `src/lib/contracts/fitness-profile.schema.ts` → `public/schemas/fitness-profile-1.0.json`, `fitness-profile-1.1.json` and `fitness-profile-1.2.json` (all immutable); which library a profile scores against: `src/lib/fitness-profile/bundled-library.ts` (`libraryFor`) |
| Movement library | data `src/data/movement-library/`, code `src/lib/movement-library/`, output `public/data/movement-library/`, MCP sync `tools/sync/` |
| Movement pages (C) | page data and copy `src/lib/movement-pages/` (`view.ts`, `copy.ts`, `current-step.ts`, `bundle.ts`, `sitemap.ts`); components `src/components/tools/movements/` (`MovementLadder.tsx`, `LadderWithProfile.tsx`, `local-step.ts`, `MovementIndex.tsx`, `MovementPage.tsx`); routes `src/app/tools/crossfit-movements/` (index, `[slug]`, both `og/`); registry entry `crossfit-movements` in `src/data/tools.ts` |
| Reference data | code `src/lib/reference-data/`, registry `src/data/reference-data/sources.ts`, tables `public/data/reference/`, build `scripts/reference-data/` |
| Database | `src/db/schema.ts` (`fitness_test_*`, `fitness_profile_*`, `fitness_athlete*`, `fitness_community_snapshots`); migrations `drizzle/0021_add-fitness-test-scorer.sql` (v1), `drizzle/0022_fitness-profile-imports.sql` (imports), `drizzle/0023_add-fitness-athletes.sql`, `drizzle/0024_copy-fitness-contributions.sql`, `drizzle/0025_drop-fitness-contributions.sql` (2d, drops the retired contribution tables), `drizzle/0026_add-fitness-community-snapshots.sql` (additive), `drizzle/0027_add-fitness-athlete-links.sql` (accounts, additive), `drizzle/0028_add-fitness-athlete-health.sql` (health answers, additive) |
| Tests | `tests/fitness-profile/` (2c: `athlete-*.test.ts`, `self-report.test.ts`; 2d: `athlete-retention.test.ts`; `population-community.test.ts`; `population-everyone.test.ts`; `population-everyone-tests.test.ts` (PR C); health and habits: `health-model.test.ts`, `health-saving.test.ts` (handlers, lifecycle, leak tests), `health-copy.test.ts`, `health-render.test.ts`; accounts: `account-link.test.ts`, `account-handlers.test.ts` with the email and community leak tests), `tests/community/` (aggregation, build, endpoint, leak), `tests/questionnaire/` (the quick tests: `tests-module.test.ts`), `tests/reference-data/`, `tests/movement-library/`, `tests/movement-pages/` (page data, ladder render, every slug has a page, steps and source URLs from the library, the word list); fixtures in `tests/fixtures/` (synthetic only), golden snapshots in `tests/fixtures/fitness-profile/golden/` (`scripts/fitness-profile-golden.ts`) |

## Glossary

- **Rx / Scaled:** whether a workout was done as written. Rx/Scaled is per workout, not per movement.
- **RX standard:** CrossFit's default movement standard (D-011), not a gym's variant.
- **Basic movement:** a movement the library recognizes and counts but doesn't score on a ladder or by load: cardio, bodyweight accessories, carries, sleds (D-151). A profile reports totals; the review screen shows them (D-155).
- **Ladder / step:** a movement's scaling progression, easiest to hardest, with stable step ids. Difficulty runs 0–140 and RX = 100. The order is sourced; the numbers are ShredStack judgment.
- **Readiness tier:** Not started, Building, Close, RX sometimes, RX reliable, Beyond RX.
- **Lens A / B / C:** a load compared with that workout's prescribed RX, with the common RX load for the movement, or with the athlete's own max.
- **SEI (strength-endurance index):** the load used for a multi-rep set as a share of 1RM, compared with the expected share for that rep count.
- **e1RM:** estimated 1-rep max (Epley) from a made set of 5 or fewer reps.
- **Bucket:** sex × age group (× 10-lb bodyweight band for lifts) in a reference table.
- **Primary / context source:** the one table whose percentile counts, and other tables shown alongside it for information.
- **Domain:** one radar axis. In the v2 profile, the ten general physical skills plus three energy systems (phosphagen, glycolytic, oxidative) since Phase 5 PR C (D-199); v1's test-week profile keeps six skill areas (strength, power, stamina, cardio, coordination & accuracy, gymnastics) plus the same three energy systems.
- **Athlete id:** one random UUID per browser (`ft.athlete.v1`), shared by every path; v1's `anonId` is the same id (D-056).
- **Provenance:** where a result came from: logged (an import or the test week), self-report ("You told us": manual entry or the questionnaire), or tested now (the questionnaire's micro-tests, later).
- **Answer store:** `ft.selfReport.v1`, the one place manual entries and questionnaire answers live (D-091). Manual entry is its edit-all-answers table.
- **Stop rule:** when the questionnaire's results are ready: About you, plus one question visited in each of Strength, Engine and Gymnastics.
- **Sharpen:** "Answer N more to sharpen *area*": the questions that would bring the thinnest area to medium confidence.
- **Gap-filling:** a few quick questions for an imported profile's thin areas (`?mode=gaps`).
- **Retention:** athlete ids with no activity for 36 months are deleted by the daily cron (D-068, D-088).
- **Model estimate:** a number from ShredStack's own model rather than measured data (for example, gymnastics tier bands, domain scores, the overall range).
- **Among everyone your age / Among CrossFitters:** the results page's two comparisons (D-159, D-178). "Among everyone" compares a measure that has general-population norms (today, cardio fitness) with adults of the athlete's sex and decade; "Among CrossFitters" is the domain profile and overall range against the CrossFit groups.
- **VO2max band:** the estimated VO2max from a 5 km or mile time (Daniels–Gilbert, D-172), shown as ± `VO2_BAND_ML_KG_MIN` mL/kg/min because the conversion isn't exact, and placed on Mandsager 2018's groups as a percentile range and a label (Building, Typical, Above typical, Well above typical, Exceptional).
- **Estimated from your answers:** the cardio card's estimate when there's no run: VO2max from age, sex, waist (or height and bodyweight), resting heart rate and exercise answers, with the HUNT non-exercise model, shown with a wider band and never saved, sent or used in a score (Phase 5 PR B-2, D-190 to D-198, D-206).
- **Likely range:** ±1 standard error (about 68%) around a domain score or the overall, shown instead of one sharp number.
- **Floor (lower bound):** an e1RM from a class strength-part set that wasn't a max effort, shown as "at least".
- **`MIN_N` / `EARLY_MIN_N`:** 30 people for a full percentile, 10 for an "early read" (community data only). Both are in `src/lib/fitness-test/config.ts`.
- **Community table:** `community-profiles`, ShredStack's own percentiles (source `shredstack-community`), rebuilt nightly from consented athletes' logged imports. Primary where no reference table exists, a context line elsewhere.
- **Early read (community):** an all-ages community bucket of 10–29 people (12–29 in practice, because of the tail rule). Shown with its n and a note; never counts toward a domain.
- **Snapshot:** one stored nightly build of the community table (`fitness_community_snapshots`); only the newest is served.
- **Account:** the site's existing magic-link sign-in (`crossfit_users`, the only place an email is kept).
- **Link / link card:** the athlete's saved profile tied to one account (`fitness_athletes.user_id`), after a yes on the separate link card (`LINK_CONSENT_VERSION`). One athlete per account; nothing merges (D-110).
- **Restore:** a signed-in browser getting the linked profile back: id, About you and the typed-in answers (D-119).
- **You are here:** the mark on a movement page's ladder for the step this browser's own profile is on (D-127). Read on the device, never sent.
- **Health and habits:** the optional results section of health markers and nutrition habits (Phase 5 PR B). On the device (`ft.health.v1`) unless the athlete says yes to the separate health card; never changes a fitness score (D-164).
- **Heart-health summary:** the published Life's Essential 8 adult points for the measures answered, shown as "*n* of 8" and their average, unbranded and never compared with the US mean (D-165, D-181).
- **Health card / model opt-in:** the separate consent to save health answers (`HEALTH_CONSENT_VERSION`), and the third, separate tick box for using them to improve the model (D-167).
- **Saving switch:** the server setting that turns saving health answers on (`HEALTH_SAVING_ENV`); off unless set (D-188).
- **`was_linked`:** a local mark that this id has been linked or restored, so other devices only update it and never re-create a deleted profile (D-115).
