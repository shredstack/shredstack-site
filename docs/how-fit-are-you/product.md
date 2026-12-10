# Product: paths, screens and copy

What an athlete sees. Scoring is in [scoring-model.md](scoring-model.md) and storage in [data-and-privacy.md](data-and-privacy.md).

## Routes

| Route | What | Status |
|---|---|---|
| `/tools/fitness-test` | Landing, plus the v1 test-week scorer and an entry card for "From my training history" | Built |
| `/tools/fitness-test/import` | Upload a profile file (drag and drop `.json`) → review → results | Built |
| `/tools/fitness-test/import/[token]` | Claim a profile the MCP sent ("Load my profile") → review → results. `noindex`, no referrer, `no-store` | Built |
| `/tools/fitness-test/methodology` | Methodology, privacy, how imported profiles are compared (`#population-model`), "Data sources & licenses" (`#data-sources`, `#source-<id>`) | Built |
| `/tools/fitness-test/og` | Social image | Built |
| `/tools/fitness-test/manual` | Enter or edit your numbers; `?view=results` shows the results. `noindex`, no referrer | Built (2c, D-058) |
| `/health-data-privacy` | Consumer Health Data Privacy Policy (**draft**, pending legal review), linked from the site footer | Built (2c) |
| Questionnaire route | "Answer a few questions" | Draft ([plans/questionnaire.md](plans/questionnaire.md)) |
| `/tools/crossfit-movements`, `/[slug]` | Browsable movement library | Planned (Phase C, [movement-library.md](movement-library.md)) |
| `/admin/fitness-test` | Seed import and flagged results (v1) | Built |

## Landing

Retitled "How Fit Are You?". There are two cards today:

- **From my training history** (recommended): links to the import page, with "No PushPress history? Enter your numbers" under it (manual entry, 2c).
- **I did the test week**: the v1 flow.

Planned:

- The questionnaire adds a third path. A single first question ("Do you log workouts in PushPress?") recommends import or questionnaire, and all paths stay visible.

## Test week (v1)

**Built.** Code is in `src/lib/fitness-test/`, with constants in `config.ts`. Checks run with `node scripts/check-fitness-test.mjs`.

**The battery.** The five CrossFit "How Fit Are You?" tests as programmed in December 2026, plus their masters 55+ versions. Each scalable movement records a `variant_key` (for example `t5|thr=55|pu=pullup|run=800`).

**Layers per test, each shown only when it applies:**

- **A. Original points (2003 table).** Only when the result is comparable to that table (D-001, D-002). Labelled "calibrated to elite men; no women's standards exist". The total is shown only if all 5 tests are comparable.
- **B. Bodyweight ratios.** Raw ratios only.
- **C. Community percentile.** Bucket test × sex × age group × variant, with an all-ages fallback.
  - n ≥ 30 for a full percentile; 10–29 gives an "Early read" (D-004).
  - Mid-rank ties; the bench, Tabata squat and deadlift components are pooled across variants (D-005).
  - Seed rows are allowed (D-006).
- **D. Sex-adjusted estimate.** Off by default, women only, load thresholds only (`WOMEN_LOAD_FACTOR`), always badged "Estimate".

**Summary.**

- Radar: six skill domains and three energy systems. Flexibility and speed show as "Not measured".
- The area with the most room to grow.
- A balance note: multiplied scores punish imbalance.
- Overall = the median of the test percentiles; shown only with at least 4 of 5 valid.
- A retest reminder (`.ics`).

**Saving.**

- Anonymous use: results are kept in localStorage.
- **Consent card** (D-055): once the profile is saved, "Can we save your answers?" appears above the tests until answered (the profile form says it's next). Nothing is sent before "Yes"; "No" sends nothing. Under 18 without an exact age: "Are you 13 or older?" first. See [data-and-privacy.md](data-and-privacy.md#consent).
- With a yes, results feed the community percentiles under the athlete id (v1's `anonId` is that id, D-056), and "About you" is saved to the athlete tables.
- **Save & privacy** shows "Saving: on · Delete my data" (or "Saving: off · Turn on") in place of the old pre-ticked box (D-003, superseded).
- Optional sign-in with the existing ShredStack CrossFit account syncs history across devices.
- Results can be emailed (nothing is stored). Export: `GET /api/fitness-test/export` gives a per-event "Fitness Profile snapshot". It has its own schema id, `shredstack.fitness-profile.v1`, which is **not** the import contract `shredstack.fitness-profile` 1.0. Don't confuse the two.

## Import from PushPress (path A1)

**Built** (D-012). The steps on the import page:

1. **Connect** the ShredStack PushPress connector.
2. **Copy a prompt** into Claude: "Use the ShredStack PushPress connector to export my fitness profile for ShredStack. Ask me about anything it marks as needs-review."
3. **Open the link** Claude returns (single use, expires 30 minutes after it's made). Or upload the file.

Link mode depends on the MCP's side, which isn't built yet ([roadmap.md](roadmap.md)). File mode works today.

**Pipeline** (shared by upload and claim):

1. Read the file (≤ 2 MiB).
2. Unwrap the envelope (D-024).
3. Layer 1 strict schema: reject with a friendly message and the first issues.
4. Layer 2 semantic: anything unknown goes to "Couldn't use" (D-023).
5. Review screen.
6. Half 1 scorer, then the population layer once the reference tables it needs have loaded.
7. Results.

**Review screen: "Here's what we found".** In order:

- **Chips:** lifts, benchmarks, movements, Open workouts, and the window.
- **About you** (the shared answers, D-046; prefilled from earlier paths):
  - sex, required: it picks RX loads and comparisons;
  - age group, optional: it's used to compare you with your age group (D-045);
  - bodyweight, optional: it's used for ratios and size-matched comparisons.
- **Needs your eyes:** low-confidence, needs-review and unknown-scaling exposures, grouped by movement. Each has a ladder picker plus **Leave it out** (the default), and "apply to all similar".
- **Left out for safety:** pain-flagged items only, each with "Count it anyway" (D-026).
- **From the export:** warnings, movements with too little evidence, movements not in the library.
- **Couldn't use**, then **Open history** found.

There's no sharing toggle any more: saving is asked once, on the results (D-082). Answers are stored as overrides next to the untouched profile. **Delete imported profile** also deletes its saved copy when saving is on.

## Results page (v2 profile)

**Built** (Phase 2b; 2c added manual entries and saving). Components: `src/components/tools/fitness-test/import/ProfileResults.tsx` (scores the import and manual entries together), `Results.tsx` and `PopulationSections.tsx`. The same page shows on `/import` and on `/manual?view=results`.

- **Header:** the window, RX loads, "Edit answers" (with an import) and **"Add or edit entries"** (manual entry).
- **Consent card** at the top until answered (D-055, D-078).

Sections, in order:

1. **Your profile:**
   - the population caveat (D-059), once;
   - the overall likely range, labelled Model estimate, with the areas it's built from, or what to add when there isn't enough data yet;
   - "Most room to grow" (D-053), or "Your areas are close together";
   - "Add data to see …" for skill areas with no data or low confidence;
   - two radars (skills, energy systems): low-confidence areas are hollow points, areas with no data are gaps, flexibility and speed are "not measured" (D-060);
   - a table alternative: each area's percentile, likely range and confidence, then a full-width "What fed this" line (every result with its percentile and share of the evidence).
2. **Strength:** each lift's e1RM card (Half 1) plus its percentile, "compared with" line, match notes, an "at least" note for a class set, and context lines (powerlifters for squat and deadlift). Snatch and C&J say which single they compared.
3. **Engine:** runs get percentiles (the 5 km also shows recreational runners as context). Row, ski and bike say "No population data for rowing, ski or bike yet". Interval pieces are history only.
4. **Gymnastics & skills:** as before, plus the tier's model-estimate band.
5. **Loads in workouts.**
6. **Benchmarks:** a card per benchmark whose best Rx standard result gets a percentile; the full history list marks that result and labels Scaled, modified and interval results as history.
7. **Open history.**
8. **Data & confidence:** adds the reference tables used (with versions), any that didn't load, confidence per area, and an attribution line generated from the registry; then **"Saving: on · Delete my data"** (D-079) and, with an import, "Delete imported profile".

Self-reported results carry **You told us**: a lift whose best set was typed in, a benchmark result typed in, and a movement level picked in manual entry (with an "Edit" link to its picker). A **"Not enough evidence yet"** movement card links to its picker: "Tell us your level" (`/tools/fitness-test/manual#movement-<slug>`).

Later: Open readiness after "Your profile" (Phase 4), and Health markers before Data & confidence (Phase 5).

**Source badges:**

| Badge | Meaning | Links to |
|---|---|---|
| Reference · n = … | a reference-table percentile; the "compared with" line under it names the population | `/tools/fitness-test/methodology#source-<source_id>` |
| Community · n = … | ShredStack's own data (later) | `#community` |
| Model estimate | gymnastics bands, e1RM, domain scores, overall range | `#population-model` |
| Your history | anything from the athlete's own data | none |
| You told us | a self-reported entry (manual entry; the questionnaire later) | the movement's picker, for a level |

**Loading.**

- Reference tables are fetched only when a result needs them ([reference-data.md](reference-data.md#loading-in-the-browser)). The ~485 KB powerlifting table loads only for a squat, deadlift or bench.
- Half 1 content renders immediately, with "Loading comparison data…" placeholders. No area, overall or "most room to grow" is shown until every needed table has loaded or failed (D-066).
- A table that fails to load shows "Couldn't load the … comparison. [Retry]", and Data & confidence lists it. Its results are left out, so a load failure never looks like a low score.

## Manual entry ("Enter or edit your numbers")

**Built** in 2c (D-058). Code: `src/components/tools/fitness-test/manual/ManualEntry.tsx`, helpers in `src/lib/fitness-profile/athlete/manual.ts`. The same answer store (`ft.selfReport.v1`) the questionnaire will use later; this page is its "edit all answers" table.

- **About you:** the shared answers (one set for every path, D-046): sex, age group, bodyweight and units.
- **Lifts:** lift → reps (1 / 3 / 5) → load in your units → month → "Was this a max effort?" (a "No" counts as a floor, like a class strength-part set, D-062).
  - Lifts with population data are marked ◆.
  - Snatch and clean & jerk compare from singles only (D-049); the picker says so.
- **Benchmarks:** benchmark (test-week benchmarks are left out; they come from the test week) → Rx / Scaled → score in that benchmark's score type (`mm:ss` for times, "rounds+reps", reps, calories) → month. Help text: "Only Rx results of the workout as written get a percentile. Scaled results are kept as history."
- **Movements:** a ladder picker per movement ("Where are you today?"), the RX step marked ◎ … (RX), plus **I don't know** (the default). Picking the RX step asks: "How often do you do it as written? Sometimes / Most of the time". Each picker has the anchor `#movement-<slug>`.
- **Saving:** entries are kept on the device as you go. **See my results** shows the results (with an import, if there is one); the server gets the entries only after a yes on the card. **Clear all entries** empties the store.
- **Precedence:** imported evidence beats a self-reported level, and self-reports fill gaps (D-046). Cards show **You told us** next to **Your history**.

## Copy rules (all paths)

- **Lead with the plain-language verdict**, then the detail. For example: "Top 35% of women 35–39 doing ring muscle-ups (n = 84)".
- **Never use:**
  - "can't", "cannot", "failed", "bad", "poor", "worst", "bottom", "behind", "lacking";
  - "below table". Say "Outside the 2003 table" instead.
  - "weak", except in the methodology explanation of CrossFit's "weakest link".

  `tests/fitness-profile/population-copy.test.ts` scans every string the population layer can produce, and `results-render.test.ts` scans the rendered page. The benchmark name "Fight Gone Bad" is the one allowed "bad". One Half 1 note ("the data can't show how many unbroken") predates the scan and is queued for rewording ([roadmap.md](roadmap.md)).
- **Missing-data messages say what to add:** they contain "yet" or "add".
- **Say who the comparison group is** every time (the "compared with" line).
- **Mobile-first:** large inputs, numeric keyboards, `mm:ss` time input. Accessible labels on every input, a table alternative to every chart, Lighthouse mobile ≥ 90.
