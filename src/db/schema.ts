import { pgTable, serial, varchar, text, boolean, timestamp, integer, real, uniqueIndex, index, date, doublePrecision, jsonb, customType, uuid, foreignKey } from 'drizzle-orm/pg-core';

export const blogPosts = pgTable('blog_posts', {
  id: serial('id').primaryKey(),
  slug: varchar('slug', { length: 255 }).unique().notNull(),
  title: varchar('title', { length: 500 }).notNull(),
  excerpt: text('excerpt').notNull(),
  content: text('content').notNull(),
  published: boolean('published').default(false),
  tags: text('tags').array().default([]),
  color: varchar('color', { length: 50 }).default('rainbow-cyan'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
  // SEO fields (all optional; additive migration 0020)
  description: varchar('description', { length: 320 }), // meta description (≤160 chars recommended); falls back to excerpt
  seoTitle: varchar('seo_title', { length: 200 }),
  ogImage: text('og_image'), // path or URL of a 1200×630 image; default is generated
  publishedAt: timestamp('published_at', { withTimezone: true }), // set on first publish
  faq: jsonb('faq').$type<{ q: string; a: string }[]>(),
  videoUrl: text('video_url'), // YouTube URL; embedded via youtube-nocookie on click
});

export const contactMessages = pgTable('contact_messages', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 255 }).notNull(),
  email: varchar('email', { length: 255 }).notNull(),
  subject: varchar('subject', { length: 500 }).notNull(),
  message: text('message').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  read: boolean('read').default(false),
});

export const cfdDashboards = pgTable('cfd_dashboards', {
  id: serial('id').primaryKey(),
  slug: varchar('slug', { length: 255 }).unique().notNull(),
  displayName: varchar('display_name', { length: 255 }).notNull(),
  data: text('data').notNull(), // JSON string of processed dashboard data
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});

// ============================================================
// CROSSFIT SMART INSIGHTS (v2)
// ============================================================

export const crossfitUsers = pgTable('crossfit_users', {
  id: serial('id').primaryKey(),
  email: varchar('email', { length: 255 }).unique().notNull(),
  displayName: varchar('display_name', { length: 255 }),
  gender: varchar('gender', { length: 10 }),
  // 'female' | 'male' | null
  lastUploadAt: timestamp('last_upload_at', { withTimezone: true }),
  analysisStatus: varchar('analysis_status', { length: 50 }).default('none'),
  // 'none' | 'pending' | 'analyzing' | 'complete' | 'error'
  analysisProgress: integer('analysis_progress').default(0), // 0-100
  isPublic: boolean('is_public').default(false),
  publicSlug: varchar('public_slug', { length: 50 }).unique(),
  cachedInsights: text('cached_insights'),
  insightsGeneratedAt: timestamp('insights_generated_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});

export const crossfitWorkoutCategories = pgTable('crossfit_workout_categories', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 100 }).unique().notNull(),
  // e.g., "Heavy Barbell Strength", "Sprint Metcon", "Monthly Challenge"
  parentType: varchar('parent_type', { length: 50 }).notNull(),
  // 'strength' | 'conditioning' | 'skill_gymnastics' | 'other' | 'challenge'
  description: text('description'),
  isMonthlyChallenge: boolean('is_monthly_challenge').default(false),
  isDefault: boolean('is_default').default(false),
  // true for system-seeded categories; false for AI-proposed ones
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});

export const crossfitWorkouts = pgTable('crossfit_workouts', {
  id: serial('id').primaryKey(),

  // Identity — primary dedup/merge key
  descriptionHash: varchar('description_hash', { length: 64 }).notNull(),
  // SHA-256 of normalized description text

  // Raw from CSV (kept for reference)
  rawTitle: text('raw_title'),
  rawDescription: text('raw_description').notNull(),

  // AI-enriched fields
  canonicalTitle: varchar('canonical_title', { length: 255 }),
  titleSource: varchar('title_source', { length: 20 }).default('raw'),
  // 'raw' | 'ai_generated' | 'ai_corrected'

  workoutType: varchar('workout_type', { length: 50 }),
  // 'for_time' | 'amrap' | 'for_load' | 'emom' | 'for_reps' | 'tabata' | 'accessory' | 'other'

  categoryId: integer('category_id').references(() => crossfitWorkoutCategories.id),

  similarityCluster: varchar('similarity_cluster', { length: 100 }),
  aiSummary: text('ai_summary'),

  isMonthlyChallenge: boolean('is_monthly_challenge').default(false),
  // Denormalized flag for quick filtering

  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});

export const crossfitMovements = pgTable('crossfit_movements', {
  id: serial('id').primaryKey(),
  canonicalName: varchar('canonical_name', { length: 255 }).unique().notNull(),
  // e.g., "Push Press", "Back Squat", "Pull-Up"
  aliases: text('aliases'),
  // JSON array of known aliases
  movementType: varchar('movement_type', { length: 50 }),
  // 'barbell' | 'dumbbell' | 'kettlebell' | 'gymnastics' | 'bodyweight'
  // | 'monostructural' | 'accessory' | 'other'
  isWeighted: boolean('is_weighted').default(false),
  is1rmApplicable: boolean('is_1rm_applicable').default(true),
  // false for movements where a 1RM is meaningless (carries, runs, wall balls, etc.)
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});

export const crossfitWorkoutMovements = pgTable('crossfit_workout_movements', {
  id: serial('id').primaryKey(),
  workoutId: integer('workout_id').references(() => crossfitWorkouts.id).notNull(),
  movementId: integer('movement_id').references(() => crossfitMovements.id).notNull(),
  prescribedReps: integer('prescribed_reps'),
  prescribedSets: integer('prescribed_sets'),
  prescribedWeight: real('prescribed_weight'), // Rx weight in lbs
  prescribedUnit: varchar('prescribed_unit', { length: 20 }),
  orderInWorkout: integer('order_in_workout'),
});

export const crossfitUserScores = pgTable('crossfit_user_scores', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => crossfitUsers.id).notNull(),
  workoutId: integer('workout_id').references(() => crossfitWorkouts.id).notNull(),
  workoutDate: timestamp('workout_date', { withTimezone: true }).notNull(),

  // Raw from CSV
  rawScore: varchar('raw_score', { length: 500 }).notNull(),
  rawDivision: varchar('raw_division', { length: 50 }),
  rawNotes: text('raw_notes'),

  // AI-enriched
  scoreType: varchar('score_type', { length: 50 }),
  // 'time' | 'rounds_reps' | 'reps' | 'max_weight' | 'sum_of_weights'
  // | 'combined_total' | 'reps_at_fixed_weight' | 'distance' | 'calories'
  // | 'complete' | 'unknown'

  aiScoreInterpretation: text('ai_score_interpretation'),
  // JSON: { total_reps, total_weight, estimated_sets, estimated_max_weight,
  //         confidence, reasoning, score_validated }

  aiAnalysis: text('ai_analysis'),
  // Full JSON blob from LLM for this specific score

  // Deterministic score parser output (Tier 1)
  parsedScoreFormat: varchar('parsed_score_format', { length: 30 }),
  // 'time' | 'rounds_reps' | 'reps_at_weight' | 'plain_number' | 'complete' | 'empty' | 'other'

  parsedScoreData: jsonb('parsed_score_data'),
  // { timeSeconds, rounds, remainderReps, reps, weight, plainNumber,
  //   interpretation: { type, estimatedMaxWeight, e1RM, amrapDecomposition } }

  scoreProcessingTier: varchar('score_processing_tier', { length: 20 }),
  // 'deterministic' | 'haiku' | 'sonnet'

  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
}, (table) => [
  uniqueIndex('crossfit_user_scores_user_workout_date_idx')
    .on(table.userId, table.workoutId, table.workoutDate),
]);

export const crossfitUserMovementPerformance = pgTable('crossfit_user_movement_performance', {
  id: serial('id').primaryKey(),
  userScoreId: integer('user_score_id').references(() => crossfitUserScores.id).notNull(),
  movementId: integer('movement_id').references(() => crossfitMovements.id).notNull(),

  estimatedActualWeight: real('estimated_actual_weight'),
  estimatedMaxWeight: real('estimated_max_weight'),
  estimatedRepsCompleted: integer('estimated_reps_completed'),

  isLimitingFactor: boolean('is_limiting_factor').default(false),
  limitingFactorScore: doublePrecision('limiting_factor_score'),
  // Numeric score combining recency-weighted Rx rate, co-occurrence discount, and frequency

  inferredScalingDetail: text('inferred_scaling_detail'),
  // AI inference of what the user likely did instead of Rx

  confidence: varchar('confidence', { length: 20 }).default('medium'),
  // 'high' | 'medium' | 'low'

  extractionMethod: varchar('extraction_method', { length: 20 }),
  // 'deterministic' | 'llm' | 'audit_corrected'

  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});

// ============================================================
// HYROX TRAINING TRACKER
// ============================================================

export const hyroxTrainingPlans = pgTable('hyrox_training_plans', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => crossfitUsers.id).notNull(),
  week: integer('week').notNull(),
  dayOfWeek: varchar('day_of_week', { length: 10 }).notNull(),
  sessionType: varchar('session_type', { length: 50 }).notNull(),
  title: varchar('title', { length: 255 }).notNull(),
  description: text('description').notNull(),
  targetPace: varchar('target_pace', { length: 50 }),
  targetDurationMin: integer('target_duration_min'),
  targetStations: text('target_stations').array(),
  phase: varchar('phase', { length: 50 }).notNull(),
  phaseNumber: integer('phase_number').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
}, (table) => [
  uniqueIndex('hyrox_training_plans_user_week_day_idx')
    .on(table.userId, table.week, table.dayOfWeek),
]);

export const hyroxSessionLogs = pgTable('hyrox_session_logs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => crossfitUsers.id).notNull(),
  planSessionId: integer('plan_session_id').references(() => hyroxTrainingPlans.id),
  completedAt: timestamp('completed_at', { withTimezone: true }).notNull(),
  sessionType: varchar('session_type', { length: 50 }).notNull(),
  actualDurationMin: integer('actual_duration_min'),
  notes: text('notes'),
  rpe: integer('rpe'),
  runPace: varchar('run_pace', { length: 50 }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

export const hyroxStationBenchmarks = pgTable('hyrox_station_benchmarks', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => crossfitUsers.id).notNull(),
  sessionLogId: integer('session_log_id').references(() => hyroxSessionLogs.id, { onDelete: 'cascade' }),
  station: varchar('station', { length: 50 }).notNull(),
  timeSeconds: integer('time_seconds').notNull(),
  distance: varchar('distance', { length: 50 }),
  isFullDistance: boolean('is_full_distance').default(true),
  notes: text('notes'),
  source: varchar('source', { length: 50 }).notNull(),
  recordedAt: timestamp('recorded_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});

// ============================================================
// DAILY MOVERS
// ============================================================

export const dailyMoversSessions = pgTable('daily_movers_sessions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => crossfitUsers.id).notNull(),
  loggedDate: date('logged_date').notNull(),
  cycleWeek: integer('cycle_week').notNull(),
  slot: varchar('slot', { length: 20 }).notNull(),
  // 'block_a' | 'block_b' | 'stretch'
  completedAt: timestamp('completed_at', { withTimezone: true }).notNull(),
  notes: text('notes'),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
}, (table) => [
  uniqueIndex('daily_movers_sessions_user_date_slot_idx')
    .on(table.userId, table.loggedDate, table.slot),
  index('daily_movers_sessions_user_date_idx')
    .on(table.userId, table.loggedDate),
]);

// ============================================================
// MOBILITY TRACKER
// ============================================================

export const mobilityExercises = pgTable('mobility_exercises', {
  id: serial('id').primaryKey(),
  // For non-rotational items (stretch, recovery_at_athlecare): order within their category section.
  // For rotational items (category='exercise'): unused at runtime — per-day order lives in mobility_exercise_days.
  orderInDay: integer('order_in_day').notNull(),
  category: varchar('category', { length: 32 }).notNull(),
  // 'exercise' | 'stretch' | 'recovery_at_athlecare'
  name: varchar('name', { length: 255 }).notNull(),
  setsReps: varchar('sets_reps', { length: 64 }),
  notes: text('notes'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

// Join table: which days a rotational exercise appears on, and its per-day ordering.
// Only used for category='exercise'; stretch/recovery items appear every day and don't have rows here.
export const mobilityExerciseDays = pgTable('mobility_exercise_days', {
  id: serial('id').primaryKey(),
  exerciseId: integer('exercise_id')
    .references(() => mobilityExercises.id, { onDelete: 'cascade' })
    .notNull(),
  day: integer('day').notNull(), // 1, 2, or 3
  orderInDay: integer('order_in_day').notNull(),
}, (table) => [
  uniqueIndex('mobility_exercise_days_exercise_day_idx').on(table.exerciseId, table.day),
  index('mobility_exercise_days_day_order_idx').on(table.day, table.orderInDay),
]);

export const mobilityExerciseVideos = pgTable('mobility_exercise_videos', {
  id: serial('id').primaryKey(),
  exerciseId: integer('exercise_id')
    .references(() => mobilityExercises.id, { onDelete: 'cascade' })
    .notNull(),
  url: text('url').notNull(),
  filename: varchar('filename', { length: 255 }),
  label: varchar('label', { length: 100 }),
  sortOrder: integer('sort_order').default(0).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  index('mobility_exercise_videos_exercise_idx').on(table.exerciseId, table.sortOrder),
]);

export const mobilitySessions = pgTable('mobility_sessions', {
  id: serial('id').primaryKey(),
  day: integer('day').notNull(),
  sessionDate: date('session_date').notNull(),
  startedAt: timestamp('started_at', { withTimezone: true }).defaultNow().notNull(),
  completedAt: timestamp('completed_at', { withTimezone: true }),
}, (table) => [
  index('mobility_sessions_session_date_idx').on(table.sessionDate),
]);

export const mobilityCompletions = pgTable('mobility_completions', {
  id: serial('id').primaryKey(),
  sessionId: integer('session_id')
    .references(() => mobilitySessions.id, { onDelete: 'cascade' })
    .notNull(),
  exerciseId: integer('exercise_id')
    .references(() => mobilityExercises.id, { onDelete: 'cascade' })
    .notNull(),
  completedAt: timestamp('completed_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  uniqueIndex('mobility_completions_session_exercise_idx')
    .on(table.sessionId, table.exerciseId),
]);

// ============================================================
// HYROX CHEER CARD (spectator-facing live race tracker)
// ============================================================

export const hyroxCheerMarks = pgTable('hyrox_cheer_marks', {
  id: serial('id').primaryKey(),
  raceSlug: varchar('race_slug', { length: 100 }).notNull(),
  segmentIndex: integer('segment_index').notNull(),
  // absolute instant the segment was marked complete; displayed clock time is
  // derived from this via Intl.DateTimeFormat in the race's timeZone, so it
  // reads correctly for spectators in any timezone
  markedAt: timestamp('marked_at', { withTimezone: true }),
  note: text('note'),
  // How much of this split was the station's own work reps, in seconds — the
  // rest of the split is roxzone/queue time. Only meaningful for station
  // segments, and only ever backfilled from an official result after a race is
  // over: live spectators have no reliable way to mark this mid-race, so the
  // normal mark/edit flow never touches it.
  workSeconds: integer('work_seconds'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  uniqueIndex('hyrox_cheer_marks_race_segment_idx').on(table.raceSlug, table.segmentIndex),
]);

/**
 * One row per race, for the board-wide facts that aren't about a single
 * segment. Today that is exactly one: the real start time.
 *
 * A wave that goes off late makes every derived number on the cheer page wrong
 * by the same amount, so a spectator can correct the gun for everyone watching.
 * Null `start_override_at` means "use the scheduled startISO from the race
 * config" — the row may exist with a null in it after someone resets it, and
 * that is the same thing as no row at all.
 */
export const hyroxCheerRaceState = pgTable('hyrox_cheer_race_state', {
  id: serial('id').primaryKey(),
  raceSlug: varchar('race_slug', { length: 100 }).notNull(),
  // Absolute instant, same as marked_at — displayed clock time is derived from
  // it in the race's timeZone, so it reads correctly for spectators anywhere.
  startOverrideAt: timestamp('start_override_at', { withTimezone: true }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  uniqueIndex('hyrox_cheer_race_state_race_idx').on(table.raceSlug),
]);

// ============================================================
// AFFILIATE CLICK TRACKING
// ============================================================
//
// One row per human click on a /go/<partner> redirect. Counts only:
// explicitly NO IP address (raw or hashed), NO full user agent, NO full
// referrer URL, NO cookies or identifiers. See /disclosure "What we log".

export const affiliateClicks = pgTable('affiliate_clicks', {
  id: serial('id').primaryKey(),
  partnerSlug: varchar('partner_slug', { length: 100 }).notNull(),
  productKey: varchar('product_key', { length: 100 }),
  placement: varchar('placement', { length: 64 }).notNull().default('direct'), // the ?src= value
  referrerHost: varchar('referrer_host', { length: 255 }), // host only, e.g. "l.instagram.com"; never the full URL
  country: varchar('country', { length: 2 }), // from x-vercel-ip-country header
  deviceType: varchar('device_type', { length: 10 }), // "mobile" | "tablet" | "desktop" (coarse UA parse)
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  index('affiliate_clicks_partner_created_idx').on(table.partnerSlug, table.createdAt),
]);

// ============================================================
// "HOW FIT ARE YOU?" TEST SCORER (/tools/fitness-test)
// ============================================================
// Scoring lives in src/lib/fitness-test/. Rows exist only for signed-in athletes and for
// anonymous athletes who opted in to community percentiles; everyone else stays in
// localStorage. No names are stored; bodyweight only when entered.

export const fitnessTestEvents = pgTable('fitness_test_events', {
  id: serial('id').primaryKey(),
  slug: varchar('slug', { length: 100 }).unique().notNull(), // e.g. 'crossfit-hfay-2026'
  name: varchar('name', { length: 255 }).notNull(),
  startDate: date('start_date').notNull(),
  endDate: date('end_date').notNull(),
  active: boolean('active').default(true).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const fitnessTestSubmissions = pgTable('fitness_test_submissions', {
  id: serial('id').primaryKey(),
  eventId: integer('event_id').references(() => fitnessTestEvents.id, { onDelete: 'cascade' }).notNull(),
  // Exactly one of userId / anonId for 'user' rows; both null for seed rows.
  userId: integer('user_id').references(() => crossfitUsers.id, { onDelete: 'cascade' }),
  anonId: varchar('anon_id', { length: 64 }), // random UUID kept in the athlete's localStorage
  sex: varchar('sex', { length: 10 }).notNull(), // 'female' | 'male'
  age: integer('age'),
  ageGroup: varchar('age_group', { length: 10 }).notNull(), // see AGE_GROUPS in config.ts
  bodyweightLb: real('bodyweight_lb'),
  contribute: boolean('contribute').default(false).notNull(), // opted in to community percentiles
  source: varchar('source', { length: 100 }).default('user').notNull(), // 'user' | 'seed:<label>'
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  // One submission per athlete per event (Postgres treats NULLs as distinct, so seed rows are free).
  uniqueIndex('fitness_test_submissions_event_user_idx').on(table.eventId, table.userId),
  uniqueIndex('fitness_test_submissions_event_anon_idx').on(table.eventId, table.anonId),
]);

export const fitnessTestResults = pgTable('fitness_test_results', {
  id: serial('id').primaryKey(),
  submissionId: integer('submission_id').references(() => fitnessTestSubmissions.id, { onDelete: 'cascade' }).notNull(),
  testId: integer('test_id').notNull(), // 1-5
  variantKey: varchar('variant_key', { length: 100 }).notNull(), // e.g. 't5|thr=55|pu=pullup|run=800'
  raw: jsonb('raw').notNull(), // the validated TestInput as entered (loads in lb)
  score: doublePrecision('score').notNull(),
  scoreUnit: varchar('score_unit', { length: 10 }).notNull(), // 'product' | 'lb' | 'seconds'
  components: jsonb('components').$type<{ load?: number; reps?: number; squat?: number; load_bw?: number }>().notNull(),
  // Unusual but possible values: shown to the athlete, excluded from percentiles.
  flagged: boolean('flagged').default(false).notNull(),
  flagReason: text('flag_reason'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  uniqueIndex('fitness_test_results_submission_test_idx').on(table.submissionId, table.testId),
  index('fitness_test_results_test_variant_idx').on(table.testId, table.variantKey),
]);

// First-party funnel counts for the scorer: one row per (day, event name). No IP, no user
// agent, no identifiers; the same privacy rules as affiliate_clicks.
export const fitnessTestDailyCounts = pgTable('fitness_test_daily_counts', {
  id: serial('id').primaryKey(),
  day: date('day').notNull(),
  event: varchar('event', { length: 40 }).notNull(),
  count: integer('count').default(0).notNull(),
}, (table) => [
  uniqueIndex('fitness_test_daily_counts_day_event_idx').on(table.day, table.event),
]);

// ============================================================
// "HOW FIT ARE YOU?" v2: FITNESS-PROFILE IMPORTS (phase-3-import-spec.md §3.5, §7)
// ============================================================
// Imports are held encrypted for at most 30 minutes and deleted on claim. The key is derived from
// the claim token, and only sha256(token) is stored, so these rows can't be read without the link.

/** Postgres bytea as a Node Buffer (drizzle has no built-in bytea column). */
const bytea = customType<{ data: Buffer; driverData: string | Buffer | Uint8Array }>({
  dataType: () => 'bytea',
  toDriver: (value) => `\\x${value.toString('hex')}`,
  fromDriver: (value) =>
    typeof value === 'string' ? Buffer.from(value.replace(/^\\x/, ''), 'hex') : Buffer.from(value),
});

export const fitnessProfileImports = pgTable('fitness_profile_imports', {
  tokenHash: varchar('token_hash', { length: 64 }).primaryKey(), // sha256 hex of the claim token
  ciphertext: bytea('ciphertext').notNull(), // AES-256-GCM of the raw body
  iv: bytea('iv').notNull(), // 12 bytes, fresh per row
  authTag: bytea('auth_tag').notNull(), // 16 bytes
  senderHash: varchar('sender_hash', { length: 64 }).notNull(), // sha256 of X-ShredStack-Sender
  sizeBytes: integer('size_bytes').notNull(),
  libraryVersion: varchar('library_version', { length: 20 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(), // created_at + 30 min
}, (table) => [
  index('fitness_profile_imports_expires_idx').on(table.expiresAt),
]);

// Replay detection and rate limits. No payload, no IP. Swept after 24 h.
export const fitnessProfileImportSends = pgTable('fitness_profile_import_sends', {
  signatureHash: varchar('signature_hash', { length: 64 }).primaryKey(), // sha256 of the signature header
  senderHash: varchar('sender_hash', { length: 64 }).notNull(),
  // false for a 429'd request: recorded so it can't be replayed, but not counted toward the limit.
  counted: boolean('counted').default(true).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
}, (table) => [
  index('fitness_profile_import_sends_sender_created_idx').on(table.senderHash, table.createdAt),
  index('fitness_profile_import_sends_created_idx').on(table.createdAt),
]);

// ============================================================
// "HOW FIT ARE YOU?" PHASE 2c: ONE ANONYMOUS ATHLETE, SAVED FROM EVERY PATH
// ============================================================
// docs/how-fit-are-you/data-and-privacy.md. Rows exist only after the athlete answered "Yes" on the consent
// card (D-055) and is 13 or older (D-056). athlete_id is a random UUID kept in the athlete's browser
// (ft.athlete.v1; v1's anon_id is the same id). Never stored: names, emails, free text, workout ids, gym
// details, IP addresses or exact dates (months only, D-057). Exact bodyweight is kept (D-067). An id with no
// activity for 36 months is deleted by the daily retention job (D-068, src/lib/fitness-profile/athlete/retention.ts).
// The retired fitness_profile_contributions* tables were copied here by migration 0024 and dropped by 0025 (D-087).

export const fitnessAthletes = pgTable('fitness_athletes', {
  athleteId: uuid('athlete_id').primaryKey(),
  sex: varchar('sex', { length: 10 }), // 'female' | 'male'
  ageGroup: varchar('age_group', { length: 10 }), // AGE_GROUPS in src/lib/fitness-test/config.ts
  age: integer('age'),
  bodyweightLb: real('bodyweight_lb'), // exact (D-067); bands are derived when aggregating
  units: varchar('units', { length: 2 }).default('lb').notNull(), // 'lb' | 'kg': the units the athlete uses
  persona: varchar('persona', { length: 12 }), // questionnaire (Phase Q)
  trainingDays: integer('training_days'), // questionnaire (Phase Q)
  trainingAge: varchar('training_age', { length: 12 }), // questionnaire (Phase Q)
  consentVersion: varchar('consent_version', { length: 64 }).notNull(), // CONSENT_VERSION in src/lib/fitness-profile/athlete/consent.ts
  consentedAt: timestamp('consented_at', { withTimezone: true }).notNull(),
  // Accounts (D-110 to D-122): set only after a yes on the link card, from a signed-in browser holding this id.
  // One athlete per account (the unique index; NULLs don't collide). The email stays in crossfit_users.
  userId: integer('user_id').references(() => crossfitUsers.id, { onDelete: 'set null' }),
  linkConsentVersion: varchar('link_consent_version', { length: 64 }), // LINK_CONSENT_VERSION in src/lib/fitness-profile/athlete/consent.ts
  linkedAt: timestamp('linked_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  lastActiveAt: timestamp('last_active_at', { withTimezone: true }).defaultNow().notNull(), // D-068 retention
}, (table) => [
  uniqueIndex('fitness_athletes_user_idx').on(table.userId),
]);

/** One row per athlete per path. A save replaces that source's evidence. */
export const fitnessAthleteSources = pgTable('fitness_athlete_sources', {
  id: serial('id').primaryKey(),
  athleteId: uuid('athlete_id').notNull(),
  kind: varchar('kind', { length: 16 }).notNull(), // 'test_week' | 'import' | 'manual' | 'questionnaire'
  generator: varchar('generator', { length: 64 }), // '<known name or other>@<version>', never free text
  schemaVersion: varchar('schema_version', { length: 8 }), // the import contract's version
  modelVersion: varchar('model_version', { length: 32 }).notNull(),
  libraryVersion: varchar('library_version', { length: 20 }).notNull(),
  windowStart: date('window_start'), // first day of a month
  windowEnd: date('window_end'), // first day of a month
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  // Named explicitly: the generated names are longer than Postgres's 63-character limit.
  foreignKey({ name: 'fitness_athlete_sources_athlete_fk', columns: [table.athleteId], foreignColumns: [fitnessAthletes.athleteId] }).onDelete('cascade'),
  uniqueIndex('fitness_athlete_sources_athlete_kind_idx').on(table.athleteId, table.kind),
]);

/** The athlete's inputs (not scorer outputs), so a future model can re-score them. */
export const fitnessAthleteEvidence = pgTable('fitness_athlete_evidence', {
  id: serial('id').primaryKey(),
  sourceId: integer('source_id').notNull(),
  athleteId: uuid('athlete_id').notNull(),
  kind: varchar('kind', { length: 20 }).notNull(), // STORED_EVIDENCE_KINDS in src/lib/fitness-profile/athlete/evidence.ts
  key: varchar('key', { length: 100 }).notNull(), // lift, benchmark or movement slug, or an Open id
  stepId: varchar('step_id', { length: 100 }),
  value: doublePrecision('value').notNull(),
  unit: varchar('unit', { length: 12 }),
  reps: integer('reps'),
  division: varchar('division', { length: 12 }),
  month: date('month').notNull(), // first day of the month (D-057)
  confidence: varchar('confidence', { length: 8 }),
  provenance: varchar('provenance', { length: 12 }).notNull(), // 'logged' | 'self_report' | 'tested_now'
  quality: varchar('quality', { length: 16 }),
  flags: jsonb('flags').$type<Record<string, boolean>>().default({}).notNull(), // EVIDENCE_FLAGS only; never text
}, (table) => [
  foreignKey({ name: 'fitness_athlete_evidence_source_fk', columns: [table.sourceId], foreignColumns: [fitnessAthleteSources.id] }).onDelete('cascade'),
  index('fitness_athlete_evidence_kind_key_idx').on(table.kind, table.key),
  index('fitness_athlete_evidence_athlete_idx').on(table.athleteId),
  index('fitness_athlete_evidence_source_idx').on(table.sourceId),
]);

/**
 * Health and habit answers (Phase 5 step 5d, D-167, D-184): saved only with their own consent
 * (HEALTH_CONSENT_VERSION in src/lib/fitness-profile/health/consent.ts) on top of a current yes to the main card,
 * and only while the server switch FITNESS_HEALTH_SAVING is "on". One row per athlete, keyed to the athlete row,
 * so "Delete my data", retention and the account's own delete remove it with the athlete (cascade). Never read by
 * the community build, analytics or any model; `model_opt_in` records the third, separate yes for later use.
 */
export const fitnessAthleteHealth = pgTable('fitness_athlete_health', {
  athleteId: uuid('athlete_id').primaryKey(),
  healthConsentVersion: varchar('health_consent_version', { length: 64 }).notNull(),
  consentedAt: timestamp('consented_at', { withTimezone: true }).notNull(),
  modelOptIn: boolean('model_opt_in').default(false).notNull(),
  // HealthAnswersSchema (strict) in src/lib/fitness-profile/health/answers.ts: numbers and fixed option keys only, never free text.
  answers: jsonb('answers').notNull(),
  answersVersion: integer('answers_version').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  foreignKey({ name: 'fitness_athlete_health_athlete_fk', columns: [table.athleteId], foreignColumns: [fitnessAthletes.athleteId] }).onDelete('cascade'),
]);

// ============================================================
// "HOW FIT ARE YOU?": COMMUNITY PERCENTILES (D-100 to D-109)
// ============================================================
// docs/how-fit-are-you/plans/community-percentiles.md. One row per nightly build of the community table
// (src/lib/fitness-profile/community/). `body` is the published table: aggregates only, never an athlete id,
// name, free text or date other than the build date. NULL means the build had nothing publishable, so nothing
// is served. Only the newest row is served; the newest COMMUNITY_KEEP_SNAPSHOTS are kept for rollback (D-104).

export const fitnessCommunitySnapshots = pgTable('fitness_community_snapshots', {
  id: serial('id').primaryKey(),
  tableId: varchar('table_id', { length: 64 }).notNull(), // COMMUNITY_TABLE_ID
  version: varchar('version', { length: 20 }).notNull(), // 'YYYY.MM.N'
  built: date('built').notNull(), // the build's own date
  athletes: integer('athletes').notNull(), // how many athletes had a counted value (a count, never ids)
  rows: integer('rows').notNull(), // table rows published (0 for an empty build)
  sha256: varchar('sha256', { length: 64 }), // of body
  body: text('body'), // the serialized table, or NULL
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  uniqueIndex('fitness_community_snapshots_table_version_idx').on(table.tableId, table.version),
]);

// Type exports for use in application code
export type FitnessCommunitySnapshot = typeof fitnessCommunitySnapshots.$inferSelect;
export type FitnessAthlete = typeof fitnessAthletes.$inferSelect;
export type FitnessAthleteSource = typeof fitnessAthleteSources.$inferSelect;
export type FitnessAthleteEvidence = typeof fitnessAthleteEvidence.$inferSelect;
export type FitnessProfileImport = typeof fitnessProfileImports.$inferSelect;
export type FitnessTestEvent = typeof fitnessTestEvents.$inferSelect;
export type FitnessTestSubmission = typeof fitnessTestSubmissions.$inferSelect;
export type FitnessTestResult = typeof fitnessTestResults.$inferSelect;
export type BlogPost = typeof blogPosts.$inferSelect;
export type NewBlogPost = typeof blogPosts.$inferInsert;
export type ContactMessage = typeof contactMessages.$inferSelect;
export type NewContactMessage = typeof contactMessages.$inferInsert;
export type CfdDashboard = typeof cfdDashboards.$inferSelect;
export type NewCfdDashboard = typeof cfdDashboards.$inferInsert;
export type CrossfitUser = typeof crossfitUsers.$inferSelect;
export type CrossfitWorkoutCategory = typeof crossfitWorkoutCategories.$inferSelect;
export type CrossfitWorkout = typeof crossfitWorkouts.$inferSelect;
export type CrossfitMovement = typeof crossfitMovements.$inferSelect;
export type CrossfitWorkoutMovement = typeof crossfitWorkoutMovements.$inferSelect;
export type CrossfitUserScore = typeof crossfitUserScores.$inferSelect;
export type CrossfitUserMovementPerformance = typeof crossfitUserMovementPerformance.$inferSelect;
export type HyroxTrainingPlan = typeof hyroxTrainingPlans.$inferSelect;
export type HyroxSessionLog = typeof hyroxSessionLogs.$inferSelect;
export type HyroxStationBenchmark = typeof hyroxStationBenchmarks.$inferSelect;
export type DailyMoversSession = typeof dailyMoversSessions.$inferSelect;
export type NewDailyMoversSession = typeof dailyMoversSessions.$inferInsert;
export type MobilityExercise = typeof mobilityExercises.$inferSelect;
export type NewMobilityExercise = typeof mobilityExercises.$inferInsert;
export type MobilityExerciseDay = typeof mobilityExerciseDays.$inferSelect;
export type NewMobilityExerciseDay = typeof mobilityExerciseDays.$inferInsert;
export type MobilityExerciseVideo = typeof mobilityExerciseVideos.$inferSelect;
export type NewMobilityExerciseVideo = typeof mobilityExerciseVideos.$inferInsert;
export type MobilitySession = typeof mobilitySessions.$inferSelect;
export type NewMobilitySession = typeof mobilitySessions.$inferInsert;
export type MobilityCompletion = typeof mobilityCompletions.$inferSelect;
export type NewMobilityCompletion = typeof mobilityCompletions.$inferInsert;
export type HyroxCheerMark = typeof hyroxCheerMarks.$inferSelect;
export type NewHyroxCheerMark = typeof hyroxCheerMarks.$inferInsert;
export type HyroxCheerRaceState = typeof hyroxCheerRaceState.$inferSelect;
export type NewHyroxCheerRaceState = typeof hyroxCheerRaceState.$inferInsert;
export type AffiliateClick = typeof affiliateClicks.$inferSelect;
export type NewAffiliateClick = typeof affiliateClicks.$inferInsert;
