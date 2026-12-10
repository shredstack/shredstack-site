"use client";

import { EARLY_MIN_N, MIN_N, ORIGINAL_MIN_SCORE, ORIGINAL_T5_MAX_SECONDS, POOLED_COMPONENTS, WOMEN_LOAD_FACTOR } from "@/lib/fitness-test/config";
import { ordinal } from "@/lib/fitness-test/profile";
import { ageGroupLabel, percentileHeadline, type PercentileResult, type TestPercentiles } from "@/lib/fitness-test/percentile";
import {
  bodyweightRatio,
  componentLabel,
  formatNumber,
  formatTime,
  layerA,
  layerD,
  variantPhrase,
  type AthleteProfile,
  type Components,
  type TestInput,
} from "@/lib/fitness-test/scoring";
import { Tag } from "./ui";

export type PercentileState = { status: "loading" } | { status: "error" } | { status: "ready"; data: TestPercentiles };

export { ordinal };

export function peopleWord(sex: AthleteProfile["sex"]): string {
  return sex === "female" ? "women" : "men";
}

function groupPhrase(profile: AthleteProfile, bucket: "age" | "all_ages"): string {
  const who = peopleWord(profile.sex);
  if (bucket === "all_ages") return `${who} of all ages`;
  return profile.ageGroup === "u18" ? `${who} under 18` : `${who} ${ageGroupLabel(profile.ageGroup)}`;
}

/** The plain-language lead (spec §6.2): community first, never "below table". */
export function CommunityVerdict({ input, profile, state, contribute }: { input: TestInput; profile: AthleteProfile; state: PercentileState; contribute: boolean }) {
  if (state.status === "loading") return <p className="text-surface-300">Checking community data…</p>;
  if (state.status === "error")
    return <p className="text-surface-300">Community percentiles are unavailable right now. Your other results below don&apos;t need them.</p>;
  const r = state.data.score;
  if (r.status === "ok" && r.early) {
    return (
      <div>
        <p className="text-lg font-semibold text-white">
          Early read: {percentileHeadline(r.percentile)} of the first {formatNumber(r.n)} {peopleWord(profile.sex)} doing {variantPhrase(input)}
        </p>
        <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-surface-300">
          <Tag kind="community">Community · early read · n = {formatNumber(r.n)}</Tag>
          <span>
            {ordinal(r.percentile)} percentile, all ages. With this few results it can move a lot; it becomes a full percentile at n = {MIN_N}.
            {!contribute && " Share yours under “Save & privacy” to help it firm up."}
          </span>
        </p>
      </div>
    );
  }
  if (r.status === "ok") {
    return (
      <div>
        <p className="text-lg font-semibold text-white">
          {percentileHeadline(r.percentile)} of {groupPhrase(profile, r.bucket)} doing {variantPhrase(input)}{" "}
          <span className="whitespace-nowrap font-normal text-surface-300">(n = {formatNumber(r.n)})</span>
        </p>
        <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-surface-300">
          <Tag kind="community">Community · n = {formatNumber(r.n)}</Tag>
          <span>{ordinal(r.percentile)} percentile</span>
          {r.bucket === "all_ages" && <span>· Not enough {ageGroupLabel(profile.ageGroup)} results yet, so this compares every age.</span>}
        </p>
      </div>
    );
  }
  return (
    <div>
      <p className="text-lg font-semibold text-white">
        Not enough data yet <span className="font-normal text-surface-300">(n = {r.n})</span>. Your result helps build this.
      </p>
      <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-surface-300">
        <Tag kind="community">Community · n = {r.n}</Tag>
        <span>
          An early read starts at {EARLY_MIN_N} {peopleWord(profile.sex)} doing {variantPhrase(input)} (any age); so far there {r.nAllAges === 1 ? "is" : "are"} {r.nAllAges}.
          {!contribute && " Share yours under “Save & privacy” to add to it."}
        </span>
      </p>
    </div>
  );
}

function ComponentRow({ label, result, across }: { label: string; result: PercentileResult | undefined; across?: string }) {
  if (!result) return null;
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 py-1.5">
      <span className="text-surface-200">
        {label}
        {result.status === "ok" && result.pooled && across && <span className="block text-xs text-surface-400">Ranked across {across}: done before it, so it doesn&apos;t change this.</span>}
      </span>
      {result.status === "ok" ? (
        <span className="flex items-center gap-2 text-surface-100">
          {result.early ? "early read: " : ""}
          {ordinal(result.percentile)} percentile <Tag kind="community">{result.early ? "early · " : ""}n = {formatNumber(result.n)}</Tag>
        </span>
      ) : (
        <span className="flex items-center gap-2 text-surface-400">
          not enough data <Tag kind="community">n = {result.n}</Tag>
        </span>
      )}
    </li>
  );
}

function floorText(input: TestInput, factor = 1): string {
  if (input.test === 5) return `${formatTime(ORIGINAL_T5_MAX_SECONDS[0])} or faster`;
  const min = ORIGINAL_MIN_SCORE[input.test][0] * factor;
  return input.test === 2 ? `${formatNumber(min, 1)} lb` : formatNumber(min, 1);
}

export function ResultPanel({
  input,
  profile,
  state,
  showEstimate,
  contribute,
}: {
  input: TestInput;
  profile: AthleteProfile;
  state: PercentileState;
  showEstimate: boolean;
  contribute: boolean;
}) {
  const a = layerA(input);
  const ratio = bodyweightRatio(input, profile.bodyweightLb);
  const d = layerD(input, profile.sex);
  const comps = state.status === "ready" ? state.data.components : {};
  // Only multiplied tests (1, 3, 4) have halves worth ranking; T2's load IS its score.
  const componentKeys = input.test === 2 || input.test === 5 ? [] : (["load", "squat", "reps"] as (keyof Components)[]).filter((k) => comps[k]);

  return (
    <div className="space-y-4">
      <CommunityVerdict input={input} profile={profile} state={state} contribute={contribute} />

      {componentKeys.length > 0 && (
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-surface-400">Each half, ranked on its own</p>
          <ul className="mt-1 divide-y divide-surface-700 text-sm">
            {componentKeys.map((k) => (
              <ComponentRow key={k} label={componentLabel(input, k as "load" | "reps" | "squat")} result={comps[k]} across={POOLED_COMPONENTS[input.test]?.across} />
            ))}
          </ul>
        </div>
      )}

      <div className="rounded-lg border border-surface-700 bg-surface-900/60 p-3 text-sm">
        <p className="flex flex-wrap items-center gap-2">
          <Tag kind="official">Official · 2003 table</Tag>
          {a.comparable ? (
            a.outsideTable ? (
              <span className="text-surface-200">Outside the 2003 elite men&apos;s table (its 4-point floor is {floorText(input)}).</span>
            ) : (
              <span className="text-surface-100">
                <strong className="text-white">{a.points}</strong> of 20 points
              </span>
            )
          ) : (
            <span className="text-surface-300">{a.reason}</span>
          )}
        </p>
        <p className="mt-1 text-xs text-surface-400">Calibrated to elite men; CrossFit never published women&apos;s standards for it.</p>
      </div>

      {ratio && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Tag kind="ratio">Bodyweight ratio</Tag>
          <span className="text-surface-200">
            {ratio.label}: <strong className="text-white">{ratio.value.toFixed(2)}×</strong>
          </span>
          {comps.load_bw?.status === "ok" && (
            <span className="text-surface-300">
              · {comps.load_bw.early ? "early read: " : ""}
              {ordinal(comps.load_bw.percentile)} percentile of {peopleWord(profile.sex)} <Tag kind="community">{comps.load_bw.early ? "early · " : ""}n = {comps.load_bw.n}</Tag>
            </span>
          )}
        </div>
      )}

      {showEstimate && profile.sex === "female" && (
        <div className="rounded-lg border border-dashed border-rainbow-pink/50 bg-rainbow-pink/5 p-3 text-sm">
          <p className="flex flex-wrap items-center gap-2">
            <Tag kind="estimate">Estimate · not official</Tag>
            {!d.applies ? (
              <span className="text-surface-300">No estimate: {d.reason}</span>
            ) : d.adjusted ? (
              <span className="text-surface-100">
                ≈ <strong className="text-white">{d.points}</strong> of 20 points with the load thresholds at {Math.round(WOMEN_LOAD_FACTOR * 100)}% (4-point floor {floorText(input, WOMEN_LOAD_FACTOR)})
              </span>
            ) : (
              <span className="text-surface-100">
                {d.points} of 20: same as the 2003 table, because this test&apos;s thresholds aren&apos;t load-adjusted.
              </span>
            )}
          </p>
          <p className="mt-1 text-xs text-surface-400">
            Not a CrossFit standard. Assumes women&apos;s loads are {Math.round(WOMEN_LOAD_FACTOR * 100)}% of men&apos;s, like CrossFit&apos;s own RX loads (95/135 lb barbells = 70%, 55/75 lb thrusters = 73%). Rep counts aren&apos;t adjusted.
          </p>
        </div>
      )}
    </div>
  );
}
