/**
 * Zod schemas for the ShredStack Movement Library (docs: docs/how-fit-are-you/movement-library.md).
 * These are the single source of truth: the TypeScript types below are
 * inferred from them, and the published JSON Schema (public/schemas/movement-library-<version>.json)
 * is generated from them by build.ts, so the two can't drift.
 *
 * Shape rules live here (types, formats, required fields). Rules that span files (unique step IDs,
 * one RX step, increasing difficulty, alias conflicts, source IDs) live in validate.ts.
 */
import { z } from "zod";

// ── Shared enums and formats ─────────────────────────────────────────────────────────────────

export const SKILL_DOMAINS = [
  "cardio_endurance",
  "stamina",
  "strength",
  "flexibility",
  "power",
  "speed",
  "coordination",
  "agility",
  "balance",
  "accuracy",
] as const;
export const SkillDomainSchema = z.enum(SKILL_DOMAINS).describe("One of CrossFit's 10 general physical skills.");
export type SkillDomain = z.infer<typeof SkillDomainSchema>;

export const MOVEMENT_CATEGORIES = [
  "pull",
  "push-inverted",
  "core",
  "jump-rope",
  "climb",
  "squat-unilateral",
  "push",
  "plyometric",
  "hold",
  "full-body",
] as const;
export const MovementCategorySchema = z.enum(MOVEMENT_CATEGORIES);
export type MovementCategory = z.infer<typeof MovementCategorySchema>;

export const ASSISTANCE_LEVELS = ["light", "medium", "heavy", "xheavy"] as const;
export const AssistanceSchema = z.enum(ASSISTANCE_LEVELS);
export type Assistance = z.infer<typeof AssistanceSchema>;

export const SlugSchema = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "must be kebab-case (lowercase letters, digits and hyphens)");
export const PrefixSchema = z.string().regex(/^[a-z0-9]+$/, "must be lowercase letters and digits only");
export const StepIdSchema = z
  .string()
  .regex(/^[a-z0-9]+\.[a-z0-9]+(?:-[a-z0-9]+)*$/, 'must look like "<movement-prefix>.<step>", e.g. "pu.band-heavy"');
export const SourceIdSchema = SlugSchema.describe("An id from tables/sources.yaml.");
export const LibraryVersionSchema = z
  .string()
  .regex(/^\d{4}\.(0[1-9]|1[0-2])(?:\.\d+)?$/, 'must look like "YYYY.MM" or "YYYY.MM.patch"');
const Text = z.string().trim().min(1, "can't be empty");
const IsoDate = z.iso.date();
const Difficulty = z
  .number()
  .min(0)
  .max(140)
  .describe("0–140, RX = 100. Ladder ORDER is sourced; the numbers are ShredStack judgment.");

// ── Movement (§4.1) ──────────────────────────────────────────────────────────────────────────

export const LadderStepSchema = z
  .strictObject({
    id: StepIdSchema.describe("Permanent. Never rename or reuse; retire with deprecated + replaced_by."),
    name: Text,
    difficulty: Difficulty,
    is_rx: z.boolean(),
    beyond_rx: z.boolean().optional(),
    variant_of: StepIdSchema.optional().describe(
      "An alternative standard at the same level as the named step (e.g. bar-facing burpee). It may share that step's difficulty."
    ),
    aliases: z.array(Text).describe('Phrases that map to THIS step ("box mu", "toe assisted mu").'),
    ambiguous_with: z
      .array(StepIdSchema)
      .optional()
      .describe("Step ids to offer together when a phrase is ambiguous. Must be listed on both steps."),
    open_division_equivalent: z.enum(["rx", "scaled", "foundations"]).optional(),
    cue: Text.optional().describe("One coaching cue for this step (page copy)."),
    deprecated: z.boolean().optional(),
    replaced_by: StepIdSchema.optional(),
  })
  .describe("One rung on a movement's scaling ladder.");
export type LadderStep = z.infer<typeof LadderStepSchema>;

export const LadderRefSchema = z
  .strictObject({
    ref: StepIdSchema.describe("A step owned by another movement's ladder, reused here by id."),
    difficulty: Difficulty.describe("Difficulty of the referenced step on THIS ladder."),
  })
  .describe("A step shared with another movement (e.g. strict HSPU reuses the HSPU progressions).");
export type LadderRef = z.infer<typeof LadderRefSchema>;

export const LadderEntrySchema = z.union([LadderStepSchema, LadderRefSchema]);
export type LadderEntry = z.infer<typeof LadderEntrySchema>;
export const isRef = (entry: LadderEntry): entry is LadderRef => "ref" in entry;

export const PrerequisiteSchema = z.strictObject({
  label: Text,
  target: Text,
  evidence: z.enum(["guideline", "coach-consensus", "research"]),
  source_id: SourceIdSchema,
});
export type Prerequisite = z.infer<typeof PrerequisiteSchema>;

export const DrillSchema = z.strictObject({
  name: Text,
  note: Text.optional(),
  source_id: SourceIdSchema.optional(),
});
export type Drill = z.infer<typeof DrillSchema>;

export const OpenFrequencySchema = z.strictObject({
  appearances: z.int().min(0),
  of_opens: z.int().min(1),
  through_year: z.int().min(2011),
  source_id: SourceIdSchema,
});

export const MovementSchema = z
  .strictObject({
    slug: SlugSchema.describe("Permanent."),
    prefix: PrefixSchema.describe('Step-id prefix for this movement\'s own steps, e.g. "pu".'),
    name: Text,
    aliases: z.array(Text).describe('Full names people write ("toes to bar", "toes-to-bars").'),
    abbreviations: z.array(Text).describe('"t2b", "ttb".'),
    category: MovementCategorySchema,
    domains: z.partialRecord(SkillDomainSchema, z.number().min(0).max(1)).describe("Weights 0–1 that sum to about 1."),
    rx: z.strictObject({
      step_id: StepIdSchema.describe("The ladder step that is RX (CrossFit default standard)."),
      standard: Text.describe("Plain-language movement standard."),
      notes: Text.optional(),
    }),
    ladder: z.array(LadderEntrySchema).min(1).describe("Ordered easiest → hardest; may include beyond-RX steps."),
    prerequisites: z.array(PrerequisiteSchema),
    open_frequency: OpenFrequencySchema.optional(),
    drills: z.array(DrillSchema).optional(),
    sources: z.array(SourceIdSchema).min(1),
    status: z.enum(["published", "draft"]),
  })
  .describe("A gymnastics / bodyweight movement with a scaling ladder.");
export type Movement = z.infer<typeof MovementSchema>;

// ── Tables (§4.2, §4.4, §7, §8) ──────────────────────────────────────────────────────────────

export const SourceSchema = z.strictObject({
  id: SourceIdSchema,
  title: Text,
  publisher: Text,
  url: z.url({ protocol: /^https$/ }),
  accessed: IsoDate,
});
export type Source = z.infer<typeof SourceSchema>;

export const AbbreviationSchema = z
  .strictObject({
    abbr: Text,
    expands_to: Text,
    movement_slug: SlugSchema.optional().describe("A library movement."),
    step_id: StepIdSchema.optional().describe("A specific ladder step, when the abbreviation names one (e.g. jmu)."),
    loaded_slug: SlugSchema.optional().describe("A loaded movement from loaded_movements."),
    lift_slug: SlugSchema.optional().describe("A lift from lifts."),
  })
  .describe("At most one target; an abbreviation with no target is kept for expansion only (e.g. su).");
export type Abbreviation = z.infer<typeof AbbreviationSchema>;

export const BandWordSchema = z.strictObject({
  word: Text,
  kind: z.enum(["color", "size"]),
  assistance: AssistanceSchema,
  note: Text.optional(),
});

const StepIds = z.array(StepIdSchema);
export const BandStepMapSchema = z.strictObject({
  movement_slug: SlugSchema,
  light: StepIds,
  medium: StepIds,
  heavy: StepIds,
  xheavy: StepIds,
  unspecified: StepIds.describe('"banded" with no size or color: offer these steps for review.'),
});

export const BandsTableSchema = z.strictObject({
  note: Text,
  source_ids: z.array(SourceIdSchema),
  words: z.array(BandWordSchema),
  step_map: z.array(BandStepMapSchema),
});
export type BandsTable = z.infer<typeof BandsTableSchema>;

const BySex = z.strictObject({ female: z.number().positive(), male: z.number().positive() });

export const LoadedMovementSchema = z.strictObject({
  slug: SlugSchema,
  name: Text,
  aliases: z.array(Text),
  implement: z.enum(["barbell", "dumbbell", "kettlebell", "medicine-ball"]),
  common_rx_lb: BySex.optional().describe("Fallback common RX load. The MCP prefers the gym's own programming mode."),
  target_ft: BySex.optional(),
  related_lift: SlugSchema.nullable().optional().describe("Lift slug for lens C (% of 1RM); null when none applies."),
  rx_rules: z.array(z.enum(["bodyweight"])).optional().describe("Workouts sometimes prescribe a load by rule."),
  notes: Text.optional(),
  source_id: SourceIdSchema,
});
export type LoadedMovement = z.infer<typeof LoadedMovementSchema>;

export const BASIC_MODALITIES = ["cardio", "gymnastics", "weightlifting"] as const;
export const BASIC_MEASURES = ["reps", "distance", "calories", "time"] as const;

export const BasicMovementSchema = z
  .strictObject({
    slug: SlugSchema.describe("Permanent. Matches the plain slugs the benchmark catalog already uses (run, air-squat)."),
    name: Text,
    aliases: z.array(Text).describe("Phrases that name this movement when a workout prescribes it."),
    modality: z.enum(BASIC_MODALITIES).describe("CrossFit's three modalities, as the PushPress MCP tags them (cardio = monostructural)."),
    measures: z.array(z.enum(BASIC_MEASURES)).min(1).describe("How a workout measures it: the totals an export may report."),
    domains: z.partialRecord(SkillDomainSchema, z.number().min(0).max(1)).describe("Weights 0–1 that sum to about 1. ShredStack judgment."),
    related_step: StepIdSchema.optional().describe(
      "A ladder step this movement also appears as (a ring row on the pull-up ladder). Prescribed on its own, it isn't evidence for that ladder (D-152)."
    ),
    notes: Text.optional(),
    source_id: SourceIdSchema,
  })
  .describe("A movement ShredStack recognizes and counts but doesn't score on a ladder or by load (library 2027.02, D-151).");
export type BasicMovement = z.infer<typeof BasicMovementSchema>;

export const LiftSchema = z.strictObject({
  slug: SlugSchema,
  name: Text,
  aliases: z.array(Text),
  family: z.enum(["squat", "hinge", "press", "jerk", "clean", "snatch", "clean-and-jerk", "squat-to-press"]),
});
export type Lift = z.infer<typeof LiftSchema>;

export const BenchmarkMovementSchema = z.strictObject({
  movement: SlugSchema.describe("A library movement, loaded movement or plain movement slug (e.g. air-squat, run)."),
  reps: z.int().positive().optional(),
  distance_m: z.number().positive().optional(),
  calories: z.int().positive().optional(),
  load_lb: z.strictObject({ female: z.number().positive().optional(), male: z.number().positive() }).optional(),
  height_in: BySex.optional(),
  target_ft: BySex.optional(),
  note: Text.optional(),
});

export const BenchmarkSchema = z.strictObject({
  slug: SlugSchema,
  name: Text,
  aliases: z.array(Text),
  kind: z.enum(["girl", "hero", "classic", "test-week", "monostructural"]),
  format: z.enum(["for-time", "amrap", "max-load", "max-reps", "intervals"]),
  score_type: z.enum(["time", "reps", "rounds_reps", "load", "calories", "distance", "product"]),
  rep_scheme: z.array(z.int().positive()).optional().describe("e.g. [21, 15, 9] applied to every movement."),
  rounds: z.int().positive().optional(),
  duration_s: z.int().positive().optional().describe("AMRAP / interval length, or a time cap."),
  movements: z.array(BenchmarkMovementSchema).min(1),
  notes: Text.optional(),
  source_id: SourceIdSchema,
});
export type Benchmark = z.infer<typeof BenchmarkSchema>;

const Phrases = z.array(Text);
export const SignalsTableSchema = z
  .strictObject({
    note: Text,
    pr: Phrases,
    struggle: Phrases,
    pain: Phrases,
  })
  .describe(
    "Phrases in normalized form (see bundle.normalization). A phrase matches whole words; a trailing * matches any word starting with it."
  );
export type SignalsTable = z.infer<typeof SignalsTableSchema>;

// ── File shapes (what each YAML file holds) ──────────────────────────────────────────────────

export const TableFileSchemas = {
  abbreviations: z.array(AbbreviationSchema),
  bands: BandsTableSchema,
  "loaded-movements": z.array(LoadedMovementSchema),
  "basic-movements": z.array(BasicMovementSchema),
  lifts: z.array(LiftSchema),
  benchmarks: z.array(BenchmarkSchema),
  signals: SignalsTableSchema,
  sources: z.array(SourceSchema),
} as const;
export type TableName = keyof typeof TableFileSchemas;

// ── The published bundle (§5) ────────────────────────────────────────────────────────────────

export const TablesSchema = z.strictObject({
  abbreviations: TableFileSchemas.abbreviations,
  bands: TableFileSchemas.bands,
  loaded_movements: TableFileSchemas["loaded-movements"],
  basic_movements: TableFileSchemas["basic-movements"]
    .optional()
    .describe("Bundle shape 1.1 (library 2027.02 on). Absent from 2026.12 and 2027.01."),
  lifts: TableFileSchemas.lifts,
  benchmarks: TableFileSchemas.benchmarks,
  signals: TableFileSchemas.signals,
  sources: TableFileSchemas.sources,
});
export type Tables = z.infer<typeof TablesSchema>;

const PhraseIndex = <T extends z.ZodType>(value: T) => z.record(z.string(), value);

export const IndexesSchema = z
  .strictObject({
    alias_to_step: PhraseIndex(z.array(StepIdSchema).min(1)).describe(
      "Phrase → candidate step ids. More than one id means ambiguous: offer them for review, after narrowing to the prescribed movement's ladder."
    ),
    alias_to_movement: PhraseIndex(SlugSchema),
    alias_to_loaded_movement: PhraseIndex(SlugSchema),
    alias_to_basic_movement: PhraseIndex(SlugSchema)
      .optional()
      .describe("Bundle shape 1.1 (library 2027.02 on). A phrase may also be a step alias: prescribed, it's this movement (D-152)."),
    alias_to_lift: PhraseIndex(SlugSchema),
    alias_to_benchmark: PhraseIndex(SlugSchema),
  })
  .describe("Precomputed lookups. Keys are lowercase, with spaced, hyphenated, joined and plural variants.");
export type Indexes = z.infer<typeof IndexesSchema>;

export const BundleSchema = z
  .strictObject({
    library: z.literal("shredstack.movement-library"),
    version: LibraryVersionSchema,
    schema_version: z.string().regex(/^\d+\.\d+$/),
    generated_at: z.iso.datetime(),
    contracts: z.strictObject({
      fitness_profile: z.string().regex(/^\d+\.\d+$/).describe("The fitness-profile schema version this library pairs with."),
    }),
    normalization: z.strictObject({
      description: Text,
      steps: z.array(Text),
    }),
    movements: z.array(MovementSchema),
    tables: TablesSchema,
    indexes: IndexesSchema,
  })
  .describe("ShredStack Movement Library bundle. Versioned files are immutable once published.");
export type Bundle = z.infer<typeof BundleSchema>;
