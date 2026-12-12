/**
 * The domain model (D-048 to D-053): a normal–normal posterior per domain in z-space, the overall likely
 * range, and "most room to grow". Formulas and their evidence: docs/how-fit-are-you/scoring-model.md
 * ("Domain scores", "Overall likely range", "Most room to grow") and research.md §5. Pure.
 */
import { normCdf } from "@/lib/reference-data/lookup";
import type { LibraryView } from "../library";
import type { Sex } from "../score/types";
import * as C from "./config";
import * as T from "./copy";
import type { Confidence, DomainKey, DomainScore, OverallResult, PopulationItem, RoomToGrowResult } from "./types";

const pct = (z: number) => 100 * normCdf(z);

export function confidenceOf(sd: number, modelOnly: boolean): Confidence {
  if (modelOnly) return "low";
  if (sd <= C.CONFIDENCE_HIGH_MAX_SD) return "high";
  if (sd <= C.CONFIDENCE_MEDIUM_MAX_SD) return "medium";
  return "low";
}

/**
 * The posterior for one domain from (z, precision, isModelEstimate) inputs:
 *   θ̂ = Σ π·z / (Σ π + 1),  V = 1 / (Σ π + 1)   (prior N(0, 1): the population)
 * Model estimates together add at most MODEL_ESTIMATE_MAX_PRECISION, scaled down proportionally (D-043).
 */
export function posterior(inputs: readonly { z: number; precision: number; modelEstimate: boolean }[]) {
  const estimateTotal = inputs.filter((i) => i.modelEstimate).reduce((s, i) => s + i.precision, 0);
  const scale = estimateTotal > C.MODEL_ESTIMATE_MAX_PRECISION ? C.MODEL_ESTIMATE_MAX_PRECISION / estimateTotal : 1;
  const effective = inputs.map((i) => (i.modelEstimate ? i.precision * scale : i.precision));
  const total = effective.reduce((s, p) => s + p, 0);
  const theta = inputs.reduce((s, i, k) => s + effective[k] * i.z, 0) / (total + C.PRIOR_PRECISION);
  const variance = 1 / (total + C.PRIOR_PRECISION);
  return { theta, variance, sd: Math.sqrt(variance), effective, total };
}

/** Domain scores. A domain no item feeds is null ("No data yet"): never 50, never in the overall. */
export function domainScores(items: readonly PopulationItem[]): { domains: Record<DomainKey, DomainScore | null>; items: PopulationItem[] } {
  const feeding = items.filter((i) => (i.status === "ok" || i.status === "estimate") && i.z !== null);
  const capped = new Map(items.map((i) => [i.id, { ...i, precision: { ...i.precision } }]));
  const domains = {} as Record<DomainKey, DomainScore | null>;
  for (const def of C.DOMAIN_DEFS) {
    const contributing = feeding.filter((i) => (i.precision[def.key] ?? 0) > 0);
    if (!contributing.length) {
      domains[def.key] = null;
      continue;
    }
    const post = posterior(contributing.map((i) => ({ z: i.z!, precision: i.precision[def.key]!, modelEstimate: i.status === "estimate" })));
    contributing.forEach((i, k) => (capped.get(i.id)!.precision[def.key] = post.effective[k]));
    const modelOnly = contributing.every((i) => i.status === "estimate");
    domains[def.key] = {
      key: def.key,
      label: def.label,
      group: def.group,
      theta: post.theta,
      variance: post.variance,
      sd: post.sd,
      percentile: pct(post.theta),
      range: [pct(post.theta - C.LIKELY_RANGE_SE * post.sd), pct(post.theta + C.LIKELY_RANGE_SE * post.sd)],
      confidence: confidenceOf(post.sd, modelOnly),
      modelOnly,
      precision: post.total,
      contributors: contributing
        .map((i, k) => ({
          itemId: i.id,
          name: i.name,
          precision: post.effective[k],
          share: post.total > 0 ? post.effective[k] / post.total : 0,
          percentile: i.status === "estimate" ? i.modelEstimate!.point : i.comparison!.percentile,
          modelEstimate: i.status === "estimate",
        }))
        .sort((a, b) => b.share - a.share || (a.itemId < b.itemId ? -1 : 1)),
    };
  }
  return { domains, items: items.map((i) => capped.get(i.id)!) };
}

const atLeastMedium = (d: DomainScore | null): d is DomainScore => d !== null && !d.modelOnly && (d.confidence === "high" || d.confidence === "medium");

/** Skill domains that count toward the overall range and "most room to grow" (D-051, D-053). */
export const qualifyingDomains = (domains: Record<DomainKey, DomainScore | null>) => C.SKILL_DOMAINS.map((k) => domains[k]).filter(atLeastMedium);

/**
 * D-051: C = mean θ̂ of the qualifying skill domains, SE_C = √(Σ V)/m, both divided by
 * S = √((1 + (m − 1)·r̄)/m); shown as 100·Φ((C ± SE_C)/S), ends rounded outward to OVERALL_ROUND_TO.
 */
export function overallRange(qualifying: readonly Pick<DomainScore, "theta" | "variance">[]) {
  const m = qualifying.length;
  const c = qualifying.reduce((s, d) => s + d.theta, 0) / m;
  const se = Math.sqrt(qualifying.reduce((s, d) => s + d.variance, 0)) / m;
  const S = Math.sqrt((1 + (m - 1) * C.DOMAIN_CORRELATION) / m);
  const lowRaw = pct((c - C.LIKELY_RANGE_SE * se) / S);
  const highRaw = pct((c + C.LIKELY_RANGE_SE * se) / S);
  const step = C.OVERALL_ROUND_TO;
  const low = Math.max(C.OVERALL_BOUNDS[0], Math.floor(lowRaw / step) * step);
  const high = Math.min(C.OVERALL_BOUNDS[1], Math.ceil(highRaw / step) * step);
  return { center: c, se, S, lowRaw, highRaw, low, high };
}

/** What to add next for a domain: the metrics that inform it most per result (weight ÷ base variance), derived from the metric map. */
export function suggestionsFor(domain: DomainKey): string[] {
  return Object.entries(C.METRIC_MAP)
    .filter(([, d]) => (d.weights[domain] ?? 0) > 0)
    .sort(([a, x], [b, y]) => (y.weights[domain]! / C.ITEM_VARIANCE[y.class]) - (x.weights[domain]! / C.ITEM_VARIANCE[x.class]) || (a < b ? -1 : 1))
    .map(([slug]) => slug);
}

export function overall(domains: Record<DomainKey, DomainScore | null>, items: readonly PopulationItem[], lib: LibraryView, sex: Sex | null, ageGroup: string | null): OverallResult {
  const q = qualifyingDomains(domains);
  if (q.length >= C.OVERALL_MIN_DOMAINS && sex) {
    const r = overallRange(q);
    return { status: "ok", low: r.low, high: r.high, domains: q.map((d) => d.key), text: T.overallText(r.low, r.high, sex, ageGroup) };
  }
  // Without sex nothing can be compared, so that's the one thing to add.
  if (!sex) return { status: "not_enough_data", text: `${T.OVERALL_NOT_ENOUGH} ${T.reasonText("needs_sex", { name: "", slug: "", kind: "lift" })}`, suggestions: [] };
  // The two most useful additions: domains closest to medium first, each its most informative metric the athlete doesn't have yet.
  const have = new Set(items.filter((i) => i.status === "ok").map((i) => i.key));
  // Only skills more data can lift (MEASURABLE_SKILLS, D-200).
  const missing = C.MEASURABLE_SKILLS.filter((k) => !atLeastMedium(domains[k])).sort(
    (a, b) => (domains[b]?.precision ?? 0) - (domains[a]?.precision ?? 0) || C.SKILL_DOMAINS.indexOf(a) - C.SKILL_DOMAINS.indexOf(b)
  );
  const picks: string[] = [];
  for (const d of missing) {
    const slug = suggestionsFor(d).find((s) => !have.has(s) && !picks.includes(s));
    if (slug) picks.push(slug);
    if (picks.length >= C.ADD_SUGGESTIONS) break;
  }
  const suggestions = picks.map((slug) => {
    const def = C.METRIC_MAP[slug];
    const name = lib.lifts.get(slug)?.name ?? lib.benchmarks.get(slug)?.name ?? slug;
    return T.suggestionFor(slug, name, def.class, Boolean(def.singlesOnly));
  });
  return { status: "not_enough_data", text: `${T.OVERALL_NOT_ENOUGH}${suggestions.length ? ` ${T.suggestionsText(suggestions)}` : ""}`, suggestions };
}

/**
 * D-053: the qualifying skill domain with the lowest θ̂. It "stands out" when its gap to the mean of the
 * others exceeds STANDS_OUT_SE standard errors of that gap: SE² = V_low + Σ V_others / (m − 1)².
 */
export function roomToGrow(domains: Record<DomainKey, DomainScore | null>, items: readonly PopulationItem[]): RoomToGrowResult {
  const q = qualifyingDomains(domains);
  if (q.length < C.OVERALL_MIN_DOMAINS) return { status: "not_enough_data", heading: T.ROOM_NOT_ENOUGH_HEADING, text: T.ROOM_NOT_ENOUGH };
  const low = [...q].sort((a, b) => a.theta - b.theta || C.SKILL_DOMAINS.indexOf(a.key) - C.SKILL_DOMAINS.indexOf(b.key))[0];
  const others = q.filter((d) => d.key !== low.key);
  const gap = others.reduce((s, d) => s + d.theta, 0) / others.length - low.theta;
  const seGap = Math.sqrt(low.variance + others.reduce((s, d) => s + d.variance, 0) / others.length ** 2);
  const p = Math.round(low.percentile);
  if (gap > C.STANDS_OUT_SE * seGap) {
    // Name its lowest-percentile measured result carrying enough of the domain's precision (never a model estimate).
    const named = low.contributors.filter((c) => !c.modelEstimate && c.share >= C.NAMED_RESULT_MIN_SHARE).sort((a, b) => a.percentile - b.percentile || (a.itemId < b.itemId ? -1 : 1))[0];
    const item = named ? items.find((i) => i.id === named.itemId) : undefined;
    return {
      status: "stands_out",
      domain: low.key,
      label: low.label,
      percentile: p,
      namedItemId: item?.id ?? null,
      heading: T.roomHeading(low.label),
      text: T.roomText(p, item ? T.namedResult(item.name, item.valueText) : null),
    };
  }
  return { status: "close_together", domain: low.key, label: low.label, percentile: p, heading: T.CLOSE_TOGETHER_HEADING, text: T.closeTogetherText(low.label, p) };
}

/**
 * "Add data to see …": skills more data can lift (MEASURABLE_SKILLS, D-200) with no data, only model estimates, or low
 * confidence; never shown as a weakness. The other skills show "not measured yet" or "Model estimate" on the radar.
 */
export function addData(domains: Record<DomainKey, DomainScore | null>): { domains: DomainKey[]; text: string } | null {
  const keys = C.MEASURABLE_SKILLS.filter((k) => {
    const d = domains[k];
    return d === null || d.modelOnly || d.confidence === "low";
  });
  return keys.length ? { domains: keys, text: T.addDataText(keys.map(C.domainLabel)) } : null;
}
