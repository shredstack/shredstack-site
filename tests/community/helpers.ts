/**
 * Synthetic community input for the community-percentile tests. Every athlete id and value here is made up;
 * no test touches a database, the PushPress MCP or test_data/.
 */
import type { CommunityInputRow } from "@/lib/fitness-profile/community/aggregate";
import { CONSENT_VERSION } from "@/lib/fitness-profile/athlete/consent";

export const BUILT = "2026-12-11";
export const VERSION = "2026.12.1";

/** A synthetic athlete id (a valid v4-shaped UUID). */
export const aid = (n: number, prefix = 1) => `${String(prefix).padStart(8, "0")}-0000-4000-8000-${String(n).padStart(12, "0")}`;

export interface Athlete {
  athleteId: string;
  sex: "female" | "male" | null;
  ageGroup: string | null;
  age: number | null;
  bodyweightLb: number | null;
  consentVersion: string;
}

export const athlete = (n: number, o: Partial<Athlete> = {}): Athlete => ({
  athleteId: aid(n, o.sex === "male" ? 2 : 1),
  sex: "female",
  ageGroup: "35-39",
  age: null,
  bodyweightLb: 140,
  consentVersion: CONSENT_VERSION,
  ...o,
});

/** A logged, max-effort lift set from an import. */
export const liftRow = (a: Athlete, key: string, loadLb: number, o: Partial<CommunityInputRow> = {}): CommunityInputRow => ({
  ...a,
  sourceKind: "import",
  kind: "lift_set",
  key,
  value: loadLb,
  unit: "lb",
  reps: 1,
  division: null,
  month: "2026-11-01",
  provenance: "logged",
  flags: { made: true, max_effort: true },
  ...o,
});

/** A logged Rx benchmark from an import (value as stored: seconds, reps, calories, or rounds × 1000 + reps). */
export const benchRow = (a: Athlete, key: string, value: number, o: Partial<CommunityInputRow> = {}): CommunityInputRow => ({
  ...a,
  sourceKind: "import",
  kind: "benchmark",
  key,
  value,
  unit: "seconds",
  reps: null,
  division: "rx",
  month: "2026-11-01",
  provenance: "logged",
  flags: {},
  ...o,
});

/** n athletes, each with one row from `make(athlete, i)`. */
export function many(n: number, make: (a: Athlete, i: number) => CommunityInputRow, o: Partial<Athlete> = {}, start = 1): CommunityInputRow[] {
  return Array.from({ length: n }, (_, i) => make(athlete(start + i, o), i));
}

/** A deterministic shuffle (no Math.random in tests). */
export function shuffled<T>(xs: readonly T[], seed = 7): T[] {
  const out = [...xs];
  let s = seed;
  for (let i = out.length - 1; i > 0; i--) {
    s = (s * 1103515245 + 12345) % 2147483648;
    const j = s % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

/** Every string anywhere in a JSON value (keys included). */
export function allStrings(x: unknown, out: string[] = []): string[] {
  if (typeof x === "string") out.push(x);
  else if (Array.isArray(x)) x.forEach((v) => allStrings(v, out));
  else if (x && typeof x === "object")
    for (const [k, v] of Object.entries(x)) {
      out.push(k);
      allStrings(v, out);
    }
  return out;
}

export const looksLikeId = (s: string) => UUID.test(s);
