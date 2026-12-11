"use client";

/**
 * A movement's scaling ladder (Phase C): one button per step, easiest first. Each button toggles a panel with
 * the step's cue, its other names and what comes next (`aria-expanded` / `aria-controls`, a visible focus
 * ring). The RX step starts open. Panels are in the HTML even when closed (`hidden`), so the page reads
 * fully without JavaScript.
 *
 * `currentStepId` (optional) marks "You are here" and opens that step. Without it the markup is the same for
 * everyone, which is what the static HTML contains.
 */
import Link from "next/link";
import { useEffect, useState } from "react";
import { LADDER_COPY } from "@/lib/movement-pages/copy";
import type { StepView } from "@/lib/movement-pages/view";

export interface MovementLadderProps {
  movementName: string;
  steps: StepView[];
  rxStepId: string;
  currentStepId?: string | null;
  /** Link the next-step note to the page's prerequisites section. */
  prerequisitesHref?: string | null;
  drillsHref?: string | null;
}

export const stepDomId = (id: string) => `ladder-${id.replace(/[^a-z0-9-]/gi, "-")}`;

function Badge({ tone, children }: { tone: "rx" | "beyond" | "here" | "variant"; children: string }) {
  const style =
    tone === "rx"
      ? "border-amber-300/60 text-amber-200"
      : tone === "variant"
        ? "border-amber-300/40 text-amber-100"
        : tone === "beyond"
          ? "border-accent-400/60 text-accent-200"
          : "border-white bg-accent-500/30 text-white";
  return <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${style}`}>{children}</span>;
}

export function MovementLadder({ movementName, steps, rxStepId, currentStepId = null, prerequisitesHref = null, drillsHref = null }: MovementLadderProps) {
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set([rxStepId]));
  useEffect(() => {
    if (currentStepId) setOpen((o) => new Set([...o, currentStepId]));
  }, [currentStepId]);
  const toggle = (id: string) =>
    setOpen((o) => {
      const next = new Set(o);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const rxIndex = steps.findIndex((s) => s.id === rxStepId);
  return (
    <ol className="space-y-2" aria-label={`${movementName} scaling ladder`}>
      {steps.map((s, i) => {
        const dom = stepDomId(s.id);
        const expanded = open.has(s.id);
        const here = currentStepId === s.id;
        const belowRx = i < rxIndex;
        return (
          <li
            key={s.id}
            aria-current={here ? "step" : undefined}
            className={`rounded-xl border ${here ? "border-accent-400 bg-accent-500/10" : s.isRx ? "border-amber-300/50 bg-surface-800/70" : "border-surface-700 bg-surface-800/50"}`}
          >
            <h3 className="m-0">
              <button
                type="button"
                id={`${dom}-button`}
                aria-expanded={expanded}
                aria-controls={`${dom}-panel`}
                onClick={() => toggle(s.id)}
                className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-400 focus-visible:ring-offset-2 focus-visible:ring-offset-surface-900"
              >
                <span className="w-10 shrink-0 text-right font-mono text-sm text-surface-400" aria-hidden="true">
                  {s.difficulty}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-white">{s.name}</span>
                  <span className="mt-1 flex flex-wrap gap-1.5">
                    {s.isRx && <Badge tone="rx">{LADDER_COPY.rxBadge}</Badge>}
                    {s.rxVariantOf && <Badge tone="variant">{LADDER_COPY.rxVariantBadge}</Badge>}
                    {s.beyondRx && <Badge tone="beyond">{LADDER_COPY.beyondBadge}</Badge>}
                    {here && <Badge tone="here">{LADDER_COPY.here}</Badge>}
                  </span>
                </span>
                <span aria-hidden="true" className={`shrink-0 text-surface-400 transition-transform ${expanded ? "rotate-90" : ""}`}>
                  ›
                </span>
              </button>
            </h3>
            <div id={`${dom}-panel`} role="region" aria-labelledby={`${dom}-button`} hidden={!expanded} className="space-y-2 border-t border-surface-700 px-4 py-3 text-sm text-surface-200">
              {here && <p className="text-accent-200">{LADDER_COPY.hereNote}</p>}
              {s.cue ? <p className="text-base text-surface-100">{s.cue}</p> : <p className="text-surface-400">{s.cueNotYet ? LADDER_COPY.cueNotYet : LADDER_COPY.noCue}</p>}
              {s.rxVariantOf && <p className="text-surface-300">Meets the RX standard at the same level as {s.rxVariantOf.name}.</p>}
              {s.aliases.length > 0 && (
                <p className="text-surface-400">
                  {LADDER_COPY.otherNames}: {s.aliases.join(", ")}
                </p>
              )}
              {s.sharedFrom && (
                <p className="text-surface-400">
                  {LADDER_COPY.sharedFrom(s.sharedFrom.name)}:{" "}
                  <Link href={s.sharedFrom.href} className="text-accent-400 underline hover:text-accent-300">
                    {s.sharedFrom.name}
                  </Link>
                </p>
              )}
              <div className="rounded-lg bg-surface-900/50 p-3">
                {s.next ? (
                  <>
                    <p className="text-surface-200">{LADDER_COPY.nextStep(s.next.name)}</p>
                    <p className="mt-1 text-xs text-surface-400">
                      {LADDER_COPY.nextStepJudgment} {LADDER_COPY.profileRule}{" "}
                      {belowRx && prerequisitesHref && (
                        <a href={prerequisitesHref} className="text-accent-400 underline hover:text-accent-300">
                          {LADDER_COPY.nextStepPrereqs}
                        </a>
                      )}
                    </p>
                  </>
                ) : (
                  <p className="text-surface-300">{LADDER_COPY.topOfLadder}</p>
                )}
                {drillsHref && (
                  <p className="mt-1 text-xs">
                    <a href={drillsHref} className="text-accent-400 underline hover:text-accent-300">
                      {LADDER_COPY.drillsLink}
                    </a>
                  </p>
                )}
              </div>
              <p className="text-xs text-surface-500">
                {LADDER_COPY.difficultyLabel} {s.difficulty} · {LADDER_COPY.difficultyNote}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
