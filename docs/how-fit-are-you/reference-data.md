# Reference data

**Status:** **Built** (Phase 2a, tables version 2026.12, built 2026-12-10). Phase 5 PR A added the Mandsager 2018 table (built 2026-12-11, D-173, D-175); PR C added NHANES 2011–2014 grip and Kjær 2016 push-ups and sit-and-reach (built 2026-12-11, D-201).

**Where things are:**
- code: `src/lib/reference-data/`
- source registry: `src/data/reference-data/sources.ts` (the only place attribution lives, D-014)
- tables and manifest: `public/data/reference/`
- build CLI: `scripts/reference-data/build.ts`

The population layer (Phase 2b) uses them: [scoring-model.md](scoring-model.md#population-layer-phase-2b). The results page loads them in the browser ([below](#loading-in-the-browser)).

## Sources

| Source (`source_id`) | Population label | Quality | Feeds (library slugs) | License |
|---|---|---|---|---|
| Kaggle "CrossFit Athletes" (`kaggle-crossfit-athletes`) | CrossFit Games athletes (2015 profiles) | 1.0 | back-squat, deadlift, clean-and-jerk, snatch (with 10-lb bodyweight bands); fran, grace, helen, filthy-fifty, fight-gone-bad, run-400m, run-5k | CC BY 4.0 per Kaggle. The origin is Sam Swift's March 2015 scrape of Games profiles; he asks to be referenced (D-030) |
| OpenPowerlifting (`openpowerlifting`) | Raw powerlifters, not CrossFitters | 0.7 | back-squat, bench-press, deadlift (with bodyweight bands) | Public domain; attribution requested |
| Mangine et al. 2018 (`mangine-2018`) | CrossFit Games athletes (2017 profiles) | 1.0 | fran, grace, helen (recomputed, D-033), filthy-fifty, fight-gone-bad; age groups u18 / 18–34 / 35+ only | CC BY 4.0 |
| Vickers & Vertosick 2016 (`vickers-vertosick-2016`) | Recreational runners who race | 0.7 | run-5k | Data CC0 (article CC BY 4.0) |
| Mandsager et al. 2018 (`mandsager-2018`) | Adults referred for a clinical treadmill test (Cleveland Clinic, 1991–2014) | 0.7, unused | none: "Among everyone your age" cardio only (estimated VO2max from run-5k or run-1-mile, in METs), never a domain (D-172) | CC BY (the article page: "an open access article distributed under the terms of the CC-BY License"; no version given) |
| Ostchega et al. 2011, NCHS NHSR 41 (`ostchega-2011`) | US adults without a condition or medication affecting pulse (NHANES 1999–2008) | 0.7, unused | none: Health and habits' resting heart rate only (metric `resting-hr`), never a fitness score (D-164) | Public domain (US government work; citation appreciated) |
| NHANES 2011–2014 grip test (`nhanes-2011-2014`) | US adults (NHANES 2011–2014, survey-weighted) | 0.7, in the overall among everyone only | none: "Among everyone your age" strength only (metric `grip-strength`, from the questionnaire's quick tests), never a CrossFitter domain (D-201) | Public domain (US government work), under the NCHS data user agreement (statistical use only, no attempt to identify anyone) |
| Kjær et al. 2016 (`kjaer-2016`) | Norwegian adults aged 20–64 (random sample, 2009) | 0.7, in the overall among everyone only | none: "Among everyone your age" stamina and flexibility only (metrics `modified-push-ups-40s`, `sit-and-reach`, from the quick tests), never a CrossFitter domain (D-201) | Article CC BY 4.0; data CC0 |

Licence quotes, URLs, versions and the date terms were checked are in the registry rows. ShredStack's own community table is the ninth source; it's built from saved data, not files ([below](#the-community-source-shredstack-community)). The methodology page's "Data sources & licenses" section is generated from the registry joined with the manifest.

### Built tables

From `public/data/reference/manifest.json`:

| `table_id` | Source | Kind / interpolation | Rows | Size | Notes |
|---|---|---|---|---|---|
| `crossfit-profiles-2015` | Kaggle | empirical quantiles, linear | 871 | ~314 KB | 423,006 rows read, 331,054 with sex; 11 metrics |
| `opl-raw-sbd` | OpenPowerlifting | empirical, linear | 1,275 | ~485 KB (~70 KB gzipped) | 4,086,070 rows read; 1,216,351 raw full-power |
| `mangine-2018-benchmarks` | Mangine | published percentiles, `z_linear` | 30 | ~11 KB | deciles from a normal model |
| `recreational-5k` | Vickers | empirical, linear | 14 | ~8 KB | 1,335 runners |
| `nhanes-rhr` | Ostchega | published percentiles, `z_linear` | 10 | ~5 KB | Tables 2 (men) and 3 (women): seated resting pulse at the 1st, 2.5th, 5th, 10th, 25th, 50th, 75th, 90th, 95th, 97.5th and 99th percentiles, adult rows 16–19, 20–39, 40–59, 60–79, 80+ (stored with an upper age of 120, like Mandsager's last row). Cells the report marks † (not estimated) are left out, so the 80+ rows lack some extremes. Each row's n as printed. Parsed from the cached PDF's text (`pdftotext -layout`), never typed. Listed in `NOT_FOR_FITNESS_TABLES` |
| `mandsager-2018-crf` | Mandsager | published percentiles, `z_linear` | 16 | ~6 KB | Table 2: peak estimated METs at the 25th, 50th, 75th and 97.7th percentiles, by sex × decade (18–19, 20–29 … 70–79, 80+); n = the whole study, 122,007, on every row (D-175) |
| `nhanes-grip` | NHANES 2011–2014 | empirical quantiles (survey-weighted), linear | 16 | ~14 KB | `MGDCGSZ`, NHANES's combined grip (best of each hand, added, kg), adults who completed the test on both hands, by sex × decade (18–19, 20–29 … 70–79, 80+; age 80 in the files means 80 and over). Percentiles weighted by the MEC exam weight ÷ 2 cycles (`weightedQuantile`); the tail rule still counts people. Every row has hundreds of people |
| `kjaer-2016-msmf` | Kjær | empirical quantiles, linear | 19 | ~11 KB | Additional file 2's person-level data: modified push-ups in 40 s and sit-and-reach (cm on the box, which reads `SIT_AND_REACH_FEET_CM` at the feet), by sex × the paper's 10-year groups. A group under `MIN_N` is served by the first merge in `KJAER.merges` that holds it; only women's push-ups need one (20–39 and 50–64). The paper's oldest group is 60–64. People without a push-up result (mostly women who couldn't do one with a straight body) are left out of that metric only |

### Not used, and why

| Source | Why |
|---|---|
| Concept2 online rankings | Its terms forbid commercial use of Logbook data without prior written consent. ShredStack runs affiliate links, so treat any use as commercial. Consent has been asked for and nothing is fetched until it arrives (D-031). Their ranking pages already print n and p25/p50/p75/p90, so a Concept2 table would be `published_percentiles` with `z_log` interpolation. |
| FRIEND VO2max norms | Not used yet (D-032, D-173). The 2015 tables are publisher copyright; the 2022 update is CC BY-NC-ND 4.0, so it waits for the authors' permission, which Sarah is asking for. If it comes, a FRIEND table replaces Mandsager for "Among everyone" as a new table version. |
| Strength Level | Its terms forbid automated access and derived standards (D-035). |
| parkrun, Running Level, RunRepeat, military tests | parkrun's and Running Level's terms prohibit this kind of reuse. RunRepeat gives only averages by sex, and the military tests are point scales, not percentiles. |

Excluded sources aren't listed on the site (D-037).

### Known caveats (say them in copy where they matter)

- **CrossFit 2015 is a keen population:** people who entered an Open from 2012 to 2015 and kept a profile. Every value is self-reported, and a lift may predate 2015. Benchmarks aren't marked Rx; Games profiles imply it.
- **The file's quirks:** it uses sentinel values 8,388,607 and 2,147,483,647 for "no value". 299 of the 426 400 m values over 300 s are mm:ss read as hh:mm (the plausibility ceiling removes them).
- **Powerlifters are 20–36% stronger** than CrossFitters at the same age ([research.md](research.md) §1). Their values are meet singles after a peak, with judged depth and a paused bench.
- **Mangine's deciles are normal-curve values:** mean ± z·SD, which gets the tails of skewed times wrong. Table 2's Helen rows are misaligned in the paper, so Helen is recomputed from the text. The printed 80th and 20th percentiles sit about 0.05 SD nearer the mean than exact normal quantiles.
- **Vickers' runners** are self-selected race-goers, faster than the general population. Women 50+ are served by a `35+` row.
- **Mandsager's group is a clinical one:** adults sent for a treadmill test at Cleveland Clinic (1991–2014), less fit than a healthy sample. Copy names the group every time and never calls it "the average American" (D-173). Its values are METs estimated from treadmill speed and grade at peak, not measured gas exchange, and Table 2 gives no count per row. Its rows are decades, not v1's age groups; the population layer maps one onto the other (`EVERYONE_AGE_ROW`, [scoring-model.md](scoring-model.md#among-everyone-your-age-cardio-fitness)).
- **NHANES grip is measured by trained examiners** on a calibrated dynamometer; a home dynamometer may read differently, and grip is one window on strength, not all of it. The table describes the US adult population (survey-weighted), not a fitness crowd.
- **Kjær's sample is small and a little keen:** 726 adults, 32% of those invited, better educated than those who didn't take part, so values may run high. Ages 20–64 only (older athletes get the nearest row with a note). Its push-ups are the study's own modified version in 40 s, not standard push-ups.
- **Ostchega's pulse is a seated, physician-counted wrist pulse** from NHANES 1999–2008, excluding people with a condition or medication affecting pulse. A watch's overnight resting heart rate usually reads lower, so the result carries a note (D-186). Its age bands (20–39, 40–59, 60–79) are wider than the Open's groups; the health layer maps one onto the other (`HEALTH_RHR_AGE_ROW`, [scoring-model.md](scoring-model.md#health-and-habits)). The generic lookup (`percentileOf`) can't serve a group that spans two of its rows, so the health layer picks the row itself.
- **No reference source** covers rowing, ski or bike; 16 of the 21 library lifts; 12 named benchmarks; or the mile ([roadmap.md](roadmap.md#what-the-tool-still-cant-show)). The community table fills these once enough athletes have saved ([below](#the-community-source-shredstack-community)).

## Table format

The zod schema is `src/lib/reference-data/format.ts`. Every object is strict, so an unknown key such as a name fails validation.

- **Path:** `public/data/reference/<source_id>/<table_id>-<version>.json`, plus `manifest.json` (sorted, written by the build).
- **Version:** `YYYY.MM` of the build, with `.N` for a second build in a month.
- **Immutable once on `origin/main`** (D-039). `npm run reference-data:check` fails if a published file changes. Rebuild as a new version instead.
- **Header fields:**
  - `format`, `format_version`, `table_id`, `version`, `source_id`, `kind`, `interp`;
  - `built`, `builder`, `builder_version`;
  - `raw[]`: file, sha256, url, source version, fetched date, how it was obtained;
  - `filters`: every constant used;
  - `cleaning[]`: rule, metric, dropped, of;
  - `min_n`, `tail_k`;
  - `metrics`: unit, direction, bodyweight, measure;
  - `notes`.
- **Rows:** `source_id, metric, sex, age_group, age_min, age_max, bw_band, n, q`.
  - `q` holds `[percentile, value]` pairs of the **value** distribution, ascending. The lookup applies direction: for times, faster is a higher percentile.
- **Units:** loads in lb, times in seconds, reps as counts, fitness in METs (`mets`, added for Mandsager without a `FORMAT_VERSION` bump, D-176), pulse in beats per minute (`bpm`, added for Ostchega the same way, D-180). Values are rounded to 0.1.
- **Tables that never feed fitness:** `NOT_FOR_FITNESS_TABLES` (`src/lib/reference-data/config.ts`) lists them (today `nhanes-rhr`; the quick-test tables are fitness tables, so they're in the golden header). `fitnessTableVersions()` (`src/lib/reference-data/attribution.ts`) leaves them out of the fitness goldens' table-version header, so adding one doesn't change a golden.
- **Never in a table:** names, athlete ids, profile URLs, affiliates, teams, regions, free text, meet names, or single-person rows. Identity columns are dropped as each raw row is read. The leak test checks every committed table's keys and strings.

## Buckets, minimum n and the tail rule

Constants are in `src/lib/reference-data/config.ts`. `MIN_N` and the age groups are imported from `src/lib/fitness-test/config.ts`, never copied.

- **Sex:** female / male (OPL's `Mx`, 202 rows, is dropped).
- **Age groups:** v1's `AGE_GROUPS`: u18, 18–34, 35–39, 40–44, 45–49, 50–54, 55–59, 60+.
- **`MIN_N` = 30:** a bucket below 30 is never written. Reference tables have no early reads (D-038).
- **Build-time merges** (ShredStack judgment), applied when a group is under 30:
  1. 55–59 + 60+ → `55+`;
  2. then 50–54 + `55+` → `50+`;
  3. then 35–39 … 60+ → `35+`.

  u18 and 18–34 never merge, and merges never cross sex.
- **Bodyweight:** 10-lb bands (`"150-159lb"`). A band under 30 is dropped (the lookup falls back to all bodyweights). Every (metric, sex) also gets an all-ages row and all-ages × band rows.
- **One value per person per bucket:** OPL keeps a lifter's best raw single in that age group; Kaggle keeps one row per athlete.
- **Quantiles:** Hyndman–Fan type 7 on the grid 1, 2.5, 5, 10, 15, …, 90, 95, 97.5, 99.
- **Tail rule:** a point is stored only if `n × min(p, 100 − p) / 100 ≥ TAIL_K` (5). So every stored value has at least 5 people beyond it: an n = 30 bucket stores p20–p80, and n ≥ 500 stores the full grid.

## Lookup

`src/lib/reference-data/lookup.ts`: `percentileOf(table, { metric, sex, ageGroup, bodyweightLb }, value)`.

- **Fallback** (D-040): `age_bw → age → all_ages_bw → all_ages → no_reference`.
  - The `age` level can be a merged row containing the athlete's group. The result's `ageGroup` then differs from theirs.
  - An unknown age skips to all-ages.
- **Between stored points:** linear for empirical tables; in probit space for published ones (`z_linear`, or `z_log` for a log value).
- **A value on a flat run** gets the run's midpoint (ties count half, as in v1).
- **Outside the stored range:** clamped to the outermost stored percentile and flagged `below_range` / `above_range`. Never extrapolated.
- **Result:** `{ status: "ok", percentile, n, level, ageGroup, bwBand, clamped?, source_id, table_id, version }` or `{ status: "no_reference" }`. Higher percentile is always better.
- **Nearest age group (D-047, D-063):** with `nearestAge: true` (the population layer always passes it), a known age group with no row of its own and no merged row containing it uses the table's nearest age group, `nearest_age_bw → nearest_age`, before all ages. Without the option the lookup behaves as above.

## Loading in the browser

`src/lib/reference-data/client.ts`:

- `tablesNeeded(metrics, failed)`: each metric's primary and context tables from `METRIC_MAP` (`src/lib/fitness-profile/population/config.ts`), plus the Mandsager table for the metric `peak-mets`, which the population layer asks for only when "Among everyone" can place a run, and `nhanes-grip` / `kjaer-2016-msmf` for the quick tests' metrics (`EVERYONE_MEASURES`), asked for only when that test is done, with a sex and an adult age (`everyoneMetricsNeeded`). The ~485 KB powerlifting table is needed only for a squat, deadlift or bench; Mangine only after the CrossFit table failed to load.
- `loadReferenceTable(id)`: fetches the bundled manifest's latest version of that table from `/data/reference/<path>` once per page, validates it with `TableSchema`, and checks its id and version against the manifest. A failure isn't cached, so Retry fetches again. This is the population layer's only network call.
- **Cache header** (`next.config.ts`): `/data/reference/:source/:file` is served `Cache-Control: public, max-age=31536000, immutable`, which is safe because a published version never changes (D-039). `manifest.json` isn't matched by that rule; the page uses the manifest bundled at build time anyway.

## The community source (`shredstack-community`)

**Built** (D-100 to D-109; plan [plans/community-percentiles.md](plans/community-percentiles.md), Done). ShredStack's own athletes, in this same table format, built nightly from saved data instead of raw files.

- **Code:** `src/lib/fitness-profile/community/` (`config.ts` constants and `COMMUNITY_METRICS`, `aggregate.ts`, `format.ts` with `CommunityTableSchema` and `communityTableProblems`, `build.ts`, `handler.ts`, `client.ts`); Postgres side `src/lib/fitness-profile/community-store.ts`; registry row `COMMUNITY_SOURCE` in `src/data/reference-data/sources.ts` (found by `referenceSource()`, kept out of `REFERENCE_SOURCES`, whose rows are tables built from files).
- **One table,** `community-profiles`, covering every library lift and every benchmark except the test week's (`COMMUNITY_METRICS`). Versions are `YYYY.MM.N`; `built` is the build date, the only date in it. `raw` is empty; `filters` records the rules below.
- **Who and what counts:** athletes whose `consent_version` is in `COMMUNITY_CONSENT_VERSIONS` (the current card), with a sex, never under 13 (D-100); `logged` evidence in an `import` source, lift sets and benchmarks only (D-101).
- **One value per person per bucket:** their best in the last `COMMUNITY_WINDOW_MONTHS` months. Lifts: the e1RM of a made, max-effort set of at most `COMMUNITY_E1RM_MAX_REPS` reps; Olympic lifts (cleans, snatches, jerks) singles only. Benchmarks: Rx, as written, single effort; rounds + reps become total reps from the library's reps per round; calories are a count (unit `reps`) (D-102).
- **Buckets** are the ones above, built by the same `buildEmpiricalRows` (with per-call metric definitions). Every age, merged and bodyweight row needs `MIN_N`. Only a metric's all-ages row may be an **early read** (`EARLY_MIN_N` to `MIN_N` − 1). The tail rule applies, and a row with fewer than two storable points isn't written, so in practice early reads start at n = 12 (D-103). `communityTableProblems` re-checks all of this before a table is stored and again in the browser.
- **Built** nightly by the daily cron, after retention (D-104); stored as snapshots in `fitness_community_snapshots` (migration `0026`); the newest `COMMUNITY_KEEP_SNAPSHOTS` kept, only the newest served. A build with nothing publishable stores an empty snapshot, so nothing older is served.
- **Served** by `GET /api/fitness-profile/community`: no parameters, the whole table, `COMMUNITY_CACHE_CONTROL` with an ETag, 404 when there's no table yet (D-105). `loadCommunityTable` fetches it once per page with no cookies and no referrer; `useReferenceTables` asks for it only when a result would use it (`communityNeeded`).
- **Quality weight** 0.7 in the registry (ShredStack judgment, D-106). How the population layer uses it: [scoring-model.md](scoring-model.md#community-percentiles).
- **Run it by hand on dev:** `npx dotenv -e .env.local -- npx tsx scripts/fitness-profile-community-build.ts --dev` (prints the counts line only). Production builds only in the cron.
- **Tests:** `tests/community/` (`aggregate`, `build`, `endpoint`; synthetic rows, in-memory stores, a fake clock) and the leak test there. The synthetic table the goldens use is `tests/fixtures/community/community-synthetic.json`, made by the aggregator from made-up athletes (`tests/community/fixture.ts`).

## Cleaning

Each rule is a named, labelled constant in `config.ts` (`OPL_*`, `KAGGLE`, `MANGINE`, `VICKERS`, `MANDSAGER`, `NHANES_GRIP`, `KJAER`):

- Values ≤ 0, non-numeric values or sentinels count as missing.
- There is **no statistical trimming** (it would move the tails we're measuring), only plausibility bounds.
- A rule that drops more than 5% of a metric fails the build unless it's marked as expected.
- OPL: Raw only, full-power (SBD) meets only, no DQ/DD/NS, tested and untested, all years (D-034). Age comes from `AgeClass` where it maps exactly onto a v1 group, otherwise from the integer age.
- Kaggle: sex values `Female` / `Male`; age 14–90; bodyweight 60–500 lb; per-lift bounds and bodyweight-ratio caps (which catch lb typed into a kg profile); snatch > clean and jerk → drop both; time and rep bounds.
- Vickers: races the runner called "very fast" or "very difficult" are excluded, as the authors did.
- NHANES grip: only people who completed the test on both hands (`MGDEXSTS`), aged 18 and over, with an exam weight; plausibility bounds on the value. SEQN joins the grip and demographics files in memory and is never written.
- Kjær: rows with no id (the sheet's blank rows) are skipped; the id is an in-memory dedupe key only. The sheet's heading codes sex F=0, M=1 (its "labels" sheet says otherwise; the heading matches the paper's counts). A missing test value drops that metric for that person only.
- Mandsager: nothing is dropped. The builder (`src/lib/reference-data/build/mandsager-2018.ts`) reads Table 2 from the saved PMC article page, checks its caption and column headings, parses "<x", "a–b" and "≥x" cells, checks that the groups are in order (Low ends where Below average starts, and each range sits below the next), and fails unless all 16 sex × decade rows are there. Its test parses a saved excerpt of Table 2 (`tests/fixtures/reference-data/mandsager-2018-table2.html`, CC BY, attributed in the file).

## Building and checking

    npm run reference-data:build -- --source <source_id> --built YYYY-MM-DD [--version 2026.12]
    npm run reference-data:check     # schema, manifest sha256, immutability, tail rule, min n; no raw data needed

- **Raw input:** `test_data/reference/<source_id>/` (gitignored), with a `RECEIPT.json` (url, fetched date, source version, how it was obtained, sha256 of every file). The build refuses a file whose sha256 doesn't match its receipt. `.xlsx` inputs (Kjær's Additional file 2) are converted with `scripts/reference-data/xlsx_to_csv.py`, and NHANES's `.xpt` files with `scripts/reference-data/xpt_to_csv.py` (standard library only; `python3 -I scripts/reference-data/xpt_to_csv.py <in.xpt> <out.csv> [--columns …]`, the columns in `NHANES_GRIP`). The four NHANES CSVs (grip and demographics for each cycle) are the build's input. PDF inputs (Ostchega) are read with `pdftotext -layout` (poppler), which the build needs on the path; the builder's test uses a committed excerpt of that text (`tests/fixtures/reference-data/ostchega-2011-tables-2-3.txt`, public domain).
- **Determinism:** no clock, randomness or locale. `built` is an argument; rows and keys are sorted; output doesn't depend on input row order.
- **Tests** (`tests/reference-data/`: `aggregate`, `builders`, `committed`, `csv`, `lookup`; synthetic fixtures only): determinism, leak, minimum n and merges, registry ↔ methodology anchors, lookup, and spot checks against published numbers.
- **Analysis scripts** (read-only; print aggregates only): `scripts/reference-data/metric-correlations.ts` (correlations between metrics) and `scripts/reference-data/age-vs-population.mjs` (medians by age row).
