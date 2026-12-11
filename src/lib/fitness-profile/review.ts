/**
 * The "Here's what we found" review screen as data (phase-3-import-spec.md §6.2, design spec §7.2). Pure;
 * the component only renders this. Answers become overrides (exposure_id → step id | "exclude" |
 * "include") kept next to the untouched profile.
 */
import type { FitnessProfile, FitnessProfileExposure } from "@/lib/contracts/fitness-profile.schema";
import type { LibraryView } from "./library";
import { exclusionKind, needsEyes } from "./score";
import { checkLayer2, type CouldntUse, type Layer2Result } from "./semantic";

export interface StepOption {
  id: string;
  name: string;
  isRx: boolean;
}

export interface ReviewItem {
  exposureId: string;
  movement: string;
  movementName: string;
  date: string;
  division: FitnessProfileExposure["division"];
  excerpt: string;
  evidence: string;
  /** The export's own classification, when it made one. */
  guess: StepOption | null;
  confidence: FitnessProfileExposure["confidence"];
  scaling: FitnessProfileExposure["scaling"];
}

export interface ReviewGroup {
  movement: string;
  name: string;
  options: StepOption[];
  items: ReviewItem[];
  /** "Apply to all N similar": items sharing this movement and division. */
  similar: { division: string; exposureIds: string[] }[];
}

export interface ReviewModel {
  chips: { lifts: number; benchmarks: number; movements: number; open: number; window: string };
  athlete: FitnessProfile["athlete"];
  needsEyes: ReviewGroup[];
  needsEyesCount: number;
  leftOut: (ReviewItem & { options: StepOption[] })[];
  fromExport: {
    warnings: string[];
    insufficient: { slug: string; name: string }[];
    other: { name: string; exposures: number }[];
    missingDescriptions: number;
    scoresTotal: number;
  };
  couldntUse: CouldntUse[];
  libraryMismatch: Layer2Result["libraryMismatch"];
  open: FitnessProfile["open_history"];
  consent: FitnessProfile["consent"];
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const monthYear = (iso: string) => `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;
export const shortDate = (iso: string) => `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${Number(iso.slice(8, 10))}, ${iso.slice(0, 4)}`;

export function ladderOptions(lib: LibraryView, slug: string): StepOption[] {
  return (lib.ladders.get(slug) ?? [])
    .filter((s) => !lib.steps.get(s.id)?.step.deprecated)
    .map((s) => ({ id: s.id, name: s.name, isRx: s.isRx }));
}

export function buildReview(profile: FitnessProfile, lib: LibraryView): ReviewModel {
  const l2 = checkLayer2(profile, lib);
  const groups = new Map<string, ReviewGroup>();
  const leftOut: ReviewModel["leftOut"] = [];

  for (const m of profile.movements) {
    if (!lib.ladders.has(m.slug) || l2.excludedMovements.has(m.slug)) continue;
    const name = lib.movements.get(m.slug)?.name ?? m.slug;
    const options = ladderOptions(lib, m.slug);
    for (const e of m.exposures) {
      if (l2.excludedExposures.has(e.exposure_id)) continue;
      const guess = e.performed_step ? options.find((o) => o.id === e.performed_step) ?? null : null;
      const item: ReviewItem = {
        exposureId: e.exposure_id,
        movement: m.slug,
        movementName: name,
        date: e.date,
        division: e.division,
        excerpt: e.workout_excerpt,
        evidence: e.evidence,
        guess,
        confidence: e.confidence,
        scaling: e.scaling,
      };
      // Excluded for anything but pain (skipped in chat, not reached in a capped workout): the export already
      // decided, so it's neither offered back nor asked again. A 1.1 file says which (exclusionKind, D-142).
      if (e.exclude_from_competency) {
        if (exclusionKind(e) === "pain") leftOut.push({ ...item, options });
      } else if (needsEyes(e)) {
        const g = groups.get(m.slug) ?? { movement: m.slug, name, options, items: [], similar: [] };
        g.items.push(item);
        groups.set(m.slug, g);
      }
    }
  }
  for (const g of groups.values()) {
    g.items.sort((a, b) => (a.date < b.date ? 1 : -1));
    const byDivision = new Map<string, string[]>();
    for (const i of g.items) byDivision.set(i.division, [...(byDivision.get(i.division) ?? []), i.exposureId]);
    g.similar = [...byDivision].filter(([, ids]) => ids.length > 1).map(([division, exposureIds]) => ({ division, exposureIds }));
  }
  const needs = [...groups.values()].sort((a, b) => b.items.length - a.items.length || (a.name < b.name ? -1 : 1));

  return {
    chips: {
      lifts: profile.lifts.length,
      benchmarks: profile.benchmarks.length,
      movements: profile.movements.length,
      open: profile.open_history.length,
      window: `${monthYear(profile.window.start)} – ${monthYear(profile.window.end)}`,
    },
    athlete: profile.athlete,
    needsEyes: needs,
    needsEyesCount: needs.reduce((s, g) => s + g.items.length, 0),
    leftOut: leftOut.sort((a, b) => (a.date < b.date ? 1 : -1)),
    fromExport: {
      warnings: profile.data_quality.warnings,
      insufficient: profile.data_quality.movements_insufficient.map((slug) => ({ slug, name: lib.movements.get(slug)?.name ?? slug })),
      other: profile.other_movements.map((o) => ({ name: o.name, exposures: o.exposures })),
      missingDescriptions: profile.data_quality.scores_missing_description,
      scoresTotal: profile.data_quality.scores_total,
    },
    couldntUse: l2.couldntUse,
    libraryMismatch: l2.libraryMismatch,
    open: [...profile.open_history].sort((a, b) => (a.date < b.date ? 1 : -1)),
    consent: profile.consent,
  };
}
