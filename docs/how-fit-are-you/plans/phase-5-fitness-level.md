# Plan: Phase 5, a real fitness level (everyone, ten skills, health and habits)

**Status:** Three PRs (2026-12-11, D-171): **PR A** (5a) **Done** (built 2026-12-11; its build choices are D-175 to D-179, Proposed), **PR B** (5b + 5d) **Done** (built 2026-12-11, saving switched off; its build choices are D-180 to D-189, Proposed), PR C (5c) not started. See [Implementation plan](#implementation-plan-three-prs-d-171). D-171 to D-174 settle the choices PR A needs; the rest of D-159 to D-169 stay Proposed until their PR is built. The evidence is in [research.md](../research.md) §8 to §10. This plan widens the roadmap's Phase 5 ("Health markers card, estimated VO2max") into the whole answer to "how fit am I?".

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

**Fitness age** (option, D-169): the HUNT group's "fitness age" turns a VO2max into the age at which it would be average. It's easy to grasp and motivating, but we'd only offer it once its source and licence are checked.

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
| **C** | 5c: ten skills, micro-tests, the "among everyone" overall | None expected (micro-test answers live in the existing answer store) | Bump with new goldens (D-160) | None | NHANES grip table built; Kjær, Springer, Araújo and Canadian survey values checked |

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
- **HUNT VO2max** (Nes 2011) fills the "among everyone" cardio card only when there's no eligible run, labelled *Estimated from your answers*, with its own wider band. It never changes a CrossFitter domain (D-164). *(Deferred to a follow-up, D-180.)*
- **Fitness age** only if its source and terms check out (D-169); otherwise it moves to Later. *(It moved to Later, D-187.)*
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

## Before building

- Every number marked *(unverified)* in research.md §8 to §10 is checked against its primary source.
- Licences: FRIEND 2022 is CC BY-NC-ND (ask the authors, D-032); Springer 2007 is copyrighted (cite, don't copy); LE8 (the AHA); MEPA and the Mini-EAT. Mandsager, Kjær, Loe and the Canadian survey are openly licensed.
- The repo is public: examples stay synthetic, and nothing here uses a real athlete's results.
