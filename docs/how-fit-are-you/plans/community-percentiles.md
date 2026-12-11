# Plan: community percentiles (roadmap item 2)

**Status:** Done (2026-12-10). Every open question is a Proposed decision, D-100 to D-109 in [decisions.md](../decisions.md), built the conservative way. What's true now lives in [reference-data.md](../reference-data.md#the-community-source-shredstack-community), [scoring-model.md](../scoring-model.md#community-percentiles), [data-and-privacy.md](../data-and-privacy.md#community-percentiles) and [product.md](../product.md); this plan is the record of how it was built. The consent card and the policy page stay **drafts** for Sarah and a privacy lawyer. Migration `0026` is applied to the dev branch only.

## Goal

From [roadmap.md](../roadmap.md#next), item 2: once saved athletes fill buckets, publish ShredStack's own percentiles in the reference-table format (source `shredstack-community`), built nightly from stored data, served as a cached, versioned, whole-table response, and shown with a **Community (n)** badge. Community data is the primary source only where no reference table exists (row, ski, bike, 15 of the 20 lifts, 12 named benchmarks, the mile), and a context line elsewhere.

## Settled before building (each is a Proposed decision)

| # | Question | Built (conservative) | Alternative |
|---|---|---|---|
| D-100 | Which people count | Only `fitness_athletes` rows whose `consent_version` is the current card (`COMMUNITY_CONSENT_VERSIONS`), with a sex, and never anyone under 13. Out: earlier sharers who haven't answered the card (D-070: migrated import sharers, v1 pre-ticked rows), signed-in v1 account rows (D-080), v1 seed rows, and yeses to an older card until they answer again | Count every "yes" to a D-055 card version, since every version named this purpose |
| D-101 | Which values count | Measured only: evidence with provenance `logged` in an `import` source. Self-reports (manual entry, the questionnaire) are left out; they already weigh less in scoring (`SELF_REPORT_PRECISION`). Test-week results keep feeding v1's own live percentiles | Include self-reports, flagged, or in a separate table |
| D-102 | Counting | One value per person per bucket: their **best** eligible value from the last `COMMUNITY_WINDOW_MONTHS` (24) months before the build. Lifts: e1RM (Epley) from made, max-effort sets of 5 reps or fewer, so class-set floors (D-062) are out; Olympic lifts (cleans, snatches, jerks) from made singles only (extends D-049). Benchmarks: Rx, as written, single effort; rounds + reps become total reps | The most recent value in the window |
| D-103 | Buckets and suppression | The reference format and buckets (sex × `AGE_GROUPS` × 10-lb band for lifts, the same merges). Age rows, merged rows and bodyweight bands need `MIN_N`; only the all-ages row may be an early read (`EARLY_MIN_N` to `MIN_N` − 1), as in v1 (D-004). The tail rule (`TAIL_K`) applies. A row with fewer than two storable points (n = 10 or 11 keeps only the median) isn't written, because the format needs two | Early reads at every level |
| D-104 | Building and storing | Nightly, in the existing cron after retention, in its own try block with counts-only logs. Snapshots in a new table `fitness_community_snapshots`; version `YYYY.MM.N`; a new snapshot only when the rows change; a build with nothing publishable writes an empty snapshot so nothing older is served; keep the newest `COMMUNITY_KEEP_SNAPSHOTS` (3) for rollback, and serve only the newest | Keep a month of snapshots |
| D-105 | Serving | `GET /api/fitness-profile/community`: no parameters, the whole table, `Cache-Control: public` with an ETag, 404 when there's no table yet. The browser fetches it with no cookies and no referrer and validates it with a strict schema (`CommunityTableSchema`: the reference format with `raw: []`) | A static file in blob storage (a new service, so no) |
| D-106 | Scoring | Community is primary only for metrics with no reference table, a context line elsewhere. A full community percentile (n ≥ `MIN_N`) feeds domains like a reference one, with the registry's `quality_weight` 0.7 and the usual match and item variances (row, ski, bike and the mile use the run variance); an early read is shown but never feeds a domain. Domain weights `COMMUNITY_WEIGHTS` (ShredStack judgment). Badges **Community · n = …** and **Community · early read · n = …**. `MODEL_VERSION` 2.0.0-alpha.4. With no community table, output is exactly alpha.3's | Early reads feed domains at reduced weight; or community never feeds domains |
| D-107 | Deletion | A deleted or expired athlete is gone from the next night's build (retention runs first). Published tables hold aggregates only: no ids, names, free text, workout ids, gym details or dates other than the build date. Said in data-and-privacy.md and the policy page. No `CONSENT_VERSION` bump: the card's "to build fairer comparisons for everyone, from real athletes" and the policy's "published only for groups of at least `EARLY_MIN_N` people" already cover it | Bump the card anyway |
| D-108 | Scope | v1's live route `/api/fitness-test/percentile` and `testPercentiles` stay exactly as they are; test-week rows don't enter the community table | Fold the test week into the nightly table later |
| D-109 | Risks accepted for now | Anyone holding an id can write plausible values (as in v1), so a determined person could skew a small bucket; daily snapshots could in principle be differenced. Mitigations now: minimum n, the tail rule, values rounded to 0.1, only the newest snapshot served, measured values only | Outlier screening, or noise, before launch (Later) |

## Design

### Code

| Part | Where |
|---|---|
| Metrics, windows, consent list, ids | `src/lib/fitness-profile/community/config.ts` |
| Pure aggregation (who and what counts, values, buckets via the reference builder) | `src/lib/fitness-profile/community/aggregate.ts`; `buildEmpiricalRows` in `src/lib/reference-data/aggregate.ts` gains optional per-call metric definitions and an all-ages minimum n (reference output unchanged) |
| Table schema (`raw: []`, source `shredstack-community`) | `src/lib/fitness-profile/community/format.ts` |
| Nightly build and pruning (pure, with a store interface) | `src/lib/fitness-profile/community/build.ts` |
| Postgres store | `src/lib/fitness-profile/community-store.ts` |
| Endpoint handler (pure) and route | `community/handler.ts`, `src/app/api/fitness-profile/community/route.ts` |
| Browser loader | `community/client.ts`, used by `useReferenceTables` |
| Scoring | `population/items.ts` (community lookups), `population/config.ts` (`COMMUNITY_WEIGHTS`), `population/copy.ts` |
| UI | `PopulationSections.tsx` (badge, early-read note, context line) |
| Registry | `COMMUNITY_SOURCE` in `src/data/reference-data/sources.ts`, found by `referenceSource()`, kept out of `REFERENCE_SOURCES` (which lists only tables built from files) |

### Database

One new table, additive only:

    fitness_community_snapshots(id serial, table_id, version, built date, athletes int, rows int,
                                sha256, body text NULL, created_at)
    unique (table_id, version)

`body` is the serialized table, or NULL for an empty build. `athletes` is a count.

### The build, step by step

1. Read consented athletes (D-100) joined with their `import` sources' `logged` evidence of kinds `lift_set` and `benchmark` for community metrics within the window. Athlete ids stay in memory as the dedupe key.
2. Turn each row into a value (D-102), drop what isn't eligible.
3. Bucket, dedupe, quantile, tail rule, merge and suppress (D-103), using the reference builder.
4. If the rows equal the newest snapshot's, stop ("unchanged"). Otherwise write the next version, then prune to the newest three.
5. Log counts only: athletes counted, rows written, version or "unchanged".

## Steps

- **A. Pure aggregation** with tests: eligibility, values, dedupe, quantiles, tail rule, suppression, merges, determinism, leak test.
- **B. Schema, migration, store, cron step** with tests (in-memory store, fake clock): versions, unchanged builds, empty builds, pruning, deletion between builds, counts-only logs. Migration generated, reviewed, applied to the dev branch only.
- **C. Endpoint and client loader** with tests: whole table, headers, 304, 404, no request data, schema validation.
- **D. Model integration and badges** with tests: community primary and context, early reads, `MODEL_VERSION`, byte-identical goldens without a community table, new goldens with a synthetic one.
- **E. Copy**: methodology, the policy page (draft), the FAQ, the copy scan.

## Tests

- Unit tests per stage, synthetic fixtures only, no database.
- Goldens: Half 1 and population goldens unchanged; new `population-community-*.json` goldens with a committed synthetic community table.
- Leak test: no athlete id, name, free text, month or day in a published table; strict keys.
- Browser checks (dev server, dev branch, 1280 and 375 px): seed synthetic athletes through the app's own save endpoints, run the build locally, check the endpoint, badges, early reads, context lines, deletion, and that a production build loads no third-party request on tool pages. Clean up through the app's Delete.

## Later (with the reason)

- **Outlier screening or noise** before real launch (D-109): needs real data to tune.
- **Self-reports** as a separate, labelled community table (D-101): wait until measured buckets exist to compare against.
- **Test-week results** in the nightly table (D-108): v1's live route works and has its own buckets.
- **`tested_now` values** (micro-tests): don't exist yet.
- **Lens B as a community percentile** (D-054): once enough `load_lens_b`-style points exist.
- **Calibration** of `COMMUNITY_WEIGHTS` and the community quality weight from real correlations.

## How it went

- **Stages A to E built as planned,** each with tests: 41 new tests (`tests/community/` and `tests/fitness-profile/population-community.test.ts`, plus one render test), 304 in all. The Half 1 and population goldens are byte-identical; new community goldens pin fixtures A and B with a synthetic table.
- **Reuse over copy.** `buildEmpiricalRows` took two optional per-call settings (metric definitions, the all-ages minimum), so the community table is built by the same code as the reference tables; `reference-data:check` and the reference tests are unchanged.
- **Found while building:**
  - The table format needs two points per row, and the tail rule leaves only the median at n = 10 or 11, so early reads start at 12 (D-103).
  - Rounds + reps are stored as rounds × 1000 + reps, which interpolates badly, so community values convert them to total reps.
  - The context-line copy lowercased its population label, which turned "ShredStack athletes" into "shredStack athletes"; names now keep their capital (other labels unchanged).
  - `REFERENCE_SOURCES` must list only tables built from files (a test requires each to have a built table), so the community source is a separate registry entry that `referenceSource()` also finds.
  - A test validates every JSON file under `tests/fixtures/fitness-profile/` as a profile, so the community fixture lives in `tests/fixtures/community/`.
- **Browser checks** (headless Chrome over the DevTools protocol, no npm packages; 1280 and 375 px): 32 synthetic athletes were saved on the dev branch through the app's own endpoints and the build was run with the script. The endpoint returned the whole table with no ids or months, a public cache header, an ETag and a 304 on revalidation. The page's only API request was one GET, with no cookie and no referrer. Front squat showed **Community · n = 32**, row 2000 m an early read (n = 14), back squat a community context line under its reference percentile, and Cindy (8 athletes) nothing. Deleting two athletes dropped them from the next build (32 → 30, and back squat from 12 to 10, which publishes nothing). Clean-up was through the app's Delete; dev ended with 0 athletes and one empty snapshot.
- **A trap for the next browser check:** `next start` reads `.env.production.local` ahead of `.env.local`, and the two point at different databases. Run browser checks against `next dev` (which reads `.env.local`), or confirm the branch the production server uses first. During this phase, the production-build check's requests (page loads, two community GETs and 30 deletes of synthetic ids that only ever existed on dev) went to the database in `.env.production.local`.
