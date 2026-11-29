"use client";

import { useEffect, useMemo, useState } from "react";
import {
  DRIVE_LABELS,
  ONE_CHANGE_RULE,
  WAKESURF_SOURCES,
  WAVE_FIXES,
  buildSetup,
  driveVerdict,
  formatBoardRange,
  sideForStance,
  wakeParams,
  type AgeGroup,
  type BallastLevel,
  type Drive,
  type Level,
  type SurfSystem,
  type WakeInput,
  type WakeSourceId,
  type WaveProblem,
} from "@/lib/tools/wakesurf";
import { parseWakeParams } from "@/lib/tools/wakesurf";
import { ShareBar } from "@/components/tools/ShareBar";

const input =
  "w-full rounded-lg border border-surface-600 bg-surface-800 px-3 py-2.5 text-white focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20";
const label = "block text-sm text-surface-300";

function Src({ id }: { id: WakeSourceId }) {
  const s = WAKESURF_SOURCES[id];
  return (
    <a href={s.url} target="_blank" rel="noopener noreferrer" className="text-accent-400 underline hover:text-accent-300">
      {s.label.split(":")[0]}
    </a>
  );
}

const LEVEL_STYLE: Record<BallastLevel, { label: string; width: string; color: string }> = {
  most: { label: "Most", width: "w-full", color: "bg-rainbow-cyan" },
  some: { label: "Some", width: "w-2/3", color: "bg-rainbow-teal" },
  light: { label: "Light / little", width: "w-1/4", color: "bg-surface-500" },
  "per-preset": { label: "Per your preset", width: "w-1/2", color: "bg-rainbow-purple" },
};

function WakesurfCalculatorInner({ initial }: { initial: WakeInput }) {
  const [state, setState] = useState<WakeInput>(initial);
  const [problem, setProblem] = useState<WaveProblem | null>(null);
  const [weightText, setWeightText] = useState(String(initial.riderWeightLb));
  const set = <K extends keyof WakeInput>(key: K, value: WakeInput[K]) => setState((s) => ({ ...s, [key]: value }));

  const gate = driveVerdict(state.drive);
  const showSetup = gate.verdict === "ok" || gate.verdict === "caution";
  const setup = useMemo(() => (showSetup ? buildSetup(state) : null), [state, showSetup]);
  const params = wakeParams(state).toString();

  return (
    <div className="rounded-2xl border border-surface-700 bg-surface-800/50 p-4 sm:p-6">
      {/* Safety gate: first input */}
      <label className={label}>
        <span className="font-semibold text-white">1. What drives your boat?</span>
        <select value={state.drive} onChange={(e) => set("drive", e.target.value as Drive)} className={`mt-1 ${input}`}>
          {(Object.keys(DRIVE_LABELS) as Drive[]).map((d) => (
            <option key={d} value={d}>{DRIVE_LABELS[d]}</option>
          ))}
        </select>
      </label>

      <div
        role={gate.verdict === "stop" ? "alert" : "status"}
        className={`mt-3 rounded-lg border p-4 text-sm ${
          gate.verdict === "stop"
            ? "border-red-500/40 bg-red-500/10 text-red-100"
            : gate.verdict === "caution"
              ? "border-yellow-500/40 bg-yellow-500/10 text-yellow-100"
              : gate.verdict === "unknown"
                ? "border-surface-600 bg-surface-800 text-surface-200"
                : "border-green-500/30 bg-green-500/10 text-green-100"
        }`}
      >
        {gate.verdict === "stop" && <p className="mb-1 text-base font-bold text-white">Don&apos;t wakesurf behind this boat.</p>}
        <p>{gate.text}</p>
        <p className="mt-2 text-xs opacity-80">
          Sources:{" "}
          {gate.sources.map((s, i) => (
            <span key={s}>{i > 0 && ", "}<Src id={s} /></span>
          ))}
        </p>
      </div>

      {showSetup && setup && (
        <>
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <label className={label}>
              Rider weight (lb)
              <input
                type="number"
                inputMode="numeric"
                min={30}
                max={350}
                value={weightText}
                onChange={(e) => {
                  setWeightText(e.target.value);
                  const w = Number(e.target.value);
                  if (Number.isFinite(w) && w >= 30 && w <= 350) set("riderWeightLb", w);
                }}
                className={`mt-1 ${input}`}
              />
            </label>
            <label className={label}>
              Rider level
              <select value={state.level} onChange={(e) => set("level", e.target.value as Level)} className={`mt-1 ${input}`}>
                <option value="first-time">First time</option>
                <option value="rope">Riding with the rope</option>
                <option value="ropeless">Ropeless</option>
              </select>
            </label>
            <label className={label}>
              Rider age group
              <select value={state.ageGroup} onChange={(e) => set("ageGroup", e.target.value as AgeGroup)} className={`mt-1 ${input}`}>
                <option value="kid">Kid (12 and under)</option>
                <option value="teen">Teen</option>
                <option value="adult">Adult</option>
              </select>
            </label>
            <div>
              <span className={label}>Surf side</span>
              <div className="mt-1 grid grid-cols-2 gap-2">
                {(["left", "right"] as const).map((side) => (
                  <button key={side} type="button" aria-pressed={state.side === side} onClick={() => set("side", side)} className={`rounded-lg border px-3 py-2.5 text-sm font-medium ${state.side === side ? "border-primary-500 bg-primary-500/20 text-white" : "border-surface-600 text-surface-300"}`}>
                    {side === "left" ? "Left (port)" : "Right (starboard)"}
                  </button>
                ))}
              </div>
              <p className="mt-1 text-xs text-surface-400">
                Regular or goofy?{" "}
                <button type="button" onClick={() => set("side", sideForStance("regular"))} className="text-accent-400 underline">Regular (left foot forward)</button>{" "}
                riders usually surf port;{" "}
                <button type="button" onClick={() => set("side", sideForStance("goofy"))} className="text-accent-400 underline">goofy</button>{" "}
                riders starboard (<Src id="dbTips" />).
              </p>
            </div>
            <label className={label}>
              Surf system (Surf Gate, surf tabs)?
              <select value={state.surfSystem} onChange={(e) => set("surfSystem", e.target.value as SurfSystem)} className={`mt-1 ${input}`}>
                <option value="yes">Yes</option>
                <option value="none">No</option>
                <option value="unsure">Not sure</option>
              </select>
            </label>
            <label className={label}>
              Factory ballast capacity, lb (optional)
              <input type="number" inputMode="numeric" min={100} max={10000} value={state.ballastCapacityLb ?? ""} onChange={(e) => set("ballastCapacityLb", e.target.value ? Number(e.target.value) : undefined)} className={`mt-1 ${input}`} />
            </label>
            <label className={label}>
              People aboard (optional)
              <input type="number" inputMode="numeric" min={1} max={30} value={state.passengers ?? ""} onChange={(e) => set("passengers", e.target.value ? Number(e.target.value) : undefined)} className={`mt-1 ${input}`} />
            </label>
          </div>

          <section aria-labelledby="setup-heading" className="mt-6 rounded-xl border border-surface-700 bg-surface-900/70 p-5" aria-live="polite">
            <h3 id="setup-heading" className="text-xs font-semibold uppercase tracking-wider text-accent-400">
              Your starting setup: surf {setup.sideName}
            </h3>

            <div className="mt-3 grid gap-4 sm:grid-cols-3">
              <div>
                <p className="text-xs text-surface-400">Speed</p>
                <p className="text-2xl font-bold text-white">{setup.speed.startMph[0]}–{setup.speed.startMph[1]} mph</p>
              </div>
              <div>
                <p className="text-xs text-surface-400">Rope</p>
                <p className="text-2xl font-bold text-white">{setup.rope.ft[0]}–{setup.rope.ft[1]} ft</p>
              </div>
              <div>
                <p className="text-xs text-surface-400">Board (surf style)</p>
                <p className="text-2xl font-bold text-white">{formatBoardRange(setup.board.range)}</p>
              </div>
            </div>

            <h4 className="mt-5 font-semibold text-white">Ballast</h4>
            <ul className="mt-2 space-y-2" aria-label="Ballast by zone">
              {setup.ballast.map((b) => (
                <li key={b.zone} className="grid grid-cols-[8.5rem_1fr] items-center gap-3 text-sm">
                  <span className="text-surface-300">{b.zone}</span>
                  <span className="flex items-center gap-2">
                    <span className="h-2.5 flex-1 rounded-full bg-surface-700">
                      <span className={`block h-2.5 rounded-full ${LEVEL_STYLE[b.level].width} ${LEVEL_STYLE[b.level].color}`} />
                    </span>
                    <span className="w-24 text-xs text-surface-400">{LEVEL_STYLE[b.level].label}</span>
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-surface-500">
              Relative amounts, not percentages: none of the sources gives a percentage split.
            </p>
            <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-surface-300">
              {setup.ballastText.map((t) => (
                <li key={t}>{t}</li>
              ))}
              <li>{setup.capacityText}</li>
            </ul>

            <h4 className="mt-5 font-semibold text-white">Surf system</h4>
            <p className="mt-1 text-sm text-surface-300">{setup.surfSystemText}</p>

            <h4 className="mt-5 font-semibold text-white">Speed and rope</h4>
            <p className="mt-1 text-sm text-surface-300">{setup.speed.text}</p>
            <p className="mt-1 text-sm text-surface-300">{setup.rope.text}</p>

            <h4 className="mt-5 font-semibold text-white">Board</h4>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-surface-300">
              <li>{formatBoardRange(setup.board.range)} for {state.riderWeightLb} lb on evo&apos;s chart (surf style).</li>
              {setup.board.notes.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>

            {setup.kidNotes.length > 0 && (
              <>
                <h4 className="mt-5 font-semibold text-white">For kids and teens</h4>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-surface-300">
                  {setup.kidNotes.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              </>
            )}
          </section>

          <div className="mt-5">
            <ShareBar
              resultPath={`/tools/wakesurf-setup/result?${params}`}
              ogPath={`/tools/wakesurf-setup/og?${params}`}
              title="My wakesurf setup"
              text="Our starting surf setup: side, ballast, speed, rope and board. Made with ShredStack's free wakesurf calculator."
            />
          </div>

          <section aria-labelledby="fix-heading" className="mt-8">
            <h3 id="fix-heading" className="text-lg font-semibold text-white">Fix my wave</h3>
            <div className="mt-3 flex flex-wrap gap-2">
              {(Object.keys(WAVE_FIXES) as WaveProblem[]).map((p) => (
                <button key={p} type="button" aria-pressed={problem === p} onClick={() => setProblem(problem === p ? null : p)} className={`rounded-full border px-3 py-1.5 text-sm ${problem === p ? "border-primary-500 bg-primary-500/20 text-white" : "border-surface-600 text-surface-300 hover:text-white"}`}>
                  {WAVE_FIXES[p].label}
                </button>
              ))}
            </div>
            {problem && (
              <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm text-surface-200" aria-live="polite">
                {WAVE_FIXES[problem].steps.map((step) => (
                  <li key={step.text}>
                    {step.text} (<Src id={step.source} />)
                  </li>
                ))}
              </ol>
            )}
            <p className="mt-3 text-sm text-surface-400">
              {ONE_CHANGE_RULE.text} (<Src id="axisPerfect" />, <Src id="boatingMag" />)
            </p>
          </section>
        </>
      )}
    </div>
  );
}

/**
 * `readUrl`: on the landing page, prefill from the query string after mount (e.g. a link from
 * the homepage sizer) without making the page itself dynamic. Result pages pass `initial`.
 */
export function WakesurfCalculator({ initial, readUrl = false }: { initial: WakeInput; readUrl?: boolean }) {
  const [start, setStart] = useState(initial);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!readUrl || !window.location.search) return;
    setStart(parseWakeParams(new URLSearchParams(window.location.search)));
    setVersion(1);
  }, [readUrl]);
  return <WakesurfCalculatorInner key={version} initial={start} />;
}
