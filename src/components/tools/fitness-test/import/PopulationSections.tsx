"use client";

/**
 * The population layer on the v2 results page (Phase 2b): the profile section, percentile blocks on lift
 * and benchmark cards, the Engine section and the Data & confidence additions. Every string comes from the
 * population copy module or this file; the design is docs/how-fit-are-you/product.md#results-page-v2-profile.
 */
import Link from "next/link";
import { referenceSource } from "@/data/reference-data/sources";
import type { DomainScore, EveryoneCardio, EveryoneComparison, EveryoneMeasure, EveryoneResult, EveryoneThreshold, PopulationItem, PopulationResult } from "@/lib/fitness-profile/population";
import type { AnswersCardio } from "@/lib/fitness-profile/health/hunt";
import { HUNT_LABEL, HUNT_OPEN_HEALTH_LINK, HUNT_OVERALL_NEEDS_RUN } from "@/lib/fitness-profile/health/copy";
import { domainLabel, ENERGY_DOMAINS, EVERYONE_MEASURES, SKILL_DOMAINS, TABLE, type DomainKey } from "@/lib/fitness-profile/population/config";
import {
  COMMUNITY_NOTE,
  EVERYONE_ADD_RUN_LINK,
  EVERYONE_CARDIO_TITLE,
  EVERYONE_GROUP_NOTE,
  EVERYONE_MEASURE_TITLE,
  EVERYONE_METHOD_LINK,
  EVERYONE_OVERALL_TITLE,
  EVERYONE_TEST_ABOUT_LINK,
  EVERYONE_TESTS_LINK,
  EVERYONE_TESTS_PROMPT,
  everyoneOverallHeadline,
  TESTED_NOW_BADGE,
  communityBadge,
  communityEarlyNote,
  LEFT_OUT_UNTIL_LOADED,
  loadFailedText,
  LOADING_TEXT,
  LOWER_BOUND_NOTE,
  MODEL_ONLY_NOTE,
  NO_DATA_YET,
  ordinal,
  overallFromText,
  RADAR_LEGEND,
  RADAR_NO_DATA,
  RETRY_LABEL,
  SKILL_NOT_MEASURED,
  TEN_SKILLS_NOTE,
} from "@/lib/fitness-profile/population/copy";
import { tablePopulationLabel } from "@/lib/fitness-profile/population";
import { shortDate } from "@/lib/fitness-profile/review";
import { COMMUNITY_SOURCE_ID } from "@/lib/fitness-profile/community/config";
import { sourceAnchor } from "@/lib/reference-data/attribution";
import { Radar, type RadarAxis } from "../Radar";
import { Tag } from "../ui";

export const METHODOLOGY = "/tools/fitness-test/methodology";
/** The methodology section on the VO2max estimate and Mandsager's groups (Phase 5). */
export const EVERYONE_ANCHOR = "everyone-cardio";
/** The methodology section on the estimate from health answers (Phase 5 PR B-2). */
export const EVERYONE_ANSWERS_ANCHOR = "everyone-cardio-answers";
/** The methodology section on the quick tests, their references and the overall among everyone (Phase 5 PR C). */
export const EVERYONE_TESTS_ANCHOR = "everyone-tests";
/** The questionnaire, straight to the quick tests (D-202). */
export const TESTS_HREF = "/tools/fitness-test/questions?open=tests";
/** Manual entry's benchmarks panel, where a 5 km or mile time can be added. */
export const ADD_RUN_HREF = "/tools/fitness-test/manual#mf-benchmarks";
/** Where a Community badge links (the methodology section on community percentiles, D-106). */
export const COMMUNITY_ANCHOR = "community-profile";

/** The source badge on a percentile: Reference, or Community with its n and early-read label. */
function SourceBadge({ c }: { c: NonNullable<PopulationItem["comparison"]> }) {
  if (c.source_id === COMMUNITY_SOURCE_ID) {
    return (
      <Tag kind="community" href={`${METHODOLOGY}#${COMMUNITY_ANCHOR}`}>
        {communityBadge(c.n, Boolean(c.early))}
      </Tag>
    );
  }
  return (
    <Tag kind="reference" href={`${METHODOLOGY}#${sourceAnchor(c.source_id)}`}>
      Reference · n = {c.n.toLocaleString("en-US")}
    </Tag>
  );
}

function ConfidencePill({ level }: { level: "high" | "medium" | "low" }) {
  return <span className="rounded-full border border-surface-600 px-2 py-0.5 text-[11px] uppercase tracking-wide text-surface-300">{level} confidence</span>;
}

function RetryButton({ onRetry }: { onRetry: () => void }) {
  return (
    <button type="button" onClick={onRetry} className="ml-2 font-medium text-accent-400 underline hover:text-accent-300">
      {RETRY_LABEL}
    </button>
  );
}

/** A result's percentile, or why it has none. Never shown as low when a table didn't load. */
export function ComparisonBlock({ item, onRetry }: { item: PopulationItem | undefined; onRetry: () => void }) {
  if (!item) return null;
  if (item.status === "loading") {
    return (
      <p className="mt-2 text-sm text-surface-400" aria-live="polite">
        {LOADING_TEXT}
      </p>
    );
  }
  if (item.status === "load_failed") {
    return (
      <p className="mt-2 text-sm text-surface-300" role="status">
        {item.message}
        <RetryButton onRetry={onRetry} />
      </p>
    );
  }
  if (item.status !== "ok" || !item.comparison) {
    return item.message ? (
      <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-surface-300">
        <Tag kind="history">Your history</Tag>
        <span>{item.message}</span>
      </p>
    ) : null;
  }
  const c = item.comparison;
  return (
    <div className="mt-3 rounded-lg border border-surface-700 bg-surface-900/40 p-3 text-sm">
      <p className="flex flex-wrap items-center gap-2">
        <strong className="text-base text-white">{c.headline}</strong>
        <SourceBadge c={c} />
      </p>
      <p className="mt-1 text-surface-300">Compared with {c.comparedWith}</p>
      {c.early && <p className="mt-1 text-surface-400">{communityEarlyNote(c.n)}</p>}
      {item.lowerBound && <p className="mt-1 text-surface-400">{LOWER_BOUND_NOTE}</p>}
      {item.message && <p className="mt-1 text-surface-400">{item.message}</p>}
      {c.matchNotes.map((n) => (
        <p key={n} className="mt-1 text-surface-400">
          {n}
        </p>
      ))}
      {item.context
        .filter((x) => x.text)
        .map((x) => (
          <p key={x.table_id} className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-surface-400">
            <span>{x.text}</span>
            {x.comparison && x.comparison.source_id === COMMUNITY_SOURCE_ID && <SourceBadge c={x.comparison} />}
            {x.status === "load_failed" && <RetryButton onRetry={onRetry} />}
          </p>
        ))}
    </div>
  );
}

// ── Among everyone your age (Phase 5 PR A) ──────────────────────────────────────────────────

/**
 * "Among everyone your age": the cardio card, a card per quick test with a reference (D-201), the thresholds (D-204)
 * and the overall among everyone (D-203). None of it feeds a CrossFitter skill (D-172).
 */
export function EveryoneSection({
  everyone,
  onRetry,
  fromAnswers = null,
  onOpenHealth,
}: {
  everyone: EveryoneResult;
  onRetry: () => void;
  /** With no eligible run: the cardio card from the health answers (PR B-2). Never part of the overall (D-206). */
  fromAnswers?: AnswersCardio | null;
  onOpenHealth?: () => void;
}) {
  const o = everyone.overall;
  // The overall needs cardio from a run: say so plainly when the card above shows the rougher estimate from answers.
  const overallText = fromAnswers?.status === "ok" && o.status !== "ok" && !o.skills.includes("cardio") ? HUNT_OVERALL_NEEDS_RUN : o.status === "ok" ? null : o.text;
  return (
    <div className="space-y-4">
      {(o.status === "ok" || o.skills.length > 0) && (
        <article className="rounded-xl border border-surface-700 bg-surface-800/60 p-4">
          <h3 className="flex flex-wrap items-center gap-2 text-sm font-semibold uppercase tracking-wide text-surface-400">
            {EVERYONE_OVERALL_TITLE}
            <Tag kind="estimate" href={`${METHODOLOGY}#${EVERYONE_TESTS_ANCHOR}`}>
              Model estimate
            </Tag>
          </h3>
          {o.status === "ok" ? (
            <div className="mt-2 space-y-1 text-sm">
              <p className="text-lg font-semibold text-white">{everyoneOverallHeadline(o.label)}</p>
              <p className="text-surface-200">{o.text}</p>
              <p className="text-surface-400">{o.detail}</p>
            </div>
          ) : (
            <p className="mt-2 text-sm text-surface-300">{overallText}</p>
          )}
        </article>
      )}
      <div className="grid gap-4 md:grid-cols-2 pdf-cols-2">
        <CardioCard cardio={fromAnswers ?? everyone.cardio} onRetry={onRetry} onOpenHealth={onOpenHealth} />
        {everyone.measures.map((m) => (
          <MeasureCard key={m.key} m={m} onRetry={onRetry} />
        ))}
        {everyone.thresholds.map((t) => (
          <ThresholdCard key={t.test} t={t} />
        ))}
      </div>
      {everyone.measures.length < EVERYONE_MEASURES.length && (
        <p className="text-sm text-surface-300">
          {EVERYONE_TESTS_PROMPT}{" "}
          <Link href={TESTS_HREF} className="font-medium text-accent-400 underline hover:text-accent-300">
            {EVERYONE_TESTS_LINK}
          </Link>
        </p>
      )}
    </div>
  );
}

/** A quick test against its table (D-201): a Reference badge, and Tested now (the athlete did it here). */
function MeasureCard({ m, onRetry }: { m: EveryoneMeasure; onRetry: () => void }) {
  const c = m.comparison;
  return (
    <article className="rounded-xl border border-surface-700 bg-surface-800/60 p-4">
      <h3 className="flex flex-wrap items-center gap-2 text-sm font-semibold uppercase tracking-wide text-surface-400">
        {EVERYONE_MEASURE_TITLE[m.key]}
        {c && (
          <Tag kind="reference" href={`${METHODOLOGY}#${sourceAnchor(c.source_id)}`}>
            Reference · n = {c.n.toLocaleString("en-US")}
          </Tag>
        )}
        <Tag kind="self_report">{TESTED_NOW_BADGE}</Tag>
      </h3>
      {m.status === "ok" && c ? (
        <div className="mt-2 space-y-1 text-sm">
          <p className="text-lg font-semibold text-white">{m.headline}</p>
          <p className="text-surface-200">{m.rangeText}</p>
          <p className="text-surface-300">
            {m.name}: {m.valueText} · {m.month}
          </p>
          <p className="text-surface-300">Compared with {c.comparedWith}</p>
          {m.notes.map((n) => (
            <p key={n} className="text-surface-400">
              {n}
            </p>
          ))}
          <p>
            <a href={`${METHODOLOGY}#${EVERYONE_TESTS_ANCHOR}`} className="text-accent-400 underline hover:text-accent-300">
              {EVERYONE_METHOD_LINK}
            </a>
          </p>
        </div>
      ) : m.status === "loading" ? (
        <p className="mt-2 text-sm text-surface-400" aria-live="polite">
          {m.message}
        </p>
      ) : m.status === "load_failed" ? (
        <p className="mt-2 text-sm text-surface-300" role="status">
          {m.message}
          <RetryButton onRetry={onRetry} />
        </p>
      ) : (
        <p className="mt-2 text-sm text-surface-300">{m.message}</p>
      )}
    </article>
  );
}

/** A threshold (D-204): the study's own groups, never a percentile. */
function ThresholdCard({ t }: { t: EveryoneThreshold }) {
  return (
    <article className="rounded-xl border border-surface-700 bg-surface-800/60 p-4">
      <h3 className="flex flex-wrap items-center gap-2 text-sm font-semibold uppercase tracking-wide text-surface-400">
        {t.name}
        <Tag kind="self_report">{TESTED_NOW_BADGE}</Tag>
      </h3>
      <div className="mt-2 space-y-1 text-sm">
        <p className="text-lg font-semibold text-white">{t.headline}</p>
        <p className="text-surface-300">{t.text}</p>
        <p>
          <a href={`${METHODOLOGY}#${EVERYONE_TESTS_ANCHOR}`} className="text-accent-400 underline hover:text-accent-300">
            {EVERYONE_TEST_ABOUT_LINK}
          </a>
        </p>
      </div>
    </article>
  );
}

/**
 * The cardio card: estimated VO2max on Mandsager 2018's groups (D-172, D-173). A Reference badge for the table and
 * a Model estimate badge for the VO2max, both linking to the methodology. Never a diagnosis; never feeds a domain.
 */
function CardioCard({ cardio, onRetry, onOpenHealth }: { cardio: EveryoneCardio | AnswersCardio; onRetry: () => void; onOpenHealth?: () => void }) {
  const c = cardio.comparison;
  // PR B-2: from the health answers (HUNT), labelled as such, with its own methodology section.
  const answers = "source" in cardio && cardio.source === "answers" ? cardio : null;
  const method = `${METHODOLOGY}#${answers ? EVERYONE_ANSWERS_ANCHOR : EVERYONE_ANCHOR}`;
  return (
    <article className="rounded-xl border border-surface-700 bg-surface-800/60 p-4">
      <h3 className="flex flex-wrap items-center gap-2 text-sm font-semibold uppercase tracking-wide text-surface-400">
        {EVERYONE_CARDIO_TITLE}
        {c && (
          <>
            <Tag kind="reference" href={`${METHODOLOGY}#${sourceAnchor(c.source_id)}`}>
              Reference · n = {c.n.toLocaleString("en-US")} (whole study)
            </Tag>
            {!answers && (
              <Tag kind="estimate" href={method}>
                Model estimate
              </Tag>
            )}
          </>
        )}
      </h3>
      {cardio.status === "ok" && c ? (
        <div className="mt-2 space-y-1 text-sm">
          <p className="text-lg font-semibold text-white">{cardio.headline}</p>
          {answers && (
            <p className="flex flex-wrap items-center gap-2 text-surface-200" data-testid="cardio-from-answers">
              <span className="font-medium">{HUNT_LABEL}</span>
              <Tag kind="estimate" href={method}>
                Model estimate
              </Tag>
            </p>
          )}
          <p className="text-surface-200">{cardio.rangeText}</p>
          <p className="flex flex-wrap items-center gap-2 text-surface-300">
            <span>
              {cardio.estimateText}
              {cardio.run && ` ${shortDate(cardio.run.date)}.`}
            </span>
            {cardio.run?.selfReported && <Tag kind="self_report">You told us</Tag>}
          </p>
          <p className="text-surface-300">Compared with {c.comparedWith}</p>
          {cardio.notes.map((n) => (
            <p key={n} className="text-surface-400">
              {n}
            </p>
          ))}
          <p className="text-surface-400">{EVERYONE_GROUP_NOTE}</p>
          <p>
            <a href={method} className="text-accent-400 underline hover:text-accent-300">
              {EVERYONE_METHOD_LINK}
            </a>
          </p>
        </div>
      ) : cardio.status === "loading" ? (
        <p className="mt-2 text-sm text-surface-400" aria-live="polite">
          {cardio.message}
        </p>
      ) : cardio.status === "load_failed" ? (
        <p className="mt-2 text-sm text-surface-300" role="status">
          {cardio.message}
          <RetryButton onRetry={onRetry} />
        </p>
      ) : (
        <p className="mt-2 text-sm text-surface-300">
          {cardio.message}
          {cardio.status === "no_run" && (
            <>
              {" "}
              <Link href={ADD_RUN_HREF} className="font-medium text-accent-400 underline hover:text-accent-300">
                {EVERYONE_ADD_RUN_LINK}
              </Link>
            </>
          )}
          {answers?.openHealth && onOpenHealth && (
            <>
              {" · "}
              <button type="button" onClick={onOpenHealth} className="font-medium text-accent-400 underline hover:text-accent-300">
                {HUNT_OPEN_HEALTH_LINK}
              </button>
            </>
          )}
        </p>
      )}
    </article>
  );
}

// ── Your profile ──────────────────────────────────────────────────────────────────────────

const axis = (domains: Record<DomainKey, DomainScore | null>, key: DomainKey): RadarAxis => {
  const d = domains[key];
  return { key, label: domainLabel(key), value: d ? d.percentile : null, lowConfidence: d ? d.confidence === "low" : undefined };
};

/** One skill or system: its score on the first row, "What fed this" on a full-width second row (readable on a phone). */
function DomainRow({ d, k, items }: { d: DomainScore | null; k: DomainKey; items: PopulationItem[] }) {
  const td = "py-2 pr-3 align-top";
  if (!d) {
    return (
      <tbody className="border-t border-surface-700">
        <tr>
          <th scope="row" className={`${td} font-medium text-white`}>
            {domainLabel(k)}
          </th>
          <td className={`${td} text-surface-400`} colSpan={2}>
            {NO_DATA_YET}
          </td>
        </tr>
      </tbody>
    );
  }
  const fed = d.contributors.map((c) => {
    const item = items.find((i) => i.id === c.itemId);
    const p = c.modelEstimate ? `model estimate ~${ordinal(c.percentile)}` : `${ordinal(Math.round(c.percentile))}`;
    return `${c.name}${item?.valueText ? ` ${item.valueText}` : ""} (${p}, ${Math.round(c.share * 100)}%)`;
  });
  return (
    <tbody className="border-t border-surface-700">
      <tr>
        <th scope="row" className={`${td} font-medium text-white`}>
          {d.label}
        </th>
        <td className={`${td} text-surface-100`}>
          ~{ordinal(Math.round(d.percentile))} <span className="text-xs text-surface-400">({Math.round(d.range[0])}–{Math.round(d.range[1])})</span>
        </td>
        <td className={td}>
          <ConfidencePill level={d.confidence} />
        </td>
      </tr>
      <tr>
        <td colSpan={3} className="pb-3 pr-3 text-xs text-surface-400">
          <span className="font-semibold text-surface-300">What fed this:</span> {fed.join("; ")}
          {d.modelOnly && <span className="block">{MODEL_ONLY_NOTE}</span>}
        </td>
      </tr>
    </tbody>
  );
}

export function ProfileSection({ population, onRetry, gapFillHref }: { population: PopulationResult; onRetry: () => void; gapFillHref?: string }) {
  // The "Among everyone" tables say they didn't load on their own cards; this line is about the CrossFitter tables.
  const failed = population.tables.failed.filter((id) => id !== TABLE.everyone && id !== TABLE.grip && id !== TABLE.kjaer);
  return (
    <div className="space-y-5">
      <p className="rounded-xl border border-surface-700 bg-surface-800/60 p-4 text-sm text-surface-200">
        {population.caveat}
        {population.items.some((i) => i.badge === "community" || i.context.some((x) => x.comparison?.source_id === COMMUNITY_SOURCE_ID)) && <span className="mt-2 block">{COMMUNITY_NOTE}</span>}
      </p>

      {failed.length > 0 && (
        <p className="text-sm text-surface-300" role="status">
          {failed.map((id) => loadFailedText(tablePopulationLabel(id))).join(" ")} {LEFT_OUT_UNTIL_LOADED}
          <RetryButton onRetry={onRetry} />
        </p>
      )}

      {population.status === "loading" || !population.domains ? (
        <div className="rounded-xl border border-dashed border-surface-600 bg-surface-800/40 p-4 text-surface-300" aria-live="polite">
          {LOADING_TEXT}
        </div>
      ) : (
        <ProfileBody population={population} domains={population.domains} gapFillHref={gapFillHref} />
      )}
    </div>
  );
}

function ProfileBody({ population, domains, gapFillHref }: { population: PopulationResult; domains: Record<DomainKey, DomainScore | null>; gapFillHref?: string }) {
  const o = population.overall!;
  const r = population.roomToGrow!;
  const energy: RadarAxis[] = ENERGY_DOMAINS.map((k) => axis(domains, k));
  return (
    <>
      <div className="grid gap-4 md:grid-cols-2 pdf-cols-2">
        <article className="rounded-xl border border-surface-700 bg-surface-800/60 p-4">
          <h3 className="flex flex-wrap items-center gap-2 text-sm font-semibold uppercase tracking-wide text-surface-400">
            Overall likely range
            <Tag kind="estimate" href={`${METHODOLOGY}#population-model`}>
              Model estimate
            </Tag>
          </h3>
          <p className="mt-2 text-lg font-semibold text-white">{o.text}</p>
          {o.status === "ok" && <p className="mt-1 text-sm text-surface-400">{overallFromText(o.domains.map(domainLabel))}</p>}
        </article>
        <article className="rounded-xl border border-surface-700 bg-surface-800/60 p-4">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-surface-400">Most room to grow</h3>
          <p className="mt-2 text-surface-200">
            <strong className="text-lg text-white">{r.heading}</strong> {r.text}
          </p>
        </article>
      </div>
      {population.addData && (
        <p className="text-sm text-surface-300">
          {population.addData.text}
          {gapFillHref && (
            <>
              {" "}
              <Link href={gapFillHref} className="font-medium text-accent-400 underline hover:text-accent-300">
                Answer a few quick questions
              </Link>
            </>
          )}
        </p>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        <Radar title="Energy systems" axes={energy} gaps noDataLabel={RADAR_NO_DATA} />
        <p className="self-center text-xs text-surface-400">{RADAR_LEGEND}</p>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Your profile among CrossFitters by skill and energy system, with what fed each one</caption>
          <thead className="text-xs uppercase tracking-wider text-surface-400">
            <tr>
              <th scope="col" className="py-2 pr-3">Skill or system</th>
              <th scope="col" className="py-2 pr-3">Percentile (likely range)</th>
              <th scope="col" className="py-2 pr-3">Confidence</th>
            </tr>
          </thead>
          {[...SKILL_DOMAINS, ...ENERGY_DOMAINS].map((k) => (
            <DomainRow key={k} k={k} d={domains[k]} items={population.items} />
          ))}
        </table>
      </div>
    </>
  );
}

// ── Your ten skills (Phase 5 PR C, D-160, D-205) ───────────────────────────────────────────

/** Where each skill's "Among everyone" result comes from: cardio's card or a quick test's. */
function everyoneFor(e: EveryoneResult, k: DomainKey): { label: string; percentile: number; clamped: "below_range" | "above_range" | null } | null {
  if (k === "cardio" && e.cardio.status === "ok" && e.cardio.comparison) return { label: e.cardio.comparison.label, percentile: e.cardio.comparison.percentile, clamped: e.cardio.comparison.clamped };
  const m = e.measures.find((x) => x.skill === k && x.status === "ok" && x.comparison);
  return m?.comparison ? { label: m.comparison.label, percentile: m.comparison.percentile, clamped: m.comparison.clamped } : null;
}

/**
 * Glassman's ten skills in one place (D-160): the radar draws the CrossFitter percentiles (one reference group per
 * chart); the table adds the "Among everyone" result and says, per skill, which comparison it has: vs everyone, vs
 * CrossFitters, or not measured yet.
 */
export function TenSkillsSection({ population }: { population: PopulationResult }) {
  const domains = population.domains;
  const e = population.everyone;
  const rows = SKILL_DOMAINS.map((k) => {
    const d = domains?.[k] ?? null;
    const ev = everyoneFor(e, k);
    return { k, d, ev, unmeasured: !d && !ev };
  });
  const axes: RadarAxis[] = rows.map(({ k, d, unmeasured }) => ({
    key: k,
    label: domainLabel(k),
    value: d ? d.percentile : null,
    lowConfidence: d ? d.confidence === "low" : undefined,
    unmeasured,
  }));
  return (
    <div className="space-y-4">
      {population.status === "loading" ? (
        <div className="rounded-xl border border-dashed border-surface-600 bg-surface-800/40 p-4 text-surface-300" aria-live="polite">
          {LOADING_TEXT}
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          <Radar title="Among CrossFitters" axes={axes} gaps noDataLabel={RADAR_NO_DATA} />
          <div className="pdf-whole overflow-x-auto">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Your ten general physical skills: among everyone your age and among CrossFitters</caption>
              <thead className="text-xs uppercase tracking-wider text-surface-400">
                <tr>
                  <th scope="col" className="py-2 pr-3">Skill</th>
                  <th scope="col" className="py-2 pr-3">Among everyone</th>
                  <th scope="col" className="py-2 pr-3">Among CrossFitters</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ k, d, ev, unmeasured }) => (
                  <tr key={k} className="border-t border-surface-700">
                    <th scope="row" className={`py-2 pr-3 font-medium ${unmeasured ? "text-surface-400" : "text-white"}`}>
                      {domainLabel(k)}
                    </th>
                    {unmeasured ? (
                      <td className="py-2 pr-3 text-surface-400" colSpan={2}>
                        {SKILL_NOT_MEASURED}
                      </td>
                    ) : (
                      <>
                        <td className="py-2 pr-3 text-surface-200">{ev ? `${ev.label} (${ev.clamped === "below_range" ? "below the table" : ev.clamped === "above_range" ? "above the table" : `~${ordinal(Math.round(ev.percentile))}`})` : <span className="text-surface-400">—</span>}</td>
                        <td className="py-2 pr-3 text-surface-200">
                          {d ? (
                            <>
                              ~{ordinal(Math.round(d.percentile))} <span className="text-xs text-surface-400">({d.modelOnly ? "model estimate" : `${d.confidence} confidence`})</span>
                            </>
                          ) : (
                            <span className="text-surface-400">—</span>
                          )}
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <p className="text-xs text-surface-400">{TEN_SKILLS_NOTE}</p>
    </div>
  );
}

// ── Benchmarks and Engine ─────────────────────────────────────────────────────────────────

/** One benchmark (or run): its best eligible result's percentile, or why there is none. */
export function BenchmarkCard({ item, onRetry }: { item: PopulationItem; onRetry: () => void }) {
  return (
    <article className="rounded-xl border border-surface-700 bg-surface-800/60 p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-lg font-semibold text-white">{item.name}</h3>
        {item.valueText && item.date && (
          <span className="text-sm text-surface-300">
            Best Rx: <strong className="text-white">{item.valueText}</strong> · {shortDate(item.date)}
          </span>
        )}
      </div>
      <ComparisonBlock item={item} onRetry={onRetry} />
    </article>
  );
}

// ── Data & confidence ─────────────────────────────────────────────────────────────────────

export function PopulationDataLines({ population, extra = null }: { population: PopulationResult; extra?: EveryoneComparison | null }) {
  const t = population.tables;
  // "Among everyone" records its own tables (they never feed a CrossFitter skill); list them with the rest. `extra`:
  // the cardio card from health answers (PR B-2), which the population result doesn't hold.
  const everyone = [population.everyone.cardio.comparison, ...population.everyone.measures.map((m) => m.comparison), extra].filter((c) => c !== null);
  const used = [...t.used];
  for (const c of everyone) if (!used.some((u) => u.table_id === c.table_id && u.version === c.version)) used.push({ table_id: c.table_id, version: c.version, source_id: c.source_id });
  const sources = [...new Set(used.map((u) => u.source_id))].map((id) => referenceSource(id)).filter((s) => s !== undefined);
  return (
    <>
      <li>
        Reference tables used:{" "}
        {used.length ? used.map((u) => `${u.table_id} ${u.version}`).join(", ") : "none yet"}
        {t.failed.length > 0 && <> · didn&apos;t load: {t.failed.join(", ")}</>}
        {t.pending.length > 0 && <> · still loading</>}.
      </li>
      {population.domains && (
        <li>
          Confidence among CrossFitters:{" "}
          {[...SKILL_DOMAINS, ...ENERGY_DOMAINS]
            .map((k) => {
              const d = population.domains![k];
              return `${domainLabel(k)} ${d ? d.confidence : "no data yet"}`;
            })
            .join(", ")}
          .
        </li>
      )}
      {sources.length > 0 && (
        <li className="text-xs text-surface-400">
          Data: {sources.map((s) => s.attribution).join(" ")}{" "}
          <a href={`${METHODOLOGY}#data-sources`} className="text-accent-400 underline hover:text-accent-300">
            Sources and licenses
          </a>
          .
        </li>
      )}
    </>
  );
}
