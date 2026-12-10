/** The fitness-profile 1.0 contract: a full example validates, and the privacy/strictness rules hold. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { FitnessProfileSchema, type FitnessProfile } from "@/lib/contracts/fitness-profile.schema";

const example = (): FitnessProfile => ({
  schema: "shredstack.fitness-profile",
  schema_version: "1.0",
  generated_at: "2026-12-10T18:00:00Z",
  generator: { name: "shredstack-pushpress-mcp", version: "1.4.0", library_version: "2026.12" },
  window: { start: "2025-12-10", end: "2026-12-10", extended_movements: ["bar-muscle-up"] },
  athlete: { sex: "female", age_group: null, bodyweight: null, units: "lb", gym_rx_profile: { hspu: "deficit-sometimes" } },
  lifts: [
    { lift: "bench-press", reps: 1, load: 105, date: "2026-12-07", source: "test_week", made: true },
    { lift: "bench-press", reps: 1, load: 115, date: "2026-12-07", source: "test_week", made: false },
  ],
  benchmarks: [
    { name: "Fran", slug: "fran", date: "2026-03-01", score: "6:45", score_type: "time", division: "rx", comment: null, variant_notes: [], canonical: true },
    { name: "row_2000m", slug: "row-2000m", date: "2026-05-01", score: "8:05", score_type: "time", division: "rx", format: "single" },
  ],
  movements: [
    {
      slug: "handstand-push-up",
      gym_rx_variant: "deficit-hspu",
      exposures: [
        {
          exposure_id: "ex_1",
          date: "2026-11-03",
          workout_id: "3f9a1c2b7d4e",
          workout_excerpt: "21-15-9 …",
          division: "scaled",
          prescribed_step: "hspu.kipping",
          performed_step: "hspu.pike-box-feet",
          scaling: "step_substituted",
          reps: 45,
          confidence: "high",
          evidence: "comment: 'box pike HSPU'",
          needs_review: false,
          pr_signal: false,
          struggle_signal: false,
          pain_signal: false,
          exclude_from_competency: false,
          gym_modified: false,
        },
      ],
      summary: { exposures: 7, rx_count: 0, last_rx: null, highest_step_seen: "hspu.pike-box-feet", current_step_candidate: "hspu.pike-box-feet" },
    },
    {
      slug: "thruster",
      exposures: [
        {
          exposure_id: "ex_2",
          date: "2026-10-01",
          workout_id: "aa11bb22cc33",
          workout_excerpt: "Thrusters + pull-ups",
          division: "scaled",
          prescribed_step: null,
          performed_step: null,
          scaling: "load_scaled",
          reps: 45,
          load: {
            used: 55,
            unit: "lb",
            prescribed_rx: 75,
            common_rx: 65,
            common_rx_source: "gym",
            pct_prescribed: 0.733,
            pct_common: 0.846,
            heavy_rx: false,
            related_lift: "front-squat",
            sets: [12, 12, 12],
            under_fatigue: true,
          },
          confidence: "high",
          evidence: "comment: '55'",
          needs_review: false,
          pr_signal: false,
          struggle_signal: false,
          pain_signal: false,
          exclude_from_competency: false,
          gym_modified: false,
        },
      ],
      summary: { exposures: 1, rx_count: 0, last_rx: null, highest_step_seen: null, load_lens_b_median: 0.846, heavy_rx_count: 0 },
    },
  ],
  other_movements: [{ name: "sandbag over shoulder", exposures: 2, last_seen: "2026-09-12" }],
  open_history: [
    {
      open_id: "25.3",
      date: "2025-03-14",
      division: "rx",
      score: "20:00",
      score_type: "time",
      comment: "102 reps. Tie break times: 2:23, 11:30, 18:41",
      total_reps: 102,
      total_reps_source: "comment",
      match: "title",
      tiebreaks: ["2:23", "11:30", "18:41"],
    },
  ],
  gym_modifications: [{ date: "2026-08-01", workout_id: "deadbeefcafe", note: "No rowers; ran instead", movements: ["row"] }],
  test_week: [{ test: 1, date: "2026-12-07", score: "105 × 8" }],
  data_quality: { scores_total: 456, scores_missing_description: 12, movements_insufficient: ["ring-dip"], warnings: [] },
  consent: { share_with_shredstack: true, contribute_to_community: false },
});

test("a full example profile validates", () => {
  const result = FitnessProfileSchema.safeParse(example());
  assert.ok(result.success, JSON.stringify(result.error?.issues, null, 2));
});

test("unknown fields are rejected (no names, emails or gym details can slip in)", () => {
  const withName = { ...example(), athlete: { ...example().athlete, name: "Someone" } };
  assert.equal(FitnessProfileSchema.safeParse(withName).success, false);
  assert.equal(FitnessProfileSchema.safeParse({ ...example(), gym: "My Gym" }).success, false);
});

test("workout ids must be hashed, not raw PushPress ids", () => {
  const p = example();
  p.gym_modifications[0].workout_id = "12345";
  assert.equal(FitnessProfileSchema.safeParse(p).success, false);
});

test("schema name and version are fixed", () => {
  assert.equal(FitnessProfileSchema.safeParse({ ...example(), schema_version: "1.1" }).success, false);
  const p = example();
  p.generator.library_version = "2026-12";
  assert.equal(FitnessProfileSchema.safeParse(p).success, false, "library_version uses the YYYY.MM format");
});
