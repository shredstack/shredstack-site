# Plan: Questionnaire path, "Answer a few questions"

**Status:** Draft, **needs revision** before it's built (moved here from the local drafts on 2026-12-10; the text below is the draft as written).
**Depends on:** [movement-library.md](../movement-library.md), [scoring-model.md](../scoring-model.md), [product.md](../product.md), and Phase 2c ([phase-2c-athlete-data.md](phase-2c-athlete-data.md)) for storage and self-report scoring.

## Revision notes (2026-12-10): where the draft disagrees with later decisions

Resolve these when this phase is next picked up. Then rewrite the draft and delete this list.

1. **Manual entry is built first, in 2c, as this spec's "edit table"** (§7.6, D-058; built 2026-12-10: `/tools/fitness-test/manual`, store `ft.selfReport.v1`, scoring in `src/lib/fitness-profile/self-report.ts`). The questionnaire then adds the adaptive one-question-per-screen flow on top of the same `ft.selfReport.v1` store. It doesn't replace manual entry.
2. **Output format.** §6 asks for contract `fitness-profile-1.1`. 2c instead scores self-reports through an in-memory profile with a provenance map, so no contract change is needed for the questionnaire itself. Contract 1.1 is only needed if a questionnaire profile must travel between systems, for example to the MCP. Decide when this is picked up (D-028).
3. **Consent.** §6 says "community contribution off by default". That's replaced by D-055 (built): one consent card per browser, shared by all paths.
4. **Uncertainty.** §5 uses `uncertainty[d] = k / (k + evidence_weight[d])` with k = 2. If D-048 is approved, use the domain posterior variance `V_D` instead: the same idea with the researched model.
5. **Self-report weights.** §2's 0.8 and §4.5's 0.6 / 0.9 stay as precision multipliers (ShredStack judgment), as noted in scoring-model.md. The cap at medium confidence for self-report-only profiles stays.
6. **Config location.** §8 says `data/questionnaire/`. In this repo, data lives under `src/data/` (for example `src/data/questionnaire/`).
7. **Signed-in users** (§7.4): accounts aren't part of v2 yet. Save and resume is local, plus 2c's anonymous saving.
8. **Health-marker module** (§4.3): it's Phase 5 and needs its own consent (D-056).
9. **Calibration** (§9): "opted-in imports" becomes "athletes who agreed to save" under the 2c model.
10. **Lift input** (§7.3): match manual entry. Reps 1 / 3 / 5 plus "was this a max effort?". Snatch and clean & jerk compare from singles only (D-049). Never offer power-snatch as a snatch (D-044).

---

## 0. Instructions for the implementer (Claude Code)
1. Inspect the repo first; reuse the v2 results page, scoring module, ladder component, and local-first storage.
2. The questionnaire **produces a `fitness-profile` file** (same contract as the PushPress import) and hands it to the same scoring module. **No separate scoring logic.**
3. Questions, branching, and priorities live in **config** (`data/questionnaire/`), not in components, so they can be reordered from data (§9).
4. Stop for review after Phase A (§11).

---

## 1. Goal
Anyone (CrossFitter or not, PushPress user or not) can get the same fitness profile by answering questions:
- **Core: ~15 questions, ~4 minutes** → a profile at *medium/low* confidence.
- **Optional deep-dive modules** (up to ~40 total) → higher confidence, more domains filled.
- The **order adapts**: each next question is the one that reduces the most uncertainty in the profile, given who the person is and what they've already answered (§5).
- Users can **stop any time after the core** and see results, with a clear "answer 3 more to sharpen Engine" prompt.

**Paths on `/tools/fitness-test` after this spec:**
1. From my PushPress history (import) — *recommended for PushPress users*
2. **Answer questions** — *recommended for everyone else* (this spec)
3. I did the test week (v1)

The landing page recommends one based on a single first question: "Do you log workouts in PushPress?" → yes: import; no: questionnaire. All three stay visible.

---

## 2. Principles
1. **Self-report is evidence, just less certain.** Every answer carries `source: "self_report"` and a recency/quality tag. The model gives it weight **0.8** (vs 1.0 logged data) and caps the confidence of a profile built *only* from self-report at **medium**.
2. **"I don't know" and "Never tried" are always options** and are treated as **no evidence**, never as "can't."
3. **Ask about things people actually know** (a best mile time, max push-ups, "can you do a pull-up?") instead of lab values.
4. **Same science, same sources** as the rest of the model; every question's purpose is shown in a "Why we ask" tooltip.
5. **Respectful of time.** Show the progress bar *and* "results available now."

---

## 3. Personas (question 2 sets branching)
"Which best describes your training?"
- `crossfit` — CrossFit or functional fitness classes regularly
- `gym` — Weights/machines at a gym, not CrossFit
- `endurance` — Mostly running, cycling, rowing, swimming
- `sport` — Team or court sports, martial arts, climbing, etc.
- `new` — Just starting out / not training regularly

Persona sets **relevance** per item (0–1) in the item bank. Example: ring muscle-up relevance is `crossfit 1.0, gym 0.4, others 0.2`. Items with relevance < 0.3 aren't asked unless the user opens that module.

---

## 4. Item bank (v1)

Each item has an `id`, `module`, `prompt`, `input`, `maps_to` (where it lands in the `fitness-profile` file), `domains` (10 general skills + energy systems it informs), `base_value` (initial importance, 1–5, **ShredStack judgment, replaced by data in §9**), `persona_relevance`, `est_seconds`, and `follow_ups`.

### 4.1 Module 0: About you (always first; needed for fair comparison)
| id | Prompt | Input | Maps to | Notes |
|---|---|---|---|---|
| A1 | Do you log workouts in PushPress? | yes/no | routing | "Yes" offers import, can continue anyway |
| A2 | Which best describes your training? | persona picker | persona | §3 |
| A3 | Sex (used to pick reference data and RX loads) | female / male | athlete.sex | Explain why; required for percentiles |
| A4 | Age | number (or age group) | athlete.age_group | |
| A5 | Bodyweight (optional) | number + unit | athlete.bodyweight | Strength ratios; skippable |
| A6 | How many days a week do you train? | 0–7 | context.training_days | Context only, not scored |
| A7 | How long have you trained consistently? | <6 mo / 6–24 mo / 2–5 yr / 5+ yr | context.training_age | Context; later a calibration feature |

### 4.2 Core (adaptive order, ~15 items)
| id | Prompt | Input | Maps to | Domains | base_value |
|---|---|---|---|---|---|
| S1 | Heaviest **deadlift** you've done (any reps)? | lift picker → reps (1–10) → load → "when?" | lifts[] | strength, phosphagen | 5 |
| S2 | Heaviest **back squat**? | same | lifts[] | strength | 4 |
| S3 | Heaviest **strict press** *or* **bench press**? (pick the one you know) | same | lifts[] | strength (push) | 4 |
| E1 | Best recent **run**: pick distance (400 m / 1 mile / 5 km) → time → when | distance + mm:ss | benchmarks[] | cardio_endurance, oxidative, stamina | 5 |
| E2 | Best **row** (500 m / 2,000 m) — skip if no rower | distance + time | benchmarks[] | cardio, glycolytic/oxidative | 3 |
| G1 | **Pull-ups:** where are you today? | ladder picker → if RX or strict: max unbroken | movements[pull-up] | strength, stamina, gymnastics | 5 |
| G2 | **Push-ups:** max full push-ups in one set | ladder picker (knees/elevated/full) → count | movements[push-up] | strength, stamina | 4 |
| G3 | **Handstand push-ups:** where are you? | ladder picker → count if RX/strict | movements[hspu] | strength (press), balance | 3 (crossfit 4) |
| G4 | **Toes-to-bar:** where are you? | ladder → count | movements[t2b] | coordination, stamina | 3 |
| G5 | **Double-unders:** where are you? | ladder → max unbroken | movements[du] | coordination, agility, accuracy | 3 |
| P1 | Highest **box jump** you can do | 12/16/20/24/30+ in or "don't know" | movements[box-jump] + power | power, agility | 3 |
| F1 | Can you **squat to full depth** (hip crease below knee) with heels down, no weight? | yes / with heels up / no / don't know | flexibility | flexibility, balance | 2 |
| F2 | Standing, legs straight: how far can you reach? | palms flat / fingers touch floor / shins / knees | flexibility | flexibility | 2 |
| O1 | (crossfit only) **Open division** in 2026 / 2025? | Rx'd / Scaled / Foundations / didn't do it | open_history (self-report) | Open readiness | 4 |
| M1 | (crossfit only) Do you know your score on any of these? | multi-select Fran, Grace, Helen, Cindy, Diane, Murph, Fight Gone Bad, Isabel… | → per-benchmark follow-ups (score, Rx/Scaled, when) | glycolytic, stamina | 3 |

### 4.3 Deep-dive modules (optional; user opens them, or the engine suggests when a domain has low confidence)
- **Gymnastics+ (crossfit/sport):** ring muscle-up, bar muscle-up, rope climb, wall walk, handstand walk, pistol, ring dip, C2B, L-sit, freestanding handstand hold (balance/accuracy: "longest freestanding hold: none / <5 s / 5–20 s / 20 s+"). All use the library ladder picker.
- **Strength+:** front squat, clean, snatch, clean & jerk, push press, thruster. Same lift picker.
- **Engine+:** mile *and* 5 km, 2 km row, SkiErg 1,000 m, bike calories (time), longest continuous run in the last 3 months.
- **Speed & power:** 400 m time, max box jump, broad jump (if known).
- **Health markers:** exactly the design spec §8 card (resting HR, BP, body fat + method, waist, bone density, protein/macros). Same guardrails: local-only by default, no targets, no diagnosis.

### 4.4 Optional "Try it now" micro-tests
For people who don't know a number. Low-risk only, with a warm-up note and "stop if anything hurts":
- **Max push-ups** (one set, full or from knees), **1-minute air squats**, **max-time dead hang** (needs a bar), **sit-and-reach / toe-touch check**.
- Built-in timer screen; the result is recorded with `quality: "tested_now"` (weight 0.9).
- **Never** offer heavy lifts, max runs, or inversions as at-home tests.

### 4.5 Every quantitative answer asks "how sure?"
One tap after the number: **"Tested in the last 6 months" / "Older / best guess"** → `quality: tested_recent | estimate` (weights 0.8 / 0.6). For lifts and runs, "when" is captured instead (same effect via the model's recency decay).

---

## 5. Adaptive engine (what to ask next)

State: for each domain *d*, `evidence_weight[d]` (sum of weights of answers that inform *d*, like the model's §6.4) and `uncertainty[d] = k / (k + evidence_weight[d])` (k = 2, the same shrinkage constant as the model).

For each unanswered, eligible item *i*:
```
score(i) = base_value(i) × persona_relevance(i)
           × Σ_d  domain_weight(i,d) × uncertainty[d]
           ÷ est_seconds(i)
```
- Ask the highest-scoring item next. Ties → module order.
- **Core stop rule:** after Module 0 + at least one item in each of Strength, Engine, Gymnastics, and score(next) below a threshold → show "Your results are ready" (with "Keep going" still offered).
- **Suggest deep dives:** if a domain's uncertainty stays > 0.5, show "Answer 3 more to sharpen *Engine*" with those 3 items.
- Branching rules (from config): ladder answer below RX → skip "max unbroken"; persona `endurance` → ask E-items earlier and gymnastics+ only on request; "no rower" → skip E2, offer bike/ski.
- Deterministic and unit-tested: same answers in the same order → same next question.

---

## 6. Output: a `fitness-profile` file
The questionnaire builds the same contract as the import, with additive fields. This means **schema `fitness-profile-1.1`** (backward compatible; add it in the movement-library repo work):
- `generator: { name: "shredstack-questionnaire", version, library_version, questionnaire_version }`
- On every lift, benchmark, movement, and Open entry: `source: "self_report" | "tested_now"`, `quality: "tested_recent" | "estimate" | "tested_now"`.
- Movement self-reports become a single synthetic **exposure** at the chosen ladder step, `confidence: medium`, dated by the "when" answer (or today if "current").
- New sections: `flexibility` (F1, F2, sit-and-reach), `context` (training days, training age, persona), `micro_tests[]`.
- `consent` identical to the import (community contribution off by default).

The scoring module then applies `source`/`quality` weights (§2) and caps confidence. **The results page is the same page** with one extra banner: "Based on your answers. Import your logs or do the test week to raise confidence."

---

## 7. UX

### 7.1 Feel
Keep v1's friendliness: big tap targets, one question per screen on mobile (2–3 grouped on desktop), first-person copy, instant feedback ("Nice: that's about the 70th percentile for women 35–39").
**Don't show percentiles mid-flow for health items.**

### 7.2 Layout
- Top: progress ("Core 6 of ~15") and an always-visible **"See my results"** button (enabled once the core stop rule is met).
- Each screen: prompt → input → "Why we ask" (one line + source) → **I don't know** / **Never tried** / **Skip**.
- Back and edit anywhere; a summary screen lists all answers with edit links before results.

### 7.3 Inputs
- **Lift picker:** lift → reps (1, 2, 3, 5, other) → load (unit toggle) → when (this month / 1–6 mo / 6–12 mo / longer).
- **Time input:** mm:ss with a numeric keypad.
- **Ladder picker:** the library's ladder component as a vertical list of steps ("Where are you today?"), RX marked, each step with a tiny illustration or icon and a one-line description, plus "Never tried."
- **Count follow-ups** only when meaningful (RX or strict steps).

### 7.4 Save & resume
Answers autosave to local storage. Returning visitors see "Pick up where you left off." Signed-in users can save to their account.

### 7.5 Filling gaps after an import
The same engine runs on **imported** profiles. The import review screen's "Missing" section becomes "Answer 4 quick questions to fill gaps" (e.g., no run benchmark in PushPress → E1). One engine for every source.

### 7.6 Power-user edit table
A compact table view ("Edit all answers") for users who prefer to type everything at once. Same data, no adaptivity.

---

## 8. Data model (config)
```
data/questionnaire/
  questionnaire.config.ts   # version, k, thresholds, weights per source/quality
  items/*.yaml              # one file per item (fields in §4)
  modules.yaml              # module order + persona visibility
  copy.yaml                 # "why we ask" lines + source_ids
```
Validated with Zod at build (unique ids; `maps_to` paths exist in the `fitness-profile` schema; ladder references resolve to library step IDs; source_ids exist).

---

## 9. Letting the model decide what matters (calibration)

The `base_value` numbers in §4 are a **starting guess**. Replace them with evidence as data arrives:

1. **Training data:** opted-in PushPress imports are rich profiles whose fields *contain the answers to most questionnaire items* (deadlift max, pull-up level, best mile, …). For each import, compute both the **full-profile domain scores** and the **answers a user would have given**.
2. **Importance per item:** with N ≥ 300 opted-in profiles, run **forward feature selection** per domain (which item adds the most explained variance, R², in predicting the full-profile domain score) and record each item's marginal gain. Also compute item-to-item redundancy (correlation) so near-duplicates get down-weighted (e.g., back squat after deadlift).
3. **Update:** set `base_value` ∝ marginal gain, re-derive the core set (smallest set reaching ~80% of the achievable R² per domain), and publish the change in the CHANGELOG and on the methodology page ("Question order is based on 1,240 athlete profiles").
4. **Self-report bias:** for users who complete both the questionnaire and an import or test week, measure the self-report vs logged difference per item (e.g., people may round lift maxes up). Apply a per-item **bias correction** and widen uncertainty where agreement is poor.
5. Re-run each quarter and after each Open. Version the item bank (`questionnaire_version`).

Until N ≥ 300, the methodology page states: "Question order is based on CrossFit's fitness definition and published research; it will be updated with real athlete data."

---

## 10. Tests & acceptance
- Engine determinism; branching rules; the stop rule triggers correctly; personas skip irrelevant items.
- "I don't know" / "Never tried" produce no evidence (verified in the output file).
- The output validates against `fitness-profile-1.1`, and a v1.0 import still validates (backward compatibility).
- Fixture personas (scored end-to-end): (a) CrossFitter answering the full core; (b) runner with only About you + E1 + G2; (c) new trainee answering mostly "Never tried." All produce sensible profiles with appropriate confidence (low for b and c) and no false weaknesses.
- Core completable in ≤5 minutes in usability checks on mobile.
- Lighthouse mobile ≥ 90; all inputs labeled; ladder picker keyboard- and screen-reader-accessible.

**Acceptance:**
- [ ] Third path live on `/tools/fitness-test`; landing routes by A1.
- [ ] Core + 4 deep-dive modules + micro-tests implemented from config.
- [ ] Results reuse the v2 page with the self-report banner and capped confidence.
- [ ] Gap-filling works on imported profiles.
- [ ] Methodology page explains self-report weighting and the calibration plan.

---

## 11. Phases
- **Phase A:** item bank config + Zod validation + adaptive engine (pure functions) + `fitness-profile-1.1` schema bump (in the library contract code). Stop for review.
- **Phase B:** questionnaire UI (core + modules), save/resume, summary screen, results integration.
- **Phase C:** micro-tests, gap-filling on imports, power-user edit table.
- **Phase D (data-gated):** calibration job (§9) once ≥300 opted-in profiles exist.
