/**
 * Community data points (spec §7) derived from a scored profile: the only thing that leaves the browser
 * when the athlete opts in. Numbers + a month, never dates, comments, excerpts, evidence or ids. Pure.
 */
import type { Contribution, ContributionPoint } from "../contribution";
import { bodyweightBand } from "../contribution";
import { monthOf } from "./decay";
import { MODEL_VERSION } from "./config";
import type { ProfileResult } from "./types";

/** A benchmark score as one number: time in seconds, rounds+reps as rounds×1000+reps, otherwise the number. */
export function benchmarkValue(score: string, scoreType: string): number | null {
  const s = score.trim();
  if (scoreType === "time") {
    const m = /^(?:(\d+):)?(\d{1,3}):(\d{2})(?:\.\d+)?$/.exec(s);
    if (!m) return null;
    return Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]);
  }
  if (scoreType === "rounds_reps") {
    const m = /^(\d+)\s*\+\s*(\d+)$/.exec(s);
    if (m) return Number(m[1]) * 1000 + Number(m[2]);
    return /^\d+$/.test(s) ? Number(s) * 1000 : null;
  }
  const n = /^(\d+(?:\.\d+)?)(?:\s*(?:reps?|cal|lb|lbs|m))?$/i.exec(s);
  return n ? Number(n[1]) : null;
}

const better = (a: number, b: number, scoreType: string) => (scoreType === "time" ? b < a : b > a);

export function contributionPoints(result: ProfileResult): ContributionPoint[] {
  const points: ContributionPoint[] = [];

  for (const m of result.movements) {
    if (m.tier === "not_enough_evidence" || !m.currentStep || m.readiness === null || !m.newestDate) continue;
    points.push({ kind: "movement_level", key: m.slug, step_id: m.currentStep.id, value: m.readiness, division: null, month: monthOf(m.newestDate), confidence: m.confidence, evidence_count: m.usable });
  }
  for (const l of result.loaded) {
    if (l.lensB === null || !l.newestDate) continue;
    points.push({ kind: "load_lens_b", key: l.slug, step_id: null, value: l.lensB, division: null, month: monthOf(l.newestDate), confidence: l.confidence, evidence_count: l.usable });
  }
  for (const l of result.lifts) {
    if (l.e1rmLb === null || !l.best) continue;
    points.push({ kind: "lift_e1rm", key: l.lift, step_id: null, value: Math.round(l.e1rmLb * 10) / 10, division: null, month: monthOf(l.best.date), confidence: l.stale ? "low" : "medium", evidence_count: l.history.filter((h) => h.made).length });
  }
  const bestBench = new Map<string, { value: number; date: string; division: string; slug: string; n: number }>();
  for (const b of result.benchmarks) {
    if (!b.slug) continue;
    const v = benchmarkValue(b.score, b.scoreType);
    if (v === null) continue;
    const key = `${b.slug}|${b.division}`;
    const prior = bestBench.get(key);
    if (!prior || better(prior.value, v, b.scoreType)) bestBench.set(key, { value: v, date: b.date, division: b.division, slug: b.slug, n: (prior?.n ?? 0) + 1 });
    else prior.n++;
  }
  for (const b of bestBench.values()) {
    points.push({ kind: "benchmark", key: b.slug, step_id: null, value: b.value, division: b.division as ContributionPoint["division"], month: monthOf(b.date), confidence: "high", evidence_count: b.n });
  }
  const opens = new Set<string>();
  for (const o of result.open) {
    if (o.totalReps === null || opens.has(`${o.openId}|${o.division}`)) continue;
    opens.add(`${o.openId}|${o.division}`);
    points.push({ kind: "open_score", key: o.openId, step_id: null, value: o.totalReps, division: o.division as ContributionPoint["division"], month: monthOf(o.date), confidence: o.totalRepsSource === "unknown" ? "low" : "high", evidence_count: 1 });
  }
  return points;
}

/** The full POST body for /api/fitness-profile/contributions. `athlete.sex` and `age_group` must be set. */
export function buildContribution(result: ProfileResult, contributionId: string): Contribution | null {
  const { sex, age_group, bodyweight, units } = result.athlete;
  if (!sex || !age_group) return null;
  return {
    contribution_id: contributionId,
    athlete: { sex, age_group, bodyweight_band: bodyweightBand(bodyweight, units) },
    model_version: MODEL_VERSION,
    library_version: result.libraryVersion,
    points: contributionPoints(result).slice(0, 500),
  };
}
