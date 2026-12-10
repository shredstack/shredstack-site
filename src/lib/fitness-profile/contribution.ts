/**
 * RETIRED in Phase 2c (docs/how-fit-are-you/data-and-privacy.md): imports now save evidence through
 * /api/fitness-profile/athlete*. Kept for PLAUSIBLE (reused by athlete/evidence.ts) and its existing tests,
 * until the migration that drops the fitness_profile_contributions* tables.
 *
 * Opt-in community storage for imported profiles (phase-3-import-spec.md §7, decision D3).
 *
 * The browser computes the points with the same pure scorer (score/points.ts) and sends only those:
 * derived numbers with a month, never comments, excerpts, evidence text, workout ids, exact dates,
 * generator details or the raw file. The server validates strictly here (shape, known slugs and steps,
 * plausibility, ≤500 points) and replaces every point for the contribution_id.
 *
 * Pure (no I/O): the route passes `now` and the library view.
 */
import { z } from "zod";
import { AGE_GROUPS } from "@/lib/fitness-test/config";
import { LibraryVersionSchema, SlugSchema, StepIdSchema } from "@/lib/movement-library/schema";
import { difficulty, type LibraryView } from "./library";
import { formatIssues, type SchemaIssue } from "./validate";

export const MAX_POINTS = 500;
export const POINT_KINDS = ["movement_level", "load_lens_b", "lift_e1rm", "benchmark", "open_score"] as const;
export type PointKind = (typeof POINT_KINDS)[number];

/** Plausibility bounds per kind (ShredStack judgment: wide enough for any real athlete, tight enough to drop typos). */
export const PLAUSIBLE: Record<PointKind, { min: number; max: number; unit: string }> = {
  movement_level: { min: 0, max: 140, unit: "ladder difficulty" },
  load_lens_b: { min: 0, max: 3, unit: "fraction of the common RX load" },
  lift_e1rm: { min: 5, max: 1500, unit: "lb" },
  benchmark: { min: 0, max: 100_000, unit: "score (seconds for time, otherwise reps, rounds×1000+reps, lb, calories or meters)" },
  open_score: { min: 0, max: 5_000, unit: "total reps" },
};

const AGE_GROUP_KEYS = AGE_GROUPS.map((g) => g.key) as [string, ...string[]];
const Month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])-01$/, "must be the first day of a month (YYYY-MM-01)");
const Division = z.enum(["rx", "scaled", "foundations"]);
export const BodyweightBandSchema = z.string().regex(/^\d{2,3}-\d{2,3}(lb|kg)$/, 'must look like "150-159lb" or "70-74kg"');

export const ContributionPointSchema = z.strictObject({
  kind: z.enum(POINT_KINDS),
  key: z.union([SlugSchema, z.string().regex(/^\d{2}\.\d$/)]),
  step_id: StepIdSchema.nullable(),
  value: z.number().finite(),
  division: Division.nullable(),
  month: Month,
  confidence: z.enum(["high", "medium", "low"]),
  evidence_count: z.int().min(1).max(10_000),
});
export type ContributionPoint = z.infer<typeof ContributionPointSchema>;

export const ContributionSchema = z.strictObject({
  contribution_id: z.uuid(),
  athlete: z.strictObject({
    sex: z.enum(["female", "male"]),
    age_group: z.enum(AGE_GROUP_KEYS),
    bodyweight_band: BodyweightBandSchema.nullable(),
  }),
  model_version: z.string().regex(/^\d+\.\d+\.\d+(?:-[a-z0-9.]+)?$/).max(32),
  library_version: LibraryVersionSchema,
  points: z.array(ContributionPointSchema).max(MAX_POINTS),
});
export type Contribution = z.infer<typeof ContributionSchema>;

/** 10 lb or 5 kg bands: 154 lb → "150-159lb", 71 kg → "70-74kg". */
export function bodyweightBand(bodyweight: number | null | undefined, units: "lb" | "kg"): string | null {
  if (!bodyweight || !Number.isFinite(bodyweight) || bodyweight <= 0) return null;
  const width = units === "kg" ? 5 : 10;
  const lo = Math.floor(bodyweight / width) * width;
  if (lo < 10 || lo + width - 1 > 999) return null;
  return `${lo}-${lo + width - 1}${units}`;
}

function bandIsConsistent(band: string): boolean {
  const m = /^(\d+)-(\d+)(lb|kg)$/.exec(band)!;
  const lo = Number(m[1]);
  const width = m[3] === "kg" ? 5 : 10;
  return lo % width === 0 && Number(m[2]) === lo + width - 1;
}

export type ContributionCheck = { ok: true; contribution: Contribution } | { ok: false; issues: SchemaIssue[]; truncated: boolean };

/** Shape (strict), then library references and plausibility. `nowMs` bounds the month. */
export function validateContribution(value: unknown, lib: LibraryView, nowMs: number): ContributionCheck {
  const parsed = ContributionSchema.safeParse(value);
  if (!parsed.success) return { ok: false, ...formatIssues(parsed.error.issues) };
  const c = parsed.data;
  const issues: SchemaIssue[] = [];
  const add = (path: string, message: string) => issues.push({ path, code: "invalid_value", message });

  if (c.library_version !== lib.version) add("library_version", `must be ${lib.version}`);
  if (c.athlete.bodyweight_band && !bandIsConsistent(c.athlete.bodyweight_band)) add("athlete.bodyweight_band", "must be a 10 lb or 5 kg band");

  const now = new Date(nowMs);
  const latestMonth = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}-01`;
  const seen = new Set<string>();
  c.points.forEach((p, i) => {
    const at = `points.${i}`;
    const bounds = PLAUSIBLE[p.kind];
    if (p.value < bounds.min || p.value > bounds.max) add(`${at}.value`, `must be ${bounds.min}–${bounds.max} (${bounds.unit})`);
    if (p.month < "2000-01-01" || p.month > latestMonth) add(`${at}.month`, "must not be in the future");
    const dup = `${p.kind}|${p.key}|${p.division ?? ""}`;
    if (seen.has(dup)) add(at, "duplicate kind + key + division");
    seen.add(dup);

    switch (p.kind) {
      case "movement_level": {
        if (!lib.ladders.has(p.key)) add(`${at}.key`, "unknown movement");
        else if (!p.step_id || difficulty(lib, p.key, p.step_id) === null) add(`${at}.step_id`, "not a step on this movement's ladder");
        else if (difficulty(lib, p.key, p.step_id) !== p.value) add(`${at}.value`, "must equal the step's difficulty");
        if (p.division !== null) add(`${at}.division`, "must be null");
        break;
      }
      case "load_lens_b":
        if (!lib.loaded.has(p.key)) add(`${at}.key`, "unknown loaded movement");
        if (p.step_id !== null || p.division !== null) add(at, "step_id and division must be null");
        break;
      case "lift_e1rm":
        if (!lib.lifts.has(p.key)) add(`${at}.key`, "unknown lift");
        if (p.step_id !== null || p.division !== null) add(at, "step_id and division must be null");
        break;
      case "benchmark":
        if (!lib.benchmarks.has(p.key)) add(`${at}.key`, "unknown benchmark");
        if (p.step_id !== null) add(`${at}.step_id`, "must be null");
        if (p.division === null) add(`${at}.division`, "required");
        break;
      case "open_score":
        if (!/^\d{2}\.\d$/.test(p.key)) add(`${at}.key`, 'must look like "25.2"');
        if (!Number.isInteger(p.value)) add(`${at}.value`, "must be whole reps");
        if (p.step_id !== null) add(`${at}.step_id`, "must be null");
        if (p.division === null) add(`${at}.division`, "required");
        break;
    }
  });
  if (issues.length) return { ok: false, issues: issues.slice(0, 50), truncated: issues.length > 50 };
  return { ok: true, contribution: c };
}
