# Plan: fitness-profile contract 1.2 and movement library 2027.02 (cardio and accessories)

**Status:** Done on the site (2026-12-11), not yet deployed. The PushPress MCP side isn't built yet: it's a separate change in that repo (the handoff is in "The MCP side" below). Every open question is a Proposed decision, D-151 to D-158 in [decisions.md](../decisions.md). Deploy the site first (D-158).

## Why

A real export's review screen said "Not in our library yet" for 28 movements, many of them in almost every class: run (112 workouts), row (80), bike (42), sit-up (26), air squat (24), lunge (23), clean and jerk (17), jerk (15) and more. The PushPress MCP had found every one of them; the counts are workouts it saw them in. It put them in `other_movements` because the library only knew:

- 20 gymnastics movements with ladders;
- 13 loaded movements.

Anything else (cardio, bodyweight accessories, carries, sleds, and several barbell and kettlebell movements) had nowhere to go. Sarah's call (2026-12-11): cardio and accessory work matter as much as gymnastics for overall fitness, so the library should know them.

Three different gaps were mixed in that list:

1. **Not in the library at all:** cardio, bodyweight accessories, carries, sleds, clean and jerk and jerk in a metcon, kettlebell movements, Turkish get-ups, SDHPs, ground-to-overhead, dumbbell presses.
2. **In the library, but only as a ladder step:** ring row, single-under, jumping pull-up, sit-up, step-up. The MCP looks a prescribed movement up by movement name, never by step name, so these fell through. Mapping them to the step would have been wrong anyway: the scorer reads `performed_step`, so a workout that *prescribes* ring rows would have counted as scaling a pull-up (D-152).
3. **In the library, but a different implement:** one "clean" and one "deadlift", most likely kettlebell versions; the MCP only matches a kettlebell to a kettlebell entry, and there wasn't a generic one.

## Settled before building (each is a Proposed decision)

| # | Question | Built (conservative) | Alternative |
|---|---|---|---|
| D-151 | Where movements without a ladder go | A new `basic_movements` table (bundle shape 1.1): slug, name, aliases, modality (cardio, gymnastics, weightlifting), `measures`, domain weights (ShredStack judgment), an optional `related_step`. 17 entries: run, row, bike, ski, single-under; air squat, lunge, step-up, sit-up, V-up, hollow rock, plank, hip extension, ring row, jumping pull-up; carry, sled | A ladder for each (needs sourced progressions we don't have), or squeeze them into loaded movements |
| D-152 | A prescribed movement that is also a lower ladder step | It's the basic movement (ring row, single-under, jumping pull-up, sit-up, step-up), not an exposure on the pull-up, double-under, GHD or box-jump ladder. Step aliases keep their job: reading what was done when the ladder movement was prescribed | Map it to the ladder with `prescribed_step` set to that step |
| D-153 | New loaded movements | `clean-and-jerk` (common RX 135/95 lb from Grace), `jerk` (no common RX), `sumo-deadlift-high-pull` (75/55 lb from Fight Gone Bad), `ground-to-overhead` (no common RX, no related lift), `kettlebell-generic` (KB clean, snatch, deadlift, goblet squat, press; 53/35 lb, the swing's, ShredStack judgment), `turkish-get-up` (no common RX). `dumbbell-generic` gains the press aliases. A new lift `jerk` (style not stated), like `clean` (D-146). Carries and sleds are basic, not loaded: their loads (one or two bells, a sandbag, a sled's own weight) can't be compared | Common RX loads for everything as ShredStack judgment |
| D-154 | What contract 1.2 adds | A required top-level `basic_movements`: per slug, the workouts that prescribed it, `last_seen`, and totals (`reps`, `distance_m`, `calories`, `duration_s`), each null when not computable. No per-workout detail or text. `other_movements` keeps its meaning: what the export found but couldn't match | Per-exposure entries under `movements` |
| D-155 | What basic movements change in scoring | Nothing. They're shown on the review screen ("Also in your training"), not scored, not saved with the athlete and not in the community table. `MODEL_VERSION` stays `2.0.0-alpha.4` | A training-volume signal in a domain now |
| D-156 | Which library versions are accepted | Every published version: 2027.02, 2027.01 and 2026.12. D-147's "current and previous" would have moved 2026.12 profiles to the current library, including ones a browser imported and re-scores on every visit | Keep D-147's two-version window |
| D-157 | Review-screen wording | "Also in your training (counted, not scored yet)" with each movement's workouts and totals; unmatched names become "Movements we couldn't match yet", with a note that we use them to grow the library | Keep "Not in our library yet" |
| D-158 | Cut-over | The site first (reads 1.0, 1.1, 1.2; serves 2027.02), then the MCP (re-vendors 2027.02, emits 1.2). An old MCP with the new site works as today; a new MCP with the old site gets 422 `schema_rejected` and falls back to the file | Ship together |

## Design

### The library (2027.02)

- **Schema** (`src/lib/movement-library/schema.ts`): `BasicMovementSchema`; `tables.basic_movements` and `indexes.alias_to_basic_movement`, both optional so the 2026.12 and 2027.01 bundles still parse. Bundle `schema_version` 1.1.
- **Data:** `tables/basic-movements.yaml` (new), `loaded-movements.yaml` and `lifts.yaml` (additions). Slugs match the plain slugs the benchmark catalog already used (`run`, `air-squat`, `sit-up`, `jumping-pull-up`).
- **Rules** (`validate.ts`, `indexes.ts`):
  - a basic slug is unique and isn't a ladder or loaded slug;
  - its `related_step` exists and isn't retired;
  - its domains sum to about 1, and its source exists;
  - a basic alias may also be a step alias (on purpose), but never a ladder or loaded movement's name.

### The contract (1.2)

`FitnessProfileSchema12` extends 1.1 with `basic_movements` (`BasicMovementEntrySchema`). 1.0 and 1.1 are byte-identical (`movement-library:check`). `FitnessProfile` carries `basic_movements` as optional, so every module reads all three versions.

### The site

- `bundled-library.ts`: all three bundles; `libraryFor` picks the profile's own.
- `library.ts`: `LibraryView.basic`.
- `semantic.ts`: an unknown basic slug is "Couldn't use" (kind `basic_movement`) and otherwise ignored.
- `review.ts`: `basicSummaries` and `basicLine`.
- `ReviewScreen.tsx`: the two lines above (D-157).
- `community/config.ts` and `population/config.ts`: the `jerk` lift is a community metric (made singles only) with the other jerks' domain weights.

## The MCP side (to build in `pushpress-mcp`)

1. Re-vendor 2027.02 with the sync script, which now also brings `fitness-profile-1.2.json`.
2. Read the basic-movement table into `Library`.
3. In `exposures.prescribed`, match each tag in this order:
   1. a ladder movement name;
   2. a loaded movement;
   3. a basic movement;
   4. otherwise, `other_movements`.

   Step aliases stay for reading notes.
4. Map a held kettlebell to `kettlebell-generic`, as a dumbbell maps to `dumbbell-generic` (`_HELD_GENERIC`).
5. Emit `schema_version` 1.2 with `basic_movements` totals. Each total is null unless every counted workout's value is computable.
6. Check why one "clean" and one "deadlift" fell through. They're probably a kettlebell, or a "clean pull" or "muscle clean".

## Later (with the reason)

- **Scoring basic movements** (D-155). A single cardio piece in a class (a 2k row, a 5k run) is already a benchmark when its whole part is that piece; volume inside a metcon says how often, not how well. Options to weigh once real 1.2 imports exist: a "training mix" card on the results page; an engine-volume note beside the cardio domain; pace from a part that is one piece.
- **Show basic movements on the results page**, not only the review screen. That needs them saved with the import, which today stores only scored evidence.
- **Common RX loads** for the jerk, Turkish get-up and ground-to-overhead, from the gym's own programming once the MCP reports it, or from a sourced benchmark.
- **An abbreviation target for basic movements** (`su` today expands to the double-under ladder's singles step).
- **The movement pages** list ladder movements only; basic and loaded movements have no page.
- **Lazy-load older bundles**: three now ship with the import page (D-147's Later item, now bigger).

## How it went

- 384 tests pass: 373 before, plus `tests/fitness-profile/contract-1-2.test.ts` (including a server render of the review screen) and `tests/movement-library/basic-movements.test.ts`.
- Every golden (Half 1, 1.1, population, community) is unchanged. The 2026.12 and 2027.01 bundles and the 1.0 and 1.1 schemas are byte-identical.
- Tests that used "1.2" or "2027.02" as made-up future versions now use "1.3" and "2099.01".
- The new lift `jerk` needed a community metric and community weights, because a test requires every library lift to have them.
- No migration. `fitness_athlete_sources.schema_version` is `varchar(8)`, and basic movements aren't saved.
- Not run: a browser check of the review screen with a 1.2 file (`next dev`). The MCP side doesn't exist yet, so no cross-repo check either.
