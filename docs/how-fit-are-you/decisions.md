# Decisions

Numbered and never rewritten. A change of mind is a new entry that says which one it supersedes. Statuses:

- **Decided**: agreed, and either built or binding on the next build.
- **Proposed**: recommended and waiting for a decision. The topic docs mark the matching section *Proposed*.
- **Superseded by D-xxx**: no longer in force.

Entries D-001 to D-046 were consolidated on 2026-12-10 from the earlier draft specs (v1 scorer, v2 design, movement library, Phase 3 import, Phase 2a reference data, Phase 2b answers). The dates are when each decision was made.

---

## v1 test-week scorer (2026-12-09)

- **D-001 · Decided.** The original points table is labelled the **2003** table: the PDF says "First Published in CrossFit Journal Issue 08 – April 2003". Constant: `ORIGINAL_TABLE_YEAR`.
- **D-002 · Decided.** For original points, an HSPU is comparable only as a deficit deep enough to bring the ears below the hands (the 2003 rule). A shallower deficit and head-to-floor HSPU aren't comparable. See `comparability()` in `src/lib/fitness-test/scoring.ts`.
- **D-003 · Decided, under review by D-055.** Test-week community contribution is **on by default (opt-out)**. The box is shown pre-checked before anything is sent, and unticking it deletes what that browser shared. *Why:* cold start; opt-in left the dataset empty.
- **D-004 · Decided.** An all-ages bucket with `EARLY_MIN_N` (10) to `MIN_N` − 1 (29) results gets an "Early read". Full percentiles start at `MIN_N` (30).
- **D-005 · Decided.** Bench (T1), Tabata squats (T3) and deadlift (T4) component percentiles pool every variant of their test, because they're done before the scaled movement (`POOLED_COMPONENTS`).
- **D-006 · Decided.** Seed rows are tagged `source = 'seed:<label>'` and may have an unknown age (all-ages buckets only). Re-importing a label is refused unless "Replace" is ticked.
- **D-007 · Decided.** Funnel analytics are first-party daily counters (`fitness_test_daily_counts`): no identifiers and no third-party events.

## v2 design (2026-12-10)

- **D-008 · Decided.** Extend `/tools/fitness-test` instead of building a new tool: several paths, one results page, one methodology page. Test-week results become one more evidence source.
- **D-009 · Decided.** The movement library is its own browsable tool (`/tools/crossfit-movements`) and the data backbone the profile reads.
- **D-010 · Decided.** ShredStack computes every score in one deterministic module. Claude and the PushPress MCP only extract and classify history into the fixed contract. *Why:* consistency across users and testability.
- **D-011 · Decided.** "RX" means **CrossFit's default standard** everywhere. A gym's modification of a programmed workout is recorded as a close variant (comparability 0.7), not as RX evidence.
- **D-012 · Decided.** Delivery: the MCP POSTs the profile server-to-server and hands back a one-time claim link. No ShredStack login. File upload is the fallback.
- **D-013 · Decided.** Open readiness is shown for everyone (Phase 4). Sources, in order: Open workouts logged in PushPress, the athlete's public Games profile, a two-tap "which division?" question.
- **D-014 · Decided.** Every external dataset is cited. Attribution is generated from one registry and never maintained by hand.
- **D-015 · Decided.** The model is split. **Half 1** (standards-referenced: readiness, lenses, SEI, e1RM) is built first because it needs no population data. **Half 2** (population: percentiles, radar, overall, most room to grow) is designed after the reference tables exist. Build order: Phase 1 → 3 → 2a → 2b.
- **D-016 · Decided.** Lookback 12 months. A movement with fewer than 3 exposures extends to 24 months. A result is stale if its newest evidence is over 6 months old. Fewer than 2 usable exposures gives "Not enough evidence. Tell us your level." *Why:* in one frequent logger's history, the rarer gymnastics skills had fewer than 3 exposures in 6 months, but most reached 3 within 12.

## Phase 3: import, review and Half 1 (2026-12-10)

- **D-017 · Decided.** The MCP sends an `X-ShredStack-Sender` pseudonym (never a raw PushPress id). Limits: 10 imports an hour per sender, 300 an hour overall.
- **D-018 · Decided, partly superseded if D-056 is approved.** An imported profile lives in the browser, with no account save. Community sharing of imports is opt-in and stores derived points only.
- **D-019 · Decided.** A real export lives only in `test_data/` (gitignored). The anonymizer script and anonymized fixtures are committed.
- **D-020 · Decided.** Signing: `v1=` + hex HMAC-SHA256 over `"<timestamp>.<sender>." + body bytes`, with ±300 s skew and replays rejected. See the [contract](import-endpoint-contract.md).
- **D-021 · Decided.** A payload at rest is encrypted with AES-256-GCM under a key derived from the claim token (HKDF). The database stores only `sha256(token)`. Deleted on claim or after 30 minutes.
- **D-022 · Decided.** Opening the claim link (GET) never uses it up; a "Load my profile" button POSTs the claim. *Why:* link previews in chat apps would burn it.
- **D-023 · Decided.** Validation layer 1 (strict schema) rejects. Layer 2 (semantic, checked against the library) never rejects: unknown items are listed as "Couldn't use" and left out of scoring.
- **D-024 · Decided.** Uploads accept the bare profile or the MCP's file-mode envelope. The endpoint accepts only the bare profile.
- **D-025 · Decided.** Current level matches the MCP's `_current_step`: the highest step with at least 2 usable exposures at or above it (a plain count, not decayed), or one high-confidence exposure at that step with a PR signal.
- **D-026 · Decided.** Only pain-flagged exclusions are offered back ("Count it anyway"). "Not reached" and "skipped" exclusions are silently left out. *Why:* the contract's single `exclude_from_competency` flag covers three cases (MCP feedback #1).

## Movement library and contract (2026-12-10)

- **D-027 · Decided.** Library versions are `YYYY.MM[.patch]`. A published versioned file never changes, and step ids are permanent (retired with `deprecated` / `replaced_by`).
- **D-028 · Decided.** The `shredstack.fitness-profile` 1.0 contract is immutable. Any change is a new schema version (1.1 is additive).
- **D-029 · Decided.** The MCP vendors a pinned, checksum-verified copy of the library with the sync script and never fetches it at runtime.

## Phase 2a: reference data (2026-12-10)

- **D-030 · Decided.** The Kaggle "CrossFit Athletes" data is used, with attribution to the Kaggle uploader, Sam Swift's post, and CrossFit Games profiles as the origin.
- **D-031 · Decided, waiting on a third party.** Concept2: ask for written consent. Nothing is fetched and no table is built until it arrives. Everything a Concept2 table would plug into is built.
- **D-032 · Decided.** FRIEND VO2max norms are deferred to Phase 5 and aren't in the registry.
- **D-033 · Decided.** Mangine 2018: Helen's deciles are recomputed from the paper's text means and SDs, because Table 2's Helen rows are misaligned. Mangine is a cross-check and fallback, never a second feed.
- **D-034 · Decided.** OpenPowerlifting filters: Raw, full-power (SBD) meets only, tested and untested, all years.
- **D-035 · Decided.** Strength Level is excluded: its terms forbid automated access and derived standards.
- **D-036 · Decided.** No max-pull-ups table: the library has no slug for it.
- **D-037 · Decided.** Excluded sources aren't listed on the site.
- **D-038 · Decided.** Quality weights: Kaggle 1.0, OpenPowerlifting 0.7, Mangine 1.0, Vickers 0.7. `TAIL_K` = 5. Reference tables need `MIN_N` = 30 per bucket and have no early reads.
- **D-039 · Decided.** Reference tables are static, versioned, immutable JSON files under `public/data/reference/`, not database rows. New data means a new version.
- **D-040 · Decided.** Lookup fallback has four levels, `age_bw → age → all_ages_bw → all_ages`, so a known bodyweight still helps when age is unknown.
- **D-041 · Decided.** Community bodyweight bands: convert kg to lb first and always write a 10-lb band (`"150-159lb"`), matching the reference rows. The server keeps accepting old kg bands. Built in Phase 2c.

## Phase 2b answers (2026-12-10)

- **D-042 · Decided.** Metric → domain weights as in [scoring-model.md](scoring-model.md#metric-map). The library's flexibility and speed weights are dropped; those axes stay "Not measured".
- **D-043 · Decided.** Until Phase 4 prevalence data exists, gymnastics readiness tiers map to fixed percentile bands labelled **Model estimate**.
- **D-044 · Decided.** No proxies between different lifts. A power snatch isn't a snatch, and a clean (squat or power) isn't a clean and jerk. Only the library's `snatch` (squat/full snatch) uses the CrossFit `snatch` table, and only `clean-and-jerk` uses the CrossFit C&J table. Every other lift shows "No population data yet".
- **D-045 · Decided.** The age-group field says it's used to compare you with your age group. It stays optional.
- **D-046 · Decided (the "never contributed" part is under review by D-056).** When imported and self-reported data both exist: imported evidence beats a self-reported level, self-reports fill gaps, and there is one shared "About you".

## Proposed on 2026-12-10, after research

D-047 to D-054, D-059 and D-060 were approved by Sarah on 2026-12-10 for Phase 2b. D-055 to D-058 (Phase 2c) are still waiting for a decision.

Evidence for each is in [research.md](research.md).

- **D-047 · Decided (2026-12-10, approved by Sarah)** (supersedes the first 2b draft's "quality × match level" rule). **Source choice:** the CrossFit table first, in the athlete's own age group or a merged row containing it. If the CrossFit table has no row for that group, use its **nearest age group** (in practice, 55–59 for a 60+ athlete), labelled "the oldest group in this dataset". That group is a little younger, so the result errs low, never flatteringly high. All-ages is used only when age is unknown. OpenPowerlifting is the main number only for bench press (no CrossFit data). It's a context line for squat and deadlift. Vickers is a context line for the 5 km, and Mangine is only a fallback. Never a blend. *Why:* the data shows age moves lift medians about as much as switching to powerlifters does. A CrossFit 55–59 row matches a 60+ athlete better than either CrossFit all-ages or powerlifters (research.md §1).
- **D-048 · Decided (2026-12-10, approved by Sarah).** **Domain scores use a normal–normal (empirical Bayes) model in z-space.** Each result's evidence counts in proportion to 1 / (its error variance). The variance budget is: how well the metric stands for its domain (from the CrossFit data's correlations), plus estimated-1RM conversion error, plus drift since the result, with source and match multipliers. This replaces k = 2 and the 90/180-day half-lives in the population layer only. Half 1 is unchanged.
- **D-049 · Decided (2026-12-10, approved by Sarah).** **Estimated 1RM:** keep Epley on made sets of 5 or fewer reps, with conversion error of about 1.2% per rep above one in the variance budget. Snatch and clean & jerk percentiles use **singles only**, since no study validates rep conversions for the Olympic lifts. A multi-rep set from a class strength part (not logged as a rep max) is used as a lower bound only.
- **D-050 · Decided (2026-12-10, approved by Sarah).** **Recency as drift, not decay:** an old result's error variance grows linearly with its age (Glicko-style), with drift q = 0.25 z² per year (an assumption, calibrated from repeat imports once they exist). A 1-year-old lift keeps half the weight of a fresh one, instead of 6% under a 90-day half-life.
- **D-051 · Decided (2026-12-10, approved by Sarah).** **Overall range** = the mean (not the median) of the skill domains with confidence medium or better. It needs at least 3 of them. It's shown as a 68% "likely range" from the posterior variances, re-normed for domain correlation r̄ = 0.5 (the median pairwise correlation in the CrossFit data is 0.49), with the ends rounded outward to the nearest 5.
- **D-052 · Decided (2026-12-10, approved by Sarah).** **Domain confidence comes from the posterior SD:** high ≤ 0.35, medium ≤ 0.5, otherwise low. No items at all means none ("No data yet").
- **D-053 · Decided (2026-12-10, approved by Sarah).** The heading is **"Most room to grow"**, CrossFit's own 2021 wording ("where you have the most room for growth"). The methodology page notes that CrossFit coaching articles call this the "weakest link". An area "stands out" only when its gap to the others is more than one standard error. Otherwise the copy says the areas are close together.
- **D-054 · Decided (2026-12-10, approved by Sarah).** Lens B (load vs common RX) stays out of population scores. It feeds load tiers now and Open readiness in Phase 4, and can become a community percentile once enough `load_lens_b` points exist.
- **D-055 · Proposed, needs Sarah's decision.** **Consent for saving data.** Options: (A) save by default with an opt-out, as asked and as v1 does today (D-003); (B) a required yes/no choice before anything is saved, with nothing pre-selected; (C) an unticked checkbox. Recommendation: **B**, applied to v1 too. Washington's My Health My Data Act and Nevada's SB 370 require opt-in consent *before* collecting consumer health data and exempt no small businesses (research.md §7). Not legal advice; a privacy lawyer should confirm.
- **D-056 · Proposed.** **One anonymous athlete id per browser for every path** (v1's existing `anonId` is reused). Every path (test week, import, manual entry, questionnaire) saves to the same server tables, so no path needs its own. Saved: everything except names, emails, free text, workout ids and gym details. Health markers (Phase 5) get their own separate consent. No data is stored from anyone under 13.
- **D-057 · Proposed.** Stored evidence keeps the **month**, not the day, of each result. *Why:* an exact date plus a score and division can match a member's row on their gym's leaderboard, which shows names.
- **D-058 · Proposed.** **Manual entry moves from 2b to 2c.** It's built as the questionnaire's "edit all answers" table (questionnaire spec §7.6), on the shared self-report store, so the questionnaire later adds an adaptive flow on top instead of replacing it.
- **D-059 · Decided (2026-12-10, approved by Sarah).** The population caveat is shown once, framed positively: *"You're compared with people who signed up for the CrossFit Open and kept a Games profile (2015), a keener crowd than most gyms, so the middle of this group is a solid place to be."* *Why:* without it, a typical member reads "35th percentile" as "behind most people at my gym". It's there to prevent exactly the discouragement Sarah is worried about.
- **D-060 · Decided (2026-12-10, approved by Sarah).** On the radar, low-confidence domains are drawn as hollow points and "No data yet" axes as gaps. The table always lists every domain.

## Phase 2b build (2026-12-10)

Implementation details the approved decisions didn't settle. Each is built as described, as the more conservative option, and waits for Sarah's confirmation.

- **D-062 · Proposed.** **A class strength-part set is a floor in the domain too.** D-049 says a multi-rep strength-part set (not logged as a rep max) is "a lower bound only". Built: when Half 1's e1RM comes from such a set, the card says "At least the …th percentile" with a note, and the domain uses that percentile as it is (with the e1RM conversion error). A floor can only understate the athlete, which matches D-047's "err low, never flatteringly high". *Alternative:* leave floors out of domain scores entirely, at the cost of "No data yet" for athletes whose only lift is a class set. Applied in `population/items.ts`.
- **D-063 · Proposed.** **How "nearest age group" is chosen (D-047).** An opt-in `nearestAge` lookup level (`nearest_age_bw → nearest_age`) before all ages: the row with the smallest gap in years, then the narrower row, then the younger one. It applies to every table and every group with no row, including under-18s (nearest: 18–34). Match multiplier 0.85. The card says "the oldest group in this dataset" (or "youngest", or "closest") and adds "so if anything this understates you" only when the row is younger than a 35+ athlete or older than an under-18. The existing lookup's default behavior is unchanged. Applied in `src/lib/reference-data/lookup.ts` and `population/copy.ts`.
- **D-064 · Proposed.** **"Most room to grow" details (D-053).** The "standard error of the gap" is computed as if domains were independent: SE² = V_low + Σ V_others / (m − 1)² (the domains share results, so this slightly overstates the SE and errs toward "close together"). The named result is a measured one, never a gymnastics model estimate, and its "share of the domain's precision" excludes the prior. Applied in `population/model.ts`.
- **D-065 · Proposed.** **Overall range details (D-051).** The rounded ends are kept between the 1st and 99th. When the gate isn't met, the "two most useful things to add" are, for the two skill domains closest to medium confidence (gymnastics excluded while it's model-only), the metric that informs that domain most per result (weight ÷ base variance) that the athlete doesn't have yet. Without sex, the only suggestion is to add sex. Applied in `population/model.ts`.
- **D-066 · Proposed.** **Loading and failures.** The page fetches only the tables the profile needs. While any of them is still loading, no domain, overall or "most room to grow" is shown (a partial score would move). A table that doesn't load leaves its results out (never shown as low), names itself with a Retry, and the rest still score; the CrossFit table failing switches its five benchmarks to Mangine (D-047). "Add data to see …" lists skill domains with no data or low confidence, but not a model-only gymnastics domain, which more data can't raise yet. Applied in `population/index.ts`, `src/lib/reference-data/client.ts` and the results page.

## Docs (2026-12-10)

- **D-061 · Decided.** Living docs: this folder is the source of truth for the tool, updated in the same pull request as the code (see `docs/README.md`). `claude_instructions/` is local scratch only. The earlier draft specs were consolidated here, and the import contract moved here from `claude_instructions/`.
