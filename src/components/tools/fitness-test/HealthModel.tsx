/**
 * Methodology → "How health answers are compared" (#health-and-habits, Phase 5 PR B). Every number is read from
 * src/lib/fitness-profile/health/config.ts or the registry, never typed here. Design and evidence:
 * docs/how-fit-are-you/scoring-model.md#health-and-habits, research.md §9 and §10, D-164 to D-167 and D-180 onward.
 */
import * as H from "@/lib/fitness-profile/health/config";
import { HEALTH_CONSENT_VERSION } from "@/lib/fitness-profile/health/consent";
import { sourceAnchor } from "@/lib/reference-data/attribution";

const th = "py-2 pr-3 text-left text-xs font-semibold uppercase tracking-wider text-surface-400";
const td = "py-2 pr-3 align-top text-surface-200";
const link = "text-accent-400 underline hover:text-accent-300";

const rowWords = (row: string) => (row.endsWith("+") ? `${row.slice(0, -1)} and over` : row.replace("-", "–"));
const groupWords = (g: string) => (g === "60+" ? "60+" : g.replace("-", "–"));

export function HealthModel() {
  const rows = Object.entries(H.HEALTH_RHR_AGE_ROW).filter(([, v]) => v !== null) as [string, { row: string; spansRows: boolean }][];
  const le8 = H.LE8;
  return (
    <div className="space-y-4 text-surface-300">
      <p>
        <strong className="text-white">Health and habits</strong> is an optional section at the end of your results, for adults ({H.MIN_AGE_FOR_HEALTH} and over). Every
        question has &ldquo;I don&apos;t know&rdquo;. The answers are compared with public guidelines and US surveys, on your device. They <strong className="text-white">never change a fitness score</strong>,
        area or overall, and they&apos;re never part of the community percentiles.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr>
              <th className={th}>Answer</th>
              <th className={th}>Compared with</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-surface-800">
            <tr>
              <td className={td}>Resting heart rate</td>
              <td className={td}>
                The printed percentiles of seated resting pulse for US adults of your sex and age band, NHANES 1999–2008 (
                <a href={`#${sourceAnchor("ostchega-2011")}`} className={link}>
                  Ostchega et al. 2011
                </a>
                ), read between points like the other published tables. Shown as the share of that group with a higher pulse. A low resting heart rate is common in trained
                athletes, and a watch&apos;s overnight reading usually runs lower than a seated pulse; both notes are shown with the result.
              </td>
            </tr>
            <tr>
              <td className={td}>Blood pressure</td>
              <td className={td}>
                The 2025 AHA/ACC categories: Normal under {H.BP_CATEGORIES[0].systolicBelow}/{H.BP_CATEGORIES[0].diastolicBelow}; Elevated {H.BP_CATEGORIES[0].systolicBelow}–
                {H.BP_CATEGORIES[1].systolicBelow - 1} and under {H.BP_CATEGORIES[1].diastolicBelow}; stage 1 {H.BP_CATEGORIES[1].systolicBelow}–{H.BP_CATEGORIES[2].systolicBelow - 1} or{" "}
                {H.BP_CATEGORIES[1].diastolicBelow}–{H.BP_CATEGORIES[2].diastolicBelow - 1}; stage 2 {H.BP_CATEGORIES[2].systolicBelow} or {H.BP_CATEGORIES[2].diastolicBelow} and over.
                Anything above Normal says it&apos;s worth discussing with your doctor; only a reading above {H.BP_SEVERE.systolicAbove}/{H.BP_SEVERE.diastolicAbove} gets urgent wording. About{" "}
                {H.US_HYPERTENSION_SHARE.percent}% of US adults have high blood pressure (NHANES {H.US_HYPERTENSION_SHARE.years}).
              </td>
            </tr>
            <tr>
              <td className={td}>Waist and height</td>
              <td className={td}>
                Waist-to-height ratio in NICE&apos;s 2025 bands: {H.WHTR_BANDS[1].from} to under {H.WHTR_BANDS[2].from} healthy, {H.WHTR_BANDS[2].from} to under {H.WHTR_BANDS[3].from}{" "}
                increased, {H.WHTR_BANDS[3].from} and over high. NICE uses it for adults with a BMI under 35, including people with a lot of muscle; BMI itself isn&apos;t used.
                Height is asked here, not in About you.
              </td>
            </tr>
            <tr>
              <td className={td}>Sleep</td>
              <td className={td}>The AASM and Sleep Research Society&apos;s {H.SLEEP_RECOMMENDED_HOURS} or more hours a night for adults.</td>
            </tr>
            <tr>
              <td className={td}>Exercise</td>
              <td className={td}>
                The 2018 Physical Activity Guidelines: {H.PAG_AEROBIC_MINUTES} minutes a week, and strength work {H.PAG_STRENGTH_DAYS} days a week. Weekly minutes are days ×
                minutes, with hard or near-exhaustion minutes counted {H.VIGOROUS_MINUTE_WEIGHT}× (the published heart-health scoring&apos;s rule). About {H.US_MEET_BOTH_PAG.percent}% of US
                adults met both parts in {H.US_MEET_BOTH_PAG.year}.
              </td>
            </tr>
            <tr>
              <td className={td}>Nicotine and lab results</td>
              <td className={td}>
                The published heart-health scoring&apos;s categories. Labs are asked only after &ldquo;I have recent results&rdquo;, in mg/dL and %: non-HDL cholesterol (total minus
                HDL), and fasting glucose or HbA1c in the normal range (under {le8.glucoseNoDiabetes.fastingBelow} or {le8.glucoseNoDiabetes.a1cBelow}%) or the prediabetes range (
                {le8.glucoseNoDiabetes.fastingBelow}–{le8.glucoseNoDiabetes.prediabetesFastingBelow - 1}, or {le8.glucoseNoDiabetes.a1cBelow}–{le8.glucoseNoDiabetes.prediabetesA1cBelow - 0.1}%).
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p>
        <strong className="text-white">Age bands for resting heart rate.</strong> The survey reports wider age bands than the Open&apos;s groups. With an exact age, the band
        that contains it is used; otherwise:{" "}
        {rows.map(([g, v], i) => (
          <span key={g}>
            {i > 0 && "; "}
            {groupWords(g)} → {rowWords(v.row)}
            {v.spansRows ? " (spans two bands)" : ""}
          </span>
        ))}
        .
      </p>
      <p>
        <strong className="text-white">Heart-health summary.</strong> Each measure you answered gets the points published by the American Heart Association (Lloyd-Jones et al.,
        Circulation, 2022), from 0 to 100, and the summary is their average, shown as &ldquo;n of {H.HEART_MEASURES.length} measures&rdquo;. Diet isn&apos;t asked (there&apos;s no
        licensed short questionnaire yet) and body mass index isn&apos;t scored (it reads high for muscular athletes), so at most {H.HEART_MEASURES.length - H.NEVER_SCORED.length} of{" "}
        {H.HEART_MEASURES.length} count, and the summary is never compared with the US average, which needs all {H.HEART_MEASURES.length}. Treated blood pressure and cholesterol
        lose {le8.treatedPenalty} points, as published.
      </p>
      <p>
        <strong className="text-white">Nutrition habits</strong> are eight short questions in our own words, citing public guidelines. They aren&apos;t a validated dietary
        assessment, aren&apos;t scored, and are never compared with anyone else&apos;s diet. There are no weight, calorie or body-fat targets. A short note on eating enough to train
        (REDs) links to support services checked on {H.SUPPORT_LINKS_CHECKED}.
      </p>
      <p>
        <strong className="text-white">Not yet:</strong> a VO2max estimate from these answers for people with no run (the HUNT equation) and a &ldquo;fitness age&rdquo; wait until
        their sources and terms are checked.
      </p>
      <p className="text-xs text-surface-400">Health card version {HEALTH_CONSENT_VERSION}.</p>
    </div>
  );
}
