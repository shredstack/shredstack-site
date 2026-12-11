# Plan: fitness-profile contract 1.1 and movement library 2027.01

**Status:** Done (2026-12-11), not yet deployed. Every open question is a Proposed decision, D-140 to D-149 in [decisions.md](../decisions.md), built the conservative way; D-150 is a fact. The PushPress MCP side is built in the same change on its own branch (its `docs/README.md` carries the short version of this plan). Deploy the site first (D-149).

## Goal

Two things the MCP's Phase 3 review queued ([movement-library.md](../movement-library.md), "Proposed for contract 1.1" and "Open items"):

1. **`shredstack.fitness-profile` 1.1**, additive and backward compatible (D-028): an exact exclusion reason, the workout's RX loads for both sexes, and the corrected wording of `summary.current_step_candidate`.
2. **Movement library 2027.01**: the AbMat HSPU step the MCP has been waiting for (`exposures.NO_STEP_YET`), the step aliases the MCP carries as a stopgap (`exposures.LOCAL_STEP_ALIASES`), and the open items (`pis.heel-wrapped`, `clean` / `squat-clean`).

Also: the docs still call MCP link mode "to do". It's built on the MCP side (`shredstack.py`, "Link mode for send_fitness_profile"), with the file-mode note pointing at `/tools/fitness-test/import`. The docs are corrected here.

What doesn't change:
- `public/data/movement-library/2026.12.*`, `public/schemas/movement-library-2026.12.json` and `public/schemas/fitness-profile-1.0.json` (byte-identical; the build now re-checks the 1.0 schema from Zod on every run);
- how a 1.0 profile scores: every Half 1, population and community golden stays byte-identical;
- `MODEL_VERSION` (D-144), `CONSENT_VERSION`, `LINK_CONSENT_VERSION`;
- the database: a 1.1 profile is stored as it arrives (encrypted, for the claim link), and `fitness_athlete_sources.schema_version` is `varchar(8)`, so "1.1" fits. No migration;
- the reference tables and the community table format;
- the movement pages and the questionnaire's ladder pickers, which stay on the 2026.12 bundle for now (D-148).

## Settled before building (each is a Proposed decision)

| # | Question | Built (conservative) | Alternative |
|---|---|---|---|
| D-140 | What 1.1 adds | Three optional fields: `exclusion_reason` on exposures, `prescribed_rx_by_sex` on load blocks, and the corrected description of `current_step_candidate`. No `source` / `quality` on entries: no producer writes self-report into the contract (D-091) | Required fields; or `source` / `quality` now |
| D-141 | What each exclusion reason means | `not_reached` (a capped workout the movement wasn't surely reached in), `skipped` (the note says it was skipped, the member skipped its question, or no answer could change it and it stayed unknown), `pain` (excluded only because of a pain note). Precedence `not_reached` > `skipped` > `pain`; `null` when not excluded | A fourth value for "unknown, not asked" |
| D-142 | What `exclusion_reason` changes in scoring | Present on an excluded exposure: only `pain` is offered back ("Count it anyway") and counted as pain. Absent (every 1.0 profile): today's inference from `pain_signal` | Ignore the field and keep inferring |
| D-143 | What `prescribed_rx_by_sex` changes in scoring | Used only when `prescribed_rx` is null (sex unknown at export), there's no bodyweight rule, and the athlete gives their sex on the site: heavy RX is recomputed from the pair against the common RX (the load's own, else the library's default for that sex), for the heavy count, lens B's weighting and the saved `heavy_rx` flag | Show it only, never score it |
| D-144 | `MODEL_VERSION` | Unchanged. A 1.0 profile scores byte-identically; a 1.1 profile only adds information a 1.0 file didn't carry | Bump to `2.0.0-alpha.5` |
| D-145 | Validation and unknown versions | Upload, claim link and endpoint accept 1.0 and 1.1, each against its own strict schema. Any other `schema_version` is one issue on `schema_version` naming the versions we read, shown on the existing "export again" screen (422 `schema_rejected` at the endpoint, its message now naming both versions). Athlete saves accept `schema_version` 1.0 or 1.1 | Validate unknown versions against the newest schema |
| D-146 | Library 2027.01 contents | `hspu.abmat` (difficulty 80, ShredStack judgment: no cited CrossFit source); the MCP's local step aliases (member shorthand, ShredStack judgment); bare "pike push-up" means the floor version only; `pis.heel-wrapped` retired (`replaced_by: pis.assisted`); `clean` / `squat-clean` get a note in the docs, not a data change | Two AbMat steps by count; keep heel-wrapped; alias "clean" to `squat-clean` |
| D-147 | Which library a profile scores against | Its own, when it's the current or the previous version (2027.01, 2026.12), so a 2026.12 profile scores exactly as before. Any other version keeps today's path (the current library, with the mismatch notice) | Score everything against the current library |
| D-148 | Movement pages and questionnaire pickers | Stay on the 2026.12 bundle until the pages show retired steps and the new step's cue is reviewed. Everything else (manual entry, questionnaire scoring, saves, the community build) uses the current library | Move them to 2027.01 now |
| D-149 | Cut-over and deploy order | The site first (accepts 1.0 and 1.1, serves both library versions), then the MCP (re-vendored, emits 1.1). An old MCP and the new site work as today. A new MCP and the old site fail cleanly: 422 `schema_rejected`, so the MCP returns the file with a warning; that file then uploads once the site deploys | Ship together |
| D-150 | Link-mode status in the docs | Link mode is built on both sides; the docs say so | (none) |

## Design

### The contract (`src/lib/contracts/fitness-profile.schema.ts`)

- The 1.0 objects are unchanged. 1.1 extends them (`ExposureSchema11`, `LoadBlockSchema11`, `MovementSummarySchema11`, `MovementEntrySchema11`, `FitnessProfileSchema11`), so the 1.0 JSON Schema is byte-identical and the 1.0 shape accepted is the same.
- `FitnessProfile` (the type every module reads) is the 1.1 shape with `schema_version: "1.0" | "1.1"`; a parsed 1.0 profile fits it, because every new field is optional.
- `PROFILE_SCHEMAS` maps each version to its schema. The library build writes every version's JSON Schema, so a change to 1.0's Zod would fail `movement-library:check`.

### Scoring (`src/lib/fitness-profile/score/`)

- `exclusionKind(e)`: `pain` or `left_out`, from `exclusion_reason` when the field is present, else from `pain_signal` (today). Used by the scorer and the review screen, so what's offered back and what's counted agree.
- `heavyRx(load, sex, def)`: the file's `heavy_rx`, or (1.1 only, D-143) the pair's. `HEAVY_RX_RATIO` (1.2) is the contract's own rule (the schema's `heavy_rx` description).

### Library versions (`src/lib/fitness-profile/bundled-library.ts`)

- `bundledLibrary(version?)`: the current version by default; `ACCEPTED_LIBRARY_VERSIONS` (current, previous); `libraryFor(version)`: that version's view when accepted, else the current one.
- The import page, review, results and the import's evidence use `libraryFor(profile.generator.library_version)`.

### Library data (2027.01)

| Change | Where | Source |
|---|---|---|
| `hspu.abmat`, "Handstand push-up to AbMats", difficulty 80, between the negative (65) and kipping (100) | `handstand-push-up.yaml` | ShredStack judgment: a common gym scale that members write in PushPress notes ("to 2 abmats"); not in the cited CrossFit progressions. Not added to the strict HSPU ladder, where "strict to AbMats" could sit on either side of kipping |
| L-sit tuck, wall shoulder taps, floor pike push-ups, box pike, foot-lock climbs, assisted and box pistols, low-ring transitions, double-under practice | the step's YAML | ShredStack judgment: member shorthand the MCP reads in notes (its `LOCAL_STEP_ALIASES`) |
| Bare "pike push-up" / "inverted push-up" → `hspu.pike-floor` only ("on a box" says when it isn't) | `handstand-push-up.yaml` | ShredStack judgment (MCP handoff) |
| `pis.heel-wrapped` retired, `replaced_by: pis.assisted` | `pistol.yaml` | Not in the cited CrossFit sources; its cue described a little help at the bottom, which is the assisted step |
| `clean` / `squat-clean` | docs note only | D-044 stands: neither is a clean and jerk |

## Later (with the reason)

- Move the movement pages and the questionnaire pickers to the current library (D-148): the pages need a way to show a retired step, and the AbMat cue wants a review.
- AbMat steps by count (`hspu.abmat-1`, `-2plus`) or a structured AbMat count, if imports show the single step is too coarse.
- AbMat on the strict HSPU ladder.
- More shorthand as library aliases (`jbmu`, `ww`), and whether "seated L-sit" maps anywhere.
- A structured `ambiguous_with` for lifts (`clean`), which needs a library schema change.
- Load the previous library bundle only when a previous-version profile is opened (today both bundles ship with the import page).
- A third-party generator that writes `source` / `quality` (D-140's alternative).
- A browser check of a 1.1 upload with `next dev` (none was run for this change; the import code paths are covered by tests and the cross-repo check).
- The MCP's copy of `sync_movement_library.py` differs from `tools/sync/` only by its ruff formatting and two `noqa` comments; bring them back in line.

## How it went

- **Site.** The contract, validation, scoring, the two bundles and the docs went as designed. 373 tests pass (361 before, plus `tests/fitness-profile/contract-1-1.test.ts` and two plural tests). Every existing golden (Half 1, population, community) is byte-identical, also after regenerating them all; one new golden, `half1-v1-1-synthetic-unknown-sex.json`, pins the 1.1 fields across the three athletes. The 2026.12 files and `fitness-profile-1.0.json` are byte-identical, checked by hash. No migration, no dependency.
- **Fixes along the way.** The golden harness and the per-version tests had assumed one library, so they now take `libraryFor` per fixture. "1.1" had been the validation test's example of an unknown version; it's "1.2" now. The contract's `ExclusionReason` type became `ProfileExclusionReason`, since the scorer already had one. The index builder's plural had added a plain "s" to every last word ("on a boxs", "snatchs", "filthy fiftys"); before merging, `pluralize` learned "es" and "ies", and 2027.01 was rebuilt. 84 index keys changed spelling, each with the same value; 2026.12 keeps its published keys.
- **MCP.** The 2027.01 re-vendor made every stopgap alias redundant: the library maps each phrase to the same steps (as a set; its index is sorted), so `LOCAL_STEP_ALIASES` is empty. AbMat HSPU is `hspu.abmat` on the HSPU ladder at high confidence (a named step, the whole comment kept as evidence with the AbMat count); strict HSPU keeps it off the ladder. The MCP golden changed only by the version bumps, `exclusion_reason: null` on its 30 exposures (none excluded in that history), `prescribed_rx_by_sex` on its 10 load blocks, two AbMat results now at `hspu.abmat` (so that movement's highest and current step), and the new step in a review item's options.
- **Cross-repo check** (synthetic scores, no network): the MCP's 1.1 output validates, reviews and scores on the site, against 2027.01. A capped workout's not-reached movements with a pain note are no longer offered back as pain, AbMat HSPU counts, and heavy RX is recomputed from the pair when the export didn't know the athlete's sex. The MCP's 1.0 output (its `main`) scores byte-identically on the site's `main` and on this branch. A signed link-mode send from the MCP's own code (a fake secret) verified in-process with the site's handler: 201 and stored as 2027.01; a wrong secret gets 401 `invalid_signature`.
