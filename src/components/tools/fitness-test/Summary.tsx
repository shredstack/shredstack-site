"use client";

import Link from "next/link";
import { useEffect } from "react";
import { DOMAINS, EARLY_MIN_N, MIN_N, ORIGINAL_TOTAL_QUOTE, RETEST_MONTHS, TEST_IDS, TESTS, UNMEASURED_SKILLS, type TestId } from "@/lib/fitness-test/config";
import { anyEarly, noData, type TestPercentiles } from "@/lib/fitness-test/percentile";
import { addMonths, balanceNotes, componentPoints, domainScores, overallPercentile, retestIcs, weakestLink } from "@/lib/fitness-test/profile";
import { estimateTotal, layerA, originalTotal, scoreFormula, type TestInput } from "@/lib/fitness-test/scoring";
import { Radar } from "./Radar";
import { ordinal, peopleWord, type PercentileState } from "./ResultPanel";
import { countMetric, downloadFile, type StoredProfile, type Units } from "./storage";
import { SelectField, Tag } from "./ui";

const UNLOCK_PARTIAL = 3;

function longDate(ymd: string): string {
  return new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
}

export function Summary({
  inputs,
  states,
  profile,
  units,
  showEstimate,
  retestMonths,
  onRetestMonths,
}: {
  inputs: Partial<Record<TestId, TestInput>>;
  states: Partial<Record<TestId, PercentileState>>;
  profile: StoredProfile;
  units: Units;
  showEstimate: boolean;
  retestMonths: number;
  onRetestMonths: (m: number) => void;
}) {
  const logged = TEST_IDS.filter((id) => inputs[id]);
  const count = logged.length;

  useEffect(() => {
    if (count === 5) countMetric("summary_full");
    else if (count >= UNLOCK_PARTIAL) countMetric("summary_partial");
  }, [count]);

  if (count < UNLOCK_PARTIAL) {
    return (
      <div className="rounded-2xl border border-dashed border-surface-600 bg-surface-800/40 p-5">
        <p className="font-semibold text-white">
          Log {UNLOCK_PARTIAL - count} more {UNLOCK_PARTIAL - count === 1 ? "test" : "tests"} to unlock your profile.
        </p>
        <p className="mt-1 text-sm text-surface-300">
          A partial profile opens after {UNLOCK_PARTIAL} tests and the full one after all 5. Do them in any order, on any day.
        </p>
        <div className="mt-3 flex gap-1.5" aria-hidden="true">
          {TEST_IDS.map((id) => (
            <span key={id} className={`h-2 flex-1 rounded-full ${inputs[id] ? "bg-accent-400" : "bg-surface-700"}`} />
          ))}
        </div>
      </div>
    );
  }

  const percentiles: Partial<Record<TestId, TestPercentiles>> = {};
  for (const id of logged) {
    const s = states[id];
    percentiles[id] = s?.status === "ready" ? s.data : { score: noData(), components: {} };
  }
  const domains = domainScores(percentiles);
  const components = componentPoints(inputs, percentiles);
  const weakest = weakestLink(domains, components);
  const overall = overallPercentile(percentiles);
  const balance = balanceNotes(inputs, percentiles);
  const total = originalTotal(inputs);
  const estimate = showEstimate && profile.sex === "female" ? estimateTotal(inputs, profile.sex) : null;
  const anyData = domains.some((d) => d.value !== null);
  const early = anyEarly(percentiles);

  const skills = [
    ...domains.filter((d) => d.group === "skills").map((d) => ({ key: d.key, label: d.label.replace(" (balance, agility)", ""), value: d.value })),
    ...UNMEASURED_SKILLS.map((s) => ({ key: s.key, label: s.label, value: null, unmeasured: true })),
  ];
  const energy = domains.filter((d) => d.group === "energy").map((d) => ({ key: d.key, label: d.label.replace(/ \(.*\)$/, ""), value: d.value }));

  const today = new Date().toISOString().slice(0, 10);
  const retestDate = addMonths(today, retestMonths);

  const downloadIcs = () => {
    const url = `${window.location.origin}/tools/fitness-test`;
    downloadFile("retest-how-fit-are-you.ics", "text/calendar;charset=utf-8", retestIcs({ date: retestDate, url, uid: `hfay-retest-${retestDate}-${Math.random().toString(36).slice(2, 10)}` }));
    countMetric("ics_download");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${count === 5 ? "bg-green-500/15 text-green-300" : "bg-yellow-500/15 text-yellow-200"}`}>
          {count === 5 ? "Full profile · 5 of 5 tests" : `Partial profile · ${count} of 5 tests`}
        </span>
        <Tag kind="design">Domain weights: ShredStack design choice</Tag>
      </div>

      {/* Headline: the weakest link, not a grade (spec principle "Diagnosis over grade"). */}
      <div className="rounded-2xl border border-accent-500/30 bg-accent-500/5 p-5">
        <p className="text-xs font-semibold uppercase tracking-wider text-accent-300">Your weakest link</p>
        {weakest.sentence ? (
          <>
            <p className="mt-1 text-lg font-semibold text-white">{weakest.sentence}</p>
            {weakest.domain && (
              <p className="mt-2 text-sm text-surface-300">
                Lowest domain: <strong className="text-white">{weakest.domain.label}</strong> ({ordinal(weakest.domain.value!)} percentile).
              </p>
            )}
            <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-surface-400">
              <Tag kind="community">Community</Tag> Percentiles against {peopleWord(profile.sex)} doing your exact variants.
              {early && ` Some are early reads (fewer than ${MIN_N} results), so this can change as more athletes add theirs.`}
            </p>
          </>
        ) : (
          <p className="mt-1 text-surface-200">
            Your weakest link appears once at least two parts of your tests have community percentiles (an early read needs {EARLY_MIN_N} comparable results). Until then, use the 2003 points and
            bodyweight ratios on each test, and{" "}
            <a href="#ft-privacy" className="text-accent-400 underline hover:text-accent-300">
              add your results
            </a>{" "}
            so the next athlete gets one sooner.
          </p>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-surface-700 bg-surface-800/60 p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-surface-400">Overall percentile</p>
          {overall.value !== null ? (
            <p className="mt-1 text-2xl font-bold text-white">
              {ordinal(overall.value)} <span className="text-sm font-normal text-surface-300">median of your test percentiles</span>
            </p>
          ) : (
            <p className="mt-1 text-sm text-surface-300">Needs community percentiles on at least 4 of 5 tests ({overall.validTests} so far).</p>
          )}
          <p className="mt-2">
            <Tag kind="community">Community</Tag>
          </p>
        </div>
        <div className="rounded-xl border border-surface-700 bg-surface-800/60 p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-surface-400">2003 CrossFit total</p>
          {total !== null ? (
            <p className="mt-1 text-2xl font-bold text-white">
              {total} <span className="text-sm font-normal text-surface-300">of 100</span>
            </p>
          ) : (
            <p className="mt-1 text-sm text-surface-300">Shown only when all 5 tests are done as the 2003 standard, so the total compares like with like.</p>
          )}
          {estimate !== null && (
            <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-surface-200">
              <Tag kind="estimate">Estimate</Tag> ≈ {estimate} of 100 with women&apos;s load thresholds
            </p>
          )}
          <p className="mt-2">
            <Tag kind="official">Official · 2003 table</Tag>
          </p>
        </div>
      </div>

      <div>
        <h3 className="text-lg font-bold text-white">Profile shape</h3>
        <p className="mt-1 text-sm text-surface-300">
          Each point is a weighted average of your percentiles from the tests that inform it (dashed ring = 50th). {!anyData && "Points appear as community data fills in."}
        </p>
        <div className="mt-4 grid gap-6 md:grid-cols-2 pdf-cols-2">
          <Radar title="General physical skills" axes={skills} />
          <Radar title="Energy systems" axes={energy} />
        </div>

        <div className="pdf-whole mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Your profile by domain (text version of the charts)</caption>
            <thead className="text-xs uppercase tracking-wider text-surface-400">
              <tr>
                <th scope="col" className="py-2 pr-3">Domain</th>
                <th scope="col" className="py-2 pr-3">Your percentile</th>
                <th scope="col" className="py-2">From tests</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-700">
              {domains.map((d) => (
                <tr key={d.key}>
                  <th scope="row" className="py-2 pr-3 font-medium text-surface-100">{d.label}</th>
                  <td className="py-2 pr-3 text-surface-200">{d.value !== null ? ordinal(d.value) : <span className="text-surface-400">not enough data</span>}</td>
                  <td className="py-2 text-surface-300">
                    {Object.keys(DOMAINS.find((x) => x.key === d.key)!.weights)
                      .map((t) => `T${t}`)
                      .join(", ")}
                    {d.value !== null && d.coverage < 1 && <span className="text-surface-400"> (data on {d.tests.map((t) => `T${t}`).join(", ")})</span>}
                  </td>
                </tr>
              ))}
              {UNMEASURED_SKILLS.map((s) => (
                <tr key={s.key}>
                  <th scope="row" className="py-2 pr-3 font-medium text-surface-400">{s.label}</th>
                  <td className="py-2 pr-3 italic text-surface-400" colSpan={2}>
                    Not measured by this test
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-xl border border-surface-700 bg-surface-800/60 p-4">
        <h3 className="font-semibold text-white">Why balance matters here</h3>
        <p className="mt-1 text-sm text-surface-300">
          Tests 1, 3 and 4 multiply two numbers, so imbalance costs more than it would in a sum. Say a typical athlete benches 100 lb and does 10 pull-ups (1,000). An athlete with a
          50% stronger bench and 50% fewer pull-ups scores 150 × 5 = 750. Added together they&apos;d tie; multiplied, the lopsided athlete loses 25%.
        </p>
        {balance.map((b) => (
          <p key={b.test} className="mt-2 text-sm text-surface-100">
            <strong>Test {b.test}:</strong> {b.sentence}
          </p>
        ))}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs sm:text-sm">
          <caption className="mb-2 text-left text-lg font-bold text-white">All your results</caption>
          <thead className="text-xs uppercase tracking-wider text-surface-400">
            <tr>
              <th scope="col" className="py-2 pr-3">Test</th>
              <th scope="col" className="py-2 pr-3">Score</th>
              <th scope="col" className="py-2 pr-3">Community</th>
              <th scope="col" className="py-2">2003 pts</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-surface-700">
            {TEST_IDS.map((id) => {
              const input = inputs[id];
              if (!input) return null;
              const p = percentiles[id]!.score;
              const a = layerA(input);
              return (
                <tr key={id}>
                  <th scope="row" className="py-2 pr-3 font-medium text-surface-100">{TESTS[id].short}</th>
                  <td className="py-2 pr-3 text-surface-200">{scoreFormula(input, units)}</td>
                  <td className="py-2 pr-3 text-surface-200">{p.status === "ok" ? `${ordinal(p.percentile)} (${p.early ? "early, " : ""}n = ${p.n})` : <span className="text-surface-400">n = {p.nAllAges}, not enough yet</span>}</td>
                  <td className="py-2 text-surface-200">{a.comparable ? (a.outsideTable ? "Outside table" : `${a.points}`) : <span className="text-surface-400">Not comparable</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="rounded-xl border border-surface-700 bg-surface-800/60 p-4 print:hidden">
        <h3 className="font-semibold text-white">Retest reminder</h3>
        <p className="mt-1 text-sm text-surface-300">
          CrossFit&apos;s advice is to spend three to six months practicing a weakness, then test again. Pick a date and add it to your calendar.
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <SelectField
            label="Retest in"
            value={retestMonths}
            options={RETEST_MONTHS.map((m) => ({ value: m, label: `${m} months (${longDate(addMonths(today, m))})` }))}
            onChange={onRetestMonths}
          />
          <button type="button" onClick={downloadIcs} className="btn-secondary">
            Add to calendar (.ics)
          </button>
        </div>
      </div>

      <p className="text-sm text-surface-400">
        The 2003 article on its own total: &ldquo;{ORIGINAL_TOTAL_QUOTE}&rdquo;{" "}
        <Link href="/tools/fitness-test/methodology" className="text-accent-400 underline hover:text-accent-300">
          How this tool scores, and why
        </Link>
        .
      </p>
    </div>
  );
}
