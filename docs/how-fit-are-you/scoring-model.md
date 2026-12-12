# Scoring model

**Status:** Half 1, the population layer (Phase 2b), self-reported evidence (Phase 2c), the questionnaire's engine (Phase Q), community percentiles (D-106), cardio fitness among everyone your age (Phase 5 PR A), and the ten skills, quick tests and the overall among everyone (Phase 5 PR C, D-199 to D-205, Proposed) are **built** (`MODEL_VERSION` in `src/lib/fitness-profile/score/config.ts`). The evidence behind the population layer's numbers is in [research.md](research.md), and its decisions are D-042 to D-054, D-059, D-060 and D-062 to D-066 in [decisions.md](decisions.md); self-reports are D-046, D-075 and D-076. v1's test-week scoring is in `src/lib/fitness-test/` and summarized in [product.md](product.md#test-week-v1).

## Rules every part follows

- **Pure and deterministic.** `score(profile, overrides, athlete, library, asOf)`: no `Date.now()`, no I/O, same input → same output. It runs in the browser. A purity test scans the module for clocks, `fetch` and `node:` imports.
- **Every judgment constant lives in one config file**, labelled with its source or "ShredStack judgment": `score/config.ts` for Half 1, and `population/config.ts` for the population layer (both under `src/lib/fitness-profile/`).
- **Versioned.** `model_version`, `library_version` and the reference-table versions used are shown in "Data & confidence".
- **What the model must never claim:**
  - "you can't do X" from missing data;
  - a Scaled score compared with Rx norms;
  - medical conclusions from health markers;
  - a gym's RX, the Open's RX and the 2003 table's RX as the same thing.

---

## Half 1: standards-referenced (built)

Compares the athlete with the RX standard, the movement ladder, common RX loads and their own max. It needs no population data (D-015). Constants are in `src/lib/fitness-profile/score/config.ts`; code is in `score/index.ts`, `points.ts`, `decay.ts` and `prerequisites.ts`.

1. **Overrides and exclusions:**
   - review answers apply;
   - excluded, pain-flagged (unless "count it anyway"), layer-2 failures and `performed_step: null` are dropped;
   - only pain is offered back for "count it anyway": a contract 1.1 file says why each exposure is excluded (`exclusion_reason`, D-142); a 1.0 file's pain note is the clue (`exclusionKind`);
   - a profile scores against its own library version when ShredStack accepts it (every published one: 2027.02, 2027.01, 2026.12), else the current one (D-147, D-156);
   - basic movements (contract 1.2's `basic_movements`: cardio, bodyweight accessories, carries, sleds) aren't scored; they're shown on the review screen only (D-155);
   - loads are converted to lb (`LB_PER_KG`).
2. **Recency:** weight `0.5^(age_days / half-life)`.
   - Half-lives: `HALF_LIFE_DAYS_SKILLS`, `HALF_LIFE_DAYS_LOADED` (90 d) and `HALF_LIFE_DAYS_MONOSTRUCTURAL` (180 d).
   - Stale after `STALE_AFTER_DAYS` (183).
   - Gym-modified evidence: `COMPARABILITY_GYM_MODIFIED` (0.7).
3. **Movement competency (ladder movements):**
   - **Current level:** D-025.
   - **Readiness:** the difficulty of that step.
   - **Tiers:** Not started (< `TIER_BUILDING_FROM`), Building, Close (from `TIER_CLOSE_FROM`), RX sometimes, RX reliable (≥ `RX_RELIABLE_SHARE` RX across ≥ `RX_RELIABLE_MIN_EXPOSURES`), Beyond RX.
   - **Too little data:** fewer than `MIN_USABLE_EXPOSURES` gives "Not enough evidence. Tell us your level."
   - **Next milestone:** the next `NEXT_MILESTONE_STEPS` steps, plus the prerequisites the data can check (met / not met / unknown).
   - **Confidence:** high / medium / low.
4. **Loaded movements, three lenses that are never merged:**
   - **A:** load ÷ that workout's RX. History only.
   - **B:** load ÷ common RX for the movement and sex (gym mode, else the library's `common_rx_lb`).
     - Score: the decayed weighted median.
     - Heavy-RX weighting: × `HEAVY_RX_SCALED_WEIGHT` (0.4) for Scaled, × `HEAVY_RX_COMPLETED_WEIGHT` (1.3) for Rx.
     - Heavy RX is the file's `heavy_rx`, except (D-143) when the export didn't know the athlete's sex and a 1.1 file has the workout's RX pair: then that sex's RX above `HEAVY_RX_RATIO` (1.2) × the common RX (`heavyRx`).
     - Tiers: Building < `LENS_B_CLOSE_FROM` ≤ Close < `LENS_B_RX_READY_FROM` ≤ RX-ready.
     - A scaled workout whose comment gives only a load means the movement was done to standard at a lighter load.
   - **C:** load ÷ the athlete's max for the related lift.
5. **Lifts:**
   - The best made set per lift.
   - **e1RM** by Epley from sets of ≤ `E1RM_MAX_REPS` (5); a single is used as-is.
   - Bodyweight ratio when bodyweight is known. Missed attempts are history only.
6. **SEI (lens C):** for sets of ≤ `SEI_MAX_SET_REPS` of the same lift as a known max, compare load ÷ 1RM with `expectedPctOfMax(reps) = 1 / (1 + reps/30)`.
   - Above expected by `SEI_ABOVE_EXPECTED`: "your max may be out of date, or your strength endurance is unusually good. Worth a retest" (both possibilities, never one).
   - Below by `SEI_BELOW_EXPECTED`: "strength fades under fatigue".
   - *Example (synthetic):* 5 × 12 back squats at 150 lb with a logged 1RM of 190 lb is 79% for 12 reps, against 71% expected for 12 reps fresh. That's 8 points above in whole percents (`SEI_COMPARE_WHOLE_PERCENT`), so the "retest" message shows.
7. **Benchmarks and Open history:** history lists. An Rx, standard-version result is marked eligible for population comparison. Scaled is never compared with Rx.
8. **Population outputs** are typed but `status: "awaiting_reference_data"` inside `score()`. They stay that way: the population layer is a separate function (below). Golden snapshots in `tests/fixtures/fitness-profile/golden/half1-*.json`, taken before any 2b code, prove `score()` didn't change; `half1-v1-1-synthetic-unknown-sex.json` pins contract 1.1's fields.

---

## Population layer (Phase 2b)

**Built.** Code: `src/lib/fitness-profile/population/` (`config.ts` constants, `items.ts` extraction and source choice, `model.ts` domain math, `copy.ts` every string, `index.ts`). Tests: `tests/fitness-profile/population-*.test.ts` and `golden-population.test.ts`.

    scoreProfile(profile, overrides, athlete, library, asOf, tables) = { ...score(…), population: scorePopulation(score(…), library, tables, asOf) }

`score()` itself never changes behavior. The tables arrive already loaded (see [reference-data.md](reference-data.md#loading-in-the-browser)); while one the profile needs is still loading, `population.status` is `"loading"` and no domain is scored (D-066). The output records the table ids and versions it used.

### Metric map

*Decided (D-042, D-044).* `METRIC_MAP` and `LIBRARY_DOMAIN_TO_RADAR` in `population/config.ts`. Domain weights are ShredStack judgment. `tests/fitness-profile/scoring-model-doc.test.ts` checks this table against the code.

**Lifts.** The value looked up is Half 1's `e1rmLb`, the number on the card, except snatch and clean & jerk, which use the best made single (D-049).

| Library lift | Reference (primary → context) | Domain weights |
|---|---|---|
| `back-squat` | CrossFit 2015 → raw powerlifters | strength 1 · phosphagen 1 |
| `deadlift` | CrossFit 2015 → raw powerlifters | strength 1 · phosphagen 1 |
| `bench-press` | raw powerlifters (only source) | strength 1 · phosphagen 1 |
| `clean-and-jerk` | CrossFit 2015 (singles only, D-049) | power 0.6 · strength 0.2 · coordination 0.2 · phosphagen 1 |
| `snatch` (squat/full snatch) | CrossFit 2015 (singles only, D-049) | power 0.5 · coordination 0.4 · strength 0.1 · phosphagen 1 |
| other 16 lifts, including `power-snatch`, `jerk`, `clean`, `squat-clean`, `power-clean`, `front-squat`, `strict-press`, `thruster` | the community table when one exists ([below](#community-percentiles)), else "No population data for this lift yet" (no proxies, D-044) | `COMMUNITY_WEIGHTS`; none without a community table |

- A made set of more than 1 rep from a class strength part (`source: "strength_part"`) isn't a max effort. Its e1RM is a floor: the card says "At least the …th percentile", and it enters the domains at its own percentile, so it can only understate (D-062).
- A lift with no made set of 5 reps or fewer, or a snatch or C&J with no made single, says what to add.

**Named benchmarks and runs:** a result is eligible when it's Rx, the standard version (`canonical` not false), a single effort (`format` not `interval`), and its score reads as the metric's unit (a time, or reps for Fight Gone Bad). The best eligible result per benchmark is used; the others stay listed with their reason.

| Benchmark | Reference (primary → context) | Value | Domain weights |
|---|---|---|---|
| `fran` | CrossFit 2015 (Mangine 2018 if it fails to load) | seconds | stamina 0.4 · power 0.2 · coordination 0.2 · cardio 0.2 · glycolytic 1 |
| `grace` | same | seconds | power 0.4 · stamina 0.4 · coordination 0.2 · glycolytic 1 |
| `helen` | same | seconds | cardio 0.4 · stamina 0.4 · coordination 0.2 · glycolytic 0.4 · oxidative 0.6 |
| `filthy-fifty` | same | seconds | stamina 0.5 · cardio 0.5 · oxidative 1 |
| `fight-gone-bad` | same | reps | stamina 0.5 · cardio 0.3 · power 0.2 · glycolytic 0.5 · oxidative 0.5 |
| `run-400m` | CrossFit 2015 | seconds | cardio 0.4 · stamina 0.3 · power 0.3 · speed 0.3 · glycolytic 1 |
| `run-5k` | CrossFit 2015 → recreational runners | seconds | cardio 1 · oxidative 1 |
| 12 other named benchmarks, row / ski / bike, 1-mile run | the community table when one exists ([below](#community-percentiles)), else none yet | `COMMUNITY_WEIGHTS` | none without a community table |

**Movements** (D-043, D-199): each movement with a tier (not "not enough evidence") becomes a model estimate. Its domains come from the library's `Movement.domains`, one to one onto the ten skills (`LIBRARY_DOMAIN_TO_RADAR`; the library's `cardio_endurance` is `cardio`). Nothing is dropped or renormalised. Until PR C, coordination and accuracy were one area, balance and agility fed a "Gymnastics" area, and flexibility and speed were dropped; gymnastics is now a readiness view of the movements, not a domain.

**Speed** (D-200): `run-400m` and, in `COMMUNITY_WEIGHTS`, `row-500m` and `ski-500m` give speed 0.3 (ShredStack judgment), the only sprint-length efforts. `mary`'s former gymnastics weight is balance (pistols).

**Not used for population scores:** lens B (D-054), lens C / SEI, Open history, test week, Scaled results.

### Choosing the source

*Decided (D-047; details D-063).* `items.ts` and the lookup's `nearestAge` option (`src/lib/reference-data/lookup.ts`).

1. Use the CrossFit 2015 table, with the athlete's own age group or a merged row containing it (`55+`, `50+`, `35+`).
2. If the table has no row for the athlete's group, use its **nearest age group** (smallest gap in years, then the narrower row, then the younger). For a 60+ woman's squat that's 55–59, labelled "the oldest group in this dataset"; it's a little younger, so the result errs low.
3. Use all-ages only when the athlete hasn't given an age.
4. Raw powerlifters are the primary source only for bench press. For squat and deadlift they're a context line ("Among raw powerlifters, not CrossFitters: …"), never in domain scores.
5. The recreational-runner 5 km is a context line. Mangine is used only if the CrossFit table fails to load.
6. Never blend tables: a blend describes a population that doesn't exist.

### Buckets and what a card says

*Built.* Strings: `population/copy.ts`.

- **Bucket:** sex × age group × 10-lb bodyweight band (lifts only), with the lookup fallback `age_bw → age → nearest_age_bw → nearest_age → all_ages_bw → all_ages` (D-040, D-047). A kg bodyweight is converted before banding.
- **Required inputs:** sex is required for any comparison ("Add your sex in About you…", which is right on every path, D-086). Age group and bodyweight are optional, and each card says what adding them would improve.
- **"Compared with" line** under every percentile, built from the lookup result and never typed by hand: `women 35–39, 140–149 lb · CrossFit Games athletes (2015 profiles) · n = 755`.
- **Coarser match:** said plainly, for example "Compared with men 55 and over: this dataset has too few men 60 and over for their own group." or "Compared with women of all ages. Add your age group for a closer comparison."
- **Clamped** (beyond the stored range): written as a bound, "Top 1%" / "Ahead of fewer than 20%". Never "bottom".
- **No reference:** "No population data for this lift yet", with the Your history badge only. Never shown as low, and never in a domain.
- **Population caveat** (D-059), shown once at the top of the profile: `POPULATION_CAVEAT`.

### Domain scores

*Decided (D-048 to D-052); the bands are decided (D-043).* `model.ts`.

**The domains** (D-199): `DOMAIN_DEFS` in `population/config.ts`, CrossFit's ten general physical skills in the order "What Is Fitness?" (2002) lists them (cardio endurance, stamina, strength, flexibility, power, speed, coordination, agility, balance, accuracy; `SKILL_DOMAINS`), then the three energy systems (`ENERGY_DOMAINS`). **`MEASURABLE_SKILLS`** (D-200) are the skills that reference-backed results can bring to medium confidence: cardio, stamina, strength, power and coordination. The other five get model estimates from movement tiers (and speed a small share of a 400 m), so they stay low confidence; "Add data to see …", the overall's suggestions and the questionnaire's gap-filling point only at `MEASURABLE_SKILLS`. `tests/fitness-profile/population-everyone-tests.test.ts` checks that list against `METRIC_MAP`.

For each domain D and each contributing result i:

    z_i  = Φ⁻¹(p_i / 100)                        p clipped to P_CLIP
    π_iD = map_iD × source_i × match_i / σ_i²   (precision)
    θ̂_D  = Σ π_iD·z_i / (Σ π_iD + 1)              prior: the population, N(0, 1)
    V_D  = 1 / (Σ π_iD + 1)
    domain percentile = 100·Φ(θ̂_D), likely range 100·Φ(θ̂_D ± √V_D)

**Error variance σ_i²** (z² units) is the sum of (`itemVariance` in `items.ts`):

| Term | Constant | Basis |
|---|---|---|
| How well the metric stands for its domain (lift / named benchmark / run) | `ITEM_VARIANCE` | CrossFit 2015 correlations: (1 − r)/r with median r per kind (research.md §2) |
| e1RM conversion, `(E1RM_ERROR_PER_REP × (reps − 1) / LIFT_LOG_SD)²` | `E1RM_ERROR_PER_REP`, `LIFT_LOG_SD` | ~1.2% per rep (Reynolds 2006), lift spread (research.md §3) |
| Drift since the result, `DRIFT_Z2_PER_YEAR × age_in_years` | `DRIFT_Z2_PER_YEAR` | Glicko-style random walk. The rate is an **assumption** until calibrated (research.md §4) |

**Multipliers on precision:**

| Multiplier | Where | Basis |
|---|---|---|
| Source quality | the registry's `quality_weight` (`src/data/reference-data/sources.ts`) | D-038 |
| Match level (own or merged row / nearest age group / all ages) | `MATCH_MULTIPLIER` | ShredStack judgment |
| Map weight | `METRIC_MAP` | D-042 |

**Movement model estimates (D-043):** `TIER_BANDS`, `MODEL_ESTIMATE_VARIANCE`, `MODEL_ESTIMATE_MAX_PRECISION`. The bands (checked against the code by the doc test):

| Tier | Band | Point used |
|---|---|---|
| Not started | 5–25 | 15 |
| Building | 15–35 | 25 |
| Close | 30–50 | 40 |
| RX sometimes | 45–65 | 55 |
| RX reliable | 55–75 | 65 |
| Beyond RX | 70–90 | 80 |

- Each estimate is as uncertain as the prior itself.
- All estimates in one domain together add at most `MODEL_ESTIMATE_MAX_PRECISION`, scaled down proportionally.
- Labelled **Model estimate**. Phase 4 prevalence data replaces the bands.

**Confidence** (D-052), from the posterior SD √V: high up to `CONFIDENCE_HIGH_MAX_SD`, medium up to `CONFIDENCE_MEDIUM_MAX_SD`, otherwise low; none ("No data yet") with no items. A domain fed only by model estimates is always low. A domain with no items is `null`: never 50, and left out of the overall and "most room to grow".

**Worked examples** (synthetic). Percentile in the CrossFit table; reproduced to 0.1 by `tests/fitness-profile/population-model.test.ts`:

| Evidence in the strength domain | Score (likely range), confidence | First draft (k = 2, 90-day half-life) |
|---|---|---|
| one fresh tested 1RM at the 8th | 13.0 (5.8–24.9), medium | 36th |
| one fresh 5RM e1RM at the 8th | 14.0, medium | 37.5th |
| the same 5RM, 6 months old | 16.2, low | 46th |
| fresh squat at the 45th + deadlift at the 41.5th | 44.0, high | 46.6th |
| one fresh 5 km at the 54th (cardio) | 52.2, low | 51.3rd |

The model believes a measured result much more than the first draft did, because one lift really does say a lot about strength (r = 0.81). Thin evidence still pulls toward the middle, and the likely range and confidence pill show how thin it is.

### Overall likely range

*Decided (D-051; details D-065).* `overall()` and `overallRange()` in `model.ts`.

- **Domains:** the ten skill domains only (D-199; before PR C, six skill areas). The energy systems re-slice the same results, so including them would count each result twice. A model-only skill is always low confidence, so in practice only `MEASURABLE_SKILLS` can count, and moving to ten changed no golden's range.
- **Gate:** at least `OVERALL_MIN_DOMAINS` skill domains at medium confidence or better (a model-only skill never counts). Otherwise: "Not enough data for an overall range yet", plus the two most useful things to add, or "Add your sex…" when sex is missing.
- **Centre:** C = the mean of those domains' θ̂.
- **Spread:** SE_C = √(Σ V_d) / m. Both are divided by S = √((1 + (m−1)·r̄) / m), r̄ = `DOMAIN_CORRELATION`.
- **Shown as** the 68% "likely range" `100·Φ((C ± SE_C)/S)`, ends rounded outward to `OVERALL_ROUND_TO` and kept within `OVERALL_BOUNDS`: "About the 30th–55th percentile of women 35–39 in the groups we compare you with". Never one number.

### Most room to grow

*Decided (D-053; details D-064).* `roomToGrow()` in `model.ts`.

- **Candidates:** the skill domains at medium confidence or better, with the same gate. A model-only skill can't be chosen.
- **Choice:** the lowest θ̂. Inside it, name its lowest-percentile measured result (never a model estimate) carrying at least `NAMED_RESULT_MIN_SHARE` of the domain's item precision.
- **Stands out** when the gap to the mean of the others exceeds `STANDS_OUT_SE` standard errors of that gap, SE² = V_low + Σ V_others / (m − 1)²:
  - "**Most room to grow: Power** (~30th). Your snatch (85 lb) is the lowest result in it. That's where focused work will move your profile most."
- **Otherwise:** "**Your areas are close together.** The lowest right now is Strength (~45th)."
- **Missing or low-confidence skill domains** are listed under "Add data to see …", never as a weakness (only `MEASURABLE_SKILLS` are listed: more data can't raise the others past low yet).

### Self-reported evidence

*Built in 2c (manual entry); the questionnaire (Phase Q) writes the same entries, so it's scored by exactly this code (D-091, D-094).* Code: `src/lib/fitness-profile/self-report.ts` (`scoreWithSelfReport`), plus an optional `provenance` argument to `scorePopulation`. Tests: `tests/fitness-profile/self-report.test.ts`.

- **In memory, no contract change.** Self-reported lifts and benchmarks become ordinary entries in an in-memory profile next to the imported ones (dated the first of their month), so they go through the same Half 1 code and the same lookups. A provenance map records which results they are; the page shows **You told us** on them.
  - A lift with "Was this a max effort?" = No enters like a class strength-part set: a floor (D-062).
- **Weight:** `SELF_REPORT_PRECISION` (`population/config.ts`) multiplies a self-reported lift's or benchmark's precision. It's the questionnaire spec's self-report weight, ShredStack judgment. Manual entry and the questionnaire both ask the month, so age is handled by the drift term; the spec's lower weight for "older / best guess" isn't applied on top, and there's no "how sure?" question (D-075, D-094). The quick tests' "tested now" weight (`TESTED_NOW_PRECISION`, D-202) applies only among everyone ([below](#among-everyone-your-age-more-skills)): the tests never feed a skill among CrossFitters.
- **"I don't know", "Never tried" and "Skip"** write nothing to the answer store, so they're no evidence at all: a domain they'd have fed stays "No data yet".
- **Levels:** a self-reported gymnastics level becomes a Half 1 movement result with `currentBy: "self_report"`, then a model estimate like any other. Its tier comes from the step's difficulty (the Half 1 thresholds); at the RX step, "most of the time" gives RX reliable and "sometimes" RX sometimes; above RX, Beyond RX. Its confidence is medium, or low once stale.
- **Precedence (D-046):** an imported movement with a level keeps it; a self-reported level only fills a movement the import has no level for, or "Not enough evidence".
- **Cap:** with no imported profile (every result self-reported), no domain is more confident than `SELF_REPORT_MAX_CONFIDENCE`.
- **Imported data scores exactly as before:** with no self-reports, the result equals `score()` and the population output equals 2b's (the goldens are byte-identical).

### Community percentiles

*Built (D-106).* The table and how it's built: [reference-data.md](reference-data.md#the-community-source-shredstack-community). Code: `population/items.ts` (lookups), `COMMUNITY_WEIGHTS` and `communityPrimaryDef` in `population/config.ts`, strings in `population/copy.ts`. Tests: `tests/fitness-profile/population-community.test.ts`, the community goldens.

- **Primary only where no reference exists:** the metrics in `COMMUNITY_WEIGHTS` (row, ski, bike, the mile, 16 lifts, 12 named benchmarks). The same eligibility as a reference metric (Rx, as written, single effort; snatch-family and clean-family lifts from singles), with rounds + reps compared as total reps and the bike's calories as a count.
- **Elsewhere a context line,** "Among ShredStack athletes: …", with its own Community badge; never in a domain.
- **In domains:** a full community percentile (n ≥ `MIN_N`) counts like a reference one: the registry's `quality_weight` (0.7), `MATCH_MULTIPLIER`, `ITEM_VARIANCE` (monostructural pieces use the run variance) and the map weights in `COMMUNITY_WEIGHTS` (ShredStack judgment, by analogy with D-042). An **early read** (n from `EARLY_MIN_N` to `MIN_N` − 1, all ages only) is shown with its label and a note, and feeds no domain, so it moves no score or confidence.
- **Kept out of `METRIC_MAP`:** the overall range's "most useful things to add" and the questionnaire's engine still use only reference-backed metrics.
- **Loading:** the community table is fetched only when a result would use it. While it loads, community-primary results wait like any table (D-066); if it fails they say "Couldn't load the ShredStack athletes comparison." with a Retry and are left out. A 404 (no table yet) or no request at all scores exactly as before.
- **Badges:** **Community · n = …** and **Community · early read · n = …**, linking to the methodology's `#community-profile`.

### The questionnaire's engine

*Built in Phase Q (D-093, D-097).* Code: `src/lib/fitness-profile/questionnaire/engine.ts`; constants `RELEVANCE_MIN`, `SHARPEN_MAX`, `GAP_FILL_MAX` in `questionnaire/config.ts` (ShredStack judgment); items, `base_value`, persona relevance and `est_seconds` in `src/data/questionnaire/items.ts` (ShredStack judgment until calibration). Tests: `tests/questionnaire/`.

It decides what to ask, never what a score is: answers are scored by the code above.

- **Uncertainty** is this model's own: per skill domain, the posterior variance `V` from `posterior()` (D-048), not the draft's k = 2. Each answer's precision is the one the population layer would give it (`METRIC_MAP` weight × the primary source's `quality_weight` × match (`MATCH_MULTIPLIER`, own age row if an age is known, else all ages) × `SELF_REPORT_PRECISION` ÷ `itemVariance()`), computed without the reference tables. A ladder answer is a model estimate (`MODEL_ESTIMATE_VARIANCE`, capped by `MODEL_ESTIMATE_MAX_PRECISION`). An unasked question is valued as a fresh single this month.
- **`MEASURABLE_SKILLS` only** (D-200): the overall range's skills, minus those no answer can lift past low. Scoring over all ten let a 400 m's small speed share outrank a 5 km for a runner.
- **Score** = `base_value` × persona relevance × Σ (V now − V with the answer) ÷ `est_seconds`. Highest first; ties by module, then config order. Below `RELEVANCE_MIN` for the athlete's persona, a question waits until its module is opened.
- **Order:** About you; then "sharpen" picks and a gate's picks; then the quick tests, when their module is opened (D-202, [below](#among-everyone-your-age-more-skills)); then, until the stop rule is met, the best question from each of Strength, Engine and Gymnastics not yet visited; then the rest by score. The quick tests are never scored by this formula and never in the sharpen or gap pools.
- **Stop rule:** About you visited, and either one question visited in each of Strength, Engine and Gymnastics or at least one quick test done (a test result is enough to show the results page).
- **Sharpen:** the measurable skill with the largest `V` still short of medium confidence (`CONFIDENCE_MEDIUM_MAX_SD`) that an unasked question can narrow; questions picked greedily until it would reach medium, at most `SHARPEN_MAX`.
- **Gap-filling:** the baseline is the import's Half 1 result valued the same way (logged, so without the self-report multiplier); targets are the skill domains below medium; covered items aren't asked; at most `GAP_FILL_MAX` per session.
- **What to expect** (synthetic personas in `tests/questionnaire/engine.test.ts`): a self-report-only CrossFitter who answers the full core reaches medium in Strength, with the other areas low, so the overall range waits for more answers and "sharpen" says which. A runner with one run and push-ups, and a new trainee answering mostly "Never tried", stay low everywhere with no area called out.

### Among everyone your age: cardio fitness

*Built in Phase 5 PR A (D-172, D-173; details D-175 to D-179, Proposed).* Code: `src/lib/fitness-profile/population/everyone.ts` (`scoreEveryone`, `everyoneNeeded`, `danielsGilbertVo2max`); constants in `population/config.ts` (`VO2_RUNS`, `VO2_MAX_AGE_MONTHS`, `VO2_BAND_ML_KG_MIN`, `DANIELS_GILBERT`, `ML_KG_MIN_PER_MET`, `EVERYONE_AGE_ROW`, `EVERYONE_BANDS`, `EVERYONE_ROUND_TO`); strings in `population/copy.ts`. The table: [reference-data.md](reference-data.md#built-tables) (`mandsager-2018-crf`). Tests: `tests/fitness-profile/population-everyone.test.ts`.

It's the population result's `everyone` block. **It never feeds a domain, the overall range or "most room to grow"** (D-172): the same run already feeds Cardio among CrossFitters.

- **The run:** the newest eligible 5 km dated in the last `VO2_MAX_AGE_MONTHS` (ShredStack judgment); with none, the newest eligible 1-mile run. Eligible means the population layer's benchmark rules: Rx, as written, a single effort, a readable time. A future date is ignored; on the same day the faster time wins. A self-reported run is used like an imported one and carries **You told us**.
- **The estimate:** Daniels–Gilbert (D-172; `DANIELS_GILBERT`): the run's oxygen cost at its average speed, divided by the share of VO2max that can be held for its duration. Shown as a band of ±`VO2_BAND_ML_KG_MIN` (ShredStack judgment) and labelled Model estimate. METs = mL/kg/min ÷ `ML_KG_MIN_PER_MET` (3.5, the paper's own conversion). Synthetic anchor: a 25:00 5 km gives about 38.3 mL/kg/min, 10.9 METs.
- **The row (D-173):** an exact age (the test week's About you) uses its own decade. An age group uses `EVERYONE_AGE_ROW`, the decade that holds it; 18–34 and 60+ span more than one decade, so they use 20–29 and 60–69 with a note. Under 18 gets no adult comparison. Sex is required: the table has no all-sexes row.
- **The label** (D-168, D-179): the point estimate's METs against the row's four cut points (25th, 50th, 75th, 97.7th) gives Building, Typical, Above typical, Well above typical or Exceptional (`EVERYONE_BANDS`).
- **The range** (D-179): each end of the band is placed on the row (`z_linear`, as for any published-percentile table) and rounded outward to `EVERYONE_ROUND_TO`, inside the stored 25th–97.7th. An end beyond the table says "below the 25th" or "above the 97.7th".
- **Statuses**, checked in this order: `under_18`, `no_run` ("Add a 5 km or 1-mile run time…"), `needs_sex`, `needs_age` (D-177), then `loading` or `load_failed` (the card's own Retry), then `ok`.
- **Loading:** `metricsNeeded` adds the metric `peak-mets` only when there's an eligible run, a sex and an adult row (`everyoneNeeded`), so the ~6 KB table is fetched only then. The CrossFitter sections never wait for it, and it isn't in the CrossFitter `tables.used`; the card records its table and version.
- **Example** (synthetic): a woman 35–39 with a 25:00 5 km → row 30–39, about 10.9 METs, just past the 75th percentile cut point: "Cardio fitness: well above typical", "About the 50th–95th percentile of women 30–39 in this group", "Estimated VO2max about 33–43 mL/kg/min, from your 5 km (25:00)."

### Among everyone your age: from your answers

*Built in Phase 5 PR B-2 (D-190 to D-198, D-206), 2026-12-11. **The Nes papers haven't been read yet**: every coefficient is taken from open-access restatements and labelled `verifiedInPaper: false` in its constant ([research.md §8.5](research.md#85-the-hunt-non-exercise-model-pr-b-2-d-190-to-d-198)).* Code: `src/lib/fitness-profile/health/hunt.ts` (`huntInputs`, `huntPaIndex`, `huntVo2`, `huntSd`, `rhrFill`, `huntTablesNeeded`, `everyoneFromAnswers`); constants in `health/config.ts` (`HUNT_WAIST`, `HUNT_BMI`, `HUNT_PA`, `HUNT_DAYS_TO_FREQUENCY`, `HUNT_AGE_GROUP_SPAN`, `HUNT_RHR_FILL`); strings in `health/copy.ts` (`HUNT_*`, `hunt*`). Methodology: `#everyone-cardio-answers` (`src/components/tools/fitness-test/EveryoneAnswersModel.tsx`). Tests: `tests/fitness-profile/health-hunt.test.ts` (goldens G1 to G7 from the [plan](plans/phase-5-fitness-level.md#test-plan)), plus `health-copy`, `health-render` and `methodology-population`.

With **no eligible run**, the cardio card can show an estimate from the Health and habits answers instead of "Add a run time". It lives in the health layer: **the population layer never imports it**, its output and goldens don't change, and `MODEL_VERSION` stays where it was. The results page composes the two: it swaps the card only when the population card's status is `no_run`.

- **The model** (D-190): the HUNT non-exercise equations, one per sex. With a waist, the waist model (`HUNT_WAIST`, Nes 2011); with no waist but a height and a bodyweight, the BMI model (`HUNT_BMI`, Nes 2014). A waist always wins, even with height and bodyweight. VO2max in mL/kg/min; METs = ÷ `ML_KG_MIN_PER_MET`.
- **The activity score** (D-192): frequency × intensity × duration, 0 to `HUNT_PA.max`. Days → frequency by `HUNT_DAYS_TO_FREQUENCY` (4–5 days have no HUNT answer: they score the midpoint with a spread, ShredStack judgment); intensity by `HUNT_PA.intensity`; duration by `HUNT_PA.duration` (cut at `HUNT_PA.cutoffMinutes`). 0 days gives 0 without the other two. `strength_days` isn't used.
- **Required** (D-191): sex, an age group, the exercise answers (days; and minutes and how hard when days ≥ 1), and a waist or a height with a bodyweight. Activity and body size are never guessed. An "I don't know" counts as missing.
- **Filled:** an age group with no exact age uses its middle (`HUNT_AGE_GROUP_SPAN`, uniform; 60+ as 60–70, ShredStack judgment). A missing resting heart rate uses the median of the athlete's `nhanes-rhr` row (`rhrRow`, as Health and habits picks it), with SD = IQR ÷ `HUNT_RHR_FILL.iqrPerSd` (D-193). The filled value is never shown as the athlete's own.
- **The band** (D-194): ±1 SD, where SD² = the model's SEE² plus (coefficient × SD)² for each input that was a range or filled in (`huntSd`). Placed on the Mandsager row exactly as a run (PR A's `placeOnRow`, `rangeOf`, `bandFor`): the label from the point estimate, the percentile range from both ends.
- **Statuses**, in order (D-195): `under_18` (PR A's) → an eligible run (PR A's card, unchanged) → `needs_sex` → `needs_age` → `no_run` naming what's missing (`huntIncomplete`, with an "Open Health and habits" link) → `loading` / `load_failed` (Mandsager, and `nhanes-rhr` when a value is filled) → `ok`.
- **Notes**, in order: always `HUNT_ALWAYS_NOTE`; a filled resting heart rate (`huntTypicalRhrNote`, naming the row and how much adding theirs can move it: coefficient × the row's SD, rounded, at least 1); the BMI model (`HUNT_BMI_NOTE`); an activity score at the top (`HUNT_TOP_OF_SCALE_NOTE`); then PR A's age-row note.
- **Where it shows** (D-206): only on the cardio card. It never fills the ten-skills Cardio "Among everyone" cell, never counts toward the overall among everyone (that card says `HUNT_OVERALL_NEEDS_RUN` instead), and never feeds a CrossFitter domain, the overall range or "most room to grow".
- **Loading:** `huntTablesNeeded` asks for the Mandsager table only when the answers are complete with no run, and for `nhanes-rhr` only when a value has to be filled.
- **Computed on the device, never saved or sent** (D-197): see [data-and-privacy.md](data-and-privacy.md#health-and-habits).
- **Example** (synthetic, golden G1): a man of 40, waist 90 cm, resting heart rate 60, exercising 2–3 days a week, hard, 45 minutes → activity 15, 49.31 mL/kg/min (14.09 METs), SD 5.70 → "Estimated VO2max about 44–55 mL/kg/min, from your answers (age, waist, resting heart rate, exercise)."

### Among everyone your age: more skills

*Built in Phase 5 PR C (D-201 to D-204, Proposed).* Code: `population/everyone.ts` (`scoreEveryone`, `everyoneMetricsNeeded`, `pickRow`, `zOnRow`, `bandForPercentile`, `everyoneOverall`); the tests themselves in `src/lib/fitness-profile/microtests.ts` (`MICRO_TESTS`, `READINESS_ITEMS`, `MICRO_TEST_HOW`); constants in `population/config.ts` (`EVERYONE_MEASURES`, `SIT_AND_REACH_FEET_CM`, `SITTING_RISING`, `ONE_LEG_STAND`, `TESTED_NOW_PRECISION`, `HOME_TEST_VARIANCE`, `EVERYONE_OVERALL_MIN_SKILLS`); strings in `population/copy.ts`. The tables: [reference-data.md](reference-data.md#built-tables) (`nhanes-grip`, `kjaer-2016-msmf`). How the questionnaire asks them: [plans/questionnaire.md](plans/questionnaire.md#quick-tests-phase-5-pr-c). Tests: `tests/fitness-profile/population-everyone-tests.test.ts`, `tests/questionnaire/tests-module.test.ts`.

Results come from the questionnaire's optional quick tests (adults only), stored in the answer store's `tests` on the device and never sent (D-202, [data-and-privacy.md](data-and-privacy.md)). Like cardio, **nothing here feeds a CrossFitter skill, the overall range or "most room to grow"**.

- **Percentile measures** (`EVERYONE_MEASURES`, D-201): grip strength (both hands added, kg) → strength, on NHANES 2011–2014; modified push-ups in 40 s → stamina, and sit-and-reach → flexibility, on Kjær 2016. Sit-and-reach is asked from the toes (+ past, − short) and `SIT_AND_REACH_FEET_CM` is added to read it on Kjær's box. Each card shows a percentile on the row, the same five labels as cardio (`EVERYONE_BANDS`), the row's n, and a note on the study.
- **The row** (`pickRow`, D-201): the narrowest row that holds the athlete's ages ("own" when it's one decade, "wider" when the study pooled ages), else the nearest row (a note says so). Match multiplier: `MATCH_MULTIPLIER.age` for own or wider, `nearest_age` for nearest. An age group that spans decades uses the decade that holds it, as for cardio. Statuses as for cardio: `under_18`, `needs_age`, `needs_sex`, `loading`, `load_failed`, `ok`; a test not done shows no card.
- **Beyond the stored points:** the card says "below" or "above" the table's range. For the overall, `zOnRow` carries on along the end segment's z slope, up to `P_CLIP`, so a result past the end still counts in the right direction.
- **Thresholds, not tables** (D-204): the sitting-rising score in Brito 2014's four groups (`SITTING_RISING.categories`), and the one-leg stand held or not for `ONE_LEG_STAND.seconds` (Araújo 2022). Each says what the study found and "a reference point, not a diagnosis"; outside the study's ages (`studyAges`) it adds that it says less about the athlete's age. Never a percentile and never in the overall.
- **Loading:** `metricsNeeded` adds a test's metric only when that test is done, with a sex and an adult age, so the tables load only then.

**The overall among everyone** (D-203): `everyoneOverall`.

- **Gate:** cardio (an `ok` card) and at least `EVERYONE_OVERALL_MIN_SKILLS` skills in all, plus a sex. Otherwise it says what to add. With cardio alone the headline stays "Cardio fitness", never "Overall". No confidence gate: each input's error is already in its variance.
- **One input per skill:** z on its row; error variance = base + conversion + drift (`DRIFT_Z2_PER_YEAR`); precision = multiplier ÷ variance.
  - Cardio: base 0; conversion = ((z(VO2 + `VO2_BAND_ML_KG_MIN`) − z(VO2 − `VO2_BAND_ML_KG_MIN`)) / 2)², the band's half-width in z on the row; multiplier = source quality × match × `SELF_REPORT_PRECISION` for a self-reported run.
  - A quick test: base `HOME_TEST_VARIANCE` (ShredStack judgment: a home test is less exact than the study's); multiplier = source quality × match × `TESTED_NOW_PRECISION`.
- **Then** each skill's posterior against the N(0, 1) prior, and `overallRange` over them, the CrossFitter overall's formula (D-051) with the same `DOMAIN_CORRELATION`, rounding and bounds. The label comes from the centre's percentile (`bandForPercentile`). Text (synthetic): "About the 45th–70th percentile of women 30–39, each skill against its own reference group", then which skills it's from.

### Health and habits

*Built in Phase 5 PR B (D-164 to D-166; details D-180 to D-189, Proposed).* Code: `src/lib/fitness-profile/health/` (`compare.ts`: `compareHealth` and one function per answer; `summary.ts`: `heartSummary`); every constant, with its source or "ShredStack judgment", in `health/config.ts`; strings in `health/copy.ts`. The resting-heart-rate table: [reference-data.md](reference-data.md#built-tables) (`nhanes-rhr`). Privacy and saving: [data-and-privacy.md](data-and-privacy.md#health-and-habits). Tests: `tests/fitness-profile/health-model.test.ts`, `health-render.test.ts`, `health-copy.test.ts`.

**It never changes a fitness score** (D-164): no domain, overall range, "most room to grow", community table or golden reads it. The population layer never imports health code and never asks for the resting-heart-rate table (`NOT_FOR_FITNESS_TABLES`), so `MODEL_VERSION` didn't change (D-180). Adults only (`MIN_AGE_FOR_HEALTH`, D-182). Every answer may be "I don't know"; a missing or unknown answer is left out, never guessed (no imputation, D-180).

| Answer | Compared with | Constants |
|---|---|---|
| Resting heart rate | The printed percentiles of seated resting pulse for US adults by sex and age, NHANES 1999–2008 ([Ostchega et al. 2011](https://www.cdc.gov/nchs/data/nhsr/nhsr041.pdf), Tables 2 and 3), read with `z_linear` like other published tables. Shown as "lower than about N% of US women aged 20–39". A watch reading gets the same table plus a note (D-186). | `HEALTH_RHR`, `HEALTH_RHR_AGE_ROW` |
| Blood pressure | The 2025 AHA/ACC categories (the higher of the two numbers wins); urgent wording only above `BP_SEVERE`. A reading over two years old, or on medication, adds a note. | `BP_CATEGORIES`, `BP_SEVERE`, `US_HYPERTENSION_SHARE` |
| Waist and height | Waist-to-height ratio in NICE NG246's bands, rounded to 2 decimals; below the first band, the ratio with no band. | `WHTR_BANDS` |
| Sleep | AASM/SRS: 7 or more hours for adults. | `SLEEP_RECOMMENDED_HOURS` |
| Exercise | PAG 2018: weekly minutes (days × minutes, vigorous minutes counted double, as in the heart-health scoring) against the aerobic target; strength days against the strength target. | `PAG_AEROBIC_MINUTES`, `PAG_STRENGTH_DAYS`, `VIGOROUS_MINUTE_WEIGHT`, `VIGOROUS_INTENSITIES`, `US_MEET_BOTH_PAG` |
| Nicotine | The heart-health scoring's categories, with its penalty for living with an indoor smoker. | `LE8.nicotine` |
| Lab results (optional) | Non-HDL cholesterol (total − HDL), and fasting glucose or HbA1c in the normal or prediabetes range. mg/dL and % only (D-189). | `LE8.nonHdl`, `LE8.glucoseNoDiabetes` |

- **Resting-heart-rate row:** an exact age uses the report's row that holds it (16–19 for 18 and 19, 80+ from 80). An age group uses `HEALTH_RHR_AGE_ROW`; 18–34 and 60+ span two rows, so they use 20–39 and 60–79 with a note (ShredStack judgment, like D-179). Statuses: `none`, `needs_sex`, `needs_age`, `loading` (also before the first fetch), `unavailable` (with Retry), `ok`. Beyond the row's outermost printed percentile (the 1st and 99th; for 80 and over, the 2.5th or 97.5th where the 1st and 99th aren't printed) the line says "at least N%", rounded toward the table so it never claims more than the table prints.
- **Heart-health summary** (D-165, D-181): each answered measure gets the published Life's Essential 8 adult points (Lloyd-Jones et al., *Circulation* 2022, Table 1; `LE8`), and the summary is their unweighted average, shown as "n of 8 measures". Diet is never asked and BMI never scored (`NEVER_SCORED`), so at most 6 of 8 count, and the summary is never compared with the US mean, which needs all 8. Treated blood pressure and cholesterol lose `LE8.treatedPenalty`, floored at 0 (D-189). Glucose that the table has no row for (at or above the prediabetes range without a diagnosis, or a diagnosis without HbA1c) is left out as "not scorable" (D-189). Unbranded: the copy says "scored using published AHA thresholds" and never uses the LE8 name.
- **Nutrition habits** (D-166): eight questions in our own words (`NUTRITION_QUESTIONS`), each with a note citing a public guideline once answered. Not scored, not compared with anyone, no targets. A static note on eating enough to train (REDs) links the support services in `SUPPORT_LINKS`, each opened and checked on `SUPPORT_LINKS_CHECKED`.
- **The HUNT estimate from answers** (PR B-2, D-190 to D-198, D-206): with no run, some of these answers give a rough cardio estimate on the "Among everyone your age" card: see [from your answers](#among-everyone-your-age-from-your-answers). It still changes no fitness score.
- **Not built** (D-187, D-198): fitness age. It waits for its sources and terms to be checked.
- **Example** (synthetic): a woman aged 37 with a seated resting pulse of 58 → row 20–39, "58 beats per minute: lower than about 94% of US women aged 20–39". Her age group, 35–39, sits inside that row, so there's no spanning note.

### Versioning

- `MODEL_VERSION` is `2.0.0-alpha.6` since the ten skills (Phase 5 PR C, D-199): the domains are the ten skills and three energy systems, `everyone` gains the quick tests, thresholds and overall, and the goldens were regenerated. Every item's z and percentile, and every overall range, is unchanged; Coordination moves by under half a point (accuracy no longer shares its movement weights), and "Add data to see …" names the measurable skills. `alpha.5` was "Among everyone your age" (Phase 5 PR A): the population output gains the `everyone` block and the caveat's new sentence (D-178); domains, the overall range and "most room to grow" are unchanged (the goldens differ only there). `alpha.4` was community percentiles (D-106): with a community table, metrics without a reference get percentiles and feed domains; with none, output equals alpha.3's (the goldens are byte-identical). `alpha.3` was self-reported evidence (2c, D-076); `alpha.2` was the population layer. Imported-only scoring didn't change between them. Phase 2d reworded one Half 1 note without a bump (D-085), and the questionnaire changes no scoring (D-094).
- Health and habits (Phase 5 PR B) changes no scoring and didn't bump `MODEL_VERSION` (D-180). Its resting-heart-rate table is listed in `NOT_FOR_FITNESS_TABLES`, so the goldens' table-version header (`fitnessTableVersions()`) leaves it out and the population goldens are byte-identical.
- The questionnaire's item bank has its own `QUESTIONNAIRE_VERSION` (`src/data/questionnaire/items.ts`).
- Half 1's output for every committed fixture matches the golden snapshots taken **before** any 2b change, except `modelVersion` and the prerequisite note reworded in Phase 2d (D-085; the Half 1 goldens were regenerated for that string only) (`tests/fitness-profile/golden-half1.test.ts`).
- The population output for fixtures A (`synthetic-full`) and B (`synthetic-2b-population`) is pinned in `golden/population-*.json`; regenerate with `npx tsx scripts/fitness-profile-golden.ts --population` and review the diff.
- With the synthetic community table loaded, the same fixtures are pinned in `golden/population-community-*.json` (`--community`; the table itself with `--community-fixture`).
- The population output records the table ids and versions it used.

---

## Calibration (later)

- **Drift rate q:** once athletes import more than once, fit it from how far apart their paired results are as the gap grows.
- **Item variances:** re-estimate them from ShredStack's own data, so they stop depending only on CrossFit 2015 correlations.
- **Ladder difficulty values:** with at least 500 opted-in profiles that have repeat imports, rescale them to "time to RX" from how long athletes take between steps.
- **Questionnaire order:** replace `base_value` with measured importance once at least 300 athletes who agreed to save have imported a profile (see [plans/questionnaire.md](plans/questionnaire.md#calibration-later-data-gated)).
- **Agreement:** for athletes who also did test week, report how well the profile agrees with their test results on the methodology page.
