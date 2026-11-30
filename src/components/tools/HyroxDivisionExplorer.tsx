"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  DIVISION_GROUPS,
  DIVISION_SOURCES,
  DIVISIONS,
  GROUP_RULES,
  divisionPath,
  divisionsInGroup,
  formatLoad,
  formatLoadAlt,
  formatTarget,
  getDivision,
  isBySex,
  sledsIncludeSled,
  stationVolume,
  type Division,
  type DivisionGroupId,
  type Load,
  type StationSpec,
  type WeightUnit,
} from "@/lib/hyrox/divisions";
import { HYROX_DIVISION_STATS } from "@/data/hyrox-division-stats";
import type { Dist, HyroxStatsPool } from "@/lib/hyrox/division-stats-types";
import { formatHms, type StationId } from "@/lib/hyrox/model";
import { DivisionStatsPanel, RangeBar, RangeLegend } from "@/components/tools/HyroxDivisionStats";
import { ShareBar } from "@/components/tools/ShareBar";

type View = "cards" | "table";
const UNIT_KEY = "shredstack:hyrox-units";

const SEX_EQUIV: Record<string, string> = { Women: "Girls", Men: "Boys", Girls: "Women", Boys: "Men" };

/** Pick the division in `candidates` that best keeps the current sex choice. */
function keepSex(candidates: Division[], current: Division): Division {
  return (
    candidates.find((d) => d.sexLabel === current.sexLabel) ??
    candidates.find((d) => d.sexLabel === SEX_EQUIV[current.sexLabel]) ??
    candidates[0]
  );
}

const chip = (active: boolean) =>
  `rounded-lg border px-3 py-2 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 ${
    active
      ? "border-accent-500/60 bg-accent-500/15 text-white"
      : "border-surface-600 bg-surface-800 text-surface-300 hover:border-surface-500 hover:text-white"
  }`;

function Picker({ division, onSelect }: { division: Division; onSelect: (d: Division) => void }) {
  const groupDivs = divisionsInGroup(division.group);
  const variants = [...new Set(groupDivs.map((d) => d.variant))];
  const sexOptions = groupDivs.filter((d) => d.variant === division.variant);

  return (
    <div className="space-y-4 rounded-2xl border border-surface-700 bg-surface-800/60 p-4 sm:p-5">
      <fieldset>
        <legend className="mb-2 text-xs font-semibold uppercase tracking-wider text-surface-400">1. Race format</legend>
        <div className="flex flex-wrap gap-2">
          {DIVISION_GROUPS.map((g) => (
            <button
              key={g.id}
              type="button"
              aria-pressed={division.group === g.id}
              onClick={() => g.id !== division.group && onSelect(keepSex(divisionsInGroup(g.id), division))}
              className={chip(division.group === g.id)}
            >
              {g.label}
            </button>
          ))}
        </div>
        <p className="mt-1.5 text-xs text-surface-400">{DIVISION_GROUPS.find((g) => g.id === division.group)!.blurb}</p>
      </fieldset>

      {variants.length > 1 && (
        <fieldset>
          <legend className="mb-2 text-xs font-semibold uppercase tracking-wider text-surface-400">
            2. {division.group === "adaptive" ? "Classification" : division.group === "youngstars" ? "Age group" : "Level"}
          </legend>
          {division.group === "adaptive" ? (
            <select
              aria-label="Adaptive classification"
              value={division.variant}
              onChange={(e) => onSelect(keepSex(groupDivs.filter((d) => d.variant === e.target.value), division))}
              className="w-full rounded-lg border border-surface-600 bg-surface-800 px-3 py-2.5 text-white focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20 sm:w-auto"
            >
              {variants.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          ) : (
            <div className="flex flex-wrap gap-2">
              {variants.map((v) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={division.variant === v}
                  onClick={() => v !== division.variant && onSelect(keepSex(groupDivs.filter((d) => d.variant === v), division))}
                  className={chip(division.variant === v)}
                >
                  {division.group === "youngstars" ? `Ages ${v}` : v}
                </button>
              ))}
            </div>
          )}
        </fieldset>
      )}

      <fieldset>
        <legend className="mb-2 text-xs font-semibold uppercase tracking-wider text-surface-400">
          {variants.length > 1 ? "3." : "2."} {division.group === "doubles" || division.group === "relay" ? "Team" : "Category"}
        </legend>
        <div className="flex flex-wrap gap-2">
          {sexOptions.map((d) => (
            <button key={d.slug} type="button" aria-pressed={d.slug === division.slug} onClick={() => onSelect(d)} className={chip(d.slug === division.slug)}>
              {d.sexLabel}
            </button>
          ))}
        </div>
        {division.group === "doubles" && division.variant === "Pro" && (
          <p className="mt-1.5 text-xs text-surface-400">There is no Mixed Pro doubles division.</p>
        )}
      </fieldset>
    </div>
  );
}

function Toggle<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex rounded-lg border border-surface-700 bg-surface-900/60 p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${value === o.value ? "bg-accent-500/20 text-white" : "text-surface-400 hover:text-white"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function LoadText({ load, unit }: { load: Load; unit: WeightUnit }) {
  return (
    <>
      <span className="font-semibold text-white">{formatLoad(load, unit)}</span>{" "}
      <span className="text-surface-400">({formatLoadAlt(load, unit)})</span>
    </>
  );
}

function StationLoad({ s, unit }: { s: StationSpec; unit: WeightUnit }) {
  if (!s.load) return null;
  if (isBySex(s.load)) {
    return (
      <span className="block">
        Women <LoadText load={s.load.women} unit={unit} /> · Men <LoadText load={s.load.men} unit={unit} />
      </span>
    );
  }
  return (
    <span className="block">
      <LoadText load={s.load} unit={unit} />
    </span>
  );
}

function StationTarget({ s }: { s: StationSpec }) {
  if (s.targetM === undefined) return null;
  if (isBySex(s.targetM)) {
    return (
      <span className="block text-surface-300">
        Target: women {formatTarget(s.targetM.women)}, men {formatTarget(s.targetM.men)}
      </span>
    );
  }
  return <span className="block text-surface-300">Target: {formatTarget(s.targetM)}</span>;
}

interface FlowStats {
  runs: Dist[];
  stations: Record<StationId, Dist>;
  roxzone: Dist;
  /** Shared x-scale for every range bar in the flow. */
  scaleMax: number;
}

function flowStatsFor(pool?: HyroxStatsPool): FlowStats | null {
  const sp = pool?.splits;
  if (!sp) return null;
  const all = [...sp.runs, ...Object.values(sp.stations), sp.roxzone].map((d) => d[4]);
  return { runs: sp.runs, stations: sp.stations, roxzone: sp.roxzone, scaleMax: Math.max(...all) * 1.05 };
}

function CardsView({ division, unit, stats }: { division: Division; unit: WeightUnit; stats: FlowStats | null }) {
  let runNo = 0;
  return (
    <ol className="relative space-y-2" aria-label={`${division.name} race order`}>
      {division.flow.map((step, i) => {
        if (step.kind === "run") {
          runNo++;
          const dist = division.group !== "youngstars" ? stats?.runs?.[runNo - 1] : undefined;
          return (
            <li key={`run-${i}`} className="ml-6 rounded-xl border border-dashed border-surface-600 bg-surface-900/40 px-4 py-2.5">
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="font-medium text-surface-300">
                  <span aria-hidden="true">{step.label.startsWith("Push") ? "🦽 " : "🏃 "}</span>
                  {step.label}
                </span>
                <span className="font-mono text-surface-300">{step.distance}</span>
              </div>
              {dist && <RangeBar dist={dist} scaleMax={stats!.scaleMax} label={step.label} />}
            </li>
          );
        }
        const s = division.stations[step.index];
        const dist = stats?.stations?.[s.id];
        return (
          <li key={`st-${i}`} className="rounded-xl border border-surface-700 bg-surface-800 px-4 py-3">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent-500/15 font-mono text-sm font-semibold text-accent-300">
                {step.index + 1}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <h4 className="font-semibold text-white">{s.name}</h4>
                  <span className="font-mono text-sm text-surface-200">{stationVolume(s)}</span>
                </div>
                <div className="mt-0.5 text-sm">
                  <StationLoad s={s} unit={unit} />
                  <StationTarget s={s} />
                  {s.detail && <span className="block text-surface-400">{s.detail}</span>}
                </div>
                {s.adaptations && s.adaptations.length > 0 && (
                  <ul className="mt-2 space-y-1 rounded-lg bg-surface-900/60 p-2.5 text-xs text-surface-300">
                    {s.adaptations.map((a) => (
                      <li key={a} className="flex gap-1.5">
                        <span aria-hidden="true" className="text-accent-400">↳</span>
                        {a}
                      </li>
                    ))}
                  </ul>
                )}
                {dist && <RangeBar dist={dist} scaleMax={stats!.scaleMax} label={s.name} />}
              </div>
            </div>
          </li>
        );
      })}
      {stats?.roxzone && (
        <li className="ml-6 rounded-xl border border-dashed border-surface-600 bg-surface-900/40 px-4 py-2.5">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="font-medium text-surface-300">Roxzone (all transitions, total)</span>
          </div>
          <RangeBar dist={stats.roxzone} scaleMax={stats.scaleMax} label="Roxzone" />
        </li>
      )}
    </ol>
  );
}

function TableView({ division, unit, stats }: { division: Division; unit: WeightUnit; stats: FlowStats | null }) {
  const hasStats = Boolean(stats);
  let runNo = 0;
  const cells = (d?: Dist) =>
    hasStats ? (
      d ? (
        <>
          <td className="py-2 pr-3 text-right font-mono tabular-nums text-surface-300">{formatHms(d[0])}</td>
          <td className="py-2 pr-3 text-right font-mono tabular-nums text-white">{formatHms(d[2])}</td>
          <td className="py-2 text-right font-mono tabular-nums text-surface-300">{formatHms(d[4])}</td>
        </>
      ) : (
        <td colSpan={3} />
      )
    ) : null;
  return (
    <div className="overflow-x-auto rounded-2xl border border-surface-700 bg-surface-800/60">
      <table className="w-full min-w-[560px] text-left text-sm">
        <caption className="sr-only">{division.name} standards{hasStats ? " with field times" : ""}</caption>
        <thead className="text-xs text-surface-400">
          <tr className="border-b border-surface-700">
            <th scope="col" className="px-4 py-2.5 font-medium">Step</th>
            <th scope="col" className="py-2.5 pr-3 font-medium">Distance / reps</th>
            <th scope="col" className="py-2.5 pr-3 font-medium">Load &amp; target</th>
            {hasStats && (
              <>
                <th scope="col" className="py-2.5 pr-3 text-right font-medium">Top 10%</th>
                <th scope="col" className="py-2.5 pr-3 text-right font-medium">Median</th>
                <th scope="col" className="py-2.5 pr-4 text-right font-medium">Slowest 10%</th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {division.flow.map((step, i) => {
            if (step.kind === "run") {
              runNo++;
              return (
                <tr key={`r-${i}`} className="border-b border-surface-700/50 text-surface-400">
                  <th scope="row" className="px-4 py-2 font-normal">{step.label}</th>
                  <td className="py-2 pr-3 font-mono">{step.distance}</td>
                  <td className="py-2 pr-3">—</td>
                  {cells(division.group !== "youngstars" ? stats?.runs?.[runNo - 1] : undefined)}
                </tr>
              );
            }
            const s = division.stations[step.index];
            return (
              <tr key={`s-${i}`} className="border-b border-surface-700/50 align-top">
                <th scope="row" className="px-4 py-2 font-medium text-white">
                  {step.index + 1}. {s.name}
                </th>
                <td className="py-2 pr-3 font-mono text-surface-200">{stationVolume(s)}</td>
                <td className="py-2 pr-3 text-surface-200">
                  <StationLoad s={s} unit={unit} />
                  <StationTarget s={s} />
                  {!s.load && s.targetM === undefined && "—"}
                </td>
                {cells(stats?.stations?.[s.id])}
              </tr>
            );
          })}
          {stats?.roxzone && (
            <tr className="text-surface-400">
              <th scope="row" className="px-4 py-2 font-normal">Roxzone total</th>
              <td className="py-2 pr-3">—</td>
              <td className="py-2 pr-3">—</td>
              {cells(stats.roxzone)}
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

export function HyroxDivisionExplorer({ initialSlug, navigate = false }: { initialSlug: string; navigate?: boolean }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [slug, setSlug] = useState(initialSlug);
  const [unit, setUnit] = useState<WeightUnit>("kg");
  const [view, setView] = useState<View>("cards");

  // A division page re-renders this with a new initialSlug after navigation.
  useEffect(() => setSlug(initialSlug), [initialSlug]);
  useEffect(() => {
    const saved = window.localStorage.getItem(UNIT_KEY);
    if (saved === "kg" || saved === "lb") setUnit(saved);
  }, []);

  const division = getDivision(slug) ?? DIVISIONS[0];
  const pool = division.statsPool ? HYROX_DIVISION_STATS.pools[division.statsPool] : undefined;
  const flowStats = useMemo(() => (division.group === "youngstars" ? null : flowStatsFor(pool)), [division.group, pool]);
  const source = DIVISION_SOURCES[division.source];

  const select = (d: Division) => {
    setSlug(d.slug);
    if (navigate) startTransition(() => router.push(divisionPath(d), { scroll: false }));
  };
  const changeUnit = (u: WeightUnit) => {
    setUnit(u);
    window.localStorage.setItem(UNIT_KEY, u);
  };

  const rules = [...division.rules, ...GROUP_RULES[division.group as DivisionGroupId]];

  return (
    <div className="space-y-5">
      <Picker division={division} onSelect={select} />

      <section aria-live="polite" aria-labelledby="division-heading" className="rounded-2xl border border-accent-500/30 bg-gradient-to-br from-accent-500/10 via-surface-800/60 to-surface-800/60 p-5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="division-heading" className="text-2xl font-bold text-white">
            {division.name}
          </h2>
          <span className="rounded-full border border-surface-600 px-2 py-0.5 text-xs text-surface-300">
            {division.season} rulebook
          </span>
        </div>
        <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs uppercase tracking-wider text-surface-400">Format</dt>
            <dd className="text-surface-100">{division.format}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wider text-surface-400">Who races</dt>
            <dd className="text-surface-100">{division.who}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wider text-surface-400">Total {division.format.includes("push") ? "run/push" : "running"}</dt>
            <dd className="text-surface-100">{division.totalRun}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wider text-surface-400">Source</dt>
            <dd>
              <a href={source.url} target="_blank" rel="noopener noreferrer" className="text-accent-400 underline hover:text-accent-300">
                {source.label}
              </a>
            </dd>
          </div>
        </dl>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-lg font-semibold text-white">Race standards, in race order</h3>
        <div className="flex gap-2">
          <Toggle label="Weight unit" value={unit} onChange={changeUnit} options={[{ value: "kg", label: "kg" }, { value: "lb", label: "lb" }]} />
          <Toggle label="View" value={view} onChange={setView} options={[{ value: "cards", label: "Cards" }, { value: "table", label: "Table" }]} />
        </div>
      </div>
      <p className="-mt-3 text-xs text-surface-400">
        {sledsIncludeSled(division) && "Sled weights include the sled unless marked plain sled. "}
        Pounds are converted and rounded; HYROX sets everything in kg.
      </p>
      {flowStats && view === "cards" && <RangeLegend />}

      {view === "cards" ? (
        <CardsView division={division} unit={unit} stats={flowStats} />
      ) : (
        <TableView division={division} unit={unit} stats={flowStats} />
      )}

      <section aria-labelledby="rules-heading" className="rounded-2xl border border-surface-700 bg-surface-800/60 p-5">
        <h3 id="rules-heading" className="text-lg font-semibold text-white">Race-day guidelines for {division.name}</h3>
        <ul className="mt-3 space-y-2 text-sm text-surface-300">
          {rules.map((r, i) => (
            <li key={r} className={`flex gap-2 ${i < division.rules.length ? "text-surface-100" : ""}`}>
              <span aria-hidden="true" className="text-accent-400">•</span>
              {r}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-surface-500">
          Summarized from the{" "}
          <a href={source.url} target="_blank" rel="noopener noreferrer" className="text-accent-400 underline">
            {source.label}
          </a>
          . The rulebook wins if anything here differs, and check your event&apos;s athlete guide for course-specific details.
        </p>
      </section>

      {pool ? (
        <DivisionStatsPanel pool={pool} note={division.statsNote} divisionName={division.name} />
      ) : (
        <section className="rounded-2xl border border-surface-700 bg-surface-800/60 p-5">
          <h3 className="text-lg font-semibold text-white">How the field races</h3>
          <p className="mt-1 text-sm text-surface-300">{division.statsNote ?? "No race data for this division yet."}</p>
        </section>
      )}

      <div className="rounded-2xl border border-surface-700 bg-surface-800/60 p-5">
        <p className="mb-3 text-sm text-surface-300">
          Racing {division.name}? Share these standards with your partner or team, or save the race-day card to your phone.
        </p>
        <ShareBar
          resultPath={divisionPath(division)}
          ogPath={`${divisionPath(division)}/og`}
          title={`HYROX ${division.name} standards`}
          text={`HYROX ${division.name}: every weight, distance and rule for race day.`}
          shareLabel="Share this division"
          storyLabel="Save race-day card"
        />
        {!navigate && (
          <p className="mt-3 text-sm">
            <Link href={divisionPath(division)} className="text-accent-400 hover:text-accent-300">
              Open the {division.name} page &rarr;
            </Link>
          </p>
        )}
      </div>
    </div>
  );
}
