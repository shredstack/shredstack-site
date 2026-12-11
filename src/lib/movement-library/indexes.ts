/**
 * Precomputed alias indexes (spec §5): phrase → step ids / movement / loaded movement / lift /
 * benchmark. Built from the movement and table data, so the MCP only does lookups.
 *
 * alias_to_step also maps each movement-level phrase ("pull ups", "t2b") to that movement's RX step,
 * so a phrase that names a movement in one ladder and a step in another ("c2b" in a bar muscle-up
 * ladder) shows up as ambiguous and must be declared with ambiguous_with on both steps.
 */
import type { Library } from "./load";
import { phraseVariants } from "./normalize";
import { isRef, type Indexes } from "./schema";

export interface IndexBuild {
  indexes: Indexes;
  /** Phrase collisions that the data doesn't declare. Empty when the library is valid. */
  conflicts: string[];
}

type Origin = { phrase: string; where: string };

class SingleIndex {
  private readonly map = new Map<string, { value: string; origin: Origin }>();
  constructor(
    private readonly name: string,
    private readonly conflicts: string[]
  ) {}
  add(phrase: string, value: string, where: string) {
    for (const key of phraseVariants(phrase)) {
      const prior = this.map.get(key);
      if (!prior) this.map.set(key, { value, origin: { phrase, where } });
      else if (prior.value !== value)
        this.conflicts.push(
          `${this.name}: "${key}" maps to both "${prior.value}" (from "${prior.origin.phrase}" in ${prior.origin.where}) and "${value}" (from "${phrase}" in ${where})`
        );
    }
  }
  toObject(): Record<string, string> {
    return Object.fromEntries([...this.map].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, v.value]));
  }
}

export function buildIndexes(library: Library): IndexBuild {
  const conflicts: string[] = [];
  const { movements, tables } = library;
  const published = movements.filter((m) => m.status === "published");

  // ── Steps ────────────────────────────────────────────────────────────────────────────────
  const stepMap = new Map<string, Map<string, Origin>>();
  const addStep = (phrase: string, stepId: string, where: string) => {
    for (const key of phraseVariants(phrase)) {
      const ids = stepMap.get(key) ?? new Map<string, Origin>();
      if (!ids.has(stepId)) ids.set(stepId, { phrase, where });
      stepMap.set(key, ids);
    }
  };
  const ambiguity = new Map<string, Set<string>>();
  for (const m of published) {
    for (const phrase of [m.name, m.slug, ...m.aliases, ...m.abbreviations]) addStep(phrase, m.rx.step_id, `${m.slug} (movement name/alias)`);
    for (const entry of m.ladder) {
      if (isRef(entry)) continue;
      ambiguity.set(entry.id, new Set(entry.ambiguous_with ?? []));
      if (entry.deprecated) continue;
      for (const phrase of entry.aliases) addStep(phrase, entry.id, entry.id);
    }
  }
  for (const a of tables.abbreviations) if (a.step_id) addStep(a.abbr, a.step_id, `abbreviations "${a.abbr}"`);

  for (const [key, ids] of stepMap) {
    if (ids.size < 2) continue;
    const list = [...ids.keys()];
    const undeclared: string[] = [];
    for (const a of list) for (const b of list) if (a !== b && !ambiguity.get(a)?.has(b)) undeclared.push(`${a} → ${b}`);
    if (undeclared.length)
      conflicts.push(
        `alias_to_step: "${key}" matches ${list.join(", ")} (${[...ids.values()].map((o) => `"${o.phrase}" in ${o.where}`).join("; ")}); declare ambiguous_with on both steps or change the alias (missing: ${undeclared.join(", ")})`
      );
  }
  const alias_to_step = Object.fromEntries(
    [...stepMap].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, ids]) => [k, [...ids.keys()].sort()])
  );

  // ── Movements, loaded movements, lifts, benchmarks ───────────────────────────────────────
  const movementIdx = new SingleIndex("alias_to_movement", conflicts);
  for (const m of published) for (const p of [m.name, m.slug, ...m.aliases, ...m.abbreviations]) movementIdx.add(p, m.slug, m.slug);
  for (const a of tables.abbreviations) if (a.movement_slug && !a.step_id) movementIdx.add(a.abbr, a.movement_slug, `abbreviations "${a.abbr}"`);

  const loadedIdx = new SingleIndex("alias_to_loaded_movement", conflicts);
  for (const l of tables.loaded_movements) for (const p of [l.name, l.slug, ...l.aliases]) loadedIdx.add(p, l.slug, l.slug);
  for (const a of tables.abbreviations) if (a.loaded_slug) loadedIdx.add(a.abbr, a.loaded_slug, `abbreviations "${a.abbr}"`);

  // Basic movements (D-151). A basic phrase may also be a step alias ("ring row"): a step alias reads what
  // was done when a ladder movement was prescribed, a basic alias names what was prescribed (D-152). It
  // must never also name a ladder movement or a loaded movement, or a prescription would be ambiguous.
  const basicIdx = new SingleIndex("alias_to_basic_movement", conflicts);
  const basic = tables.basic_movements ?? [];
  for (const b of basic) for (const p of [b.name, b.slug, ...b.aliases]) basicIdx.add(p, b.slug, b.slug);
  const movementKeys = movementIdx.toObject();
  const loadedKeys = loadedIdx.toObject();
  for (const [key, slug] of Object.entries(basicIdx.toObject())) {
    if (movementKeys[key]) conflicts.push(`alias_to_basic_movement: "${key}" (${slug}) also names the ladder movement ${movementKeys[key]}`);
    if (loadedKeys[key]) conflicts.push(`alias_to_basic_movement: "${key}" (${slug}) also names the loaded movement ${loadedKeys[key]}`);
  }

  const liftIdx = new SingleIndex("alias_to_lift", conflicts);
  for (const l of tables.lifts) for (const p of [l.name, l.slug, ...l.aliases]) liftIdx.add(p, l.slug, l.slug);
  for (const a of tables.abbreviations) if (a.lift_slug) liftIdx.add(a.abbr, a.lift_slug, `abbreviations "${a.abbr}"`);

  const benchmarkIdx = new SingleIndex("alias_to_benchmark", conflicts);
  for (const b of tables.benchmarks) for (const p of [b.name, b.slug, ...b.aliases]) benchmarkIdx.add(p, b.slug, b.slug);

  return {
    indexes: {
      alias_to_step,
      alias_to_movement: movementIdx.toObject(),
      alias_to_loaded_movement: loadedIdx.toObject(),
      ...(tables.basic_movements ? { alias_to_basic_movement: basicIdx.toObject() } : {}),
      alias_to_lift: liftIdx.toObject(),
      alias_to_benchmark: benchmarkIdx.toObject(),
    },
    conflicts,
  };
}
