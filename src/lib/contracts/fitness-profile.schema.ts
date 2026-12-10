/**
 * shredstack.fitness-profile v1.0: the import contract between the ShredStack PushPress MCP
 * (export_fitness_profile) and ShredStack "How Fit Are You?" v2.
 *
 * Sources: fitness-profile-design-spec.md §9 (base shape) plus export-fitness-profile-mcp-spec.md
 * §2–§6 (load block, signals, exclude_from_competency, gym_modified, open_history tiebreaks,
 * gym_modifications, other_movements, data_quality, consent).
 *
 * Published as /schemas/fitness-profile-1.0.json (generated from this file). It's a contract: once
 * published, any change means a new schema version (1.1, 2.0), never an edit to 1.0.
 *
 * Every object is strict (unknown keys are rejected), which also enforces the privacy rule: there is
 * nowhere to put a name, email, gym, or PushPress id.
 */
import { z } from "zod";
import { LibraryVersionSchema, SlugSchema, StepIdSchema } from "../movement-library/schema";

export const FITNESS_PROFILE_SCHEMA = "shredstack.fitness-profile";
export const FITNESS_PROFILE_SCHEMA_VERSION = "1.0";

const IsoDate = z.iso.date();
const Text = z.string().trim().min(1);
const Confidence = z.enum(["high", "medium", "low"]);
const Division = z.enum(["rx", "scaled", "foundations"]);
const ScoreType = z.enum(["time", "reps", "rounds_reps", "load", "calories", "distance", "other"]);
const Units = z.enum(["lb", "kg"]);
const HashedWorkoutId = z
  .string()
  .regex(/^[a-f0-9]{12,64}$/, "must be a truncated sha256 hex digest (sha256(gym_salt + id)), never a raw PushPress id")
  .describe("sha256(gym_salt + workout id), truncated. Never a raw PushPress id.");
const Ratio = z.number().min(0);

export const GeneratorSchema = z.strictObject({
  name: Text.describe('e.g. "shredstack-pushpress-mcp"'),
  version: Text,
  library_version: LibraryVersionSchema.describe("The movement-library bundle version used, e.g. 2026.12."),
});

export const WindowSchema = z.strictObject({
  start: IsoDate,
  end: IsoDate,
  extended_movements: z.array(SlugSchema).describe("Movements re-scanned to 24 months because they had <3 exposures."),
});

export const AthleteSchema = z.strictObject({
  sex: z.enum(["female", "male"]).nullable().describe("Only if known; never inferred from loads."),
  age_group: z.string().nullable(),
  bodyweight: z.number().positive().nullable(),
  units: Units,
  gym_rx_profile: z.record(z.string(), z.string()).describe('Known gym-specific standards, e.g. { "hspu": "deficit-sometimes" }.'),
  games_athlete_id: z.string().regex(/^\d+$/).nullable().optional().describe("Passed through; ShredStack fetches Games data."),
});

export const LiftEntrySchema = z.strictObject({
  lift: SlugSchema.describe("A lift slug from the movement library (tables.lifts)."),
  reps: z.int().min(1).max(10),
  load: z.number().min(0),
  date: IsoDate,
  source: z.enum(["lift_record", "strength_part", "test_week"]),
  made: z.boolean().describe("false = a missed attempt (0-rep set); exported only for the most recent session."),
});

export const BenchmarkEntrySchema = z.strictObject({
  name: Text.describe('Display name, e.g. "Fran" or "row_2000m".'),
  slug: SlugSchema.optional().describe("The library benchmark slug (tables.benchmarks) when matched."),
  date: IsoDate,
  score: Text,
  score_type: ScoreType,
  division: Division,
  comment: z.string().nullable().optional(),
  variant_notes: z.array(z.string()).optional(),
  canonical: z.boolean().optional().describe("false when the description differs from the canonical version (not compared to norms)."),
  format: z.enum(["single", "interval"]).optional().describe("Monostructural: a single piece, or the first interval of a set."),
});

export const LoadBlockSchema = z.strictObject({
  used: z.number().min(0),
  unit: Units,
  prescribed_rx: z.number().positive().nullable().describe("For this athlete's sex; null if sex is unknown or the RX is a rule."),
  prescribed_rx_rule: z.enum(["bodyweight"]).nullable().optional(),
  common_rx: z.number().positive().nullable(),
  common_rx_source: z.enum(["gym", "default"]).nullable(),
  pct_prescribed: Ratio.nullable(),
  pct_common: Ratio.nullable(),
  heavy_rx: z.boolean().describe("prescribed_rx > 1.2 × common_rx"),
  related_lift: SlugSchema.nullable().describe("Lift slug for lens C (ShredStack computes % of 1RM)."),
  sets: z.array(z.int().min(0)).nullable().describe("Reps per set, if known."),
  under_fatigue: z.boolean().describe("Inside a metcon (true) vs a strength part (false)."),
});

export const ExposureSchema = z.strictObject({
  exposure_id: Text.describe("Stable id; review items refer to it."),
  date: IsoDate,
  workout_id: HashedWorkoutId,
  workout_excerpt: z.string(),
  division: Division,
  prescribed_step: StepIdSchema.nullable().describe("The RX step or the stated variant; null for loaded movements."),
  performed_step: StepIdSchema.nullable().describe("null when unknown or for loaded movements."),
  scaling: z
    .enum(["rx", "step_substituted", "load_scaled", "reps_scaled", "probably_rx", "unknown"])
    .describe("What was done relative to the prescription (the MCP spec's load_status)."),
  reps: z.int().min(0).nullable().describe("Total reps of this movement completed, when computable."),
  volume_ratio: Ratio.nullable().optional().describe("reps_scaled: fraction of prescribed volume, when computable."),
  load: LoadBlockSchema.optional().describe("Loaded movements only."),
  confidence: Confidence,
  evidence: z.string().describe('What justified the classification, e.g. "comment: \'box pike HSPU\'".'),
  needs_review: z.boolean(),
  pr_signal: z.boolean(),
  struggle_signal: z.boolean(),
  pain_signal: z.boolean(),
  exclude_from_competency: z.boolean().describe("true when pain_signal (or otherwise unsafe to count)."),
  gym_modified: z.boolean().describe("The gym changed the programmed workout; treated as a close variant."),
});

export const MovementSummarySchema = z.strictObject({
  exposures: z.int().min(0),
  rx_count: z.int().min(0),
  last_rx: IsoDate.nullable(),
  highest_step_seen: StepIdSchema.nullable(),
  current_step_candidate: StepIdSchema.nullable().optional().describe("Highest step with ≥2 decayed exposures (ShredStack's rule)."),
  load_lens_b_median: Ratio.nullable().optional().describe("Loaded movements: decayed median of pct_common."),
  heavy_rx_count: z.int().min(0).optional(),
});

export const MovementEntrySchema = z.strictObject({
  slug: SlugSchema.describe("A library movement slug or a loaded-movement slug."),
  gym_rx_variant: z.string().nullable().optional().describe('e.g. "deficit-hspu" when the gym\'s RX differs.'),
  exposures: z.array(ExposureSchema),
  summary: MovementSummarySchema,
});

export const OtherMovementSchema = z.strictObject({
  name: Text.describe("Raw movement name as written; ShredStack logs these to grow the library."),
  exposures: z.int().min(1),
  last_seen: IsoDate.nullable(),
});

export const OpenHistoryEntrySchema = z.strictObject({
  open_id: z.string().regex(/^\d{2}\.\d$/, 'must look like "25.2"'),
  date: IsoDate,
  division: Division,
  score: Text,
  score_type: ScoreType,
  comment: z.string().nullable(),
  total_reps: z.int().min(0).nullable(),
  total_reps_source: z.enum(["comment", "score", "unknown"]),
  match: z.enum(["title", "description", "title+description"]),
  tiebreaks: z.array(z.string().regex(/^\d{1,3}:\d{2}$/, 'must look like "2:23"')),
});

export const GymModificationSchema = z.strictObject({
  date: IsoDate,
  workout_id: HashedWorkoutId,
  note: Text,
  movements: z.array(z.string()),
});

export const TestWeekEntrySchema = z.strictObject({
  test: z.int().min(1).max(5).describe('"How Fit Are You?" test number (1–5).'),
  date: IsoDate,
  score: Text,
  division: Division.nullable().optional(),
  comment: z.string().nullable().optional(),
});

export const DataQualitySchema = z.strictObject({
  scores_total: z.int().min(0),
  scores_missing_description: z.int().min(0),
  movements_insufficient: z.array(SlugSchema),
  warnings: z.array(z.string()),
});

export const ConsentSchema = z.strictObject({
  share_with_shredstack: z.boolean(),
  contribute_to_community: z.boolean().describe("Defaults to false; only the user turns it on."),
});

export const FitnessProfileSchema = z
  .strictObject({
    schema: z.literal(FITNESS_PROFILE_SCHEMA),
    schema_version: z.literal(FITNESS_PROFILE_SCHEMA_VERSION),
    generated_at: z.iso.datetime(),
    generator: GeneratorSchema,
    window: WindowSchema,
    athlete: AthleteSchema,
    lifts: z.array(LiftEntrySchema),
    benchmarks: z.array(BenchmarkEntrySchema),
    movements: z.array(MovementEntrySchema),
    other_movements: z.array(OtherMovementSchema),
    open_history: z.array(OpenHistoryEntrySchema),
    gym_modifications: z.array(GymModificationSchema),
    test_week: z.array(TestWeekEntrySchema),
    data_quality: DataQualitySchema,
    consent: ConsentSchema,
  })
  .describe("ShredStack fitness profile import file (schema shredstack.fitness-profile v1.0).");

export type FitnessProfile = z.infer<typeof FitnessProfileSchema>;
export type FitnessProfileExposure = z.infer<typeof ExposureSchema>;
export type FitnessProfileLoadBlock = z.infer<typeof LoadBlockSchema>;
