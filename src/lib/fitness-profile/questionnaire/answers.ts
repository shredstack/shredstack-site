/**
 * Writing questionnaire answers into the shared stores (D-091), and reading them back for the summary.
 * Pure: callers pass the stores and get new ones.
 *
 * - Lifts and benchmarks go to ft.selfReport.v1 with id `q-<item id>` and origin "questionnaire": one
 *   entry per item, replaced when the answer changes. Manual entries are never touched.
 * - A level replaces that movement's level (one per movement, as in manual entry).
 * - "I don't know", "Never tried" and "Skip" remove the questionnaire's own entry for the item and write
 *   nothing else: no evidence, so nothing can read as a limit.
 * - About you answers patch the shared "About you".
 */
import { ageGroupForAge } from "../athlete/about";
import type { About, SelfReport, SelfReportBenchmark, SelfReportLevel, SelfReportLift } from "../athlete/local";
import type { LibraryView } from "../library";
import { microTestValueText } from "../microtests";
import { type FlowState, type FlowStatus, visit } from "./flow";
import type { QuestionnaireItem } from "./schema";

export const entryId = (item: Pick<QuestionnaireItem, "id">) => `q-${item.id}`;

export type LiftAnswer = Pick<SelfReportLift, "reps" | "load" | "unit" | "month" | "max_effort">;
export type BenchmarkAnswer = Pick<SelfReportBenchmark, "division" | "score" | "month">;
export type LevelAnswer = Pick<SelfReportLevel, "step_id" | "rx_frequency" | "month">;

const stamp = (sr: SelfReport, nowIso: string): SelfReport => ({ ...sr, updated_at: nowIso });

export function writeLift(sr: SelfReport, item: QuestionnaireItem, a: LiftAnswer, nowIso: string): SelfReport {
  const id = entryId(item);
  return stamp({ ...sr, lifts: [...sr.lifts.filter((l) => l.id !== id), { id, lift: item.slug!, ...a, origin: "questionnaire" }] }, nowIso);
}

export function writeBenchmark(sr: SelfReport, item: QuestionnaireItem, a: BenchmarkAnswer, nowIso: string): SelfReport {
  const id = entryId(item);
  return stamp({ ...sr, benchmarks: [...sr.benchmarks.filter((b) => b.id !== id), { id, slug: item.slug!, ...a, score: a.score.trim(), origin: "questionnaire" }] }, nowIso);
}

export function writeLevel(sr: SelfReport, item: QuestionnaireItem, a: LevelAnswer, nowIso: string): SelfReport {
  return stamp({ ...sr, levels: [...sr.levels.filter((l) => l.slug !== item.slug), { slug: item.slug!, ...a, origin: "questionnaire" }] }, nowIso);
}

/** A quick test's result (D-202): one per test, replaced when it's done again. On this device only. */
export function writeTest(sr: SelfReport, item: QuestionnaireItem, value: number, month: string, nowIso: string): SelfReport {
  return stamp({ ...sr, tests: [...sr.tests.filter((t) => t.test !== item.test), { test: item.test!, value, month }] }, nowIso);
}

/** The readiness check's outcome: only "clear" or "stop", never which item applied (D-092). */
export function writeReadiness(flow: FlowState, item: QuestionnaireItem, outcome: "clear" | "stop", nowIso: string, gapMode = false): FlowState {
  return { ...visit(flow, item.id, "answered", nowIso, gapMode), readiness: outcome };
}

/** Remove what the questionnaire itself wrote for an item (never a manual entry). */
export function clearItem(sr: SelfReport, item: QuestionnaireItem, nowIso: string): SelfReport {
  const id = entryId(item);
  return stamp(
    {
      ...sr,
      lifts: sr.lifts.filter((l) => l.id !== id),
      benchmarks: sr.benchmarks.filter((b) => b.id !== id),
      levels: item.kind === "ladder" ? sr.levels.filter((l) => !(l.slug === item.slug && l.origin === "questionnaire")) : sr.levels,
      tests: item.kind === "micro_test" ? sr.tests.filter((t) => t.test !== item.test) : sr.tests,
    },
    nowIso
  );
}

/** Remove everything the questionnaire wrote ("Start over"), quick-test results included. Manual entries stay. */
export function clearQuestionnaire(sr: SelfReport, nowIso: string): SelfReport {
  return stamp(
    {
      ...sr,
      lifts: sr.lifts.filter((l) => l.origin !== "questionnaire"),
      benchmarks: sr.benchmarks.filter((b) => b.origin !== "questionnaire"),
      levels: sr.levels.filter((l) => l.origin !== "questionnaire"),
      tests: [],
    },
    nowIso
  );
}

/** An item that holds only an entry the athlete typed elsewhere (manual entry): edited there, not here. */
export function answeredElsewhere(sr: SelfReport, item: QuestionnaireItem): boolean {
  const id = entryId(item);
  if (item.kind === "lift") return sr.lifts.some((l) => l.lift === item.slug) && !sr.lifts.some((l) => l.id === id);
  if (item.kind === "benchmark") return sr.benchmarks.some((b) => b.slug === item.slug) && !sr.benchmarks.some((b) => b.id === id);
  if (item.kind === "ladder") return sr.levels.some((l) => l.slug === item.slug && l.origin !== "questionnaire");
  return false;
}

/** "I don't know", "Never tried" or "Skip": the questionnaire's own entry goes, and the flow records the status. */
export function markNoAnswer(sr: SelfReport, flow: FlowState, item: QuestionnaireItem, status: Exclude<FlowStatus, "answered">, nowIso: string, gapMode = false) {
  return { sr: clearItem(sr, item, nowIso), flow: visit(flow, item.id, status, nowIso, gapMode) };
}

/** A gate's picks (follow-up item ids); an empty pick list is a valid answer ("none of these"). */
export function writeGate(flow: FlowState, item: QuestionnaireItem, picks: readonly string[], nowIso: string, gapMode = false): FlowState {
  const allowed = new Set(item.options ?? []);
  const next = visit(flow, item.id, "answered", nowIso, gapMode);
  return { ...next, gates: { ...next.gates, [item.id]: picks.filter((p) => allowed.has(p)) } };
}

/** About you, patched. An exact age sets its age group (as manual entry and the server do). */
export function aboutPatch(about: About, patch: Partial<About>): About {
  const next = { ...about, ...patch };
  if (patch.age !== undefined && patch.age !== null) next.age_group = (ageGroupForAge(patch.age) as About["age_group"]) ?? next.age_group;
  if (next.age_group !== "u18" || next.age !== null) next.is_13_or_older = next.age_group === "u18" && next.age === null ? next.is_13_or_older : null;
  return next;
}

export const PERSONA_LABELS: Record<NonNullable<About["persona"]>, string> = {
  crossfit: "CrossFit or functional fitness classes",
  gym: "Weights or machines at a gym",
  endurance: "Mostly running, cycling, rowing or swimming",
  sport: "Team or court sports, martial arts, climbing",
  new: "Just starting out, or not training regularly",
};

export const TRAINING_AGE_LABELS: Record<NonNullable<About["training_age"]>, string> = {
  lt_6mo: "Less than 6 months",
  "6_24mo": "6 months to 2 years",
  "2_5yr": "2 to 5 years",
  "5yr_plus": "More than 5 years",
};

export const STATUS_TEXT: Record<Exclude<FlowStatus, "answered">, string> = {
  dont_know: "I don't know",
  never_tried: "Never tried",
  skipped: "Skipped",
};

/** The answer as one line, for the summary. */
export function answerText(item: QuestionnaireItem, about: About, sr: SelfReport, flow: FlowState, lib: LibraryView, gateLabels: Record<string, string>): string {
  const latest = <T extends { month: string }>(xs: T[]) => [...xs].sort((a, b) => (a.month < b.month ? 1 : -1))[0];
  switch (item.kind) {
    case "persona":
      return about.persona ? PERSONA_LABELS[about.persona] : "";
    case "sex":
      return about.sex === "female" ? "Women" : about.sex === "male" ? "Men" : "";
    case "age":
      return about.age !== null ? `${about.age}` : about.age_group ?? "";
    case "bodyweight":
      return about.bodyweight !== null ? `${about.bodyweight} ${about.units}` : "";
    case "training_days":
      return about.training_days != null ? `${about.training_days} days a week` : "";
    case "training_age":
      return about.training_age ? TRAINING_AGE_LABELS[about.training_age] : "";
    case "lift": {
      const l = sr.lifts.find((x) => x.id === entryId(item)) ?? latest(sr.lifts.filter((x) => x.lift === item.slug));
      return l ? `${l.reps} × ${l.load} ${l.unit} · ${l.month}${l.max_effort ? "" : " · not a max effort"}` : "";
    }
    case "benchmark": {
      const b = sr.benchmarks.find((x) => x.id === entryId(item)) ?? latest(sr.benchmarks.filter((x) => x.slug === item.slug));
      return b ? `${b.score} · ${b.division === "rx" ? "Rx" : "Scaled"} · ${b.month}` : "";
    }
    case "ladder": {
      const v = sr.levels.find((x) => x.slug === item.slug);
      const step = v ? (lib.ladders.get(item.slug!) ?? []).find((s) => s.id === v.step_id) : null;
      return step ? `${step.name}${step.isRx && v!.rx_frequency ? ` · RX ${v!.rx_frequency === "most" ? "most of the time" : "sometimes"}` : ""}` : "";
    }
    case "gate": {
      const picks = flow.gates[item.id] ?? [];
      return picks.length ? picks.map((p) => gateLabels[p] ?? p).join(", ") : "None of these";
    }
    case "readiness":
      return flow.readiness === "clear" ? "None of these apply today" : flow.readiness === "stop" ? "Something applies: tests skipped today" : "";
    case "micro_test": {
      const t = sr.tests.find((x) => x.test === item.test);
      return t ? `${microTestValueText(t.test, t.value)} · ${t.month}` : "";
    }
  }
}
