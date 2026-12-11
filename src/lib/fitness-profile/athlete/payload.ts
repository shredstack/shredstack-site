/**
 * Request bodies for /api/fitness-profile/athlete*, built in the browser from the local stores. Pure:
 * `nowMs` bounds the months, and the library and model versions are passed in or imported.
 */
import type { FitnessProfile, FitnessProfileSchemaVersion } from "@/lib/contracts/fitness-profile.schema";
import type { LibraryView } from "../library";
import { MODEL_VERSION } from "../score/config";
import type { AthleteAnswers, Overrides } from "../score/types";
import { aboutForSave, ageGroupForAge } from "./about";
import { evidenceFromImport, evidenceFromSelfReport, latestMonth, windowOf, type EvidenceRow } from "./evidence";
import { KNOWN_GENERATORS, type AthleteBody, type SourceBody } from "./handlers";
import type { About, AthleteStore, SelfReport } from "./local";

/** Manual entry's generator label: bump the number when the self-report store's meaning changes. */
export const MANUAL_GENERATOR = "shredstack-manual@1";

/** `<known name or "other">@<version or "unknown">`: a file's own generator text is never sent as is (D-073). */
export function generatorLabel(name: string, version: string): string {
  const known = (KNOWN_GENERATORS as readonly string[]).includes(name) ? name : "other";
  return `${known}@${/^[0-9A-Za-z.+-]{1,24}$/.test(version) ? version : "unknown"}`;
}

export function athleteBody(a: AthleteStore): AthleteBody {
  return {
    athlete_id: a.athlete_id,
    about: aboutForSave(a.about),
    consent: { save: a.consent.save === "yes" ? "yes" : "no", version: a.consent.version ?? "" },
    // A profile other devices may hold (linked or restored) is only ever updated, never re-created (D-115).
    ...(a.was_linked ? { existing_only: true as const } : {}),
  };
}

function source(a: AthleteStore, kind: SourceBody["kind"], generator: string, schemaVersion: FitnessProfileSchemaVersion | null, lib: LibraryView, rows: EvidenceRow[]): SourceBody {
  return {
    athlete_id: a.athlete_id,
    kind,
    versions: { generator, schema_version: schemaVersion, model_version: MODEL_VERSION, library_version: lib.version },
    window: windowOf(rows),
    evidence: rows,
  };
}

/** lib: the library the profile scored against (libraryFor its own version, D-147). */
export function importSourceBody(a: AthleteStore, profile: FitnessProfile, overrides: Overrides, lib: LibraryView, nowMs: number): SourceBody {
  const rows = evidenceFromImport(profile, overrides, lib, latestMonth(nowMs), a.about.sex ?? null);
  return source(a, "import", generatorLabel(profile.generator.name, profile.generator.version), profile.schema_version, lib, rows);
}

/** A source with no evidence: saving it removes that path's server copy (D-074). */
export function emptySourceBody(a: AthleteStore, kind: SourceBody["kind"], lib: LibraryView): SourceBody {
  return source(a, kind, kind === "manual" ? MANUAL_GENERATOR : "other@unknown", kind === "import" ? "1.0" : null, lib, []);
}

export function manualSourceBody(a: AthleteStore, sr: SelfReport | null, lib: LibraryView, nowMs: number): SourceBody {
  const rows = sr ? evidenceFromSelfReport(sr, lib, latestMonth(nowMs)) : [];
  return source(a, "manual", MANUAL_GENERATOR, null, lib, rows);
}

/**
 * Merge answers from one path into the shared "About you" (D-046). An exact age that no longer matches a
 * newly chosen age group is dropped, and the age question is asked again if the group changes.
 */
export function mergeAbout(prev: About, patch: Partial<About>): About {
  const next: About = { ...prev, ...patch };
  if (patch.age_group !== undefined && next.age !== null && ageGroupForAge(next.age) !== next.age_group) next.age = null;
  if (patch.age_group !== undefined && patch.age_group !== prev.age_group) next.is_13_or_older = null;
  return next;
}

/** The shared "About you" as the scorer's athlete answers. */
export function answersFromAbout(a: About): AthleteAnswers {
  return { sex: a.sex, age_group: a.age_group, bodyweight: a.bodyweight, units: a.units };
}
