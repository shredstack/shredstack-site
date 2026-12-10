/**
 * "About you" for the server: what POST /api/fitness-profile/athlete accepts, and the browser-side helpers
 * that keep a save from failing on a field the server would reject. Exact age and bodyweight are kept when
 * given (D-067); age groups follow the Open's (AGE_GROUPS). Pure.
 */
import { AGE_GROUPS, HARD_LIMITS } from "@/lib/fitness-test/config";
import { LB_PER_KG } from "../score/config";
import { AboutSchema, type About } from "./local";

/** The wire form of "About you": the local shape, with no unknown keys allowed. */
export const WireAboutSchema = AboutSchema.strict();

export const ageGroupForAge = (age: number): string | null => AGE_GROUPS.find((g) => age >= g.min && age <= g.max)?.key ?? null;

/** Bodyweight in lb, or null. */
export const bodyweightLb = (a: Pick<About, "bodyweight" | "units">): number | null =>
  a.bodyweight === null ? null : a.units === "kg" ? a.bodyweight * LB_PER_KG : a.bodyweight;

/** Every reason the server rejects an "About you" (beyond its shape). */
export function aboutIssues(a: About): string[] {
  const issues: string[] = [];
  const lb = bodyweightLb(a);
  if (lb !== null && (lb < HARD_LIMITS.bodyweightLb.min || lb > HARD_LIMITS.bodyweightLb.max)) issues.push(`bodyweight must be ${HARD_LIMITS.bodyweightLb.min}–${HARD_LIMITS.bodyweightLb.max} lb`);
  if (a.age !== null && a.age_group !== null && ageGroupForAge(a.age) !== a.age_group) issues.push("age and age group disagree");
  return issues;
}

/**
 * Tidy "About you" before sending: an exact age sets its age group, an implausible bodyweight is left out
 * rather than failing the save, and the age question is dropped once it no longer applies.
 */
export function aboutForSave(a: About): About {
  const age_group = a.age !== null ? ageGroupForAge(a.age) ?? a.age_group : a.age_group;
  const lb = bodyweightLb(a);
  const bodyweight = lb !== null && lb >= HARD_LIMITS.bodyweightLb.min && lb <= HARD_LIMITS.bodyweightLb.max ? a.bodyweight : null;
  const is_13_or_older = age_group === "u18" && a.age === null ? a.is_13_or_older : null;
  return { ...a, age_group, bodyweight, is_13_or_older };
}
