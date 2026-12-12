# Plan: Questionnaire path, "Answer a few questions"

**Status:** Done (2026-12-10; rewritten the same day from the first draft). Decisions made while building are Proposed: D-090 to D-099 in [decisions.md](../decisions.md). What's true now lives in [product.md](../product.md#questionnaire-answer-a-few-questions), [scoring-model.md](../scoring-model.md#the-questionnaires-engine) and [data-and-privacy.md](../data-and-privacy.md); this plan is the record of how it was built, and its Later list is the remaining scope.
**Depends on:** Phase 2c ([phase-2c-athlete-data.md](phase-2c-athlete-data.md)) for the answer store, consent, saving and self-report scoring; the population layer ([scoring-model.md](../scoring-model.md#population-layer-phase-2b)) for the uncertainty the engine uses; the [movement library](../movement-library.md) for ladders and slugs.

## Goal

Anyone, CrossFitter or not, can get the same profile by answering questions:

- **Core: about 15 questions, about 4 minutes**, ending on the shared results page at low or medium confidence.
- **Adaptive order:** each next question is the one that narrows the profile most per second of the athlete's time, given who they are and what they've answered.
- **Stop any time once the core rule is met**, with "Answer N more to sharpen *Engine*" when an area is still thin.
- **Every path ends on the same results page**, and every answer can be edited, here or in manual entry.

## What's settled (2026-12-10)

These were the draft's revision notes. Each is resolved here; the list is gone, as the notes asked.

| Draft said | Resolved as | Where |
|---|---|---|
| Produce a `fitness-profile` **1.1** file (§6) | **No contract change.** Answers go through 2c's in-memory profile plus provenance map (`self-report.ts`). Contract 1.1 stays for when a questionnaire profile must travel to another system (the MCP). | D-028, D-091 |
| A questionnaire-only edit table (§7.6) | Manual entry (`/tools/fitness-test/manual`) **is** the edit-all-answers table (D-058). Both write `ft.selfReport.v1`. | D-091 |
| Community contribution off by default (§6) | 2c's consent card, one per browser (D-055). Saving reuses 2c's endpoints and athlete id: no new endpoint, no new table. | D-091 |
| `uncertainty = k / (k + weight)`, k = 2 (§5) | The population layer's domain posterior variance `V_D` (D-048, Decided). | D-093 |
| Weights 0.8 / 0.6 / 0.9 (§2, §4.5) | 0.8 stays (`SELF_REPORT_PRECISION`). The questionnaire asks the **month** of every result, so the 0.6 "best guess" weight isn't stacked on top (D-075), and there's no "how sure?" question. 0.9 "tested now" arrived with the quick tests (Phase 5 PR C, `TESTED_NOW_PRECISION`), used only among everyone ([below](#quick-tests-phase-5-pr-c)). | D-094, D-202 |
| Config in `data/questionnaire/`, YAML (§8) | `src/data/questionnaire/`, **TypeScript validated with zod** (no YAML, no new dependency). | D-092 |
| Signed-in users save to their account (§7.4) | Built with accounts: the results page's account box signs in and shows the link card ([accounts.md](accounts.md)). Save and resume stay local, plus 2c's anonymous saving. | D-120 |
| Health-marker module (§4.3) | Phase 5, with its own consent (D-056). | Later |
| Calibration on "opted-in imports" (§9) | "Athletes who agreed to save" (D-055). Still data-gated. | Later |
| Lift picker: reps 1/2/3/5/other, "when?" (§7.3) | Matches manual entry: reps 1, 3 or 5, load, month, "Was this a max effort?". Snatch and clean & jerk compare from singles only (D-049). A power snatch is never offered as a snatch (D-044). | D-092 |
| Stop for review after Phase A (§11) | Not stopping. The review points are listed below and in the PR. | below |

## Principles

1. **Self-report is evidence, just less certain.** It's scored by the same code as manual entry: `SELF_REPORT_PRECISION` on lifts and benchmarks, and a self-reported level is a model estimate. A profile with no import is capped at `SELF_REPORT_MAX_CONFIDENCE` (both in `population/config.ts`).
2. **"I don't know" and "Never tried" are always offered** (except in "About you", which has "Skip") and produce **no evidence**: nothing is written to the answer store, so nothing can read as "can't" or as a low score.
3. **Ask only what something uses today** (data minimization, D-092): what the scorer turns into a percentile or a readiness tier, or what "About you" and `fitness_athletes` already have columns for.
4. **Same science, same sources.** Every question has a "Why we ask" line that names its source.
5. **Respect time:** a progress line, and "See my results" always visible once the core rule is met.

## Item bank (`src/data/questionnaire/`)

`items.ts` holds `QUESTIONNAIRE_VERSION`, the modules and the items; `index.ts` validates them with zod at import. `tests/questionnaire/config.test.ts` checks unique ids, valid library slugs (lifts, benchmarks, ladder movements), valid gate targets and branch references, and valid source ids (the reference-data registry or the movement library's `sources.yaml`).

Each item has: `id`, `module`, `kind`, `slug` (lift, benchmark or ladder movement), `prompt`, `why` (text plus source ids), `base_value` (1–5), `relevance` per persona (default 1), `est_seconds`, and optionally `requires` (a gate answer). `base_value`, `relevance` and `est_seconds` are **ShredStack judgment**, from the draft, until calibration replaces them.

Every draft item was checked against the code: the library (`bundledLibrary()`), Half 1 (`score/index.ts`) and the population layer (`METRIC_MAP` in `population/config.ts`).

### Built this session

| Module | Items | Uses | Why it's asked |
|---|---|---|---|
| **About you** (always first, fixed order) | persona; sex; age (exact or age group, with the 13-or-older question on the u18 group); bodyweight + units; training days a week; how long you've trained | sex, age group and bodyweight pick the comparison group (D-047); persona sets relevance; the other two are stored context (columns exist) | `fitness_athletes` columns |
| **Strength** (core) | deadlift, back squat, bench press | CrossFit 2015 (squat, deadlift) and raw powerlifters (bench) percentiles | `METRIC_MAP` |
| **Engine** (core) | 5 km run, 400 m run | CrossFit 2015 run percentiles | `METRIC_MAP` |
| **Gymnastics** (core) | pull-up, push-up, handstand push-up, toes-to-bar, double-under, box jump: the library's ladder picker | readiness tier → model estimate (D-043) | library ladders |
| **Benchmarks** (core, CrossFit persona) | a gate: "Which of these do you know a recent score for?" (Fran, Grace, Helen, Filthy Fifty, Fight Gone Bad), then one follow-up per pick | CrossFit 2015 percentiles | `METRIC_MAP` |
| **Strength+** (deep dive) | snatch, clean & jerk (compared from singles only) | CrossFit 2015 percentiles | `METRIC_MAP`, D-049 |
| **Gymnastics+** (deep dive) | ring muscle-up, bar muscle-up, chest-to-bar pull-up, rope climb, wall walk, handstand walk, pistol, ring dip, L-sit | model estimates | library ladders |

The draft's box jump (heights 12–30+ in) becomes the library's box-jump ladder (step-up → lower box → standard → over), which is what the scorer reads. Its "A1 Do you log workouts in PushPress?" moves to the landing page (it routes, and isn't stored).

### Later (with the reason)

| Draft item | Reason it waits |
|---|---|
| F1 deep squat (hold), F2 toe touch | No adult population reference to compare them with; sit-and-reach is built as a quick test (D-202) |
| The eyes-closed one-leg stand | Springer 2007's means are ©, with no percentiles; the eyes-open 10-second stand is built as a threshold (D-204) |
| Canadian sit-and-reach (Hoffmann 2019) | Its tables haven't been seen; Kjær 2016 serves the test (D-201) |
| O1 Open division | Open readiness is Phase 4 |
| E2 row, SkiErg, bike, 1-mile run, "longest continuous run" | No reference table (D-031 for Concept2; none for the mile); the last isn't scored |
| Strict press (S3), front squat, clean, push press, thruster | No population data for these lifts (D-044); manual entry still takes them |
| M1's Cindy, Diane, Murph, Isabel | No reference table for these benchmarks |
| Count follow-ups ("max unbroken") | Not scored: Half 1 reads the step, and the unbroken double-under is already a ladder step |
| Freestanding handstand hold, broad jump | No library slug or adult population reference |
| Health markers | Phase 5, with its own consent (D-056) |
| "Try it now" air squats, dead hang | No adult population reference. Push-ups and sit-and-reach are built as quick tests ([below](#quick-tests-phase-5-pr-c)) |
| "How sure?" (§4.5) | The month is asked instead (D-075, D-094) |
| Calibration (§9) | Data-gated: at least 300 athletes who agreed to save (below) |

## Quick tests (Phase 5 PR C)

*Built 2026-12-11 (D-202, Proposed); `QUESTIONNAIRE_VERSION` 1.1.0.* A non-core module, **Quick tests** (`tests`), in `src/data/questionnaire/items.ts`; the tests themselves (unit, range, step, timer, how-to steps) in `src/lib/fitness-profile/microtests.ts`; the timer is `src/components/tools/fitness-test/questions/TestTimer.tsx`. How results are scored: [scoring-model.md](../scoring-model.md#among-everyone-your-age-more-skills). Tests: `tests/questionnaire/tests-module.test.ts`.

- **Opened** from the results page's **Do the quick tests** (`/tools/fitness-test/questions?open=tests`), or the list of modules to open, like the deep dives. Never in the core flow, never under 18 (`testsOffered`), never valued by the engine's scoring or used by sharpen or gap-filling.
- **Readiness check first** (`kind: "readiness"`): "Before the quick tests: does any of this apply to you today?" with `READINESS_ITEMS`; **None of these** continues, **One or more applies** shows `READINESS_STOP_NOTE` and skips the tests. Only `clear` or `stop` is kept, in the flow state.
- **Then one test per screen** (`kind: "micro_test"`), in config order: push-ups in 40 s (with a 40-second timer), grip with a hand dynamometer (kg or lb; lb is stored in kg to 0.1), sit-and-reach (cm past or short of the toes), the one-leg stand (a 10-second timer; held or not) and sitting-rising (0–10 in half points). Each shows its steps (`MICRO_TEST_HOW`), **Why we ask** with its source, and **Skip this test** / **Skip the tests**. The timer has a 3-second lead-in, announces the start, the last seconds and the end to screen readers (no sound), and only helps: the athlete types the result.
- **Stored** in `ft.selfReport.v1`'s `tests` (test, value, month; one per test, the last wins), **on the device only**: never sent, never saved, never evidence ([data-and-privacy.md](../data-and-privacy.md)). Skipping a done test removes it; **Start over** clears them all.
- **One test result is enough for See my results** (the stop rule), and its card shows under "Among everyone your age".

## Answer storage (D-091)

- **Scorable answers live in `ft.selfReport.v1`**, so manual entry shows and edits them. The schema is extended additively: every entry may carry `origin: "manual" | "questionnaire"` (optional, so stored shapes from 2c still parse). Questionnaire lifts and benchmarks use the id `q-<item id>`; a level is one per movement, as before.
- **An item counts as answered when the store already has its slug,** whoever wrote it: a deadlift typed into manual entry isn't asked again. Its summary row links to manual entry to edit it.
- **"About you"** answers go to `ft.athlete.v1`'s `about`, shared with every path (D-046). Persona, training days and training age are already in its schema.
- **Flow state** (`ft.questionnaire.v1`): only item ids and their status (`answered`, `dont_know`, `never_tried`, `skipped`), gate picks (benchmark item ids), opened modules, the visit order, the gap-fill list and, since Phase 5 PR C, the readiness check's `clear` or `stop`. No values.
- **Saving** reuses 2c: after "See my results" and a yes on the card, the store saves as the `manual` source (one store, one source), and About you saves with the athlete. No new endpoint, no new table.
- **New stored fields:** persona, training days and training age now reach `fitness_athletes`. data-and-privacy.md, the methodology `#privacy` section and the draft policy page change in the same step, and `CONSENT_VERSION` is bumped (D-095).

## Adaptive engine (`src/lib/fitness-profile/questionnaire/`, D-093)

Pure and deterministic: `(config, about, selfReport, flow, asOf, mode, baseline)` in, the next item out. No clock, no I/O.

- **Uncertainty** is the population layer's posterior variance per skill domain, `V_D = 1 / (Σ π + 1)`, computed with the model's own constants and `posterior()` (`population/model.ts`). Each answer's precision is the one the model would give it, without needing the reference tables: `METRIC_MAP` weight × the primary source's quality weight × match (1 with an age group, the all-ages multiplier without) × `SELF_REPORT_PRECISION` ÷ `itemVariance()` (its class, reps and month). A ladder answer is a model estimate (library domains via `LIBRARY_DOMAIN_TO_RADAR`, `MODEL_ESTIMATE_VARIANCE`, capped by `MODEL_ESTIMATE_MAX_PRECISION`). A candidate is valued as a fresh single.
- **Skill domains only.** The energy systems re-slice the same results (the overall range uses skill domains for the same reason, D-051).
- **Score:** `base_value × relevance(persona) × Σ_D (V_D now − V_D with the item) ÷ est_seconds`. Highest first; ties go to module order, then config order. Items with relevance below `RELEVANCE_MIN` aren't asked unless their module is opened.
- **Order:** About you first, in order. Then "sharpen" picks and a gate's picks; then, until the stop rule is met, the best question from each of Strength, Engine and Gymnastics not yet visited; then the core modules by score. Deep-dive modules only when opened, or offered by "sharpen".
- **Branching:** a gate's picks make their follow-ups eligible; "Never tried" or "I don't know" on the gate makes none eligible. A lift that's singles-only says so. Picking the RX step asks "How often do you do it as written?" on the same screen (as manual entry).
- **Core stop rule:** every About you item answered or skipped, and at least one item visited (answered, "I don't know", "Never tried" or skipped) in each of Strength, Engine and Gymnastics. "See my results" then stays visible; the flow continues until no eligible core item is left.
- **Sharpen:** the skill domain (not gymnastics while it's model-only, as in "Add data to see …") with the highest `V_D` still above medium confidence that an unvisited item can narrow. Its items are chosen greedily by how much they narrow it, until it would reach medium or `SHARPEN_MAX` items. "Answer N more to sharpen *Engine*".
- **Gap-filling** (mode `gaps`): the baseline is the imported profile's Half 1 result, valued the same way. Target domains are the skill domains below medium confidence; items the import already covers aren't asked; at most `GAP_FILL_MAX` questions; About you only if sex is missing.

The constants (`RELEVANCE_MIN`, `SHARPEN_MAX`, `GAP_FILL_MAX`) live in `questionnaire/config.ts`, labelled ShredStack judgment.

## UX (Phase B, D-090)

Route: **`/tools/fitness-test/questions`** (`noindex`, no referrer, like manual entry).

- **Screens:** one question per screen on mobile; on desktop, up to three About you items or two others share a screen. Each has the prompt, the input, "Why we ask: … (source)", and **I don't know** / **Never tried** (or **Skip** in About you); on a shared screen these are toggles applied on Next, so cards never change under the athlete. **Back** goes to the previous question with its answer filled in.
- **Top bar:** "Question 6 of about 15" and, once the stop rule is met, **See my results**.
- **Summary** (`?view=summary`): every visited question by module, its answer or status, and **Edit** (back into that question, then back to the summary). Also "Keep going", the sharpen prompt, deep-dive modules to open, and **Start over** (clears the questionnaire's own answers and flow state; manual entries and About you stay).
- **Autosave** on every answer. A returning visitor sees **Pick up where you left off** or **Start over**.
- **Results** (`?view=results`): the shared `ProfileResults`, with a banner "Based on your answers. Import your logs or do the test week to raise confidence." when there's no import, and the medium cap that already applies. "You told us" marks the answers.
- **Landing:** a first question, "Do you log workouts in PushPress?", recommends import (yes) or the questionnaire (no). All paths stay visible: import, questions, enter your numbers, test week.
- **Gap-filling (Phase C):** the results page offers "Answer a few quick questions" next to "Add data to see …" when there's an import; it opens the route in gap mode.
- **Accessibility:** every input labelled; the ladder picker is a radio group (arrow keys move, the RX step is announced as "RX standard"); tap targets at least 44 px; the progress line is a live region.
- **Under 13 and consent** behave exactly as on the other paths: the card on the results page, the 13-or-older question for the u18 group, nothing sent before "Yes".
- **No third-party scripts:** the route is under `/tools/fitness-test`, which `NO_SCRIPT_PREFIXES` in `src/components/SiteAnalytics.tsx` already covers (D-077).

## Build order

Run `npm test`, `npx tsc --noEmit` and `npm run lint` after each step; no new lint warnings.

1. **Phase A, config:** `src/data/questionnaire/` and its validation test.
2. **Phase A, engine:** pure engine, flow-state schema, the self-report `origin` extension. Unit tests with synthetic personas: (a) a CrossFitter on the full core, (b) a runner with only About you, one run and push-ups, (c) a new trainee answering mostly "Never tried". "I don't know" and "Never tried" produce no evidence and no false weaknesses; determinism; branching; the stop rule; sharpen; gap mode.
3. **Phase B, UI:** the route, screens, summary, resume, results banner, landing question.
4. **Phase C:** gap-filling from import results.
5. **Privacy:** consent version, data-and-privacy.md, methodology `#privacy`, the policy page.
6. **Browser checks** at 1280 and 375 px (below), then fold into the docs and mark this plan Done.

## Review points (instead of stopping after Phase A)

For Sarah, in the PR:

- The item bank: what's asked, what's Later, `base_value` and relevance (ShredStack judgment).
- The engine's scoring formula and the stop rule (D-093).
- One store, one `manual` source (D-091), and the consent version bump (D-095).
- The landing question and route name (D-090, D-096).

## Calibration (later, data-gated)

The `base_value` numbers are a starting guess. With at least 300 athletes who agreed to save and imported a profile:

1. For each, compute the full-profile domain scores and the answers they'd have given.
2. Forward feature selection per domain gives each item's marginal gain; item-to-item correlation down-weights near-duplicates.
3. Set `base_value` from the gain, re-derive the core set, and say so on the methodology page.
4. For athletes with both questionnaire answers and an import, measure self-report bias per item and widen uncertainty where agreement is poor.

Until then the methodology page says the order comes from CrossFit's fitness definition and published research, and will be updated with real data.

## Tests and acceptance

- [x] Config validation; engine determinism, branching, stop rule, persona relevance, sharpen and gap mode.
- [x] "I don't know" and "Never tried" write nothing to the answer store (checked on the store and the evidence rows).
- [x] Fixture personas scored end to end through `scoreWithSelfReport` and `scorePopulation`: sensible profiles, confidence low for (b) and (c), no false weaknesses.
- [x] Imported-data scoring unchanged: the Half 1 and population goldens are byte-identical.
- [x] Third path live; the landing question recommends a path; all paths visible.
- [x] Results reuse the shared page with the banner and the cap; entries show on manual entry.
- [x] Gap-filling works from import results.
- [x] Keyboard-only through the ladder picker; labelled inputs; 44 px targets.

## How it went

- **Order.** Plan rewrite, then Phase A (config, engine, tests), Phase B (route, screens, summary, resume, results banner, landing question), Phase C (gap-filling), the privacy step, browser checks and docs. `npm test`, `npx tsc --noEmit` and `npm run lint` ran after each step; lint stayed at its 37 earlier warnings.
- **No contract change, no new endpoint or table, no new dependency.** Answers go through 2c's store, scoring and endpoints (D-091). `MODEL_VERSION` is unchanged (D-094), and the Half 1 and population goldens are byte-identical to Phase 2d's.
- **What the tests showed** (synthetic personas): a self-report-only CrossFitter answering the full core reaches medium in Strength only, so the overall range waits and "sharpen" suggests Power. That follows from `SELF_REPORT_PRECISION` and one run or benchmark per area; it's flagged for review rather than tuned away. A runner and a new trainee stay low everywhere, with nothing called out.
- **Found in the browser checks, and fixed:**
  - "Pick up where you left off" appeared after the first answer of a new visit; it now appears only for answers from an earlier visit.
  - Answering "I don't know" to the ladders kept them at the top, so "See my results" came after 18 questions. The engine now takes one question from each stop-rule module first (D-093); it came after 10.
  - On a two-card desktop screen, "I don't know" on one card swapped a new card in next to the other. Those buttons are now toggles applied on Next (D-099).
- **Browser checks** ran in headless Chrome over the DevTools protocol at 1280 px and 375 px, on the dev server and the dev branch, all synthetic:
  - landing: the question reorders and labels the recommended card; every path stays visible; no athlete or third-party requests;
  - the core flow at both widths: three About you cards per desktop screen, one card per mobile screen, results after 10 questions, a gate's pick followed by its score, resume after a reload, a summary edit, every tap target at least 44 px;
  - "I don't know" and "Never tried" stored nothing (the store held only the answered items);
  - results: the banner, "You told us", the card with its new "how you train" line, no "high" confidence;
  - "Yes" sent one `POST /athlete` and one `POST /athlete/source` (`manual`), ids only in bodies; a read-only query showed the new About fields, the new consent version, months only and closed boolean flags; the entries showed on the manual page;
  - "No" sent nothing; an exact age of 12 hid the card, said nothing is saved and sent nothing; Delete sent one `DELETE` and the rows were gone;
  - gap-filling from an imported synthetic profile: the link sat next to "Add data to see …", asked 4 questions for the thin areas and none the import had, with no About you questions;
  - keyboard only: Tab reached the ladder, Space chose, arrows moved, Enter on Next saved and moved on, and the RX step read "(RX standard)";
  - a production build (with `VERCEL_ENV=production`): `/` loaded the analytics script, and no `/tools/fitness-test/*` page, including all three questionnaire views, loaded a third-party script or request.
  The synthetic athletes were deleted through the app's `DELETE` endpoint; dev ended with 0 athletes, sources and evidence.
- **Not run:** Lighthouse (no tool installed, and no new dependency); a timed usability check of the core on a phone.
