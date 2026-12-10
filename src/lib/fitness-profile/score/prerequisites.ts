/**
 * Which library prerequisites the data can check (spec §8.3): a prerequisite whose label names a library
 * step or lift. Labels are free text, so they are resolved through the library's own alias index with
 * fixed rules (no hand-kept mapping to drift):
 *   1. the label without parentheticals, then without a leading "good"/"unbroken";
 *   2. among the candidate steps: the movement's own steps (easiest first), else the one candidate that is
 *      some movement's RX step, else the easiest when all candidates share one ladder; otherwise unresolved.
 * tests/fitness-profile/score.test.ts pins the resolved mapping, so a library change that moves it shows up.
 *
 * Only "have you done it at that level" is checkable; rep targets ("15 unbroken") are not, and the note says so.
 */
import { normalizePhrase } from "@/lib/movement-library/normalize";
import { difficulty, type LibraryView } from "../library";

const QUALIFIER = /^(good|unbroken)\s+/i;

function easiest(lib: LibraryView, ids: string[]): string {
  const owner = (id: string) => lib.steps.get(id)?.movement ?? "";
  return [...ids].sort((a, b) => (difficulty(lib, owner(a), a) ?? 0) - (difficulty(lib, owner(b), b) ?? 0) || (a < b ? -1 : 1))[0];
}

export function resolvePrerequisite(lib: LibraryView, movementSlug: string, label: string): { kind: "step"; stepId: string } | { kind: "lift"; lift: string } | null {
  const base = label.replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
  for (const phrase of [base, base.replace(QUALIFIER, "")]) {
    const key = normalizePhrase(phrase);
    const lift = lib.alias_to_lift[key];
    if (lift) return { kind: "lift", lift };
    const candidates = (lib.alias_to_step[key] ?? []).filter((id) => lib.steps.has(id));
    if (!candidates.length) continue;
    const own = candidates.filter((id) => lib.steps.get(id)!.movement === movementSlug);
    if (own.length) return { kind: "step", stepId: easiest(lib, own) };
    const rx = candidates.filter((id) => [...lib.movements.values()].some((m) => m.rx.step_id === id));
    if (rx.length === 1) return { kind: "step", stepId: rx[0] };
    const owners = new Set(candidates.map((id) => lib.steps.get(id)!.movement));
    if (owners.size === 1) return { kind: "step", stepId: easiest(lib, candidates) };
  }
  return null;
}
