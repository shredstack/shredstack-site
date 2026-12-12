/** Inputs and outputs of the population layer (Phase 2b). Design: docs/how-fit-are-you/scoring-model.md. */
import type { ReferenceTable } from "@/lib/reference-data/format";
import type { Level } from "@/lib/reference-data/lookup";
import type { MovementTier, ProfileResult } from "../score/types";
import type { MicroTestId } from "../athlete/local";
import type { DomainKey, EveryoneBand, EveryoneMeasureKey, MetricClass, SkillKey, TableId, Vo2RunSlug } from "./config";

export type { DomainKey };

/** What the page knows about each reference table. A table missing from the map counts as loading. */
export type TableState = { status: "ok"; table: ReferenceTable } | { status: "loading" } | { status: "failed" };
/**
 * The community table (D-105) is keyed by COMMUNITY_TABLE_ID in the same map. Unlike a reference table, a
 * missing entry or "none" (no table built yet) means community data doesn't exist: results score exactly as
 * they did before community percentiles.
 */
export type CommunityState = TableState | { status: "none" };
export type ReferenceTables = Partial<Record<string, TableState | CommunityState>>;

/** Why a result isn't compared with a population. */
export type ItemReason =
  | "no_reference" // no table covers this lift or benchmark yet (D-044)
  | "needs_sex" // sex picks the comparison group
  | "singles_only" // snatch / C&J without a made single (D-049)
  | "no_short_set" // no made set of ≤ 5 reps, so no e1RM
  | "scaled" // Scaled is never compared with Rx
  | "modified" // not the workout as written (canonical: false)
  | "interval" // an interval piece, history only
  | "unreadable" // the score couldn't be read as a time or rep count
  | "no_slug" // not matched to a library benchmark
  | "not_enough_evidence"; // a movement: Half 1 says not enough evidence

export type ItemStatus = "ok" | "estimate" | "loading" | "load_failed" | "not_eligible";

export interface Comparison {
  percentile: number;
  n: number;
  level: Level;
  /** The row's age label and bodyweight band: who the athlete is compared with. */
  ageGroup: string;
  bwBand: string | null;
  clamped: "below_range" | "above_range" | null;
  source_id: string;
  table_id: string;
  version: string;
  populationLabel: string;
  /** "women 35–39, 140–149 lb · CrossFit Games athletes (2015 profiles) · n = 790" */
  comparedWith: string;
  /** Plain words when the match is coarser than the athlete's own group, or what adding would improve. */
  matchNotes: string[];
  /** "52nd percentile", "Top 1%", "At least the 40th percentile"… */
  headline: string;
  /** Community only (D-103, D-106): an early read (n from EARLY_MIN_N to MIN_N − 1). Shown, never in a domain. Absent otherwise. */
  early?: true;
}

export interface ContextLine {
  table_id: string;
  status: "ok" | "loading" | "load_failed" | "no_reference";
  comparison: Comparison | null;
  /** "Among raw powerlifters, not CrossFitters: 12th percentile" */
  text: string;
}

export interface PopulationItem {
  /** "lift:back-squat", "benchmark:fran", "movement:pull-up", "benchmark-name:Open 24.1" */
  id: string;
  kind: "lift" | "benchmark" | "movement";
  key: string;
  name: string;
  metricClass: MetricClass | "model_estimate" | null;
  status: ItemStatus;
  reason: ItemReason | null;
  /** The copy shown for any status other than ok / estimate. */
  message: string | null;
  /** The value looked up: lb for lifts, seconds or reps for benchmarks. */
  value: number | null;
  valueText: string | null;
  reps: number | null;
  date: string | null;
  /** D-049: an e1RM from a class strength-part set of more than 1 rep: a floor, shown as "at least". */
  lowerBound: boolean;
  /** Primary-table lookup (status ok). */
  comparison: Comparison | null;
  /** The primary table failed and this came from the fallback (D-047). */
  fallbackFrom: string | null;
  context: ContextLine[];
  /** Movement ladders (status estimate, D-043). */
  modelEstimate: { tier: MovementTier; band: readonly [number, number]; point: number } | null;
  /** z = Φ⁻¹(p/100), p clipped (status ok / estimate). */
  z: number | null;
  /** σ² terms in z² units (status ok / estimate). */
  variance: { base: number; e1rm: number; drift: number; total: number } | null;
  /** Map weight per domain (D-042, or the library's domains for a movement). */
  weights: Partial<Record<DomainKey, number>>;
  /** Precision per domain after every multiplier and the model-estimate cap; empty unless the item feeds domains. */
  precision: Partial<Record<DomainKey, number>>;
  /** Badge for the card. */
  badge: "reference" | "community" | "estimate" | "history";
  /** Excluded results of the same benchmark (Scaled, modified…), for the history list. */
  excludedResults: { date: string; score: string; reason: ItemReason }[];
}

export type Confidence = "high" | "medium" | "low";

export interface DomainScore {
  key: DomainKey;
  label: string;
  group: "skills" | "energy";
  /** Posterior mean and variance in z units (D-048). */
  theta: number;
  variance: number;
  sd: number;
  percentile: number;
  /** 68% likely range, 100·Φ(θ ± √V). */
  range: readonly [number, number];
  confidence: Confidence;
  /** Fed only by gymnastics model estimates (always low confidence; never "most room to grow"). */
  modelOnly: boolean;
  /** Σ item precision (without the prior). */
  precision: number;
  contributors: { itemId: string; name: string; precision: number; share: number; percentile: number; modelEstimate: boolean }[];
}

export type OverallResult =
  | { status: "ok"; low: number; high: number; domains: DomainKey[]; text: string }
  | { status: "not_enough_data"; text: string; suggestions: string[] };

export type RoomToGrowResult =
  | {
      status: "stands_out";
      domain: DomainKey;
      label: string;
      percentile: number;
      /** The domain's lowest-percentile result carrying ≥ NAMED_RESULT_MIN_SHARE of its precision. */
      namedItemId: string | null;
      heading: string;
      text: string;
    }
  | { status: "close_together"; domain: DomainKey; label: string; percentile: number; heading: string; text: string }
  | { status: "not_enough_data"; heading: string; text: string };

// ── Among everyone your age (Phase 5 PR A, D-172, D-173) ─────────────────────────────────────

/**
 * Why the cardio card has (or hasn't) a comparison. `needs_age` (D-177) isn't in the plan's list: a comparison
 * needs a decade, so with no age it asks for one instead of inventing an all-ages row.
 */
export type EveryoneStatus = "ok" | "needs_sex" | "needs_age" | "under_18" | "no_run" | "loading" | "load_failed";

export interface EveryoneRun {
  slug: Vo2RunSlug;
  name: string;
  date: string;
  seconds: number;
  /** "24:40" */
  valueText: string;
  /** The athlete typed it in (Phase 2c provenance): "You told us". */
  selfReported: boolean;
}

export interface EveryoneComparison {
  table_id: string;
  version: string;
  source_id: string;
  populationLabel: string;
  /** The Mandsager row: "30-39", "80+"… */
  row: string;
  /** Table 2 gives no n per cell: the whole study (D-175). */
  n: number;
  /** "women 30–39 · Adults referred … · n = 122,007 (whole study)" */
  comparedWith: string;
  /** The point estimate's percentile, and whether it's beyond the published 25th–97.7th. */
  percentile: number;
  clamped: "below_range" | "above_range" | null;
  /**
   * Both ends of the band (D-172): inside the published range, rounded outward to EVERYONE_ROUND_TO; beyond it,
   * the outer cut point with `lowEnd` / `highEnd` saying which side.
   */
  range: { low: number; high: number; lowEnd: "below_range" | "above_range" | null; highEnd: "below_range" | "above_range" | null };
  band: EveryoneBand;
  /** "Well above typical" */
  label: string;
}

export interface EveryoneCardio {
  status: EveryoneStatus;
  /** Copy for any status other than ok. */
  message: string | null;
  run: EveryoneRun | null;
  /** Estimated VO2max (mL/kg/min) and its band, rounded to 0.1. Model estimate (D-172). */
  vo2max: { point: number; low: number; high: number } | null;
  /** The same in METs (÷ ML_KG_MIN_PER_MET), the unit the table is in. */
  mets: { point: number; low: number; high: number } | null;
  comparison: EveryoneComparison | null;
  /** "Cardio fitness: well above typical" (status ok). */
  headline: string | null;
  /** "Estimated VO2max about 33–43 mL/kg/min, from your 5 km (24:40)." */
  estimateText: string | null;
  /** "About the 50th–95th percentile of women 30–39 in this group." */
  rangeText: string | null;
  /** Age-row and mile notes. */
  notes: string[];
  /** The skill's input to the overall among everyone (status ok): z and its error variance (D-203). */
  skill: EveryoneSkillInput | null;
}

/** One skill's evidence for the overall among everyone (D-203): z on its reference, with every error in σ². */
export interface EveryoneSkillInput {
  skill: SkillKey;
  z: number;
  /** σ² terms in z² units: the test or conversion error, and drift since the result's month. */
  variance: { base: number; conversion: number; drift: number; total: number };
  /** source quality × match × provenance (tested now, told us, logged). */
  multiplier: number;
  precision: number;
}

/** Why a micro-test card has (or hasn't) a comparison. */
export type EveryoneMeasureStatus = "ok" | "needs_sex" | "needs_age" | "under_18" | "loading" | "load_failed";

/** A micro-test compared with a published or survey table (Phase 5 PR C, D-201). */
export interface EveryoneMeasure {
  key: EveryoneMeasureKey;
  test: MicroTestId;
  skill: SkillKey;
  /** "Grip strength (both hands)" */
  name: string;
  status: EveryoneMeasureStatus;
  message: string | null;
  /** "62.4 kg", "12 push-ups", "4 cm past your toes" */
  valueText: string;
  month: string;
  comparison: {
    table_id: string;
    version: string;
    source_id: string;
    populationLabel: string;
    row: string;
    n: number;
    comparedWith: string;
    percentile: number;
    clamped: "below_range" | "above_range" | null;
    band: EveryoneBand;
    label: string;
  } | null;
  /** "Strength (grip): above typical" */
  headline: string | null;
  /** "About the 60th percentile of women 30–39 in this group." */
  rangeText: string | null;
  notes: string[];
  skillInput: EveryoneSkillInput | null;
}

/** A threshold test (D-204): a category from a mortality study, never a percentile and never in the overall. */
export interface EveryoneThreshold {
  test: Extract<MicroTestId, "sitting_rising" | "one_leg_stand">;
  skill: SkillKey;
  name: string;
  valueText: string;
  month: string;
  /** "8–10", "Held", … */
  category: string;
  headline: string;
  text: string;
  /** The study's ages, and whether the athlete is in them (else the result is a reference point). */
  inStudyAges: boolean | null;
  source_id: string;
}

export type EveryoneOverall =
  | { status: "ok"; low: number; high: number; band: EveryoneBand; label: string; skills: SkillKey[]; text: string; detail: string }
  | { status: "not_enough_data"; skills: SkillKey[]; text: string };

/** The "Among everyone your age" section. Never feeds a CrossFitter domain, the CrossFitter overall or "most room to grow" (D-172). */
export interface EveryoneResult {
  cardio: EveryoneCardio;
  /** Phase 5 PR C: micro-tests with a percentile, in EVERYONE_MEASURES order; only those the athlete has done. */
  measures: EveryoneMeasure[];
  /** Phase 5 PR C: threshold tests the athlete has done. */
  thresholds: EveryoneThreshold[];
  /** Phase 5 PR C: the overall among everyone (D-203). */
  overall: EveryoneOverall;
}

export interface PopulationResult {
  status: "ok" | "loading";
  caveat: string;
  /** Phase 5 PR A: "Among everyone your age". Its own loading state; it never changes a domain, the overall or "most room to grow". */
  everyone: EveryoneResult;
  items: PopulationItem[];
  /** null: no items feed the domain ("No data yet"). Present only when status is ok. */
  domains: Record<DomainKey, DomainScore | null> | null;
  overall: OverallResult | null;
  roomToGrow: RoomToGrowResult | null;
  /** Skill domains to add data for, with the copy ("Add data to see …"). */
  addData: { domains: DomainKey[]; text: string } | null;
  /** Reference tables actually used (from lookups), and tables that didn't load. */
  tables: { used: { table_id: string; version: string; source_id: string }[]; failed: string[]; pending: string[] };
}

/** Half 1's result with the population layer filled in (scoreProfile). */
export type ScoredProfile = Omit<ProfileResult, "population"> & { population: PopulationResult };

export type { TableId };
