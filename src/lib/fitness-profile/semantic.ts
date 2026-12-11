/**
 * Layer 2 (decision D8): a layer-1-valid profile checked against the bundled movement library.
 * Nothing here rejects the file. Unknown movement, step, lift, benchmark or basic-movement references are listed as
 * "Couldn't use" (review screen, MCP feedback) and excluded from scoring. A library-version mismatch
 * is a warning; each reference is still checked. Pure.
 */
import type { FitnessProfile } from "@/lib/contracts/fitness-profile.schema";
import { difficulty, type LibraryView } from "./library";

export type CouldntUseKind = "movement" | "exposure" | "lift" | "benchmark" | "related_lift" | "basic_movement";

export interface CouldntUse {
  kind: CouldntUseKind;
  /** The slug / step id / name that didn't resolve. */
  ref: string;
  /** Where in the file, e.g. "movements.3.exposures.0.performed_step". */
  path: string;
  reason: string;
}

export interface Layer2Result {
  libraryMismatch: { file: string; current: string } | null;
  couldntUse: CouldntUse[];
  excludedMovements: Set<string>;
  excludedExposures: Set<string>;
  /** Exposures whose load.related_lift is unknown: lens C is skipped, the rest of the exposure is fine. */
  unknownRelatedLift: Set<string>;
  excludedLifts: Set<number>;
  excludedBenchmarks: Set<number>;
}

export function checkLayer2(profile: FitnessProfile, lib: LibraryView): Layer2Result {
  const out: Layer2Result = {
    libraryMismatch: profile.generator.library_version !== lib.version ? { file: profile.generator.library_version, current: lib.version } : null,
    couldntUse: [],
    excludedMovements: new Set(),
    excludedExposures: new Set(),
    unknownRelatedLift: new Set(),
    excludedLifts: new Set(),
    excludedBenchmarks: new Set(),
  };
  const add = (c: CouldntUse) => out.couldntUse.push(c);

  profile.movements.forEach((m, mi) => {
    const ladder = lib.ladders.has(m.slug);
    if (!ladder && !lib.loaded.has(m.slug)) {
      out.excludedMovements.add(m.slug);
      add({ kind: "movement", ref: m.slug, path: `movements.${mi}.slug`, reason: `Not a movement in library ${lib.version}` });
      return;
    }
    m.exposures.forEach((e, ei) => {
      const at = `movements.${mi}.exposures.${ei}`;
      if (ladder) {
        for (const field of ["prescribed_step", "performed_step"] as const) {
          const step = e[field];
          if (step && difficulty(lib, m.slug, step) === null) {
            out.excludedExposures.add(e.exposure_id);
            add({ kind: "exposure", ref: step, path: `${at}.${field}`, reason: `Not a step on the ${m.slug} ladder` });
          }
        }
      }
      const related = e.load?.related_lift;
      if (related && !lib.lifts.has(related)) {
        out.unknownRelatedLift.add(e.exposure_id);
        add({ kind: "related_lift", ref: related, path: `${at}.load.related_lift`, reason: "Not a lift in the library (no % of max for this result)" });
      }
    });
  });

  profile.lifts.forEach((l, i) => {
    if (!lib.lifts.has(l.lift)) {
      out.excludedLifts.add(i);
      add({ kind: "lift", ref: l.lift, path: `lifts.${i}.lift`, reason: "Not a lift in the library" });
    }
  });

  profile.benchmarks.forEach((b, i) => {
    if (b.slug && !lib.benchmarks.has(b.slug)) {
      out.excludedBenchmarks.add(i);
      add({ kind: "benchmark", ref: b.slug, path: `benchmarks.${i}.slug`, reason: "Not a benchmark in the library" });
    }
  });

  // 1.2 (D-154): basic movements are only shown, so an unknown one is listed and otherwise ignored.
  (profile.basic_movements ?? []).forEach((b, i) => {
    if (!lib.basic.has(b.slug)) add({ kind: "basic_movement", ref: b.slug, path: `basic_movements.${i}.slug`, reason: `Not a basic movement in library ${lib.version}` });
  });

  return out;
}
