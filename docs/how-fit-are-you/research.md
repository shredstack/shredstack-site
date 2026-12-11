# Research notes

The evidence behind the model's parameters and wording. Each section says what's well established, what's weak, and which decision it supports. Numbers from our own data come from a committed script (named in each section). Everything else is cited. Research done 2026-12-10.

---

## 1. Which population to compare a lift with (D-047)

**Script:** `node scripts/reference-data/age-vs-population.mjs` (median per age row, all bodyweights, from the committed tables).

| Median back squat, women (lb) | 18–34 | 35–39 | 50–54 | 55–59 | 60+ | all ages |
|---|---|---|---|---|---|---|
| CrossFit 2015 (Kaggle) | 195 | 187 | 165 | 165 (n 83) | no row | 190 |
| Raw powerlifters (OPL) | 248 | 248 | 209 | 198 | 165 | 237 |

- **At the same age, powerlifters are 20–36% stronger** than CrossFitters on squat and deadlift. At 55–59: women's squat +20%, men's +36%; women's deadlift +20%, men's +28%.
- **Ageing moves the medians by a similar amount.** In OPL, going from 55–59 to 60+ drops the median 8–17% (women's squat 198 → 165, men's squat 364 → 303).
- **Consequence:** for a 60+ athlete with no CrossFit 60+ row, the two options in the first draft are both poor matches. CrossFit all-ages (median 190) is mostly 18–34-year-olds. OPL 60+ is age-matched but a different sport.
- **The CrossFit 55–59 row is the closest match:** same population, nearest age. It errs on the hard side: a true CrossFit 60+ row would be weaker, so a 60+ athlete's percentile is slightly understated, never inflated.
- **No experiment can settle this further.** Nobody's "true" percentile is known, so there's nothing to score the options against. The choice is about which comparison group is fairest, and the table above answers that.

## 2. How strongly the metrics move together (D-048, D-051)

**Script:** `npx tsx scripts/reference-data/metric-correlations.ts` (reads the raw Kaggle file in `test_data/`, gitignored). It applies the same cleaning as the committed `crossfit-profiles-2015` table, converts each value to a z-score within its sex × age group, and correlates every pair of metrics reported together by at least 500 athletes. 116,665 athletes reported at least two of the 11 metrics.

| Pair type | Pairs | Median r | Range |
|---|---|---|---|
| lift × lift (squat, deadlift, C&J, snatch) | 6 | 0.81 | 0.72 (deadlift × snatch) to 0.91 (C&J × snatch) |
| benchmark × benchmark (Fran, Grace, Helen, Filthy Fifty, FGB) | 10 | 0.65 | 0.48 to 0.70 |
| benchmark × lift | 20 | 0.52 | 0.33 to 0.71 (C&J × Grace) |
| benchmark × run | 10 | 0.43 | 0.22 to 0.56 |
| run × run (400 m × 5 km) | 1 | 0.56 | |
| lift × run | 8 | 0.23 | 0.12 (squat × 5 km) to 0.29 |
| all 55 pairs | 55 | 0.49 | |

What this means:

- **One lift says a lot about strength.** If two metrics measure the same thing with independent error, the reliability of either one is about their correlation ρ. Its error variance relative to the trait is then (1 − ρ)/ρ: about 0.25 for a lift, 0.55 for a named benchmark and 0.8 for a run.
- **The old k = 2 was far too cautious.** In the same terms it treats a perfect, fresh result as having reliability 1/3 (see §5). With k = 2, one squat at the 8th percentile gave a strength score of 36. The proposed model gives 13, with a likely range of 6–25.
- **Strength and engine are nearly independent** (r ≈ 0.12–0.29). An overall score averages fairly different things, which is why the overall range has to account for domain correlation.
- **Caveats:**
  - These are self-reported maxes from 2015 Games-profile athletes.
  - People who report several metrics are probably more serious.
  - Correlations include a shared "training age" factor.
  - Treat them as good estimates for this population, not universal constants. They should be re-estimated from ShredStack's own data once enough exists.

## 3. Estimating a 1RM from a multi-rep set (D-049)

**Well established**

- **Error grows with reps.** Reynolds, Gordon & Robergs (2006), *J Strength Cond Res* 20(3):584–592 ([PDF](https://www.unm.edu/~rrobergs/478RMStrengthPrediction.pdf)), n = 70. Prediction error (SEE) for chest press: 4.4% of 1RM from a 5RM, 8.0% from a 10RM, 11% from a 20RM. Leg press: about 6%, 10% and 11%. Epley overestimated slightly. Adding age, sex or anthropometrics didn't help.
- **Below 10 reps, the equations agree with each other.** Mayhew et al. (2008), *J Strength Cond Res* 22(5):1570–1577 ([PDF](https://www.unm.edu/~rrobergs/478PredictionAccuracy.pdf)), 103 untrained women, ≤10 reps. Mean error: Epley +0.5 ± 10.2%, Brzycki −2.0 ± 10.5%, Lombardi −0.9 ± 9.2%, Mayhew +1.6 ± 9.4%, Wathen +0.7 ± 10.6%, Lander −1.1 ± 10.5%, O'Conner −3.7 ± 9.1%. Which equation you use matters much less than how much individuals differ.
- **The reps people can do at a given load narrow as the load gets heavier.** Nuzzo et al. (2024), *Sports Med* 54:303–321, [doi:10.1007/s40279-023-01937-7](https://doi.org/10.1007/s40279-023-01937-7), about 7,000 people: the between-person spread was about 2.5 reps at 80% of 1RM and 4.4 reps at 60%.
- **A tested 1RM is noisy too.** Grgic et al. (2020), *Sports Med Open*, [doi:10.1186/s40798-020-00260-z](https://doi.org/10.1186/s40798-020-00260-z): median test–retest CV 4.2% across 32 studies.

**Weak or missing**

- **Olympic lifts:** no validation of rep equations found for the snatch or clean & jerk. Their multi-rep sets are limited by technique and bar speed, not by muscular failure. → D-049: singles only.
- **No study separates error for 2–5 reps from 6–10.**
- **LeSuer et al. (1997)**, reported second-hand via Eston & Evans (2009), [PMC3761544](https://pmc.ncbi.nlm.nih.gov/articles/PMC3761544): all seven equations underestimated the deadlift by 9–14%. Plausible, not verified from the original.
- **Class sets aren't rep maxes.** A 5 × 5 at a set percentage isn't taken to failure, so its e1RM is only a floor. → D-049: lower bound only.

**What the model uses:**

- Conversion error ≈ 1.2% per rep above one. That's consistent with, or slightly more cautious than, Reynolds' 4–6% at 5RM.
- Converted to z units, it's divided by the lift's spread in the population. In the CrossFit table, the SD of ln(load) is about 0.19–0.23 (median across sex × age rows: back squat 0.225, deadlift 0.191, C&J 0.191, snatch 0.223), so we use 0.21.
- That gives conversion variance of 0.003 (2 reps) to 0.052 (5 reps). Next to a lift's 0.25 base error, a 5-rep estimate keeps 0.83 of a single's weight. The first draft's flat 0.85 was a guess that happens to land in the same place, but now it's derived. (Corrected 2026-12-10 while building 2b: this line first said 0.048 and 0.84, an arithmetic slip; the formula and every percentile in scoring-model.md are unchanged.)

## 4. How fast old results lose relevance (D-050)

**Well established, but it describes stopping training, not stale data:**

- **Strength holds for about 3–4 weeks off**, then falls (14.5% over 7.2 weeks):
  - Mujika & Padilla (2001), *Med Sci Sports Exerc* 33(8):1297–1303, doi:10.1097/00005768-200108000-00009.
  - McMaster et al. (2013), *Sports Med* 43(5):367–384, [doi:10.1007/s40279-013-0031-3](https://doi.org/10.1007/s40279-013-0031-3). It also reports long-term gains in elite players of +7.1% / +8.5% / +12.5% at 12 / 24 / 48 months.
  - Bosquet et al. (2013), *Scand J Med Sci Sports* 23(3):e140–e149, [doi:10.1111/sms.12047](https://doi.org/10.1111/sms.12047) (abstract only).
- **Aerobic fitness drops faster:** Coyle et al. (1984), *J Appl Physiol* 57(6):1857–1864 ([PubMed 6511559](https://pubmed.ncbi.nlm.nih.gov/6511559/)) found VO2max −7% in 21 days, levelling off at −16% by day 56.
- **Race-to-race noise** is 1.2–1.9% in shorter races (Hopkins & Hewson 2001, *Med Sci Sports Exerc* 33(9):1588–1592).

**The right model for still-training athletes:** an old result isn't evidence of detraining. The athlete may have improved or declined since, so the question is how far they can drift in either direction. Glicko models this with uncertainty that grows linearly with time, RD² + c²t (Glickman, [glicko.pdf](http://www.glicko.net/glicko/glicko.pdf); Glickman 1999, *Applied Statistics* 48:377–394). Old results fade but never vanish.

**Weak:** no data on how fast an actively training recreational athlete's lifts, runs or benchmarks drift.

**What the model assumes:** drift q = 0.25 z² a year, which is ±0.5 SD, roughly ±10% on a lift, over a year. This is an assumption. Once enough athletes have imported twice, fit it from how far apart their paired results are as the gap between them grows (the calibration in [roadmap.md](roadmap.md)).

| A lift result's weight vs a fresh single | 6 months old | 1 year | 2 years |
|---|---|---|---|
| 90-day half-life (first draft) | 0.25 | 0.06 | 0.004 |
| Drift q = 0.25/yr (proposed) | 0.67 | 0.50 | 0.33 |

## 5. Combining results and reporting a range (D-048, D-051, D-052)

- **Shrinkage:** the first draft's `(Σ w·p + k·50)/(Σ w + k)` is the normal–normal posterior mean, written with w as precision and k as the prior's precision. This is the empirical-Bayes / Stein idea: Efron & Morris (1975), *JASA* 70:311–319, [doi:10.1080/01621459.1975.10479864](https://doi.org/10.1080/01621459.1975.10479864). With one test it reduces to Kelley's true-score formula.
- **Work in z-space, not percentiles.** The conjugate math assumes a roughly normal scale, and averaging percentiles squashes the extremes. A 98th and a 50th average to the 74th as percentiles, but to about the 85th in z.
  - Model: z_i = Φ⁻¹(p_i/100) = θ + e_i, with e_i ~ N(0, σ_i²). Prior θ ~ N(0, 1), the population itself.
  - Posterior: θ̂ = Σ(z_i/σ_i²) / (Σ 1/σ_i² + 1), with variance V = 1 / (Σ 1/σ_i² + 1).
  - Reported domain percentile = 100·Φ(θ̂).
- **Prior strength:** k = (1 − ρ)/ρ for a weight-1 result of reliability ρ, so k = 2 means ρ = 1/3. The CrossFit data gives ρ ≈ 0.81 for a lift (§2), which is k ≈ 0.25.
- **Composites:** standard composites are means (or sums) of parts, re-standardized. The median has no clean error formula and jumps around with 3–5 domains.
  - Composite reliability: Mosier (1943), *Psychometrika* 8:161–168, [doi:10.1007/BF02288700](https://doi.org/10.1007/BF02288700).
  - Re-standardizing: Tellegen & Briggs (1967) is the usual reference (not verified from the text).
  - For a mean of m domain z-scores with average correlation r̄: SE_C = √(Σ V_d)/m. Divide both C and SE_C by S = √((1 + (m−1)·r̄)/m) to express C as a population percentile.
- **Score bands:** norm-referenced tests build an interval on the score scale and convert its ends to percentiles. Centring the interval on the estimated true score (our θ̂) is one of the standard forms (Glutting, McDermott & Stanley 1987, *Educ Psychol Meas* 47:607–614, [doi:10.1177/001316448704700307](https://doi.org/10.1177/001316448704700307)). Many score reports show ±1 standard error (about 68%). We use that as the "likely range": a 90% band from this little evidence would span most of the scale. The band is naturally lopsided: wider near the 50th, narrower in the tails.
- **Not verified:** the exact WISC and NIH Toolbox band procedures (manuals not accessible).

## 6. CrossFit's language for an athlete's weakest area (D-053)

- **Glassman, "What Is Fitness?", CrossFit Journal (Oct 2002)** ([PDF](https://library.crossfit.com/free/pdf/CFJ-trial.pdf), read in full):
  - "You are as fit as you are competent in each of these ten skills."
  - The fitness CrossFit develops is "deliberately broad, general, and inclusive. Our specialty is not specializing."
  - Weak areas are "shortcomings" and "deficiency". The essay never says "weakness".
- **"Weakest link"** is CrossFit Journal and CrossFit coaching language:
  - Dan Williams, "Weakness Bias Training", CFJ (Feb 2010) ([PDF](https://library.crossfit.com/premium/pdf/CFJ_Williams_WeakBias.pdf)): "You are only as strong as the weakest link in your exercise chain."
  - Eric O'Connor, CrossFit Pro Coach (29 Jan 2025): "elevate their weakest link" ([link](https://www.crossfit.com/pro-coach/crossfit-targeting-biasing); read through a summarizer, so check the exact wording before quoting it).
- **"Room for growth":** Shaw & Yinger, CrossFit (27 Apr 2021), "How to Triage Gaps in Your Fitness Game" ([link](https://www.crossfit.com/essentials/how-to-triage-gaps-in-your-fitness-game)): "where you excel and where you have the most room for growth."
- **"Goats"** is community slang, from "scapegoat". It isn't in CrossFit's official glossary (Apr 2024).
- **Not found in any official source:** "the fittest athletes have no weaknesses". Don't attribute it to CrossFit.
- **Gyms:** some affiliates post weekly "Work Your Weakness" programming (we've seen it in PushPress gym data), so members are used to "work on it" framing. No survey of how widespread it is.
- **Choice:** "Most room to grow" is CrossFit's own wording and reads as encouragement to a non-competitive member. "Weakest link" is accurate CrossFit usage but reads as a judgment, so it appears only in the methodology explanation.

## 7. Privacy and consent for saving data (D-055, D-056, D-057)

**Not legal advice.** This is research to frame questions for a privacy lawyer. RCW 19.373, NRS 603A and the CPPA threshold notice were read in primary text. Connecticut, the FTC rule and some GDPR points come partly from law-firm summaries.

- **No name or email doesn't mean anonymous.**
  - A persistent random id kept in the browser and keyed to someone's records is "personal information" under the CCPA, which covers data linkable to a device and persistent "unique identifiers" (Civ. Code §1798.140(v), (aj); [statute](https://cppa.ca.gov/regulations/pdf/20260101_ccpa_statute.pdf)).
  - It's pseudonymous personal data under the GDPR (Art. 4(1), Recital 26).
  - Washington's definition of "deidentified" excludes data linkable to a device.
- **Washington My Health My Data Act** ([RCW 19.373](https://app.leg.wa.gov/RCW/default.aspx?cite=19.373)):
  - **What counts as consumer health data:** data that identifies "past, present, or future physical or mental health status", including "bodily functions, vital signs, symptoms, or measurements" and data "derived or extrapolated from nonhealth information". A computed fitness percentile looks like derived data.
  - **When collection is allowed:** only with **consent obtained before collection**, for a specified purpose, or as *necessary to provide the requested service* ([.030](https://app.leg.wa.gov/RCW/default.aspx?cite=19.373.030)). Scoring someone's entries to show them their result is necessary; keeping them for analytics and population data is a separate purpose. Sharing needs a separate consent.
  - **No small-business exemption** (the size rule only delayed the start date). It's enforced through the Consumer Protection Act, which allows private lawsuits. A privacy policy linked from the homepage is required.
- **Nevada SB 370** (NRS 603A.400–.550): affirmative, voluntary consent before collection, except where necessary for the service. Separate consent for sharing, and a posted policy.
- **Connecticut:** a narrower definition (data used to identify a health *condition or diagnosis*), so lower risk unless a condition is inferred.
- **FTC Health Breach Notification Rule** (16 CFR 318, 2024): an app drawing data from more than one source can be a "personal health record", and sending data to ad or analytics pixels counts as a breach. The risk is low while there are no accounts. **Keep third-party scripts off tool pages.**
- **CCPA thresholds** (e.g. revenue over $26.6M) are very likely not met. **CalOPPA** still requires a posted privacy policy once identifiers or emails are collected.
- **COPPA:** persistent identifiers from under-13s are personal information. Don't store data from anyone under 13.
- **GDPR / ePrivacy:** storing an identifier on the device for something not strictly necessary needs consent (ePrivacy Art. 5(3); EDPB Guidelines 2/2023). It applies to EU visitors.
- **Design implications:**
  1. Score without keeping anything.
  2. Ask before saving: a clear yes/no, nothing pre-ticked, saying what's kept and why.
  3. Publish a Consumer Health Data Privacy Policy (categories, purposes, processors: Vercel and Neon; rights).
  4. Delete by anonymous id, and let people withdraw.
  5. No IP addresses stored with entries.
  6. Age group, not birth date.
  7. No free text.
  8. Months, not exact dates.
  9. A fixed retention period.
  10. Suppress published cells with fewer than 10–30 people (we already use `MIN_N` 30 and `EARLY_MIN_N` 10).
  11. Get fresh consent when accounts with email arrive.

---

Sections 8 to 10 were researched on 2026-12-11 for [plans/phase-5-fitness-level.md](plans/phase-5-fitness-level.md) (D-159 to D-169, Proposed). A source marked ✓ was read in its primary text. One marked **(unverified)** came from a secondary summary or from memory: check it against the primary source before any number from it ships.

## 8. Comparing athletes with the general population (D-159 to D-163, D-168)

### 8.1 What CrossFit means by fitness

- **Glassman, "What Is Fitness?", CFJ (Oct 2002)** ✓ ([PDF](https://library.crossfit.com/free/pdf/CFJ-trial.pdf)) sets three standards:
  1. the ten general physical skills: "cardiovascular/respiratory endurance, stamina, strength, flexibility, power, speed, coordination, agility, balance, and accuracy". (The body text's sentence lists nine and leaves out speed; the sidebar "General Physical Skills" lists and defines all ten, e.g. speed: "minimize the time cycle of a repeated movement".) Cardio, stamina, strength and flexibility come through training; coordination, agility, balance and accuracy through practice; power and speed through both;
  2. the hopper: performance at "any and every physical task imaginable";
  3. the three metabolic pathways.
- **Sickness–wellness–fitness:** "Fitness is and should be 'super-wellness.'" Its figure lists blood pressure, body fat, bone density, triglycerides, good and bad cholesterol, flexibility and muscle mass; the text adds HDL and resting heart rate and gives examples (blood pressure 160/95 pathological, 120/70 healthy, 105/55 athlete). Strength isn't on the marker list. It gives no protocols, cut-offs or norms.
- **The hopper is relative to other people:** fitness "can be measured by your capacity to perform well at these tasks in relation to other individuals", which supports comparing with a population at all.
- **Licence:** © CrossFit, no reuse licence: quote briefly only.
- **Nutrition at the base:** CrossFit's "Theoretical Hierarchy of Development" (Glassman, "Foundations", CFJ 2002) puts nutrition at the bottom, under metabolic conditioning, gymnastics, weightlifting and sport **(unverified here; from the CrossFit Level 1 material, check the text before quoting)**.

### 8.2 Tests with general-population norms, by skill

| Skill | Best simple test | Adult population norms | Source and licence |
|---|---|---|---|
| Cardio | VO2max (lab) | Yes, by sex × decade, ages 20–89 | FRIEND: Kaminsky et al. 2015, *Mayo Clin Proc* 90:1515–23 ✓ ([doi](https://doi.org/10.1016/j.mayocp.2015.07.026)), publisher copyright; 2022 update (n = 22,379), *Mayo Clin Proc* 97(2):285–293 ✓ ([doi](https://doi.org/10.1016/j.mayocp.2021.08.020)), **CC BY-NC-ND 4.0** per Crossref: "no derivatives" probably rules out interpolated tables, and whether a free tool on a site with affiliate links is non-commercial is unclear, so ask the authors (D-032) |
| Cardio | Estimated METs (treadmill) | Table 2 ✓, "Classification of Cardiorespiratory Fitness by Age and Sex": peak estimated METs (from treadmill speed and grade at peak) for women and men in eight age rows (18–19, 20–29 … 70–79, ≥80), as five groups: Low (<25th), Below average (25th–49th), Above average (50th–74th), High (75th–97.6th), Elite (≥97.7th). Ranges only, no count per row | Mandsager et al. 2018, *JAMA Netw Open* 1:e183605 ✓ ([PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC6324439/)), **CC BY** ("an open access article distributed under the terms of the CC-BY License", checked 2026-12-11). 122,007 patients referred for treadmill testing at Cleveland Clinic, 1991–2014, so less fit than a healthy sample. **Used** for "Among everyone your age" (D-173): table `mandsager-2018-crf` |
| Cardio | VO2max (lab), Norway | Mean ± SD by sex and age | Loe et al. 2013, *PLoS One* 8:e64319 ✓ (HUNT3, CC BY). A healthy volunteer group, fitter than US samples |
| Cardio | VO2max estimated without exercise | Equation (age, sex, waist, resting heart rate, activity); R² 0.61 women, 0.56 men; SEE 5.7 and 7.2 mL/kg/min | Nes et al. 2011, *Med Sci Sports Exerc* 43:2024–30 ✓ ([doi](https://doi.org/10.1249/MSS.0b013e31821d3f6f)). Implementing an equation is generally fine; the calculator's terms are unverified. **Not used yet** (D-180): the coefficients will be read from the paper itself; values circulating in summaries and AI answers are not used |
| Cardio | Submaximal treadmill (estimated VO2max) | Yes, but ages 12–49 only | NHANES 1999–2004, public domain (US government). Summary paper Wang et al. 2010, *Arch Intern Med* **(unverified)** |
| Cardio | Race time → VO2 | Equation only | **No peer-reviewed 5 km → VO2max equation was found.** The common Daniels–Gilbert "VDOT" formula is from a 1979 book (Daniels J, Gilbert J, *Oxygen Power*, 1979; **used**, D-172): oxygen cost at race speed v (m/min), −4.60 + 0.182258·v + 0.000104·v², divided by the share of VO2max sustainable for the race's duration t (min), 0.8 + 0.1894393·e^(−0.012778·t) + 0.2989558·e^(−0.1932605·t). The coefficients are in `DANIELS_GILBERT` and reproduce the 5 km times of the VDOT tables in Daniels' *Running Formula* to within 0.1 (30:40 → 30, 24:08 → 40, 19:57 → 50, 17:03 → 60; the table values are from memory of the book, **not re-checked against a copy here**); Concept2's 2 km row formula didn't validate well in the one test found. So a converted value is shown as a band (about ±5 mL/kg/min, ShredStack judgment), not one number. Equations for the 12-minute run (Cooper 1968, *JAMA* 203:201) and the 1-mile Rockport walk (Kline 1987, *Med Sci Sports Exerc* 19:253) are published |
| Strength | Grip strength (dynamometer) | Yes, percentiles by sex × age | NHANES 2011–2014 microdata, public domain; Perna et al. 2016, *J Strength Cond Res* 30:867–74 (abstract ✓). UK centiles: Dodds et al. 2014, *PLoS One* 9:e113637 ✓ (CC BY) |
| Stamina / strength | Push-ups in 40 s | Mean, SD and quartiles by sex and age, ages 20–65 (random Norwegian sample, n = 726; 32% took part, skewed to higher socioeconomic status) | Kjær et al. 2016, *BMC Sports Sci Med Rehabil* 8:37 ✓ (CC BY, data CC0). Also vertical jump and a back-extension hold |
| Strength | Push-ups (outcome) | Thresholds only (men, firefighters) | Yang et al. 2019, *JAMA Netw Open* 2:e188341 ✓ (CC BY): ≥40 vs <10 push-ups, IRR 0.04 for cardiovascular events (37 events). ACSM and CSEP categories are copyrighted |
| Stamina | Plank | **No population norms found** | — |
| Strength | 1RM relative to bodyweight | **No population norms exist.** NHANES's only lower-body strength test (isokinetic knee extension, 1999–2002) covered ages 50+ only; powerlifting data (van den Hoek et al. 2024, *J Sci Med Sport*) is a trained group | — |
| Power | Standing long jump, vertical jump | Youth and athletes; adult population data thin | — |
| Flexibility | Sit-and-reach (also grip, jump height) | Percentiles, nationally representative Canadians 2016–17 (n = 5,188) | Hoffmann et al. 2019, *Health Rep* 30(10):14 (Canadian Health Measures Survey), **Statistics Canada Open Licence** (attribution); tables not yet seen. Flexibility had no health association in an earlier Canadian analysis: descriptive only |
| Flexibility / strength / balance | Sitting-rising test (0–10) | Norms, Brazil, n = 6,141 (Araújo et al. 2020, *Eur J Prev Cardiol* 27:888, ©) | Outcome: Brito et al. 2014 (online 2012), *Eur J Prev Cardiol* 21:892, doi:10.1177/2047487312471759: score 0–3 vs 8–10, HR 5.44; each point about 21% better survival; ages 51–80 |
| Balance | One-leg stand, eyes open and closed (45 s cap) | Mean and SD by decade, n = 549 | Springer et al. 2007, *J Geriatr Phys Ther* 30:8 ✓ (doi:10.1519/00139143-200704000-00003), ©. Eyes open hits the cap under 50; eyes closed separates people (women 18–39 about 13 s, 50–59 about 8 s) |
| Balance | 10-second one-leg stand | Pass/fail, ages 51–75; failing: all-cause mortality HR 1.84 (1.23–2.78) | Araújo et al. 2022, *Br J Sports Med* 56:975–80 ✓ ([doi](https://doi.org/10.1136/bjsports-2021-105360)) |
| Power | Vertical jump | Means (Kjær 2016, CC BY); percentiles, China ages 8–80 (He et al. 2023, licence **unverified**). Standing long jump: children only | App-measured jumps carry error |
| Agility, coordination, speed | T-test, hexagon, wall toss, sprints | **No adult general-population norms**; youth, masters-athlete and elite data only | — |
| Accuracy | — | **No normative field test** | — |

### 8.3 Is there a bridge from CrossFit percentiles to the general population?

- **No published bridge exists** for lifts or benchmarks. National surveys don't measure a 1RM or a CrossFit benchmark, and no large untrained-adult 1RM dataset exists.
- **Studies of CrossFit participants:** elite CrossFit women (n = 11) had VO2max 55.7 ± 4.2 mL/kg/min (Sauvé et al. 2024, *Sports* 12:162, CC BY), far above FRIEND's 90th percentile for their age. Recreational CrossFitters' values are spread across many small studies **(unverified)**. Mangine et al. 2023 (*Sports* 11:24, CC BY) gives Open percentiles 2011–2022, still a self-selected group. That supports the caveat that the CrossFit 2015 group is fitter than most adults, but it's too thin to convert one athlete's percentile.
- **Options considered:**
  1. measure something with population norms (VO2max from a run, grip): measured and sourced. Later, athletes who log grip alongside their 1RMs would let ShredStack build its own empirical bridge;
  2. assume where CrossFitters sit in the population and map quantiles: an invented standard, against principle 1;
  3. threshold messages where only cut-offs exist (push-ups, one-leg stand).
- **→ D-162:** option 1 where a shared measure exists, option 3 elsewhere, never option 2.

### 8.4 What a general-population percentile means for health

- **Mandsager et al. 2018**, *JAMA Netw Open* 1:e183605 ✓ ([doi](https://doi.org/10.1001/jamanetworkopen.2018.3605), CC BY): 122,007 treadmill tests. Groups by percentile of fitness for age and sex: low (<25th), below average (25th–49th), above average (50th–74th), high (75th–97.6th), elite (≥97.7th). Elite vs low: adjusted mortality HR 5.04; elite vs high: 1.29. No upper limit to the benefit. **→ D-168** uses these cut points with ShredStack's own labels. Table 2 ✓ gives each group's METs range by sex and age row (the 1991–2014 Cleveland Clinic cohort, median follow-up 8.4 years); it's built as `mandsager-2018-crf` (D-173, D-175). The paper converts with 1 MET = 3.5 mL/kg/min (`ML_KG_MIN_PER_MET`).
- **Kodama et al. 2009**, *JAMA* 301:2024–35 ✓: each 1 MET higher, all-cause mortality RR 0.87.
- **Grip:** Leong et al. 2015, *Lancet* 386:266–73 ✓ (PURE, n = 139,691): HR 1.16 per 5 kg lower. Celis-Morales et al. 2018, *BMJ* 361:k1651 ✓ (UK Biobank): 1.20 (women), 1.16 (men) per 5 kg lower.

## 9. Health markers (D-164, D-165, D-167)

| Marker | Population reference | Outcome link | Self-report |
|---|---|---|---|
| Resting heart rate | Ostchega et al. 2011, NCHS *National Health Statistics Reports* 41 ✓ ([PDF](https://www.cdc.gov/nchs/data/nhsr/nhsr041.pdf), public domain): NHANES 1999–2008, seated 30-s pulse, percentiles by sex and age. **Used** (PR B, D-186): Tables 2 and 3 parsed from the cached PDF into `nhanes-rhr` | Zhang et al. 2016, *CMAJ* 188:E53–63 ✓ ([doi](https://doi.org/10.1503/cmaj.150535)): RR 1.09 per +10 bpm, all-cause | Good. A wearable's overnight value reads lower than NHANES's seated pulse, so say so |
| Blood pressure | 2025 AHA/ACC guideline: keeps the 2017 categories (Normal <120/<80; Elevated 120–129/<80; Stage 1 130–139 or 80–89; Stage 2 ≥140 or ≥90) ✓ ([AHA](https://professional.heart.org/en/science-news/2025-high-blood-pressure-guideline/top-things-to-know)). NHANES 2021–2023: 47.7% of adults have hypertension (NCHS Data Brief 511 ✓). Severe: above 180 and/or above 120 (heart.org "Understanding Blood Pressure Readings" ✓). **Used** (`BP_CATEGORIES`, `BP_SEVERE`) | Strongest modifiable cardiovascular risk factor | Moderate: many people don't know their numbers |
| Waist-to-height ratio | NICE NG246 ✓ ([link](https://www.nice.org.uk/guidance/NG246)): 0.4–0.49 healthy, 0.5–0.59 increased, ≥0.6 high, for adults with a BMI under 35, including people with high muscle mass (1.9.14). **Used** (`WHTR_BANDS`) | Better than BMI for central adiposity | Good with instructions (self vs measured r ≈ 0.97) |
| Body-fat % | Kelly et al. 2009, *PLoS One* 4:e7038 ✓ (NHANES DXA, CC BY) | Weaker cut-off evidence | **Poor from consumer scales** (limits of agreement about −14 to +9 points): not asked |
| Lipids, glucose | NHANES (public domain). ADA 2025 categories **not verified** (2026-12-11: PMC serves no full text for it). The glucose bands used come from LE8's Table 1 ✓, which itself labels 100–125 mg/dL and 5.7–6.4% "prediabetes" (`LE8.glucoseNoDiabetes`) | Strong | Only with recent labs; recall is poor |
| Sleep | AASM/SRS 2015 ✓: ≥7 h (**used**, `SLEEP_RECOMMENDED_HOURS`). CDC BRFSS 2020: 33.2% of adults sleep less (**not re-found** 2026-12-11, so not used in copy) | U-shaped | Moderate |
| Physical activity | 2018 Physical Activity Guidelines ✓ (150 minutes, strength 2 days; **used**). NHIS **2020**: 24.2% of adults met both parts (CDC FastStats ✓; corrected from "NHIS 2022, about 24%"; `US_MEET_BOTH_PAG`). Exercise Vital Sign: Coleman et al. 2012, *Med Sci Sports Exerc* 44:2071–6 ✓; its exact question wording **wasn't verified**, so the questions are ShredStack's own wording | Strong | Moderate (people over-report) |
| Life's Essential 8 | Algorithm: Lloyd-Jones et al. 2022, *Circulation* 146:e18–e43 ✓ ([doi](https://doi.org/10.1161/CIR.0000000000001078)). NHANES 2013–2018: mean adult score 64.7 (women 67.0, men 62.5); 19.6% high (Lloyd-Jones et al. 2022, *Circulation*, status paper; pages **unverified**) | High vs low: about 8.9 more life-years at 50 (Ma et al. 2023, *Circulation*, details **unverified**); all-cause HR 0.42 (Sun et al. 2023, *BMC Med* ✓) | Diet, activity, nicotine, sleep and BMI are self-reportable; BP, lipids and glucose need numbers |
| HRV | **No usable population norms across devices** | — | Device-specific: not asked |
| Heart-rate recovery | Cole et al. 1999, *NEJM* 341:1351–7 ✓ (≤12 bpm at 1 min, adjusted RR 2.0) | Clinical protocol only | A post-workout watch reading isn't comparable: not asked |
| Wearable VO2max | Apple Watch underestimates by about 6 mL/kg/min, MAPE about 13% (Lambe et al. 2025, *PLoS One* ✓); Garmin 7–18% in small studies | — | Shown as a device estimate, low precision |

- **Life's Essential 8's licence:** the AHA owns the copyright and the "Life's Essential 8" name. For-profit educational uses follow its permission guidelines, and the advisory says the table shouldn't be the sole guide for individuals. The point thresholds were checked against the paper's Table 1 ✓ (2026-12-11) and are in `LE8`, including "each minute of vigorous activity should count as 2 minutes", the 20-point penalty for treated blood pressure and cholesterol, and the indoor-smoker penalty. How missing components are scored is in the supplement (not read); the MIT-licensed `essential8` R package averages what's present, and so does ShredStack's summary. **→ D-165:** built unbranded, always "*n* of 8", never compared with the US mean (D-181).
- **Privacy:** Washington's My Health My Data Act covers "vital signs … or measurements" and needs separate consent to collect and to share (research §7). The FTC rule treats sharing through analytics pixels as a breach. GDPR treats health data as a special category. **→ D-167.** Not legal advice.

## 10. Nutrition (D-166)

- **No validated way to turn diet answers into a fitness percentile** was found. Diet quality is only weakly and inconsistently associated with fitness in cross-sectional data (Framingham: about 5% higher peak VO2 per 1 SD of AHEI, no causal claim; [PMC9934801](https://pmc.ncbi.nlm.nih.gov/articles/PMC9934801)), and the tool already measures performance directly.
- **Protein:** Morton et al. 2018, *BJSM* 52:376–384 ([PMID 28698222](https://pubmed.ncbi.nlm.nih.gov/28698222/); 49 RCTs): gains in fat-free mass plateau at about 1.6 g/kg/day (upper CI about 2.2, **unverified**). Nunes et al. 2022, *J Cachexia Sarcopenia Muscle* 13:795–810: lean mass SMD 0.22, lower-body strength SMD 0.40 at ≥1.6 g/kg, low-to-moderate certainty. ISSN position stand (Jäger et al. 2017, *JISSN* 14:20): 1.4–2.0 g/kg/day, about 0.25 g/kg per dose. Real but small group effects: they can't be read back from one person's answers.
- **Carbohydrate:** ACSM/AND/DC joint position (Thomas, Erdman & Burke 2016, *Med Sci Sports Exerc* 48:543–568): needs scale with training load (table values **unverified** here). Studies of CrossFitters find carbohydrate below recommendations with protein adequate (scoping review [PMC12143013](https://pmc.ncbi.nlm.nih.gov/articles/PMC12143013/); food records, n = 62, [PMC7369802](https://pmc.ncbi.nlm.nih.gov/articles/PMC7369802/)). This is the most actionable habit for this population.
- **Self-report error:** athletes under-report energy intake by about 19% against doubly labelled water (Capling et al. 2017, *Nutrients* 9:1313). Hand-portion estimates are rough.
- **Population comparisons:** 12.3% of US adults met the fruit recommendation and 10.0% the vegetable one in 2019 (Lee et al., *MMWR* 2022;71(1):1–9 ✓). Average HEI-2020 score 58/100 (USDA; **not re-found** 2026-12-11, so not used in copy). Fibre: about 7% meet the adequate intake (NHANES 2013–2018, from summaries, **unverified**).
- **Health link:** top vs bottom diet quality, all-cause mortality RR about 0.78 (Schwingshackl & Hoffmann 2015 and 2018, *J Acad Nutr Diet*). Observational.
- **Short screeners:** NCI's Dietary Screener (26 items, too long; NHANES comparisons; public-domain status **unverified**); MEPA (16 items, LE8's diet measure, no published reuse licence); MEDAS-14 (no US norms); Mini-EAT (9 items, predicts HEI-2015 with r = 0.71; Lara-Breitinger et al. 2023, *JAHA*; licence variant **unverified**). → D-166: our own wording citing guidelines, a validated block once licensed.
- **Eating-disorder risk:** calorie-tracking apps were reported by 73% of people with eating disorders as contributing to symptoms (Levinson et al. 2017, *Eating Behaviors*); women in CrossFit report more restriction and drive for thinness than men (*J Bras Psiquiatr* 2022, n = 194). LEAF-Q, LEAM-Q, BEDA-Q and SCOFF are for clinician-supervised use and would give mostly false positives in an anonymous tool; the IOC's 2023 REDs consensus calls for clinical assessment (Mountjoy et al., *BJSM* 57:1073–97). → D-166: no screening, no weight or calorie numbers, a static REDs resource note. Its support links (`SUPPORT_LINKS`) were each opened and checked on 2026-12-11; NEDA's helpline closed in 2023 and isn't listed.
- **Sleep and alcohol:** sleep loss of 6 h or less lowers exercise performance by about 7.6% on average (Craven et al. 2022, *Sports Med*, from the abstract). Alcohol after exercise lowered muscle protein synthesis by 24% even with protein (Parr et al. 2014, *PLoS ONE*, n = 8 men).
