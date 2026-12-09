/**
 * Puts every layer together for one athlete and event: what the summary API returns and what
 * the KiviWellness export snapshots (spec §8, §10). Pure: the caller supplies percentiles.
 */
import { DOMAINS, EARLY_MIN_N, MIN_N, TEST_IDS, TESTS, UNMEASURED_SKILLS, type TestId } from "./config";
import { anyEarly, noData, type TestPercentiles } from "./percentile";
import { balanceNotes, componentPoints, domainScores, overallPercentile, weakestLink } from "./profile";
import {
  bodyweightRatio,
  estimateTotal,
  layerA,
  layerD,
  originalTotal,
  scoreFormula,
  scoreTest,
  variantLabel,
  type AthleteProfile,
  type TestInput,
} from "./scoring";

export const SNAPSHOT_SCHEMA = "shredstack.fitness-profile.v1";

export function buildSummary({
  eventSlug,
  profile,
  inputs,
  percentiles,
}: {
  eventSlug: string;
  profile: AthleteProfile;
  inputs: Partial<Record<TestId, TestInput>>;
  percentiles: Partial<Record<TestId, TestPercentiles>>;
}) {
  const tests = TEST_IDS.filter((id) => inputs[id]).map((id) => {
    const input = inputs[id]!;
    const scored = scoreTest(input, profile.bodyweightLb);
    return {
      test: id,
      name: TESTS[id].name,
      variantKey: scored.variantKey,
      variant: variantLabel(input),
      input,
      score: scored.score,
      unit: scored.unit,
      formula: scoreFormula(input),
      components: scored.components,
      layerA: layerA(input),
      layerB: bodyweightRatio(input, profile.bodyweightLb),
      layerC: percentiles[id] ?? { score: noData(), components: {} },
      layerD: layerD(input, profile.sex),
    };
  });

  const domains = domainScores(percentiles);
  const components = componentPoints(inputs, percentiles);
  return {
    schema: SNAPSHOT_SCHEMA,
    event: eventSlug,
    profile: { sex: profile.sex, ageGroup: profile.ageGroup, hasBodyweight: Boolean(profile.bodyweightLb) },
    minN: MIN_N,
    earlyMinN: EARLY_MIN_N,
    /** True when any percentile below is an early read (n < minN): treat it as provisional. */
    earlyReads: anyEarly(percentiles),
    testsEntered: tests.length,
    tests,
    original: { total: originalTotal(inputs), labeledAs: "Official (2003 CrossFit table, calibrated to elite men)" },
    estimate: { total: estimateTotal(inputs, profile.sex), labeledAs: "Estimate, not an official CrossFit standard" },
    profileShape: {
      domains: domains.map((d) => ({ ...d, why: DOMAINS.find((x) => x.key === d.key)!.why })),
      unmeasured: UNMEASURED_SKILLS.map((s) => s.label),
      overall: overallPercentile(percentiles),
      weakest: weakestLink(domains, components),
      balance: balanceNotes(inputs, percentiles),
    },
  };
}

export type FitnessSummary = ReturnType<typeof buildSummary>;
