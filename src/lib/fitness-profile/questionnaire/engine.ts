/**
 * The questionnaire's adaptive engine (Phase Q; docs/how-fit-are-you/plans/questionnaire.md "Adaptive
 * engine", D-093). Pure and deterministic: the same config, answers and flow state give the same next
 * question. No clock (asOf is passed in), no I/O.
 *
 * Uncertainty is the population layer's own (D-048): per skill domain, the posterior variance
 * V = 1 / (Σ precision + 1) from `posterior()` in population/model.ts. An answer's precision is the one the
 * model would give it (METRIC_MAP weight × the primary source's quality weight × match ×
 * SELF_REPORT_PRECISION ÷ itemVariance), computed without the reference tables: the engine needs to know
 * how much an answer would narrow a domain, not where it would land. A ladder answer is a model estimate
 * (D-043). "I don't know", "Never tried" and "Skip" add nothing.
 */
import { referenceSource } from "@/data/reference-data/sources";
import { BUNDLED_MANIFEST } from "@/lib/reference-data/attribution";
import type { About, SelfReport } from "../athlete/local";
import type { LibraryView } from "../library";
import * as P from "../population/config";
import { itemVariance } from "../population/items";
import { posterior } from "../population/model";
import type { DomainKey } from "../population/types";
import type { ProfileResult } from "../score/types";
import * as Q from "./config";
import type { FlowState, FlowStatus } from "./flow";
import { STOP_RULE_MODULES, type ModuleId, type QuestionnaireConfig, type QuestionnaireItem } from "./schema";

/** One result's precision per domain, as the population model would weigh it. */
export interface Contribution {
  precision: Partial<Record<DomainKey, number>>;
  modelEstimate: boolean;
}

/** An imported profile as the engine sees it (gap-filling, D-097). */
export interface Baseline {
  contributions: Contribution[];
  /** Lift, benchmark and ladder slugs the import already has evidence for: never asked again. */
  covered: ReadonlySet<string>;
}

export interface EngineInput {
  config: QuestionnaireConfig;
  lib: LibraryView;
  about: About;
  sr: SelfReport;
  flow: FlowState;
  /** "YYYY-MM-DD": the day the answers are valued on. */
  asOf: string;
  /** "core": the questionnaire; "gaps": a few questions for an imported profile's thin areas (D-097). */
  mode: "core" | "gaps";
  baseline?: Baseline | null;
}

export interface DomainPlan {
  variance: number;
  sd: number;
  /** Every contribution is a model estimate (the population layer's "model-only": always low confidence). */
  modelOnly: boolean;
  hasData: boolean;
}

const SKILLS = P.SKILL_DOMAINS;

// ── Precision of one answer ─────────────────────────────────────────────────────────────────

const qualityCache = new Map<string, number>();
/** The quality weight of a table's source (the registry's `quality_weight`, D-038). */
function tableQuality(tableId: string): number {
  if (!qualityCache.has(tableId)) {
    const entry = BUNDLED_MANIFEST.tables.find((t) => t.table_id === tableId);
    qualityCache.set(tableId, (entry && referenceSource(entry.source_id)?.quality_weight) ?? 0);
  }
  return qualityCache.get(tableId)!;
}

const ageKnown = (about: Pick<About, "age" | "age_group">) => about.age !== null || about.age_group !== null;

/** A compared result's precision per domain (population/items.ts `withPrecision`, without the lookup). */
export function measuredContribution(slug: string, reps: number, date: string, asOf: string, ageGroupKnown: boolean, selfReported: boolean): Contribution | null {
  const def = P.METRIC_MAP[slug];
  if (!def) return null;
  if (def.singlesOnly && reps !== 1) return null; // D-049: no rep conversion for the Olympic lifts
  const variance = itemVariance(def.class, reps, date, asOf).total;
  const match = P.MATCH_MULTIPLIER[ageGroupKnown ? "age" : "all_ages"] * (selfReported ? P.SELF_REPORT_PRECISION : 1);
  const q = tableQuality(def.primary);
  const precision: Contribution["precision"] = {};
  for (const [d, w] of Object.entries(def.weights) as [DomainKey, number][]) if (w > 0) precision[d] = (w * q * match) / variance;
  return { precision, modelEstimate: false };
}

/** A ladder level's model-estimate precision per domain (population/items.ts `movementItems`). */
export function ladderContribution(lib: LibraryView, slug: string): Contribution | null {
  const m = lib.movements.get(slug);
  if (!m || !lib.ladders.has(slug)) return null;
  const precision: Contribution["precision"] = {};
  for (const [libDomain, w] of Object.entries(m.domains ?? {})) {
    const d = P.LIBRARY_DOMAIN_TO_RADAR[libDomain];
    if (d && typeof w === "number" && w > 0) precision[d] = (precision[d] ?? 0) + w / P.MODEL_ESTIMATE_VARIANCE;
  }
  return { precision, modelEstimate: true };
}

const monthDate = (month: string) => `${month}-01`;
const asOfMonth = (asOf: string) => asOf.slice(0, 7);

/** What the answer stores already hold for an item, as the model would weigh it (the strongest entry). */
function storedContribution(input: EngineInput, item: QuestionnaireItem): Contribution | null {
  const { sr, lib, asOf, about } = input;
  const age = ageKnown(about);
  if (item.kind === "ladder") return sr.levels.some((l) => l.slug === item.slug) ? ladderContribution(lib, item.slug!) : null;
  const candidates: Contribution[] = [];
  if (item.kind === "lift") for (const l of sr.lifts.filter((x) => x.lift === item.slug)) {
    const c = measuredContribution(item.slug!, l.reps, monthDate(l.month), asOf, age, true);
    if (c) candidates.push(c);
  }
  if (item.kind === "benchmark") for (const b of sr.benchmarks.filter((x) => x.slug === item.slug && x.division === "rx")) {
    const c = measuredContribution(item.slug!, 1, monthDate(b.month), asOf, age, true);
    if (c) candidates.push(c);
  }
  const total = (c: Contribution) => Object.values(c.precision).reduce((s, p) => s + (p ?? 0), 0);
  return candidates.sort((a, b) => total(b) - total(a))[0] ?? null;
}

/** What answering an item now would add: a fresh single, an Rx result this month, or a ladder level. */
function candidateContribution(input: EngineInput, item: QuestionnaireItem): Contribution | null {
  if (item.kind === "ladder") return ladderContribution(input.lib, item.slug!);
  if (item.kind === "lift" || item.kind === "benchmark") return measuredContribution(item.slug!, 1, monthDate(asOfMonth(input.asOf)), input.asOf, ageKnown(input.about), true);
  if (item.kind === "gate") {
    // A gate is worth its best follow-up (it only unlocks them).
    const best = (item.options ?? [])
      .map((id) => input.config.items.find((x) => x.id === id)!)
      .map((x) => candidateContribution(input, x))
      .filter((c): c is Contribution => c !== null)
      .sort((a, b) => sumPrecision(b) - sumPrecision(a))[0];
    return best ?? null;
  }
  return null;
}

const sumPrecision = (c: Contribution) => SKILLS.reduce((s, d) => s + (c.precision[d] ?? 0), 0);

// ── Domain state ────────────────────────────────────────────────────────────────────────────

function contributions(input: EngineInput): Contribution[] {
  const out = [...(input.baseline?.contributions ?? [])];
  for (const item of input.config.items) {
    if (item.module === "about" || item.module === "tests" || item.kind === "gate") continue;
    if (input.baseline?.covered.has(item.slug!)) continue; // the import's own evidence already counts
    const c = storedContribution(input, item);
    if (c) out.push(c);
  }
  return out;
}

/** Posterior variance per skill domain (D-048), and whether it's model-only (D-043). */
export function planDomains(list: readonly Contribution[]): Record<DomainKey, DomainPlan> {
  const out = {} as Record<DomainKey, DomainPlan>;
  for (const d of SKILLS) {
    const inputs = list.filter((c) => (c.precision[d] ?? 0) > 0).map((c) => ({ z: 0, precision: c.precision[d]!, modelEstimate: c.modelEstimate }));
    const post = posterior(inputs);
    out[d] = { variance: post.variance, sd: post.sd, modelOnly: inputs.length > 0 && inputs.every((i) => i.modelEstimate), hasData: inputs.length > 0 };
  }
  return out;
}

export const domainState = (input: EngineInput) => planDomains(contributions(input));

/** Medium confidence or better, as the population layer decides it (D-052), never for model-only domains. */
const atLeastMedium = (p: DomainPlan) => p.hasData && !p.modelOnly && p.sd <= P.CONFIDENCE_MEDIUM_MAX_SD;

/** How much an item would narrow each domain (V now − V with it). */
function narrowing(input: EngineInput, item: QuestionnaireItem, base: readonly Contribution[], domains: readonly DomainKey[]): number {
  const c = candidateContribution(input, item);
  if (!c) return 0;
  const before = planDomains(base);
  const after = planDomains([...base, c]);
  return domains.reduce((s, d) => s + Math.max(0, before[d].variance - after[d].variance), 0);
}

// ── Item state and eligibility ──────────────────────────────────────────────────────────────

/** Whether the answer stores hold a value for this item (whoever wrote it). */
export function hasValue(input: Pick<EngineInput, "about" | "sr" | "flow">, item: QuestionnaireItem): boolean {
  const { about, sr, flow } = input;
  switch (item.kind) {
    case "persona":
      return (about.persona ?? null) !== null;
    case "sex":
      return about.sex !== null;
    case "age":
      return about.age !== null || about.age_group !== null;
    case "bodyweight":
      return about.bodyweight !== null;
    case "training_days":
      return (about.training_days ?? null) !== null;
    case "training_age":
      return (about.training_age ?? null) !== null;
    case "lift":
      return sr.lifts.some((l) => l.lift === item.slug);
    case "benchmark":
      return sr.benchmarks.some((b) => b.slug === item.slug);
    case "ladder":
      return sr.levels.some((l) => l.slug === item.slug);
    case "gate":
      return flow.gates[item.id] !== undefined;
    case "readiness":
      return (flow.readiness ?? null) !== null;
    case "micro_test":
      return sr.tests.some((t) => t.test === item.test);
  }
}

/** "answered" when a value is stored; otherwise the flow's "I don't know", "Never tried" or "Skip"; null when not visited. */
export function itemState(input: Pick<EngineInput, "about" | "sr" | "flow">, item: QuestionnaireItem): FlowStatus | null {
  if (hasValue(input, item)) return "answered";
  const s = input.flow.statuses[item.id];
  return s && s !== "answered" ? s : null;
}

export function relevance(item: QuestionnaireItem, about: About): number {
  const persona = about.persona ?? null;
  return persona ? item.relevance[persona] ?? 1 : 1;
}

const moduleOf = (config: QuestionnaireConfig, id: ModuleId) => config.modules.find((m) => m.id === id)!;
const moduleIndex = (config: QuestionnaireConfig, id: ModuleId) => config.modules.findIndex((m) => m.id === id);
const itemIndex = (config: QuestionnaireConfig, id: string) => config.items.findIndex((i) => i.id === id);

/** A follow-up is open when its gate's picks include it. */
const gateOpen = (input: EngineInput, item: QuestionnaireItem) => !item.requires || (input.flow.gates[item.requires.gate] ?? []).includes(item.id);

/**
 * The quick tests (D-202): only once the athlete opens them, never for under-18s (the comparisons start at 18), and a
 * test only after the readiness check came back clear.
 */
function testEligible(input: EngineInput, item: QuestionnaireItem): boolean {
  if (!input.flow.opened.includes("tests") || input.about.age_group === "u18" || (input.about.age !== null && input.about.age < 18)) return false;
  if (itemState(input, item) !== null) return false;
  return item.kind === "readiness" || input.flow.readiness === "clear";
}

export const testsOffered = (about: About) => about.age_group !== "u18" && !(about.age !== null && about.age < 18);

function eligible(input: EngineInput, item: QuestionnaireItem): boolean {
  if (item.module === "tests") return testEligible(input, item);
  if (item.module === "about" || itemState(input, item) !== null || !gateOpen(input, item)) return false;
  if (item.slug && input.baseline?.covered.has(item.slug)) return false;
  const opened = input.flow.opened.includes(item.module) || input.flow.focus.includes(item.id);
  if (!moduleOf(input.config, item.module).core && !opened && input.mode !== "gaps") return false;
  return relevance(item, input.about) >= Q.RELEVANCE_MIN || opened || Boolean(item.requires);
}

// ── Gap mode targets ────────────────────────────────────────────────────────────────────────

/** Skills an import leaves thin: no data, model-only or below medium. Only skills answers can lift (MEASURABLE_SKILLS, D-200). */
export function gapTargets(input: EngineInput): DomainKey[] {
  const plan = domainState(input);
  return P.MEASURABLE_SKILLS.filter((d) => !atLeastMedium(plan[d]));
}

const informs = (input: EngineInput, item: QuestionnaireItem, domains: readonly DomainKey[]) => {
  const c = candidateContribution(input, item);
  return Boolean(c) && domains.some((d) => (c!.precision[d] ?? 0) > 0);
};

// ── What to ask next ────────────────────────────────────────────────────────────────────────

/** The value of asking an item now (plans/questionnaire.md "Score"). */
export function itemScore(input: EngineInput, item: QuestionnaireItem, base = contributions(input), domains: readonly DomainKey[] = P.MEASURABLE_SKILLS): number {
  let seconds = item.est_seconds;
  if (item.kind === "gate") seconds += Math.min(...(item.options ?? []).map((id) => input.config.items.find((x) => x.id === id)!.est_seconds));
  return (item.base_value * relevance(item, input.about) * narrowing(input, item, base, domains)) / seconds;
}

function aboutQueue(input: EngineInput): QuestionnaireItem[] {
  const about = input.config.items.filter((i) => i.module === "about" && itemState(input, i) === null);
  // Gap mode asks only for sex, and only when it's missing: everything else is already on the import.
  return input.mode === "gaps" ? about.filter((i) => i.kind === "sex") : about;
}

/** Every question still to ask, best first. */
export function queue(input: EngineInput): QuestionnaireItem[] {
  const about = aboutQueue(input);
  if (input.mode === "gaps" && input.flow.gap_asked.length >= Q.GAP_FILL_MAX) return about;
  const base = contributions(input);
  // Questions are worth what they narrow on the skills answers can lift (MEASURABLE_SKILLS, D-200): a 400 m's small
  // speed weight never makes it outrank a 5 km.
  const targets = input.mode === "gaps" ? gapTargets(input) : P.MEASURABLE_SKILLS;
  if (input.mode === "gaps" && !targets.length) return about;
  // Asked first, in order: what "sharpen" asked for, then the follow-ups of an answered gate.
  const focus = input.flow.focus
    .map((id) => input.config.items.find((i) => i.id === id))
    .filter((i): i is QuestionnaireItem => Boolean(i) && itemState(input, i!) === null && gateOpen(input, i!) && (i!.module !== "tests" || eligible(input, i!)));
  const followUps = input.config.items.filter((i) => i.requires && eligible(input, i) && !focus.includes(i));
  // The quick tests, once opened: the readiness check first, then each test, in config order (D-202).
  const tests = input.config.items.filter((i) => i.module === "tests" && !focus.includes(i) && eligible(input, i));
  const rest = input.config.items
    .filter((i) => i.module !== "tests" && !i.requires && !focus.includes(i) && eligible(input, i))
    .filter((i) => input.mode === "core" || (i.kind !== "gate" && informs(input, i, targets)))
    .map((i) => ({ i, s: itemScore(input, i, base, targets) }))
    .sort((a, b) => b.s - a.s || moduleIndex(input.config, a.i.module) - moduleIndex(input.config, b.i.module) || itemIndex(input.config, a.i.id) - itemIndex(input.config, b.i.id))
    .map((x) => x.i);
  // Until the stop rule is met, each Strength / Engine / Gymnastics module with nothing visited yet offers its
  // best question first, so results are reachable after About you plus three questions (D-093).
  const uncovered = input.mode === "core" ? STOP_RULE_MODULES.filter((m) => !input.config.items.some((i) => i.module === m && itemState(input, i) !== null)) : [];
  const leaders = uncovered.map((m) => rest.find((i) => i.module === m)).filter((i): i is QuestionnaireItem => Boolean(i));
  // Leaders keep their score order, so a runner still hears about the run first.
  const ordered = [...about, ...focus, ...followUps, ...tests, ...rest.filter((i) => leaders.includes(i)), ...rest.filter((i) => !leaders.includes(i))];
  return input.mode === "gaps" ? ordered.slice(0, about.length + Math.max(0, Q.GAP_FILL_MAX - input.flow.gap_asked.length)) : ordered;
}

/**
 * The next screen's questions: one, or on desktop up to `max` of the same group (About you together, or
 * other questions together), in queue order.
 */
export function nextItems(input: EngineInput, max = 1): QuestionnaireItem[] {
  const q = queue(input);
  if (!q.length) return [];
  // The readiness check and each quick test get a screen of their own (instructions, a timer).
  if (q[0].module === "tests") return [q[0]];
  const isAbout = q[0].module === "about";
  return q.filter((i) => i.module !== "tests" && (i.module === "about") === isAbout).slice(0, Math.max(1, max));
}

/** Nothing left to ask in this mode. */
export const finished = (input: EngineInput) => queue(input).length === 0;

/**
 * The core stop rule (plans/questionnaire.md): every About you item answered or skipped, and at least one
 * item visited in each of Strength, Engine and Gymnastics. In gap mode the athlete already has results.
 * A quick-test result also opens the results (D-202): its card in "Among everyone" is the result.
 */
export function stopRuleMet(input: EngineInput): boolean {
  if (input.mode === "gaps") return true;
  const items = input.config.items;
  if (items.some((i) => i.module === "about" && itemState(input, i) === null)) return false;
  if (input.sr.tests.length > 0) return true;
  return STOP_RULE_MODULES.every((m) => items.some((i) => i.module === m && itemState(input, i) !== null));
}

/** "Question k of about n": visited items in this mode, and that plus what's left. */
export function progress(input: EngineInput): { visited: number; total: number } {
  if (input.mode === "gaps") {
    const left = queue(input).length;
    return { visited: input.flow.gap_asked.length, total: input.flow.gap_asked.length + left };
  }
  const counted = input.config.items.filter((i) => i.kind !== "gate" && (moduleOf(input.config, i.module).core || input.flow.opened.includes(i.module)));
  const visited = counted.filter((i) => itemState(input, i) !== null).length;
  return { visited, total: visited + queue(input).filter((i) => i.kind !== "gate").length };
}

// ── Sharpen ─────────────────────────────────────────────────────────────────────────────────

export interface Sharpen {
  domain: DomainKey;
  label: string;
  /** The questions to ask, best first (at most SHARPEN_MAX). */
  items: string[];
}

/**
 * "Answer N more to sharpen <area>": the skill domain still below medium confidence with the most
 * uncertainty that an unasked question can narrow (only MEASURABLE_SKILLS, as in "Add data to see …", D-200). Its questions are picked greedily until it would reach medium, or SHARPEN_MAX.
 */
export function sharpen(input: EngineInput): Sharpen | null {
  const base = contributions(input);
  const plan = planDomains(base);
  const pool = input.config.items.filter(
    (i) =>
      i.module !== "about" &&
      i.module !== "tests" &&
      i.kind !== "gate" &&
      itemState(input, i) === null &&
      gateOpen(input, i) &&
      !(i.slug && input.baseline?.covered.has(i.slug)) &&
      relevance(i, input.about) >= Q.RELEVANCE_MIN
  );
  const domains = P.MEASURABLE_SKILLS.filter((d) => !atLeastMedium(plan[d]))
    .filter((d) => pool.some((i) => !candidateContribution(input, i)?.modelEstimate && (candidateContribution(input, i)?.precision[d] ?? 0) > 0))
    .sort((a, b) => plan[b].variance - plan[a].variance || SKILLS.indexOf(a) - SKILLS.indexOf(b));
  const domain = domains[0];
  if (!domain) return null;
  const chosen: QuestionnaireItem[] = [];
  let current = [...base];
  while (chosen.length < Q.SHARPEN_MAX) {
    const p = planDomains(current)[domain];
    if (atLeastMedium(p)) break;
    const best = pool
      .filter((i) => !chosen.includes(i))
      .map((i) => ({ i, gain: narrowing(input, i, current, [domain]) }))
      .filter((x) => x.gain > 0)
      .sort((a, b) => b.gain - a.gain || itemIndex(input.config, a.i.id) - itemIndex(input.config, b.i.id))[0];
    if (!best) break;
    chosen.push(best.i);
    current = [...current, candidateContribution(input, best.i)!];
  }
  if (!chosen.length) return null;
  return { domain, label: P.domainLabel(domain), items: chosen.map((i) => i.id) };
}

// ── Gap-filling baseline (D-097) ────────────────────────────────────────────────────────────

/**
 * An imported profile's Half 1 result as the engine's baseline: each result the population layer would
 * compare, with its own reps and date, and each movement with a tier. Logged evidence, so no self-report
 * multiplier.
 */
export function baselineFromResult(result: ProfileResult, lib: LibraryView, asOf: string): Baseline {
  const age = result.athlete.age_group !== null;
  const contributions: Contribution[] = [];
  const covered = new Set<string>();
  for (const l of result.lifts) {
    const def = P.METRIC_MAP[l.lift];
    let c: Contribution | null = null;
    if (def?.singlesOnly) {
      const single = l.history.filter((h) => h.made && h.reps === 1 && h.loadLb > 0).sort((a, b) => b.loadLb - a.loadLb)[0];
      if (single) c = measuredContribution(l.lift, 1, single.date, asOf, age, false);
    } else if (def && l.e1rmLb !== null && l.best) c = measuredContribution(l.lift, l.best.reps, l.best.date, asOf, age, false);
    if (c) {
      contributions.push(c);
      covered.add(l.lift);
    }
  }
  const newestEligible = new Map<string, string>();
  for (const b of result.benchmarks) {
    if (!b.slug || !P.METRIC_MAP[b.slug] || b.division !== "rx" || b.canonical === false || b.format === "interval") continue;
    if ((newestEligible.get(b.slug) ?? "") < b.date) newestEligible.set(b.slug, b.date);
  }
  for (const [slug, date] of newestEligible) {
    const c = measuredContribution(slug, 1, date, asOf, age, false);
    if (c) {
      contributions.push(c);
      covered.add(slug);
    }
  }
  for (const m of result.movements) {
    if (!P.TIER_BANDS[m.tier]) continue;
    const c = ladderContribution(lib, m.slug);
    if (c) {
      contributions.push(c);
      covered.add(m.slug);
    }
  }
  return { contributions, covered };
}

// ── Summary ─────────────────────────────────────────────────────────────────────────────────

/** Visited items by module, in config order, for the summary screen. */
export function visited(input: EngineInput): { module: ModuleId; label: string; items: { item: QuestionnaireItem; status: FlowStatus }[] }[] {
  return input.config.modules
    .map((m) => ({
      module: m.id,
      label: m.label,
      items: input.config.items
        .filter((i) => i.module === m.id)
        .map((item) => ({ item, status: itemState(input, item) }))
        .filter((x): x is { item: QuestionnaireItem; status: FlowStatus } => x.status !== null),
    }))
    .filter((g) => g.items.length > 0);
}

/** Deep-dive modules not opened yet, with how many questions they hold for this athlete. */
export function closedModules(input: EngineInput): { module: ModuleId; label: string; count: number }[] {
  return input.config.modules
    .filter((m) => !m.core && !input.flow.opened.includes(m.id) && (m.id !== "tests" || testsOffered(input.about)))
    .map((m) => ({ module: m.id, label: m.label, count: input.config.items.filter((i) => i.module === m.id && itemState(input, i) === null && !(i.slug && input.baseline?.covered.has(i.slug))).length }))
    .filter((m) => m.count > 0);
}
