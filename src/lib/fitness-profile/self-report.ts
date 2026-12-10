/**
 * Scoring self-reported evidence (Phase 2c, docs/how-fit-are-you/scoring-model.md "Self-reported evidence").
 *
 * - Self-reported lifts and benchmarks become ordinary entries in an IN-MEMORY profile next to the imported
 *   ones, so the import contract doesn't change (D-028). A provenance map records which results they are.
 * - A self-reported gymnastics level becomes a LadderMovementResult with `currentBy: "self_report"`. Imported
 *   evidence beats it: it only fills a movement the import has no level for (D-046).
 * - `score()` (Half 1) is called unchanged; imported data scores exactly as before.
 *
 * Pure and deterministic: asOf is passed in, no I/O.
 */
import type { FitnessProfile } from "@/lib/contracts/fitness-profile.schema";
import { contractScoreType } from "./athlete/evidence";
import type { SelfReport, SelfReportLevel } from "./athlete/local";
import { difficulty, rxStep, type LibraryView } from "./library";
import { score } from "./score";
import * as C from "./score/config";
import { daysBetween } from "./score/decay";
import type { AthleteAnswers, LadderMovementResult, MovementTier, Overrides, ProfileResult } from "./score/types";

/** Which results on the page the athlete told us (for the "You told us" badge and the population layer). */
export interface Provenance {
  /** `${lift}|${reps}|${loadLb to 0.01}|${date}` of each self-reported set. */
  liftSets: Set<string>;
  /** `${slug}|${date}|${score}` of each self-reported benchmark result. */
  benchmarks: Set<string>;
  /** Movements whose level is self-reported. */
  movements: Set<string>;
  /** No imported profile: every result is self-reported (confidence is capped, scoring-model.md). */
  selfReportOnly: boolean;
}

export const liftSetKey = (lift: string, reps: number, loadLb: number, date: string) => `${lift}|${reps}|${loadLb.toFixed(2)}|${date}`;
export const benchmarkKey = (slug: string, date: string, score: string) => `${slug}|${date}|${score}`;

const toLb = (v: number, u: "lb" | "kg") => (u === "kg" ? v * C.LB_PER_KG : v);
const fromLb = (lb: number, u: "lb" | "kg") => (u === "kg" ? lb / C.LB_PER_KG : lb);
const monthDate = (month: string) => `${month}-01`;

/** An empty profile for a manual-only athlete: no lifts, benchmarks or movements of its own. */
function emptyProfile(lib: LibraryView, units: "lb" | "kg", window: { start: string; end: string }): FitnessProfile {
  return {
    schema: "shredstack.fitness-profile",
    schema_version: "1.0",
    generated_at: `${window.end}T00:00:00Z`,
    generator: { name: "shredstack-manual", version: "1", library_version: lib.version },
    window: { ...window, extended_movements: [] },
    athlete: { sex: null, age_group: null, bodyweight: null, units, gym_rx_profile: {} },
    lifts: [],
    benchmarks: [],
    movements: [],
    other_movements: [],
    open_history: [],
    gym_modifications: [],
    test_week: [],
    data_quality: { scores_total: 0, scores_missing_description: 0, movements_insufficient: [], warnings: [] },
    consent: { share_with_shredstack: false, contribute_to_community: false },
  };
}

/** The imported profile (if any) plus the self-reported lifts and benchmarks, in memory. */
export function combinedProfile(imported: FitnessProfile | null, sr: SelfReport | null, units: "lb" | "kg", lib: LibraryView, asOf: string): { profile: FitnessProfile; provenance: Provenance } {
  const months = [...(sr?.lifts ?? []), ...(sr?.benchmarks ?? []), ...(sr?.levels ?? [])].map((x) => monthDate(x.month)).sort();
  const base = imported ?? emptyProfile(lib, units, { start: months[0] ?? asOf, end: asOf });
  const profileUnits = base.athlete.units;
  const provenance: Provenance = { liftSets: new Set(), benchmarks: new Set(), movements: new Set(), selfReportOnly: imported === null };
  const lifts = [...base.lifts];
  for (const l of sr?.lifts ?? []) {
    if (!lib.lifts.has(l.lift)) continue;
    const lb = toLb(l.load, l.unit);
    const date = monthDate(l.month);
    // "Was this a max effort?" No → like a class strength-part set: a floor (D-062).
    lifts.push({ lift: l.lift, reps: l.reps, load: fromLb(lb, profileUnits), date, source: l.max_effort ? "lift_record" : "strength_part", made: true });
    provenance.liftSets.add(liftSetKey(l.lift, l.reps, toLb(fromLb(lb, profileUnits), profileUnits), date));
  }
  const benchmarks = [...base.benchmarks];
  for (const b of sr?.benchmarks ?? []) {
    const def = lib.benchmarks.get(b.slug);
    if (!def) continue;
    const date = monthDate(b.month);
    benchmarks.push({ name: def.name, slug: b.slug, date, score: b.score.trim(), score_type: contractScoreType(def.score_type), division: b.division, canonical: true });
    provenance.benchmarks.add(benchmarkKey(b.slug, date, b.score.trim()));
  }
  return { profile: { ...base, lifts, benchmarks }, provenance };
}

function selfReportTier(lib: LibraryView, slug: string, readiness: number, level: SelfReportLevel): MovementTier {
  const rxLevel = difficulty(lib, slug, rxStep(lib, slug)) ?? C.RX_DIFFICULTY;
  if (readiness > C.RX_DIFFICULTY) return "beyond_rx";
  if (readiness >= rxLevel) return level.rx_frequency === "most" ? "rx_reliable" : "rx_sometimes";
  if (readiness < C.TIER_BUILDING_FROM) return "not_started";
  if (readiness < C.TIER_CLOSE_FROM) return "building";
  return "close";
}

/** A self-reported level as a Half 1 movement result. Confidence: medium when recent, low when stale (capped, never high). */
export function selfReportedMovement(lib: LibraryView, level: SelfReportLevel, asOf: string): LadderMovementResult | null {
  const movement = lib.movements.get(level.slug);
  const ladder = lib.ladders.get(level.slug);
  const readiness = difficulty(lib, level.slug, level.step_id);
  if (!movement || !ladder || readiness === null) return null;
  const date = monthDate(level.month);
  const stale = daysBetween(date, asOf) > C.STALE_AFTER_DAYS;
  const track = ladder
    .map((s) => ({ id: s.id, name: s.name, difficulty: s.difficulty, isRx: s.isRx, beyondRx: s.beyondRx, seen: 0 }))
    .filter((s) => s.id === level.step_id || !lib.steps.get(s.id)?.step.deprecated);
  return {
    kind: "ladder",
    slug: level.slug,
    name: movement.name,
    tier: selfReportTier(lib, level.slug, readiness, level),
    readiness,
    currentStep: { id: level.step_id, name: ladder.find((s) => s.id === level.step_id)!.name },
    currentBy: "self_report",
    usable: 0,
    excluded: 0,
    rxCount: 0,
    newestDate: date,
    stale,
    confidence: stale ? "low" : "medium",
    evidenceWeight: 0,
    ladder: track,
    nextMilestone: { steps: track.filter((s) => s.difficulty > readiness).slice(0, C.NEXT_MILESTONE_STEPS).map(({ id, name, difficulty: d }) => ({ id, name, difficulty: d })), prerequisites: [] },
    gymRxVariant: null,
    extended: false,
  };
}

/**
 * Half 1 on the imported profile plus self-reports. With no self-reports, this is exactly
 * `score(imported, overrides, athlete, lib, asOf)`.
 */
export function scoreWithSelfReport(
  imported: { profile: FitnessProfile; overrides: Overrides } | null,
  sr: SelfReport | null,
  athlete: AthleteAnswers,
  lib: LibraryView,
  asOf: string
): { result: ProfileResult; provenance: Provenance } {
  const { profile, provenance } = combinedProfile(imported?.profile ?? null, sr, athlete.units, lib, asOf);
  const result = score(profile, imported?.overrides ?? {}, athlete, lib, asOf);
  const movements = [...result.movements];
  for (const level of sr?.levels ?? []) {
    const i = movements.findIndex((m) => m.slug === level.slug);
    // D-046: imported evidence beats a self-reported level; self-reports fill gaps.
    if (i >= 0 && movements[i].tier !== "not_enough_evidence") continue;
    const m = selfReportedMovement(lib, level, asOf);
    if (!m) continue;
    if (i >= 0) movements[i] = m;
    else movements.push(m);
    provenance.movements.add(level.slug);
  }
  movements.sort((a, b) => (a.name < b.name ? -1 : 1));
  return { result: { ...result, movements }, provenance };
}
