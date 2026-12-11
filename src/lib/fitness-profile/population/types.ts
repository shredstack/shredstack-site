/** Inputs and outputs of the population layer (Phase 2b). Design: docs/how-fit-are-you/scoring-model.md. */
import type { ReferenceTable } from "@/lib/reference-data/format";
import type { Level } from "@/lib/reference-data/lookup";
import type { MovementTier, ProfileResult } from "../score/types";
import type { DomainKey, MetricClass, TableId } from "./config";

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
  | "not_enough_evidence"; // gymnastics: Half 1 says not enough evidence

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
  /** Gymnastics (status estimate, D-043). */
  modelEstimate: { tier: MovementTier; band: readonly [number, number]; point: number } | null;
  /** z = Φ⁻¹(p/100), p clipped (status ok / estimate). */
  z: number | null;
  /** σ² terms in z² units (status ok / estimate). */
  variance: { base: number; e1rm: number; drift: number; total: number } | null;
  /** Map weight per domain (D-042, or the library's domains for gymnastics). */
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

export interface PopulationResult {
  status: "ok" | "loading";
  caveat: string;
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
