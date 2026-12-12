import type { Metadata } from "next";
import Link from "next/link";
import { getTool, toolPath } from "@/data/tools";
import { Byline, SectionHeading, SourcesList, ToolBreadcrumb } from "@/components/tools/ToolPage";
import { JsonLd, breadcrumbSchema } from "@/components/JsonLd";
import { buildMetadata } from "@/lib/seo";
import {
  AGE_GROUPS,
  BALANCE_GAP_POINTS,
  DOMAINS,
  HARD_LIMITS,
  EARLY_MIN_N,
  LOAD_SNAP_TOLERANCE_LB,
  MIN_N,
  POOLED_COMPONENTS,
  ORIGINAL_MIN_SCORE,
  ORIGINAL_POINTS,
  ORIGINAL_T5_20PT_UNDER_SECONDS,
  ORIGINAL_T5_MAX_SECONDS,
  ORIGINAL_TOTAL_QUOTE,
  SOFT_LIMITS,
  SOURCES,
  T1_PULLUP_VARIANTS,
  T2_STYLES,
  T3_MU_VARIANTS,
  T4_HSPU_VARIANTS,
  T5_PULLUP_VARIANTS,
  TEST_IDS,
  TESTS,
  THRUSTER_STANDARD_LB,
  UNMEASURED_SKILLS,
  WOMEN_LOAD_FACTOR,
  type VariantDef,
} from "@/lib/fitness-test/config";
import { formatNumber, formatTime } from "@/lib/fitness-test/scoring";
import { DataSources } from "@/components/tools/fitness-test/DataSources";
import { PopulationModel } from "@/components/tools/fitness-test/PopulationModel";
import { EveryoneModel } from "@/components/tools/fitness-test/EveryoneModel";
import { EveryoneAnswersModel } from "@/components/tools/fitness-test/EveryoneAnswersModel";
import { EveryoneTestsModel } from "@/components/tools/fitness-test/EveryoneTestsModel";
import { HealthModel } from "@/components/tools/fitness-test/HealthModel";
import { MIN_AGE_FOR_HEALTH } from "@/lib/fitness-profile/health/config";
import { COMMUNITY_KEEP_SNAPSHOTS, COMMUNITY_WINDOW_MONTHS } from "@/lib/fitness-profile/community/config";
import { COMMUNITY_SOURCE } from "@/data/reference-data/sources";

const tool = getTool("fitness-test")!;
const PATH = `${toolPath(tool)}/methodology`;
const LAST_UPDATED = "2026-12-10";

export const metadata: Metadata = buildMetadata({
  title: "How Fit Are You?: Methodology & Sources",
  description:
    "How the How Fit Are You? tool works: the full 2003 CrossFit points table, which variations are comparable, how community percentiles and the fitness profile are calculated.",
  path: PATH,
  ogImage: `${toolPath(tool)}/og`,
});

const th = "py-2 pr-3 text-left text-xs font-semibold uppercase tracking-wider text-surface-400";
const td = "py-2 pr-3 text-surface-200";

function band(test: 1 | 2 | 3 | 4 | 5, i: number): string {
  if (test === 5) {
    if (i === 4) return `< ${formatTime(ORIGINAL_T5_20PT_UNDER_SECONDS)}`;
    const max = ORIGINAL_T5_MAX_SECONDS[i];
    const min = i === 3 ? ORIGINAL_T5_20PT_UNDER_SECONDS : ORIGINAL_T5_MAX_SECONDS[i + 1] + 1;
    return `${formatTime(min)}–${formatTime(max)}`;
  }
  const mins = ORIGINAL_MIN_SCORE[test];
  const unit = test === 2 ? " lb" : "";
  return i === 4 ? `≥ ${formatNumber(mins[i])}${unit}` : `${formatNumber(mins[i])}–${formatNumber(mins[i + 1] - 1)}${unit}`;
}

const COMPARABLE: Record<number, string> = {
  1: "Kipping, butterfly or strict pull-ups (“Any grip is allowed”).",
  2: "Unbroken: the bar never rests on the floor.",
  3: "Ring muscle-ups.",
  4: "HSPU with the ears below the hands (parallettes, bars or a raised platform).",
  5: "800 m run, 75 lb thrusters, L pull-ups.",
};

function VariantList({ list }: { list: readonly VariantDef[] }) {
  return (
    <ul className="mt-1 list-disc space-y-0.5 pl-5">
      {list.map((v) => (
        <li key={v.key}>
          {v.label}
          {v.official && <span className="text-amber-300"> ◆ listed in the 2003 article</span>}
        </li>
      ))}
    </ul>
  );
}

export default function MethodologyPage() {
  return (
    <div className="py-12 md:py-16">
      <JsonLd
        data={breadcrumbSchema([
          { name: "Home", path: "/" },
          { name: "Tools", path: "/tools" },
          { name: tool.shortName, path: toolPath(tool) },
          { name: "Methodology", path: PATH },
        ])}
      />
      <div className="section-container">
        <article className="mx-auto max-w-3xl">
          <ToolBreadcrumb tool={tool} extra="Methodology" />
          <h1 className="text-4xl font-bold text-white md:text-5xl">Methodology &amp; sources</h1>
          <div className="mt-3 mb-6">
            <Byline lastModified={LAST_UPDATED} />
          </div>
          <p className="text-lg text-surface-300">
            How the{" "}
            <Link href={toolPath(tool)} className="text-accent-400 hover:text-accent-300">
              “How Fit Are You?” tool
            </Link>{" "}
            turns your five results into percentiles, points and a profile, and which parts are CrossFit&apos;s, which come from real data and which are my design choices.
          </p>

          <SectionHeading id="principles">The honesty rules</SectionHeading>
          <ul className="list-disc space-y-2 pl-5 text-surface-300">
            <li>
              <strong className="text-white">Nothing invented is presented as official.</strong> Every number is tagged <em>Official (2003 table)</em>,{" "}
              <em>Community (n = …)</em>, <em>Bodyweight ratio</em> or <em>Estimate</em>. Estimates show their assumption.
            </li>
            <li>
              <strong className="text-white">Incompatible scores are never compared.</strong> A scaled variation is ranked only against athletes who did the same variation.
            </li>
            <li>
              <strong className="text-white">Diagnosis over grade.</strong> The headline is your profile shape and weakest link, not a single number.
            </li>
            <li>
              <strong className="text-white">Every percentile shows its sample size.</strong> Below n = {MIN_N} it&apos;s labeled an early read, and none is shown below n ={" "}
              {EARLY_MIN_N}.
            </li>
          </ul>

          <SectionHeading id="sources">The two CrossFit articles</SectionHeading>
          <div className="space-y-3 text-surface-300 leading-relaxed">
            <p>
              <strong className="text-white">“How Fit Are You?”</strong> by Greg Glassman, first published in CrossFit Journal Issue 08, April 2003 (often called the 2008 table,
              but the original PDF is dated 2003). It defines the five tests, how each is scored, the modifications, and the points table below. On the total, it says: &ldquo;
              {ORIGINAL_TOTAL_QUOTE}&rdquo;
            </p>
            <p>
              <strong className="text-white">“What Is Fitness?”</strong> (CrossFit Journal, October 2002) defines fitness three ways: competence in ten general physical skills
              (cardiovascular/respiratory endurance, stamina, strength, flexibility, power, speed, coordination, agility, balance and accuracy); the ability to perform well at
              any task, measured &ldquo;in relation to other individuals&rdquo;; and competence in three metabolic pathways: phosphagen (activities under about ten seconds),
              glycolytic (up to several minutes) and oxidative (beyond several minutes). The second definition is the reason this tool ranks you against other athletes.
            </p>
          </div>
          <div className="mt-4">
            <SourcesList sources={Object.values(SOURCES)} />
          </div>

          <SectionHeading id="tests">The five tests and the variations you can log</SectionHeading>
          <div className="space-y-5 text-sm text-surface-300">
            {TEST_IDS.map((id) => (
              <div key={id}>
                <h3 className="text-base font-semibold text-white">
                  Test {id}: {TESTS[id].name}
                </h3>
                <p className="mt-1">
                  {TESTS[id].rx} <span className="text-surface-400">Score: {TESTS[id].scoring}.</span>
                  {TESTS[id].masters && <span className="text-surface-400"> Masters 55+: {TESTS[id].masters}</span>}
                </p>
                {id === 1 && <VariantList list={T1_PULLUP_VARIANTS} />}
                {id === 2 && <VariantList list={T2_STYLES} />}
                {id === 3 && <VariantList list={T3_MU_VARIANTS} />}
                {id === 4 && <VariantList list={T4_HSPU_VARIANTS} />}
                {id === 5 && (
                  <>
                    <VariantList list={T5_PULLUP_VARIANTS} />
                    <p className="mt-1 text-surface-400">
                      Run 800 m or 600 m. Thruster loads within ±{LOAD_SNAP_TOLERANCE_LB} lb of {THRUSTER_STANDARD_LB.join(", ")} lb snap to that standard (so 20/25/30/35 kg bars
                      count); other loads are bucketed to the nearest 5 lb.
                    </p>
                  </>
                )}
              </div>
            ))}
          </div>

          <SectionHeading id="original-table">Layer A: the original 2003 points table</SectionHeading>
          <p className="text-surface-300">Transcribed from the article&apos;s scoring table (p. 4). Shown only for results done as the 2003 standard.</p>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[36rem] text-sm">
              <caption className="sr-only">2003 CrossFit “How Fit Are You?” scoring table</caption>
              <thead>
                <tr>
                  <th scope="col" className={th}>Test</th>
                  {ORIGINAL_POINTS.map((p) => (
                    <th key={p} scope="col" className={th}>
                      {p} pts
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-700">
                {TEST_IDS.map((id) => (
                  <tr key={id}>
                    <th scope="row" className={`${td} font-medium text-white`}>
                      {id}. {TESTS[id].short}
                    </th>
                    {ORIGINAL_POINTS.map((_, i) => (
                      <td key={i} className={td}>
                        {band(id, i)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-sm text-surface-300">
            <li>
              <strong className="text-white">Band edges.</strong> The printed table overlaps (test 2 is “115 - 135” then “135 - 159”) and has a gap (test 5 is “4:30 - 4:01” then
              “&lt; 4:00”). One rule settles both: a score earns a band when it reaches that band&apos;s lower bound. So 135 lb earns 8 points and exactly 4:00 earns 16.
            </li>
            <li>
              <strong className="text-white">Below the table</strong> scores 0 and reads “Outside the 2003 elite men&apos;s table.”
            </li>
            <li>
              <strong className="text-white">Totals</strong> are shown only when all five tests are comparable.
            </li>
          </ul>
          <h3 className="mt-6 text-lg font-semibold text-white">What counts as comparable</h3>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-surface-300">
            {TEST_IDS.map((id) => (
              <li key={id}>
                Test {id}: {COMPARABLE[id]}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-surface-300">
            A note on handstand push-ups: the 2003 rule is &ldquo;The handstand push-ups must bring the ears below the hands so they needs to be done on parallel bars,
            parallettes, or some other raised platform like chairs or books.&rdquo; That&apos;s a deep deficit. So a shallower deficit isn&apos;t comparable, and neither is a
            head-to-floor HSPU, which is easier than the original.
          </p>

          <SectionHeading id="bodyweight">Layer B: bodyweight ratios</SectionHeading>
          <p className="text-surface-300">
            Bench ÷ bodyweight, clean and jerk (×15) ÷ bodyweight, deadlift ÷ bodyweight and thruster load ÷ bodyweight, shown as raw numbers when you enter your bodyweight. There are
            no external strength-standard tables here: the bench, clean and jerk and deadlift ratios get percentiles from the community data like everything else.
          </p>

          <SectionHeading id="community">Layer C: community percentiles</SectionHeading>
          <ul className="list-disc space-y-2 pl-5 text-surface-300">
            <li>
              <strong className="text-white">Bucket</strong> = test × sex × age group × exact variation. Age groups mirror the Open: {AGE_GROUPS.map((g) => g.label).join(", ")}.
            </li>
            <li>
              <strong className="text-white">Minimum n = {MIN_N}.</strong> If your age group has fewer, the scorer falls back to the same test, sex and variation at all ages, and
              says so.
            </li>
            <li>
              <strong className="text-white">Early reads (n = {EARLY_MIN_N}–{MIN_N - 1}).</strong> A new tool starts with almost no data. Rather than show nothing, an all-ages bucket
              with at least {EARLY_MIN_N} results gives an early read, always labeled with its n and the warning that it can move a lot. Under {EARLY_MIN_N}: “Not enough data
              yet.”
            </li>
            <li>
              <strong className="text-white">Mid-rank percentile:</strong> the share of the bucket you beat, with ties counting half. For test 5, faster is better.
            </li>
            <li>
              <strong className="text-white">Components get their own percentile</strong> (bench and pull-ups, squats and muscle-ups, deadlift and HSPU), so the scorer can tell which
              half limited a multiplied score. The half done <em>before</em> the scaled movement can&apos;t be changed by it, so it&apos;s ranked across every variation of its
              test:{" "}
              {Object.values(POOLED_COMPONENTS)
                .map((c) => `${c!.what} across ${c!.across}`)
                .join(", ")}
              . The other half and the test score stay within your exact variation.
            </li>
            <li>
              <strong className="text-white">Who counts:</strong> athletes who left &ldquo;Add my anonymized results&rdquo; ticked (it&apos;s on by default and you can untick it
              before logging anything), one result per athlete per test per event, never your own result. Possible-but-unusual
              values (for example a bench over {SOFT_LIMITS.benchPerBw}× bodyweight or more than {SOFT_LIMITS.pullups} pull-ups after a 1RM) are kept out until reviewed. Typos
              outside hard limits (bench {HARD_LIMITS.benchLb.min}–{HARD_LIMITS.benchLb.max} lb, test 5 {formatTime(HARD_LIMITS.t5Seconds.min)}–
              {formatTime(HARD_LIMITS.t5Seconds.max)}) are rejected.
            </li>
            <li>
              <strong className="text-white">Seed data:</strong> to get past the cold start, two kinds of results are imported as seed data: a gym&apos;s test-week leaderboard (with
              the gym&apos;s OK), and scores athletes posted publicly in the comments on CrossFit.com&apos;s own &ldquo;How Fit Are You?&rdquo; week. Only the numbers are kept,
              plus sex, age and bodyweight where the athlete stated them; never names or account ids. Comments that don&apos;t state a sex are left out, because every bucket is
              split by sex. Seed rows count toward n and are marked as seed data in the admin view.
            </li>
          </ul>

          <SectionHeading id="estimate">Layer D: the sex-adjusted estimate (experimental)</SectionHeading>
          <p className="text-surface-300">
            Off by default and always labeled <em>Estimate, not an official CrossFit standard</em>. For women, it multiplies the load part of the 2003 thresholds by{" "}
            {WOMEN_LOAD_FACTOR.toFixed(2)}: the bench load in test 1, the clean and jerk in test 2 and the deadlift in test 4. Rep counts aren&apos;t adjusted, and tests 3 and 5
            keep their 2003 points. Why {Math.round(WOMEN_LOAD_FACTOR * 100)}%: CrossFit&apos;s own women&apos;s RX loads are about 70–73% of the men&apos;s (95/135 lb barbells
            = 70%, 55/75 lb thrusters = 73%). It&apos;s a rough adjustment, not a standard, which is why the community percentile leads.
          </p>

          <SectionHeading id="profile">The profile: skills and energy systems</SectionHeading>
          <p className="text-surface-300">
            <strong className="text-white">These weights are my design choice</strong>, not CrossFit&apos;s or science&apos;s. They express how much each test informs each domain.
            A domain&apos;s score is the weighted mean of whichever percentiles you have. Where a part of a test fits better than its multiplied score, the domain uses the part.
          </p>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[40rem] text-sm">
              <caption className="sr-only">Domain weights by test</caption>
              <thead>
                <tr>
                  <th scope="col" className={th}>Domain</th>
                  {TEST_IDS.map((id) => (
                    <th key={id} scope="col" className={th}>
                      T{id}
                    </th>
                  ))}
                  <th scope="col" className={th}>Why</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-700">
                {DOMAINS.map((d) => (
                  <tr key={d.key}>
                    <th scope="row" className={`${td} font-medium text-white`}>
                      {d.label}
                    </th>
                    {TEST_IDS.map((id) => {
                      const c = d.weights[id];
                      return (
                        <td key={id} className={td}>
                          {c ? (
                            <>
                              {c.weight}
                              {c.metric !== "score" && <span className="block text-xs text-surface-400">{c.metric === "load" ? "load" : c.metric === "squat" ? "squats" : "reps"}</span>}
                            </>
                          ) : (
                            <span className="text-surface-500">–</span>
                          )}
                        </td>
                      );
                    })}
                    <td className="py-2 text-xs text-surface-400">{d.why}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-sm text-surface-300">
            <li>
              <strong className="text-white">{UNMEASURED_SKILLS.map((s) => s.label).join(" and ")}</strong> aren&apos;t tested by this battery, so they show as “Not measured by this
              test” instead of a guess. Agility, balance and accuracy are folded into gymnastics and coordination.
            </li>
            <li>
              <strong className="text-white">Weakest link</strong> = your lowest part (bench, pull-ups, clean and jerk, Tabata squats, muscle-ups, deadlift, HSPU, the chipper),
              compared with the median of your other parts.
            </li>
            <li>
              <strong className="text-white">Balance note:</strong> tests 1, 3 and 4 multiply two numbers, so a lopsided athlete loses more than they would in a sum. When the two
              halves of one test are {BALANCE_GAP_POINTS}+ percentile points apart, the scorer says which half is holding the score back.
            </li>
            <li>
              <strong className="text-white">Overall percentile</strong> = the median of your five test percentiles, shown only with at least four.
            </li>
            <li>
              <strong className="text-white">Retest:</strong> the reprint suggests three to six months of practice on a weakness; the scorer offers a date in that window and a
              calendar file.
            </li>
          </ul>

          <SectionHeading id="everyone-cardio">Among everyone your age: cardio fitness</SectionHeading>
          <EveryoneModel />

          <SectionHeading id="everyone-cardio-answers">Among everyone your age: cardio from your answers</SectionHeading>
          <EveryoneAnswersModel />

          <SectionHeading id="everyone-tests">Among everyone your age: quick tests and the overall</SectionHeading>
          <EveryoneTestsModel />

          <SectionHeading id="population-model">How an imported profile compares you with other athletes</SectionHeading>
          <PopulationModel />

          <SectionHeading id="community-profile">Community percentiles for your profile</SectionHeading>
          <p className="text-surface-300">
            Where no published dataset exists (rowing, ski and bike, the mile, most lifts beyond the squat, deadlift, bench, snatch and clean and jerk, and most named benchmarks), your
            result is compared with <strong className="text-white">ShredStack athletes</strong> instead, marked <em>Community · n = …</em>. Where a published dataset exists, the community
            percentile is a context line under it and doesn&apos;t change your scores.
          </p>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-surface-300">
            <li>
              <strong className="text-white">Who counts:</strong> athletes who said yes to saving on the current version of the question, with their sex given, and never anyone under
              13. Only results from imported training logs count; numbers typed in or answered in the questions don&apos;t, and neither do test-week results (they have their own
              percentiles above).
            </li>
            <li>
              <strong className="text-white">One result per person:</strong> their best from the last {COMMUNITY_WINDOW_MONTHS} months. Lifts use an estimated 1-rep max from a made,
              max-effort set of 5 reps or fewer (the Olympic lifts use singles only); benchmarks count when Rx, as written and done as a single effort.
            </li>
            <li>
              <strong className="text-white">Groups:</strong> sex and age group, plus bodyweight for lifts, with the same rules as the published tables: an age group, a merged age group
              or a bodyweight band needs {MIN_N} people. With {EARLY_MIN_N} to {MIN_N - 1} people of your sex (all ages together) you get an <em>early read</em>: shown with its n, it
              can move a lot, and it doesn&apos;t count toward your profile. Fewer than {EARLY_MIN_N}: nothing is shown. Only the middle of a small group is published, so no stored
              value has fewer than 5 people beyond it.
            </li>
            <li>
              <strong className="text-white">How it counts:</strong> a full community percentile feeds your areas like a published one, at {Math.round(COMMUNITY_SOURCE.quality_weight * 100)}%
              of the weight, because the group is small and self-selected.
            </li>
            <li>
              <strong className="text-white">Privacy:</strong> the table is rebuilt every night and holds only group percentiles: no ids, names, notes or dates. Your browser
              downloads the whole table and looks you up on your device, so nothing about you is sent to get it. If you delete your data, or it expires, you&apos;re left out of the
              next night&apos;s table. The {COMMUNITY_KEEP_SNAPSHOTS - 1} tables before the newest are kept, as group percentiles only, in case one has to be rolled back; only the
              newest is ever shown.
            </li>
          </ul>

          <SectionHeading id="health-and-habits">How health answers are compared</SectionHeading>
          <HealthModel />

          <SectionHeading id="data-sources">Data sources &amp; licenses</SectionHeading>
          <p className="mb-4 text-surface-300">
            Population comparisons for profiles imported from your training history use these published datasets (see{" "}
            <a href="#population-model" className="text-accent-400 underline hover:text-accent-300">
              how
            </a>
            ). The test-week scorer above uses community data instead, and so do results with no dataset here (
            <a href="#community-profile" className="text-accent-400 underline hover:text-accent-300">
              community percentiles
            </a>
            ). Only aggregate tables are kept: percentiles per group, never anyone&apos;s individual result, and only for
            groups of at least {MIN_N} people. The resting heart rate table is used only by{" "}
            <a href="#health-and-habits" className="text-accent-400 underline hover:text-accent-300">
              Health and habits
            </a>{" "}
            and never feeds a fitness score. The grip, push-up and sit-and-reach tables are used only by the{" "}
            <a href="#everyone-tests" className="text-accent-400 underline hover:text-accent-300">
              quick tests
            </a>
            . Your browser downloads only the tables your results need. This list and its build dates are generated from the data files themselves.
          </p>
          <DataSources />

          <SectionHeading id="privacy">Privacy</SectionHeading>
          <p className="text-surface-300">
            Every result is worked out in your browser. Nothing is saved until you answer a plain yes-or-no question, with neither answer picked for you; &ldquo;No&rdquo; sends
            nothing. One answer covers this browser on every path (test week, import, questions, typed-in numbers), all saved under one random id that isn&apos;t linked to your name or
            email. With a yes, ShredStack keeps: sex, age group (and exact age if you gave it), bodyweight if you gave it, your units, how you train if you answered the
            questions (training style, days a week, years of training), and your results: lift sets, benchmark and Open scores, and movement levels, each with the month
            only. &ldquo;I don&apos;t know&rdquo; and &ldquo;Never tried&rdquo; aren&apos;t saved at all, and neither are the quick tests at home or their readiness check: those stay on your device. Never your name, email, comments, workout details or ids, gym, exact dates or IP address. Nothing is
            saved from anyone under 13. &ldquo;Delete my data&rdquo; on any results page deletes everything saved from your browser and turns saving off. A daily job deletes an id
            with no activity for 36 months. No analytics or advertising scripts run on these pages. Signing in on the test week syncs its results to your account. On the other
            paths, signing in lets you link your saved profile to your account, after a separate yes, so you can get it back on another device; your email stays in the account
            and never reaches your answers, results or the community percentiles. &ldquo;Unlink&rdquo; keeps your answers saved without your email.{" "}
            <Link href="/health-data-privacy" className="text-accent-400 underline hover:text-accent-300">
              Health data privacy policy
            </Link>{" "}
            (a draft under legal review).
          </p>
          <h3 className="mt-6 text-lg font-semibold text-white">Profiles imported from your training history</h3>
          <ul className="mt-2 list-disc space-y-2 pl-5 text-surface-300">
            <li>
              <strong className="text-white">An imported profile stays in your browser.</strong> An uploaded file is read on your device and never sent to ShredStack. &ldquo;Delete
              imported profile&rdquo; removes it.
            </li>
            <li>
              <strong className="text-white">Link imports are held for at most 30 minutes.</strong> When you ask Claude to send your profile, ShredStack stores it encrypted with a key
              that only your one-time link can recreate (the database keeps a hash of the link, not the link), and deletes it the moment you press &ldquo;Load my profile&rdquo; or
              after 30 minutes, whichever comes first. Opening the link alone doesn&apos;t use it up. To limit and replay-protect sends, ShredStack also keeps, for 24 hours, a
              hash of the connector&apos;s per-member pseudonym, a hash of the request signature and the time; no IP address.
            </li>
            <li>
              <strong className="text-white">An import is saved only with a yes.</strong> What&apos;s kept is what the file says you did, after your review answers: each
              lift set, benchmark and Open score, and each movement result you counted (its scaling step or load, division and confidence), with the month only. Never your notes,
              workout descriptions, exact dates, workout ids, pain notes or the file itself. Anything you left out on the review screen isn&apos;t saved. Deleting the imported
              profile deletes its saved copy too. Saved imports feed the nightly{" "}
              <a href="#community-profile" className="text-accent-400 underline hover:text-accent-300">
                community percentiles
              </a>{" "}
              (group percentiles only). The comparisons on your results come from the published datasets below and that community table, downloaded whole to your browser; nothing
              about you is sent to get them.
            </li>
            <li>
              <strong className="text-white">Numbers you type in</strong> (lifts, benchmarks, movement levels) are labelled &ldquo;You told us&rdquo; and count a little less
              than logged results. They&apos;re saved, with the month only, under the same yes.
            </li>
            <li>
              <strong className="text-white">Answers to the questions</strong> are the same kind of entry, so they count the same way and show up on the
              &ldquo;Enter your numbers&rdquo; page. Each next question is the one that narrows your profile most for the time it takes, using the same uncertainty as the
              profile itself; the order is a starting guess from CrossFit&apos;s fitness definition and published research, and will be updated with real athlete data.
              &ldquo;I don&apos;t know&rdquo; and &ldquo;Never tried&rdquo; aren&apos;t counted or saved, so they never read as a low score.
            </li>
          </ul>
          <h3 className="mt-6 text-lg font-semibold text-white">Health and habits</h3>
          <ul className="mt-2 list-disc space-y-2 pl-5 text-surface-300">
            <li>
              <strong className="text-white">Kept on your device by default.</strong> The section works without sending anything, and &ldquo;Clear my health answers on this
              device&rdquo; removes them from your browser. It isn&apos;t shown to anyone under {MIN_AGE_FOR_HEALTH}.
            </li>
            <li>
              <strong className="text-white">Saved only with its own yes</strong> (a draft, not switched on yet). A separate card, after a yes to saving your profile, asks
              whether to save your health answers: the numbers and choices only, under the same random id, not linked to your name or email. A third, separate tick box records
              whether they may later be used, not linked to your name or email, to improve how fitness is estimated; it&apos;s never pre-ticked and nothing uses it yet. Saved
              health answers are never in the community percentiles, analytics or ads, and never sold. Stopping saving deletes the saved copy; &ldquo;Delete my data&rdquo; and the
              36-month clean-up delete it with everything else. Saving stays off until the wording is reviewed.
            </li>
          </ul>

          <p className="mt-10">
            <Link href={toolPath(tool)} className="btn-primary">
              Score your tests
            </Link>
          </p>
        </article>
      </div>
    </div>
  );
}
