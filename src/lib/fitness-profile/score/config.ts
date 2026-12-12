/**
 * Every judgment constant of the Half 1 (standards-referenced) scorer, in one place
 * (phase-3-import-spec.md §8). Each one says where it comes from: a published source, the design spec,
 * the PushPress MCP (so both sides agree), or "ShredStack judgment" when it's ours to tune.
 */

/**
 * alpha.2: the population layer (Phase 2b, src/lib/fitness-profile/population/); Half 1 is unchanged (golden snapshots).
 * alpha.3: self-reported evidence (Phase 2c, src/lib/fitness-profile/self-report.ts) can change scored output;
 * imported data scores exactly as before (D-076).
 * alpha.4: community percentiles (D-106): with a community table loaded, metrics without a reference table get
 * percentiles and feed domains; with none, output is exactly alpha.3's (golden snapshots).
 * alpha.5: "Among everyone your age" (Phase 5 PR A, D-172, D-173): a new `everyone` block with an estimated VO2max on
 * Mandsager 2018's groups. Items, domains, the overall and "most room to grow" are unchanged (golden snapshots).
 * alpha.6: ten skills (Phase 5 PR C, D-199, D-200): the population layer's skill domains are Glassman's ten (no
 * "Gymnastics"); the library's weights map one to one; the 400 m, row 500 m and ski 500 m add speed; the CrossFitter
 * overall uses the ten with the same gate. "Among everyone" adds quick tests, thresholds and an overall (D-201 to
 * D-204). New population goldens.
 */
export const MODEL_VERSION = "2.0.0-alpha.6";

// ── Recency ───────────────────────────────────────────────────────────────────────────────────

/** Design spec §3: half-life 90 days for gymnastics skills and lift maxes. Same value as the MCP's HALF_LIFE_DAYS. */
export const HALF_LIFE_DAYS_SKILLS = 90;
/** Design spec §3: half-life 180 days for monostructural benchmarks. */
export const HALF_LIFE_DAYS_MONOSTRUCTURAL = 180;
/** Loaded movements (lens B) decay like skills and lifts, matching the MCP's _decayed_median. */
export const HALF_LIFE_DAYS_LOADED = 90;
/** Design spec §3: "Flag a result as stale if the newest evidence is older than 6 months" (183 days). */
export const STALE_AFTER_DAYS = 183;

/** Design spec §6.2: comparability 1.0 exact standard, 0.7 close variant (the gym modified the workout). */
export const COMPARABILITY_GYM_MODIFIED = 0.7;

// ── Movement competency (ladder movements), design spec §6.3 + decision D10 ───────────────────

/** D10 / MCP CURRENT_STEP_MIN: exposures at or above a step that make it the current level. */
export const CURRENT_STEP_MIN = 2;
/** Fewer usable exposures than this → "Not enough evidence. Tell us your level." (spec §8.3). */
export const MIN_USABLE_EXPOSURES = 2;
/** Readiness tier bounds (design spec §6.3): Not started <20, Building 20–59, Close 60–89 (60–99 when no RX is seen). */
export const TIER_BUILDING_FROM = 20;
export const TIER_CLOSE_FROM = 60;
/** RX difficulty on every ladder (movement library: RX = 100). */
export const RX_DIFFICULTY = 100;
/** "RX reliable": RX in at least this share of usable exposures… (design spec §6.3) */
export const RX_RELIABLE_SHARE = 0.5;
/** …with at least this many usable exposures (design spec §6.3). */
export const RX_RELIABLE_MIN_EXPOSURES = 3;

/** Confidence (spec §8.3): high = ≥3 usable exposures and the newest ≤90 days old. */
export const CONFIDENCE_HIGH_MIN_EXPOSURES = 3;
export const CONFIDENCE_HIGH_NEWEST_DAYS = 90;
/**
 * …and at least this much decayed, comparability-weighted evidence (Σ 0.5^(age/half-life) × 0.7 if
 * gym-modified). ShredStack judgment: three results a few months old still count as high; three from a
 * year ago don't.
 */
export const CONFIDENCE_HIGH_MIN_WEIGHT = 1.5;

/** Next milestone: how many ladder steps above the current level to show (spec §8.3). */
export const NEXT_MILESTONE_STEPS = 2;

// ── Loaded movements (lens B), design spec §6.3 ──────────────────────────────────────────────

/** Weight of a scaled result in a "heavy RX" workout (prescribed > 120% of common RX): weak evidence of a gap. */
/** The contract's own rule (LoadBlockSchema's heavy_rx, the MCP's exposures.HEAVY_RX_RATIO): a heavy RX is prescribed_rx > this × common_rx. */
export const HEAVY_RX_RATIO = 1.2;
export const HEAVY_RX_SCALED_WEIGHT = 0.4;
/** Weight of an RX-completed "heavy RX" workout: strong evidence of strength. */
export const HEAVY_RX_COMPLETED_WEIGHT = 1.3;
/** Lens B tiers: <0.60 Building, 0.60–0.89 Close, ≥0.90 RX-ready. */
export const LENS_B_CLOSE_FROM = 0.6;
export const LENS_B_RX_READY_FROM = 0.9;

// ── Lifts ────────────────────────────────────────────────────────────────────────────────────

/** Design spec §5.1: e1RM (Epley, load × (1 + reps/30)) only from sets of ≤5 reps; a 1RM is used as-is. */
export const E1RM_MAX_REPS = 5;
export const LB_PER_KG = 2.2046226218;

// ── Strength-endurance index (lens C), spec §8.6 + design spec §6.3 ──────────────────────────

/** Sets of at most this many reps (the rep-max relationship is unreliable above ~12). */
export const SEI_MAX_SET_REPS = 12;
/** Expected %1RM for r reps: 1 / (1 + r/30) (Epley's relationship, inverted). */
export const expectedPctOfMax = (reps: number) => 1 / (1 + reps / 30);
/** "Max may be out of date, or squat endurance is unusually strong": SEI above expected by at least this. */
export const SEI_ABOVE_EXPECTED = 0.08;
/** "Strength fades under fatigue": SEI below expected by at least this. */
export const SEI_BELOW_EXPECTED = 0.1;
/**
 * The SEI thresholds compare percentages as the athlete reads them (whole percent), so the verdict always
 * matches the numbers shown ("79% of your max vs ~71% expected" is an 8-point gap). ShredStack judgment;
 * the design spec's worked example (sets of 12 at 78.8% of the tested 1RM vs 71.4% expected) depends on it.
 */
export const SEI_COMPARE_WHOLE_PERCENT = true;
/**
 * Design spec §6.3: SEI applies when the workout's movement IS the max lift (back squats vs the back squat
 * max). For other related lifts (thrusters vs the front squat) lens C is shown as a % only, no verdict.
 */
export const SEI_SAME_LIFT_ONLY = true;
