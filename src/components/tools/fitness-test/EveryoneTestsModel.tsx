/**
 * Methodology → "Among everyone your age: quick tests and the overall" (#everyone-tests, Phase 5 PR C). Every number
 * is read from src/lib/fitness-profile/population/config.ts, microtests.ts or the source registry, never typed here.
 * Design and evidence: docs/how-fit-are-you/scoring-model.md#among-everyone-your-age-more-skills, research.md §8, D-199 to D-205.
 */
import { referenceSource } from "@/data/reference-data/sources";
import * as C from "@/lib/fitness-profile/population/config";
import { MICRO_TESTS, READINESS_ITEMS } from "@/lib/fitness-profile/microtests";
import { sourceAnchor } from "@/lib/reference-data/attribution";

const th = "py-2 pr-3 text-left text-xs font-semibold uppercase tracking-wider text-surface-400";
const td = "py-2 pr-3 align-top text-surface-200";
const link = "text-accent-400 underline hover:text-accent-300";

/** The two threshold studies: no table is built from them, so they're cited here rather than in the reference registry. */
export const THRESHOLD_STUDIES = {
  brito: { label: "Brito et al. 2014", url: "https://doi.org/10.1177/2047487312471759" },
  araujo: { label: "Araújo et al. 2022", url: "https://doi.org/10.1136/bjsports-2021-105360" },
} as const;

function SourceLink({ id, label }: { id: string; label: string }) {
  return referenceSource(id) ? (
    <a href={`#${sourceAnchor(id)}`} className={link}>
      {label}
    </a>
  ) : (
    <>{label}</>
  );
}

function StudyLink({ study }: { study: keyof typeof THRESHOLD_STUDIES }) {
  const s = THRESHOLD_STUDIES[study];
  return (
    <a href={s.url} className={link} target="_blank" rel="noopener noreferrer">
      {s.label}
    </a>
  );
}

const SOURCE_LABEL: Record<string, { id: string; label: string }> = {
  [C.TABLE.grip]: { id: "nhanes-2011-2014", label: "NHANES 2011–2014" },
  [C.TABLE.kjaer]: { id: "kjaer-2016", label: "Kjær et al. 2016" },
};

export function EveryoneTestsModel() {
  const quality = (id: string) => referenceSource(id)?.quality_weight;
  const [srLo, srHi] = C.SITTING_RISING.studyAges;
  const [olLo, olHi] = C.ONE_LEG_STAND.studyAges;
  return (
    <div className="space-y-4 text-surface-300">
      <p>
        Apart from cardio, no result in your training history has general-population norms. So the questions offer a few <strong className="text-white">quick tests at
        home</strong>, each one chosen because a published study measured it in ordinary adults. They&apos;re optional, offered from age 18, and their results stay on your
        device: they&apos;re never saved to ShredStack or sent anywhere. They only feed &ldquo;Among everyone your age&rdquo;, never a skill among CrossFitters.
      </p>

      <h3 className="text-lg font-semibold text-white">The readiness check</h3>
      <p className="text-sm">Before the tests, one question. If any of these is true for you, the tests are skipped today:</p>
      <ul className="list-disc space-y-1 pl-5 text-sm">
        {READINESS_ITEMS.map((r) => (
          <li key={r}>{r}</li>
        ))}
      </ul>
      <p className="text-sm">Only the answer (go ahead or skip) is kept, on your device, and never which one applied.</p>

      <h3 className="text-lg font-semibold text-white">The tests and who you&apos;re compared with</h3>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[36rem] text-sm">
          <caption className="sr-only">Quick tests, the study each is compared with, and the skill each feeds</caption>
          <thead>
            <tr>
              <th scope="col" className={th}>Test</th>
              <th scope="col" className={th}>Compared with</th>
              <th scope="col" className={th}>Shown as</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-surface-700">
            {C.EVERYONE_MEASURES.map((m) => {
              const s = SOURCE_LABEL[m.tableId];
              return (
                <tr key={m.key}>
                  <th scope="row" className={`${td} font-medium text-white`}>
                    {MICRO_TESTS[m.key].name}
                  </th>
                  <td className={td}>
                    <SourceLink id={s.id} label={s.label} />, by sex and age
                  </td>
                  <td className={td}>A percentile and label for {C.domainLabel(m.skill).toLowerCase()}</td>
                </tr>
              );
            })}
            <tr>
              <th scope="row" className={`${td} font-medium text-white`}>
                {MICRO_TESTS.sitting_rising.name}
              </th>
              <td className={td}>
                <StudyLink study="brito" />, adults {srLo}–{srHi}
              </td>
              <td className={td}>The study&apos;s score group, not a percentile</td>
            </tr>
            <tr>
              <th scope="row" className={`${td} font-medium text-white`}>
                {MICRO_TESTS.one_leg_stand.name}
              </th>
              <td className={td}>
                <StudyLink study="araujo" />, adults {olLo}–{olHi}
              </td>
              <td className={td}>Held or not, not a percentile</td>
            </tr>
          </tbody>
        </table>
      </div>
      <ul className="list-disc space-y-1 pl-5 text-sm">
        <li>
          <strong className="text-white">Grip:</strong> the US national health survey measured grip with a dynamometer and adds the best reading from each hand. The table is
          built from the survey&apos;s own records, weighted to stand for the whole US population, by sex and decade of age.
        </li>
        <li>
          <strong className="text-white">Push-ups and sit-and-reach:</strong> a random sample of Norwegian adults aged 20–64, from the study&apos;s published data. The
          study&apos;s box reads {C.SIT_AND_REACH_FEET_CM} cm at the feet, so a reach measured from your toes has {C.SIT_AND_REACH_FEET_CM} added before it&apos;s compared.
        </li>
        <li>
          <strong className="text-white">Your row:</strong> your own decade when the study has one; if it pooled ages for want of people, the pooled row that holds your age;
          otherwise its nearest age group, which the card says. The study&apos;s own sample size is shown on every card.
        </li>
        <li>
          <strong className="text-white">Labels:</strong> the same five as cardio, from the same cut points ({C.EVERYONE_BANDS.flatMap((b) => (b.from === null ? [] : [`${b.from}th`])).join(", ")} percentiles). Outside the
          table&apos;s lowest or highest stored point, the card says so rather than guessing a number.
        </li>
      </ul>

      <h3 className="text-lg font-semibold text-white">The two reference points</h3>
      <p className="text-sm">
        Two tests come from studies that followed adults over time rather than from a table of percentiles, so they show the study&apos;s groups and nothing else. They&apos;re
        reference points, not a diagnosis, and they never feed the overall.
      </p>
      <ul className="list-disc space-y-1 pl-5 text-sm">
        <li>
          <strong className="text-white">Sitting-rising:</strong> <StudyLink study="brito" /> scored sitting down to the floor and standing back up from 0 to 10, taking a point
          off for each hand or knee used for support, and grouped scores as{" "}
          {C.SITTING_RISING.categories.map(([lo, hi]) => `${lo}–${hi}`).join(", ")}. In {srLo}–{srHi} year-olds, higher scores went with longer survival over about six
          years.
        </li>
        <li>
          <strong className="text-white">One-leg stand:</strong> <StudyLink study="araujo" /> asked {olLo}–{olHi} year-olds to stand on one leg for {C.ONE_LEG_STAND.seconds}{" "}
          seconds. About {C.ONE_LEG_STAND.unableShare}% didn&apos;t hold it, and that group had a higher death rate over about seven years.
        </li>
        <li>Outside a study&apos;s ages, the card says it says less about you. The step-by-step wording on each test&apos;s screen is mine where the abstracts don&apos;t give it.</li>
      </ul>

      <h3 className="text-lg font-semibold text-white">The overall among everyone</h3>
      <p className="text-sm">
        It needs your cardio fitness and at least {C.EVERYONE_OVERALL_MIN_SKILLS} skills in all. Each skill gets its own estimate from one result, starting at the middle of
        the population as the areas among CrossFitters do, and trusted in proportion to one over its error variance:
      </p>
      <ul className="list-disc space-y-1 pl-5 text-sm">
        <li>
          <strong className="text-white">Cardio:</strong> the error of converting your run to VO2max: half the distance between plus and minus {C.VO2_BAND_ML_KG_MIN}{" "}
          mL/kg/min on your row, squared, in z-score units.
        </li>
        <li>
          <strong className="text-white">A quick test:</strong> {C.HOME_TEST_VARIANCE}, because a home test is less exact than the study&apos;s (my judgment).
        </li>
        <li>
          <strong className="text-white">Time since the result:</strong> {C.DRIFT_Z2_PER_YEAR} per year, for both, as among CrossFitters.
        </li>
        <li>
          <strong className="text-white">Multipliers:</strong> the source&apos;s quality (NHANES {quality("nhanes-2011-2014")}, Kjær {quality("kjaer-2016")}), the row (your own
          or a pooled one {C.MATCH_MULTIPLIER.age}, the nearest age group {C.MATCH_MULTIPLIER.nearest_age}) and {C.TESTED_NOW_PRECISION} for a result you measured yourself
          today.
        </li>
      </ul>
      <p className="text-sm">
        Then the same formula as the overall among CrossFitters (average correlation about {C.DOMAIN_CORRELATION}, plus or minus one standard error, rounded outward to the
        nearest {C.OVERALL_ROUND_TO}). Each skill is compared with its own study, so it reads &ldquo;each skill against its own reference group&rdquo;. The label comes from the
        range&apos;s middle. With cardio alone, the page says &ldquo;Cardio fitness&rdquo;, never &ldquo;Overall&rdquo;.
      </p>
    </div>
  );
}
