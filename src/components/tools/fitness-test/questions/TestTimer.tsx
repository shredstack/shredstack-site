"use client";

/**
 * A countdown for a timed quick test (D-202): Start, then the seconds left, then "Time". It counts from a
 * timestamp, so a slow tick never stretches the test. Screen readers hear the start, the last few seconds and the
 * end (aria-live, polite), never every second. No sound, so it works on a muted phone; the screen is the cue.
 */
import { useEffect, useState } from "react";

const tap = "min-h-11";

export function TestTimer({ seconds, label }: { seconds: number; label: string }) {
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const [lead, setLead] = useState<number | null>(null);

  const left = startedAt === null ? seconds : Math.max(0, seconds - Math.floor((now - startedAt) / 1000));
  const running = startedAt !== null && left > 0;
  const done = startedAt !== null && left === 0;

  // A 3-second lead-in, so the athlete can get into position after tapping Start.
  useEffect(() => {
    if (lead === null) return;
    if (lead === 0) {
      setLead(null);
      const t = Date.now();
      setStartedAt(t);
      setNow(t);
      return;
    }
    const id = window.setTimeout(() => setLead((x) => (x === null ? null : x - 1)), 1000);
    return () => window.clearTimeout(id);
  }, [lead]);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(id);
  }, [running]);

  const reset = () => {
    setLead(null);
    setStartedAt(null);
  };

  const announce = lead !== null ? `Starting in ${lead}` : done ? "Time. Stop now." : running && left <= 3 ? `${left}` : running && left === seconds ? "Go" : "";

  return (
    <div className="rounded-xl border border-surface-600 bg-surface-900/60 p-4 text-center">
      <p className="text-xs font-semibold uppercase tracking-wide text-surface-400">{label}</p>
      <p className={`mt-1 font-mono text-5xl font-bold tabular-nums ${done ? "text-accent-300" : "text-white"}`} aria-hidden="true">
        {lead !== null ? lead : done ? "Time" : `0:${String(left).padStart(2, "0")}`}
      </p>
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>
      <div className="mt-3 flex justify-center gap-2">
        {startedAt === null && lead === null ? (
          <button type="button" onClick={() => setLead(3)} className={`btn-primary ${tap}`}>
            Start {seconds}-second timer
          </button>
        ) : (
          <button type="button" onClick={reset} className={`${tap} rounded-lg border border-surface-600 px-4 text-sm font-medium text-surface-200 hover:border-surface-500`}>
            {done ? "Restart" : "Stop and reset"}
          </button>
        )}
      </div>
    </div>
  );
}
