"use client";

/**
 * The population layer on the v2 results page (Phase 2b): the profile section, percentile blocks on lift
 * and benchmark cards, the Engine section and the Data & confidence additions. Every string comes from the
 * population copy module or this file; the design is docs/how-fit-are-you/product.md#results-page-v2-profile.
 */
import Link from "next/link";
import { referenceSource } from "@/data/reference-data/sources";
import { UNMEASURED_SKILLS } from "@/lib/fitness-test/config";
import type { DomainScore, EveryoneCardio, PopulationItem, PopulationResult } from "@/lib/fitness-profile/population";
import { domainLabel, ENERGY_DOMAINS, SKILL_DOMAINS, TABLE, type DomainKey } from "@/lib/fitness-profile/population/config";
import {
  COMMUNITY_NOTE,
  EVERYONE_ADD_RUN_LINK,
  EVERYONE_CARDIO_TITLE,
  EVERYONE_GROUP_NOTE,
  EVERYONE_METHOD_LINK,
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
 * The cardio card: estimated VO2max on Mandsager 2018's groups (D-172, D-173). A Reference badge for the table and
 * a Model estimate badge for the VO2max, both linking to the methodology. Never a diagnosis; never feeds a domain.
 */
export function EveryoneSection({ cardio, onRetry }: { cardio: EveryoneCardio; onRetry: () => void }) {
  const c = cardio.comparison;
  return (
    <article className="rounded-xl border border-surface-700 bg-surface-800/60 p-4">
      <h3 className="flex flex-wrap items-center gap-2 text-sm font-semibold uppercase tracking-wide text-surface-400">
        {EVERYONE_CARDIO_TITLE}
        {c && (
          <>
            <Tag kind="reference" href={`${METHODOLOGY}#${sourceAnchor(c.source_id)}`}>
              Reference · n = {c.n.toLocaleString("en-US")} (whole study)
            </Tag>
            <Tag kind="estimate" href={`${METHODOLOGY}#${EVERYONE_ANCHOR}`}>
              Model estimate
            </Tag>
          </>
        )}
      </h3>
      {cardio.status === "ok" && c ? (
        <div className="mt-2 space-y-1 text-sm">
          <p className="text-lg font-semibold text-white">{cardio.headline}</p>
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
            <a href={`${METHODOLOGY}#${EVERYONE_ANCHOR}`} className="text-accent-400 underline hover:text-accent-300">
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

/** One area: its score on the first row, "What fed this" on a full-width second row (readable on a phone). */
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
  // The "Among everyone" table says it didn't load on its own card; this line is about the CrossFitter tables.
  const failed = population.tables.failed.filter((id) => id !== TABLE.everyone);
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
  const skills: RadarAxis[] = [...SKILL_DOMAINS.map((k) => axis(domains, k)), ...UNMEASURED_SKILLS.map((s) => ({ key: s.key, label: s.label, value: null, unmeasured: true }))];
  const energy: RadarAxis[] = ENERGY_DOMAINS.map((k) => axis(domains, k));
  return (
    <>
      <div className="grid gap-4 md:grid-cols-2">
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
        <Radar title="General physical skills" axes={skills} gaps noDataLabel={RADAR_NO_DATA} />
        <Radar title="Energy systems" axes={energy} gaps noDataLabel={RADAR_NO_DATA} />
      </div>
      <p className="text-xs text-surface-400">{RADAR_LEGEND}</p>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Your profile by area (text version of the charts), with what fed each one</caption>
          <thead className="text-xs uppercase tracking-wider text-surface-400">
            <tr>
              <th scope="col" className="py-2 pr-3">Area</th>
              <th scope="col" className="py-2 pr-3">Percentile (likely range)</th>
              <th scope="col" className="py-2 pr-3">Confidence</th>
            </tr>
          </thead>
          {[...SKILL_DOMAINS, ...ENERGY_DOMAINS].map((k) => (
            <DomainRow key={k} k={k} d={domains[k]} items={population.items} />
          ))}
          <tbody className="border-t border-surface-700">
            {UNMEASURED_SKILLS.map((s) => (
              <tr key={s.key}>
                <th scope="row" className="py-2 pr-3 font-medium text-surface-400">
                  {s.label}
                </th>
                <td className="py-2 pr-3 text-surface-400" colSpan={2}>
                  Not measured
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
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

export function PopulationDataLines({ population }: { population: PopulationResult }) {
  const t = population.tables;
  // "Among everyone" records its own table (it never feeds a domain); list it with the rest.
  const e = population.everyone.cardio.comparison;
  const used = e ? [...t.used, { table_id: e.table_id, version: e.version, source_id: e.source_id }] : t.used;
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
          Confidence by area:{" "}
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
