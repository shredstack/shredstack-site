# Scoring model

**Status:** Half 1 **built** (`MODEL_VERSION` in `src/lib/fitness-profile/score/config.ts`). Population layer (Phase 2b) **waiting for decisions**: sections marked *Proposed* link to their entry in [decisions.md](decisions.md), and the evidence is in [research.md](research.md). v1's test-week scoring is in `src/lib/fitness-test/` and summarized in [product.md](product.md#test-week-v1).

## Rules every part follows

- **Pure and deterministic.** `score(profile, overrides, athlete, library, asOf)`: no `Date.now()`, no I/O, same input → same output. It runs in the browser. A purity test scans the module for clocks, `fetch` and `node:` imports.
- **Every judgment constant lives in one config file**, labelled with its source or "ShredStack judgment": `score/config.ts` for Half 1, and `population/config.ts` (planned) for the population layer.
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
8. **Population outputs** are typed but `status: "awaiting_reference_data"` inside `score()`. They stay that way: the population layer is a separate function (below).

---

## Population layer (Phase 2b)

`scoreProfile(…, tables) = { ...score(…), population: scorePopulation(…) }`. `score()` itself never changes behavior; golden snapshots taken before 2b prove it (see the [2b plan](plans/phase-2b-population-layer.md)).

### Metric map

*Decided (D-042, D-044).* Domain weights are ShredStack judgment.

**Lifts** (the value looked up is Half 1's `e1rmLb`, the number on the card):

| Library lift | Reference (primary → context) | Domain weights |
|---|---|---|
| `back-squat` | CrossFit 2015 → raw powerlifters | strength 1 · phosphagen 1 |
| `deadlift` | CrossFit 2015 → raw powerlifters | strength 1 · phosphagen 1 |
| `bench-press` | raw powerlifters (only source) | strength 1 · phosphagen 1 |
| `clean-and-jerk` | CrossFit 2015 (singles only, D-049) | power 0.6 · strength 0.2 · coordination 0.2 · phosphagen 1 |
| `snatch` (squat/full snatch) | CrossFit 2015 (singles only, D-049) | power 0.5 · coordination 0.4 · strength 0.1 · phosphagen 1 |
| other 15 lifts, including `power-snatch`, `clean`, `squat-clean`, `power-clean`, `front-squat`, `strict-press`, `thruster` | none: "No population data yet" (no proxies, D-044) | none |

**Named benchmarks and runs:** a result is eligible when it's Rx, the standard version, a single effort (not an interval piece) and its score can be read. The best eligible result per benchmark is used.

| Benchmark | Reference (primary → context) | Value | Domain weights |
|---|---|---|---|
| `fran` | CrossFit 2015 (Mangine 2018 if it fails to load) | seconds | stamina 0.4 · power 0.2 · coordination 0.2 · cardio 0.2 · glycolytic 1 |
| `grace` | same | seconds | power 0.4 · stamina 0.4 · coordination 0.2 · glycolytic 1 |
| `helen` | same | seconds | cardio 0.4 · stamina 0.4 · coordination 0.2 · glycolytic 0.4 · oxidative 0.6 |
| `filthy-fifty` | same | seconds | stamina 0.5 · cardio 0.5 · oxidative 1 |
| `fight-gone-bad` | same | reps | stamina 0.5 · cardio 0.3 · power 0.2 · glycolytic 0.5 · oxidative 0.5 |
| `run-400m` | CrossFit 2015 | seconds | cardio 0.4 · stamina 0.3 · power 0.3 · glycolytic 1 |
| `run-5k` | CrossFit 2015 → recreational runners | seconds | cardio 1 · oxidative 1 |
| 12 other named benchmarks, row / ski / bike, 1-mile run | none yet | | none |

**Gymnastics** (D-043): each movement with a tier (not "not enough evidence") becomes a model estimate. Its domains come from the library's `Movement.domains`, mapped onto the radar:

- strength → strength; power → power; stamina → stamina; cardio_endurance → cardio
- coordination and accuracy → "Coordination & accuracy"
- balance and agility → "Gymnastics (balance, agility)"
- flexibility and speed are dropped (they stay "Not measured")

**Not used for population scores:** lens B (D-054), lens C / SEI, Open history, test week, Scaled results.

### Choosing the source

*Proposed (D-047).*

1. Use the CrossFit 2015 table, with the athlete's own age group or a merged row containing it (`55+`, `50+`, `35+`).
2. If the table has no row for the athlete's group, use its **nearest age group**, labelled "the oldest group in this dataset". It's a little younger, so the result errs low.
3. Use all-ages only when the athlete hasn't given an age.
4. Use raw powerlifters as the primary source only for bench press. For squat and deadlift they're a context line ("Among raw powerlifters: …"), never in domain scores.
5. The recreational-runner 5 km is a context line. Mangine is used only if the CrossFit table fails to load.
6. Never blend tables: a blend describes a population that doesn't exist.

### Buckets and what a card says

*Planned (2b).*

- **Bucket:** sex × age group × 10-lb bodyweight band (lifts only), with the lookup fallback `age_bw → age → all_ages_bw → all_ages` (D-040).
- **Required inputs:** sex is required for any comparison. Age group and bodyweight are optional, and each card says what adding them would improve.
- **"Compared with" line** under every percentile, built from the lookup result and never typed by hand: `women 35–39, 140–149 lb · CrossFit Games athletes (2015 profiles) · n = 790`.
- **Coarser match:** say so plainly. Examples: "Compared with women 50 and over: this dataset has too few women 55–59 for their own group." "Compared with women of all ages. Add your age group for a closer comparison."
- **Clamped** (beyond the stored range): written as a bound, "Top 1%" / "Ahead of fewer than 20%". Never "bottom".
- **No reference:** "No population data for this lift yet", with the Your history badge only. Never shown as low, and never in a domain.
- **Population caveat** (*Proposed*, D-059), shown once at the top of the profile.

### Domain scores

*Proposed (D-048–D-052); the bands are decided (D-043).*

For each domain D and each contributing result i:

    z_i  = Φ⁻¹(p_i / 100)                        p clipped to 0.5–99.5
    π_iD = map_iD × source_i × match_i / σ_i²   (precision)
    θ̂_D  = Σ π_iD·z_i / (Σ π_iD + 1)              prior: the population, N(0, 1)
    V_D  = 1 / (Σ π_iD + 1)
    domain percentile = 100·Φ(θ̂_D)

**Error variance σ_i²** (z² units) is the sum of the terms below:

| Term | Value | Basis |
|---|---|---|
| How well the metric stands for its domain | lift 0.25 · named benchmark 0.55 · run 0.8 | CrossFit 2015 correlations: (1 − r)/r with median r 0.81 / 0.65 / 0.56 (research.md §2) |
| e1RM conversion | `(0.012 × (reps − 1) / 0.21)²`: 0.003 at 2 reps, 0.048 at 5 | ~1.2% per rep (Reynolds 2006), lift spread SD ≈ 0.21 (research.md §3) |
| Drift since the result | `0.25 × age_in_years` | Glicko-style random walk. The rate is an **assumption** until calibrated (research.md §4) |
| Strength-part set that wasn't a rep max (> 1 rep) | used as a lower bound only (shown as "at least") | research.md §3 |

**Multipliers on precision:**

| Multiplier | Values | Basis |
|---|---|---|
| Source quality | CrossFit 1.0; powerlifters 0.7 (bench only, as primary) | D-038 |
| Match level | exact or merged row 1.0; nearest age group 0.85; all ages 0.6 | ShredStack judgment |
| Map weight | from the metric map | D-042 |

**Gymnastics model estimates (D-043):**

| Tier | Band | Point used |
|---|---|---|
| Not started | 5–25 | 15 |
| Building | 15–35 | 25 |
| Close | 30–50 | 40 |
| RX sometimes | 45–65 | 55 |
| RX reliable | 55–75 | 65 |
| Beyond RX | 70–90 | 80 |

- Each estimate has σ² = 1.0 (as uncertain as the prior itself).
- All estimates in one domain together add at most precision 1.0, scaled down proportionally.
- Labelled **Model estimate**. Phase 4 prevalence data replaces the bands.

**Confidence** (D-052), from the posterior SD √V:

| Confidence | Rule |
|---|---|
| high | √V ≤ 0.35 |
| medium | √V ≤ 0.5 |
| low | otherwise |
| none ("No data yet") | no items |

A domain fed only by model estimates is always low. A domain with no items is `null`. It's never 50, and it's left out of the overall and "most room to grow".

**Effect, compared with the first draft (k = 2, 90-day half-life).** Computed with the formulas above. Percentile in the CrossFit table:

| Evidence in the strength domain | Proposed score (likely range) | First draft |
|---|---|---|
| one fresh tested 1RM at the 8th | 13th (6th–25th), medium | 36th |
| one fresh 5RM e1RM at the 8th | 14th, medium | 37.5th |
| the same 5RM, 6 months old | 16th, low | 46th |
| fresh squat at the 45th + deadlift at the 41.5th | 44th, high | 46.6th |
| one fresh 5 km at the 54th (cardio) | 52nd, low | 51.3rd |

The proposed model believes a measured result much more, because one lift really does say a lot about strength (r = 0.81). Thin evidence still pulls toward the middle, and the likely range and confidence pill show how thin it is.

### Overall likely range

*Proposed (D-051).*

- **Domains:** the six skill domains only. The energy systems re-slice the same results, so including them would count each result twice.
- **Gate:** at least **3** skill domains at medium confidence or better. Otherwise: "Not enough data for an overall range yet", plus the two most useful things to add.
- **Centre:** C = the mean of those domains' θ̂.
- **Spread:** SE_C = √(Σ V_d) / m. Both are divided by S = √((1 + (m−1)·0.5) / m).
- **Shown as** the 68% "likely range" `100·Φ((C ± SE_C)/S)`, ends rounded outward to the nearest 5, for example "about the 40th–55th percentile of women 35–39 in the groups we compare you with". Never one number.

### Most room to grow

*Proposed (D-053).*

- **Candidates:** the skill domains at medium confidence or better, with the same ≥ 3 gate.
- **Choice:** the lowest θ̂. Inside it, name its lowest-percentile result that carries at least 10% of the domain's precision.
- **Stands out** when the gap to the mean of the others exceeds one standard error of that difference:
  - "**Most room to grow: Power** (~30th). Your snatch (85 lb) is the lowest result in it. That's where focused work will move your profile most."
- **Otherwise:**
  - "**Your areas are close together.** The lowest right now is Strength (~45th)."
- **Gymnastics** can't be chosen while it's model-estimate only.
- **Missing or low-confidence domains** are listed under "Add data to see …", never as a weakness.

### Self-reported evidence

*Planned for 2c and the questionnaire.*

- Self-reported lifts and benchmarks go through the same lookups as logged ones, with a precision multiplier for self-report: 0.8 for a recent test, 0.6 for an older result or a best guess, 0.9 for a test done in the tool. These are the questionnaire spec's values, ShredStack judgment.
- A self-reported gymnastics level becomes a readiness tier directly (`currentBy: "self_report"`), then a model estimate like any other.
- A profile built only from self-report is capped at medium confidence.
- Imported evidence beats a self-reported level (D-046).

### Versioning

- `MODEL_VERSION` becomes `2.0.0-alpha.2` when the population layer ships.
- Half 1's output for every committed fixture must match golden snapshots taken **before** any 2b code change, except `modelVersion`.
- The population output records the table ids and versions it loaded.

---

## Calibration (later)

- **Drift rate q:** once athletes import more than once, fit it from how far apart their paired results are as the gap grows.
- **Item variances:** re-estimate them from ShredStack's own data, so they stop depending only on CrossFit 2015 correlations.
- **Ladder difficulty values:** with at least 500 opted-in profiles that have repeat imports, rescale them to "time to RX" from how long athletes take between steps.
- **Questionnaire order:** replace `base_value` with measured importance (see [plans/questionnaire.md](plans/questionnaire.md)).
- **Agreement:** for athletes who also did test week, report how well the profile agrees with their test results on the methodology page.
