"use client";

import { useState } from "react";
import { formatHms } from "@/lib/hyrox/model";
import type { Dist, HyroxStatsPool } from "@/lib/hyrox/division-stats-types";

/**
 * Field stats for one HYROX division: finish-time distribution, where the time goes, age mix.
 * Colors (validated with the dataviz palette checker against surface-800 #1e293b, dark mode):
 * run #0891b2 (accent-600), stations #a855f7 (purple), Roxzone #ea580c (orange-600).
 * Single-series marks use accent-600.
 */
export const SERIES = { run: "#0891b2", stations: "#a855f7", roxzone: "#ea580c" } as const;
const BAR = SERIES.run;

const pct = (n: number, total: number) => `${((100 * n) / total).toFixed(n / total < 0.01 ? 1 : 0)}%`;
/** 5108 → "1:25", 874 → "15 min" (whole minutes, for compact ranges). */
const hm = (s: number) => {
  const m = Math.round(s / 60);
  return m >= 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}` : `${m} min`;
};

function StatTile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl border border-surface-700 bg-surface-900/60 p-4">
      <p className="text-xs uppercase tracking-wider text-surface-400">{label}</p>
      <p className="mt-1 font-mono text-2xl font-semibold text-white tabular-nums">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-surface-400">{sub}</p>}
    </div>
  );
}

/** Finish-time histogram: one series, hover/focus tooltip per bin, p50 marker. */
function FinishHistogram({ pool }: { pool: HyroxStatsPool }) {
  const { bins, width, under, over } = pool.histogram;
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(...bins.map((b) => b.n));
  const start = bins[0].start;
  const end = bins[bins.length - 1].start + width;
  const median = pool.finish[2];
  const medianLeft = ((median - start) / (end - start)) * 100;
  const fmt = formatHms;
  const tip = active !== null ? bins[active] : null;

  return (
    <figure className="mt-2">
      <figcaption className="sr-only">
        Histogram of finish times in {width / 60}-minute bins. Median {formatHms(median)}.
      </figcaption>
      <div className="relative">
        <div className="flex h-36 items-end gap-[2px]" onMouseLeave={() => setActive(null)}>
          {bins.map((b, i) => (
            <button
              key={b.start}
              type="button"
              aria-label={`${fmt(b.start)} to ${fmt(b.start + width)}: ${b.n.toLocaleString()} finishers`}
              onMouseEnter={() => setActive(i)}
              onFocus={() => setActive(i)}
              onBlur={() => setActive(null)}
              className="group relative flex h-full flex-1 items-end focus:outline-none"
            >
              <span
                className="block w-full rounded-t-[4px] transition-opacity group-hover:opacity-100 group-focus-visible:ring-2 group-focus-visible:ring-white"
                style={{
                  height: `${Math.max(2, (b.n / max) * 100)}%`,
                  background: BAR,
                  opacity: active === null || active === i ? 1 : 0.45,
                }}
              />
            </button>
          ))}
        </div>
        <div className="pointer-events-none absolute inset-y-0 border-l-2 border-dashed border-white/70" style={{ left: `${medianLeft}%` }}>
          <span className="absolute -top-1 left-1 whitespace-nowrap rounded bg-surface-900/90 px-1 text-[11px] text-surface-200">
            median {formatHms(median)}
          </span>
        </div>
        {tip && (
          <div
            role="status"
            className="pointer-events-none absolute -top-12 z-10 -translate-x-1/2 whitespace-nowrap rounded-lg border border-surface-600 bg-surface-900 px-3 py-1.5 text-xs text-surface-200 shadow-lg"
            style={{ left: `${((active! + 0.5) / bins.length) * 100}%` }}
          >
            <span className="font-mono text-white">
              {fmt(tip.start)}–{fmt(tip.start + width)}
            </span>{" "}
            · {tip.n.toLocaleString()} finishers ({pct(tip.n, pool.n)})
          </div>
        )}
      </div>
      <div className="mt-1 flex justify-between border-t border-surface-600 pt-1 font-mono text-[11px] text-surface-400">
        <span>{formatHms(start)}</span>
        <span>{formatHms(end)}</span>
      </div>
      {(under > 0 || over > 0) && (
        <p className="mt-1 text-[11px] text-surface-500">
          Not drawn: {under > 0 && `${under.toLocaleString()} faster than ${formatHms(start)}`}
          {under > 0 && over > 0 && ", "}
          {over > 0 && `${over.toLocaleString()} slower than ${formatHms(end)}`}.
        </p>
      )}
    </figure>
  );
}

/** 100% bar of where race time goes: run / stations / Roxzone, direct-labeled + legend. */
function TimeSplit({ share }: { share: { run: number; stations: number; roxzone: number } }) {
  const parts = [
    { key: "run", label: "Running", value: share.run, color: SERIES.run },
    { key: "stations", label: "Stations", value: share.stations, color: SERIES.stations },
    { key: "roxzone", label: "Roxzone", value: share.roxzone, color: SERIES.roxzone },
  ];
  return (
    <div>
      <div className="flex h-8 gap-[2px] overflow-hidden rounded" role="img" aria-label={parts.map((p) => `${p.label} ${p.value}%`).join(", ")}>
        {parts.map((p) => (
          <div
            key={p.key}
            title={`${p.label}: ${p.value}% of race time on average`}
            className="flex items-center justify-center text-xs font-semibold text-white"
            style={{ width: `${p.value}%`, background: p.color }}
          >
            {p.value >= 12 ? `${Math.round(p.value)}%` : ""}
          </div>
        ))}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-surface-300">
        {parts.map((p) => (
          <li key={p.key} className="flex items-center gap-1.5">
            <span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: p.color }} />
            {p.label} {p.value}%
          </li>
        ))}
      </ul>
    </div>
  );
}

function AgeGroups({ groups, total }: { groups: { group: string; n: number }[]; total: number }) {
  const max = Math.max(...groups.map((g) => g.n));
  return (
    <ul className="space-y-1">
      {groups.map((g) => (
        <li key={g.group} className="flex items-center gap-2 text-xs" title={`${g.group}: ${g.n.toLocaleString()} (${pct(g.n, total)})`}>
          <span className="w-12 shrink-0 font-mono text-surface-400">{g.group}</span>
          <span className="h-2.5 rounded-r-[4px]" style={{ width: `${Math.max(1, (g.n / max) * 70)}%`, background: BAR }} />
          <span className="font-mono text-surface-300 tabular-nums">{pct(g.n, total)}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Inline p10–p90 range for one race segment, on a scale shared by the whole race flow:
 * thin whisker p10–p90, thick box p25–p75, white tick at the median.
 */
export function RangeBar({ dist, scaleMax, label }: { dist: Dist; scaleMax: number; label: string }) {
  const x = (s: number) => `${Math.min(100, (s / scaleMax) * 100)}%`;
  const [open, setOpen] = useState(false);
  return (
    <div
      className="relative mt-2"
      tabIndex={0}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
      aria-label={`${label} field times: fastest 10% ${formatHms(dist[0])}, median ${formatHms(dist[2])}, slowest 10% ${formatHms(dist[4])}`}
    >
      <div className="flex items-center gap-3">
        <div className="relative h-4 flex-1">
          <div className="absolute top-1/2 h-px w-full -translate-y-1/2 bg-surface-700" />
          <div className="absolute top-1/2 h-0.5 -translate-y-1/2 rounded" style={{ left: x(dist[0]), width: `calc(${x(dist[4])} - ${x(dist[0])})`, background: BAR, opacity: 0.6 }} />
          <div className="absolute top-1/2 h-2.5 -translate-y-1/2 rounded-[4px]" style={{ left: x(dist[1]), width: `calc(${x(dist[3])} - ${x(dist[1])})`, background: BAR }} />
          <div className="absolute top-1/2 h-3.5 w-0.5 -translate-y-1/2 bg-white" style={{ left: x(dist[2]) }} />
        </div>
        <span className="w-14 shrink-0 text-right font-mono text-xs text-surface-200 tabular-nums">{formatHms(dist[2])}</span>
      </div>
      {open && (
        <div className="absolute bottom-6 right-0 z-10 whitespace-nowrap rounded-lg border border-surface-600 bg-surface-900 px-3 py-1.5 font-mono text-[11px] text-surface-200 shadow-lg">
          fastest 10% ≤ {formatHms(dist[0])} · middle half {formatHms(dist[1])}–{formatHms(dist[3])} · median {formatHms(dist[2])} · slowest 10% ≥ {formatHms(dist[4])}
        </div>
      )}
    </div>
  );
}

export function RangeLegend() {
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-surface-400">
      <span className="flex items-center gap-1.5">
        <span className="inline-block h-0.5 w-5 rounded" style={{ background: BAR, opacity: 0.6 }} /> fastest to slowest 10%
      </span>
      <span className="flex items-center gap-1.5">
        <span className="inline-block h-2.5 w-5 rounded-[3px]" style={{ background: BAR }} /> middle half
      </span>
      <span className="flex items-center gap-1.5">
        <span className="inline-block h-3 w-0.5 bg-white" /> median (number on the right)
      </span>
    </p>
  );
}

export function DivisionStatsPanel({ pool, note, divisionName }: { pool: HyroxStatsPool; note?: string; divisionName: string }) {
  const [p10, p25, p50, p75, p90] = pool.finish;
  const eventCount = pool.events.length;
  return (
    <section aria-labelledby="field-stats-heading" className="rounded-2xl border border-surface-700 bg-surface-800/60 p-5">
      <h3 id="field-stats-heading" className="text-lg font-semibold text-white">
        How the field races: {pool.label}
      </h3>
      <p className="mt-1 text-sm text-surface-400">
        {pool.n.toLocaleString()} finishers from {eventCount} HYROX {eventCount === 1 ? "event" : "events"} ({pool.events.map((e) => e.name).join(", ")}).
      </p>
      {(pool.caveat || note) && (
        <p className="mt-3 rounded-lg border border-yellow-500/30 bg-yellow-500/5 px-3 py-2 text-sm text-yellow-100">
          <span aria-hidden="true">⚠️ </span>
          {pool.caveat ?? note}
        </p>
      )}

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile label="Median finish" value={formatHms(p50)} sub="half finish faster" />
        <StatTile label="Top 10%" value={`< ${formatHms(p10)}`} sub="fastest tenth" />
        <StatTile label="Middle half" value={p75 >= 3600 ? `${hm(p25)}–${hm(p75)}` : `${Math.round(p25 / 60)}–${hm(p75)}`} sub={`${formatHms(p25)}–${formatHms(p75)}`} />
        <StatTile label="Slowest 10%" value={`> ${formatHms(p90)}`} sub="still finishers" />
      </div>

      <h4 className="mt-6 text-sm font-semibold text-surface-200">Finish times</h4>
      <FinishHistogram pool={pool} />

      {pool.splits && (
        <>
          <h4 className="mt-6 text-sm font-semibold text-surface-200">Where the time goes</h4>
          <p className="mb-2 text-xs text-surface-400">
            Average share of race time, from {pool.splits.n.toLocaleString()} results with complete splits. Median running total{" "}
            {formatHms(pool.splits.runTotal[2])}, stations {formatHms(pool.splits.stationTotal[2])}, Roxzone {formatHms(pool.splits.roxzone[2])}.
          </p>
          <TimeSplit share={pool.splits.share} />
          <p className="mt-2 text-xs text-surface-500">Per-station and per-run times are on each step of the race flow above.</p>
        </>
      )}

      {pool.ageGroups && pool.ageGroups.length > 1 && (
        <>
          <h4 className="mt-6 text-sm font-semibold text-surface-200">Who races it (age groups)</h4>
          <AgeGroups groups={pool.ageGroups} total={pool.n} />
        </>
      )}

      <p className="mt-5 text-xs text-surface-500">
        Official results from results.hyrox.com, collected by my ShredTrack app. {pool.excluded > 0 && `${pool.excluded} implausible times removed. `}
        These describe past fields for {divisionName}, not a target for you.
      </p>
    </section>
  );
}
