/**
 * A pure, browser-safe view of the movement library for validation and scoring. Built from the
 * published bundle (public/data/movement-library/<version>.json) in the browser, or from
 * getLibrary() + LIBRARY_CONFIG.version on the server. Same data either way.
 *
 * `ladders` matches the PushPress MCP's Library.ladders exactly: every ladder entry in file order
 * (a { ref } reuses another ladder's step at THIS ladder's difficulty), deprecated steps included.
 */
import type { BasicMovement, Benchmark, LadderStep, Lift, LoadedMovement, Movement, Tables } from "@/lib/movement-library/schema";

export interface LibrarySource {
  version: string;
  movements: Movement[];
  tables: Tables;
}

export interface LadderEntryView {
  id: string;
  difficulty: number;
  name: string;
  isRx: boolean;
  beyondRx: boolean;
  /** The movement whose ladder defines the step (differs from the ladder's movement for a ref). */
  owner: string;
}

export interface LibraryView {
  version: string;
  movements: Map<string, Movement>;
  /** slug → entries, easiest first (file order). */
  ladders: Map<string, LadderEntryView[]>;
  /** step id → its own definition and owning movement. */
  steps: Map<string, { step: LadderStep; movement: string }>;
  loaded: Map<string, LoadedMovement>;
  /** Basic movements (library 2027.02 on, D-151); empty for older bundles. */
  basic: Map<string, BasicMovement>;
  lifts: Map<string, Lift>;
  benchmarks: Map<string, Benchmark>;
  alias_to_step: Record<string, string[]>;
  alias_to_movement: Record<string, string>;
  alias_to_lift: Record<string, string>;
}

export function buildLibraryView(src: LibrarySource & { indexes?: { alias_to_step: Record<string, string[]>; alias_to_movement: Record<string, string>; alias_to_lift: Record<string, string> } }): LibraryView {
  const published = src.movements.filter((m) => m.status === "published");
  const steps = new Map<string, { step: LadderStep; movement: string }>();
  for (const m of published) for (const e of m.ladder) if (!("ref" in e)) steps.set(e.id, { step: e, movement: m.slug });
  const ladders = new Map<string, LadderEntryView[]>();
  for (const m of published) {
    ladders.set(
      m.slug,
      m.ladder.map((e) => {
        if ("ref" in e) {
          const target = steps.get(e.ref);
          return { id: e.ref, difficulty: e.difficulty, name: target?.step.name ?? e.ref, isRx: false, beyondRx: false, owner: target?.movement ?? m.slug };
        }
        return { id: e.id, difficulty: e.difficulty, name: e.name, isRx: e.is_rx, beyondRx: Boolean(e.beyond_rx), owner: m.slug };
      })
    );
  }
  return {
    version: src.version,
    movements: new Map(published.map((m) => [m.slug, m])),
    ladders,
    steps,
    loaded: new Map(src.tables.loaded_movements.map((l) => [l.slug, l])),
    basic: new Map((src.tables.basic_movements ?? []).map((b) => [b.slug, b])),
    lifts: new Map(src.tables.lifts.map((l) => [l.slug, l])),
    benchmarks: new Map(src.tables.benchmarks.map((b) => [b.slug, b])),
    alias_to_step: src.indexes?.alias_to_step ?? {},
    alias_to_movement: src.indexes?.alias_to_movement ?? {},
    alias_to_lift: src.indexes?.alias_to_lift ?? {},
  };
}

/** Difficulty of a step on this movement's ladder (MCP Library.difficulty). */
export function difficulty(lib: LibraryView, slug: string, stepId: string | null | undefined): number | null {
  if (!stepId) return null;
  return lib.ladders.get(slug)?.find((e) => e.id === stepId)?.difficulty ?? null;
}

export const rxStep = (lib: LibraryView, slug: string): string | null => lib.movements.get(slug)?.rx.step_id ?? null;
export const isLadderMovement = (lib: LibraryView, slug: string) => lib.ladders.has(slug);
export const isLoadedMovement = (lib: LibraryView, slug: string) => lib.loaded.has(slug);
