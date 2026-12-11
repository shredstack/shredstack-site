/**
 * Methodology → "Among everyone your age: cardio fitness" (#everyone-cardio, Phase 5 PR A). Every number is read
 * from src/lib/fitness-profile/population/config.ts or the registry, never typed here. Design and evidence:
 * docs/how-fit-are-you/scoring-model.md#among-everyone-your-age-cardio-fitness, research.md §8, D-172 and D-173.
 */
import { referenceSource } from "@/data/reference-data/sources";
import * as C from "@/lib/fitness-profile/population/config";
import { EVERYONE_BAND_LABEL, ageWords } from "@/lib/fitness-profile/population/copy";
import { danielsGilbertVo2max } from "@/lib/fitness-profile/population";
import { sourceAnchor } from "@/lib/reference-data/attribution";
import { MANDSAGER } from "@/lib/reference-data/config";

const th = "py-2 pr-3 text-left text-xs font-semibold uppercase tracking-wider text-surface-400";
const td = "py-2 pr-3 align-top text-surface-200";
const link = "text-accent-400 underline hover:text-accent-300";

/** Mandsager's own group names, in the same order as EVERYONE_BANDS (Table 2's columns). */
const PAPER_GROUP = ["Low", "Below average", "Above average", "High", "Elite"] as const;

/** Every cut point here (25, 50, 75, 97.7) takes "th". */
const pct = (p: number) => `${p}th`;
const studyN = MANDSAGER.wholeStudyN.toLocaleString("en-US");

export function EveryoneModel() {
  const source = referenceSource("mandsager-2018")!;
  const example = Math.round(danielsGilbertVo2max(5000, 25 * 60) * 10) / 10;
  const bands = C.EVERYONE_BANDS.map((b, i) => {
    const next = C.EVERYONE_BANDS[i + 1]?.from ?? null;
    const range = b.from === null ? `under the ${pct(next!)}` : next === null ? `${pct(b.from)} and up` : `${pct(b.from)} to under the ${pct(next)}`;
    return { key: b.key, label: EVERYONE_BAND_LABEL[b.key], paper: PAPER_GROUP[i], range };
  });
  const rows = Object.entries(C.EVERYONE_AGE_ROW);
  return (
    <div className="space-y-4 text-surface-300">
      <p>
        The rest of the profile compares you with people who train. This section compares your <strong className="text-white">cardio fitness</strong> with adults your age in
        general, using a measure that has general-population norms: VO2max, the most oxygen your body can use. No dataset links a CrossFit percentile to the general population,
        so nothing else is converted.
      </p>

      <h3 className="text-lg font-semibold text-white">The estimate</h3>
      <ul className="list-disc space-y-1 pl-5 text-sm">
        <li>
          <strong className="text-white">Which run:</strong> your newest Rx 5 km from the last {C.VO2_MAX_AGE_MONTHS} months, run as one effort. With no 5 km, your newest 1-mile
          run. A mile leans more on speed, so it can read a little high.
        </li>
        <li>
          <strong className="text-white">The formula:</strong> Daniels and Gilbert&apos;s race-time formula (<em>Oxygen Power</em>, 1979), which running&apos;s
          &ldquo;VDOT&rdquo; tables are built on. It works out the oxygen cost of your race pace, then divides by the share of VO2max a runner can hold for that long. A 25:00 5 km comes out at
          about {example} mL/kg/min.
        </li>
        <li>
          <strong className="text-white">A band, not one number:</strong> the formula wasn&apos;t built from lab tests of people like you and isn&apos;t peer-reviewed, so the
          page shows plus or minus {C.VO2_BAND_ML_KG_MIN} mL/kg/min (my judgment) and labels it <em>Model estimate</em>.
        </li>
        <li>
          <strong className="text-white">Never counted twice:</strong> the same run already feeds Cardio among CrossFitters, so this estimate doesn&apos;t change any area, the
          overall range or &ldquo;most room to grow&rdquo;.
        </li>
      </ul>

      <h3 className="text-lg font-semibold text-white">Who you&apos;re compared with</h3>
      <p className="text-sm">
        <a href={`#${sourceAnchor(source.source_id)}`} className={link}>
          Mandsager et al. 2018
        </a>{" "}
        followed {studyN} {source.population_label.charAt(0).toLowerCase() + source.population_label.slice(1)} and grouped them by sex and decade of
        age into five fitness groups, using peak METs estimated from treadmill speed and grade (1 MET = {C.ML_KG_MIN_PER_MET} mL/kg/min). Over a median of 8.4 years, each
        fitter group had a lower death rate, with no upper limit to the benefit seen. People sent for a treadmill test are less fit than a healthy sample, so this isn&apos;t &ldquo;the average American&rdquo;: it&apos;s a large clinical group
        of adults your age.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full max-w-xl text-sm">
          <caption className="sr-only">Mandsager&apos;s fitness groups and the labels this tool uses</caption>
          <thead>
            <tr>
              <th scope="col" className={th}>Percentile in your sex and decade</th>
              <th scope="col" className={th}>Paper&apos;s group</th>
              <th scope="col" className={th}>Shown as</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-surface-700">
            {bands.map((b) => (
              <tr key={b.key}>
                <td className={td}>{b.range}</td>
                <td className={td}>{b.paper}</td>
                <th scope="row" className={`${td} font-medium text-white`}>
                  {b.label}
                </th>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="list-disc space-y-1 pl-5 text-sm">
        <li>The label comes from your estimate&apos;s middle. The percentile range comes from both ends of the band, rounded outward to the nearest {C.EVERYONE_ROUND_TO}.</li>
        <li>
          The paper only gives the four cut points, so below the {pct(C.EVERYONE_BANDS[1].from!)} and above the {pct(C.EVERYONE_BANDS[4].from!)} the page says so rather than
          guessing a number.
        </li>
        <li>
          <strong className="text-white">Your decade:</strong> an exact age uses its own decade. An age group uses the decade that holds it (
          {rows
            .filter(([, r]) => r)
            .map(([g, r]) => `${ageWords(g)} → ${ageWords(r!.row)}`)
            .join(", ")}
          ). The two that span more than one decade say the result may understate you. Under 18 there&apos;s no adult comparison.
        </li>
        <li>
          The paper doesn&apos;t give the number of people in each group, so cards show the whole study&apos;s {studyN}.
        </li>
      </ul>
    </div>
  );
}
