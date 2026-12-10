# Plan: Phase 2b, population layer

**Status:** Done (2026-12-10). What's true now is in the topic docs ([scoring-model.md](../scoring-model.md#population-layer-phase-2b), [product.md](../product.md#results-page-v2-profile), [reference-data.md](../reference-data.md#loading-in-the-browser)); this plan stays as the record of how it was built.

- **Decided:** D-042 to D-046; D-047 to D-054, D-059 and D-060 (approved by Sarah on 2026-12-10).
- **Proposed while building:** D-062 to D-066 (implementation details, built as the more conservative option).
- **Out of scope (Phase 2c, still Proposed):** D-055 to D-058.
- **Design:** [scoring-model.md § Population layer](../scoring-model.md#population-layer-phase-2b) (model) and [product.md § Results page](../product.md#results-page-v2-profile) (UI). This plan covers only scope, build order, tests and checks; the design isn't repeated here.

## Scope

**In:**
- percentiles for the 5 lifts and 7 benchmarks that have reference data;
- domain scores with confidence;
- the overall likely range;
- "Most room to grow";
- two radars with a table alternative;
- source badges and "compared with" lines;
- the Engine section;
- lazy-loaded reference tables with loading and error states;
- the methodology section `#population-model`.

**Moved out:**
- Manual entry goes to 2c (proposed, D-058). It needs the shared self-report store and the questionnaire's edit-table design.
- The kg → lb contribution band (D-041) moves with the rest of the stored-data work to 2c.

**Rules for this phase:**
- No database migration.
- No new network calls besides fetching static reference tables.
- Off limits: the contract files, published reference tables, the manifest, the movement library 2026.12, and Half 1 behavior.
- If a reference table needs changing, stop and ask: it would mean a new table version.

## What changed after Sarah's answers (2026-12-10)

| Question | Answer | Result |
|---|---|---|
| 1 Source choice | "Experiment or recommend?" | Checked the tables: age moves medians as much as switching to powerlifters does. New proposal: nearest CrossFit age group (D-047) |
| 2 Domain weights | OK | D-042 |
| 3 Gymnastics | Use the bands for now | D-043 |
| 4 Made-up weights | Use researched methods | e1RM conversion error from validation studies; drift instead of a half-life (D-049, D-050) |
| 5 Lens B | "Recommendation?" | Keep it out (D-054) |
| 6 Overall range | Use the standard method if there is one | Normal–normal model in z-space, mean of domains, a 68% likely range from posterior variance (D-048, D-051, D-052) |
| 7 Wording | Use CrossFit's own term | "Most room to grow", CrossFit's 2021 wording, since its "weakest link" reads harsher (D-053) |
| 8 Community | Don't wait on saving data | Saving moves to 2c with a consent decision (D-055 to D-057). Community *percentiles* still need volume |
| 9 Manual entry rules | OK | D-046. Manual entry itself moves to 2c (D-058) |
| 10 Age-group help text | Yes | D-045 |
| 11 Caveat | "I don't get this one" | Explained and reworded positively (D-059) |
| 12 Proxies | Snatch ≠ power snatch; clean ≠ clean and jerk | D-044 |
| 13 Radar | "Recommendation?" | Hollow points for low confidence (D-060) |

## Build order

Run `npm test`, `npx tsc --noEmit` and `npm run lint` after every step.

0. **Golden Half 1 snapshots, before any code change.**
   - Run today's `score()` on every committed fixture (`synthetic-full`, `synthetic-minimal-no-sex`, the profile inside `synthetic-envelope`) × three athlete answers: female / 35–39 / 140 lb; male / unknown age / no bodyweight; sex null.
   - Use asOf 2026-12-11.
   - Commit the output as `tests/fixtures/fitness-profile/golden/half1-*.json`, with a test that today's `score()` equals each file except `modelVersion`.
1. **Population core (pure), in `src/lib/fitness-profile/population/`:**
   - `config.ts`: every constant labelled with a source or "ShredStack judgment";
   - metric extraction and eligibility;
   - source choice with the nearest-age level;
   - copy strings.
2. **Domain model:**
   - z-space posterior, the variance budget, model-estimate cap, confidence;
   - overall likely range and "most room to grow".
   - Commit fixture B `synthetic-2b-population.json` (synthetic: recent lifts and benchmarks across domains) and golden population outputs for fixtures A and B.
3. **`scoreProfile` + `MODEL_VERSION` → `2.0.0-alpha.2`.**
   - The existing assertion on the version string in `score.test.ts` is the only edit to existing tests.
4. **Table loader:**
   - `src/lib/reference-data/client.ts`: `tablesNeeded(items)` (OPL only for squat, deadlift or bench; Mangine only after a Kaggle failure) and `loadReferenceTable(id)` (fetch once, validate with `TableSchema`, check the id and version against the bundled manifest);
   - `Cache-Control: public, max-age=31536000, immutable` for `/data/reference/:source/:file`.
5. **Results UI:**
   - the new section order and the profile section;
   - `Tag` gains a `reference` kind with `href`;
   - `Radar` gains a `lowConfidence` marker. v1 doesn't pass it, so v1 renders exactly as today;
   - Strength, Engine and Benchmarks cards; Data & confidence;
   - loading and error states.
6. **Methodology `#population-model`:**
   - metric map, source choice, the variance budget and its evidence;
   - likely range, "most room to grow", what's not covered;
   - a short note that CrossFit calls this the "weakest link".
7. **Browser checks** (`npm run dev`), each at desktop and ~375 px width:
   - import a synthetic fixture through review → results;
   - a profile with no sex, then one with no age;
   - a forced table-load failure (block the OPL URL).
8. **Fold into the docs:**
   - remove the *Proposed* markers that shipped;
   - mark this plan Done.

## Tests

All pure, under `tests/fitness-profile/` and `tests/reference-data/`. Tables are read from `public/data/reference/` and never fetched.

1. **Metric extraction:**
   - what becomes a population metric, and what doesn't (Scaled, intervals, `canonical: false`, unreadable scores, no slug, no reference), each with the reason;
   - snatch and C&J from singles only;
   - strength-part multi-rep sets as lower bounds.
2. **Source choice:**
   - CrossFit primary at 35–39;
   - the nearest age group for a 60+ woman's squat (CrossFit 55–59);
   - all-ages only with an unknown age;
   - OPL primary only for bench;
   - context lines never in a domain;
   - Mangine only when Kaggle is absent.
3. **Buckets and messages:** each fallback level and clamp produces the right "compared with" wording and match multiplier.
4. **Domain math:**
   - the posterior on hand-made inputs: the examples in scoring-model.md's table reproduce to 0.1;
   - the model-estimate cap;
   - confidence thresholds;
   - drift by age;
   - the e1RM conversion term.
5. **Golden outputs:** fixtures A and B match `golden/population-*.json`, so any change to tables, weights or bands shows up as a diff.
6. **Missing data never lowers a score by itself** (a property test over random subsets of items):
   - a domain with no items is `null`;
   - every domain percentile lies between the prior (50) and the precision-weighted mean of its items' z;
   - removing a domain's items removes it from the overall and from "most room to grow";
   - no-reference, Scaled and not-enough-evidence items never enter a domain.
7. **Gates:**
   - no overall range or "most room to grow" with fewer than 3 skill domains at medium or better;
   - gymnastics is never chosen while it's model-only;
   - "stands out" only above one standard error.
8. **No-shaming copy:** every string the population copy module can produce is checked against the word list in product.md. Missing-data messages contain "yet" or "add".
9. **Half 1 invariance:** step 0's golden files.
10. **Purity:** the existing scan for clocks, `fetch` and `node:` extends to `population/`. Same inputs give the same output.
11. **Lazy loading:** `tablesNeeded`.

## How it went

- Every step ran in order, with `npm test`, `npx tsc --noEmit` and `npm run lint` green after each.
- Step 0's Half 1 goldens are unchanged by every later step.
- The worked examples reproduce to 0.1 against one-decimal values; scoring-model.md now shows those (it had whole percentiles). research.md §3's "0.048 at 5 reps" was an arithmetic slip for 0.052 (corrected; no percentile changes).
- Browser checks (step 7) ran headless in Chrome at 1280 px and 375 px, plus a check that the v1 test-week page's DOM is identical to `main`'s.
- Extra tests beyond the list above: the v1 Radar/Tag markup snapshot, a server render of the results page, the methodology section, and a drift test for the two tables scoring-model.md repeats from the code.

## Open questions in this phase

All are in [decisions.md](../decisions.md):

- D-047 source choice;
- D-048 to D-052 the model and its parameters, including the drift assumption q = 0.25 a year;
- D-053 the heading;
- D-054 lens B;
- D-059 the caveat wording;
- D-060 the radar.
