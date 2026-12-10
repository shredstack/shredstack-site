/** Inputs and outputs of the Half 1 scorer (phase-3-import-spec.md §8). */
import type { Layer2Result, CouldntUse } from "../semantic";

export type Sex = "female" | "male";
export type Units = "lb" | "kg";
export type Confidence = "high" | "medium" | "low";

/** Review answers, keyed by exposure_id: a ladder step id, "exclude" (leave it out) or "include" (count it anyway / use the export's guess). */
export type Overrides = Record<string, string>;
export const EXCLUDE = "exclude";
export const INCLUDE = "include";

/** What the athlete told the review screen (prefilled from the file). */
export interface AthleteAnswers {
  sex: Sex | null;
  age_group: string | null;
  bodyweight: number | null;
  units: Units;
}

/** Why an exposure didn't count. */
export type ExclusionReason = "left_out" | "pain" | "needs_review" | "couldnt_use" | "no_step";

export type MovementTier = "not_enough_evidence" | "not_started" | "building" | "close" | "rx_sometimes" | "rx_reliable" | "beyond_rx";
export type LoadTier = "building" | "close" | "rx_ready";
export type PrereqStatus = "met" | "not_met" | "unknown";

export interface LadderTrackStep {
  id: string;
  name: string;
  difficulty: number;
  isRx: boolean;
  beyondRx: boolean;
  /** Usable exposures performed at exactly this step. */
  seen: number;
}

export interface Prerequisite {
  label: string;
  target: string;
  evidence: string;
  /** The library step or lift the data can check it against. */
  checks: { kind: "step"; stepId: string; stepName: string; movement: string } | { kind: "lift"; lift: string };
  status: PrereqStatus;
  note: string;
}

export interface LadderMovementResult {
  kind: "ladder";
  slug: string;
  name: string;
  tier: MovementTier;
  /** Difficulty of the current level (RX = 100); null when there's no current level. */
  readiness: number | null;
  currentStep: { id: string; name: string } | null;
  /** How the current level was found (D10), or "self_report": the athlete told us (Phase 2c, scoring-model.md "Self-reported evidence"). */
  currentBy: "count" | "pr" | "self_report" | null;
  usable: number;
  excluded: number;
  rxCount: number;
  newestDate: string | null;
  stale: boolean;
  confidence: Confidence;
  /** Σ recency weight × comparability over usable exposures. */
  evidenceWeight: number;
  ladder: LadderTrackStep[];
  nextMilestone: { steps: { id: string; name: string; difficulty: number }[]; prerequisites: Prerequisite[] };
  gymRxVariant: string | null;
  extended: boolean;
}

export interface LensCEntry {
  exposureId: string;
  date: string;
  lift: string;
  usedLb: number;
  maxLb: number;
  maxKind: "tested_1rm" | "e1rm";
  /** used ÷ max */
  pctOfMax: number;
  maxSetReps: number | null;
  /** SEI verdict, only when the movement is the max lift and sets are ≤12 reps. */
  sei: null | {
    expectedPct: number;
    verdict: "above_expected" | "below_expected" | "as_expected";
    message: string;
  };
  underFatigue: boolean;
}

export interface LoadedMovementResult {
  kind: "loaded";
  slug: string;
  name: string;
  /** Decayed weighted median of pct_common; null without usable loads. */
  lensB: number | null;
  tier: LoadTier | null;
  usable: number;
  excluded: number;
  heavyRxCount: number;
  rxCount: number;
  newestDate: string | null;
  stale: boolean;
  confidence: Confidence;
  /** Loads whose common RX was recomputed from the library because sex is now known. */
  recomputed: number;
  lensC: LensCEntry[];
}

export interface LiftResult {
  lift: string;
  name: string;
  best: { reps: number; loadLb: number; date: string; source: string } | null;
  e1rmLb: number | null;
  /** The best tested 1RM (made, 1 rep), when there is one. */
  tested1rmLb: number | null;
  bodyweightRatio: number | null;
  newestDate: string | null;
  stale: boolean;
  history: { reps: number; loadLb: number; date: string; made: boolean; source: string }[];
}

export interface BenchmarkResult {
  name: string;
  slug: string | null;
  date: string;
  score: string;
  scoreType: string;
  division: string;
  canonical: boolean | null;
  /** Rx, canonical and a library benchmark: will be compared with published norms once Phase 2 lands. */
  eligibleForNorms: boolean;
  format: string | null;
}

export interface OpenResult {
  openId: string;
  date: string;
  division: string;
  score: string;
  totalReps: number | null;
  totalRepsSource: string;
}

export interface PopulationPlaceholder {
  status: "awaiting_reference_data";
}

export interface ProfileResult {
  modelVersion: string;
  libraryVersion: string;
  asOf: string;
  window: { start: string; end: string; extendedMovements: string[] };
  athlete: AthleteAnswers;
  movements: LadderMovementResult[];
  loaded: LoadedMovementResult[];
  lifts: LiftResult[];
  benchmarks: BenchmarkResult[];
  open: OpenResult[];
  population: {
    percentiles: PopulationPlaceholder;
    radar: PopulationPlaceholder;
    overall: PopulationPlaceholder;
    weakestLink: PopulationPlaceholder;
  };
  data: {
    exposures: { total: number; used: number; excluded: Record<ExclusionReason, number> };
    couldntUse: CouldntUse[];
    libraryMismatch: Layer2Result["libraryMismatch"];
    stale: { kind: "movement" | "loaded" | "lift"; key: string; newestDate: string }[];
    warnings: string[];
  };
}
