/**
 * Page copy for the movement pages (/tools/crossfit-movements): everything the pages say that the movement
 * library doesn't hold. All of it is **ShredStack judgment** (D-124), never added to the library, and built
 * only from library fields plus framing words. It must pass the no-shaming word list
 * (tests/movement-pages/copy.test.ts) and say "yet" or "add" where data is missing.
 *
 * Docs: docs/how-fit-are-you/movement-library.md, plan docs/how-fit-are-you/plans/movement-pages.md.
 */
import type { MovementCategory, Prerequisite } from "@/lib/movement-library/schema";
import { CURRENT_STEP_MIN } from "@/lib/fitness-profile/score/config";

export const BASE_PATH = "/tools/crossfit-movements";
export const FITNESS_TEST_PATH = "/tools/fitness-test";
export const movementPath = (slug: string) => `${BASE_PATH}/${slug}`;

/** Plain names for the library's categories (ShredStack wording; the ids are the library's). */
export const CATEGORY_LABELS: Record<MovementCategory, string> = {
  pull: "Pulling",
  "push-inverted": "Upside-down pushing",
  core: "Core",
  "jump-rope": "Jump rope",
  climb: "Climbing",
  "squat-unilateral": "Single-leg",
  push: "Pushing",
  plyometric: "Jumping",
  hold: "Holds",
  "full-body": "Full body",
};

/** How strong a prerequisite's evidence is, from the library's `evidence` field. */
export const EVIDENCE_LABELS: Record<Prerequisite["evidence"], { label: string; detail: string }> = {
  guideline: { label: "Published guideline", detail: "A guideline CrossFit has published, cited below." },
  "coach-consensus": { label: "Coach consensus", detail: "A coach's rule of thumb that CrossFit quotes, cited below." },
  research: { label: "Research", detail: "From a published study, cited below." },
};

const times = (n: number) => (n === 1 ? "once" : n === 2 ? "twice" : `${n} times`);

export const LADDER_COPY = {
  heading: "Scaling ladder",
  lead: "Easiest first. Tap a step for its coaching cue and what comes next.",
  difficultyLabel: "Difficulty",
  difficultyNote: "RX = 100. The order of the steps comes from CrossFit's sources; the numbers are ShredStack judgment.",
  rxBadge: "RX standard",
  rxVariantBadge: "RX variant",
  beyondBadge: "Beyond RX",
  here: "You are here",
  hereNote: "From your How Fit Are You? profile in this browser. It stays on this device.",
  otherNames: "Also called",
  sharedFrom: (name: string) => `Shared with the ${name} ladder`,
  /** D-125: the library has no per-step criteria, so this is one general sentence, with no numbers. */
  nextStep: (next: string) =>
    `Ready to try ${next} when this step feels repeatable: the full range of motion on every rep, at the reps a workout asks for, on more than one day.`,
  nextStepJudgment: "ShredStack judgment, not a CrossFit rule.",
  nextStepPrereqs: "See the prerequisites below for the published guidelines.",
  topOfLadder: "This is the hardest step in the library for this movement.",
  profileRule: `In a How Fit Are You? profile, a step becomes your level once your logged results show it at least ${times(CURRENT_STEP_MIN)}.`,
  cueNotYet: "No cue yet: we're still checking this step against CrossFit's sources.",
  noCue: "No coaching cue for this step yet.",
  drillsLink: "Drills for this movement",
} as const;

export const PAGE_COPY = {
  kicker: "Free tool · CrossFit movement library",
  rxHeading: "The RX standard",
  rxLead: "CrossFit's default standard for this movement, in plain language.",
  findStepHeading: "Not sure which step you're on?",
  findStepBody:
    "How Fit Are You? places you on every ladder from your PushPress history, a few quick questions, or numbers you type in. It's free and works in your browser.",
  findStepCta: "Find your step",
  prereqHeading: "Before you start",
  prereqLead: "What CrossFit's sources suggest having first, with how strong the evidence is.",
  prereqNone: "The library has no prerequisites for this movement yet. Start at the first step of the ladder.",
  drillsHeading: "Drills",
  drillsNone: "No drills in the library for this movement yet.",
  notYetHeading: "Not here yet",
  faqHeading: "FAQ",
  sourcesHeading: "Sources",
  sourcesLead: (version: string) => `From ShredStack's movement library, version ${version}. Every cue and standard on this page comes from it.`,
  moreHeading: (category: string) => `More ${category.toLowerCase()} movements`,
  allMovements: "All movements",
  sourceNote: (publisher: string) => publisher,
} as const;

/** What the pages leave out on purpose (D-126). "Not yet", never "can't". */
export const NOT_YET = {
  openFrequency: "How often it shows up in the CrossFit Open: not added yet. It's being checked against games.crossfit.com first.",
  prevalence: "How many athletes do it RX: coming once CrossFit Open results are added to the library.",
} as const;

/**
 * Steps whose library cue isn't shown yet (D-126). `pis.heel-wrapped` isn't in the cited CrossFit sources
 * (an open item in movement-library.md): the step stays on the ladder, so a profile on it still shows
 * "You are here", but the page doesn't present its cue as coaching until that's confirmed.
 */
export const CUE_NOT_YET: ReadonlySet<string> = new Set(["pis.heel-wrapped"]);

export const INDEX_COPY = {
  searchLabel: "Search movements",
  searchPlaceholder: "Try “t2b”, “muscle-up” or “band”",
  categoryLabel: "Category",
  allCategories: "All",
  results: (n: number, total: number) => (n === total ? `${total} movements` : `${n} of ${total} movements`),
  none: "No movement matches that yet. Try another name, or clear the search.",
  clear: "Clear search",
  steps: (n: number) => `${n} steps`,
  rxIs: (step: string) => `RX: ${step}`,
} as const;

export interface QuickAnswerInput {
  name: string;
  firstStep: string;
  rxStep: string;
  stepsBeforeRx: number;
  beyondRx: number;
  /** Every step shows a cue (none missing or held back). */
  allCued: boolean;
}

/** 40–60 words, answer-first, from library fields only. */
export function quickAnswer({ name, firstStep, rxStep, stepsBeforeRx, beyondRx, allCued }: QuickAnswerInput): string {
  const scale =
    stepsBeforeRx > 0
      ? `${name} scales through ${stepsBeforeRx} step${stepsBeforeRx === 1 ? "" : "s"}, from ${firstStep} up to the RX standard, ${rxStep}`
      : `${name} has no scaled steps in the library yet; the first step is the RX standard, ${rxStep}`;
  const beyond = beyondRx > 0 ? `, with ${beyondRx} beyond-RX step${beyondRx === 1 ? "" : "s"} after it` : "";
  return `${scale}${beyond}. The order follows CrossFit's published progressions and scaling guidance, cited below; the difficulty numbers are ShredStack judgment. ${allCued ? "Each step has a coaching cue." : "Steps have a coaching cue where the library has one."}`;
}

export interface FaqInput {
  name: string;
  standard: string;
  scaledSteps: string[];
  firstNext: { from: string; to: string } | null;
  prerequisites: { label: string; target: string; publisher: string }[];
}

/** The movement page's FAQ: questions are ShredStack's, answers quote the library. */
export function movementFaq({ name, standard, scaledSteps, firstNext, prerequisites }: FaqInput): { q: string; a: string }[] {
  const faq = [{ q: `What is the RX standard for the ${name.toLowerCase()}?`, a: standard }];
  if (scaledSteps.length > 0)
    faq.push({
      q: `How do I scale the ${name.toLowerCase()}?`,
      a: `Use a step below RX on the ladder, easiest first: ${scaledSteps.join("; ")}. Tap a step on the ladder for its coaching cue.`,
    });
  if (firstNext)
    faq.push({
      q: "When am I ready for the next step?",
      a: `For example, after ${firstNext.from}: ${LADDER_COPY.nextStep(firstNext.to).replace(/^R/, "r")} ${LADDER_COPY.nextStepJudgment} ${LADDER_COPY.profileRule}`,
    });
  if (prerequisites.length > 0)
    faq.push({
      q: `What should I be able to do before the ${name.toLowerCase()}?`,
      a: `${prerequisites.map((p) => `${p.label}: ${p.target} (${p.publisher})`).join("; ")}.`,
    });
  faq.push({
    q: "Which step am I on?",
    a: "How Fit Are You? places you on this ladder from your PushPress history or a few quick questions. Once you've used it in this browser, this page marks your step with “You are here”. That's read on your device and never sent.",
  });
  return faq;
}
