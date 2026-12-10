"use client";

import type { LadderMovementResult, LoadedMovementResult, MovementTier, ProfileResult } from "@/lib/fitness-profile/score";
import { shortDate, monthYear } from "@/lib/fitness-profile/review";
import { LB_PER_KG } from "@/lib/fitness-profile/score/config";
import { Tag } from "../ui";

const TIER: Record<MovementTier, { label: string; style: string }> = {
  not_enough_evidence: { label: "Not enough evidence", style: "border-surface-500 text-surface-300" },
  not_started: { label: "Not started", style: "border-surface-500 text-surface-200" },
  building: { label: "Building", style: "border-sky-400/50 text-sky-200" },
  close: { label: "Close", style: "border-amber-400/50 text-amber-200" },
  rx_sometimes: { label: "RX sometimes", style: "border-lime-400/50 text-lime-200" },
  rx_reliable: { label: "RX reliable", style: "border-emerald-400/50 text-emerald-200" },
  beyond_rx: { label: "Beyond RX", style: "border-accent-400/60 text-accent-200" },
};
const LOAD_TIER = { building: "Building", close: "Close", rx_ready: "RX-ready" } as const;
const PREREQ = { met: "✓ Seen", not_met: "Not yet", unknown: "No data" } as const;

const pct = (x: number) => `${Math.round(x * 100)}%`;
const load = (lb: number, units: "lb" | "kg") => (units === "kg" ? `${Math.round((lb / LB_PER_KG) * 10) / 10} kg` : `${Math.round(lb * 10) / 10} lb`);

function Confidence({ level }: { level: "high" | "medium" | "low" }) {
  return <span className="rounded-full border border-surface-600 px-2 py-0.5 text-[11px] uppercase tracking-wide text-surface-300">{level} confidence</span>;
}

function Section({ id, title, children, lead }: { id: string; title: string; children: React.ReactNode; lead?: string }) {
  return (
    <section aria-labelledby={id} className="space-y-3">
      <h2 id={id} className="text-2xl font-bold text-white">
        {title}
      </h2>
      {lead && <p className="text-sm text-surface-300">{lead}</p>}
      {children}
    </section>
  );
}

function LadderTrack({ m }: { m: LadderMovementResult }) {
  const current = m.readiness ?? -1;
  return (
    <ol className="mt-3 flex flex-wrap items-center gap-1" aria-label={`${m.name} ladder`}>
      {m.ladder.map((s) => {
        const reached = s.difficulty <= current;
        const here = m.currentStep?.id === s.id;
        return (
          <li key={s.id} title={`${s.name}${s.isRx ? " (RX)" : ""}${s.seen ? ` · seen ${s.seen}×` : ""}`} className="flex items-center gap-1">
            <span
              className={`block h-3 w-3 rounded-full border ${here ? "h-4 w-4 border-white bg-accent-400" : reached ? "border-accent-400 bg-accent-500/70" : "border-surface-500 bg-surface-800"} ${s.isRx ? "ring-2 ring-amber-300/60 ring-offset-1 ring-offset-surface-900" : ""}`}
            />
            <span className="sr-only">
              {s.name}
              {s.isRx ? ", RX" : ""}
              {here ? ", you are here" : reached ? ", reached" : ""}
            </span>
          </li>
        );
      })}
      <li className="ml-2 text-xs text-surface-400">ring = RX</li>
    </ol>
  );
}

function MovementCard({ m }: { m: LadderMovementResult }) {
  const tier = TIER[m.tier];
  return (
    <article className="rounded-xl border border-surface-700 bg-surface-800/60 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="text-lg font-semibold text-white">{m.name}</h3>
        <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${tier.style}`}>{tier.label}</span>
      </div>
      {m.tier === "not_enough_evidence" ? (
        <p className="mt-2 text-surface-200">
          Not enough evidence. Tell us your level.{" "}
          <span className="text-sm text-surface-400">
            {m.currentStep ? `One result so far, at ${m.currentStep.name}.` : `${m.usable} usable result${m.usable === 1 ? "" : "s"}.`} Manual entry is coming in the next update.
          </span>
        </p>
      ) : (
        <p className="mt-2 text-surface-200">
          You&apos;re at <strong className="text-white">{m.currentStep?.name}</strong>{" "}
          <span className="text-surface-400">(readiness {m.readiness}, RX = 100)</span>
        </p>
      )}
      <LadderTrack m={m} />
      <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-surface-400">
        <Tag kind="history">Your history</Tag>
        <span>
          {m.usable} usable result{m.usable === 1 ? "" : "s"}
          {m.excluded > 0 && `, ${m.excluded} left out`}
          {m.rxCount > 0 && `, ${m.rxCount} RX`}
          {m.newestDate && ` · newest ${shortDate(m.newestDate)}`}
          {m.extended && " · looked back 24 months"}
        </span>
        <Confidence level={m.confidence} />
        {m.stale && <span className="text-amber-300">Stale: nothing in the last 6 months</span>}
      </p>
      {m.gymRxVariant && <p className="mt-1 text-xs text-surface-400">Your gym&apos;s RX is sometimes {m.gymRxVariant}; those results count as a close variant.</p>}
      {(m.nextMilestone.steps.length > 0 || m.nextMilestone.prerequisites.length > 0) && (
        <div className="mt-3 rounded-lg border border-surface-700 bg-surface-900/40 p-3 text-sm">
          <p className="font-semibold text-surface-100">Next milestone</p>
          {m.nextMilestone.steps.length > 0 && <p className="mt-1 text-surface-300">{m.nextMilestone.steps.map((s) => s.name).join(" → ")}</p>}
          {m.nextMilestone.prerequisites.length > 0 && (
            <ul className="mt-2 space-y-1">
              {m.nextMilestone.prerequisites.map((p) => (
                <li key={p.label} className="text-surface-300">
                  <span className={p.status === "met" ? "text-emerald-300" : p.status === "not_met" ? "text-amber-300" : "text-surface-400"}>{PREREQ[p.status]}</span> ·{" "}
                  {p.label.split(" (")[0]}: {p.target} <span className="text-xs text-surface-400">({p.note})</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <p className="mt-2 text-xs text-surface-500">Movement page coming soon.</p>
    </article>
  );
}

function LoadedCard({ m, units }: { m: LoadedMovementResult; units: "lb" | "kg" }) {
  return (
    <article className="rounded-xl border border-surface-700 bg-surface-800/60 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="text-lg font-semibold text-white">{m.name}</h3>
        {m.tier && <span className="rounded-full border border-surface-500 px-2.5 py-0.5 text-xs font-semibold text-surface-100">{LOAD_TIER[m.tier]}</span>}
      </div>
      {m.lensB !== null ? (
        <p className="mt-2 text-surface-200">
          Your usual load is <strong className="text-white">{pct(m.lensB)}</strong> of the common RX load <span className="text-surface-400">(recent results weigh more)</span>
        </p>
      ) : (
        <p className="mt-2 text-surface-300">No common RX load to compare with{m.usable ? " (add your sex on the review screen, or this movement has no standard load)" : ""}.</p>
      )}
      <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-surface-400">
        <Tag kind="history">Your history</Tag>
        <span>
          {m.usable} result{m.usable === 1 ? "" : "s"}
          {m.rxCount > 0 && `, ${m.rxCount} RX`}
          {m.heavyRxCount > 0 && `, ${m.heavyRxCount} heavy-RX workout${m.heavyRxCount === 1 ? "" : "s"}`}
          {m.newestDate && ` · newest ${shortDate(m.newestDate)}`}
        </span>
        <Confidence level={m.confidence} />
        {m.stale && <span className="text-amber-300">Stale</span>}
      </p>
      {m.lensC.length > 0 && (
        <ul className="mt-3 space-y-2 text-sm">
          {m.lensC.slice(0, 3).map((c) => (
            <li key={c.exposureId} className="rounded-lg border border-surface-700 bg-surface-900/40 p-3 text-surface-300">
              <span className="flex flex-wrap items-center gap-2">
                <Tag kind="estimate">Model estimate</Tag>
                {shortDate(c.date)}: {load(c.usedLb, units)} = {pct(c.pctOfMax)} of your {c.lift.replace(/-/g, " ")} {c.maxKind === "tested_1rm" ? "1RM" : "estimated 1RM"}
              </span>
              {c.sei && <span className={`mt-1 block ${c.sei.verdict === "as_expected" ? "text-surface-300" : "text-surface-100"}`}>{c.sei.message}</span>}
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}

export function Results({ result, onEdit, onDelete, saveNote, syncNote }: { result: ProfileResult; onEdit: () => void; onDelete: () => void; saveNote: string | null; syncNote: string | null }) {
  const units = result.athlete.units;
  const d = result.data;
  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-surface-700 bg-surface-800/60 px-4 py-3 text-sm">
        <p className="text-surface-200">
          {monthYear(result.window.start)} – {monthYear(result.window.end)} · {result.athlete.sex === "female" ? "Women's" : "Men's"} RX loads
          {result.athlete.bodyweight ? ` · ${result.athlete.bodyweight} ${units}` : ""}
        </p>
        <button type="button" onClick={onEdit} className="font-medium text-accent-400 hover:text-accent-300">
          Edit answers
        </button>
      </div>
      {(saveNote || syncNote) && (
        <div className="space-y-1 text-sm text-surface-300" aria-live="polite">
          {saveNote && <p>{saveNote}</p>}
          {syncNote && <p>{syncNote}</p>}
        </div>
      )}

      <Section id="fp-profile" title="Your profile">
        <div className="rounded-xl border border-dashed border-surface-600 bg-surface-800/40 p-4 text-surface-300">
          <p className="font-semibold text-surface-100">Population comparisons are coming</p>
          <p className="mt-1 text-sm">
            Percentiles, the skills radar, an overall range and your weakest link need reference data from large public datasets. That&apos;s the next phase. Everything below
            compares you with the RX standard, the scaling ladders and your own maxes, so it doesn&apos;t need anyone else&apos;s data.
          </p>
        </div>
      </Section>

      {result.movements.length > 0 && (
        <Section id="fp-gymnastics" title="Gymnastics & skills" lead="Where you are on each movement's scaling ladder, from what you actually did.">
          <div className="grid gap-4 md:grid-cols-2">
            {result.movements.map((m) => (
              <MovementCard key={m.slug} m={m} />
            ))}
          </div>
        </Section>
      )}

      {result.loaded.length > 0 && (
        <Section id="fp-loads" title="Loads in workouts" lead="Your loads compared with the usual RX load (Building <60%, Close 60–89%, RX-ready ≥90%), and with your own max.">
          <div className="grid gap-4 md:grid-cols-2">
            {result.loaded.map((m) => (
              <LoadedCard key={m.slug} m={m} units={units} />
            ))}
          </div>
        </Section>
      )}

      {result.lifts.length > 0 && (
        <Section id="fp-strength" title="Strength">
          <div className="grid gap-4 md:grid-cols-2">
            {result.lifts.map((l) => (
              <article key={l.lift} className="rounded-xl border border-surface-700 bg-surface-800/60 p-4">
                <h3 className="text-lg font-semibold text-white">{l.name}</h3>
                {l.e1rmLb !== null && (
                  <p className="mt-2 flex flex-wrap items-center gap-2 text-surface-200">
                    <strong className="text-2xl text-white">{load(l.e1rmLb, units)}</strong>
                    <Tag kind={l.best?.reps === 1 ? "history" : "estimate"}>{l.best?.reps === 1 ? "Your history · 1RM" : "Model estimate · estimated 1RM"}</Tag>
                    {l.bodyweightRatio !== null && <span className="text-sm text-surface-300">{l.bodyweightRatio.toFixed(2)} × bodyweight</span>}
                  </p>
                )}
                {l.best && (
                  <p className="mt-1 text-sm text-surface-300">
                    Best: {l.best.reps} × {load(l.best.loadLb, units)} on {shortDate(l.best.date)}
                    {l.stale && <span className="text-amber-300"> · stale, worth a retest</span>}
                  </p>
                )}
                {l.history.some((h) => !h.made) && (
                  <p className="mt-1 text-xs text-surface-400">
                    Misses (history only): {l.history.filter((h) => !h.made).map((h) => `${h.reps} × ${load(h.loadLb, units)}`).join(", ")}
                  </p>
                )}
              </article>
            ))}
          </div>
        </Section>
      )}

      {result.benchmarks.length > 0 && (
        <Section id="fp-benchmarks" title="Benchmarks" lead="History only for now. Rx results of the standard workout will be compared with published norms once that data is in; Scaled results are never compared with Rx.">
          <ul className="divide-y divide-surface-700 rounded-xl border border-surface-700 bg-surface-800/60">
            {result.benchmarks.map((b, i) => (
              <li key={`${b.name}-${b.date}-${i}`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-sm">
                <span className="text-surface-100">
                  <strong className="text-white">{b.name}</strong> · {b.division === "rx" ? "Rx" : b.division === "scaled" ? "Scaled" : "Foundations"} · {b.score}
                  {b.canonical === false && <span className="text-surface-400"> · modified version</span>}
                </span>
                <span className="flex items-center gap-2 text-surface-400">
                  {shortDate(b.date)}
                  {b.eligibleForNorms && <span className="rounded-full border border-surface-600 px-2 py-0.5 text-[11px]">eligible for norms (coming)</span>}
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {result.open.length > 0 && (
        <Section id="fp-open" title="Open history">
          <ul className="space-y-1 text-sm text-surface-200">
            {result.open.map((o) => (
              <li key={`${o.openId}-${o.date}`}>
                <strong className="text-white">{o.openId}</strong> · {o.division === "rx" ? "Rx" : o.division === "scaled" ? "Scaled" : "Foundations"} · {o.score}
                {o.totalReps !== null && o.score !== String(o.totalReps) && ` · ${o.totalReps} reps`}
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section id="fp-data" title="Data & confidence">
        <ul className="space-y-1 text-sm text-surface-300">
          <li>
            Model {result.modelVersion} · movement library {result.libraryVersion} · window {result.window.start} to {result.window.end}
            {result.window.extendedMovements.length > 0 && ` (24 months for ${result.window.extendedMovements.join(", ")})`}
          </li>
          <li>
            {d.exposures.used} of {d.exposures.total} movement results used. Left out: {d.exposures.excluded.needs_review} needing your answer, {d.exposures.excluded.left_out} left
            out by you or the export (skipped, or not reached in a capped workout), {d.exposures.excluded.pain} for safety, {d.exposures.excluded.couldnt_use} we couldn&apos;t use, {d.exposures.excluded.no_step} with no version or load.
          </li>
          {d.stale.length > 0 && <li>Stale (newest result over 6 months old): {d.stale.map((s) => s.key).join(", ")}.</li>}
          {d.couldntUse.length > 0 && <li>Couldn&apos;t use: {d.couldntUse.map((c) => c.ref).join(", ")}.</li>}
          {d.warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
          <li>Re-import in about 3 months to see your progress.</li>
        </ul>
        <button
          type="button"
          onClick={() => {
            if (window.confirm("Delete your imported profile from this device (and any data points you shared with the community)? This can't be undone.")) onDelete();
          }}
          className="text-sm font-medium text-surface-400 hover:text-red-300"
        >
          Delete imported profile
        </button>
      </Section>
    </div>
  );
}
