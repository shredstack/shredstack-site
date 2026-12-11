/**
 * Every string the population layer can produce. Rules (docs/how-fit-are-you/product.md#copy-rules-all-paths):
 * no shaming words, missing-data messages say "yet" or "add", and every percentile says who the group is.
 * tests/fitness-profile/population-copy.test.ts scans all of it.
 */
import { AGE_GROUPS } from "@/lib/fitness-test/config";
import type { Level } from "@/lib/reference-data/lookup";
import type { ItemReason } from "./types";

/** D-059, shown once at the top of the profile. */
export const POPULATION_CAVEAT =
  "You're compared with people who signed up for the CrossFit Open and kept a Games profile (2015), a keener crowd than most gyms, so the middle of this group is a solid place to be.";

export const ROOM_TO_GROW_HEADING = "Most room to grow";
export const LOADING_TEXT = "Loading comparison data…";
export const NO_DATA_YET = "No data yet";

export type Sex = "female" | "male";
const sexNoun = (sex: Sex) => (sex === "female" ? "women" : "men");

export function ordinal(n: number): string {
  const r = Math.round(n);
  const mod100 = r % 100;
  const suffix = mod100 >= 11 && mod100 <= 13 ? "th" : r % 10 === 1 ? "st" : r % 10 === 2 ? "nd" : r % 10 === 3 ? "rd" : "th";
  return `${r}${suffix}`;
}

/** Whole percentile for display, never 0 or 100. */
export const shownPercentile = (p: number) => Math.min(99, Math.max(1, Math.round(p)));

const thousands = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

/** A table row's age label in words: "35–39", "55 and over", "of all ages", "under 18". */
export function ageWords(ageGroup: string): string {
  if (ageGroup === "all") return "of all ages";
  if (ageGroup === "u18") return "under 18";
  const plus = /^(\d+)\+$/.exec(ageGroup);
  if (plus) return `${plus[1]} and over`;
  const known = AGE_GROUPS.find((g) => g.key === ageGroup);
  return known ? known.label : ageGroup.replace("-", "–");
}

export const bandWords = (bwBand: string) => bwBand.replace(/^(\d+)-(\d+)lb$/, "$1–$2 lb");

/** "women 35–39, 140–149 lb · CrossFit Games athletes (2015 profiles) · n = 790" (D-047; built from the lookup, never typed). */
export function comparedWithLine(sex: Sex, ageGroup: string, bwBand: string | null, populationLabel: string, n: number): string {
  return `${sexNoun(sex)} ${ageWords(ageGroup)}${bwBand ? `, ${bandWords(bwBand)}` : ""} · ${populationLabel} · n = ${thousands(n)}`;
}

/** The plain-language verdict that leads a percentile card (product.md copy rules). */
export function headline(percentile: number, clamped: "below_range" | "above_range" | null, lowerBound: boolean): string {
  const p = shownPercentile(percentile);
  if (clamped === "above_range") return `Top ${Math.max(1, 100 - p)}%`;
  if (clamped === "below_range") return `Ahead of fewer than ${p}%`;
  return lowerBound ? `At least the ${ordinal(p)} percentile` : `${ordinal(p)} percentile`;
}

export const LOWER_BOUND_NOTE = "From a class set that wasn't a max effort, so your real level is at least this.";

/**
 * Notes for a coarser match than the athlete's own group, and what adding a detail would improve.
 * `athleteAge` is the athlete's age group key or null; `rowAge` the row used.
 */
export function matchNotes(o: {
  sex: Sex;
  level: Level;
  athleteAge: string | null;
  rowAge: string;
  rowIsOldest: boolean;
  rowIsYoungest: boolean;
  usesBodyweight: boolean;
  bodyweightKnown: boolean;
  rowBand: string | null;
}): string[] {
  const out: string[] = [];
  const who = sexNoun(o.sex);
  if ((o.level === "age" || o.level === "age_bw") && o.athleteAge && o.rowAge !== o.athleteAge) {
    out.push(`Compared with ${who} ${ageWords(o.rowAge)}: this dataset has too few ${who} ${ageWords(o.athleteAge)} for their own group.`);
  }
  if ((o.level === "nearest_age" || o.level === "nearest_age_bw") && o.athleteAge) {
    const g = AGE_GROUPS.find((x) => x.key === o.athleteAge);
    const older = g ? g.min >= 35 : false;
    const which = o.rowIsOldest && older ? "the oldest group in this dataset" : o.rowIsYoungest && !older ? "the youngest group in this dataset" : "the closest age group in this dataset";
    const errsLow = (o.rowIsOldest && older) || (o.rowIsYoungest && o.athleteAge === "u18");
    out.push(
      `Compared with ${who} ${ageWords(o.rowAge)}, ${which}: it has no row for ${who} ${ageWords(o.athleteAge)}.${errsLow ? " That group is a little " + (older ? "younger" : "older") + ", so if anything this understates you." : ""}`
    );
  }
  if ((o.level === "all_ages" || o.level === "all_ages_bw") && !o.athleteAge) {
    out.push(`Compared with ${who} of all ages. Add your age group for a closer comparison.`);
  }
  if ((o.level === "all_ages" || o.level === "all_ages_bw") && o.athleteAge) {
    out.push(`Compared with ${who} of all ages: this dataset has no age groups for this yet.`);
  }
  if (o.usesBodyweight && !o.bodyweightKnown) out.push("Add your bodyweight to compare with people your size.");
  if (o.usesBodyweight && o.bodyweightKnown && !o.rowBand) out.push("Too few people in your bodyweight band yet, so this uses all bodyweights.");
  return out;
}

/** Context lines (D-047): shown beside the primary percentile, never in a domain. */
/** "Raw powerlifters" → "raw powerlifters"; a name ("ShredStack athletes") keeps its capital. */
const inSentence = (label: string) => (/^ShredStack\b/.test(label) ? label : `${label.charAt(0).toLowerCase()}${label.slice(1)}`);
export const contextText = (populationLabel: string, headlineText: string) => `Among ${inSentence(populationLabel)}: ${headlineText}`;
export const contextLoadingText = (populationLabel: string) => `Among ${inSentence(populationLabel)}: loading…`;

// ── Community percentiles (D-106) ───────────────────────────────────────────────────────────

const nCount = (n: number) => thousands(n);
/** The badge on a community percentile: "Community · n = 45" or "Community · early read · n = 14". */
export const communityBadge = (n: number, early: boolean) => `Community · ${early ? "early read · " : ""}n = ${nCount(n)}`;
/** Under an early read. Says why it moves and that it doesn't count yet. */
export const communityEarlyNote = (n: number) =>
  `Early read: ${nCount(n)} ShredStack athletes so far, so this can move a lot as more people add results. It doesn't count toward your profile yet.`;
/** Once, near the top of the profile, when community data feeds a result. */
export const COMMUNITY_NOTE =
  "Results marked Community compare you with ShredStack athletes who chose to save their logged results: a smaller group that grows every night.";

/** A table that didn't load (product.md "Loading"). Never shown as a low score. */
export const loadFailedText = (populationLabel: string) => `Couldn't load the ${populationLabel} comparison.`;
export const RETRY_LABEL = "Retry";
export const LEFT_OUT_UNTIL_LOADED = "Results that need it are left out of your profile until it loads, so nothing counts against you.";
export const RADAR_LEGEND = "Dashed ring = 50th percentile. Hollow points are low confidence; a gap means no data yet.";
export const RADAR_NO_DATA = "no data yet";
export const overallFromText = (labels: string[]) => `From ${labels.length} areas with medium or high confidence: ${labels.join(", ")}. A range, not one number: it narrows as you add results.`;
export const fallbackNote = (fromLabel: string) => `The ${fromLabel} comparison didn't load, so this uses the 2017 profiles instead.`;

const MONO_NO_DATA = /^(row|ski|bike)-/;

/** Why a result has no percentile. Every one says "yet" or "add" (product.md copy rules). */
export function reasonText(reason: ItemReason, o: { name: string; slug: string; kind: "lift" | "benchmark" | "movement" }): string {
  switch (reason) {
    case "no_reference":
      if (o.kind === "lift") return "No population data for this lift yet.";
      if (MONO_NO_DATA.test(o.slug)) return "No population data for rowing, ski or bike yet.";
      return "No population data for this benchmark yet.";
    case "needs_sex":
      // Every path has an "About you" (import review, manual entry, questionnaire), so name that, not a screen (D-086).
      return "Add your sex in About you to compare with women or men.";
    case "singles_only":
      return `${o.name} percentiles use 1-rep maxes only. Add a 1-rep max to compare it.`;
    case "no_short_set":
      return "Add a 1-rep max, or a set of 5 reps or fewer, to compare this lift.";
    case "scaled":
      return "Scaled results stay in your history. Add an Rx result of the workout as written to get a percentile.";
    case "modified":
      return "A modified version stays in your history. Add a result of the workout as written to get a percentile.";
    case "interval":
      return "Interval pieces stay in your history. Add a single effort to get a percentile.";
    case "unreadable":
      return "This score couldn't be read as a time or rep count yet, so it stays in your history.";
    case "no_slug":
      return "Not matched to a named benchmark yet, so it stays in your history.";
    case "not_enough_evidence":
      return "Not enough evidence yet. Add more results for this movement.";
  }
}

// ── Domains, overall, most room to grow ─────────────────────────────────────────────────────

export const domainNoDataText = (label: string) => `${label}: ${NO_DATA_YET}.`;
export const modelEstimateText = (band: readonly [number, number]) => `Counts toward your profile as a model estimate: about the ${ordinal(band[0])}–${ordinal(band[1])} percentile for this tier.`;
export const ENGINE_LEAD = "Runs are compared with the groups below. Interval pieces stay in your history.";
export const BENCHMARKS_LEAD = "Your best Rx result of each workout as written gets a percentile. Scaled results stay in your history and are never compared with Rx.";
export const MODEL_ONLY_NOTE = "Model estimate from your readiness tiers. It stays low confidence until there's population data for gymnastics.";

/** "about the 40th–55th percentile of women 35–39 in the groups we compare you with" (D-051). */
export function overallText(low: number, high: number, sex: Sex, ageGroup: string | null): string {
  const who = `${sexNoun(sex)}${ageGroup ? ` ${ageWords(ageGroup)}` : ""}`;
  return `About the ${ordinal(low)}–${ordinal(high)} percentile of ${who} in the groups we compare you with.`;
}
export const OVERALL_NOT_ENOUGH = "Not enough data for an overall range yet.";
export const suggestionsText = (items: string[]) =>
  items.length === 0 ? "" : items.length === 1 ? `The most useful thing to add: ${items[0]}.` : `The two most useful things to add: ${items[0]} and ${items[1]}.`;

export const roomHeading = (label: string) => `${ROOM_TO_GROW_HEADING}: ${label}`;
export const roomText = (p: number, named: string | null) =>
  `(~${ordinal(p)}).${named ? ` ${named} is the lowest result in it.` : ""} That's where focused work will move your profile most.`;
export const CLOSE_TOGETHER_HEADING = "Your areas are close together.";
export const closeTogetherText = (label: string, p: number) => `The lowest right now is ${label} (~${ordinal(p)}).`;
export const ROOM_NOT_ENOUGH_HEADING = ROOM_TO_GROW_HEADING;
export const ROOM_NOT_ENOUGH = "Not enough data to pick an area yet. Add results in at least three areas to see this.";

export const addDataText = (labels: string[]) => `Add data to see ${labels.length <= 1 ? labels.join("") : `${labels.slice(0, -1).join(", ")} and ${labels[labels.length - 1]}`}.`;

/** "Your snatch (85 lb)" */
export const namedResult = (name: string, valueText: string | null) => `Your ${name.charAt(0).toLowerCase()}${name.slice(1)}${valueText ? ` (${valueText})` : ""}`;

/** What to add, per metric (used by "the two most useful things to add"). */
export function suggestionFor(slug: string, name: string, cls: "lift" | "benchmark" | "run", singlesOnly: boolean): string {
  if (cls === "lift") return singlesOnly ? `a 1-rep max ${name.toLowerCase()}` : `a ${name.toLowerCase()} max (1 to 5 reps)`;
  if (cls === "run") return `a ${name.replace(/^Run /, "")} run time`;
  return slug === "fight-gone-bad" ? `an Rx ${name} score` : `an Rx ${name} time`;
}
