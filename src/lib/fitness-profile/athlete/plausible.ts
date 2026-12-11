/**
 * Plausibility bounds for stored evidence, per kind (ShredStack judgment: wide enough for any real athlete,
 * tight enough to drop typos). The server checks every evidence row against them (`checkEvidenceRow` in
 * evidence.ts). Moved here from the retired contribution.ts when its tables were dropped (Phase 2d, D-087).
 */
export const PLAUSIBLE = {
  movement_level: { min: 0, max: 140, unit: "ladder difficulty" },
  load_lens_b: { min: 0, max: 3, unit: "fraction of the common RX load" },
  lift_e1rm: { min: 5, max: 1500, unit: "lb" },
  benchmark: { min: 0, max: 100_000, unit: "score (seconds for time, otherwise reps, rounds×1000+reps, lb, calories or meters)" },
  open_score: { min: 0, max: 5_000, unit: "total reps" },
} as const satisfies Record<string, { min: number; max: number; unit: string }>;
