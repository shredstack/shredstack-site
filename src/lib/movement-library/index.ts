/**
 * Typed accessors for the app (server-side / build-time only: reads YAML from disk). The movement
 * pages and the fitness-profile scorer use these; the PushPress MCP uses the published bundle.
 */
import { LIBRARY_CONFIG } from "@/data/movement-library/library.config";
import { buildIndexes } from "./indexes";
import { loadLibrary, type Library } from "./load";
import { normalizePhrase } from "./normalize";
import { isRef, type Indexes, type LadderStep, type Movement, type Source } from "./schema";

export { LIBRARY_CONFIG };
export type { Library };
export * from "./schema";
export { normalizePhrase, phraseVariants } from "./normalize";

let cache: { library: Library; indexes: Indexes } | null = null;

function state() {
  if (!cache) {
    const library = loadLibrary();
    cache = { library, indexes: buildIndexes(library).indexes };
  }
  return cache;
}

export const getLibrary = (): Library => state().library;
export const getIndexes = (): Indexes => state().indexes;

/** Published movements, in file (slug) order. */
export const getMovements = (): Movement[] => getLibrary().movements.filter((m) => m.status === "published");
export const getMovement = (slug: string): Movement | undefined => getMovements().find((m) => m.slug === slug);

/** A step by id, with the movement that owns it. */
export function getStep(id: string): { step: LadderStep; movement: Movement } | undefined {
  for (const movement of getLibrary().movements)
    for (const entry of movement.ladder) if (!isRef(entry) && entry.id === id) return { step: entry, movement };
  return undefined;
}

/** A movement's ladder with shared steps resolved; `difficulty` is this ladder's value. */
export function getLadder(slug: string): (LadderStep & { owner: string })[] {
  const movement = getMovement(slug);
  if (!movement) return [];
  return movement.ladder.map((entry) => {
    if (!isRef(entry)) return { ...entry, owner: movement.slug };
    const target = getStep(entry.ref)!;
    return { ...target.step, difficulty: entry.difficulty, is_rx: false, beyond_rx: undefined, owner: target.movement.slug };
  });
}

/** Candidate step ids for a phrase ("Box MU" → ["rmu.box"]). More than one = ambiguous. */
export const lookupStep = (phrase: string): string[] => getIndexes().alias_to_step[normalizePhrase(phrase)] ?? [];
/** Movement slug for a phrase ("T2B" → "toes-to-bar"). */
export const lookupMovement = (phrase: string): string | undefined => getIndexes().alias_to_movement[normalizePhrase(phrase)];

export const getSource = (id: string): Source | undefined => getLibrary().tables.sources.find((s) => s.id === id);
