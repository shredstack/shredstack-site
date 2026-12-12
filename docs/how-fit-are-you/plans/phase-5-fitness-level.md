# Plan: Phase 5, a real fitness level (everyone, ten skills, health and habits)

**Status:** Three PRs (2026-12-11, D-171): **PR A** (5a) **Done** (built 2026-12-11; its build choices are D-175 to D-179, Proposed), **PR B** (5b + 5d) **Done** (built 2026-12-11, saving switched off; its build choices are D-180 to D-189, Proposed), **PR B-2** (the HUNT VO2max estimate from answers) **Done** (built 2026-12-11 before the Nes papers were read, D-207; D-190 to D-198 Decided; its build choices are D-206 to D-210) ([PR B-2](#pr-b-2-hunt-vo2max-estimate)), **PR C** (5c) **Done** (built 2026-12-11; its build choices are D-199 to D-205, Proposed). See [Implementation plan](#implementation-plan-three-prs-d-171). D-171 to D-174 settle the choices PR A needs; the rest of D-159 to D-169 stay Proposed until their PR is built. The evidence is in [research.md](../research.md) §8 to §10. This plan widens the roadmap's Phase 5 ("Health markers card, estimated VO2max") into the whole answer to "how fit am I?".

## Why

Today an athlete with enough data gets a headline like this (synthetic example):

> About the 30th–55th percentile of women 35–39 in the groups we compare you with.
> From 5 areas with medium or high confidence: Strength, Power, Stamina, Cardio endurance, Coordination & accuracy.

That number is honest, but it doesn't answer the question people bring to the tool. Four reasons:

1. **The comparison group is already very fit.** The main table is people who entered the CrossFit Open from 2012 to 2015 and kept a Games profile (`crossfit-profiles-2015`, [reference-data.md](../reference-data.md#known-caveats-say-them-in-copy-where-they-matter)). The 40th percentile of that group is probably well above a typical adult. The page never says how far above, because we have no data that says so.
2. **It isn't the ten skills.** Glassman's essay names ten general physical skills (cardiovascular/respiratory endurance, stamina, strength, flexibility, power, **speed**, coordination, agility, balance, accuracy). The radar has six areas: flexibility and speed are "Not measured" (D-042), coordination and accuracy are one axis, and balance and agility are folded into "Gymnastics". Gymnastics is a model estimate, so it never counts toward the overall (D-051).
3. **The range is wide.** It's a 68% likely range from the domains' posterior variances, re-normed for domain correlation and rounded outward to 5 (D-051, D-065). Thin evidence gives a 25-point range on purpose. That's correct, but it reads as "somewhere in the middle".
4. **Health and habits are missing.** CrossFit's own definition puts fitness at the far end of a "sickness–wellness–fitness" continuum measured by blood pressure, body fat, bone density, HDL, triglycerides and resting heart rate ([research.md](../research.md) §8.1). CrossFit's coaching hierarchy also puts nutrition at its base. The tool measures performance only.

## How the current number is made (plain English)

1. **Each result is compared with similar people.** A lift, named benchmark or run is turned into a percentile among CrossFit Games-profile athletes of the same sex and age group, and for lifts the same 10-lb bodyweight band. Bench press uses raw powerlifters. Lifts and benchmarks with no reference table use ShredStack's own community table once enough people have saved. Gymnastics levels become a fixed percentile band per readiness tier, labelled Model estimate.
2. **Each result feeds one or more areas.** A deadlift feeds Strength; Fran feeds Stamina, Power, Coordination and Cardio; a 5 km feeds Cardio (`METRIC_MAP`, `population/config.ts`).
3. **Each area is a careful average.** Percentiles become z-scores and are averaged, with more weight for results that say more about the area (a single lift says a lot about strength; a run says less about stamina), for fresher results, for better data sources and for a closer age match. The average starts from the 50th percentile and moves away from it as evidence builds, so one result can't put you at the 95th. The uncertainty left over gives each area its likely range and its high, medium or low confidence ([scoring-model.md](../scoring-model.md#domain-scores)).
4. **The overall is the average of the areas you have good evidence for.** It needs at least three of the six skill areas at medium confidence or better. Gymnastics counts only once it has real (non-model) data, which it never has today. The result is shown as a range, never one number ([scoring-model.md](../scoring-model.md#overall-likely-range)).

So "the 30th–55th percentile of women 35–39" means: averaged across the areas you've logged, you're most likely somewhere in that band among keen CrossFit athletes your age, and more results would narrow it.

## What we'd show instead

The results page answers three questions, in this order (D-159):

| Section | Question | Where the number comes from | Status |
|---|---|---|---|
| **1. Among everyone your age** | "How fit am I compared with adults like me?" | General-population norms: estimated VO2max, plus grip, balance and mobility tests where the athlete has them | New |
| **2. Your ten skills** | "Where am I strong, where's the most room to grow?" | Each of the ten skills, each marked *vs everyone*, *vs CrossFitters* or *not measured yet* | New (replaces the six-area radar) |
| **3. Among CrossFitters** | "How do I stack up in the sport?" | Today's overall range, unchanged, with its title saying who the group is | Built (relabelled) |
| **4. Health and habits** (optional) | "Is my body set up to keep this up?" | Resting heart rate, blood pressure, waist, sleep, activity, nicotine, optional labs, and nutrition habits, against guidelines and US population data | New; **never changes a fitness score** |

Illustrative headline (synthetic, not a real athlete):

> **Cardio fitness: well above typical** for women 35–39. Estimated VO2max about 40–50 from your 5 km (about the 75th–90th percentile of women your age on treadmill tests).
> **Among CrossFitters:** about the 30th–55th percentile of women 35–39 (CrossFit Games profiles, 2015).

### 1. Among everyone your age

**The honest bridge is a shared measure.** No dataset links a CrossFit lift percentile to the general population: national surveys never measured a 1RM, and no large untrained-adult 1RM dataset exists ([research.md](../research.md) §8.3). So we don't convert CrossFit percentiles; we measure something that *does* have general-population norms (D-162).

| Skill | Measure | General-population reference | What we need |
|---|---|---|---|
| Cardio (headline) | **Estimated VO2max** from a 5 km run (a published race-time equation), a 2 km row, or, with no test at all, the HUNT non-exercise model (age, sex, waist, resting heart rate, activity) | Mandsager 2018 cut-points by sex and age (CC BY); FRIEND 2022 (US adults 20–89) only with the authors' permission, since it's CC BY-NC-ND; NHANES 1999–2004 (public domain, ages 20–49) as a cross-check | No peer-reviewed 5 km → VO2max equation exists, so the estimate is a band (about ±5 mL/kg/min, ShredStack judgment), not one number (D-161) |
| Strength | **Grip strength** with a hand dynamometer (optional; many gyms own one) | NHANES 2011–2014, public domain, percentiles by sex and age | Build a reference table from NHANES microdata with the existing pipeline |
| Stamina / strength | **Push-ups in 40 seconds** | Kjær 2016 (Norway, ages 20–65, CC BY): means and quartiles; Yang 2019 (men) for what it means for health | A position against the quartiles, not a fine percentile |
| Balance | **One-leg stand, eyes closed** (and the 10-second stand at 50+) | Springer 2007 (means by decade; copyrighted, so we'd cite it, not copy the table); Araújo 2022 (10-second stand, linked to mortality) | Eyes open hits its cap under 50, so eyes closed is the useful one |
| Flexibility, strength, balance | **Sitting-rising test** (0–10) | Araújo 2020 norms; Brito 2014 (score 0–3 vs 8–10: 5× the mortality, ages 51–80) | Thresholds, not percentiles |
| Flexibility | **Sit-and-reach** | Canadian Health Measures Survey percentiles (Statistics Canada Open Licence) | Needs a box or ruler; descriptive only (no health link) |

**Bands.** Every general-population percentile is shown with a band from Mandsager 2018's cut points (25th, 50th, 75th, 97.7th; the 97.7th is their "elite"), which come with mortality data behind them. The labels are ours and follow the copy rules (D-168):

| Percentile | Label |
|---|---|
| under 25th | Building |
| 25th–49th | Typical |
| 50th–74th | Above typical |
| 75th–97.6th | Well above typical |
| 97.7th and up | Exceptional |

**An overall "among everyone" level** needs at least two skills measured against everyone, one of them cardio. With cardio alone, the headline is "Cardio fitness", never "Overall". The math is the existing posterior (D-048), with the conversion error (for example 5 km → VO2max) added to each item's error variance.

**Fitness age** (option, D-169): the HUNT group's "fitness age" turns a VO2max into the age at which it would be average. It's easy to grasp and motivating, but we'd only offer it once its source and licence are checked. *(In Later: D-187, D-198.)*

### 2. Your ten skills

The radar becomes the ten skills (D-160). Gymnastics stops being a skill axis and becomes what it already is in practice: a CrossFit lens, shown as movement readiness on its own section.

| Skill | Evidence today | Evidence added by this plan | Shown against |
|---|---|---|---|
| Cardiovascular endurance | 5 km, Helen, Filthy Fifty, FGB, row/ski/bike (community) | VO2max estimate | everyone + CrossFitters |
| Stamina | named benchmarks | push-ups to failure, plank (micro-tests) | CrossFitters; everyone only as thresholds |
| Strength | lifts | grip | everyone (grip) + CrossFitters (lifts) |
| Flexibility | none (D-042 dropped its weights) | sitting-rising test, toe touch, deep-squat hold, overhead reach (micro-tests); the library's flexibility weights on ladder movements, as low-weight model estimates | thresholds; CrossFitters once the community table has them |
| Power | Olympic lifts, Grace, 400 m | standing broad jump (micro-test) | CrossFitters (no adult population norms) |
| Speed | 400 m (as power today) | the library's speed weights reinstated; 100 m or 500 m row sprint later | CrossFitters |
| Coordination | Olympic lifts, double-unders, benchmarks (shared axis today) | split from accuracy | CrossFitters |
| Agility | gymnastics ladders (model) | none: no adult norms exist | CrossFitters (model) |
| Balance | gymnastics ladders (model) | one-leg stand eyes closed, pistol and handstand ladders | everyone (thresholds) + CrossFitters |
| Accuracy | shared with coordination today | none: no normative field test exists | "Not measured yet", said plainly |

Agility, coordination, speed and accuracy have no adult general-population norms anywhere we looked ([research.md](../research.md) §8.2). The page says so rather than inventing one (principle 1).

**The energy systems** (phosphagen, glycolytic, oxidative) stay as the second radar.

**Micro-tests** (D-163) are the questionnaire's planned "tested now" evidence (its Later list): a short readiness check first (any chest pain, dizziness, a recent injury, or a doctor's advice against exercise → skip the tests), then a timer-driven screen per test with a how-to. Tested-now results get their own weight, above self-report (the questionnaire plan's 0.9 is the starting point, ShredStack judgment).

### 3. Among CrossFitters

Today's overall range, model and copy unchanged, except:

- the title says the group: "**Among CrossFitters**: about the 30th–55th percentile of women 35–39 (CrossFit Games profiles, 2015)";
- the population caveat (D-059) gains one sentence pointing up to section 1: "To see how you compare with all adults your age, see *Among everyone* above."

Moving from six areas to ten skills changes this overall's inputs. That needs a new `MODEL_VERSION` and new goldens; until then it keeps using the six areas (D-160).

### 4. Health and habits (optional, separate)

A separate, optional section with its own consent. It **never changes a fitness score** (the roadmap's Phase 5 guardrail, restated in D-164). The one crossover: when an athlete has no run or row, the HUNT model can estimate VO2max from resting heart rate, waist and activity, and that estimate feeds Cardio with its own (large) error and the label *Estimated from your answers*.

**Health markers** (D-165). Every field has "I don't know":

| Question | Compared with | Shown as |
|---|---|---|
| Resting heart rate (from a watch, or a counted pulse after 5 minutes sitting) and where it came from | NHANES 1999–2008 percentiles by sex and age (Ostchega 2011, public domain) | percentile, plus "a low resting heart rate is common in trained athletes" and "a watch's overnight reading runs lower than a seated pulse" |
| Most recent blood pressure, when, where, and whether on medication | 2025 AHA/ACC categories (unchanged from 2017) | the guideline's own category name, with "worth discussing with your doctor" outside Normal; urgent wording only at the severe threshold |
| Waist (with a how-to), using the height from About you | NICE waist-to-height bands (0.4–0.49, 0.5–0.59, 0.6+) | band, with why it's a better guide than BMI for muscular people |
| Sleep hours | AASM/SRS ≥7 h; a third of US adults sleep less (CDC BRFSS) | band |
| Exercise days and minutes, strength days (Exercise Vital Sign) | 2018 Physical Activity Guidelines; about a quarter of US adults meet both parts (NHIS) | met / not yet; prefilled from an import where possible |
| Nicotine | LE8 categories | category |
| Recent labs (only if "I have recent results"): total and HDL cholesterol, fasting glucose or HbA1c, medications | LE8 and ADA categories | category |

**A heart-health summary** from these, using the published Life's Essential 8 thresholds (Lloyd-Jones 2022), shown as "*n* of 8 measures" when some are missing, and compared with the US mean only when all 8 are present. The AHA owns the name and copyright, so we'd ask permission first, or describe it as "scored using published AHA thresholds" without the brand (D-165).

**Not asked:** body-fat % from scales (too inaccurate to show), HRV (no usable norms across devices), heart-rate recovery (the clinical cut-off assumes a lab protocol), bone density (few people know it).

**Nutrition habits** (D-166). The evidence doesn't support putting nutrition into the fitness score: there's no validated way to turn diet answers into a fitness percentile, self-reported intake is off by about a fifth, and the tool already measures what nutrition helps produce ([research.md](../research.md) §10). Nutrition belongs here, as the foundation under the scores, with questions that are cheap to answer and useful to read:

| Question | Answers (each also "I don't know / prefer not to say") | Compared with |
|---|---|---|
| Fruit servings on a typical day | 0 · 1 · 2 · 3+ | Dietary Guidelines; about 1 in 8 US adults meet fruit (CDC MMWR 2022) |
| Vegetable servings on a typical day | 0 · 1 · 2 · 3 · 4+ | Dietary Guidelines; about 1 in 10 meet vegetables (same report) |
| Whole grains, beans, nuts or seeds | Rarely · a few times a week · about once a day · more than once a day | Fibre guidance; few US adults meet it |
| Meals or snacks a day with a palm-sized portion of protein | 0–1 · 2 · 3 · 4+ | ISSN: spread protein over about 3–4 eating occasions; 1.4–2.0 g/kg a day for people who train |
| Carbohydrate around hard training days | Usually · Sometimes · Rarely | ACSM/AND/DC 2016: high-intensity training runs largely on carbohydrate; studies of CrossFitters find carbohydrate below recommendations |
| Sugary drinks, sweets or fast food | Rarely · 1–3 a week · 4–6 a week · daily | Dietary Guidelines' limits; the average American's diet-quality score is 58 of 100 (HEI-2020) |
| Alcoholic drinks in a typical week | 0 · 1–3 · 4–7 · 8–14 · 15+ | Effect on recovery (alcohol after training lowers muscle protein synthesis) |
| Creatine (yes / no) | | Information only (ISSN position stand) |

The wording is ours, citing public guidelines; it isn't a validated instrument, and the page says so. A validated block (MEPA, which LE8's diet score uses, or the 9-item Mini-EAT) can replace the first rows once its licence is cleared, which would also give the heart-health summary its diet measure.

**Safety rules for nutrition** (D-166):

- Never ask about or show body weight goals, calories, deficits, body-fat targets or grams per kilogram worked out from bodyweight.
- No "good" or "bad" foods, no diet score ranked against other people.
- No eating-disorder or low-energy screening questionnaire (LEAF-Q, SCOFF and the rest are meant for clinicians and give mostly false positives here).
- Always show a short, static note: training hard while eating too little affects energy, hormones, bones and injury risk (REDs), and a doctor or sports dietitian can help, with helpline links checked before launch.
- Feedback says "many guidelines suggest" and "compared with US adults", never "you should".

### Privacy and consent (D-167)

Health markers are "consumer health data" under Washington's My Health My Data Act (vital signs and measurements), so:

- **Kept on the device by default.** The section works without sending anything.
- **A separate consent** to save health and habit answers, separate from the existing card, and a third, separate opt-in to use them anonymously to improve the model. Nothing pre-ticked.
- **Never in community tables** without that third opt-in, and never in analytics; no third-party scripts on these screens (already the rule, research.md §7).
- **"Anonymous" in copy means "no name or email"**: a browser id is still personal data under CCPA and GDPR, so the card says "not linked to your name or email" rather than "anonymous".
- The lawyer reviews the new card and policy lines before launch.

**Why opting in helps the model:** with consented pairs of performance and health answers (5 km time, a watch's VO2max, resting heart rate), we can measure how far CrossFit percentiles sit above the general population, check the VO2max conversions, and calibrate the bridge with our own data instead of assumptions.

## Build order (D-169)

| Step | What | Needs | Data change |
|---|---|---|---|
| **5a** | Relabel "Among CrossFitters"; estimated VO2max band from a logged or typed 5 km (12-minute run, 1-mile walk; the 2 km row only if a validated formula turns up) placed on Mandsager's cut-points; the new caveat line | A reference table from Mandsager Table 2 (CC BY); FRIEND permission is a nice-to-have | New reference table; population layer `MODEL_VERSION` bump |
| **5b** | Health and habits, on the device only: health markers, nutrition habits, heart-health summary (partial), HUNT VO2max for people with no run | AHA answer on LE8; NHANES RHR table | None (nothing sent) |
| **5c** | Ten-skill radar; micro-tests (readiness check, grip, push-ups, one-leg stand, sitting-rising, toe touch, broad jump); "among everyone" overall | NHANES grip table; Springer and Araújo checks | `MODEL_VERSION` bump, new goldens |
| **5d** | Saving health answers and the model-improvement opt-in | Lawyer review of the new consent; migration for a separate health table | Migration, additive |
| **Later** | Calibrate the bridge from consented data; replace thresholds with community percentiles where adult norms don't exist | Enough opted-in athletes | |

5a is the fastest real improvement: most imported profiles already have a 5 km, and it adds the "among everyone" headline without asking anything new.

## Implementation plan: three PRs (D-171)

The steps above ship as three PRs, in this order. Each one leaves the tool working and its docs true.

| PR | Steps | Migration | `MODEL_VERSION` | MCP change | Waiting on someone outside the code |
|---|---|---|---|---|---|
| **A** | 5a: "Among everyone your age" (cardio), "Among CrossFitters" relabel | None | `2.0.0-alpha.4` → `2.0.0-alpha.5` (new output; domain scores unchanged) | None (D-174) | Nothing. Email the FRIEND authors in parallel (D-173) |
| **B** | 5b + 5d: health and habits on the device, then saving it with its own consent | Additive (a separate health table) | None (health never changes a fitness score, D-164) | None (D-174) | AHA answer on the LE8 name (else unbranded); lawyer review before production; HUNT equation and fitness-age terms checked |
| **B-2** | The HUNT VO2max estimate from health answers, for athletes with no run (added 2026-12-11, D-190) | None (no new answer) | None (population output unchanged, D-197) | None | The Nes 2011 and 2014 papers read in full; lawyer review of two copy lines |
| **C** | 5c: ten skills, micro-tests, the "among everyone" overall | None (quick-test results stay on the device) | `2.0.0-alpha.5` → `2.0.0-alpha.6` with new goldens (D-199) | None | Built: the NHANES grip table, Kjær checked from its data; Araújo and Brito checked from their abstracts (full papers still to read); Springer and the Canadian survey not used |

### PR A: "Among everyone your age" (5a)

**Status: Done (2026-12-11).** What's now true is in [scoring-model.md](../scoring-model.md#among-everyone-your-age-cardio-fitness), [reference-data.md](../reference-data.md) and [product.md](../product.md#results-page-v2-profile). Where the build differs from or adds to the steps below:

- **Licence and n:** the article says CC BY with no version; Table 2 has no n per cell, so every row carries the whole study's 122,007, shown as "(whole study)" on the badge (D-175).
- **Format:** the unit `mets` was added without a `FORMAT_VERSION` bump (D-176).
- **A fifth status, `needs_age`,** for no age at all (D-177). The order is under 18, no run, no sex, no age, loading.
- **Section titles and caveat:** D-178 quotes them word for word.
- **Placement details** (D-179): the label from the point estimate, the range from both band ends; the Mandsager table isn't in the CrossFitter `tables.used` (the card records it); the 18–19 age-row note needs Sarah's check.
- **Goldens:** the population goldens changed only by the `everyone` block, the caveat's new sentence and the Mandsager entry in the tables header. They don't carry `modelVersion`, and the Half 1 goldens drop it before comparing, so neither needed a version edit.

**Settled by D-172 and D-173.** No new questions, no contract change, no migration.

1. **Reference table** `mandsager-2018-crf`, source `mandsager-2018` (CC BY), built from the article's Table 2 by a builder like `build/mangine-2018.ts`. The builder parses a cached copy of the page; nothing is typed in by hand.
   - **Metric:** peak estimated METs, stored as published.
   - **Rows:** sex × the paper's age bands (18–19, 20–29 … 70–79, 80+).
   - **Kind and interpolation:** `published_percentiles`, `z_linear`.
   - **Points:** each group's lower bound is a percentile: [25, low/below-average boundary], [50, start of above average], [75, start of high], [97.7, start of elite].
   - **Format:** `MetricInfoSchema.unit` gains a METs unit. Check whether `FORMAT_VERSION` must change; the committed-table test decides.
   - **n:** if Table 2 gives no n per cell, use the study's total (122,007) and say "whole study" in the compared-with line (ShredStack judgment, recorded in the PR's decision entry).
   - **Registry:** a row in `src/data/reference-data/sources.ts`, with the population label "Adults referred for a clinical treadmill test (Cleveland Clinic, 1991–2014)" and the caveats: a referred group, less fit than a healthy sample; treadmill METs estimated from speed and grade.
2. **Estimated VO2max** (pure, `population/`, new module), D-172:
   - **Formula:** the Daniels–Gilbert race-time formula. VO2 at race speed ÷ the fraction of VO2max sustainable for that duration gives mL/kg/min; ÷ 3.5 gives METs.
   - **Which result:** the 5 km first; the 1-mile run only with no eligible 5 km. Each must be an eligible result (Rx, as written, single effort: the population layer's existing rules) from the last `VO2_MAX_AGE_MONTHS` (24, ShredStack judgment). Use the newest result in that window.
   - **The band:** ± `VO2_BAND_ML_KG_MIN` (5, ShredStack judgment). The percentile range comes from looking up both ends of the band, with the ends rounded outward to 5.
   - **Never in a domain:** the same run already feeds Cardio among CrossFitters, so it would count twice.
3. **Placing it** (D-173, D-168):
   - **Age row:** an exact age uses its own decade. Each age group uses the decade that holds it: 35–39 → 30–39, 40–44 and 45–49 → 40–49, 50–54 and 55–59 → 50–59. 18–34 → 20–29 and 60+ → 60–69, each with a note that the row may be a little younger, so the result can understate you. Under 18: adult norms only, no comparison.
   - **Sex** is required, as everywhere.
   - **Label:** the band label (Building … Exceptional) comes from the point estimate, never a diagnosis. The percentile range is shown under it. Outside 25th–97.7th, use the clamped wording ("below the 25th", "above the 97.7th").
4. **Output:** `PopulationResult` gains an "everyone" block with a cardio entry and its status:
   - `ok`;
   - `needs_sex`;
   - `under_18`;
   - `no_run`, with what to add: "a 5 km or 1-mile run time";
   - `loading` / `load_failed`, the same rules as any table (D-066).

   The table loads only when an eligible run and a sex exist (`metricsNeeded`).
5. **Results page** (`PopulationSections.tsx`, `ProfileResults.tsx`): a new first section **Among everyone your age** (the cardio card: label, VO2max band, percentile range, compared-with line, Reference and Model estimate badges, a link to the methodology). "Your profile" becomes **Among CrossFitters**, with the caveat's new last sentence pointing up (D-159). With no run, the section shows the "add a run" line and a link to manual entry. Everything else on the page is unchanged.
6. **Methodology:** a section on the VO2max estimate and Mandsager's groups. "Data sources & licenses" gets the new source from the registry automatically.
7. **Landing copy (D-170):** the quick answer and FAQ can now say cardio is compared with adults your age. Everything else stays "athletes your sex and age".
8. **Tests:**
   - the formula against published race-time values (a synthetic 25:00 5 km is about 38 mL/kg/min);
   - the builder and the committed table;
   - age-row mapping, clamping and every status;
   - the copy scan;
   - `scoring-model-doc.test.ts` for any table the docs repeat;
   - regenerated goldens, whose diff must show only the new block and `modelVersion`.
9. **Docs in the same PR:**
   - `scoring-model.md`: a new "Among everyone" section, and Versioning;
   - `reference-data.md`: the source, the table, the unit, the caveats;
   - `product.md`: the results page order and copy;
   - `research.md`: the formula's citation, and Table 2 marked ✓;
   - `README.md`: the status row and code map;
   - `roadmap.md`;
   - this plan: PR A marked Done.

### PR B: health and habits (5b + 5d)

- **On the device** (`ft.health.v1`):
  - the health-marker questions (resting heart rate, blood pressure, waist and height, sleep, activity, nicotine, optional labs), every one with "I don't know";
  - the eight nutrition-habit questions, with D-166's safety rules and the static REDs note;
  - the partial heart-health summary, unbranded unless the AHA agrees;
  - the section **Health and habits** before Data & confidence.

  Height lives in the health answers, not About you.
- **Resting heart rate** gets a `nhanes-rhr` table from Ostchega 2011 (public domain).
- **HUNT VO2max** (Nes 2011) fills the "among everyone" cardio card only when there's no eligible run, labelled *Estimated from your answers*, with its own wider band. It never changes a CrossFitter domain (D-164). *(Deferred to a follow-up, D-180; built as [PR B-2](#pr-b-2-hunt-vo2max-estimate), D-190, on the cardio card only, D-206.)*
- **Fitness age** only if its source and terms check out (D-169); otherwise it moves to Later. *(It moved to Later, D-187, and stays there, D-198.)*
- **Saving (5d):**
  - a separate health consent (`HEALTH_CONSENT_VERSION`), plus a third opt-in for model improvement, nothing pre-ticked;
  - an additive migration for a separate health table;
  - an API route;
  - "Delete my data", retention and account unlink all cover it;
  - leak tests: the community build and analytics never read it.

  The consent card and policy lines are drafts. **Dev branch only until the lawyer signs off** (D-167).

**As built (2026-12-11, Done).** What's true now is in the topic docs: [scoring-model.md](../scoring-model.md#health-and-habits), [data-and-privacy.md](../data-and-privacy.md#health-and-habits), [product.md](../product.md#results-page-v2-profile) and [reference-data.md](../reference-data.md#built-tables). Differences from the plan above:

- **HUNT VO2max is not built** (D-180). Its coefficients have to come from the paper itself, and missing answers are never imputed (no waist from height and weight, no resting heart rate from an average). A follow-up decides its band, its label and where it sits in the cardio card's status order.
- **Fitness age moved to Later** (D-187, superseding D-171's move to PR B).
- **No section under 18** (D-182); **BMI isn't scored**, so the summary counts at most 6 of 8 (D-181).
- **The questions sit inline in the results page**, collapsed until chosen (D-183).
- **Saving needs a current main yes**, and the health row is keyed to the athlete row and goes with it (D-184). Restore brings it back only under the current health card (D-185).
- **A server switch** keeps saving off unless set (D-188); production stays off until the lawyer has reviewed the card and the policy lines.
- **No `MODEL_VERSION` bump:** health never feeds a fitness score, and the goldens are byte-identical (`NOT_FOR_FITNESS_TABLES`, D-180).
- **Checked:** the full test suite, lint and types; a headless Chrome run on the dev server with synthetic stores (switch off and on: no answers, full answers, "I don't know" everywhere, under 18, consent yes and no, the opt-in, withdraw, clear, Delete my data, and nothing sent before a yes), with the synthetic dev rows deleted afterwards.

### PR B-2: HUNT VO2max estimate

**Status: Done** (built 2026-12-11; D-190 to D-198 approved by Sarah; build choices D-206 to D-210). Built **before** the Nes papers were read (D-207): every constant from them is labelled unverified. See [As built](#as-built-b-2). The plan below is kept as written. Evidence and every source: [research.md §8.5](../research.md#85-the-hunt-non-exercise-model-pr-b-2-d-190-to-d-198).

#### Why

An athlete with no eligible 5 km or mile sees "Add a run time" in **Among everyone your age**, even after answering the health questions. PR B already asks almost everything the HUNT non-exercise model needs (age, sex, waist, resting heart rate and three exercise questions worded after HUNT's). B-2 turns those answers into an estimated VO2max with an honest, wider band, on the same card and on the same Mandsager groups.

Two things changed since D-180 deferred it:

1. **The coefficients are confirmed by several open-access sources** that restate them identically, and the R² and SEE by the paper's own abstract. Only the full paper is still unread (paywalled).
2. **A missing waist doesn't need guessing.** The same group published a version of the model that uses BMI instead of waist (Nes 2014), about as accurate. A missing resting heart rate is the weakest of the four predictors, so filling it with a US average widens the band only a little. Activity and body size are the inputs that can't be guessed honestly, so they're required.

#### The model (D-190)

VO2peak in mL/kg/min, a separate equation for each sex. Fitted on healthy adults in the HUNT3 Fitness Study (Nord-Trøndelag, Norway, 2006–2008): 4,637 healthy participants tested, final models from 2,067 men (mean age 48.8) and 2,193 women (mean age 47.9) ([Nes 2011 abstract](https://europepmc.org/article/MED/21502897)). Ages 20–90, without cardiovascular disease, cancer, lung disease or blood-pressure medication ([Loe 2016, Methods](https://doi.org/10.1371/journal.pone.0144873)).

**Waist model** (Nes et al. 2011, *Med Sci Sports Exerc* 43:2024–30, [doi](https://doi.org/10.1249/MSS.0b013e31821d3f6f)). Age in years, waist (WC) in cm, resting heart rate (RHR) in beats per minute, PA = the activity index below.

| | Intercept | Age | PA | WC | RHR | R² | SEE |
|---|---|---|---|---|---|---|---|
| Men | 100.27 | −0.296 | +0.226 | −0.369 | −0.155 | 0.61 | 5.70 |
| Women | 74.736 | −0.247 | +0.198 | −0.259 | −0.114 | 0.56 | 5.14 |

- Coefficients: [Peterman 2020, Table 1](https://doi.org/10.1161/JAHA.119.015117); the same values (women's intercept printed as 74.74) in [Øvretveit 2024, Methods](https://doi.org/10.1161/JAHA.123.034612), [Kunutsor 2026, Methods](https://doi.org/10.1016/j.mayocpiqo.2026.100741) and, for men, [Førland Havstad 2026](https://doi.org/10.1097/PR9.0000000000001447). All four are restatements; **the paper's own table is not verified** (blocker 1).
- R² and SEE: the Nes 2011 abstract ✓ (primary): "61% and 56% of variance … for men and women", "SEE was 5.70 and 5.14". Peterman's Table 1 agrees.
- Units: the abstract doesn't state them. Waist in cm follows from the arithmetic (a 90 cm waist gives a plausible value; the same waist in inches gives an impossible one) and from Peterman's Table 4, which reports waist in cm. **Not verified in the paper.**
- One equation per sex, not a sex term.

**BMI model**, used only when there's no waist (Nes et al. 2014, *Med Sci Sports Exerc* 46:1159–65, [doi](https://doi.org/10.1249/MSS.0000000000000219); built for HUNT1, which measured BMI, not waist). BMI = kg / m².

| | Intercept | Age | PA | BMI | RHR | R² | SEE |
|---|---|---|---|---|---|---|---|
| Men | 92.05 | −0.327 | +0.257 | −0.933 | −0.167 | 0.59 | 5.8 |
| Women | 70.77 | −0.244 | +0.213 | −0.749 | −0.107 | 0.57 | 5.1 |

- Coefficients: [Lerfald 2024, Methods](https://doi.org/10.1093/gerona/glae161) and [Jalene 2026, Methods](https://doi.org/10.1371/journal.pone.0353453); R² and SEE from Jalene 2026 only. **The 2014 paper is paywalled and not verified** (blocker 1). Jalene 2026 cites Nes 2014 for "a BMI-based algorithm has been shown to produce comparable estimates"; CERG's calculator page says it "will be about just as accurate independently of which body composition measurement is used" ([ntnu.edu/cerg/vo2max](https://www.ntnu.edu/cerg/vo2max)).
- **Not CERG's calculator.** CERG's online calculator cites Nes 2011 and takes waist or BMI, but its exact algorithm isn't published on the pages read. B-2 implements the published equations, not the calculator.

**The activity index (PA), 0–45** (D-192). Frequency × intensity × duration:

| HUNT question (English wording, [Nauman 2012, Methods](https://doi.org/10.1371/journal.pone.0045021)) | Answer → score in the Nes model |
|---|---|
| "How frequently do you exercise?" | Never, Less than once a week → 0 · Once a week → 1 · 2–3 times a week → 2 · Almost every day → 3 |
| "How hard do you push yourself?" | "I take it easy without breaking a sweat or losing my breath" → 0 · "I push myself so hard that I lose my breath and break into sweat" → 5 · "I push myself to near exhaustion" → 10 |
| "How long does each session last?" | Less than 15 minutes, 15–29 minutes → 1 · 30 minutes to 1 hour, More than 1 hour → 1.5 |

- Scores: [Rasch-Halvorsen 2019, Methods](https://doi.org/10.1186/s12890-018-0762-x) ("scores were assigned concordant with a non-exercise V̇O2peak prediction model from HUNT3", citing Nes 2011; frequency 0/1/2/3, duration <30 min = 1, ≥30 min = 1.5, intensity 0/5/10). Consistent with [Peterman 2020, Table 3](https://doi.org/10.1161/JAHA.119.015117) (the HUNT scale is "0–45", and "do not break into a sweat" rows score 0) and with HUNT4 means of about 10 ± 9 ([Øvretveit 2025, Table 4](https://doi.org/10.1038/s41598-025-28894-7)), which a 0–15 index couldn't give. **Not verified in Nes 2011 itself** (blocker 1).
- **Not the older 0–15 index.** Other HUNT papers multiply 0/0/1/2.5/5 × 1/2/3 × 0.1/0.38/0.75/1.0 ([Loe 2013](https://doi.org/10.1371/journal.pone.0064319), [Nauman 2012](https://doi.org/10.1371/journal.pone.0045021)). That index doesn't belong in this equation; using it would understate everyone who exercises.

#### Required and optional answers (D-191)

Evidence for the split: the abstract ranks the predictors "age, waist circumference, leisure time physical activity, and resting HR, successively". Error added when an input is missing, as one standard deviation in mL/kg/min, combined with the SEE by root-sum-square ([below](#the-band-d-194)):

| Input | When it's missing | Added error (men / women) | Total SD (men / women) | So |
|---|---|---|---|---|
| None missing | — | — | 5.70 / 5.14 (sourced) | |
| Exact age | Age group midpoint (D-191) | 5-year group: 0.43 / 0.36; 18–34: 1.45 / 1.21 | 5.72 / 5.15; 18–34: 5.88 / 5.28 | Optional; the age group is required |
| Waist | BMI model, if height and bodyweight are known | none (a different fitted model) | 5.8 / 5.1 (sourced) | Optional when height and bodyweight are given |
| Waist, height or bodyweight all missing | Would need a population-average waist | 0.369 × waist SD: about 5.2 for men with Peterman Table 4's 14.0 cm (a mixed-sex SD, illustration only) | about 7.7 for men | **Required** (waist, or height + bodyweight). Also biased: a lean athlete given an average waist reads low |
| Resting heart rate | The Ostchega 2011 median for the athlete's sex and age row (D-193) | β × (p75 − p25) / 1.349 of that row: about 1.7–2.0 / 1.1–1.4 with the committed `nhanes-rhr` rows | about 5.95–6.0 / 5.3 | Optional |
| Activity (any of the three answers) | No honest prior for one person | — | — | **Required.** A population mean (about 10) would understate someone at 45 by 0.226 × 35 ≈ 8 mL/kg/min (men). It's the input that separates athletes, and three quick answers |
| Sex | — | — | — | **Required** (one equation per sex) |

Added-error arithmetic is ShredStack's, from the sourced coefficients. A 5-year group is treated as uniform over 5 years (SD 5/√12); 18–34 over 17 years; 60+ as 60–70 (the row `EVERYONE_AGE_ROW` already uses for 60+), all ShredStack judgment.

**The questions.** B-2 adds **no new question**: every input is already an answer in PR B's `ft.health.v1` or in About you. The wording stays as built (`Q` in `health/copy.ts`):

| Input | Where | Wording (as built) | Units | "I don't know" |
|---|---|---|---|---|
| Sex, age group, exact age | About you | as built | years | no estimate without sex and an age group (statuses `needs_sex`, `needs_age`) |
| Exercise days | `exercise_days` | "Days a week you exercise at least moderately (enough to breathe harder)" | 0–7 | required: "I don't know" means no estimate |
| Minutes | `exercise_minutes` | "Minutes on a typical one of those days" | minutes | required when days ≥ 1 |
| How hard | `exercise_intensity` | "How hard, usually?" Easy: I don't get out of breath or sweat · Hard: I'm out of breath and sweating · Near exhaustion | — | required when days ≥ 1 |
| Waist | `waist` | "Waist" with the NICE how-to | cm or in | optional if height and bodyweight are given |
| Height | `height` | "Height" | cm or in | needed only for the BMI model |
| Bodyweight | About you | as built | lb or kg | needed only for the BMI model |
| Resting heart rate | `resting_hr` (+ `resting_hr_source`) | "Resting heart rate (beats per minute)" | bpm | optional: a typical value is used, and the card says so |

**Mapping PR B's answers onto the index** (D-192, ShredStack judgment where marked):

- **Frequency** from `exercise_days`: 0 → 0 (also skips the other two questions); 1 → 1; 2–3 → 2; 6–7 → 3. **4–5 days** has no HUNT answer (between "2–3 times a week" and "almost every day"): score 2.5, and add the uniform spread of ±0.5 to the error (SD 1/√12 of a frequency step, times intensity × duration × β; at most 0.49 men / 0.43 women). ShredStack judgment.
- **Duration** from `exercise_minutes`: under 30 → 1; 30 or more → 1.5. HUNT's own boundary, so exact.
- **Intensity** from `exercise_intensity`: easy → 0, hard → 5, max → 10. The PR B options are HUNT's three answers in plainer words, so exact.
- **Why this is honest:** PR B's days question counts days with at least moderate exercise, and HUNT's frequency counts any exercise. The difference only matters for easy exercise, which scores 0 in the Nes index anyway.
- **Not mapped:** `strength_days`. HUNT asks about exercise in general; a strength day with "hard" intensity is already counted in the days answer if the athlete counted it there. Not double-counted.

#### Filling a missing resting heart rate (D-193)

- **Value:** the median of the athlete's sex and age row of `nhanes-rhr` (Ostchega 2011, NHANES 1999–2008, public domain), with the row chosen as `HEALTH_RHR_AGE_ROW` already does.
- **Its error:** SD ≈ (p75 − p25) / 1.349 of that row (a normal approximation, ShredStack judgment), times the model's RHR coefficient.
- **Is the median defensible?** As the centre of an honest band, yes: it's US adults without a condition or medication affecting pulse. It is **not** neutral for athletes: trained people tend to have lower resting heart rates, so a population median makes their estimate read lower by β × (median − their real value). For example, 15 bpm lower would be 0.155 × 15 ≈ 2.3 (men). No source found gives resting heart rate by activity level in a form we can use (Nauman 2012 gives VO2peak by RHR × activity, not RHR by activity), so **no activity adjustment** is made. The card says a typical value was used and that adding theirs can change it.
- **Never shown as their own value.** The Health and habits resting-heart-rate line still says "not answered", and the summary doesn't score it.
- **Measurement note:** the HUNT3 Fitness Study recorded resting heart rate as "the lowest heart rate … during supine rest for 10 minutes" ([Nauman 2012, Methods](https://doi.org/10.1371/journal.pone.0045021)); a seated counted pulse usually reads higher, so it would read slightly low. Not corrected; said in the methodology (ShredStack judgment). That Nes 2011 used the same measurement is inferred, **not verified**.

#### The band (D-194)

The model is linear, so each input's error is that input's SD × its coefficient, and the SDs add as variances:

    sd_total = sqrt( SEE² + (β_age × sd_age)² + (β_RHR × sd_RHR)² + (β_PA × sd_PA)² )

- **SEE** is the fitted model's (waist or BMI, by sex). Each extra term is present only when that input was coarsened or filled (age group, typical resting heart rate, 4–5 days).
- **Why root-sum-square is enough:** in the fitted model, the residual is uncorrelated with each input (least squares), so a filled input's error adds to it. The filled resting heart rate's error is really correlated with age and activity, so its true conditional SD is smaller than the row's unconditional SD: the band is a little wider than it needs to be, never narrower. No simulation needed; a simulation would only matter for a nonlinear input, and BMI is computed exactly from height and bodyweight.
- **Shown as ±1 `sd_total`** (about 68%), the same coverage as every likely range in the tool (D-051), rounded to 0.1 like the run card. Placed on the Mandsager row exactly as a run (D-179): label from the point estimate in METs (÷ `ML_KG_MIN_PER_MET`), percentile range from both ends, rounded outward to `EVERYONE_ROUND_TO`.
- **Not in the band, said in copy instead:**
  - **The model was fitted in Norway.** In US adults (BALL ST cohort, Indiana; n = 676 with Nes inputs), its average estimate was 40.9 ± 7.5 against measured VO2max 34.9 ± 9.3, statistically different, with R² 0.67 and SEE 4.4 after regression ([Peterman 2020, Tables 4–5](https://doi.org/10.1161/JAHA.119.015117)). That study had to convert its own activity scale to HUNT's, which may explain part of the gap. In adults with obesity it put 55% of the least fit in the highest group ([Vecchiato 2024, Table 2](https://doi.org/10.1249/MSS.0000000000003463)).
  - **Very fit people:** no validation in athletes or CrossFitters was found. The index tops out at 45, and regression models with R² near 0.6 pull extremes toward the middle (HUNT's own exercise-test model underestimated the fittest men and women by about 2.7–2.8 mL/kg/min, [Loe 2016, Table 8](https://doi.org/10.1371/journal.pone.0144873); the non-exercise model's own bias by fitness level is in Nes 2011, **not read**). So a very active athlete may read low.
  - Neither bias has a known size for this audience, and they point in opposite directions, so no correction is applied (ShredStack judgment).

#### Where it shows (D-195, D-196)

- **Only on the "Among everyone your age" cardio card, and only when there's no eligible run.** A 5 km or mile always wins: it's a performance, with a narrower band (`VO2_BAND_ML_KG_MIN` vs about 5.1–6.0 here).
- **Never in a CrossFitter domain**, the overall range, "most room to grow", the community tables or analytics (D-164, as narrowed by D-195). The population layer's output and goldens don't change.
- **Status order** (extends D-177): `under_18` → an eligible run (PR A, unchanged) → no run: `needs_sex` → `needs_age` → answers incomplete (`no_run`, naming what's missing) → `loading` / `load_failed` → `ok`, from answers.
- **The card** (draft strings for `health/copy.ts`; the headline, range line and compared-with line are PR A's):
  - Label under the headline: **Estimated from your answers**, with the **Model estimate** badge.
  - Estimate line: "Estimated VO2max about {low}–{high} mL/kg/min, from your answers (age, {waist | height and weight}, {resting heart rate | a typical resting heart rate}, exercise)."
  - Always: "A rough estimate from a model built on healthy Norwegian adults (the HUNT Study). A 5 km or 1-mile run time gives a better one."
  - Typical resting heart rate: "You didn't add a resting heart rate, so this uses the typical one for US {women | men} aged {row}. Adding yours can move it by about 2."
  - BMI model: "This uses your height and weight. If you carry a lot of muscle it can read low: adding your waist gives a better estimate."
  - Index at 45: "You're at the top of the exercise scale this model uses, so if you train more than that, it may understate you."
  - Age-row note: PR A's, unchanged.
  - Answers incomplete (`no_run`): "Add a 5 km or 1-mile run time, or answer {missing} in Health and habits below for a rough estimate." The link opens the section.
- **Health and habits** gains one line when the card uses its answers: "With no run time, your exercise and body answers give a rough cardio estimate in “Among everyone your age”."
- **Copy rules:** "about" and "rough", never a single number; no "your VO2max is". The label is the Mandsager band name (D-168). No health claim beyond the methodology page's sourced lines.
- **Methodology:** a section `#everyone-cardio-answers`: the equations with their sources, the index, what's filled and how, the band, and the Norway, US and very-fit caveats above.

#### Storage, consent and versions (D-197)

- **No new answer, no migration, no `HEALTH_ANSWERS_VERSION` bump.** Every input is already in `ft.health.v1` or About you.
- **The estimate is computed on the device and never saved or sent.** Nothing new goes to the server, analytics or the community build.
- **`CONSENT_VERSION` unchanged. `HEALTH_CONSENT_VERSION` unchanged:** the card's words ("what's kept", "why") stay true, and on-device display isn't a use of saved answers.
- **Copy that becomes untrue and must change:**
  - `SECTION_LEAD`: "…and they never change any fitness number on this page" → "…and they never change your CrossFitter scores. With no run time, a few of them give a rough cardio estimate above."
  - The policy page's "…and never change your fitness results" (`src/app/health-data-privacy/page.tsx`) → "…and never change your CrossFitter results. If you have no run time, your browser uses your exercise and body answers to show a rough cardio estimate; that estimate isn't saved or sent."
  - `NEVER_CHANGES_FITNESS` ("None of these answers changes your fitness scores, areas or overall.") stays true; keep it.
  - Both edits are drafts for the lawyer's review (D-167). If the lawyer wants the health card itself to mention the estimate, that's a card change and needs a `HEALTH_CONSENT_VERSION` bump: ask Sarah first.
- **`MODEL_VERSION` unchanged** (`score/config.ts`; B-2 doesn't bump it): the population output and its goldens are byte-identical. **`FORMAT_VERSION` unchanged:** no new reference table; the coefficients are constants with their sources.
- **No contract or MCP change** (D-174).

#### Code map

| File | Change |
|---|---|
| `src/lib/fitness-profile/health/config.ts` | `HUNT_WAIST` and `HUNT_BMI` (coefficients, SEE, R² per sex, each with its source URL and "verified in the paper: yes/no"); `HUNT_PA` (frequency, intensity and duration scores; `HUNT_PA_MAX` = 45); `HUNT_DAYS_TO_FREQUENCY` (with 4–5 → 2.5 and its spread); `HUNT_AGE_GROUP_SPAN` (midpoint and width per age group); `HUNT_RHR_FILL` (median and IQR rule). Every value labelled sourced or ShredStack judgment |
| `src/lib/fitness-profile/health/hunt.ts` (new, pure) | `huntInputs(answers, about)` → complete inputs or the list of what's missing; `huntPaIndex`; `huntVo2(inputs)` → point and model; `huntSd(inputs, rhrRow)`; `everyoneFromAnswers(popCardio, answers, about, tables)` → an `EveryoneCardio`-shaped card with `source: "answers"`, notes and statuses. It imports placement helpers from `population/everyone.ts`; the population layer never imports it |
| `src/lib/fitness-profile/population/everyone.ts` | If needed, export one helper that places a VO2 and SD on a row (label, range). A pure refactor: **no `health` in this file** (the isolation test greps for it) and byte-identical goldens |
| `src/lib/fitness-profile/health/copy.ts` | The card strings above, `SECTION_LEAD`, the Health and habits pointer line |
| `src/components/tools/fitness-test/import/ProfileResults.tsx` / `Results.tsx` | Compose: when `population.everyone.cardio.status === "no_run"`, render `everyoneFromAnswers(...)` instead. Request the Mandsager table when the answers are complete, and the RHR table when a typical value is needed |
| `src/components/tools/fitness-test/import/PopulationSections.tsx` | `EveryoneSection` shows the "Estimated from your answers" label, the notes, and the link that opens Health and habits |
| `src/components/tools/fitness-test/health/HealthSection.tsx` | The pointer line; opening on the card's link |
| methodology (`EveryoneModel.tsx` or `HealthModel.tsx`) | `#everyone-cardio-answers` |
| `src/app/health-data-privacy/page.tsx` | The policy sentence (draft) |

#### Test plan

New `tests/fitness-profile/health-hunt.test.ts`, plus additions to `health-model.test.ts`, `health-copy.test.ts` and `health-render.test.ts`. **Golden cases** (synthetic people, worked by hand from the equations above; assert to 0.01):

| # | Person (synthetic) | PA | Terms | VO2 |
|---|---|---|---|---|
| G1 | Man, 40, waist 90 cm, RHR 60, 2–3 days, hard, 45 min | 2 × 5 × 1.5 = 15 | 100.27 − 11.84 + 3.39 − 33.21 − 9.30 | **49.31** (14.09 METs), SD 5.70 |
| G2 | Woman, 35, waist 75 cm, RHR 58, 6 days, near exhaustion, 75 min | 3 × 10 × 1.5 = 45 | 74.736 − 8.645 + 8.91 − 19.425 − 6.612 | **48.964**, SD 5.14, top-of-scale note |
| G3 | Woman, 52, waist 82 cm, RHR 70, 3 days, easy, 40 min | 2 × 0 × 1.5 = 0 | 74.736 − 12.844 + 0 − 21.238 − 7.98 | **32.674**, SD 5.14 |
| G4 | Man, 45, no waist, 180 cm, 85 kg (BMI 26.2346), RHR 55, 3 days, max, 60 min | 2 × 10 × 1.5 = 30 | 92.05 − 14.715 + 7.71 − 24.4769 − 9.185 | **51.383** (BMI model), SD 5.8, BMI note |
| G5 | Woman, 30, waist 72 cm, RHR "I don't know", 2 days, hard, 30 min | 15 | RHR filled with the women 20–39 median of `nhanes-rhr` (74 in table version 2026.12): 74.736 − 7.41 + 2.97 − 18.648 − 8.436 | **43.212**; SD √(5.14² + (0.114 × (82 − 66)/1.349)²) = **5.31** |
| G6 | As G1 but age group 35–39, no exact age | 15 | age 37.5: 100.27 − 11.10 + 3.39 − 33.21 − 9.30 | **50.05**; SD √(5.70² + (0.296 × 5/√12)²) = **5.72** |
| G7 | As G1 but 4 days | 2.5 × 5 × 1.5 = 18.75 | 100.27 − 11.84 + 4.2375 − 33.21 − 9.30 | **50.1575**; SD √(5.70² + (0.226 × 5 × 1.5/√12)²) = **5.72** |

G5 reads the median and quartiles from the committed table in the test, not typed in, so a new table version updates the case.

Also test:
- **The index:** every `exercise_days` value (0, 1, 2, 3, 4, 5, 6, 7) × intensity × minutes boundary (29, 30), against the table above; days 0 gives 0 without asking the others.
- **Required inputs:** each missing or "I don't know" (sex, age, any exercise answer, waist with no height or no bodyweight) gives the right status and lists exactly what's missing; waist present always uses the waist model even with height and bodyweight.
- **Status order** as listed; with any eligible run, the card is PR A's, byte for byte, whatever the health answers.
- **Placement:** the band ends and the label on a Mandsager row, using PR A's helpers; the clamped wording beyond the 25th or 97.7th.
- **Isolation (keep the existing test):** the population files still don't mention `health`; `MODEL_VERSION` unchanged; the population goldens byte-identical with full health answers present; `nhanes-rhr` still in `NOT_FOR_FITNESS_TABLES`.
- **No leak:** the estimate never appears in the saved health payload, the athlete payload, the community build input or any analytics call (extend the PR B leak tests).
- **Under 18:** no estimate (D-182).
- **Copy scan:** the new strings pass the word list; "about"/"rough" present; no "your VO2max is".
- **Render:** the label, badge, notes and the open-Health-and-habits link.

#### Headless check

On the dev server, with synthetic stores only (never real data), in headless Chrome:

1. No run, full answers with waist → the card shows "Estimated from your answers", a range and a label; "Among CrossFitters" text identical before and after answering.
2. Waist "I don't know", height and bodyweight given → BMI note.
3. Resting heart rate "I don't know" → the typical-value note; the Health and habits RHR line still says not answered.
4. An exercise answer "I don't know" → "Add a run time, or answer …" naming it; the link opens Health and habits.
5. Add a synthetic 5 km → the run card replaces the estimate.
6. Under 18 → no estimate and no health section.
7. 6+ days, near exhaustion, 60+ minutes → top-of-scale note.
8. Network panel: answering sends nothing with the switch off; with it on and a yes, the saved payload has no estimate. No analytics request carries any of it.
9. Narrow (mobile) width: the card's notes wrap without overflow.

#### Docs to update in the B-2 PR

- `scoring-model.md`: a subsection "Among everyone your age: from your answers" (equations by constant name, index, filling, band, statuses), and "Health and habits"' "Not built" line.
- `product.md`: the card's states and copy.
- `data-and-privacy.md`: the estimate is computed on the device, never saved or sent.
- `research.md` §8.5: mark ✓ what the paper confirmed (or correct what it doesn't).
- `README.md`: the Phase 5 status row, the code map's health row, the glossary ("Estimated from your answers").
- `roadmap.md`, and this plan: B-2 Done with an "As built" list.
- `decisions.md`: D-190 to D-197 settled or amended.

#### Before building B-2

1. **Read Nes 2011 and Nes 2014 themselves.** Both are paywalled (HTTP 402 at the publisher, 2026-12-11). Sarah to get the PDFs (a library, or the authors via CERG). Check in Nes 2011: every coefficient and intercept (its regression table), the units of waist, how waist and resting heart rate were measured, the activity scores (0/1/2/3, 0/5/10, 1/1.5), the age range and exclusions, any reduced models, and the Bland–Altman or by-fitness bias. In Nes 2014: the BMI coefficients, R² and SEE, and whether the activity index is the same. If anything differs from this plan, the paper wins and the plan is corrected first.
2. **Sarah decides D-190 to D-198.**
3. **The lawyer reviews** the two copy changes with the rest of PR B's drafts (D-167).
4. **Fitness age is not part of B-2** (D-198): it stays in Later.

#### As built (B-2)

**As built (2026-12-11, Done).** What's true now is in the topic docs: [scoring-model.md](../scoring-model.md#among-everyone-your-age-from-your-answers), [product.md](../product.md#results-page-v2-profile), [data-and-privacy.md](../data-and-privacy.md#health-and-habits) and [research.md §8.5](../research.md#85-the-hunt-non-exercise-model-pr-b-2-d-190-to-d-198). The goldens G1 to G7 pass as worked above. Differences from the plan above:

- **The papers weren't read** (D-207). [Before building B-2](#before-building-b-2) step 1 is still open: every coefficient, the activity scores, the waist unit, how resting heart rate was measured and the by-fitness bias are as the open-access restatements give them, with `verifiedInPaper: false` on `HUNT_WAIST`, `HUNT_BMI` and `HUNT_PA`. The PDF obtained as Nes 2014 is Artero 2014, a different model. Step 2 is done (approved as written); step 3 (the lawyer) is still to do.
- **Cardio card only** (D-206). PR C, built after this plan, added the ten-skills table's Cardio "Among everyone" cell and the overall among everyone. Neither uses the estimate; the overall says `HUNT_OVERALL_NEEDS_RUN` while the card shows it.
- **No population file changed.** PR A's placement helpers (`placeOnRow`, `rangeOf`, `bandFor`, `everyoneRow`) were already exported from `population/everyone.ts`, so `hunt.ts` imports them as they are. The isolation test is unchanged and passes; the population goldens are byte-identical.
- **The resting-heart-rate note's number is worked out** (coefficient × the filled row's SD, rounded, at least 1), not "about 2": about 2 for men, about 1 for women (D-208).
- **"or add {missing}"**, not "or answer {missing}", to follow the copy rules for what-to-add messages; and **Open Health and habits** is a button next to **Add a run time** (D-208).
- **The status order applies with or without health answers** (D-209): with no run and no sex or age group, the card leads with the About-you line where PR A led with "Add a run time".
- **Health and habits has no "not answered" resting-heart-rate line** (D-210): PR B shows no readout for an unanswered question, so there's nothing to keep. The filled value never appears there.
- **Data & confidence** lists the Mandsager table when the card from answers used it, as it does for a run.
- **18 and 19:** HUNT's sample is 20 to 90, so an 18- or 19-year-old's estimate extrapolates the age term by a year or two. No note is shown (ShredStack judgment: small next to the band).
- **Methodology:** `EveryoneAnswersModel.tsx` renders the equations from the constants, so a corrected coefficient changes the page with the code.
- **Checked:** the full test suite, types, lint and the production build; a headless Chrome run on the dev server with synthetic stores covering the nine checks above, with the saving switch off and on (the save request was intercepted in the browser, so no dev rows were written).

### PR C: ten skills, micro-tests, "among everyone" overall (5c)

- **Ten-skill model** (D-160):
  - coordination and accuracy split;
  - speed and flexibility get the library's weights back as low-weight model estimates;
  - balance and agility come out of gymnastics;
  - gymnastics becomes a readiness lens.

  A `MODEL_VERSION` bump with new goldens, and the decision on whether the CrossFitter overall moves to ten skills.
- **Micro-tests** in the questionnaire:
  - the readiness check first;
  - timer screens for grip (optional dynamometer), push-ups, the one-leg stand with eyes closed, sitting-rising, toe touch, the deep-squat hold and the broad jump;
  - a tested-now provenance at weight 0.9 (ShredStack judgment).
- **New references:**
  - an NHANES 2011–2014 grip table (microdata, a script in `scripts/`);
  - Kjær 2016 push-up quartiles;
  - Canadian sit-and-reach if its tables can be read;
  - thresholds (not tables) for the one-leg stand and sitting-rising.
- **The "among everyone" overall:** at least two skills against everyone, one of them cardio. The existing posterior, with each conversion's error in its variance.
- **Ten-axis radar,** plus the landing page's ten-skills strip and movement pages updated where "not measured yet" changes.

**As built (2026-12-11, Done).** What's true now is in the topic docs: [scoring-model.md](../scoring-model.md#among-everyone-your-age-more-skills) (and its domain, overall and engine sections), [reference-data.md](../reference-data.md#built-tables), [product.md](../product.md#results-page-v2-profile), [data-and-privacy.md](../data-and-privacy.md), [research.md §8.6](../research.md#86-the-quick-tests-as-built-pr-c-d-201-to-d-204) and [plans/questionnaire.md](questionnaire.md#quick-tests-phase-5-pr-c). Differences from the plan above:

- **The CrossFitter overall moved to ten skills** with the same gate (D-199). Model-only skills never reach medium confidence, so every golden's overall range is unchanged; only Coordination moved (by under half a point), because accuracy no longer shares its movement weights.
- **`MEASURABLE_SKILLS`** (D-200): "Add data to see …", the overall's suggestions and the questionnaire's scoring use only the five skills results can lift past low. Speed gets 0.3 from the 400 m (and the 500 m row and ski in the community weights); Mary's gymnastics weight became balance.
- **Five quick tests, not seven** (D-202): push-ups in 40 s (Kjær's modified push-up, not "to failure"), grip, sit-and-reach, the one-leg stand eyes open for 10 s, and sitting-rising. The eyes-closed stand, toe touch, deep-squat hold and broad jump moved to the questionnaire's Later list: no usable adult reference.
- **Quick-test results stay on the device** (D-202), so no migration and no consent change: not evidence, not saved, not sent.
- **References:** NHANES 2011–2014 grip built from the microdata (survey-weighted, a new `.xpt` converter in `scripts/reference-data/`) and Kjær 2016 push-ups and sit-and-reach built from its CC0 person-level data (D-201). The Canadian sit-and-reach isn't used: its tables still haven't been seen. Springer 2007 isn't used.
- **Thresholds** (D-204): Brito's four groups and Araújo's held or not, checked against the abstracts only (Europe PMC, 2026-12-11). The protocol details on the test screens that the abstracts don't give are ShredStack wording until the full papers are read.
- **The overall among everyone** (D-203) uses the CrossFitter overall's formula over one posterior per skill, with the run's conversion error and a home-test variance (`HOME_TEST_VARIANCE`, ShredStack judgment).
- **Display** (D-205): "Your ten skills" sits between the two "Among" sections, with the CrossFitter radar on ten axes and a table with both groups; the CrossFitter section keeps the energy radar and a table of every skill. The landing strip shows the five measurable skills solid and five model estimates dashed; the FAQ and how-it-works say which is which. **The movement pages needed no change:** they never showed skills or "not measured yet". The methodology page gained `#everyone-tests`.
- **Checked:** the full test suite, types, lint on the changed files, `reference-data:check`, and the regenerated goldens reviewed line by line (every item's z and percentile unchanged). The landing page, the methodology page and `/questions?open=tests` render on the dev server (server HTML only). Not checked: a browser run of the quick-test screens and the results page with synthetic stores.

## Open questions

All are Proposed decisions in [decisions.md](../decisions.md):

- D-159: the three-question results page and its order.
- D-160: ten skills replace the six skill areas, and gymnastics becomes a lens.
- D-161: estimated VO2max as the general-population headline, and which reference (the equation and reference now settled by D-172 and D-173).
- D-162: no conversion of CrossFit percentiles to the general population.
- D-163: micro-tests, the readiness check and the tested-now weight.
- D-164: health and habits never change a fitness score (one labelled exception: the HUNT estimate).
- D-165: the health markers and the heart-health summary.
- D-166: nutrition as habits, not a score, with the safety rules.
- D-167: separate consent, on the device by default.
- D-168: Mandsager cut points with our own labels.
- D-169: build order 5a → 5d, and fitness age as an option (superseded by D-171).
- D-175 to D-179: PR A's build choices.
- D-180 to D-189: PR B's build choices.
- D-199 to D-205: PR C's build choices: the ten skill domains and the overall over ten (D-199), `MEASURABLE_SKILLS` and the speed weights (D-200), the quick tests' references and row choice (D-201), the quick tests in the questionnaire (D-202), the overall among everyone (D-203), the two thresholds (D-204) and the results order and landing strip (D-205).
- D-190 to D-198: PR B-2, the HUNT estimate from answers: the model and its BMI fallback (D-190), the required and optional answers (D-191), the activity-index mapping (D-192), filling a missing resting heart rate (D-193), the band (D-194), where it shows (D-195), its label and copy (D-196), storage and versions (D-197), and fitness age staying in Later (D-198). Decided 2026-12-11. D-206 to D-210: B-2's build choices (cardio card only, D-206; built before the papers were read, D-207; copy details, D-208; the status order for everyone with no run, D-209; no resting-heart-rate readout, D-210).

## Before building

- Every number marked *(unverified)* in research.md §8 to §10 is checked against its primary source.
- Licences: FRIEND 2022 is CC BY-NC-ND (ask the authors, D-032); Springer 2007 is copyrighted (cite, don't copy); LE8 (the AHA); MEPA and the Mini-EAT. Mandsager, Kjær, Loe and the Canadian survey are openly licensed.
- PR B-2: the Nes 2011 and 2014 papers read in full (both paywalled), as listed in [Before building B-2](#before-building-b-2). *Still open: B-2 was built without them (D-207).*
- The repo is public: examples stay synthetic, and nothing here uses a real athlete's results.
