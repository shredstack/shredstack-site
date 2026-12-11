/**
 * Cross-file rules for the movement library (spec §4.1 "Validation rules" plus table integrity).
 * Returns readable issue strings; an empty array means the library is valid.
 */
import { buildIndexes } from "./indexes";
import type { Library } from "./load";
import { normalizeSignal } from "./normalize";
import { isRef, type LadderStep } from "./schema";

const DOMAIN_SUM_TOLERANCE = 0.02;

export function validateLibrary(library: Library): string[] {
  const issues: string[] = [];
  const { movements, tables } = library;
  const dupes = <T>(items: T[], key: (t: T) => string, label: string) => {
    const seen = new Set<string>();
    for (const item of items) {
      const k = key(item);
      if (seen.has(k)) issues.push(`${label} "${k}" is used more than once`);
      seen.add(k);
    }
  };

  // ── Sources ──────────────────────────────────────────────────────────────────────────────
  dupes(tables.sources, (s) => s.id, "sources: id");
  const sourceIds = new Set(tables.sources.map((s) => s.id));
  const checkSource = (id: string, where: string) => {
    if (!sourceIds.has(id)) issues.push(`${where}: source_id "${id}" isn't in tables/sources.yaml`);
  };

  // ── Movements and steps ──────────────────────────────────────────────────────────────────
  dupes(movements, (m) => m.slug, "movements: slug");
  dupes(movements, (m) => m.prefix, "movements: prefix");

  const owned = new Map<string, { step: LadderStep; movement: string }>();
  for (const m of movements) {
    for (const entry of m.ladder) {
      if (isRef(entry)) continue;
      const where = `${m.slug}: step ${entry.id}`;
      if (owned.has(entry.id)) issues.push(`${where}: step id is also used in ${owned.get(entry.id)!.movement} (step ids must be unique across the library)`);
      else owned.set(entry.id, { step: entry, movement: m.slug });
      if (entry.id.split(".")[0] !== m.prefix) issues.push(`${where}: id must start with the movement prefix "${m.prefix}."`);
    }
  }

  for (const m of movements) {
    const at = (s: string) => `${m.slug}: ${s}`;
    const ladderIds = m.ladder.map((e) => (isRef(e) ? e.ref : e.id));
    dupes(ladderIds.map((id) => ({ id })), (x) => x.id, at("ladder entry"));

    // RX: exactly one step is rx.step_id, it's this movement's own step, and it has is_rx.
    const rxStep = m.ladder.find((e) => !isRef(e) && e.id === m.rx.step_id) as LadderStep | undefined;
    if (!rxStep) issues.push(at(`rx.step_id "${m.rx.step_id}" must be one of this movement's own ladder steps`));
    else if (!rxStep.is_rx) issues.push(at(`rx step ${rxStep.id} must have is_rx: true`));
    const rxDifficulty = rxStep?.difficulty ?? 100;

    let prev: { id: string; difficulty: number } | null = null;
    for (const entry of m.ladder) {
      if (isRef(entry)) {
        const target = owned.get(entry.ref);
        if (!target) issues.push(at(`ref "${entry.ref}" isn't a step in any movement`));
        else if (target.movement === m.slug) issues.push(at(`ref "${entry.ref}" points at this movement's own step; list the step directly`));
        if (prev && !(entry.difficulty > prev.difficulty))
          issues.push(at(`difficulty must increase along the ladder: ${entry.ref} (${entry.difficulty}) after ${prev.id} (${prev.difficulty})`));
        prev = { id: entry.ref, difficulty: entry.difficulty };
        continue;
      }
      const s = entry;
      const where = at(`step ${s.id}`);
      if (s.is_rx && s.id !== m.rx.step_id && !s.variant_of)
        issues.push(`${where}: only rx.step_id (${m.rx.step_id}) may have is_rx: true, unless the step is a variant_of it`);
      if (s.variant_of) {
        const idx = ladderIds.indexOf(s.variant_of);
        if (idx < 0 || idx >= ladderIds.indexOf(s.id)) issues.push(`${where}: variant_of "${s.variant_of}" must be an earlier step in this ladder`);
      }
      if (s.difficulty > rxDifficulty && !s.beyond_rx && !s.variant_of) issues.push(`${where}: difficulty ${s.difficulty} is above RX (${rxDifficulty}), so set beyond_rx: true`);
      if (s.beyond_rx && !(s.difficulty > rxDifficulty)) issues.push(`${where}: beyond_rx: true needs a difficulty above RX (${rxDifficulty})`);
      if (s.deprecated) {
        if (!s.replaced_by) issues.push(`${where}: a deprecated step needs replaced_by`);
        else if (!owned.has(s.replaced_by) || owned.get(s.replaced_by)!.step.deprecated)
          issues.push(`${where}: replaced_by "${s.replaced_by}" must be a step that isn't deprecated`);
        continue; // retired steps keep their place but don't take part in ordering
      } else if (s.replaced_by) issues.push(`${where}: replaced_by only applies to deprecated steps`);
      if (prev) {
        const equalVariant = s.variant_of !== undefined && s.difficulty === prev.difficulty;
        if (!(s.difficulty > prev.difficulty) && !equalVariant)
          issues.push(`${where}: difficulty must increase along the ladder: ${s.difficulty} after ${prev.id} (${prev.difficulty})`);
      }
      prev = { id: s.id, difficulty: s.difficulty };
      for (const other of s.ambiguous_with ?? []) {
        if (other === s.id) issues.push(`${where}: ambiguous_with lists itself`);
        else if (!owned.has(other)) issues.push(`${where}: ambiguous_with "${other}" isn't a step`);
        else if (!(owned.get(other)!.step.ambiguous_with ?? []).includes(s.id))
          issues.push(`${where}: ambiguous_with "${other}", so ${other} must list ${s.id} too`);
      }
    }

    const sum = Object.values(m.domains).reduce((a, b) => a + (b ?? 0), 0);
    if (Math.abs(sum - 1) > DOMAIN_SUM_TOLERANCE) issues.push(at(`domains sum to ${sum.toFixed(2)}; they should sum to about 1`));

    for (const id of m.sources) checkSource(id, at("sources"));
    m.prerequisites.forEach((p, i) => checkSource(p.source_id, at(`prerequisites[${i}]`)));
    m.drills?.forEach((d, i) => d.source_id && checkSource(d.source_id, at(`drills[${i}]`)));
    if (m.open_frequency) {
      checkSource(m.open_frequency.source_id, at("open_frequency"));
      if (m.open_frequency.appearances > m.open_frequency.of_opens) issues.push(at("open_frequency.appearances can't exceed of_opens"));
    }
  }

  // ── Tables ───────────────────────────────────────────────────────────────────────────────
  const movementSlugs = new Map(movements.map((m) => [m.slug, m]));
  const liftSlugs = new Set(tables.lifts.map((l) => l.slug));
  const loadedSlugs = new Set(tables.loaded_movements.map((l) => l.slug));
  dupes(tables.lifts, (l) => l.slug, "lifts: slug");
  dupes(tables.loaded_movements, (l) => l.slug, "loaded-movements: slug");
  dupes(tables.benchmarks, (b) => b.slug, "benchmarks: slug");
  dupes(tables.abbreviations, (a) => a.abbr.toLowerCase(), "abbreviations: abbr");

  for (const a of tables.abbreviations) {
    const where = `abbreviations "${a.abbr}"`;
    if (a.movement_slug && !movementSlugs.has(a.movement_slug)) issues.push(`${where}: movement_slug "${a.movement_slug}" isn't a movement`);
    if (a.step_id) {
      const target = owned.get(a.step_id);
      if (!target) issues.push(`${where}: step_id "${a.step_id}" isn't a step`);
      else if (a.movement_slug && target.movement !== a.movement_slug)
        issues.push(`${where}: step_id "${a.step_id}" belongs to ${target.movement}, not ${a.movement_slug}`);
    }
    if (a.loaded_slug && !loadedSlugs.has(a.loaded_slug)) issues.push(`${where}: loaded_slug "${a.loaded_slug}" isn't in loaded-movements`);
    if (a.lift_slug && !liftSlugs.has(a.lift_slug)) issues.push(`${where}: lift_slug "${a.lift_slug}" isn't in lifts`);
  }

  for (const id of tables.bands.source_ids) checkSource(id, "bands");
  dupes(tables.bands.words, (w) => w.word.toLowerCase(), "bands: word");
  for (const map of tables.bands.step_map) {
    const m = movementSlugs.get(map.movement_slug);
    if (!m) {
      issues.push(`bands: step_map movement "${map.movement_slug}" isn't a movement`);
      continue;
    }
    const ladder = new Set(m.ladder.map((e) => (isRef(e) ? e.ref : e.id)));
    for (const level of ["light", "medium", "heavy", "xheavy", "unspecified"] as const)
      for (const id of map[level]) if (!ladder.has(id)) issues.push(`bands: ${map.movement_slug}.${level} "${id}" isn't in that movement's ladder`);
  }

  for (const l of tables.loaded_movements) {
    checkSource(l.source_id, `loaded-movements ${l.slug}`);
    if (l.related_lift && !liftSlugs.has(l.related_lift)) issues.push(`loaded-movements ${l.slug}: related_lift "${l.related_lift}" isn't in lifts`);
  }
  for (const b of tables.benchmarks) checkSource(b.source_id, `benchmarks ${b.slug}`);

  // Basic movements (D-151): a slug of its own, a source, domains that sum to about 1, and a related step that exists.
  const basic = tables.basic_movements ?? [];
  dupes(basic, (b) => b.slug, "basic-movements: slug");
  for (const b of basic) {
    const where = `basic-movements ${b.slug}`;
    checkSource(b.source_id, where);
    if (movementSlugs.has(b.slug)) issues.push(`${where}: slug is also a ladder movement`);
    if (loadedSlugs.has(b.slug)) issues.push(`${where}: slug is also a loaded movement`);
    if (b.related_step && !owned.has(b.related_step)) issues.push(`${where}: related_step "${b.related_step}" isn't a step`);
    else if (b.related_step && owned.get(b.related_step)!.step.deprecated) issues.push(`${where}: related_step "${b.related_step}" is retired`);
    dupes(b.measures.map((m) => ({ m })), (x) => x.m, `${where}: measures`);
    const sum = Object.values(b.domains).reduce((a, c) => a + (c ?? 0), 0);
    if (Math.abs(sum - 1) > DOMAIN_SUM_TOLERANCE) issues.push(`${where}: domains sum to ${sum.toFixed(2)}; they should sum to about 1`);
  }

  for (const kind of ["pr", "struggle", "pain"] as const) {
    dupes(tables.signals[kind].map((p) => ({ p })), (x) => x.p, `signals.${kind}`);
    for (const phrase of tables.signals[kind])
      if (normalizeSignal(phrase) !== phrase) issues.push(`signals.${kind}: "${phrase}" must be written normalized, as "${normalizeSignal(phrase)}"`);
  }

  // ── Aliases (after the rest, so ids are known to exist) ──────────────────────────────────
  if (!issues.length) issues.push(...buildIndexes(library).conflicts);
  return issues;
}
