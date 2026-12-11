# Movement library and the fitness-profile contract

**Status:**
- Data, schemas, build and the MCP sync tool: **built**. Current version **2027.02** (2026-12-11); 2027.01 and 2026.12 are still published and accepted (D-156).
- Contract `shredstack.fitness-profile` **1.2**: **built on the site** (2026-12-11), alongside 1.0 and 1.1. The MCP doesn't emit it yet. Plan: [plans/contract-1-2.md](plans/contract-1-2.md) (D-151 to D-158, Proposed).
- Contract **1.1**: **built** (2026-12-11). Plan: [plans/contract-1-1.md](plans/contract-1-1.md) (Done; D-140 to D-150).
- Browsable pages (`/tools/crossfit-movements`): **built** (Phase C, 2026-12-11; D-123 to D-134 are Proposed). Plan: [plans/movement-pages.md](plans/movement-pages.md) (Done).

## What it is

The data backbone that the fitness profile, the PushPress MCP's classifier and the movement pages all read (D-009):

- **Movements:** 20 gymnastics and bodyweight movements, each with a scaling **ladder** (stable step ids, easiest to hardest, including beyond-RX steps), the RX standard, prerequisites, drills, sources, and weights over CrossFit's 10 general skills (`domains`).
- **Tables:**
  - abbreviations;
  - band vocabulary;
  - loaded movements, with fallback common RX loads and the related lift (19 in 2027.02);
  - basic movements (17 in 2027.02, D-151): cardio, bodyweight accessories, carries and sleds, recognized and counted but not scored;
  - lifts (21 slugs in 2027.02);
  - the benchmark catalog (17 named benchmarks, the 5 test-week tests, 12 monostructural tests);
  - comment signals (PR, struggle, pain);
  - the sources registry.
- **Indexes** precomputed at build time (alias → step, movement, loaded movement, basic movement, lift, benchmark), so the MCP only does lookups.

**The honesty rule:** the ladder *order* comes from CrossFit's published progressions and scaling guidance, cited per movement. The *difficulty numbers* (0–140, RX = 100) are ShredStack judgment, labelled as such, and will be recalibrated from import data ([scoring-model.md](scoring-model.md#calibration-later)).

## Where things are

| What | Where |
|---|---|
| Source YAML | `src/data/movement-library/movements/*.yaml`, `src/data/movement-library/tables/*.yaml`, `library.config.ts` |
| Changelog | `src/data/movement-library/CHANGELOG.md` (every version gets an entry) |
| Zod schemas (single source of truth for types and JSON Schema) | `src/lib/movement-library/schema.ts` |
| Load, validate, build | `src/lib/movement-library/` (`load.ts`, `validate.ts`, `indexes.ts`, `build.ts`), CLI `scripts/build-movement-library.ts` |
| Published output | `public/data/movement-library/<version>.json` and `.sha256` for 2026.12, 2027.01 and 2027.02, `latest.json` (2027.02); `public/schemas/movement-library-<version>.json` |
| The import contract | `src/lib/contracts/fitness-profile.schema.ts` → `public/schemas/fitness-profile-1.0.json`, `fitness-profile-1.1.json` and `fitness-profile-1.2.json` (the build writes every version) |
| Which library a profile scores against | `src/lib/fitness-profile/bundled-library.ts` (`libraryFor`, `ACCEPTED_LIBRARY_VERSIONS`, D-147, D-156) |
| MCP sync | `tools/sync/sync_movement_library.py` + `tools/sync/README.md` (Python, since the MCP repo is Python) |
| Movement pages (Phase C) | page data `src/lib/movement-pages/` (`view.ts`, `copy.ts`, `current-step.ts`, `bundle.ts`, `sitemap.ts`); components `src/components/tools/movements/`; routes `src/app/tools/crossfit-movements/` |
| Tests | `tests/movement-library/`; the pages: `tests/movement-pages/` |

**Commands:**

    npm run movement-library:build    # writes the bundle, checksum, latest.json and schemas
    npm run movement-library:check    # runs in prebuild and vercel-build; fails if a published file would change

## Versioning (D-027, D-028)

- **Version format:** `YYYY.MM[.patch]`.
  - **Patch** (`2026.12.1`): aliases, copy fixes, new sources; step ids unchanged.
  - **New month:** new movements, new steps, changed difficulty values.
- **Published files never change.** CI fails if they do; ship a new version instead.
- **Step ids are permanent.** Retire a step with `deprecated: true` and `replaced_by`.
- **The importer accepts every published library version** (2027.02, 2027.01, 2026.12) and scores each profile against its own (D-147, D-156). Any other version is scored against the current library, with the review screen's mismatch notice ("please re-export").
- **The bundle's own shape** has a version too (`schema_version`): 1.1 from 2027.02 adds the optional `tables.basic_movements` and `indexes.alias_to_basic_movement`, so older bundles still parse.
- **A published contract is immutable** once on main: 1.0, 1.1 and 1.2 never change. Any change, even an additive one, is a new schema version, which must stay backward compatible, and both repos must agree on it. The importer reads 1.0, 1.1 and 1.2; any other `schema_version` gets the "export it again" screen (D-145).

## The contract and the MCP

- **Who produces it:** the MCP's `export_fitness_profile` tool builds the profile JSON deterministically, and `resolve_profile_items` applies the member's review answers. Claude never hand-writes the file (D-010).
- **How it arrives:** file mode (download and upload) and link mode (a signed server-to-server POST, then a one-time claim link) both work; link mode is built on both sides (D-150). Contract: [import-endpoint-contract.md](import-endpoint-contract.md).
- **Classification rules the MCP follows:**
  - Rx/Scaled is per workout.
  - A Scaled score whose comment names a different movement means this movement was probably Rx (medium confidence).
  - Scaled with no comment → unknown → needs review.
  - A load number in a comment applies to the next loaded movement; `"` means a box height.
  - Never upgrade a movement to RX without evidence.
- **Pinned copy:** the MCP vendors the library with the sync script and verifies its checksum, never fetching it at runtime (D-029).

**Contract 1.1** (D-140 to D-143) adds two optional fields to 1.0; a 1.0 file scores exactly as before:
- **`exclusion_reason`** on each exposure: `"not_reached"`, `"skipped"` or `"pain"` (the first that applies), null when it counts. Only pain is offered back on the review screen; without a reason (1.0), a pain note is the clue, as before.
- **`prescribed_rx_by_sex`** on each load block: the workout's `{female, male}` RX pair in the block's unit, or null. When the export didn't know the athlete's sex, ShredStack judges heavy RX from it once the athlete says (`heavyRx`, ratio 1.2 as the MCP's).
- The corrected wording of `summary.current_step_candidate` (a plain count, not decayed).
- Left out: `source` / `quality` on entries for self-report (manual entry doesn't send a profile).

**Contract 1.2** (D-154, D-155) adds a required `basic_movements` array to 1.1: per basic-movement slug, the workouts that prescribed it, `last_seen`, and totals (`reps`, `distance_m`, `calories`, `duration_s`, each null unless computable). They're shown on the review screen and not scored. `other_movements` keeps its meaning: what the export found but couldn't match.

**Which table a prescribed movement belongs to** (D-152), in order:
1. a ladder movement's name;
2. a loaded movement;
3. a basic movement;
4. otherwise, `other_movements`.

Step aliases read what was done when a ladder movement was prescribed. So a prescribed ring row is the basic `ring-row`, while "ring rows" in the note on a pull-up workout is the `pu.ring-row-*` step.

## Open items

- Open frequency per movement is left out until it's checked against games.crossfit.com.
- The bike benchmarks (1-minute max calories, 50 calories) were ShredStack's choice.
- `clean` and `squat-clean` overlap. Members usually mean a squat clean by "clean", but it can also mean a power clean (Sarah, 2026-12-10). 2027.01 leaves the data as it is (D-146): an unqualified "clean" stays `clean`, and population lookups never treat either as a clean and jerk (D-044).
- The movement pages and the questionnaire's ladder pickers still read 2026.12 (D-148): moving them needs a way to show a retired step (`pis.heel-wrapped`) and a reviewed cue for `hspu.abmat`.

## 2027.02 (2026-12-11, D-151 to D-153)

- **Basic movements** (17):
  - cardio: run, row, bike, ski, single-under;
  - bodyweight: air squat, lunge, step-up, sit-up, V-up, hollow rock, plank, hip extension, ring row, jumping pull-up;
  - carries and sleds.

  Domain weights are ShredStack judgment. `related_step` links four of the five that are also ladder steps (single-under, step-up, sit-up, jumping pull-up); ring row has none because the pull-up ladder has two ring-row steps.
- **Loaded movements:**
  - clean and jerk (Grace's load);
  - jerk;
  - sumo deadlift high pull (Fight Gone Bad's load);
  - ground-to-overhead;
  - kettlebell movements (the swing's load, ShredStack judgment);
  - Turkish get-up;
  - dumbbell presses, folded into `dumbbell-generic`.

  Where no source gives a common RX, there's none, and lens B is skipped.
- **Lift `jerk`:** style not stated.
- Every entry is in `src/data/movement-library/CHANGELOG.md`.

## 2027.01 (2026-12-11, D-146)

- **New step:** `hspu.abmat`, "Handstand push-up to AbMats", difficulty 80, between the negative and kipping on the HSPU ladder. ShredStack judgment: a common gym scale, not in the cited CrossFit progressions. Not on the strict HSPU ladder.
- **Aliases** from how members write notes (labelled member shorthand): tuck holds, wall shoulder taps, pike push-ups on the floor or a box, foot locks on a legless climb, low-ring muscle-up transitions, practice double-unders, assisted and box pistols. A bare "pike push-up" now means the floor version.
- **Retired:** `pis.heel-wrapped` (`deprecated`, `replaced_by: pis.assisted`): not in the cited sources, and its cue described the assisted step. Its id stays, so old profiles resolve.
- Every entry is in `src/data/movement-library/CHANGELOG.md`.

## Phase C: the browsable pages

**Built** (2026-12-11). Plan and how it went: [plans/movement-pages.md](plans/movement-pages.md). Decisions D-123 to D-134 (Proposed).

- **`/tools/crossfit-movements`:** the index, a registered tool (`crossfit-movements` in `src/data/tools.ts`, D-123). Search and a category filter run in the browser over the page's own data (D-131); without JavaScript every movement is listed.
- **`/tools/crossfit-movements/[slug]`:** one static page per published movement (`generateStaticParams` over the bundle, `dynamicParams = false`, so any other slug is a 404). In order: breadcrumbs, the "Free tool" badge, quick answer, the RX standard (and its notes), the ladder, "Find your step" (links to the fitness test), prerequisites with the strength of their evidence, drills, "Not here yet", FAQ, sources, more movements in the category, related tools.
- **Content** comes only from the published bundle (`src/lib/movement-pages/bundle.ts`). Everything the library doesn't hold is in `src/lib/movement-pages/copy.ts`, labelled ShredStack judgment (D-124). Where the library is silent:
  - **Next-step criteria per step:** none; one general sentence, labelled judgment, plus the profile's rule and the sourced prerequisites (D-125).
  - **Drills** belong to the movement, not to a step; each step's panel links to them.
  - **Open frequency** is absent in 2026.12 and **prevalence** waits on Phase 4: both show as "not yet" lines (D-126).
  - **`pis.heel-wrapped`** keeps its place on the ladder (the pages still read 2026.12, D-148), with its cue held back (`CUE_NOT_YET`, D-126). 2027.01 retires it.
  - Not shown: `domains` weights, `ambiguous_with`, and the tables.
- **The ladder** (`MovementLadder.tsx`): one button per step (`aria-expanded`, `aria-controls`, a visible focus ring), easiest first, the RX step open. Badges: RX standard, RX variant (`variant_of`), Beyond RX; a step shared from another ladder links to it. Each panel: the cue, other names, the next-step sentence and the difficulty (labelled judgment, D-134). Closed panels stay in the HTML.
- **"You are here"** (D-127): the ladder takes an optional `currentStepId`. `LadderWithProfile.tsx` fills it after load from this browser's import and answer store, with the results page's scorer, only when one of them exists. Read-only, never sent; the static HTML has no mark.
- **SEO** (D-129, D-130): one canonical page per movement; `Article` + `BreadcrumbList` + `FAQPage` JSON-LD per movement, `ItemList` on the index; sitemap entries; share images from the og card code.
- **No third-party script** on these pages (D-128).
