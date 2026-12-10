# Movement library and the fitness-profile contract

**Status:**
- Data, schemas, build and the MCP sync tool: **built** (version 2026.12).
- Browsable pages (`/tools/crossfit-movements`): **planned** (Phase C).

## What it is

The data backbone that the fitness profile, the PushPress MCP's classifier and (later) the movement pages all read (D-009):

- **Movements:** 20 gymnastics and bodyweight movements, each with a scaling **ladder** (stable step ids, easiest to hardest, including beyond-RX steps), the RX standard, prerequisites, drills, sources, and weights over CrossFit's 10 general skills (`domains`).
- **Tables:**
  - abbreviations;
  - band vocabulary;
  - loaded movements, with fallback common RX loads and the related lift;
  - lifts (20 slugs);
  - the benchmark catalog (17 named benchmarks, the 5 test-week tests, 12 monostructural tests);
  - comment signals (PR, struggle, pain);
  - the sources registry.
- **Indexes** precomputed at build time (alias → step, alias → movement), so the MCP only does lookups.

**The honesty rule:** the ladder *order* comes from CrossFit's published progressions and scaling guidance, cited per movement. The *difficulty numbers* (0–140, RX = 100) are ShredStack judgment, labelled as such, and will be recalibrated from import data ([scoring-model.md](scoring-model.md#calibration-later)).

## Where things are

| What | Where |
|---|---|
| Source YAML | `src/data/movement-library/movements/*.yaml`, `src/data/movement-library/tables/*.yaml`, `library.config.ts` |
| Changelog | `src/data/movement-library/CHANGELOG.md` (every version gets an entry) |
| Zod schemas (single source of truth for types and JSON Schema) | `src/lib/movement-library/schema.ts` |
| Load, validate, build | `src/lib/movement-library/` (`load.ts`, `validate.ts`, `indexes.ts`, `build.ts`), CLI `scripts/build-movement-library.ts` |
| Published output | `public/data/movement-library/2026.12.json`, `2026.12.sha256`, `latest.json`; `public/schemas/movement-library-2026.12.json` |
| The import contract | `src/lib/contracts/fitness-profile.schema.ts` → `public/schemas/fitness-profile-1.0.json` |
| MCP sync | `tools/sync/sync_movement_library.py` + `tools/sync/README.md` (Python, since the MCP repo is Python) |
| Tests | `tests/movement-library/` |

**Commands:**

    npm run movement-library:build    # writes the bundle, checksum, latest.json and schemas
    npm run movement-library:check    # runs in prebuild and vercel-build; fails if a published file would change

## Versioning (D-027, D-028)

- **Version format:** `YYYY.MM[.patch]`.
  - **Patch** (`2026.12.1`): aliases, copy fixes, new sources; step ids unchanged.
  - **New month:** new movements, new steps, changed difficulty values.
- **Published files never change.** CI fails if they do; ship a new version instead.
- **Step ids are permanent.** Retire a step with `deprecated: true` and `replaced_by`.
- **The importer accepts the current and the previous minor version.** Older exports get "please re-export".
- **The `shredstack.fitness-profile` 1.0 contract is immutable** once on main. Any change, even an additive one, is a new schema version (1.1). That version must stay backward compatible, and both repos must agree on it.

## The contract and the MCP

- **Who produces it:** the MCP's `export_fitness_profile` tool builds the profile JSON deterministically, and `resolve_profile_items` applies the member's review answers. Claude never hand-writes the file (D-010).
- **How it arrives:** file mode (download and upload) works today. Link mode (server-to-server POST and claim link) is built on ShredStack's side; the MCP side is still to do. Contract: [import-endpoint-contract.md](import-endpoint-contract.md).
- **Classification rules the MCP follows:**
  - Rx/Scaled is per workout.
  - A Scaled score whose comment names a different movement means this movement was probably Rx (medium confidence).
  - Scaled with no comment → unknown → needs review.
  - A load number in a comment applies to the next loaded movement; `"` means a box height.
  - Never upgrade a movement to RX without evidence.
- **Pinned copy:** the MCP vendors the library with the sync script and verifies its checksum, never fetching it at runtime (D-029).

**Proposed for contract 1.1** (from the Phase 3 review of the MCP code, and the questionnaire draft):
- `exclusion_reason: "pain" | "not_reached" | "skipped" | null`;
- the workout's RX pair by sex, so heavy-RX survives an unknown sex;
- the corrected wording of `summary.current_step_candidate` (a plain count, not decayed);
- `source` / `quality` on entries for self-report.

## Open items

- `pis.heel-wrapped` ("heel-wrapped pistol") isn't in the cited CrossFit sources: confirm what it means or retire it in the next version.
- Open frequency per movement is left out until it's checked against games.crossfit.com.
- The bike benchmarks (1-minute max calories, 50 calories) were ShredStack's choice.
- `clean` and `squat-clean` overlap. Members usually mean a squat clean by "clean", but it can also mean a power clean (Sarah, 2026-12-10). Consider aliases or a note in the next patch. Population lookups never treat either as a clean and jerk (D-044).

## Phase C: the browsable pages (planned)

- `/tools/crossfit-movements`: an index with search and a category filter.
- `/[slug]`: one page per movement, generated statically. Contents:
  - quick answer, RX standard;
  - an interactive ladder: tap a step for cues, drills and "you're ready to try the next step when…";
  - prerequisites with the strength of evidence, Open frequency (once verified), population prevalence (Phase 4) and sources.
- The pages match the existing tool-page structure: breadcrumbs, a "Free tool" badge, quick answer, FAQ, sources, related tools.
- The ladder component takes an optional `currentStepId` for "You are here" when a profile is loaded.
- SEO: one canonical page per movement, with structured data where it fits.
