/**
 * Methodology → "Among everyone your age: cardio from your answers" (#everyone-cardio-answers, Phase 5 PR B-2). Every
 * number is read from src/lib/fitness-profile/health/config.ts, never typed here. Design and evidence:
 * docs/how-fit-are-you/scoring-model.md#among-everyone-your-age-from-your-answers, research.md §8.5, D-190 to D-198, D-206.
 */
import { HUNT_AGE_GROUP_SPAN, HUNT_BMI, HUNT_DAYS_TO_FREQUENCY, HUNT_PA, HUNT_RHR_FILL, HUNT_WAIST, type HuntEquation } from "@/lib/fitness-profile/health/config";
import { sourceAnchor } from "@/lib/reference-data/attribution";

const th = "py-2 pr-3 text-left text-xs font-semibold uppercase tracking-wider text-surface-400";
const td = "py-2 pr-3 align-top text-surface-200";
const link = "text-accent-400 underline hover:text-accent-300";

const signed = (x: number) => (x < 0 ? `− ${-x}` : `+ ${x}`);
const equation = (c: HuntEquation, body: string) => `${c.intercept} ${signed(c.age)} × age ${signed(c.pa)} × activity ${signed(c.body)} × ${body} ${signed(c.rhr)} × resting heart rate`;

export function EveryoneAnswersModel() {
  const rows = [
    { name: "Men, with a waist", eq: equation(HUNT_WAIST.male, "waist (cm)"), see: HUNT_WAIST.male.see, r2: HUNT_WAIST.male.r2 },
    { name: "Women, with a waist", eq: equation(HUNT_WAIST.female, "waist (cm)"), see: HUNT_WAIST.female.see, r2: HUNT_WAIST.female.r2 },
    { name: "Men, height and weight", eq: equation(HUNT_BMI.male, "BMI"), see: HUNT_BMI.male.see, r2: HUNT_BMI.male.r2 },
    { name: "Women, height and weight", eq: equation(HUNT_BMI.female, "BMI"), see: HUNT_BMI.female.see, r2: HUNT_BMI.female.r2 },
  ];
  const f = HUNT_PA.frequency;
  const d = HUNT_PA.duration;
  const i = HUNT_PA.intensity;
  const days45 = HUNT_DAYS_TO_FREQUENCY[4].score;
  const span60 = HUNT_AGE_GROUP_SPAN["60+"]!;
  return (
    <div className="space-y-4 text-surface-300">
      <p>
        With no 5 km or mile time, the cardio card can still give a <strong className="text-white">rough</strong> estimate from answers you gave in Health and habits: your
        age, your waist (or your height and weight), your resting heart rate and how you exercise. It uses the non-exercise model from Norway&apos;s HUNT Study, fitted on
        4,260 healthy adults (2,067 men and 2,193 women) whose VO2max was measured on a treadmill. A run time always replaces it.
      </p>

      <h3 className="text-lg font-semibold text-white">The equations</h3>
      <p className="text-sm">
        One equation for each sex, giving VO2max in mL/kg/min. With a waist, the 2011 model (
        <a href={HUNT_WAIST.source.url} className={link}>
          Nes et al. 2011
        </a>
        ); with no waist but a height and a bodyweight, the same group&apos;s BMI model (
        <a href={HUNT_BMI.source.url} className={link}>
          Nes et al. 2014
        </a>
        ), which they report as about as accurate.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <caption className="sr-only">The HUNT non-exercise equations</caption>
          <thead>
            <tr>
              <th scope="col" className={th}>Model</th>
              <th scope="col" className={th}>VO2max =</th>
              <th scope="col" className={th}>Error (SEE)</th>
              <th scope="col" className={th}>R²</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-surface-700">
            {rows.map((r) => (
              <tr key={r.name}>
                <th scope="row" className={`${td} font-medium text-white`}>
                  {r.name}
                </th>
                <td className={`${td} break-words`}>{r.eq}</td>
                <td className={td}>{r.see}</td>
                <td className={td}>{r.r2}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm">
        <strong className="text-white">Where these numbers come from:</strong> both papers are paywalled and haven&apos;t been read yet. The coefficients are as several
        open-access papers print them, identically (for example{" "}
        <a href={HUNT_WAIST.source.restatedIn[0]} className={link}>
          Peterman et al. 2020
        </a>{" "}
        and{" "}
        <a href={HUNT_BMI.source.restatedIn[0]} className={link}>
          Lerfald et al. 2024
        </a>
        ); the 2011 errors and R² are from its abstract. If the papers differ, they win and this page changes.
      </p>

      <h3 className="text-lg font-semibold text-white">The activity score (0 to {HUNT_PA.max})</h3>
      <p className="text-sm">How often × how hard × how long, scored the way the HUNT model scores its three questions:</p>
      <ul className="list-disc space-y-1 pl-5 text-sm">
        <li>
          <strong className="text-white">How often</strong> (your days a week): 0 days → {f.never}; 1 → {f.weekly}; 2 or 3 → {f.twoToThree}; 6 or 7 (&ldquo;almost every
          day&rdquo;) → {f.almostDaily}. HUNT has no answer for 4 or 5 days, so they count {days45}, with the difference added to the error (my judgment).
        </li>
        <li>
          <strong className="text-white">How hard:</strong> easy → {i.easy}; out of breath and sweating → {i.hard}; near exhaustion → {i.max}.
        </li>
        <li>
          <strong className="text-white">How long:</strong> under {d.cutoffMinutes} minutes → {d.under}; {d.cutoffMinutes} minutes or more → {d.atLeast}.
        </li>
        <li>Your strength days aren&apos;t used: HUNT asks about exercise in general, so a hard strength session already counts in your days.</li>
      </ul>

      <h3 className="text-lg font-semibold text-white">What it needs, and what it fills in</h3>
      <ul className="list-disc space-y-1 pl-5 text-sm">
        <li>
          <strong className="text-white">Needed:</strong> your sex, an age group, the three exercise answers (with 0 days, only that one), and your waist or your height and
          bodyweight. How you exercise and your body size are never guessed from population averages (that would move one person&apos;s estimate a lot), so without them there&apos;s no estimate yet.
        </li>
        <li>
          <strong className="text-white">An age group without an exact age:</strong> its middle, with its width added to the error ({span60.from}+ is treated as{" "}
          {span60.from}–{span60.to}, my judgment).
        </li>
        <li>
          <strong className="text-white">No resting heart rate:</strong> the typical one (the {HUNT_RHR_FILL.centre}th percentile) for US adults of your sex and age (
          <a href={`#${sourceAnchor("ostchega-2011")}`} className={link}>
            NHANES 1999–2008
          </a>
          ), with that group&apos;s spread added to the error. It moves the estimate least of the four inputs, so this widens the band only a little. Trained people often have a
          lower resting heart rate, so adding yours can raise the estimate. It isn&apos;t shown as your own value anywhere.
        </li>
        <li>
          HUNT measured resting heart rate lying down after 10 minutes&apos; rest; a seated pulse usually reads a little higher, which would lower the estimate slightly. Not
          corrected.
        </li>
      </ul>

      <h3 className="text-lg font-semibold text-white">The band</h3>
      <p className="text-sm">
        The card shows plus or minus one combined standard deviation (about 68%): the model&apos;s own error, plus the error from each answer that was a range or filled in,
        added as variances. It&apos;s placed on the same groups as a run (Mandsager 2018): the label from the middle, the percentile range from both ends.
      </p>

      <h3 className="text-lg font-semibold text-white">What it can miss</h3>
      <ul className="list-disc space-y-1 pl-5 text-sm">
        <li>
          <strong className="text-white">Built in Norway:</strong> in about 700 US adults, the model&apos;s average was about 6 mL/kg/min higher than their measured VO2max (
          <a href={HUNT_WAIST.source.restatedIn[0]} className={link}>
            Peterman et al. 2020
          </a>
          ); part of that may come from converting that study&apos;s activity questions. In adults with obesity it often read high.
        </li>
        <li>
          <strong className="text-white">Very fit people:</strong> it hasn&apos;t been checked in athletes or CrossFitters. The activity score tops out at {HUNT_PA.max}, and a
          model like this pulls the fittest toward the middle, so a very active athlete may read low.
        </li>
        <li>Those two point in opposite directions and neither has a known size for people who train, so neither is corrected.</li>
      </ul>

      <h3 className="text-lg font-semibold text-white">Where it shows, and where it doesn&apos;t</h3>
      <ul className="list-disc space-y-1 pl-5 text-sm">
        <li>Only on the &ldquo;Among everyone your age&rdquo; cardio card, labelled &ldquo;Estimated from your answers&rdquo;, and only with no run time.</li>
        <li>
          Never in a CrossFitter skill, either overall or &ldquo;most room to grow&rdquo;: it&apos;s from health answers, and they never change a score. It doesn&apos;t count toward
          the overall among everyone either; that needs a run time.
        </li>
        <li>It&apos;s worked out in your browser and never saved or sent, even when you save your health answers.</li>
      </ul>
    </div>
  );
}
