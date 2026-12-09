/**
 * Pure scoring for the "How Fit Are You?" battery: scores, variant keys and Layers A, B and D.
 * No React, no database: imported by the UI, the API routes and scripts/check-fitness-test.mjs.
 */
import {
  AGE_GROUPS,
  HARD_LIMITS,
  LAYER_D_ADJUSTED_TESTS,
  LB_PER_KG,
  LOAD_BUCKET_STEP_LB,
  LOAD_SNAP_TOLERANCE_LB,
  ORIGINAL_MIN_SCORE,
  ORIGINAL_POINTS,
  ORIGINAL_T5_20PT_UNDER_SECONDS,
  ORIGINAL_T5_MAX_SECONDS,
  SOFT_LIMITS,
  T1_PULLUP_VARIANTS,
  T2_STYLES,
  T3_MU_VARIANTS,
  T4_HSPU_VARIANTS,
  T5_PULLUP_VARIANTS,
  T5_RUN_OPTIONS,
  TESTS,
  THRUSTER_STANDARD_LB,
  WOMEN_LOAD_FACTOR,
  type AgeGroup,
  type OriginalPoints,
  type Sex,
  type T1PullupVariant,
  type T2Style,
  type T3MuVariant,
  type T4HspuVariant,
  type T5PullupVariant,
  type TestId,
} from "./config";

// ── Inputs ────────────────────────────────────────────────────────────────────────────────

export interface T1Input { test: 1; benchLb: number; pullups: number; variant: T1PullupVariant }
export interface T2Input { test: 2; loadLb: number; variant: T2Style; breaks?: number }
export interface T3Input {
  test: 3;
  squatLowest: number;
  variant: T3MuVariant;
  /** Muscle-ups (or chest-to-bar pull-ups, etc.). For pullups_plus_dips, pull-ups + dips. */
  reps: number;
  pullups?: number;
  dips?: number;
}
export interface T4Input { test: 4; deadliftLb: number; variant: T4HspuVariant; reps: number; pressLb?: number }
export interface T5Input { test: 5; timeSeconds: number; runMeters: 600 | 800; thrusterLb: number; variant: T5PullupVariant }

export type TestInput = T1Input | T2Input | T3Input | T4Input | T5Input;

export interface AthleteProfile {
  sex: Sex;
  age?: number;
  ageGroup: AgeGroup;
  bodyweightLb?: number;
}

/** Components that can get their own percentile (spec §4.3). */
export interface Components {
  load?: number;
  reps?: number;
  squat?: number;
  /** Load ÷ bodyweight, when bodyweight is known. */
  load_bw?: number;
}

export interface Scored {
  test: TestId;
  score: number;
  unit: "product" | "lb" | "seconds";
  variantKey: string;
  components: Components;
}

// ── Helpers ───────────────────────────────────────────────────────────────────────────────

export function ageGroupFor(age: number): AgeGroup {
  const g = AGE_GROUPS.find((a) => age >= a.min && age <= a.max);
  return (g ?? AGE_GROUPS[1]).key;
}

export function kgToLb(kg: number): number {
  return Math.round(kg * LB_PER_KG * 100) / 100;
}

export function lbToKg(lb: number): number {
  return Math.round((lb / LB_PER_KG) * 10) / 10;
}

/** "5:12", "05:12", "312" (seconds) → 312. Returns undefined for anything else. */
export function parseTime(text: string): number | undefined {
  const t = text.trim();
  if (!t) return undefined;
  const m = /^(\d{1,2}):([0-5]\d)$/.exec(t);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  if (/^\d+$/.test(t)) return Number(t);
  return undefined;
}

export function formatTime(seconds: number): string {
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function formatNumber(n: number, digits = 0): string {
  return n.toLocaleString("en-US", { maximumFractionDigits: digits, minimumFractionDigits: 0 });
}

/**
 * Standard loads (45/55/65/75 lb) win within ±3 lb, so 25 kg (55.1 lb) is the 55 lb bucket.
 * Anything else rounds to the nearest 5 lb: an 85 lb thruster is ranked only against 85s.
 */
export function bucketLoad(lb: number, standards: readonly number[] = THRUSTER_STANDARD_LB): number {
  for (const s of standards) if (Math.abs(lb - s) <= LOAD_SNAP_TOLERANCE_LB) return s;
  return Math.round(lb / LOAD_BUCKET_STEP_LB) * LOAD_BUCKET_STEP_LB;
}

// ── Score + variant key (spec §3, §3.1) ───────────────────────────────────────────────────

/**
 * The canonical bucket for a result. Two results share a percentile bucket only when their
 * keys are equal, so a scaled variant is only ever ranked against the same variant.
 */
export function variantKey(input: TestInput): string {
  switch (input.test) {
    case 1:
      return `t1|pu=${input.variant}`;
    case 2:
      return `t2|style=${input.variant}`;
    case 3:
      return `t3|mu=${input.variant}`;
    case 4:
      return input.variant === "strict_press_sub"
        ? `t4|hspu=strict_press_sub|press=${bucketLoad(input.pressLb ?? 0, [])}`
        : `t4|hspu=${input.variant}`;
    case 5:
      return `t5|thr=${bucketLoad(input.thrusterLb)}|pu=${input.variant}|run=${input.runMeters}`;
  }
}

export function scoreTest(input: TestInput, bodyweightLb?: number): Scored {
  const bw = bodyweightLb && bodyweightLb > 0 ? bodyweightLb : undefined;
  const ratio = (load: number) => (bw ? Math.round((load / bw) * 100) / 100 : undefined);
  const base = { test: input.test, variantKey: variantKey(input), unit: TESTS[input.test].unit };
  switch (input.test) {
    case 1:
      return { ...base, score: input.benchLb * input.pullups, components: clean({ load: input.benchLb, reps: input.pullups, load_bw: ratio(input.benchLb) }) };
    case 2:
      return { ...base, score: input.loadLb, components: clean({ load: input.loadLb, load_bw: ratio(input.loadLb) }) };
    case 3:
      return { ...base, score: input.squatLowest * input.reps, components: { squat: input.squatLowest, reps: input.reps } };
    case 4:
      return { ...base, score: input.deadliftLb * input.reps, components: clean({ load: input.deadliftLb, reps: input.reps, load_bw: ratio(input.deadliftLb) }) };
    case 5:
      // Thruster ÷ bodyweight is shown as a ratio but isn't a performance component: the
      // load is part of the bucket, so a percentile of it would only rank body weight.
      return { ...base, score: input.timeSeconds, components: {} };
  }
}

function clean(c: Components): Components {
  const out: Components = {};
  for (const [k, v] of Object.entries(c) as [keyof Components, number | undefined][]) if (v !== undefined) out[k] = v;
  return out;
}

/** "105 × 14 = 1,470", "135 lb", "5:12". Loads in the athlete's unit, the product in lb as CrossFit scores it. */
export function scoreFormula(input: TestInput, unit: "lb" | "kg" = "lb"): string {
  const load = (lb: number) => (unit === "kg" ? `${formatNumber(lbToKg(lb), 1)} kg (${formatNumber(lb)} lb)` : formatNumber(lb));
  const s = scoreTest(input);
  switch (input.test) {
    case 1:
      return `${load(input.benchLb)} × ${input.pullups} = ${formatNumber(s.score)}`;
    case 2:
      return unit === "kg" ? load(input.loadLb) : `${formatNumber(input.loadLb)} lb`;
    case 3:
      return `${input.squatLowest} × ${input.reps} = ${formatNumber(s.score)}`;
    case 4:
      return `${load(input.deadliftLb)} × ${input.reps} = ${formatNumber(s.score)}`;
    case 5:
      return formatTime(input.timeSeconds);
  }
}

export function variantLabel(input: TestInput): string {
  switch (input.test) {
    case 1:
      return T1_PULLUP_VARIANTS.find((v) => v.key === input.variant)!.label;
    case 2:
      return input.variant === "broken" && input.breaks ? `Broken (${input.breaks} ${input.breaks === 1 ? "break" : "breaks"})` : T2_STYLES.find((v) => v.key === input.variant)!.label;
    case 3:
      return T3_MU_VARIANTS.find((v) => v.key === input.variant)!.label;
    case 4: {
      const label = T4_HSPU_VARIANTS.find((v) => v.key === input.variant)!.label;
      return input.variant === "strict_press_sub" ? `${label} @ ${bucketLoad(input.pressLb ?? 0, [])} lb` : label;
    }
    case 5: {
      const run = T5_RUN_OPTIONS.find((r) => r.meters === input.runMeters)!.meters;
      const pu = T5_PULLUP_VARIANTS.find((v) => v.key === input.variant)!.label;
      return `${run} m · ${bucketLoad(input.thrusterLb)} lb thrusters · ${pu}`;
    }
  }
}

/** Short plain-language name of the population a variant is compared against ("doing ring muscle-ups"). */
export function variantPhrase(input: TestInput): string {
  const lower = (s: string) => s.replace(/\s*\((RX|Masters 55\+|2003 standard|4:00 total)\)/g, "").replace(/^./, (c) => c.toLowerCase());
  switch (input.test) {
    case 1:
      return `bench + ${lower(T1_PULLUP_VARIANTS.find((v) => v.key === input.variant)!.label)}`;
    case 2:
      return input.variant === "unbroken" ? "unbroken clean & jerks" : "broken clean & jerks";
    case 3:
      return lower(T3_MU_VARIANTS.find((v) => v.key === input.variant)!.label);
    case 4:
      return `deadlift + ${lower(T4_HSPU_VARIANTS.find((v) => v.key === input.variant)!.label)}`;
    case 5:
      return `the ${input.runMeters} m version at ${bucketLoad(input.thrusterLb)} lb with ${lower(T5_PULLUP_VARIANTS.find((v) => v.key === input.variant)!.label)}`;
  }
}

/** Human label for a component of a test result (depends on the variant). */
export function componentLabel(input: TestInput, metric: "score" | "load" | "reps" | "squat" | "load_bw"): string {
  const t = input.test;
  if (metric === "score") return TESTS[t].short;
  if (metric === "load_bw") return t === 1 ? "Bench ÷ bodyweight" : t === 2 ? "Clean & jerk ÷ bodyweight" : "Deadlift ÷ bodyweight";
  if (metric === "squat") return "Tabata squat (lowest round)";
  if (metric === "load") return t === 1 ? "Bench press 1RM" : t === 2 ? "Clean & jerk load" : "Deadlift 1RM";
  // reps
  if (t === 1) return input.test === 1 && input.variant === "ring_row" ? "Ring rows" : "Pull-ups";
  if (t === 3) {
    const v = (input as T3Input).variant;
    return v === "pullups_plus_dips" ? "Pull-ups + dips" : v === "c2b_pullups" ? "Chest-to-bar pull-ups" : "Muscle-ups";
  }
  if (t === 4) {
    const v = (input as T4Input).variant;
    return v === "strict_press_sub" ? "Strict press reps" : v === "pike_pushup" ? "Pike push-ups" : "Handstand push-ups";
  }
  return "Reps";
}

// ── Layer A: original 2003 points (spec §4.1) ─────────────────────────────────────────────

export type LayerA =
  | { comparable: true; points: OriginalPoints; outsideTable: boolean }
  | { comparable: false; reason: string };

/** Whether a result can be scored against the 2003 table, and if not, why. */
export function comparability(input: TestInput): { comparable: true } | { comparable: false; reason: string } {
  switch (input.test) {
    case 1:
      return input.variant === "kipping_or_butterfly" || input.variant === "strict"
        ? { comparable: true }
        : { comparable: false, reason: "The 2003 table scores full pull-ups (any grip). Assisted, banded and jumping pull-ups and ring rows aren't in it." };
    case 2:
      return input.variant === "unbroken"
        ? { comparable: true }
        : { comparable: false, reason: "The 2003 test doesn't let the bar rest on the floor, so a broken set isn't comparable." };
    case 3:
      return input.variant === "ring_mu"
        ? { comparable: true }
        : { comparable: false, reason: "The 2003 table scores ring muscle-ups. It lists assisted muscle-ups and pull-ups + dips as modifications but doesn't score them." };
    case 4:
      if (input.variant === "deficit_hspu_deep") return { comparable: true };
      if (input.variant === "deficit_hspu")
        return { comparable: false, reason: "Not comparable: the 2003 standard is a deeper deficit, with the ears below the hands." };
      if (input.variant === "hspu_no_deficit")
        return { comparable: false, reason: "Not comparable: head-to-floor HSPU are easier than the 2003 standard (ears below the hands)." };
      return { comparable: false, reason: "The 2003 table scores handstand push-ups with the ears below the hands. Modifications aren't scored." };
    case 5: {
      const ok = input.runMeters === 800 && bucketLoad(input.thrusterLb) === 75 && input.variant === "l_pullup";
      return ok
        ? { comparable: true }
        : { comparable: false, reason: "The 2003 table scores the 800 m run, 75 lb thrusters and strict-form L pull-ups only." };
    }
  }
}

/** Points for a score against a set of 4/8/12/16/20 lower bounds. */
function pointsAtLeast(score: number, mins: readonly number[]): OriginalPoints {
  let pts: OriginalPoints = 0;
  mins.forEach((min, i) => {
    if (score >= min) pts = ORIGINAL_POINTS[i];
  });
  return pts;
}

export function originalPointsForScore(test: TestId, score: number): OriginalPoints {
  if (test === 5) {
    if (score < ORIGINAL_T5_20PT_UNDER_SECONDS) return 20;
    let pts: OriginalPoints = 0;
    ORIGINAL_T5_MAX_SECONDS.forEach((max, i) => {
      if (score <= max) pts = ORIGINAL_POINTS[i];
    });
    return pts;
  }
  return pointsAtLeast(score, ORIGINAL_MIN_SCORE[test]);
}

export function layerA(input: TestInput): LayerA {
  const c = comparability(input);
  if (!c.comparable) return c;
  const points = originalPointsForScore(input.test, scoreTest(input).score);
  return { comparable: true, points, outsideTable: points === 0 };
}

/** The 2003 table's 4-point floor for this test, as text ("6,000", "115 lb", "6:00 or faster"). */
export function originalFloorText(input: TestInput, factor = 1): string {
  if (input.test === 5) return `${formatTime(ORIGINAL_T5_MAX_SECONDS[0])} or faster`;
  const min = ORIGINAL_MIN_SCORE[input.test][0] * factor;
  return input.test === 2 ? `${formatNumber(min, 1)} lb` : formatNumber(min, 1);
}

/** Sum of the five original scores, only when all five are comparable (spec §4.1). */
export function originalTotal(inputs: Partial<Record<TestId, TestInput>>): number | null {
  let total = 0;
  for (const id of [1, 2, 3, 4, 5] as TestId[]) {
    const input = inputs[id];
    if (!input) return null;
    const a = layerA(input);
    if (!a.comparable) return null;
    total += a.points;
  }
  return total;
}

// ── Layer B: bodyweight ratios (spec §4.2) ────────────────────────────────────────────────

export interface Ratio {
  key: "bench_bw" | "cj_bw" | "deadlift_bw" | "thruster_bw";
  label: string;
  value: number;
}

export function bodyweightRatio(input: TestInput, bodyweightLb?: number): Ratio | null {
  if (!bodyweightLb || bodyweightLb <= 0) return null;
  const r = (n: number) => Math.round((n / bodyweightLb) * 100) / 100;
  switch (input.test) {
    case 1:
      return { key: "bench_bw", label: "Bench ÷ bodyweight", value: r(input.benchLb) };
    case 2:
      return { key: "cj_bw", label: "Clean & jerk (×15) ÷ bodyweight", value: r(input.loadLb) };
    case 4:
      return { key: "deadlift_bw", label: "Deadlift ÷ bodyweight", value: r(input.deadliftLb) };
    case 5:
      return { key: "thruster_bw", label: "Thruster load ÷ bodyweight", value: r(input.thrusterLb) };
    default:
      return null;
  }
}

// ── Layer D: experimental sex-adjusted estimate (spec §4.4) ───────────────────────────────

export type LayerD =
  | { applies: false; reason: string }
  | { applies: true; points: OriginalPoints; adjusted: boolean; thresholds: number[] };

/**
 * For women only, on comparable results: the load part of the 2003 thresholds × 0.70.
 * T1/T4 thresholds are load × reps, so scaling the load scales the product; reps aren't
 * adjusted. T3 has no load and T5 isn't adjusted (spec), so they keep their 2003 points.
 */
export function layerD(input: TestInput, sex: Sex, factor = WOMEN_LOAD_FACTOR): LayerD {
  if (sex !== "female") return { applies: false, reason: "The estimate only adjusts for women." };
  const c = comparability(input);
  if (!c.comparable) return { applies: false, reason: c.reason };
  const score = scoreTest(input).score;
  if (!LAYER_D_ADJUSTED_TESTS.includes(input.test) || input.test === 5) {
    return { applies: true, points: originalPointsForScore(input.test, score), adjusted: false, thresholds: [] };
  }
  const thresholds = ORIGINAL_MIN_SCORE[input.test as 1 | 2 | 4].map((t) => Math.round(t * factor * 10) / 10);
  return { applies: true, points: pointsAtLeast(score, thresholds), adjusted: true, thresholds };
}

export function estimateTotal(inputs: Partial<Record<TestId, TestInput>>, sex: Sex): number | null {
  let total = 0;
  for (const id of [1, 2, 3, 4, 5] as TestId[]) {
    const input = inputs[id];
    if (!input) return null;
    const d = layerD(input, sex);
    if (!d.applies) return null;
    total += d.points;
  }
  return total;
}

// ── Validation (spec §7.1) ────────────────────────────────────────────────────────────────

export interface Validation {
  /** Typos and impossible values: the result can't be saved. */
  errors: string[];
  /** Unusual but possible: saved, shown, but left out of community percentiles. */
  flags: string[];
}

function inRange(v: unknown, lim: { min: number; max: number }): v is number {
  return typeof v === "number" && Number.isFinite(v) && v >= lim.min && v <= lim.max;
}

function isWhole(v: number): boolean {
  return Number.isInteger(v);
}

export function validateProfile(p: Partial<AthleteProfile>): string[] {
  const errors: string[] = [];
  if (p.sex !== "female" && p.sex !== "male") errors.push("Choose female or male (used only to pick who you're compared with).");
  if (!AGE_GROUPS.some((g) => g.key === p.ageGroup)) errors.push("Choose an age group.");
  if (p.age !== undefined && !inRange(p.age, HARD_LIMITS.age)) errors.push(`Age must be ${HARD_LIMITS.age.min}–${HARD_LIMITS.age.max}.`);
  if (p.bodyweightLb !== undefined && !inRange(p.bodyweightLb, HARD_LIMITS.bodyweightLb))
    errors.push(`Bodyweight must be ${HARD_LIMITS.bodyweightLb.min}–${HARD_LIMITS.bodyweightLb.max} lb (${lbToKg(HARD_LIMITS.bodyweightLb.min)}–${lbToKg(HARD_LIMITS.bodyweightLb.max)} kg).`);
  return errors;
}

/** Checks a raw profile (e.g. a request body). An exact age always decides the age group. */
export function parseProfile(raw: unknown): { profile?: AthleteProfile; errors: string[] } {
  const o = (raw ?? {}) as Record<string, unknown>;
  const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
  const age = n(o.age);
  const bodyweightLb = n(o.bodyweightLb);
  const p: Partial<AthleteProfile> = {
    sex: o.sex as Sex,
    ageGroup: (age !== undefined && Number.isInteger(age) ? ageGroupFor(age) : o.ageGroup) as AgeGroup,
    ...(age !== undefined ? { age } : {}),
    ...(bodyweightLb !== undefined ? { bodyweightLb } : {}),
  };
  const errors = validateProfile(p);
  if (age !== undefined && !Number.isInteger(age)) errors.push("Age must be a whole number.");
  return errors.length ? { errors } : { profile: p as AthleteProfile, errors };
}

/** Checks a raw object (e.g. a request body) and narrows it to a TestInput. */
export function parseTestInput(raw: unknown): { input?: TestInput; errors: string[] } {
  const o = (raw ?? {}) as Record<string, unknown>;
  const errors: string[] = [];
  const num = (k: string) => (typeof o[k] === "number" ? (o[k] as number) : typeof o[k] === "string" && o[k] !== "" ? Number(o[k]) : undefined);
  const oneOf = <T extends string>(k: string, list: readonly { key: T }[]): T | undefined =>
    list.some((v) => v.key === o[k]) ? (o[k] as T) : undefined;
  const need = (k: string, label: string, lim: { min: number; max: number }, whole = false) => {
    const v = num(k);
    if (!inRange(v, lim)) errors.push(`${label} must be ${lim.min}–${lim.max}.`);
    else if (whole && !isWhole(v)) errors.push(`${label} must be a whole number.`);
    return v as number;
  };

  switch (Number(o.test)) {
    case 1: {
      const variant = oneOf("variant", T1_PULLUP_VARIANTS);
      if (!variant) errors.push("Choose a pull-up style.");
      const benchLb = need("benchLb", "Bench press (lb)", HARD_LIMITS.benchLb);
      const pullups = need("pullups", "Pull-ups", HARD_LIMITS.pullups, true);
      return errors.length ? { errors } : { input: { test: 1, benchLb, pullups, variant: variant! }, errors };
    }
    case 2: {
      const variant = oneOf("variant", T2_STYLES);
      if (!variant) errors.push("Choose unbroken or broken.");
      const loadLb = need("loadLb", "Clean & jerk load (lb)", HARD_LIMITS.cleanJerkLb);
      let breaks: number | undefined;
      if (variant === "broken") breaks = need("breaks", "Number of breaks", HARD_LIMITS.breaks, true);
      return errors.length ? { errors } : { input: { test: 2, loadLb, variant: variant!, ...(breaks ? { breaks } : {}) }, errors };
    }
    case 3: {
      const variant = oneOf("variant", T3_MU_VARIANTS);
      if (!variant) errors.push("Choose a muscle-up variation.");
      const squatLowest = need("squatLowest", "Lowest Tabata squat round", HARD_LIMITS.squatLowest, true);
      if (variant === "pullups_plus_dips") {
        const pullups = need("pullups", "Pull-ups", HARD_LIMITS.t3Reps, true);
        const dips = need("dips", "Dips", HARD_LIMITS.t3Reps, true);
        return errors.length ? { errors } : { input: { test: 3, squatLowest, variant: variant!, reps: pullups + dips, pullups, dips }, errors };
      }
      const reps = need("reps", "Reps", HARD_LIMITS.t3Reps, true);
      return errors.length ? { errors } : { input: { test: 3, squatLowest, variant: variant!, reps }, errors };
    }
    case 4: {
      const variant = oneOf("variant", T4_HSPU_VARIANTS);
      if (!variant) errors.push("Choose an HSPU variation.");
      const deadliftLb = need("deadliftLb", "Deadlift (lb)", HARD_LIMITS.deadliftLb);
      const reps = need("reps", "Reps", HARD_LIMITS.hspuReps, true);
      let pressLb: number | undefined;
      if (variant === "strict_press_sub") pressLb = need("pressLb", "Press load (lb)", HARD_LIMITS.pressLb);
      return errors.length ? { errors } : { input: { test: 4, deadliftLb, variant: variant!, reps, ...(pressLb ? { pressLb } : {}) }, errors };
    }
    case 5: {
      const variant = oneOf("variant", T5_PULLUP_VARIANTS);
      if (!variant) errors.push("Choose a pull-up style.");
      const runMeters = num("runMeters");
      if (runMeters !== 600 && runMeters !== 800) errors.push("Run distance must be 800 m or 600 m.");
      const thrusterLb = need("thrusterLb", "Thruster load (lb)", HARD_LIMITS.thrusterLb);
      const timeSeconds = need("timeSeconds", "Time (seconds)", HARD_LIMITS.t5Seconds, true);
      return errors.length
        ? { errors }
        : { input: { test: 5, timeSeconds, runMeters: runMeters as 600 | 800, thrusterLb, variant: variant! }, errors };
    }
    default:
      return { errors: ["Unknown test."] };
  }
}

/** Soft checks: possible, but unusual enough to keep out of percentiles until reviewed. */
export function flagsFor(input: TestInput, bodyweightLb?: number): string[] {
  const f: string[] = [];
  const bw = bodyweightLb && bodyweightLb > 0 ? bodyweightLb : undefined;
  switch (input.test) {
    case 1:
      if (bw && input.benchLb / bw > SOFT_LIMITS.benchPerBw) f.push(`Bench is over ${SOFT_LIMITS.benchPerBw}× bodyweight.`);
      if (input.pullups > SOFT_LIMITS.pullups) f.push(`Over ${SOFT_LIMITS.pullups} pull-ups right after a 1RM.`);
      break;
    case 2:
      if (bw && input.loadLb / bw > SOFT_LIMITS.cleanJerk15PerBw) f.push(`15 clean & jerks at over ${SOFT_LIMITS.cleanJerk15PerBw}× bodyweight.`);
      break;
    case 3:
      if (input.squatLowest > SOFT_LIMITS.squatLowest) f.push(`Lowest Tabata round over ${SOFT_LIMITS.squatLowest}.`);
      if (input.variant === "ring_mu" && input.reps > SOFT_LIMITS.muReps) f.push(`Over ${SOFT_LIMITS.muReps} ring muscle-ups.`);
      break;
    case 4:
      if (bw && input.deadliftLb / bw > SOFT_LIMITS.deadliftPerBw) f.push(`Deadlift is over ${SOFT_LIMITS.deadliftPerBw}× bodyweight.`);
      if (input.variant !== "strict_press_sub" && input.reps > SOFT_LIMITS.hspuReps) f.push(`Over ${SOFT_LIMITS.hspuReps} HSPU right after a 1RM.`);
      break;
    case 5:
      if (comparability(input).comparable && input.timeSeconds < SOFT_LIMITS.t5RxMinSeconds) f.push(`RX under ${formatTime(SOFT_LIMITS.t5RxMinSeconds)}.`);
      break;
  }
  return f;
}

export function validateTest(raw: unknown, bodyweightLb?: number): Validation & { input?: TestInput } {
  const { input, errors } = parseTestInput(raw);
  if (!input) return { errors, flags: [] };
  return { input, errors: [], flags: flagsFor(input, bodyweightLb) };
}
