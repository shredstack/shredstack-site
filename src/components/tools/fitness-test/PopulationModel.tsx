/**
 * Methodology → "How the profile compares you with other athletes" (#population-model, Phase 2b). Every
 * number is read from src/lib/fitness-profile/population/config.ts, never typed here. Design and evidence:
 * docs/how-fit-are-you/scoring-model.md and research.md.
 */
import Link from "next/link";
import { bundledLibrary } from "@/lib/fitness-profile/bundled-library";
import * as C from "@/lib/fitness-profile/population/config";
import { tablePopulationLabel } from "@/lib/fitness-profile/population";
import { referenceSource } from "@/data/reference-data/sources";
import { E1RM_MAX_REPS } from "@/lib/fitness-profile/score/config";
import { BUNDLED_MANIFEST, sourceAnchor } from "@/lib/reference-data/attribution";

const th = "py-2 pr-3 text-left text-xs font-semibold uppercase tracking-wider text-surface-400";
const td = "py-2 pr-3 align-top text-surface-200";
const link = "text-accent-400 underline hover:text-accent-300";

const TIER_LABEL: Record<string, string> = {
  not_started: "Not started",
  building: "Building",
  close: "Close",
  rx_sometimes: "RX sometimes",
  rx_reliable: "RX reliable",
  beyond_rx: "Beyond RX",
};

function TableName({ id }: { id: string }) {
  const sourceId = BUNDLED_MANIFEST.tables.find((t) => t.table_id === id)?.source_id;
  return sourceId ? (
    <a href={`#${sourceAnchor(sourceId)}`} className={link}>
      {tablePopulationLabel(id)}
    </a>
  ) : (
    <>{id}</>
  );
}

const fmt = (x: number) => String(Math.round(x * 1000) / 1000);

export function PopulationModel() {
  const lib = bundledLibrary();
  const name = (slug: string) => lib.lifts.get(slug)?.name ?? lib.benchmarks.get(slug)?.name ?? slug;
  const quality = (sourceId: string) => referenceSource(sourceId)?.quality_weight;
  const liftsWithout = [...lib.lifts.keys()].filter((slug) => !C.METRIC_MAP[slug]).length;
  return (
    <div className="space-y-4 text-surface-300">
      <p>
        Profiles imported from your training history are compared with published datasets (listed under{" "}
        <a href="#data-sources" className={link}>
          Data sources &amp; licenses
        </a>
        ). Lifts and benchmarks get a percentile in a real group of athletes; the areas of fitness, the overall range and &ldquo;most room to grow&rdquo; are{" "}
        <strong className="text-white">model estimates</strong> built on those percentiles. All of it is computed in your browser by one tested, deterministic module.
      </p>

      <h3 className="text-lg font-semibold text-white">What feeds each area</h3>
      <p className="text-sm">
        Weights are my judgment. Only these lifts and benchmarks have population data so far. A power snatch isn&apos;t a snatch and a clean isn&apos;t a clean and jerk, so
        every other lift shows &ldquo;No population data yet&rdquo; rather than borrowing another lift&apos;s table.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[40rem] text-sm">
          <caption className="sr-only">Which results feed which area, and the group each is compared with</caption>
          <thead>
            <tr>
              <th scope="col" className={th}>Result</th>
              <th scope="col" className={th}>Compared with</th>
              <th scope="col" className={th}>Feeds</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-surface-700">
            {Object.entries(C.METRIC_MAP).map(([slug, d]) => (
              <tr key={slug}>
                <th scope="row" className={`${td} font-medium text-white`}>
                  {name(slug)}
                  {d.singlesOnly && <span className="block text-xs font-normal text-surface-400">1-rep maxes only</span>}
                </th>
                <td className={td}>
                  <TableName id={d.primary} />
                  {d.fallback && (
                    <span className="block text-xs text-surface-400">
                      If that doesn&apos;t load: <TableName id={d.fallback} />
                    </span>
                  )}
                  {d.context?.map((c) => (
                    <span key={c} className="block text-xs text-surface-400">
                      Also shown, never scored: <TableName id={c} />
                    </span>
                  ))}
                </td>
                <td className={td}>
                  {Object.entries(d.weights)
                    .map(([k, w]) => `${C.domainLabel(k as C.DomainKey)} ${w}`)
                    .join(" · ")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm">
        Only Rx results of the workout as written, done as one effort, get a percentile. Scaled results are never compared with Rx, and interval pieces stay in your history.
        Gymnastics and other movements count through your readiness tier (below).
      </p>

      <h3 className="text-lg font-semibold text-white">Which group you&apos;re compared with</h3>
      <ul className="list-disc space-y-1 pl-5 text-sm">
        <li>Your own sex and age group (or a merged group containing it, like 55 and over) in the CrossFit Games profiles, plus your 10 lb bodyweight band for lifts when it has enough people.</li>
        <li>
          If that dataset has no row for your age group, the <strong className="text-white">nearest age group</strong> in it. For a 60+ athlete that&apos;s usually 55–59: a
          little younger, so if anything the result understates you.
        </li>
        <li>All ages only when you haven&apos;t given an age group. Every card says who you&apos;re compared with and how many people are in that group.</li>
        <li>Raw powerlifters are the main group only for bench press (there&apos;s no CrossFit bench data). For squat and deadlift they&apos;re shown alongside, never scored. Tables are never blended.</li>
      </ul>

      <h3 className="text-lg font-semibold text-white">From percentiles to an area score</h3>
      <p className="text-sm">
        Each percentile becomes a z-score. An area&apos;s score starts at the middle of the population and moves toward your results in proportion to how much each one can
        be trusted (a normal–normal, or empirical Bayes, model;{" "}
        <a href="https://doi.org/10.1080/01621459.1975.10479864" className={link} target="_blank" rel="noopener noreferrer">
          Efron &amp; Morris 1975
        </a>
        ). How much a result is trusted is one over its error variance, the sum of:
      </p>
      <ul className="list-disc space-y-1 pl-5 text-sm">
        <li>
          <strong className="text-white">How well it stands for the area:</strong> lift {C.ITEM_VARIANCE.lift}, named benchmark {C.ITEM_VARIANCE.benchmark}, run {C.ITEM_VARIANCE.run}
          , from how strongly these results move together in the CrossFit Games data (a lift says a lot about strength).
        </li>
        <li>
          <strong className="text-white">Estimating a 1-rep max</strong> from a set of 2–{E1RM_MAX_REPS} reps: about {C.E1RM_ERROR_PER_REP * 100}% error per rep above one (
          <a href="https://www.unm.edu/~rrobergs/478RMStrengthPrediction.pdf" className={link} target="_blank" rel="noopener noreferrer">
            Reynolds et al. 2006
          </a>
          ), divided by the spread of lifts in the population ({C.LIFT_LOG_SD} in log terms). A set from a class strength part that wasn&apos;t a max effort counts as &ldquo;at
          least&rdquo;.
        </li>
        <li>
          <strong className="text-white">Time since the result:</strong> {C.DRIFT_Z2_PER_YEAR} per year, so a year-old lift keeps about half the weight of a fresh one. That rate is an
          assumption until enough athletes import twice to measure it.
        </li>
        <li>
          <strong className="text-white">Multipliers:</strong> the source&apos;s quality (CrossFit data {quality("kaggle-crossfit-athletes")}, powerlifters {quality("openpowerlifting")}) and how close the group is to yours (your own or a
          merged age row {C.MATCH_MULTIPLIER.age}, the nearest age group {C.MATCH_MULTIPLIER.nearest_age}, all ages {C.MATCH_MULTIPLIER.all_ages}).
        </li>
      </ul>
      <p className="text-sm">
        Confidence comes from how much evidence is left uncertain (the posterior SD): high up to {C.CONFIDENCE_HIGH_MAX_SD}, medium up to {C.CONFIDENCE_MEDIUM_MAX_SD}, otherwise
        low. An area with no results says &ldquo;No data yet&rdquo;: it&apos;s never scored as average or low, and it&apos;s left out of everything below.
      </p>

      <h3 className="text-lg font-semibold text-white">Movement readiness: model estimates</h3>
      <p className="text-sm">
        There&apos;s no population data for gymnastics movements yet, so each movement&apos;s readiness tier maps to a fixed percentile band (my judgment, labelled{" "}
        <em>Model estimate</em>). A movement feeds the skills the movement library weights it toward, at the library&apos;s weights. Each counts as uncertain as the prior
        itself, and together they add at most {fmt(C.MODEL_ESTIMATE_MAX_PRECISION)} to a skill&apos;s precision. A skill fed only by these is always low confidence and is never
        picked as &ldquo;most room to grow&rdquo;. That&apos;s how flexibility, speed, agility, balance and accuracy get a score today; gymnastics itself is a readiness view of
        your movements, not one of the ten skills.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full max-w-md text-sm">
          <caption className="sr-only">Readiness tier to percentile band</caption>
          <thead>
            <tr>
              <th scope="col" className={th}>Tier</th>
              <th scope="col" className={th}>Band</th>
              <th scope="col" className={th}>Point used</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-surface-700">
            {Object.entries(C.TIER_BANDS).map(([tier, b]) => (
              <tr key={tier}>
                <th scope="row" className={`${td} font-medium text-white`}>
                  {TIER_LABEL[tier] ?? tier}
                </th>
                <td className={td}>
                  {b!.band[0]}–{b!.band[1]}
                </td>
                <td className={td}>{b!.point}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3 className="text-lg font-semibold text-white">The overall likely range</h3>
      <p className="text-sm">
        The mean of the ten skills that reach medium confidence or better (the energy systems re-slice the same results, so they&apos;d count each one twice). It needs at
        least {C.OVERALL_MIN_DOMAINS}. Model estimates never reach medium, so today only {C.MEASURABLE_SKILLS.map((k) => C.domainLabel(k).toLowerCase()).join(", ")} can
        count. Areas of fitness are only partly related (average correlation about {C.DOMAIN_CORRELATION}), so the mean is re-scaled to a population
        percentile, and it&apos;s shown as a range of plus or minus one standard error (about 68%), rounded outward to the nearest {C.OVERALL_ROUND_TO}. Never one sharp number.
      </p>

      <h3 className="text-lg font-semibold text-white">Most room to grow</h3>
      <p className="text-sm">
        Among the same areas, the one with the lowest score. It&apos;s called out only when its gap to the others is bigger than {C.STANDS_OUT_SE} standard error of that gap;
        otherwise the page says your areas are close together. The result named inside it is its lowest percentile that carries at least{" "}
        {Math.round(C.NAMED_RESULT_MIN_SHARE * 100)}% of the area&apos;s evidence. CrossFit coaching articles call this your &ldquo;weakest link&rdquo;; this tool uses CrossFit&apos;s
        own 2021 wording, &ldquo;where you have the most room for growth&rdquo;, because it&apos;s about where training pays off, not a verdict.
      </p>

      <h3 className="text-lg font-semibold text-white">What this doesn&apos;t cover yet</h3>
      <ul className="list-disc space-y-1 pl-5 text-sm">
        <li>
          Rowing, ski and bike, the mile, most named benchmarks, and {liftsWithout} of the {lib.lifts.size} library lifts: no public dataset fits them yet.
        </li>
        <li>Gymnastics prevalence (how many people can do a movement), which will replace the tier bands.</li>
        <li>
          A measured flexibility, agility, balance or accuracy among CrossFitters: only model estimates so far. Speed gets a small share from a 400 m run, not enough to reach
          medium confidence.
        </li>
        <li>
          Loads in workouts (vs the common RX load) and Open scores: shown on the page, not in these scores. See the{" "}
          <Link href="/tools/fitness-test/import" className={link}>
            import page
          </Link>
          .
        </li>
      </ul>
    </div>
  );
}
