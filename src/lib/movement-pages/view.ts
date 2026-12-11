/**
 * Pure page data for the movement pages, built from the movement library bundle only (D-124). Every
 * function takes the library as an argument, so tests can use synthetic fixtures; `bundledMovementLibrary()`
 * (src/lib/movement-pages/bundle.ts) passes the published 2026.12 bundle.
 *
 * Nothing here invents content: names, standards, cues, prerequisites, drills and sources are the library's;
 * framing sentences come from ./copy.ts (ShredStack judgment).
 */
import { normalizePhrase } from "@/lib/movement-library/normalize";
import { MOVEMENT_CATEGORIES, type LadderStep, type Movement, type MovementCategory, type Source } from "@/lib/movement-library/schema";
import { CATEGORY_LABELS, CUE_NOT_YET, EVIDENCE_LABELS, NOT_YET, movementFaq, movementPath, quickAnswer } from "./copy";

/** The slice of the bundle the pages read. */
export interface MovementLibrarySource {
  version: string;
  movements: Movement[];
  tables: { sources: Source[] };
}

// ── Index ──────────────────────────────────────────────────────────────────────────────────────

export interface IndexEntry {
  slug: string;
  name: string;
  href: string;
  category: MovementCategory;
  categoryLabel: string;
  rxStepName: string;
  /** Steps on the ladder (deprecated steps left out). */
  stepCount: number;
  /** Normalized words a search matches: the name, aliases, abbreviations and every step's name and aliases. */
  search: string;
}

export interface CategoryOption {
  id: MovementCategory;
  label: string;
  count: number;
}

const published = (src: MovementLibrarySource) => src.movements.filter((m) => m.status === "published");

/** Every step the movement's ladder shows, refs resolved (see `movementView`). */
function resolvedLadder(src: MovementLibrarySource, m: Movement) {
  const own = new Map<string, { step: LadderStep; movement: Movement }>();
  for (const x of src.movements) for (const e of x.ladder) if (!("ref" in e)) own.set(e.id, { step: e, movement: x });
  return m.ladder
    .map((e) => {
      if (!("ref" in e)) return { step: e, difficulty: e.difficulty, owner: m, shared: false };
      const target = own.get(e.ref);
      if (!target) throw new Error(`${m.slug}: ladder ref ${e.ref} isn't a library step`);
      return { step: target.step, difficulty: e.difficulty, owner: target.movement, shared: true };
    })
    .filter((x) => !x.step.deprecated);
}

export function indexEntries(src: MovementLibrarySource): IndexEntry[] {
  return published(src)
    .map((m) => {
      const ladder = resolvedLadder(src, m);
      const rx = ladder.find((x) => x.step.id === m.rx.step_id);
      const words = [m.name, m.slug, ...m.aliases, ...m.abbreviations, ...ladder.flatMap((x) => [x.step.name, ...x.step.aliases])];
      return {
        slug: m.slug,
        name: m.name,
        href: movementPath(m.slug),
        category: m.category,
        categoryLabel: CATEGORY_LABELS[m.category],
        rxStepName: rx?.step.name ?? m.rx.step_id,
        stepCount: ladder.length,
        search: [...new Set(words.map(normalizePhrase))].join(" | "),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Categories that have at least one movement, in the library's category order. */
export function categoryOptions(entries: IndexEntry[]): CategoryOption[] {
  return MOVEMENT_CATEGORIES.map((id) => ({ id, label: CATEGORY_LABELS[id], count: entries.filter((e) => e.category === id).length })).filter((c) => c.count > 0);
}

/**
 * Entries matching a query and an optional category. Every word of the query must appear in the entry's
 * search text, so "ring mu" finds the ring muscle-up and "t2b" finds toes-to-bar. An empty query matches all.
 */
export function searchEntries(entries: IndexEntry[], query: string, category: MovementCategory | null = null): IndexEntry[] {
  const words = normalizePhrase(query).split(" ").filter(Boolean);
  return entries.filter((e) => (!category || e.category === category) && words.every((w) => e.search.includes(w)));
}

// ── One movement ───────────────────────────────────────────────────────────────────────────────

export interface SourceView {
  id: string;
  title: string;
  publisher: string;
  url: string;
}

export interface StepView {
  id: string;
  name: string;
  /** This ladder's difficulty (0–140, RX = 100; ShredStack judgment). */
  difficulty: number;
  /** The movement's RX step (`rx.step_id`). */
  isRx: boolean;
  /** An alternative RX standard at the same level (e.g. the bar-facing burpee). */
  rxVariantOf: { id: string; name: string } | null;
  beyondRx: boolean;
  /** A step owned by another movement's ladder and reused here. */
  sharedFrom: { slug: string; name: string; href: string } | null;
  /** The library's cue, or null when the step has none or it's held back (`cueNotYet`). */
  cue: string | null;
  cueNotYet: boolean;
  aliases: string[];
  /** The next step up the ladder (a same-level RX variant is skipped), or null at the top. */
  next: { id: string; name: string } | null;
}

export interface PrerequisiteView {
  label: string;
  target: string;
  evidence: Prerequisite["evidence"];
  evidenceLabel: string;
  evidenceDetail: string;
  source: SourceView;
}
type Prerequisite = Movement["prerequisites"][number];

export interface DrillView {
  name: string;
  note: string | null;
  source: SourceView | null;
}

export interface MovementView {
  slug: string;
  name: string;
  href: string;
  category: MovementCategory;
  categoryLabel: string;
  libraryVersion: string;
  quickAnswer: string;
  rx: { stepId: string; stepName: string; standard: string; notes: string | null };
  steps: StepView[];
  prerequisites: PrerequisiteView[];
  drills: DrillView[];
  /** The movement's sources, then any its prerequisites and drills cite, each once. */
  sources: SourceView[];
  /** What isn't on the page yet (D-126). */
  notYet: string[];
  faq: { q: string; a: string }[];
  /** Other published movements in the same category. */
  related: { slug: string; name: string; href: string }[];
}

function sourceView(src: MovementLibrarySource, id: string): SourceView {
  const s = src.tables.sources.find((x) => x.id === id);
  if (!s) throw new Error(`source ${id} isn't in the library's sources table`);
  return { id: s.id, title: s.title, publisher: s.publisher, url: s.url };
}

export function movementView(src: MovementLibrarySource, slug: string): MovementView | null {
  const m = published(src).find((x) => x.slug === slug);
  if (!m) return null;
  const ladder = resolvedLadder(src, m);
  const byId = new Map(ladder.map((x) => [x.step.id, x]));
  /** A same-level alternative of another step on this ladder: never "the next step". */
  const isVariant = (x: (typeof ladder)[number]) => !x.shared && Boolean(x.step.variant_of && byId.has(x.step.variant_of));

  const steps: StepView[] = ladder.map((x, i) => {
    const isRx = x.step.id === m.rx.step_id;
    const base = isVariant(x) ? byId.get(x.step.variant_of!) : undefined;
    const next = ladder.slice(i + 1).find((y) => !isVariant(y));
    const held = CUE_NOT_YET.has(x.step.id);
    return {
      id: x.step.id,
      name: x.step.name,
      difficulty: x.difficulty,
      isRx,
      rxVariantOf: base && !x.shared && x.step.is_rx && !isRx ? { id: base.step.id, name: base.step.name } : null,
      beyondRx: !x.shared && Boolean(x.step.beyond_rx),
      sharedFrom: x.shared ? { slug: x.owner.slug, name: x.owner.name, href: movementPath(x.owner.slug) } : null,
      cue: held ? null : (x.step.cue ?? null),
      cueNotYet: held,
      aliases: x.step.aliases,
      next: next ? { id: next.step.id, name: next.step.name } : null,
    };
  });

  const rxStep = steps.find((s) => s.isRx);
  if (!rxStep) throw new Error(`${m.slug}: RX step ${m.rx.step_id} isn't on its ladder`);
  const rxIndex = steps.indexOf(rxStep);
  const scaled = steps.slice(0, rxIndex).filter((s) => !s.rxVariantOf);
  const beyond = steps.slice(rxIndex + 1).filter((s) => !s.rxVariantOf);

  const prerequisites: PrerequisiteView[] = m.prerequisites.map((p) => ({
    label: p.label,
    target: p.target,
    evidence: p.evidence,
    evidenceLabel: EVIDENCE_LABELS[p.evidence].label,
    evidenceDetail: EVIDENCE_LABELS[p.evidence].detail,
    source: sourceView(src, p.source_id),
  }));
  const drills: DrillView[] = (m.drills ?? []).map((d) => ({ name: d.name, note: d.note ?? null, source: d.source_id ? sourceView(src, d.source_id) : null }));
  const sourceIds = [...new Set([...m.sources, ...m.prerequisites.map((p) => p.source_id), ...(m.drills ?? []).flatMap((d) => (d.source_id ? [d.source_id] : []))])];

  const notYet = [...(m.open_frequency ? [] : [NOT_YET.openFrequency]), NOT_YET.prevalence];
  const firstScaled = scaled[0];
  const name = m.name;

  return {
    slug: m.slug,
    name,
    href: movementPath(m.slug),
    category: m.category,
    categoryLabel: CATEGORY_LABELS[m.category],
    libraryVersion: src.version,
    quickAnswer: quickAnswer({ name, firstStep: steps[0].name, rxStep: rxStep.name, stepsBeforeRx: scaled.length, beyondRx: beyond.length, allCued: steps.every((s) => s.cue) }),
    rx: { stepId: rxStep.id, stepName: rxStep.name, standard: m.rx.standard, notes: m.rx.notes ?? null },
    steps,
    prerequisites,
    drills,
    sources: sourceIds.map((id) => sourceView(src, id)),
    notYet,
    faq: movementFaq({
      name,
      standard: m.rx.standard,
      scaledSteps: scaled.map((s) => s.name),
      firstNext: firstScaled?.next ? { from: firstScaled.name, to: firstScaled.next.name } : null,
      prerequisites: prerequisites.map((p) => ({ label: p.label, target: p.target, publisher: p.source.publisher })),
    }),
    related: published(src)
      .filter((x) => x.category === m.category && x.slug !== m.slug)
      .map((x) => ({ slug: x.slug, name: x.name, href: movementPath(x.slug) }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  };
}

/** Published slugs, for `generateStaticParams` and the sitemap. */
export const movementSlugs = (src: MovementLibrarySource): string[] => published(src).map((m) => m.slug);

/** Every source a published movement cites (the index page's sources), in first-cited order. */
export function librarySources(src: MovementLibrarySource): SourceView[] {
  const ids = new Set<string>();
  for (const m of published(src)) for (const id of [...m.sources, ...m.prerequisites.map((p) => p.source_id), ...(m.drills ?? []).flatMap((d) => (d.source_id ? [d.source_id] : []))]) ids.add(id);
  return [...ids].map((id) => sourceView(src, id));
}
