/**
 * Loaded on demand by LadderWithProfile when this browser has How Fit Are You? data: reads the import store,
 * the answer store and "About you", read-only (no migration, no writes, no requests), and returns this
 * movement's current step as the results page would state it.
 */
import { ATHLETE_KEY, SELF_REPORT_KEY, answersFromAbout, parseAthleteStore, parseSelfReport } from "@/lib/fitness-profile/athlete";
import { libraryFor } from "@/lib/fitness-profile/bundled-library";
import type { AthleteAnswers } from "@/lib/fitness-profile/score";
import { currentStepFor, type CurrentStep } from "@/lib/movement-pages/current-step";
import { loadImport, todayIso } from "../fitness-test/import/storage";

function read(key: string): unknown {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

const NO_ANSWERS: AthleteAnswers = { sex: null, age_group: null, bodyweight: null, units: "lb" };

export function localCurrentStep(slug: string, ladderIds: string[]): CurrentStep | null {
  const stored = loadImport();
  const athlete = parseAthleteStore(read(ATHLETE_KEY));
  const answers = athlete ? answersFromAbout(athlete.about) : (stored?.athlete ?? NO_ANSWERS);
  return currentStepFor(
    { imported: stored ? { profile: stored.profile, overrides: stored.overrides } : null, selfReport: parseSelfReport(read(SELF_REPORT_KEY)), answers },
    libraryFor(stored?.profile.generator.library_version), // as the results page scores it (D-147)
    todayIso(),
    slug,
    ladderIds
  );
}
