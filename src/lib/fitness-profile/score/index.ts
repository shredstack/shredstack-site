/**
 * The Half 1 scorer: standards-referenced (phase-3-import-spec.md §8). Compares an imported profile with
 * the RX standard, the ladder, common RX loads and the athlete's own maxes. Population outputs
 * (percentiles, radar, overall range, weakest link) are Phase 2b and come back as
 * { status: "awaiting_reference_data" }.
 *
 *   score(profile, overrides, athlete, library, asOf) → ProfileResult
 *
 * Pure and deterministic: no clock (asOf is passed in), no I/O. Every judgment constant is in config.ts.
 */
import type { FitnessProfile, FitnessProfileExposure, FitnessProfileLoadBlock } from "@/lib/contracts/fitness-profile.schema";
import type { LoadedMovement } from "@/lib/movement-library/schema";
import { difficulty, rxStep, type LibraryView } from "../library";
import { checkLayer2, type Layer2Result } from "../semantic";
import * as C from "./config";
import { daysBetween, decayedMedian, recencyWeight } from "./decay";
import { resolvePrerequisite } from "./prerequisites";
import {
  EXCLUDE,
  INCLUDE,
  type AthleteAnswers,
  type BenchmarkResult,
  type Confidence,
  type ExclusionReason,
  type LadderMovementResult,
  type LensCEntry,
  type LiftResult,
  type LoadedMovementResult,
  type MovementTier,
  type OpenResult,
  type Overrides,
  type Prerequisite,
  type ProfileResult,
} from "./types";

export { MODEL_VERSION } from "./config";
export * from "./types";

const toLb = (value: number, units: "lb" | "kg") => (units === "kg" ? value * C.LB_PER_KG : value);
const AWAITING = { status: "awaiting_reference_data" } as const;

/** Exposures the review screen asks about (needs your eyes). */
export const needsEyes = (e: FitnessProfileExposure) => e.needs_review || e.confidence === "low" || e.scaling === "unknown";

/**
 * How an excluded exposure is counted, and whether it's offered back ("Count it anyway"): only pain is
 * (D-026). A 1.1 file says why (`exclusion_reason`, D-142); without a reason, a pain note is the clue.
 */
export const exclusionKind = (e: FitnessProfileExposure): "pain" | "left_out" =>
  (e.exclusion_reason != null ? e.exclusion_reason === "pain" : e.pain_signal) ? "pain" : "left_out";

/**
 * Whether a loaded exposure's workout had a heavy RX. The file's `heavy_rx`, except (D-143) when the export
 * didn't know the athlete's sex but a 1.1 file has the workout's RX pair: then that sex's RX against the
 * common RX (the block's own, else the library's default for that sex).
 */
export function heavyRx(load: FitnessProfileLoadBlock, sex: AthleteAnswers["sex"], def: LoadedMovement | undefined): boolean {
  const pair = load.prescribed_rx_by_sex;
  if (load.heavy_rx || load.prescribed_rx !== null || load.prescribed_rx_rule || !pair || !sex) return load.heavy_rx;
  const commonLb = load.common_rx ? toLb(load.common_rx, load.unit) : (def?.common_rx_lb?.[sex] ?? null);
  return commonLb !== null && toLb(pair[sex], load.unit) > C.HEAVY_RX_RATIO * commonLb;
}

export interface Effective {
  exposure: FitnessProfileExposure;
  slug: string;
  performed: string | null;
  confidence: FitnessProfileExposure["confidence"];
  usable: boolean;
  reason: ExclusionReason | null;
}

/** Apply review answers and exclusions to one ladder exposure (spec §8.1). */
export function effectiveLadderExposure(e: FitnessProfileExposure, slug: string, overrides: Overrides, l2: Layer2Result, lib: LibraryView): Effective {
  const base = { exposure: e, slug, performed: e.performed_step, confidence: e.confidence };
  const o = overrides[e.exposure_id];
  const pickedStep = o && o !== EXCLUDE && o !== INCLUDE && difficulty(lib, slug, o) !== null ? o : null;
  if (l2.excludedExposures.has(e.exposure_id) || l2.excludedMovements.has(slug)) return { ...base, usable: false, reason: "couldnt_use" };
  if (o === EXCLUDE) return { ...base, usable: false, reason: "left_out" };
  // The MCP sets exclude_from_competency for a pain note, a capped workout the movement wasn't reached in, or
  // a review question the member skipped in chat. Only pain is offered back ("count it anyway").
  if (e.exclude_from_competency && o !== INCLUDE && !pickedStep) return { ...base, usable: false, reason: exclusionKind(e) };
  if (pickedStep) return { ...base, performed: pickedStep, confidence: "high", usable: true, reason: null };
  if (needsEyes(e) && !e.exclude_from_competency && o !== INCLUDE) return { ...base, usable: false, reason: "needs_review" };
  if (!e.performed_step) return { ...base, usable: false, reason: "no_step" };
  return { ...base, usable: true, reason: null };
}

/** Decision D10, ported from the MCP's _current_step: the highest step with ≥2 usable exposures at or
 * above it (a plain count), or one high-confidence exposure at that step with a PR signal. */
export function currentStep(lib: LibraryView, slug: string, usable: readonly Effective[]): { id: string; by: "count" | "pr" } | null {
  const done = usable.filter((x) => x.performed).map((x) => [difficulty(lib, slug, x.performed) ?? 0, x] as const);
  // Array.prototype.sort is stable, like Python's sorted(): equal difficulties keep ladder order.
  const entries = [...(lib.ladders.get(slug) ?? [])].sort((a, b) => b.difficulty - a.difficulty);
  for (const step of entries) {
    if (done.filter(([d]) => d >= step.difficulty).length >= C.CURRENT_STEP_MIN) return { id: step.id, by: "count" };
    if (done.some(([, x]) => x.performed === step.id && x.confidence === "high" && x.exposure.pr_signal)) return { id: step.id, by: "pr" };
  }
  return null;
}

function confidenceOf(usable: number, newestAge: number | null, weight: number, stale: boolean): Confidence {
  if (usable < C.MIN_USABLE_EXPOSURES || stale || newestAge === null) return "low";
  if (usable >= C.CONFIDENCE_HIGH_MIN_EXPOSURES && newestAge <= C.CONFIDENCE_HIGH_NEWEST_DAYS && weight >= C.CONFIDENCE_HIGH_MIN_WEIGHT) return "high";
  return "medium";
}

function tierOf(readiness: number | null, usable: number, rxDone: number): MovementTier {
  if (usable < C.MIN_USABLE_EXPOSURES || readiness === null) return "not_enough_evidence";
  if (readiness > C.RX_DIFFICULTY) return "beyond_rx";
  if (rxDone > 0) return usable >= C.RX_RELIABLE_MIN_EXPOSURES && rxDone / usable >= C.RX_RELIABLE_SHARE ? "rx_reliable" : "rx_sometimes";
  if (readiness < C.TIER_BUILDING_FROM) return "not_started";
  if (readiness < C.TIER_CLOSE_FROM) return "building";
  return "close";
}

const newest = (dates: string[]) => (dates.length ? dates.reduce((a, b) => (a > b ? a : b)) : null);
const lowerName = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

// ── Lifts ────────────────────────────────────────────────────────────────────────────────────

function scoreLifts(profile: FitnessProfile, l2: Layer2Result, lib: LibraryView, athlete: AthleteAnswers, asOf: string): LiftResult[] {
  const units = profile.athlete.units;
  const bodyweightLb = athlete.bodyweight ? toLb(athlete.bodyweight, athlete.units) : null;
  const bySlug = new Map<string, FitnessProfile["lifts"]>();
  profile.lifts.forEach((l, i) => {
    if (l2.excludedLifts.has(i)) return;
    bySlug.set(l.lift, [...(bySlug.get(l.lift) ?? []), l]);
  });
  return [...bySlug.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([slug, rows]) => {
      const sets = rows.map((r) => ({ reps: r.reps, loadLb: toLb(r.load, units), date: r.date, made: r.made, source: r.source }));
      const made = sets.filter((s) => s.made && s.loadLb > 0);
      const e1 = (s: { reps: number; loadLb: number }) => (s.reps === 1 ? s.loadLb : s.loadLb * (1 + s.reps / 30));
      const short = made.filter((s) => s.reps <= C.E1RM_MAX_REPS);
      const bestShort = [...short].sort((a, b) => e1(b) - e1(a) || (a.date < b.date ? 1 : -1))[0];
      const best = bestShort ?? [...made].sort((a, b) => b.loadLb - a.loadLb || (a.date < b.date ? 1 : -1))[0] ?? null;
      const e1rmLb = bestShort ? e1(bestShort) : null;
      const singles = made.filter((s) => s.reps === 1).map((s) => s.loadLb);
      const newestDate = newest(made.map((s) => s.date));
      return {
        lift: slug,
        name: lib.lifts.get(slug)?.name ?? slug,
        best: best ? { reps: best.reps, loadLb: best.loadLb, date: best.date, source: best.source } : null,
        e1rmLb,
        tested1rmLb: singles.length ? Math.max(...singles) : null,
        bodyweightRatio: e1rmLb && bodyweightLb ? e1rmLb / bodyweightLb : null,
        newestDate,
        stale: newestDate !== null && daysBetween(newestDate, asOf) > C.STALE_AFTER_DAYS,
        history: [...sets].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.loadLb - a.loadLb)),
      };
    });
}

// ── Lens C / SEI ─────────────────────────────────────────────────────────────────────────────

function lensC(e: FitnessProfileExposure, loadedSlug: string, lifts: Map<string, LiftResult>, l2: Layer2Result): LensCEntry | null {
  const load = e.load;
  if (!load?.related_lift || l2.unknownRelatedLift.has(e.exposure_id)) return null;
  const lift = lifts.get(load.related_lift);
  const maxLb = lift?.tested1rmLb ?? lift?.e1rmLb ?? null;
  if (!lift || !maxLb) return null;
  const usedLb = toLb(load.used, load.unit);
  const pctOfMax = usedLb / maxLb;
  const reps = load.sets?.filter((r) => r > 0) ?? [];
  const maxSetReps = reps.length ? Math.max(...reps) : null;
  let sei: LensCEntry["sei"] = null;
  const sameLift = !C.SEI_SAME_LIFT_ONLY || loadedSlug === load.related_lift;
  if (sameLift && maxSetReps !== null && maxSetReps <= C.SEI_MAX_SET_REPS) {
    const expectedPct = C.expectedPctOfMax(maxSetReps);
    const [got, want] = C.SEI_COMPARE_WHOLE_PERCENT ? [Math.round(pctOfMax * 100), Math.round(expectedPct * 100)] : [pctOfMax * 100, expectedPct * 100];
    const name = lowerName(lift.name);
    const shown = `${Math.round(pctOfMax * 100)}% of your max for ${maxSetReps}-rep sets, where about ${Math.round(expectedPct * 100)}% is typical fresh`;
    if (got - want >= C.SEI_ABOVE_EXPECTED * 100) {
      sei = { expectedPct, verdict: "above_expected", message: `Your ${name} max is probably out of date, or your ${name} endurance is unusually strong (${shown}). Worth retesting your 1RM.` };
    } else if (want - got >= C.SEI_BELOW_EXPECTED * 100) {
      sei = { expectedPct, verdict: "below_expected", message: `Your strength fades under fatigue here: ${shown}.` };
    } else {
      sei = { expectedPct, verdict: "as_expected", message: `About what your max predicts: ${shown}.` };
    }
  }
  return {
    exposureId: e.exposure_id,
    date: e.date,
    lift: load.related_lift,
    usedLb,
    maxLb,
    maxKind: lift.tested1rmLb ? "tested_1rm" : "e1rm",
    pctOfMax,
    maxSetReps,
    sei,
    underFatigue: load.under_fatigue,
  };
}

// ── Score ────────────────────────────────────────────────────────────────────────────────────

export function score(profile: FitnessProfile, overrides: Overrides, athlete: AthleteAnswers, lib: LibraryView, asOf: string): ProfileResult {
  const l2 = checkLayer2(profile, lib);
  const excluded: Record<ExclusionReason, number> = { left_out: 0, pain: 0, needs_review: 0, couldnt_use: 0, no_step: 0 };
  let totalExposures = 0;
  const stale: ProfileResult["data"]["stale"] = [];
  const warnings: string[] = [];
  const extended = new Set(profile.window.extended_movements);

  const lifts = scoreLifts(profile, l2, lib, athlete, asOf);
  const liftMap = new Map(lifts.map((l) => [l.lift, l]));
  for (const l of lifts) if (l.stale && l.newestDate) stale.push({ kind: "lift", key: l.lift, newestDate: l.newestDate });

  // Usable ladder exposures for every movement first: prerequisites look across movements.
  const ladderEff = new Map<string, Effective[]>();
  for (const m of profile.movements) {
    totalExposures += m.exposures.length;
    if (l2.excludedMovements.has(m.slug)) {
      excluded.couldnt_use += m.exposures.length;
      continue;
    }
    if (!lib.ladders.has(m.slug)) continue;
    const eff = m.exposures.map((e) => effectiveLadderExposure(e, m.slug, overrides, l2, lib));
    for (const x of eff) if (x.reason) excluded[x.reason]++;
    ladderEff.set(m.slug, eff);
  }
  const usableOf = (slug: string) => (ladderEff.get(slug) ?? []).filter((x) => x.usable);

  const prereqStatus = (stepId: string, owner: string): Pick<Prerequisite, "status" | "note"> => {
    const target = difficulty(lib, owner, stepId) ?? Infinity;
    const all = [...ladderEff.values()].flat().filter((x) => x.usable);
    const ownUsable = usableOf(owner);
    const met = all.some((x) => x.performed === stepId) || ownUsable.some((x) => (difficulty(lib, owner, x.performed) ?? -1) >= target);
    if (met) return { status: "met", note: "Seen in your history (your log doesn't show how many unbroken yet)." };
    if (ownUsable.length >= C.MIN_USABLE_EXPOSURES) return { status: "not_met", note: "Not in your history yet." };
    return { status: "unknown", note: "Not enough results for this movement in your file." };
  };

  const movements: LadderMovementResult[] = [];
  const loaded: LoadedMovementResult[] = [];

  for (const m of profile.movements) {
    if (l2.excludedMovements.has(m.slug)) continue;
    const movement = lib.movements.get(m.slug);

    if (movement) {
      const ladder = lib.ladders.get(m.slug)!;
      const eff = ladderEff.get(m.slug)!;
      const usable = eff.filter((x) => x.usable);
      const cur = currentStep(lib, m.slug, usable);
      const readiness = cur ? difficulty(lib, m.slug, cur.id) : null;
      const rxLevel = difficulty(lib, m.slug, rxStep(lib, m.slug)) ?? C.RX_DIFFICULTY;
      // A gym-modified workout is a close variant, never RX evidence against the CrossFit standard (design §0).
      const rxDone = usable.filter((x) => !x.exposure.gym_modified && (difficulty(lib, m.slug, x.performed) ?? -1) >= rxLevel).length;
      const newestDate = newest(usable.map((x) => x.exposure.date));
      const newestAge = newestDate ? daysBetween(newestDate, asOf) : null;
      const isStale = newestAge !== null && newestAge > C.STALE_AFTER_DAYS;
      const weight = usable.reduce((s, x) => s + recencyWeight(x.exposure.date, asOf, C.HALF_LIFE_DAYS_SKILLS) * (x.exposure.gym_modified ? C.COMPARABILITY_GYM_MODIFIED : 1), 0);
      if (isStale && newestDate) stale.push({ kind: "movement", key: m.slug, newestDate });

      const track = ladder
        .map((s) => ({ id: s.id, name: s.name, difficulty: s.difficulty, isRx: s.isRx, beyondRx: s.beyondRx, seen: usable.filter((x) => x.performed === s.id).length }))
        .filter((s) => s.seen > 0 || !lib.steps.get(s.id)?.step.deprecated);
      const next = readiness === null ? [] : track.filter((s) => s.difficulty > readiness).slice(0, C.NEXT_MILESTONE_STEPS).map(({ id, name, difficulty: d }) => ({ id, name, difficulty: d }));
      const prerequisites: Prerequisite[] = [];
      if (readiness === null || readiness < rxLevel) {
        for (const p of movement.prerequisites) {
          const r = resolvePrerequisite(lib, m.slug, p.label);
          if (!r) continue;
          if (r.kind === "step") {
            const owner = lib.steps.get(r.stepId)!.movement;
            prerequisites.push({ label: p.label, target: p.target, evidence: p.evidence, checks: { kind: "step", stepId: r.stepId, stepName: lib.steps.get(r.stepId)!.step.name, movement: owner }, ...prereqStatus(r.stepId, owner) });
          } else {
            prerequisites.push({ label: p.label, target: p.target, evidence: p.evidence, checks: { kind: "lift", lift: r.lift }, status: "unknown", note: liftMap.has(r.lift) ? "Your lift is on file, but this target can't be checked automatically." : "No results for this lift in your file." });
          }
        }
      }
      movements.push({
        kind: "ladder",
        slug: m.slug,
        name: movement.name,
        tier: tierOf(readiness, usable.length, rxDone),
        readiness,
        currentStep: cur ? { id: cur.id, name: ladder.find((s) => s.id === cur.id)!.name } : null,
        currentBy: cur?.by ?? null,
        usable: usable.length,
        excluded: eff.length - usable.length,
        rxCount: rxDone,
        newestDate,
        stale: isStale,
        confidence: confidenceOf(usable.length, newestAge, weight, isStale),
        evidenceWeight: weight,
        ladder: track,
        nextMilestone: { steps: next, prerequisites },
        gymRxVariant: m.gym_rx_variant ?? null,
        extended: extended.has(m.slug),
      });
      continue;
    }

    // Loaded movement (lens B, lens C).
    const def = lib.loaded.get(m.slug)!;
    const points: { date: string; value: number; factor: number }[] = [];
    const lensCEntries: LensCEntry[] = [];
    let recomputed = 0;
    let heavy = 0;
    let rx = 0;
    let used = 0;
    const dates: string[] = [];
    for (const e of m.exposures) {
      const o = overrides[e.exposure_id];
      if (o === EXCLUDE) {
        excluded.left_out++;
        continue;
      }
      if (e.exclude_from_competency && o !== INCLUDE) {
        excluded[exclusionKind(e)]++;
        continue;
      }
      if (!e.load) {
        excluded.no_step++;
        continue;
      }
      used++;
      dates.push(e.date);
      if (e.scaling === "rx") rx++;
      const heavyWorkout = heavyRx(e.load, athlete.sex, def);
      if (heavyWorkout) heavy++;
      let pct = e.load.pct_common;
      if (pct === null && e.load.common_rx) pct = e.load.used / e.load.common_rx;
      const fallback = athlete.sex ? def.common_rx_lb?.[athlete.sex] : undefined;
      if (pct === null && fallback) {
        pct = toLb(e.load.used, e.load.unit) / fallback;
        recomputed++;
      }
      if (pct !== null) {
        const heavyFactor = heavyWorkout ? (e.scaling === "rx" ? C.HEAVY_RX_COMPLETED_WEIGHT : C.HEAVY_RX_SCALED_WEIGHT) : 1;
        points.push({ date: e.date, value: pct, factor: heavyFactor * (e.gym_modified ? C.COMPARABILITY_GYM_MODIFIED : 1) });
      }
      const c = lensC(e, m.slug, liftMap, l2);
      if (c) lensCEntries.push(c);
    }
    const lensB = decayedMedian(points, asOf, C.HALF_LIFE_DAYS_LOADED);
    const newestDate = newest(dates);
    const newestAge = newestDate ? daysBetween(newestDate, asOf) : null;
    const isStale = newestAge !== null && newestAge > C.STALE_AFTER_DAYS;
    if (isStale && newestDate) stale.push({ kind: "loaded", key: m.slug, newestDate });
    const weight = points.reduce((s, p) => s + recencyWeight(p.date, asOf, C.HALF_LIFE_DAYS_LOADED) * p.factor, 0);
    loaded.push({
      kind: "loaded",
      slug: m.slug,
      name: def.name,
      lensB,
      tier: lensB === null ? null : lensB >= C.LENS_B_RX_READY_FROM ? "rx_ready" : lensB >= C.LENS_B_CLOSE_FROM ? "close" : "building",
      usable: used,
      excluded: m.exposures.length - used,
      heavyRxCount: heavy,
      rxCount: rx,
      newestDate,
      stale: isStale,
      confidence: confidenceOf(points.length, newestAge, weight, isStale),
      recomputed,
      lensC: lensCEntries.sort((a, b) => (a.date < b.date ? 1 : -1)),
    });
  }

  if (!athlete.sex && loaded.some((l) => l.lensB === null && l.usable > 0)) {
    warnings.push("Add your sex on the review screen so loads can be compared with women's or men's RX.");
  }

  const benchmarks: BenchmarkResult[] = profile.benchmarks
    .map((b, i) => ({ b, i }))
    .filter(({ i }) => !l2.excludedBenchmarks.has(i))
    .map(({ b }) => ({
      name: b.slug ? lib.benchmarks.get(b.slug)?.name ?? b.name : b.name,
      slug: b.slug ?? null,
      date: b.date,
      score: b.score,
      scoreType: b.score_type,
      division: b.division,
      canonical: b.canonical ?? null,
      eligibleForNorms: b.division === "rx" && b.canonical !== false && Boolean(b.slug),
      format: b.format ?? null,
    }))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.name < b.name ? -1 : 1));

  const open: OpenResult[] = profile.open_history
    .map((o) => ({ openId: o.open_id, date: o.date, division: o.division, score: o.score, totalReps: o.total_reps, totalRepsSource: o.total_reps_source }))
    .sort((a, b) => (a.date < b.date ? 1 : -1));

  const usedCount = movements.reduce((s, m) => s + m.usable, 0) + loaded.reduce((s, m) => s + m.usable, 0);

  return {
    modelVersion: C.MODEL_VERSION,
    libraryVersion: lib.version,
    asOf,
    window: { start: profile.window.start, end: profile.window.end, extendedMovements: [...profile.window.extended_movements] },
    athlete,
    movements: movements.sort((a, b) => (a.name < b.name ? -1 : 1)),
    loaded: loaded.sort((a, b) => (a.name < b.name ? -1 : 1)),
    lifts,
    benchmarks,
    open,
    population: { percentiles: AWAITING, radar: AWAITING, overall: AWAITING, weakestLink: AWAITING },
    data: {
      exposures: { total: totalExposures, used: usedCount, excluded },
      couldntUse: l2.couldntUse,
      libraryMismatch: l2.libraryMismatch,
      stale,
      warnings,
    },
  };
}
