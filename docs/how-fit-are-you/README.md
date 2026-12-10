# "How Fit Are You?": start here

**Live at:** https://www.shredstack.net/tools/fitness-test · **Owner:** ShredStack LLC
**Last reviewed:** 2026-12-10 (docs consolidated from the earlier draft specs; see [decisions.md](decisions.md) D-001 to D-066)

A free tool that tells an athlete how fit they are across CrossFit's ten general physical skills and three energy systems. It compares them with real populations and shows how ready they are for the RX standard on each gymnastics movement. It works from whatever evidence the athlete has: a CrossFit "How Fit Are You?" test week, their training history imported from PushPress, numbers they type in, or (later) a short questionnaire. Every path ends on the same results page.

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
| 1 | Movement library data: 20 movements, tables, published bundle and schemas, sync tool for the MCP | **Built** (2026.12). The browsable pages (Phase C) aren't built yet |
| 3 | Profile import (upload + MCP claim link), review screen, Half 1 scorer, opt-in community points | **Built**. MCP link mode isn't built on the MCP side yet |
| 2a | Reference data: 4 versioned percentile tables, lookup, "Data sources & licenses" | **Built** (2026.12) |
| 2b | Population layer: percentiles, domain radar, overall range, most room to grow | **Built** (model `2.0.0-alpha.2`). Five implementation details are Proposed (D-062 to D-066). Plan: [plans/phase-2b-population-layer.md](plans/phase-2b-population-layer.md) (Done) |
| 2c | Anonymous athlete data saved from every path, consent, deletion, manual entry | **Proposed**: [plans/phase-2c-athlete-data.md](plans/phase-2c-athlete-data.md) |
| Q | Questionnaire path ("Answer a few questions") | **Draft, needs revision**: [plans/questionnaire.md](plans/questionnaire.md) |
| 4 | Open catalog, gymnastics prevalence, Games profile, Open readiness | Planned ([roadmap.md](roadmap.md)) |
| 5 | Health markers card, estimated VO2max | Planned ([roadmap.md](roadmap.md)) |

Phase numbers are historical: the build order was 1 → 3 → 2a → 2b (D-015).

## Docs

| Doc | What's in it |
|---|---|
| [product.md](product.md) | Paths, routes, screens, results page, copy rules |
| [scoring-model.md](scoring-model.md) | Half 1 (standards-referenced) and the population layer (2b), both built |
| [reference-data.md](reference-data.md) | Sources, licenses, table format, bucketing, lookup, immutability |
| [data-and-privacy.md](data-and-privacy.md) | What's stored where, consent, deletion, the import link's security, legal notes |
| [movement-library.md](movement-library.md) | The library data model, versioning, the contract, syncing to the MCP |
| [import-endpoint-contract.md](import-endpoint-contract.md) | The MCP-facing contract for link mode (drift-tested; don't edit casually) |
| [decisions.md](decisions.md) | Every decision, numbered, with status |
| [research.md](research.md) | Evidence behind the model's parameters and wording, with citations |
| [roadmap.md](roadmap.md) | What's next, what the tool still can't show, external dependencies |
| [plans/](plans/) | Build plans for unfinished phases |

## Code map

| Area | Where |
|---|---|
| v1 test-week scoring (pure) | `src/lib/fitness-test/` (constants in `config.ts`; `scoring.ts`, `percentile.ts`, `summary.ts`) |
| v1 UI | `src/components/tools/fitness-test/` (`FitnessTestApp.tsx`, `TestCard.tsx`, `Summary.tsx`, `Radar.tsx`, `ui.tsx`) |
| v1 checks | `scripts/check-fitness-test.mjs`; seed scripts in `scripts/fitness-test/` |
| Pages | `src/app/tools/fitness-test/` (landing, `import/`, `import/[token]/`, `methodology/`, `og/`) |
| API | `src/app/api/fitness-test/*` (v1), `src/app/api/fitness-profile/{imports,imports/claim,contributions}` (v2) |
| Import, validation, Half 1 scorer | `src/lib/fitness-profile/` (`import-handler.ts`, `signing.ts`, `crypto.ts`, `validate.ts`, `semantic.ts`, `pipeline.ts`, `score/`) |
| Population layer (2b) | `src/lib/fitness-profile/population/` (`config.ts` constants, `items.ts`, `model.ts`, `copy.ts`); table loader `src/lib/reference-data/client.ts` |
| Import UI | `src/components/tools/fitness-test/import/` (`PopulationSections.tsx`, `useReferenceTables.ts` for 2b); methodology `#population-model` is `PopulationModel.tsx` |
| Contract | `src/lib/contracts/fitness-profile.schema.ts` → `public/schemas/fitness-profile-1.0.json` (immutable) |
| Movement library | data `src/data/movement-library/`, code `src/lib/movement-library/`, output `public/data/movement-library/`, MCP sync `tools/sync/` |
| Reference data | code `src/lib/reference-data/`, registry `src/data/reference-data/sources.ts`, tables `public/data/reference/`, build `scripts/reference-data/` |
| Database | `src/db/schema.ts` (`fitness_test_*`, `fitness_profile_*`) |
| Tests | `tests/fitness-profile/`, `tests/reference-data/`, `tests/movement-library/`; fixtures in `tests/fixtures/` (synthetic only), golden snapshots in `tests/fixtures/fitness-profile/golden/` (`scripts/fitness-profile-golden.ts`) |

## Glossary

- **Rx / Scaled:** whether a workout was done as written. Rx/Scaled is per workout, not per movement.
- **RX standard:** CrossFit's default movement standard (D-011), not a gym's variant.
- **Ladder / step:** a movement's scaling progression, easiest to hardest, with stable step ids. Difficulty runs 0–140 and RX = 100. The order is sourced; the numbers are ShredStack judgment.
- **Readiness tier:** Not started, Building, Close, RX sometimes, RX reliable, Beyond RX.
- **Lens A / B / C:** a load compared with that workout's prescribed RX, with the common RX load for the movement, or with the athlete's own max.
- **SEI (strength-endurance index):** the load used for a multi-rep set as a share of 1RM, compared with the expected share for that rep count.
- **e1RM:** estimated 1-rep max (Epley) from a made set of 5 or fewer reps.
- **Bucket:** sex × age group (× 10-lb bodyweight band for lifts) in a reference table.
- **Primary / context source:** the one table whose percentile counts, and other tables shown alongside it for information.
- **Domain:** one of v1's radar axes. Six skill domains (strength, power, stamina, cardio, coordination & accuracy, gymnastics) plus three energy systems (phosphagen, glycolytic, oxidative).
- **Model estimate:** a number from ShredStack's own model rather than measured data (for example, gymnastics tier bands, domain scores, the overall range).
- **Likely range:** ±1 standard error (about 68%) around a domain score or the overall, shown instead of one sharp number.
- **Floor (lower bound):** an e1RM from a class strength-part set that wasn't a max effort, shown as "at least".
- **`MIN_N` / `EARLY_MIN_N`:** 30 people for a full percentile, 10 for an "early read" (community data only). Both are in `src/lib/fitness-test/config.ts`.
