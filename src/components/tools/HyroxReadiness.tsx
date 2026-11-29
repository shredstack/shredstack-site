"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { formatHms } from "@/lib/hyrox/model";
import { HYROX_SOURCES, KG_TO_LB, MEDIAN_FINISH, doublesWeights, type HyroxSourceId } from "@/lib/hyrox/standards";
import {
  assessReadiness,
  doublesTeam,
  readinessParams,
  splitDoubles,
  type AthleteInput,
  type Band,
  type ReadinessInput,
} from "@/lib/tools/hyrox-readiness";
import { parseReadinessParams } from "@/lib/tools/hyrox-readiness";
import { ShareBar } from "@/components/tools/ShareBar";

const input =
  "w-full rounded-lg border border-surface-600 bg-surface-800 px-3 py-2.5 text-white placeholder-surface-500 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20";
const label = "block text-sm text-surface-300";

function Src({ id }: { id: HyroxSourceId }) {
  const s = HYROX_SOURCES[id];
  return (
    <a href={s.url} target="_blank" rel="noopener noreferrer" className="text-accent-400 underline hover:text-accent-300">
      {s.label.split(":")[0].split(",")[0]}
    </a>
  );
}

/** "25:30" or "1530" → seconds. */
function parseClock(v: string): number | undefined {
  const t = v.trim();
  if (!t) return undefined;
  if (t.includes(":")) {
    const parts = t.split(":").map(Number);
    if (parts.some((x) => !Number.isFinite(x))) return undefined;
    return parts.reduce((acc, x) => acc * 60 + x, 0);
  }
  const n = Number(t);
  return Number.isFinite(n) ? n * 60 : undefined;
}

function clock(seconds?: number): string {
  if (!seconds) return "";
  return formatHms(seconds);
}

function bandText(b: Band): string {
  return `${formatHms(b.lo)}–${formatHms(b.hi)}${b.open ? "+" : ""}`;
}

function minutesBand(b: Band): string {
  const lo = Math.round(b.lo / 60);
  const hi = Math.round(b.hi / 60);
  return lo === hi ? `~${lo} min${b.open ? "+" : ""}` : `${lo}–${hi} min${b.open ? "+" : ""}`;
}

function ClockInput({ id, labelText, value, onChange, placeholder }: { id: string; labelText: string; value?: number; onChange: (v?: number) => void; placeholder: string }) {
  const [text, setText] = useState(clock(value));
  return (
    <label htmlFor={id} className={label}>
      {labelText}
      <input
        id={id}
        inputMode="numeric"
        placeholder={placeholder}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          onChange(parseClock(e.target.value));
        }}
        className={`mt-1 ${input}`}
      />
    </label>
  );
}

function AthleteFields({ who, athlete, onChange, compact = false }: { who: string; athlete: AthleteInput; onChange: (a: AthleteInput) => void; compact?: boolean }) {
  const set = <K extends keyof AthleteInput>(k: K, v: AthleteInput[K]) => onChange({ ...athlete, [k]: v });
  const id = (k: string) => `${who}-${k}`;
  const numOrUndef = (v: string) => (v.trim() === "" || !Number.isFinite(Number(v)) ? undefined : Number(v));
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <label className={label}>
        Division
        <select value={athlete.sex} onChange={(e) => set("sex", e.target.value as AthleteInput["sex"])} className={`mt-1 ${input}`}>
          <option value="women">Women</option>
          <option value="men">Men</option>
        </select>
      </label>
      <ClockInput id={id("5k")} labelText="5K time (mm:ss)" value={athlete.fiveKSeconds} onChange={(v) => set("fiveKSeconds", v)} placeholder="e.g. 25:30" />
      <ClockInput id={id("mile")} labelText="or 1-mile time (mm:ss)" value={athlete.mileSeconds} onChange={(v) => set("mileSeconds", v)} placeholder="e.g. 7:45" />
      <ClockInput id={id("ski")} labelText="1,000 m SkiErg (optional)" value={athlete.skiSeconds} onChange={(v) => set("skiSeconds", v)} placeholder="e.g. 4:20" />
      <ClockInput id={id("row")} labelText="2,000 m row (optional)" value={athlete.rowSeconds} onChange={(v) => set("rowSeconds", v)} placeholder="e.g. 8:10" />
      <div>
        <label htmlFor={id("dl")} className={label}>Deadlift, lb (optional)</label>
        <div className="mt-1 flex gap-2">
          <input id={id("dl")} type="number" inputMode="numeric" value={athlete.deadliftLb ?? ""} onChange={(e) => set("deadliftLb", numOrUndef(e.target.value))} className={input} />
          <select aria-label="Deadlift type" value={athlete.deadliftKind ?? "1rm"} onChange={(e) => set("deadliftKind", e.target.value as "1rm" | "5rm")} className={`${input} w-auto`}>
            <option value="1rm">1RM</option>
            <option value="5rm">Heavy 5</option>
          </select>
        </div>
      </div>
      {!compact && (
        <label className={label}>
          Bodyweight, lb (optional, for doubles)
          <input type="number" inputMode="numeric" value={athlete.bodyweightLb ?? ""} onChange={(e) => set("bodyweightLb", numOrUndef(e.target.value))} className={`mt-1 ${input}`} />
        </label>
      )}
      <label className={label}>
        Max unbroken wall balls at race weight
        <input type="number" inputMode="numeric" value={athlete.wallBallMax ?? ""} onChange={(e) => set("wallBallMax", numOrUndef(e.target.value))} className={`mt-1 ${input}`} />
      </label>
      <label className={label}>
        Heavy sled push/pull
        <select value={athlete.sled ?? ""} onChange={(e) => set("sled", (e.target.value || undefined) as AthleteInput["sled"])} className={`mt-1 ${input}`}>
          <option value="">Skip</option>
          <option value="comfortable">Comfortable</option>
          <option value="breaks">With breaks</option>
          <option value="never">Never tried</option>
        </select>
      </label>
      <label className={label}>
        Burpee broad jumps
        <select value={athlete.bbj ?? ""} onChange={(e) => set("bbj", (e.target.value || undefined) as AthleteInput["bbj"])} className={`mt-1 ${input}`}>
          <option value="">Skip</option>
          <option value="comfortable">Comfortable</option>
          <option value="hate">Hate them</option>
        </select>
      </label>
      {!compact && (
        <label className={label}>
          Weekly running, km (optional)
          <input type="number" inputMode="numeric" value={athlete.weeklyRunKm ?? ""} onChange={(e) => set("weeklyRunKm", numOrUndef(e.target.value))} className={`mt-1 ${input}`} />
        </label>
      )}
    </div>
  );
}

function HyroxReadinessInner({ initial }: { initial: ReadinessInput }) {
  const [state, setState] = useState<ReadinessInput>(initial);
  const [nickname, setNickname] = useState("");
  const result = useMemo(() => assessReadiness(state), [state]);
  const split = useMemo(() => (state.doubles ? splitDoubles(state) : null), [state]);
  const params = readinessParams(state).toString();
  const team = state.doubles && state.b ? doublesTeam(state.a, state.b) : null;
  const dw = team ? doublesWeights(team, state.level) : null;

  return (
    <div className="rounded-2xl border border-surface-700 bg-surface-800/50 p-4 sm:p-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <label className={label}>
          Nickname (optional, only on this screen)
          <input value={nickname} onChange={(e) => setNickname(e.target.value)} maxLength={24} placeholder="You" className={`mt-1 ${input}`} />
        </label>
        <label className={label}>
          Level
          <select value={state.level} onChange={(e) => setState((s) => ({ ...s, level: e.target.value as ReadinessInput["level"] }))} className={`mt-1 ${input}`}>
            <option value="open">Open</option>
            <option value="pro">Pro</option>
          </select>
        </label>
        <label className="flex items-end gap-3 pb-3 text-sm text-surface-300">
          <input
            type="checkbox"
            checked={state.doubles}
            onChange={(e) => setState((s) => ({ ...s, doubles: e.target.checked, b: e.target.checked ? s.b ?? { sex: s.a.sex, fiveKSeconds: 27 * 60 } : s.b }))}
            className="h-4 w-4 accent-cyan-500"
          />
          Doubles (add your partner)
        </label>
      </div>

      <fieldset className="mt-5">
        <legend className="mb-3 font-semibold text-white">{state.doubles ? "Partner A (you)" : "Your benchmarks"}</legend>
        <AthleteFields who="a" athlete={state.a} onChange={(a) => setState((s) => ({ ...s, a }))} />
      </fieldset>

      {state.doubles && state.b && (
        <fieldset className="mt-6 border-t border-surface-700 pt-5">
          <legend className="mb-3 font-semibold text-white">Partner B</legend>
          <AthleteFields who="b" athlete={state.b} onChange={(b) => setState((s) => ({ ...s, b }))} />
        </fieldset>
      )}

      {result ? (
        <section aria-live="polite" className="mt-6 space-y-5">
          <div className="rounded-xl border border-rainbow-orange/40 bg-gradient-to-br from-rainbow-orange/10 to-rainbow-pink/10 p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-rainbow-orange">
              {nickname.trim() ? `${nickname.trim()} is` : "You're"}
            </p>
            <p className="mt-1 text-3xl font-bold text-white">{result.archetype.name}</p>
            <p className="mt-1 text-surface-200">{result.archetype.tagline}</p>
            {!state.doubles && (
              <p className="mt-4 text-sm text-surface-300">
                Estimated finish{" "}
                <strong className="block text-3xl font-bold text-white">{bandText(result.finish)}</strong>
                {result.finish.open && <span className="text-xs text-surface-400">The + means a station you haven&apos;t tried could take longer, and no source says how much.</span>}
              </p>
            )}
          </div>

          {!state.doubles && (
            <div className="rounded-xl border border-surface-700 bg-surface-900/70 p-5">
              <h3 className="font-semibold text-white">How that adds up</h3>
              <ul className="mt-2 space-y-1 text-sm text-surface-300">
                <li>
                  Runs: <strong className="text-white">{minutesBand(result.run)}</strong> (8 km at your{" "}
                  {result.fiveKFrom === "mile" ? <>5K pace, estimated from your mile with Riegel&apos;s formula (<Src id="riegel" />),</> : "5K pace"} + 15–30 s/km, <Src id="fitnessVoltPace" />)
                </li>
                <li>Stations: <strong className="text-white">{minutesBand(result.stationTotal)}</strong> (table below)</li>
                <li>Roxzone transitions: <strong className="text-white">{minutesBand(result.roxzone)}</strong> (<Src id="fitnessVoltPace" />)</li>
              </ul>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <caption className="sr-only">Station estimates</caption>
                  <thead>
                    <tr className="text-surface-400">
                      <th className="py-1 pr-3 font-medium">Station</th>
                      <th className="py-1 pr-3 font-medium">Estimate</th>
                      <th className="py-1 font-medium">Based on</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.stations.map((s) => (
                      <tr key={s.id} className="border-t border-surface-700/60 align-top">
                        <td className="py-1.5 pr-3 text-white">{s.name}</td>
                        <td className="py-1.5 pr-3 whitespace-nowrap text-white">{s.band.lo === s.band.hi ? `~${formatHms(s.band.lo)}${s.band.open ? "+" : ""}` : bandText(s.band)}</td>
                        <td className="py-1.5 text-surface-400">{s.basis} (<Src id={s.source} />)</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="grid gap-5 md:grid-cols-2">
            <div className="rounded-xl border border-surface-700 bg-surface-900/70 p-5">
              <h3 className="font-semibold text-white">Stations likely to cost you most</h3>
              <ol className="mt-2 list-decimal space-y-2 pl-5 text-sm text-surface-300">
                {result.risks.map((r) => (
                  <li key={r.id}>
                    <strong className="text-white">{r.name}.</strong> {r.reason} (<Src id={r.source} />)
                  </li>
                ))}
              </ol>
              <p className="mt-3 text-xs text-surface-500">
                Hidden station for CrossFitters: the Roxzone. Coach Chris Hinshaw says CrossFitters &quot;tend to lose way too much time&quot; in transitions (<Src id="hinshaw" />).
              </p>
            </div>
            <div className="rounded-xl border border-accent-500/30 bg-accent-500/5 p-5">
              <h3 className="font-semibold text-white">Your one thing: {result.oneThing.title}</h3>
              <p className="mt-2 text-sm text-surface-200">
                {result.oneThing.text} (<Src id={result.oneThing.source} />)
              </p>
              {state.a.weeklyRunKm !== undefined && (
                <p className="mt-2 text-xs text-surface-400">
                  You run about {state.a.weeklyRunKm} km a week. In a small study of HYROX athletes, more endurance training volume went with faster finishes (<Src id="brandt" />).
                </p>
              )}
              <p className="mt-3 text-sm">
                <Link href="/tools/hyrox-tracker" className="text-accent-400 underline">HYROX Training Tracker</Link> ·{" "}
                <a href="https://shredtrack.shredstack.net" target="_blank" rel="noopener noreferrer" className="text-accent-400 underline">ShredTrack (free plan with a Beginner tier)</a>
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-surface-700 bg-surface-900/70 p-5 text-sm text-surface-300">
            <h3 className="font-semibold text-white">Your division&apos;s weights</h3>
            {dw && team ? (
              <p className="mt-1">
                Doubles {team} ({state.level}): sled push {dw.sledPushKg} kg and pull {dw.sledPullKg} kg incl. sled, farmers 2 × {dw.farmersKgEach} kg, sandbag {dw.sandbagKg} kg, wall ball {dw.wallBallKg} kg (women throw to 2.70 m, men to 3.00 m). Station totals are shared, not per person (<Src id="rulebookDoubles" />).
              </p>
            ) : (
              <p className="mt-1">
                {state.a.sex === "women" ? "Women" : "Men"} {state.level}: sled push {result.weights.sledPushKg} kg ({Math.round(result.weights.sledPushKg * KG_TO_LB)} lb) and pull {result.weights.sledPullKg} kg ({Math.round(result.weights.sledPullKg * KG_TO_LB)} lb) including the sled, farmers 2 × {result.weights.farmersKgEach} kg, sandbag {result.weights.sandbagKg} kg, wall ball {result.weights.wallBallKg} kg to {result.weights.wallBallTargetM.toFixed(2)} m (<Src id="rulebookSingles" />; lb converted).
              </p>
            )}
            {result.wallBallSets && (
              <p className="mt-1">At your max of {state.a.wallBallMax} unbroken, 100 wall balls is at least {result.wallBallSets} sets.</p>
            )}
          </div>

          {split && (
            <div className="rounded-xl border border-surface-700 bg-surface-900/70 p-5">
              <h3 className="font-semibold text-white">Suggested doubles split</h3>
              <p className="mt-1 text-sm text-surface-400">
                Any split is legal, one partner works at a time, and the best teams don&apos;t default to 50/50 (<Src id="rulebookDoubles" />, <Src id="gymshark" />, <Src id="findYourEdge" />). Treat this as a starting plan: it assumes you&apos;re both equally fresh (<Src id="fitnessVoltDoubles" />).
              </p>
              <ul className="mt-3 space-y-2 text-sm">
                {split.map((s) => (
                  <li key={s.station} className="grid grid-cols-[7.5rem_1fr] gap-3 border-t border-surface-700/60 pt-2">
                    <span className="font-medium text-white">{s.name}</span>
                    <span className="text-surface-300">
                      {s.text} (<Src id={s.source} />)
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-surface-500">
                For context, median doubles finishes: {MEDIAN_FINISH.filter((m) => m.division.startsWith("Doubles")).map((m) => `${m.division} ${formatHms(m.seconds)}`).join(" · ")} (<Src id="boxLife" />, unofficial).
              </p>
            </div>
          )}

          <ShareBar
            resultPath={`/tools/hyrox-readiness/result?${params}`}
            ogPath={`/tools/hyrox-readiness/og?${params}`}
            title={`I'm ${result.archetype.name}. What's your HYROX archetype?`}
            text={state.doubles ? "Here's how we should split the HYROX doubles stations. Your numbers are prefilled." : `I'm ${result.archetype.name} with an estimated HYROX finish of ${bandText(result.finish)}. What's yours?`}
          />
          <p className="text-xs text-surface-500">The link holds only the numbers you entered: no names.</p>
        </section>
      ) : (
        <p className="mt-6 text-surface-400">Enter a 5K or 1-mile time to see your estimate.</p>
      )}
    </div>
  );
}

/**
 * `readUrl`: on the landing page, prefill from the query string after mount (e.g. a link from
 * the homepage sizer) without making the page itself dynamic. Result pages pass `initial`.
 */
export function HyroxReadiness({ initial, readUrl = false }: { initial: ReadinessInput; readUrl?: boolean }) {
  const [start, setStart] = useState(initial);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!readUrl || !window.location.search) return;
    setStart(parseReadinessParams(new URLSearchParams(window.location.search)));
    setVersion(1);
  }, [readUrl]);
  return <HyroxReadinessInner key={version} initial={start} />;
}
