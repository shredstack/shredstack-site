# Product: paths, screens and copy

What an athlete sees. Scoring is in [scoring-model.md](scoring-model.md) and storage in [data-and-privacy.md](data-and-privacy.md).

## Routes

| Route | What | Status |
|---|---|---|
| `/tools/fitness-test` | Landing: the path chooser (import, questions, manual entry) above the v1 test-week scorer | Built |
| `/tools/fitness-test/import` | Upload a profile file (drag and drop `.json`) → review → results | Built |
| `/tools/fitness-test/import/[token]` | Claim a profile the MCP sent ("Load my profile") → review → results. `noindex`, no referrer, `no-store` | Built |
| `/tools/fitness-test/methodology` | Methodology, privacy, how imported profiles are compared (`#population-model`), community percentiles (`#community-profile`), "Data sources & licenses" (`#data-sources`, `#source-<id>`) | Built |
| `/tools/fitness-test/og` | Social image | Built |
| `/tools/fitness-test/manual` | Enter or edit your numbers; `?view=results` shows the results. `noindex`, no referrer | Built (2c, D-058) |
| `/health-data-privacy` | Consumer Health Data Privacy Policy (**draft**, pending legal review), linked from the site footer | Built (2c) |
| `/tools/fitness-test/questions` | "Answer a few questions": the adaptive flow, `?view=summary`, `?view=results`, `?mode=gaps`. `noindex`, no referrer | Built (Phase Q, D-090) |
| `/tools/crossfit-movements` | Movement library index: search, category filter, every movement | Built (Phase C, D-123) |
| `/tools/crossfit-movements/[slug]` | One page per movement: RX standard, ladder, prerequisites, drills, sources. Unknown slugs are 404 | Built (Phase C) |
| `/tools/crossfit-movements/og`, `/[slug]/og` | Social images | Built (Phase C) |
| `/admin/fitness-test` | Seed import and flagged results (v1) | Built |

## Landing

Retitled "How Fit Are You?". **Built** (Phase Q, D-096; `PathChooser.tsx`).

**Positioning** (D-170): the page sells "find out how fit you are, skill by skill" on CrossFit's ten general physical skills, for novice to advanced CrossFitters first and anyone who trains. The five "How Fit Are You?" tests are one path, and they stay in the meta title, the FAQ and the 5-tests section heading for search. The copy says the tool is *built on* the ten skills. Since Phase 5 PR C (D-205) every skill gets a score, but only `MEASURABLE_SKILLS` (`src/lib/fitness-profile/population/config.ts`: cardio, stamina, strength, power, coordination) from results; the copy says the other five are rough model estimates from movement readiness, never that all ten are measured. Title, tagline, meta, quick answer, how-to, how-it-works and FAQ are the `fitness-test` entry in `src/data/tools.ts`. Since Phase 5 PR A, the how-it-works limits paragraph and the "Do I need to do CrossFit?" answer say comparisons are with people who train *except cardio*, which is also compared with adults your age from a 5 km or mile time; the quick answer is unchanged. Since PR C, the how-it-works paragraphs and the ten-skills FAQ say which skills are scored from results and which are model estimates, and that the quick tests compare grip, push-ups and sit-and-reach with everyone your age.

In order, under the title and quick answer:

- **"Built on the 10 general physical skills":** a strip of the ten skills in the essay's order, the measurable ones solid and the model-estimate ones dashed ("Solid: scored from your results. Dashed: a rough model estimate from where you are on movements, until a result can measure it."), with the source link (`TenSkills` in `src/app/tools/fitness-test/page.tsx`, D-205).
- **"Find out where you're at":** the path chooser, below.
- **The test week** (v1), headed "Score CrossFit's 5 “How Fit Are You?” tests", and further down the section "CrossFit's 5 “How Fit Are You?” tests, and why the original table doesn't fit most athletes" (anchor `#why-not-the-table`).

The path chooser:

- **A first question,** "Do you log workouts in PushPress?". Yes recommends the import, No the questions; the recommended card moves first and says "Recommended for you". The answer isn't stored or sent.
- **From my training history:** links to the import page, with "Answer a few questions" and "Enter your numbers" under it.
- **Answer a few questions:** the questionnaire, with "Enter your numbers" for people who'd rather type everything at once.
- **I did the test week:** the v1 flow, below. Every path stays visible whatever the answer.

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
- Results can be emailed (nothing is stored), or saved as a PDF with **Save as PDF** next to "Edit profile" once a test is logged ([Save as PDF](#save-as-pdf)). Export: `GET /api/fitness-test/export` gives a per-event "Fitness Profile snapshot". It has its own schema id, `shredstack.fitness-profile.v1`, which is **not** the import contract `shredstack.fitness-profile` (1.0, 1.1 and 1.2). Don't confuse the two.

## Import from PushPress (path A1)

**Built** (D-012). The steps on the import page:

1. **Connect** the ShredStack PushPress connector.
2. **Copy a prompt** into Claude: "Use the ShredStack PushPress connector to export my fitness profile for ShredStack. Ask me about anything it marks as needs-review."
3. **Open the link** Claude returns (single use, expires 30 minutes after it's made). Or upload the file.

Link mode and file mode both work: the MCP signs and sends the profile, and falls back to the file if sending fails (D-150). The importer reads contract 1.0, 1.1 and 1.2 (D-145, D-154).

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
- **From the export:** warnings; movements with too little evidence; **Also in your training (counted, not scored yet)**, each basic movement with its workouts and totals ("Run: 112 workouts, 48.2 km", contract 1.2, D-157); then **Movements we couldn't match yet**, the export's `other_movements`, which we use to grow the library.
- **Couldn't use**, then **Open history** found.

There's no sharing toggle any more: saving is asked once, on the results (D-082). Answers are stored as overrides next to the untouched profile. **Delete imported profile** also deletes its saved copy when saving is on.

## Results page (v2 profile)

**Built** (Phase 2b; 2c added manual entries and saving). Components: `src/components/tools/fitness-test/import/ProfileResults.tsx` (scores the import and manual entries together), `Results.tsx` and `PopulationSections.tsx`. The same page shows on `/import` and on `/manual?view=results`.

- **Header:** the window, RX loads, **Save as PDF** ([below](#save-as-pdf)), "Edit answers" (with an import) and **"Add or edit entries"** (manual entry).
- **Banner** on the questionnaire's results without an import: "Based on your answers…" (D-091).
- **Consent card** at the top until answered (D-055, D-078).

Sections, in order:

1. **Among everyone your age** (Phase 5 PR A and C; D-172, D-173, D-178, D-201 to D-204; how it's scored: [scoring-model.md](scoring-model.md#among-everyone-your-age-cardio-fitness) and [more skills](scoring-model.md#among-everyone-your-age-more-skills)). Lead: `EVERYONE_LEAD` ("How you compare with adults your age, not only with people who train: cardio from a run, and strength, stamina and flexibility from quick tests you can do at home…"). In order:
   - **Overall among everyone your age** (D-203), with a Model estimate badge: the label ("Overall: above typical"), "About the 45th–70th percentile of women 30–39, each skill against its own reference group" (synthetic), and which skills it's from. With some skills but not enough, one line saying what to add (cardio, or one more skill). Not shown until there's at least one skill.
   - **Cardio fitness**, as below.
   - **A card per quick test done** (grip → Strength, push-ups → Stamina, sit-and-reach → Flexibility): the label, the percentile (or "below" / "above" the table's range), the value and month, the "compared with" line with **Reference · n = …** and **Tested now** badges, the study's note, a row note when the study pooled ages or had no row for the athlete's age, and "How this is estimated" (methodology `#everyone-tests`). Without a sex or age, under 18 or while loading, the same lines as the cardio card.
   - **A card per threshold test done** (sitting-rising, one-leg stand; D-204): the study's group or held / not held, what the study found, "a reference point, not a diagnosis", the ages note outside the study's ages, and "About this test" (methodology `#everyone-tests`).
   - While any percentile test is missing: "Add grip, push-up and sit-and-reach tests to compare more skills with everyone your age." with **Do the quick tests** (the questionnaire's Quick tests module, `?open=tests`).

   The **Cardio fitness** card:
   - the label, e.g. "Cardio fitness: well above typical" (D-168's labels: Building, Typical, Above typical, Well above typical, Exceptional);
   - the percentile range, e.g. "About the 50th–95th percentile of women 30–39 in this group", or "below the 25th" / "above the 97.7th" at the table's edges (D-179);
   - the estimate, e.g. "Estimated VO2max about 33–43 mL/kg/min, from your 5 km (25:00)", with the run's date and **You told us** for a typed-in run;
   - the "compared with" line naming the referred treadmill group, the **Reference · n = 122,007 (whole study)** and **Model estimate** badges, the group note (a clinical group, less fit than a healthy sample), the age-row note for 18–34 and 60+, the mile note, and "How this is estimated" (methodology `#everyone-cardio`);
   - without a comparison, one line instead: "Add a 5 km or 1-mile run time…" with **Add a run time** (manual entry's benchmarks), "Add your sex in About you…", "Add your age group in About you…" (D-177), or, under 18, "The adult comparison starts at 18…". While its table loads: "Loading comparison data…"; if it fails, its own Retry.
   - **With no eligible run, from the health answers** (Phase 5 PR B-2, D-190 to D-198, D-206; how it's worked out: [scoring-model.md](scoring-model.md#among-everyone-your-age-from-your-answers)). The same label, percentile range and "compared with" line, then **Estimated from your answers** with the **Model estimate** badge under the headline, and "Estimated VO2max about 44–55 mL/kg/min, from your answers (age, waist, resting heart rate, exercise)" (synthetic; "height and weight" for the BMI model, "a typical resting heart rate" when it was filled). Notes: always `HUNT_ALWAYS_NOTE` ("A rough estimate from a model built on healthy Norwegian adults…"); with no resting heart rate, "You didn't add a resting heart rate, so this uses the typical one for US women aged 20–39. Adding yours can move it by about 1." (the number is worked out); the BMI note; the top-of-scale note at the activity score's maximum; then the age-row note. "How this is estimated" links to `#everyone-cardio-answers`. A run time always replaces it.
   - With no run and answers that aren't enough yet: "Add a 5 km or 1-mile run time, or add {what's missing} in Health and habits below for a rough estimate.", with **Add a run time** and **Open Health and habits** (opens and scrolls to the section). With no sex or age group, the About-you lines above come first. If the typical resting heart rate can't load: `HUNT_RHR_TABLE_UNAVAILABLE`, with Retry.
   - The estimate stays on this card (D-206): the ten-skills table's Cardio "Among everyone" cell stays —, and the overall among everyone says `HUNT_OVERALL_NEEDS_RUN` ("An overall among everyone needs a cardio result from a run time…") instead of its usual what-to-add line.
2. **Your ten skills** (Phase 5 PR C, D-205; anchor `fp-skills`). Lead: `TEN_SKILLS_LEAD`. A ten-axis radar of the CrossFitter skill scores in the essay's order (low confidence hollow, a skill with no data anywhere drawn as not measured), and a table: Skill, **Among everyone** (label and percentile, or —), **Among CrossFitters** (percentile with "model estimate" or its confidence, or —); "Not measured yet" across both when neither has data. Under it, `TEN_SKILLS_NOTE` (the columns use different groups, so they won't match).
3. **Among CrossFitters** (was "Your profile", D-178):
   - the population caveat (D-178, extending D-059), once, now ending "To see how you compare with all adults your age, see “Among everyone your age” above.";
   - the overall likely range, labelled Model estimate, with the areas it's built from, or what to add when there isn't enough data yet;
   - "Most room to grow" (D-053), or "Your areas are close together";
   - "Add data to see …" for measurable skills (D-200) with no data or low confidence, plus **"Answer a few quick questions"** when there's an import (gap-filling, D-097);
   - the energy-systems radar (the skills radar moved to "Your ten skills"): low-confidence points hollow, no data a gap;
   - a table of all ten skills and the three energy systems: each one's percentile, likely range and confidence, then a full-width "What fed this" line (every result with its percentile and share of the evidence).
4. **Strength:** each lift's e1RM card (Half 1) plus its percentile, "compared with" line, match notes, an "at least" note for a class set, and context lines (powerlifters for squat and deadlift). Snatch and C&J say which single they compared.
5. **Engine:** runs get percentiles (the 5 km also shows recreational runners as context). Row, ski, bike and the mile get a community percentile once the community table has their bucket; until then they say "No population data for rowing, ski or bike yet". Interval pieces are history only.
6. **Gymnastics & skills:** the readiness view of the movements (no longer a skill area, D-199), plus the tier's model-estimate band.
7. **Loads in workouts.**
8. **Benchmarks:** a card per benchmark whose best Rx standard result gets a percentile; the full history list marks that result and labels Scaled, modified and interval results as history.
9. **Open history.**
10. **Health and habits** (optional; Phase 5 PR B, D-164 to D-167, D-180 to D-189; how answers are compared: [scoring-model.md](scoring-model.md#health-and-habits); saving: [data-and-privacy.md](data-and-privacy.md#health-and-habits)). Not shown under 18 (D-182). Lead: "Optional. Answer as much or as little as you like: every question has “I don't know”. These answers stay on this device unless you choose to save them, and they never change your CrossFitter scores. With no run time, a few of them give a rough cardio estimate above." (a draft for the lawyer, D-167; it said "never change any fitness number on this page" before PR B-2). With no run and enough answers for the estimate, a line under the lead: `HUNT_POINTER` ("With no run time, your exercise and body answers give a rough cardio estimate in “Among everyone your age”."). Collapsed behind **Add health and habit answers** until chosen (D-183); then the questions sit inline, in groups, each with a readout under it once answered:
   - **Heart and body:** resting heart rate and where it came from (watch or counted pulse), blood pressure (systolic and diastolic, when it was taken, on medication), waist (with how to measure) and height. Readouts: "58 beats per minute: lower than about 94% of US women aged 20–39" (synthetic), the blood-pressure category in the guideline's own words with "worth discussing with your doctor" above Normal (urgent wording only for a severe reading), the waist-to-height ratio and its NICE band.
   - **Sleep and activity:** hours of sleep; exercise days, minutes and how hard; strength days. Readouts against the guidelines, each "Met" or "Not yet", plus the US share that meets both.
   - **Nicotine:** use, and whether anyone smokes indoors at home.
   - **Lab results** (optional): asked only after "I have recent results"; total and HDL cholesterol, cholesterol medication, diabetes, fasting glucose, HbA1c, in mg/dL and %.
   - **Heart-health summary:** "*n* of 8 measures" and their average, each measure's points or what to add, "Scored using published AHA thresholds", and why it isn't compared with the US average.
   - **Nutrition habits:** eight questions, each with a note citing a guideline once answered; no score, no targets. A static note, **Eating enough to train**, with support links (D-166).
   - With saving switched on, a current main yes and at least one answer: **the health card** (a draft; two equal buttons, **Save my health answers** / **Keep them on this device**), then the model opt-in tick box and **Withdraw** after a yes. **Hide questions** closes the section; **Clear my health answers on this device** empties it.
11. **Data & confidence:** adds the reference tables used (with versions, the Mandsager, NHANES grip and Kjær tables included when a card among everyone used them), any that didn't load, confidence per area, and an attribution line generated from the registry; then **"Saving: on · Delete my data"** (D-079), the **account box** (below) and, with an import, "Delete imported profile".

**The account box** (D-110 to D-120; `src/components/tools/fitness-test/Account.tsx`), titled "Your ShredStack account (optional)", sits under the saving line on every v2 results page and at the bottom of manual entry:

| State | Shows |
|---|---|
| Signed out | "Sign in to save your profile to your account and get it back on another device", an email field and **Save to my account** (emails a magic link that returns to this page) |
| Signed in, saving off | "To save your profile to your account, say yes to saving first" · **Turn on saving** |
| Signed in, saving on, not linked | **The link card** (a draft): "Save your profile to your ShredStack account?", what changes, what doesn't, how to undo; **Yes, link to my account** / **Not now** |
| Linked | "Saved to your account…" · **Unlink** (asks first) |
| The account has a profile, this browser has nothing | **Get my saved profile** (restores, then reloads; a saved import says to import again) |
| The account has a different profile from this browser's | **Use my account's profile here** (asks first: this browser's saved copy is deleted and its local data replaced) / **Keep this browser's profile** |

Signed in, it shows "Signed in as …" with **Sign out**. Under 13, it doesn't show. With a linked profile, "Delete my data" asks "…This also removes the link to your account".

Self-reported results carry **You told us**: a lift whose best set was typed in, a benchmark result typed in, and a movement level picked in manual entry (with an "Edit" link to its picker). A **"Not enough evidence yet"** movement card links to its picker: "Tell us your level" (`/tools/fitness-test/manual#movement-<slug>`).

Each ladder movement card links to its movement page: "*Movement*: the full ladder, cues and RX standard" (D-133).

Later: Open readiness after "Among CrossFitters" (Phase 4).

**Source badges:**

| Badge | Meaning | Links to |
|---|---|---|
| Reference · n = … | a reference-table percentile; the "compared with" line under it names the population. On the cardio card it reads "Reference · n = 122,007 (whole study)": Mandsager gives no count per row (D-175) | `/tools/fitness-test/methodology#source-<source_id>` |
| Community · n = … | ShredStack's own data (D-106): primary where no reference exists, a context line under a reference result. "Community · early read · n = …" for 10–29 people (shown with a note, never in a domain) | `#community-profile` |
| Model estimate | movement tier bands, e1RM, skill scores, overall range; the estimated VO2max band links to `#everyone-cardio` (from a run) or `#everyone-cardio-answers` (from answers), the overall among everyone to `#everyone-tests` | `#population-model` |
| Tested now | a quick test the athlete did in the questionnaire (D-202) | none |
| Your history | anything from the athlete's own data | none |
| You told us | a self-reported entry (manual entry or the questionnaire) | the movement's picker, for a level |

**Loading.**

- The community table (one small table) is fetched once, only when a result would use it; a 404 (no table yet) changes nothing on the page. The profile caveat adds one line when a Community result shows.
- Reference tables are fetched only when a result needs them ([reference-data.md](reference-data.md#loading-in-the-browser)). The ~485 KB powerlifting table loads only for a squat, deadlift or bench.
- The resting-heart-rate table (~5 KB) loads only when a resting heart rate is entered; until it arrives the line says "Loading the US comparison…", and a failed load has its own Retry.
- The Mandsager table (~6 KB) loads only when the cardio card can use it: an eligible 5 km or mile, a sex and an adult age. The card waits and retries on its own; the CrossFitter sections never wait for it. The NHANES grip (~14 KB) and Kjær (~11 KB) tables load the same way, only for a quick test that was done.
- Half 1 content renders immediately, with "Loading comparison data…" placeholders. No area, overall or "most room to grow" is shown until every needed table has loaded or failed (D-066).
- A table that fails to load shows "Couldn't load the … comparison. [Retry]", and Data & confidence lists it. Its results are left out, so a load failure never looks like a low score.

## Save as PDF

**Built** (2026-12-11, D-211 to D-215). The results as a PDF that looks like the page: the site's dark theme edge to edge, the cards, badges and radars, as vector text the athlete can search and copy. Code: `src/components/tools/fitness-test/PdfExport.tsx` (the button, the print-only header, `PDF_COPY`) and the "Results PDF" print rules at the end of `src/app/globals.css`.

- **Where:** a **Save as PDF** button in the header of every v2 results page (import, `/manual?view=results`, `/questions?view=results`), and in the v1 test week's profile bar once a test is logged.
- **How it works:** the button opens the browser's print dialog ("Save as PDF" on a computer; Share → Save to Files, or Print → Share, on a phone) with the file name set to "How Fit Are You - ShredStack - *date*" (D-211). The browser makes the file on the device; nothing is sent. Printing the page any other way (Ctrl/Cmd+P) gives the same PDF.
- **What's in it:** the element marked `PDF_ROOT` and nothing else. A print-only header (logo, "How Fit Are You? Your results", "Estimates to guide your training, not medical advice.", the date and the tool's address) tops it; there's no footer (D-213). Without the site's nav, footer, the page's intro, the FAQ or the landing page's other sections.
- **What's left out** (D-212): every button, form and tick box (Save as PDF, Edit answers, Retry, Delete…), the consent card, the saving line and the account box, the save notes, the "Edit" link on a **You told us** movement, and on v1 the sex-adjusted-estimate box, the tests not logged yet, the retest reminder, the email form and "Save & privacy". Links that say what to add stay: in a PDF they're still links.
- **v1 test cards** print open, with their results, even when collapsed on screen.
- **Health and habits** is left out unless the athlete ticks **Include health and habits** beside the button (D-214). The tick box shows only when the section is open and has answers; it isn't stored. When included, only answered questions print, a pressed choice shows the answer, typed-in numbers read as text, and groups with nothing answered, the health card and the save status are left out.
- **Layout** (D-215): cards keep the desktop two columns (grids marked `pdf-cols-2`); radar-and-table grids stay one column so they can break across pages; cards, rows, charts and short tables (`pdf-whole`) are never split, and a section's heading and lead stay with its first content.
- **Browser notes:** checked in Chrome only so far. The full-bleed dark page needs named `@page` pages, `:has()` and `box-decoration-break: clone`; a browser without named pages keeps white page margins, one without cloned padding loses the top and bottom space on later pages, and one without `:has()` prints the whole page as before. The backgrounds print even with "Background graphics" off (`print-color-adjust: exact`). Still to check by hand: Safari (Mac and iPhone) and Firefox.
- **Checked by hand:** each layout change was printed in headless Chrome from the synthetic fixture `synthetic-2b-population` (with and without health answers) and a synthetic test week. `tests/fitness-profile/pdf-export.test.ts` covers the markup and that every print rule is scoped to `.pdf-root`.

## Manual entry ("Enter or edit your numbers")

**Built** in 2c (D-058). Code: `src/components/tools/fitness-test/manual/ManualEntry.tsx`, helpers in `src/lib/fitness-profile/athlete/manual.ts`. The same answer store (`ft.selfReport.v1`) the questionnaire writes (D-091); this page is its "edit all answers" table, so questionnaire answers show and can be edited or removed here.

- **About you:** the shared answers (one set for every path, D-046): sex, age group, bodyweight and units.
- **Lifts:** lift → reps (1 / 3 / 5) → load in your units → month → "Was this a max effort?" (a "No" counts as a floor, like a class strength-part set, D-062).
  - Lifts with population data are marked ◆.
  - Snatch and clean & jerk compare from singles only (D-049); the picker says so.
- **Benchmarks:** benchmark (test-week benchmarks are left out; they come from the test week) → Rx / Scaled → score in that benchmark's score type (`mm:ss` for times, "rounds+reps", reps, calories) → month. Help text: "Only Rx results of the workout as written get a percentile. Scaled results are kept as history."
- **Movements:** a ladder picker per movement ("Where are you today?"), the RX step marked ◎ … (RX), plus **I don't know** (the default). Picking the RX step asks: "How often do you do it as written? Sometimes / Most of the time". Each picker has the anchor `#movement-<slug>`.
- **Saving:** entries are kept on the device as you go. **See my results** shows the results (with an import, if there is one); the server gets the entries only after a yes on the card. **Clear all entries** empties the store.
- **Account box** at the bottom (as on the results page): on a new device, sign in here and **Get my saved profile**.
- **Precedence:** imported evidence beats a self-reported level, and self-reports fill gaps (D-046). Cards show **You told us** next to **Your history**.

## Questionnaire ("Answer a few questions")

**Built** in Phase Q (D-090 to D-099). Code: `src/components/tools/fitness-test/questions/` (`Questionnaire.tsx`, `QuestionCard.tsx`); engine and answers in `src/lib/fitness-profile/questionnaire/`; items in `src/data/questionnaire/items.ts`. How it chooses questions: [scoring-model.md](scoring-model.md#the-questionnaires-engine).

- **What's asked** (D-092): About you (training style, sex, age, bodyweight, training days, how long you've trained); Strength (deadlift, back squat, bench press); Engine (5 km, 400 m); Gymnastics (pull-up, push-up, handstand push-up, toes-to-bar, double-under, box jump, on the library's ladder picker); for CrossFitters, which of five benchmarks they know, then those scores. Deep dives when opened: Olympic lifts (snatch, clean & jerk) and more gymnastics. **Quick tests** (Phase 5 PR C, D-202), opened from the results page's **Do the quick tests** or `?open=tests`, adults only: a readiness check, then push-ups in 40 s (with a timer), grip with a hand dynamometer, sit-and-reach, the one-leg stand (with a 10-second timer) and the sitting-rising test, each on its own screen with how to do it and **Skip this test** / **Skip the tests**. Only what the scorer uses today; the rest waits on the plan's Later list.
- **Order:** About you first; then each next question is the one that narrows the profile most per second (D-093), with one question from each of Strength, Engine and Gymnastics before the rest, so results are ready after about nine. Once opened, the quick tests come right after About you, and one test result is enough for **See my results**.
- **Screens:** one question per screen on mobile; on desktop up to three About you questions, or two others, share a screen (D-099). Each has its prompt, input, **Why we ask** (with its source, linked), and **I don't know** / **Never tried** (About you: **Skip**). On a shared screen those buttons are toggles applied on Next. **Back** reopens the previous question; **Next** from there walks forward through the questions already seen, then on to new ones (a re-answered question keeps its place in the visit order).
- **Inputs** match manual entry: a lift is reps (1 / 3 / 5), load, month and "Was this a max effort?" (snatch and clean & jerk say they compare from singles only); a run or benchmark is `mm:ss` (or reps for Fight Gone Bad) and month, with Rx / Scaled for benchmarks; a movement is the ladder picker, a radio group with the RX step marked "(RX standard)", plus "How often do you do it as written?" on the RX step.
- **Top bar:** "Question 6 of about 17", "Your answers", and **See my results** once the stop rule is met.
- **Summary** (`?view=summary`): every answered or skipped question by module, with **Edit** (back to the summary after Save). An answer typed in manual entry says "Edit in your entries". Also "Keep going", **Answer N more to sharpen *area***, deep dives to open, and **Start over** (clears the questionnaire's own answers; manual entries and About you stay).
- **Autosave** on every answer; a later visit offers **Pick up where you left off**.
- **Results** (`?view=results`): the shared results page with "Based on your answers. Import your logs or do the test week to raise confidence." when there's no import, and the medium cap. Answers carry **You told us** and appear on the manual entry page.
- **Gap-filling** (`?mode=gaps`, D-097): from import results, "Answer a few quick questions" asks at most a few questions for the thin areas, never what the import already has.
- **Consent and under 13:** exactly as on the other paths: the card on the results, nothing sent before "Yes".
- **Save to my account** (questionnaire plan §7.4, D-120): the results page's account box. Signed out, it emails a sign-in link back to `?view=results`; then the link card.

## Movement pages (Phase C)

**Built** (D-123 to D-134, Proposed). What the pages hold and where it comes from: [movement-library.md](movement-library.md#phase-c-the-browsable-pages). Copy: `src/lib/movement-pages/copy.ts` (ShredStack judgment) and the `crossfit-movements` entry in `src/data/tools.ts`.

- **Index** (`/tools/crossfit-movements`): the tool-page layout (breadcrumbs, "Free tool · Train", quick answer, FAQ, sources, related). "Why I built it" is hidden until Sarah writes it. Under the quick answer: the library version and "Find your step with How Fit Are You?". Then a search box ("Try “t2b”, “muscle-up” or “band”") and category chips (pressed state, with counts); the count ("3 of 20 movements") is announced. No match: "No movement matches that yet…" with **Clear search**. Cards show the category, name, RX step and number of steps.
- **Movement page:** kicker "Free tool · CrossFit movement library"; quick answer (how many steps from the first to RX and beyond; the order is sourced, the numbers are judgment); **The RX standard** (the library's text and notes); **Scaling ladder** (tap a step: cue, other names, "Ready to try *next* when this step feels repeatable…" labelled ShredStack judgment, difficulty); **Not sure which step you're on?** → the fitness test; **Before you start** (prerequisites with a Published guideline / Coach consensus label and the source); **Drills**; **Not here yet** (Open frequency, prevalence); FAQ; Sources; more movements in the category; related tools.
- **You are here:** with a saved import or answers in this browser, the matching step is marked, opened and labelled "From your How Fit Are You? profile in this browser. It stays on this device." Nothing is sent.

## Copy rules (all paths)

- **Lead with the plain-language verdict**, then the detail. For example: "Top 35% of women 35–39 doing ring muscle-ups (n = 84)".
- **Never use:**
  - "can't", "cannot", "failed", "bad", "poor", "worst", "bottom", "behind", "lacking";
  - "below table". Say "Outside the 2003 table" instead.
  - "weak", except in the methodology explanation of CrossFit's "weakest link".

  `tests/fitness-profile/population-copy.test.ts` scans every string the population layer and the health section can produce, `health-copy.test.ts` scans the health copy module, and `results-render.test.ts` and `health-render.test.ts` scan the rendered page. The benchmark name "Fight Gone Bad" is the one allowed "bad". The other exception is the severe blood-pressure text, which keeps heart.org's symptom list ("numbness, weakness") word for word. Half 1's prerequisite note was reworded in Phase 2d (D-085).
- **Point to "About you", not a screen.** Every path has an "About you" (the import's review screen, manual entry, the questionnaire), so a missing-sex message says "Add your sex in About you" (D-086).
- **Missing-data messages say what to add:** they contain "yet" or "add".
- **Say who the comparison group is** every time (the "compared with" line).
- **Health and habits** (D-165, D-166): use each guideline's own category names; above Normal, say "worth discussing with your doctor"; never a diagnosis, never "anonymous" (say "not linked to your name or email"); no weight, calorie or body-fat targets, no good/bad food labels, no ranking of diets against other people. Every string lives in `src/lib/fitness-profile/health/copy.ts`.
- **Mobile-first:** large inputs, numeric keyboards, `mm:ss` time input. Accessible labels on every input, a table alternative to every chart, Lighthouse mobile ≥ 90.
