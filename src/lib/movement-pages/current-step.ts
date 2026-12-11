/**
 * "You are here" on a movement page (D-127): the step the athlete's own results page shows as "You're at …"
 * for this movement, from what this browser already holds (an import and the answer store), scored with the
 * same function the results page uses (`scoreWithSelfReport`). Pure: the browser wrapper that reads
 * localStorage is src/components/tools/movements/local-step.ts. Nothing is written and nothing is sent.
 */
import type { FitnessProfile } from "@/lib/contracts/fitness-profile.schema";
import type { SelfReport } from "@/lib/fitness-profile/athlete/local";
import type { LibraryView } from "@/lib/fitness-profile/library";
import type { AthleteAnswers, Overrides } from "@/lib/fitness-profile/score";
import { scoreWithSelfReport } from "@/lib/fitness-profile/self-report";

export interface LocalProfile {
  imported: { profile: FitnessProfile; overrides: Overrides } | null;
  selfReport: SelfReport | null;
  answers: AthleteAnswers;
}

export interface CurrentStep {
  stepId: string;
  /** Where the level came from, as on the results card: logged history or "You told us". */
  by: "history" | "self_report";
}

/** Every movement's current step, keyed by slug. Only levels the results page states ("You're at …"). */
export function currentSteps({ imported, selfReport, answers }: LocalProfile, lib: LibraryView, asOf: string): Map<string, CurrentStep> {
  const out = new Map<string, CurrentStep>();
  if (!imported && !selfReport) return out;
  const { result } = scoreWithSelfReport(imported, selfReport, answers, lib, asOf);
  for (const m of result.movements) {
    if (m.tier === "not_enough_evidence" || !m.currentStep) continue;
    out.set(m.slug, { stepId: m.currentStep.id, by: m.currentBy === "self_report" ? "self_report" : "history" });
  }
  return out;
}

/** This movement's step, only when it's on the ladder the page shows. */
export function currentStepFor(local: LocalProfile, lib: LibraryView, asOf: string, slug: string, ladderIds: string[]): CurrentStep | null {
  const step = currentSteps(local, lib, asOf).get(slug);
  return step && ladderIds.includes(step.stepId) ? step : null;
}
