"use client";

/**
 * One question: its prompt, input, "Why we ask" line with its sources, and the ways to move on without an
 * answer ("I don't know" / "Never tried", or "Skip" in About you). Every input is labelled; tap targets are
 * at least 44 px; the ladder picker is a native radio group (arrow keys move, the RX step is announced).
 */
import bundle from "../../../../../public/data/movement-library/2026.12.json";
import { useId } from "react";
import { REFERENCE_SOURCES } from "@/data/reference-data/sources";
import { AGE_GROUPS } from "@/lib/fitness-test/config";
import { PERSONAS, SCORE_HINT, TRAINING_AGES, ladderOptions, monthOfMs } from "@/lib/fitness-profile/athlete";
import type { LibraryView } from "@/lib/fitness-profile/library";
import { MICRO_TESTS, MICRO_TEST_HOW, READINESS_ITEMS, READINESS_STOP_NOTE } from "@/lib/fitness-profile/microtests";
import { METRIC_MAP } from "@/lib/fitness-profile/population/config";
import { PERSONA_LABELS, TRAINING_AGE_LABELS, isRun, scoreTypeOf, type Draft, type FlowStatus, type QuestionnaireItem } from "@/lib/fitness-profile/questionnaire";
import { NumberField, Segmented, SelectField, TimeField, inputClass, labelClass } from "../ui";
import { TestTimer } from "./TestTimer";

const METHODOLOGY = "/tools/fitness-test/methodology";
const librarySources = new Map(((bundle as unknown as { tables: { sources: { id: string; title: string; publisher: string; url: string }[] } }).tables.sources).map((s) => [s.id, s]));

/** A source id as a short name and link: a reference dataset on the methodology page, or the library's cited page. */
export function sourceLink(id: string): { name: string; href: string; external: boolean } | null {
  const ref = REFERENCE_SOURCES.find((s) => s.source_id === id);
  if (ref) return { name: ref.name, href: `${METHODOLOGY}#source-${id}`, external: false };
  const lib = librarySources.get(id);
  if (lib) return { name: lib.publisher === "ShredStack" ? "ShredStack methodology" : `${lib.publisher}: ${lib.title}`, href: lib.url.replace("https://www.shredstack.net", ""), external: !lib.url.startsWith("https://www.shredstack.net") };
  return null;
}

const tap = "min-h-11"; // 44 px

function MonthField({ id, label, value, onChange, max }: { id: string; label: string; value: string; onChange: (v: string) => void; max: string }) {
  return (
    <div>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <input id={id} type="month" min="2000-01" max={max} value={value} onChange={(e) => onChange(e.target.value)} placeholder="2026-11" className={`${inputClass} mt-1`} />
    </div>
  );
}

/** "Where are you today?": every step of the ladder as a radio, easiest first, the RX step marked. */
export function LadderPicker({ lib, slug, value, onChange, name }: { lib: LibraryView; slug: string; value: string | undefined; onChange: (step: string) => void; name: string }) {
  const steps = ladderOptions(lib, slug);
  const legendId = useId();
  return (
    <fieldset aria-describedby={`${legendId}-hint`}>
      <legend className={labelClass}>{name}: where are you today?</legend>
      <p id={`${legendId}-hint`} className="mt-1 text-xs text-surface-400">
        Easiest first. Pick the hardest version you can do today. ◎ marks the RX standard.
      </p>
      <div className="mt-2 grid gap-2">
        {steps.map((s) => (
          <label
            key={s.id}
            className={`${tap} flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-sm focus-within:ring-2 focus-within:ring-primary-500/40 ${
              value === s.id ? "border-accent-400 bg-accent-500/15 text-white" : "border-surface-600 bg-surface-800 text-surface-200 hover:border-surface-500"
            }`}
          >
            <input type="radio" name={`ladder-${legendId}`} value={s.id} checked={value === s.id} onChange={() => onChange(s.id)} className="h-4 w-4 shrink-0 accent-current" />
            <span>
              {s.isRx ? <span aria-hidden="true">◎ </span> : null}
              {s.name}
              {s.isRx ? <span className="font-semibold"> (RX standard)</span> : null}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function QuestionCard({
  item,
  draft,
  onDraft,
  onNoAnswer,
  errors,
  lib,
  units,
  nowMs,
  gateLabels,
  answeredElsewhereHref,
  pendingStatus,
}: {
  item: QuestionnaireItem;
  draft: Draft;
  /** A patch, merged onto the latest draft by the page. */
  onDraft: (patch: Partial<Draft>) => void;
  onNoAnswer: (status: Exclude<FlowStatus, "answered">) => void;
  errors: string[];
  lib: LibraryView;
  units: "lb" | "kg";
  nowMs: number;
  gateLabels: Record<string, string>;
  /** Set when the answer was typed in manual entry: it's edited there. */
  answeredElsewhereHref?: string;
  /** On a grouped screen: the no-answer choice waiting for Next. */
  pendingStatus?: FlowStatus;
}) {
  const id = useId();
  const set = (patch: Partial<Draft>) => onDraft(patch);
  const statusButton = (status: Exclude<FlowStatus, "answered">, label: string) => (
    <button
      type="button"
      aria-pressed={pendingStatus === undefined ? undefined : pendingStatus === status}
      className={`${tap} rounded-lg border px-4 text-sm font-medium ${pendingStatus === status ? "border-accent-400 bg-accent-500/15 text-white" : "border-surface-600 text-surface-200 hover:border-surface-500"}`}
      onClick={() => onNoAnswer(status)}
    >
      {label}
    </button>
  );
  const isAbout = item.module === "about";
  const sources = item.why.sources.map(sourceLink).filter((s): s is NonNullable<ReturnType<typeof sourceLink>> => s !== null);
  const maxMonth = monthOfMs(nowMs);
  const headingId = `${id}-prompt`;

  let input: React.ReactNode = null;
  switch (item.kind) {
    case "persona":
      input = (
        <fieldset>
          <legend className="sr-only">{item.prompt}</legend>
          <div className="grid gap-2">
            {PERSONAS.map((p) => (
              <label key={p} className={`${tap} flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-sm focus-within:ring-2 focus-within:ring-primary-500/40 ${draft.persona === p ? "border-accent-400 bg-accent-500/15 text-white" : "border-surface-600 bg-surface-800 text-surface-200"}`}>
                <input type="radio" name={`${id}-persona`} value={p} checked={draft.persona === p} onChange={() => set({ persona: p })} className="h-4 w-4 shrink-0" />
                {PERSONA_LABELS[p]}
              </label>
            ))}
          </div>
        </fieldset>
      );
      break;
    case "sex":
      input = <Segmented label="Compare me with" value={draft.sex} options={[{ value: "female", label: "Women" }, { value: "male", label: "Men" }]} onChange={(sex) => set({ sex })} />;
      break;
    case "age":
      input = (
        <div className="grid gap-4 sm:grid-cols-2">
          <NumberField label="Age" value={draft.age ?? ""} onChange={(age) => set({ age })} required={false} hint="Or pick an age group." />
          <SelectField
            label="Age group"
            value={draft.age_group ?? ""}
            options={[{ value: "", label: "Choose…" }, ...AGE_GROUPS.map((g) => ({ value: g.key as string, label: g.label }))]}
            onChange={(age_group) => set({ age_group, age: "" })}
          />
        </div>
      );
      break;
    case "bodyweight":
      input = (
        <div>
          <NumberField label="Bodyweight" value={draft.bodyweight ?? ""} onChange={(bodyweight) => set({ bodyweight })} suffix={draft.units ?? units} decimal />
          <div className="mt-2 flex gap-2 text-sm" role="group" aria-label="Units">
            {(["lb", "kg"] as const).map((u) => (
              <button key={u} type="button" aria-pressed={(draft.units ?? units) === u} onClick={() => set({ units: u })} className={`${tap} min-w-11 rounded-md border px-3 ${(draft.units ?? units) === u ? "border-accent-400 text-white" : "border-surface-600 text-surface-300"}`}>
                {u}
              </button>
            ))}
          </div>
        </div>
      );
      break;
    case "training_days":
      input = <NumberField label="Days a week" value={draft.training_days ?? ""} onChange={(training_days) => set({ training_days })} hint="0 to 7." />;
      break;
    case "training_age":
      input = (
        <SelectField
          label="How long"
          value={draft.training_age ?? ""}
          options={[{ value: "", label: "Choose…" }, ...TRAINING_AGES.map((t) => ({ value: t as string, label: TRAINING_AGE_LABELS[t] }))]}
          onChange={(v) => set({ training_age: (v || undefined) as Draft["training_age"] })}
        />
      );
      break;
    case "lift": {
      const singles = METRIC_MAP[item.slug!]?.singlesOnly;
      input = (
        <div className="grid gap-4 sm:grid-cols-2">
          <Segmented label="Reps in the set" value={draft.reps} options={[{ value: "1", label: "1" }, { value: "3", label: "3" }, { value: "5", label: "5" }]} onChange={(reps) => set({ reps })} />
          <NumberField label="Load" value={draft.load ?? ""} onChange={(load) => set({ load })} suffix={units} decimal hint={singles ? "Compared from a single (1 rep) only." : undefined} />
          <MonthField id={`${id}-month`} label="Month" value={draft.month ?? maxMonth} onChange={(month) => set({ month })} max={maxMonth} />
          <Segmented label="Was this a max effort?" value={draft.max_effort} options={[{ value: "yes", label: "Yes" }, { value: "no", label: "No" }]} onChange={(max_effort) => set({ max_effort })} />
        </div>
      );
      break;
    }
    case "benchmark": {
      const type = scoreTypeOf(lib, item);
      input = (
        <div className="grid gap-4 sm:grid-cols-2">
          {!isRun(item) && <Segmented label="Division" value={draft.division} options={[{ value: "rx", label: "Rx" }, { value: "scaled", label: "Scaled" }]} onChange={(division) => set({ division })} />}
          {type === "time" ? (
            <TimeField label="Time" min={draft.min ?? ""} sec={draft.sec ?? ""} onChange={(min, sec) => set({ min, sec })} />
          ) : (
            <div>
              <label htmlFor={`${id}-score`} className={labelClass}>
                Score
              </label>
              <input id={`${id}-score`} type="text" inputMode="numeric" value={draft.score ?? ""} onChange={(e) => set({ score: e.target.value })} placeholder={SCORE_HINT[type]} className={`${inputClass} mt-1`} />
            </div>
          )}
          <MonthField id={`${id}-month`} label="Month" value={draft.month ?? maxMonth} onChange={(month) => set({ month })} max={maxMonth} />
        </div>
      );
      break;
    }
    case "ladder": {
      const name = lib.movements.get(item.slug!)?.name ?? item.slug!;
      const step = ladderOptions(lib, item.slug!).find((s) => s.id === draft.step);
      input = (
        <div className="space-y-3">
          <LadderPicker lib={lib} slug={item.slug!} value={draft.step} onChange={(s) => set({ step: s, rx: undefined })} name={name} />
          {step?.isRx && (
            <Segmented label="How often do you do it as written?" value={draft.rx} options={[{ value: "sometimes", label: "Sometimes" }, { value: "most", label: "Most of the time" }]} onChange={(rx) => set({ rx })} />
          )}
        </div>
      );
      break;
    }
    case "gate":
      input = (
        <fieldset>
          <legend className="sr-only">{item.prompt}</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {(item.options ?? []).map((o) => {
              const on = (draft.picks ?? []).includes(o);
              return (
                <label key={o} className={`${tap} flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-sm focus-within:ring-2 focus-within:ring-primary-500/40 ${on ? "border-accent-400 bg-accent-500/15 text-white" : "border-surface-600 bg-surface-800 text-surface-200"}`}>
                  <input type="checkbox" checked={on} onChange={(e) => set({ picks: e.target.checked ? [...(draft.picks ?? []), o] : (draft.picks ?? []).filter((x) => x !== o) })} className="h-4 w-4 shrink-0" />
                  {gateLabels[o] ?? o}
                </label>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-surface-400">None of these? Leave them all unticked and go on.</p>
        </fieldset>
      );
      break;
    case "readiness":
      input = (
        <div className="space-y-3">
          <ul className="list-disc space-y-1 pl-5 text-sm text-surface-200">
            {READINESS_ITEMS.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
          <Segmented
            label="Today"
            value={draft.ready}
            options={[
              { value: "clear", label: "None of these" },
              { value: "stop", label: "One or more applies" },
            ]}
            onChange={(ready) => set({ ready })}
          />
          {draft.ready === "stop" && <p className="rounded-lg border border-surface-600 bg-surface-900/60 p-3 text-sm text-surface-200">{READINESS_STOP_NOTE}</p>}
          <p className="text-xs text-surface-400">Stop any test if something hurts or you feel unwell. These are quick checks, not a medical test.</p>
        </div>
      );
      break;
    case "micro_test": {
      const test = item.test!;
      const def = MICRO_TESTS[test];
      input = (
        <div className="space-y-4">
          <ol className="list-decimal space-y-1 pl-5 text-sm text-surface-200">
            {MICRO_TEST_HOW[test].map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          {def.timerSeconds !== null && <TestTimer seconds={def.timerSeconds} label={def.name} />}
          {test === "one_leg_stand" ? (
            <Segmented label="Did you hold it for 10 seconds?" value={draft.held} options={[{ value: "yes", label: "Yes" }, { value: "no", label: "Not yet" }]} onChange={(held) => set({ held })} />
          ) : test === "sit_and_reach" ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Segmented label="Your fingertips reached" value={draft.side} options={[{ value: "past", label: "Past my toes" }, { value: "short", label: "Short of my toes" }]} onChange={(side) => set({ side })} />
              <NumberField label="How far" value={draft.value ?? ""} onChange={(value) => set({ value })} suffix="cm" decimal hint="0 if level with your toes. To the half cm." />
            </div>
          ) : test === "grip" ? (
            <div>
              <NumberField label="Best right + best left" value={draft.value ?? ""} onChange={(value) => set({ value })} suffix={draft.value_unit ?? "kg"} decimal />
              <div className="mt-2 flex gap-2 text-sm" role="group" aria-label="Units">
                {(["kg", "lb"] as const).map((u) => (
                  <button key={u} type="button" aria-pressed={(draft.value_unit ?? "kg") === u} onClick={() => set({ value_unit: u })} className={`${tap} min-w-11 rounded-md border px-3 ${(draft.value_unit ?? "kg") === u ? "border-accent-400 text-white" : "border-surface-600 text-surface-300"}`}>
                    {u}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <NumberField
              label={test === "push_ups" ? "Push-ups in 40 seconds" : "Your score"}
              value={draft.value ?? ""}
              onChange={(value) => set({ value })}
              suffix={test === "push_ups" ? "reps" : "of 10"}
              decimal={def.step < 1}
              hint={test === "sitting_rising" ? "0 to 10, in half points." : undefined}
            />
          )}
        </div>
      );
      break;
    }
  }

  return (
    <section aria-labelledby={headingId} className="rounded-2xl border border-surface-700 bg-surface-800/60 p-5 md:p-6">
      <h2 id={headingId} className="text-xl font-bold text-white">
        {item.prompt}
      </h2>
      {answeredElsewhereHref ? (
        <p className="mt-3 text-sm text-surface-300">
          You added this in your entries.{" "}
          <a href={answeredElsewhereHref} className="font-medium text-accent-400 underline hover:text-accent-300">
            Edit it there
          </a>
          .
        </p>
      ) : (
        <div className="mt-4">{input}</div>
      )}
      <p className="mt-4 text-xs text-surface-400">
        <span className="font-semibold text-surface-300">Why we ask:</span> {item.why.text}{" "}
        {sources.length > 0 && (
          <span>
            Source:{" "}
            {sources.map((s, k) => (
              <span key={s.href}>
                {k > 0 && "; "}
                <a href={s.href} className="underline hover:text-surface-200" {...(s.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
                  {s.name}
                </a>
              </span>
            ))}
            .
          </span>
        )}
      </p>
      {errors.length > 0 && (
        <ul role="alert" className="mt-3 space-y-1 rounded-lg border border-amber-400/40 bg-amber-400/10 p-3 text-sm text-amber-100">
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
      {!answeredElsewhereHref && (
        <div className="mt-4 flex flex-wrap gap-2">
          {isAbout ? (
            statusButton("skipped", "Skip")
          ) : item.module === "tests" ? (
            statusButton("skipped", item.kind === "readiness" ? "Skip the tests" : "Skip this test")
          ) : (
            <>
              {statusButton("dont_know", "I don't know")}
              {item.kind !== "gate" && statusButton("never_tried", "Never tried")}
            </>
          )}
        </div>
      )}
    </section>
  );
}
