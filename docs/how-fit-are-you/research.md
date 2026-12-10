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
