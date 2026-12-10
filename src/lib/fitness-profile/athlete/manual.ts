/**
 * Manual entry ("Enter or edit your numbers", product.md, D-058): the option lists and checks behind the
 * /tools/fitness-test/manual form. Pure; the month bound is passed in.
 */
import type { LibraryView } from "../library";
import { METRIC_MAP } from "../population/config";
import { benchmarkValue } from "../score/points";
import { contractScoreType } from "./evidence";

/** "YYYY-MM" for a time (UTC, the server's month bound). */
export function monthOfMs(nowMs: number): string {
  const d = new Date(nowMs);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** Earliest month manual entry accepts (the evidence check's EARLIEST_MONTH). */
export const EARLIEST_ENTRY_MONTH = "2000-01";

export function monthIssue(month: string, nowMs: number): string | null {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return "Add the month, like 2026-11.";
  if (month < EARLIEST_ENTRY_MONTH || month > monthOfMs(nowMs)) return "Pick a month from 2000 up to this month.";
  return null;
}

/** Every library lift, alphabetical; `population` marks the ones with population data (METRIC_MAP, D-044). */
export function liftOptions(lib: LibraryView) {
  return [...lib.lifts.values()]
    .map((l) => ({ slug: l.slug, name: l.name, population: Boolean(METRIC_MAP[l.slug]), singlesOnly: Boolean(METRIC_MAP[l.slug]?.singlesOnly) }))
    .sort((a, b) => (a.name < b.name ? -1 : 1));
}

/** Score types manual entry can read. Test-week benchmarks come from the test week itself. */
const MANUAL_SCORE_TYPES = new Set(["time", "reps", "rounds_reps", "calories"]);

export function benchmarkOptions(lib: LibraryView) {
  return [...lib.benchmarks.values()]
    .filter((b) => b.kind !== "test-week" && MANUAL_SCORE_TYPES.has(b.score_type))
    .map((b) => ({ slug: b.slug, name: b.name, scoreType: contractScoreType(b.score_type), population: Boolean(METRIC_MAP[b.slug]) }))
    .sort((a, b) => (a.name < b.name ? -1 : 1));
}

/** How to type a score of this type. */
export const SCORE_HINT: Record<string, string> = {
  time: "Time as mm:ss, like 4:35",
  reps: "Total reps, like 312",
  rounds_reps: "Rounds + reps, like 15+7",
  calories: "Calories, like 52",
};

/** Whether a typed score reads as the benchmark's score type (the same parser the scorer uses). */
export function scoreReadable(scoreType: string, score: string): boolean {
  return benchmarkValue(score.trim(), scoreType) !== null;
}

/** A ladder movement's steps for the picker, easiest first, deprecated steps left out. */
export function ladderOptions(lib: LibraryView, slug: string) {
  return (lib.ladders.get(slug) ?? [])
    .filter((s) => !lib.steps.get(s.id)?.step.deprecated)
    .map((s) => ({ id: s.id, name: s.name, isRx: s.isRx, difficulty: s.difficulty }));
}

/** Ladder movements, alphabetical. */
export function ladderMovements(lib: LibraryView) {
  return [...lib.movements.values()].filter((m) => lib.ladders.has(m.slug)).map((m) => ({ slug: m.slug, name: m.name })).sort((a, b) => (a.name < b.name ? -1 : 1));
}
