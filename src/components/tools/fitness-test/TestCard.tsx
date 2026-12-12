"use client";

import { useState } from "react";
import {
  T1_PULLUP_VARIANTS,
  T2_STYLES,
  T3_MU_VARIANTS,
  T4_HSPU_VARIANTS,
  T5_PULLUP_VARIANTS,
  T5_RUN_OPTIONS,
  TESTS,
  THRUSTER_STANDARD_LB,
  type TestId,
  type VariantDef,
} from "@/lib/fitness-test/config";
import { flagsFor, lbToKg, scoreFormula, variantLabel, type TestInput } from "@/lib/fitness-test/scoring";
import { defaultDraft, draftToInput, inputToDraft, type Draft } from "./drafts";
import { ResultPanel, type PercentileState } from "./ResultPanel";
import type { StoredEntry, StoredProfile, Units } from "./storage";
import { NumberField, Segmented, SelectField, TimeField } from "./ui";

function variantOptions(list: readonly VariantDef[]) {
  return list.map((v) => ({ value: v.key, label: v.official ? `${v.label} ◆` : v.label }));
}

function hintFor(list: readonly VariantDef[], key: string) {
  return list.find((v) => v.key === key)?.hint;
}

function Fields({ test, draft, set, units }: { test: TestId; draft: Draft; set: (patch: Draft) => void; units: Units }) {
  const u = units;
  switch (test) {
    case 1:
      return (
        <>
          <NumberField label="Bench press 1RM" suffix={u} decimal value={draft.load} onChange={(v) => set({ load: v })} />
          <SelectField label="Pull-up style" value={draft.variant} options={variantOptions(T1_PULLUP_VARIANTS)} onChange={(v) => set({ variant: v })} />
          <NumberField label={draft.variant === "ring_row" ? "Ring rows (one max set)" : "Pull-ups (one max set)"} suffix="reps" value={draft.reps} onChange={(v) => set({ reps: v })} />
        </>
      );
    case 2:
      return (
        <>
          <NumberField label="Load for 15 clean & jerks" suffix={u} decimal value={draft.load} onChange={(v) => set({ load: v })} />
          <SelectField label="Set" value={draft.variant} options={variantOptions(T2_STYLES)} onChange={(v) => set({ variant: v })} hint={hintFor(T2_STYLES, draft.variant)} />
          {draft.variant === "broken" && <NumberField label="Times the bar rested on the floor" suffix="breaks" value={draft.breaks} onChange={(v) => set({ breaks: v })} />}
        </>
      );
    case 3:
      return (
        <>
          <NumberField label="Lowest Tabata squat round" suffix="reps" value={draft.squat} onChange={(v) => set({ squat: v })} hint="Your weakest of the 8 rounds of 20 s." />
          <SelectField label="Muscle-up variation" value={draft.variant} options={variantOptions(T3_MU_VARIANTS)} onChange={(v) => set({ variant: v })} hint={hintFor(T3_MU_VARIANTS, draft.variant)} />
          {draft.variant === "pullups_plus_dips" ? (
            <div className="grid grid-cols-2 gap-3">
              <NumberField label="Pull-ups" suffix="reps" value={draft.pullups} onChange={(v) => set({ pullups: v })} />
              <NumberField label="Dips" suffix="reps" value={draft.dips} onChange={(v) => set({ dips: v })} />
            </div>
          ) : (
            <NumberField label="Reps in 4:00" suffix="reps" value={draft.reps} onChange={(v) => set({ reps: v })} />
          )}
        </>
      );
    case 4:
      return (
        <>
          <NumberField label="Deadlift 1RM" suffix={u} decimal value={draft.load} onChange={(v) => set({ load: v })} />
          <SelectField label="Handstand push-up variation" value={draft.variant} options={variantOptions(T4_HSPU_VARIANTS)} onChange={(v) => set({ variant: v })} hint={hintFor(T4_HSPU_VARIANTS, draft.variant)} />
          {draft.variant === "strict_press_sub" && <NumberField label="Strict press load" suffix={u} decimal value={draft.press} onChange={(v) => set({ press: v })} />}
          <NumberField label={draft.variant === "strict_press_sub" ? "Strict press reps (one max set)" : "Reps (one max set)"} suffix="reps" value={draft.reps} onChange={(v) => set({ reps: v })} />
        </>
      );
    case 5: {
      const thrOptions = [
        ...THRUSTER_STANDARD_LB.map((lb) => ({ value: String(lb), label: `${lb} lb (${Math.round(lbToKg(lb) / 5) * 5} kg)` })),
        { value: "other", label: "Other load" },
      ];
      return (
        <>
          <TimeField label="Time" min={draft.min} sec={draft.sec} onChange={(min, sec) => set({ min, sec })} />
          <Segmented label="Run" value={draft.run} options={T5_RUN_OPTIONS.map((r) => ({ value: String(r.meters), label: r.label }))} onChange={(v) => set({ run: v })} />
          <SelectField label="Thruster load" value={draft.thr} options={thrOptions} onChange={(v) => set({ thr: v })} />
          {draft.thr === "other" && <NumberField label="Thruster load" suffix={u} decimal value={draft.thrOther} onChange={(v) => set({ thrOther: v })} />}
          <SelectField label="Pull-up style" value={draft.variant} options={variantOptions(T5_PULLUP_VARIANTS)} onChange={(v) => set({ variant: v })} />
        </>
      );
    }
  }
}

export function TestCard({
  test,
  entry,
  profile,
  units,
  percentile,
  showEstimate,
  contribute,
  onSave,
  onDelete,
}: {
  test: TestId;
  entry?: StoredEntry;
  profile: StoredProfile;
  units: Units;
  percentile: PercentileState;
  showEstimate: boolean;
  contribute: boolean;
  onSave: (input: TestInput) => void;
  onDelete: () => void;
}) {
  const def = TESTS[test];
  const [editing, setEditing] = useState(!entry);
  const [draft, setDraft] = useState<Draft>(() => (entry ? inputToDraft(entry.input, units) : defaultDraft(test, profile)));
  const [errors, setErrors] = useState<string[]>([]);
  const [open, setOpen] = useState(false);

  const live = draftToInput(test, draft, units);
  const headingId = `ft-test-${test}`;

  const save = () => {
    if (!live.input) {
      setErrors(live.errors);
      return;
    }
    setErrors([]);
    onSave(live.input);
    setEditing(false);
    setOpen(true); // show the results panel right after saving (spec §6.1)
  };

  const startEdit = () => {
    setDraft(entry ? inputToDraft(entry.input, units) : defaultDraft(test, profile));
    setEditing(true);
    setOpen(true);
  };

  const expanded = open || editing;
  const flags = entry ? flagsFor(entry.input, profile.bodyweightLb) : [];

  return (
    // A test not logged yet stays out of the PDF (Save as PDF); a logged one prints open, with its results.
    <section aria-labelledby={headingId} className={`rounded-2xl border bg-surface-800/60 ${entry ? "border-surface-700" : "border-surface-600 border-dashed print:hidden"}`}>
      <button
        type="button"
        onClick={() => (entry && !editing ? setOpen((o) => !o) : setOpen(true))}
        aria-expanded={expanded}
        aria-controls={`${headingId}-body`}
        className="pdf-keep flex w-full items-start justify-between gap-3 rounded-2xl p-4 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
      >
        <span>
          <span className="text-xs font-semibold uppercase tracking-wider text-accent-400">Test {test}</span>
          <h3 id={headingId} className="text-lg font-bold text-white">
            {def.name}
          </h3>
          {entry ? (
            <span className="mt-0.5 block text-sm text-surface-300">
              <span className="font-semibold text-white">{scoreFormula(entry.input, units)}</span> · {variantLabel(entry.input)}
            </span>
          ) : (
            <span className="mt-0.5 block text-sm text-surface-400">{def.scoring}</span>
          )}
        </span>
        <span
          className={`mt-1 shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${entry ? "bg-green-500/15 text-green-300" : "bg-surface-700 text-surface-300"}`}
        >
          {entry ? "Saved" : "To do"}
        </span>
      </button>

      {(expanded || (entry && !editing)) && (
        <div id={`${headingId}-body`} className={`border-t border-surface-700 p-4 ${expanded ? "" : "hidden print:block"}`}>
          {editing ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                save();
              }}
              className="space-y-4"
              noValidate
            >
              <p className="text-sm text-surface-300">
                {def.rx}
                {def.masters && <span className="text-surface-400"> Masters 55+: {def.masters}</span>}
              </p>
              <Fields test={test} draft={draft} set={(patch) => setDraft((d) => ({ ...d, ...patch }))} units={units} />
              <p className="text-xs text-surface-400">◆ = a modification listed in the 2003 article (it lists them but doesn&apos;t score them).</p>

              <div aria-live="polite" className="rounded-lg bg-surface-900/70 px-4 py-3">
                <span className="text-xs uppercase tracking-wider text-surface-400">Score</span>
                <p className="text-2xl font-bold text-white">{live.input ? scoreFormula(live.input, units) : "–"}</p>
              </div>

              {errors.length > 0 && (
                <ul role="alert" className="list-disc space-y-1 rounded-lg border border-red-500/30 bg-red-500/10 p-3 pl-7 text-sm text-red-300">
                  {errors.map((e) => (
                    <li key={e}>{e}</li>
                  ))}
                </ul>
              )}

              <div className="flex flex-wrap gap-3">
                <button type="submit" className="btn-primary">
                  Save test {test}
                </button>
                {entry && (
                  <button type="button" onClick={() => setEditing(false)} className="btn-secondary">
                    Cancel
                  </button>
                )}
              </div>
            </form>
          ) : (
            entry && (
              <div className="space-y-4">
                <ResultPanel input={entry.input} profile={profile} state={percentile} showEstimate={showEstimate} contribute={contribute} />
                {flags.length > 0 && (
                  <p className="rounded-lg border border-yellow-500/30 bg-yellow-500/10 p-3 text-sm text-yellow-200">
                    Double-check this one: {flags.join(" ")} It&apos;s saved and shown to you, but kept out of community percentiles until it&apos;s reviewed.
                  </p>
                )}
                <div className="flex flex-wrap gap-4 text-sm">
                  <button type="button" onClick={startEdit} className="font-medium text-accent-400 hover:text-accent-300">
                    Edit result
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(`Remove your test ${test} result?`)) onDelete();
                    }}
                    className="font-medium text-surface-400 hover:text-red-300"
                  >
                    Remove
                  </button>
                </div>
              </div>
            )
          )}
        </div>
      )}
    </section>
  );
}
