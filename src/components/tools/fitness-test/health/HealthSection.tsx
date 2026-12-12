"use client";

/**
 * "Health and habits" on the results page (Phase 5 PR B, docs/how-fit-are-you/product.md#health-and-habits): optional,
 * collapsed until the athlete chooses to add answers, questions inline (D-183), adults only (D-182). Everything
 * works on the device; nothing is sent unless saving is switched on (`useHealthSaving`), the main card is a current
 * yes, and the athlete says yes to the separate health card (D-167). It never changes a fitness number (D-164).
 * Every string is in src/lib/fitness-profile/health/copy.ts.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { AthleteStore } from "@/lib/fitness-profile/athlete";
import {
  BOUNDS,
  HEALTH_RHR,
  NUTRITION_OPTIONS,
  NUTRITION_QUESTIONS,
  SUPPORT_LINKS,
  UNKNOWN,
  canSaveHealth,
  compareHealth,
  decideHealth,
  hasAnswers,
  healthAllowed,
  healthCardAvailable,
  healthCardNeeded,
  heartSummary,
  setModelOptIn,
  type HealthAnswers,
  type HealthStore,
  type Length,
  type NutritionQuestion,
} from "@/lib/fitness-profile/health";
import * as T from "@/lib/fitness-profile/health/copy";
import { loadReferenceTable } from "@/lib/reference-data/client";
import type { ReferenceTable } from "@/lib/reference-data/format";
import { inputClass } from "../ui";
import { deleteHealthRemote, saveHealthRemote } from "./health-client";
import { useHealthSaving } from "./HealthSaving";

type Answer<K extends keyof HealthAnswers> = HealthAnswers[K];

const chip = (on: boolean) => `rounded-md border px-3 py-1.5 text-sm ${on ? "border-accent-400 bg-accent-500/10 text-white" : "border-surface-600 text-surface-300 hover:border-surface-400"}`;

/** A question with fixed options plus "I don't know". */
/** `order` keeps options like "0", "1", "3_plus" in their written order (an object lists integer-like keys first). */
function Choice<V extends string>({ id, label, options, order, value, onChange, dontKnow = T.DONT_KNOW }: { id: string; label: string; options: Record<V, string>; order?: readonly V[]; value: V | "unknown" | null; onChange: (v: V | "unknown" | null) => void; dontKnow?: string }) {
  return (
    // Unanswered, it stays out of the PDF (Save as PDF); answered, only the pressed choice prints.
    <fieldset className={`space-y-1.5 ${value === null ? "print:hidden" : ""}`}>
      <legend id={id} className="text-sm font-medium text-surface-100">
        {label}
      </legend>
      <div className="flex flex-wrap gap-2" role="group" aria-labelledby={id}>
        {(order ?? (Object.keys(options) as V[])).map((k) => (
          <button key={k} type="button" aria-pressed={value === k} className={chip(value === k)} onClick={() => onChange(value === k ? null : k)}>
            {options[k]}
          </button>
        ))}
        <button type="button" aria-pressed={value === UNKNOWN} className={chip(value === UNKNOWN)} onClick={() => onChange(value === UNKNOWN ? null : UNKNOWN)}>
          {dontKnow}
        </button>
      </div>
    </fieldset>
  );
}

/** A number with "I don't know". Kept as text while typing; stored only when it parses and is in range. */
function NumberField({ id, label, help, value, onChange, step = 1, min, max, suffix }: { id: string; label: string; help?: string; value: number | "unknown" | null; onChange: (v: number | "unknown" | null) => void; step?: number; min: number; max: number; suffix?: ReactNode }) {
  const [text, setText] = useState(typeof value === "number" ? String(value) : "");
  useEffect(() => {
    if (typeof value === "number" && Number(text) !== value) setText(String(value));
    if (value === null && text !== "" && !Number.isFinite(Number(text))) setText("");
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sync only when the stored value changes
  }, [value]);
  const commit = (t: string) => {
    setText(t);
    if (t.trim() === "") return onChange(null);
    const n = Number(t);
    const ok = Number.isFinite(n) && n >= min && n <= max && Math.abs(Math.round(n / step) * step - n) < 1e-9;
    onChange(ok ? Math.round(n / step) * step : null);
  };
  return (
    <div className={`space-y-1 ${value === null ? "print:hidden" : ""}`}>
      <label htmlFor={id} className="block text-sm font-medium text-surface-100">
        {label}
      </label>
      {help && <p className="text-xs text-surface-400">{help}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <input
          id={id}
          type="number"
          inputMode="decimal"
          step={step}
          min={min}
          max={max}
          disabled={value === UNKNOWN}
          value={value === UNKNOWN ? "" : text}
          onChange={(e) => commit(e.target.value)}
          className={`${inputClass} w-28 ${value === UNKNOWN ? "print:hidden" : ""}`}
        />
        {suffix}
        <button type="button" aria-pressed={value === UNKNOWN} className={chip(value === UNKNOWN)} onClick={() => onChange(value === UNKNOWN ? null : UNKNOWN)}>
          {T.DONT_KNOW}
        </button>
      </div>
    </div>
  );
}

function LengthField({ id, label, help, value, defaultUnit, onChange }: { id: string; label: string; help?: string; value: Length | "unknown" | null; defaultUnit: "cm" | "in"; onChange: (v: Length | "unknown" | null) => void }) {
  const [unit, setUnit] = useState<"cm" | "in">(value && value !== UNKNOWN ? value.unit : defaultUnit);
  const num = value && value !== UNKNOWN ? value.value : value === UNKNOWN ? UNKNOWN : null;
  return (
    <NumberField
      id={id}
      label={label}
      help={help}
      value={num}
      step={0.1}
      min={1}
      max={400}
      onChange={(v) => onChange(v === null || v === UNKNOWN ? v : { value: v, unit })}
      suffix={
        <span className="flex gap-1" role="group" aria-label={`${label} units`}>
          {(["cm", "in"] as const).map((u) => (
            <button
              key={u}
              type="button"
              aria-pressed={unit === u}
              className={chip(unit === u)}
              onClick={() => {
                setUnit(u);
                if (value && value !== UNKNOWN) onChange({ value: value.value, unit: u });
              }}
            >
              {T.UNIT_LABELS[u]}
            </button>
          ))}
        </span>
      }
    />
  );
}

function Readout({ children }: { children: ReactNode }) {
  return <div className="space-y-1 rounded-lg border border-surface-700 bg-surface-800/50 p-3 text-sm text-surface-200">{children}</div>;
}

/** `empty`: nothing in it is answered, so it stays out of the PDF. */
function Group({ title, children, empty = false }: { title: string; children: ReactNode; empty?: boolean }) {
  return (
    <div className={`space-y-4 rounded-xl border border-surface-700 p-4 ${empty ? "print:hidden" : ""}`}>
      <h3 className="text-lg font-semibold text-white">{title}</h3>
      {children}
    </div>
  );
}

export function HealthSection({
  athlete,
  health,
  updateHealth,
  clearHealth,
  cardioFromAnswers = false,
}: {
  athlete: AthleteStore;
  health: HealthStore | null;
  updateHealth: (fn: (h: HealthStore) => HealthStore) => void;
  clearHealth: () => void;
  /** The cardio card above uses these answers (Phase 5 PR B-2): say so here. */
  cardioFromAnswers?: boolean;
}) {
  const enabled = useHealthSaving();
  const about = athlete.about;
  const [rhrTable, setRhrTable] = useState<ReferenceTable | null | "loading" | "error">(null);
  const [status, setStatus] = useState<string | null>(null);
  const changes = useRef(0);
  const [change, setChange] = useState(0);

  const a = health?.answers;
  const wantsRhrTable = typeof a?.resting_hr === "number";
  useEffect(() => {
    if (!wantsRhrTable || rhrTable !== null) return;
    setRhrTable("loading");
    loadReferenceTable(HEALTH_RHR.tableId).then(setRhrTable, () => setRhrTable("error"));
  }, [wantsRhrTable, rhrTable]);

  // Save after the athlete's own changes, only when saving is on and they said yes to both cards. Debounced.
  const may = health ? canSaveHealth(enabled, athlete.consent, about, health.consent) : false;
  useEffect(() => {
    if (!change || !may || !health) return;
    const t = window.setTimeout(async () => {
      setStatus(T.HEALTH_CONSENT_COPY.saving);
      const r = await saveHealthRemote(athlete.athlete_id, health);
      setStatus(r.ok ? T.HEALTH_CONSENT_COPY.saved : T.HEALTH_CONSENT_COPY.notSaved);
    }, 800);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs per change
  }, [change]);

  if (!healthAllowed({ sex: about.sex, age: about.age, age_group: about.age_group }) || !health || !a) return null;

  const bump = () => setChange(++changes.current);
  const set = <K extends keyof HealthAnswers>(k: K, v: Answer<K>) => {
    updateHealth((h) => ({ ...h, answers: { ...h.answers, [k]: v } }));
    bump();
  };
  const setNutrition = (k: NutritionQuestion, v: string | null) => {
    updateHealth((h) => ({ ...h, answers: { ...h.answers, nutrition: { ...h.answers.nutrition, [k]: v } } as HealthAnswers }));
    bump();
  };

  const sexAge = { sex: about.sex, age: about.age, age_group: about.age_group };
  // Not fetched yet (first render, before the effect) reads as loading, never as "couldn't load".
  const tableArg = rhrTable === null || rhrTable === "loading" ? "loading" : rhrTable === "error" ? null : rhrTable;
  const c = compareHealth(a, sexAge, tableArg);
  const summary = heartSummary(a);
  const lengthUnit = about.units === "kg" ? "cm" : "in";
  const card = healthCardAvailable(enabled, athlete.consent, about);
  const C = T.HEALTH_CONSENT_COPY;
  const none = (...vs: unknown[]) => vs.every((v) => v === null);

  const answerCard = async (choice: "yes" | "no") => {
    const next = { ...health, consent: decideHealth(health.consent, choice, new Date().toISOString()) };
    updateHealth(() => next);
    if (choice === "yes" && canSaveHealth(enabled, athlete.consent, about, next.consent)) {
      setStatus(C.saving);
      const r = await saveHealthRemote(athlete.athlete_id, next);
      setStatus(r.ok ? C.saved : C.notSaved);
    } else setStatus(null);
  };
  const withdraw = async () => {
    updateHealth((h) => ({ ...h, consent: decideHealth(h.consent, "no", new Date().toISOString()) }));
    const ok = await deleteHealthRemote(athlete.athlete_id);
    setStatus(ok ? C.withdrawn : C.notSaved);
  };
  const clear = async () => {
    const wasSaved = enabled && health.consent.save === "yes";
    clearHealth();
    setStatus(T.CLEARED_NOTE);
    if (wasSaved) await deleteHealthRemote(athlete.athlete_id);
  };

  return (
    <section aria-labelledby="fp-health" className="space-y-3" data-testid="health-section">
      <h2 id="fp-health" className="text-2xl font-bold text-white">
        {T.SECTION_TITLE}
      </h2>
      <p className="text-sm text-surface-300">{T.SECTION_LEAD}</p>
      {cardioFromAnswers && (
        <p className="text-sm text-surface-300" data-testid="health-hunt-pointer">
          {T.HUNT_POINTER}
        </p>
      )}

      {!health.opened ? (
        <button type="button" className="btn-secondary w-full sm:w-auto" onClick={() => updateHealth((h) => ({ ...h, opened: true }))}>
          {T.OPEN_BUTTON}
        </button>
      ) : (
        <div className="space-y-4">
          <Group title={T.GROUPS.heart} empty={none(a.resting_hr, a.resting_hr_source, a.bp, a.bp_when, a.bp_meds, a.waist, a.height)}>
            <NumberField id="h-rhr" label={T.Q.resting_hr.label} help={T.Q.resting_hr.help} value={a.resting_hr} min={BOUNDS.restingHr.min} max={BOUNDS.restingHr.max} onChange={(v) => set("resting_hr", v)} />
            <Choice id="h-rhr-src" label={T.Q.resting_hr_source.label} options={T.Q.resting_hr_source.options} value={a.resting_hr_source} onChange={(v) => set("resting_hr_source", v)} />
            {c.rhr.status !== "none" && (
              <Readout>
                {c.rhr.status === "ok" ? (
                  <>
                    <p className="font-medium text-white">{T.rhrLine(c.rhr.bpm, c.rhr.lowerThan, c.rhr.clamped, c.rhr.sex, c.rhr.row)}</p>
                    {c.rhr.spansRows && <p>{T.rhrSpansRowsNote(c.rhr.row)}</p>}
                    <p>{T.RHR_ATHLETE_NOTE}</p>
                    {c.rhr.source !== "pulse" && <p>{T.RHR_WATCH_NOTE}</p>}
                    <p className="text-xs text-surface-400">{T.RHR_COMPARED_WITH}</p>
                  </>
                ) : c.rhr.status === "needs_sex" ? (
                  <p>{T.RHR_NEEDS_SEX}</p>
                ) : c.rhr.status === "needs_age" ? (
                  <p>{T.RHR_NEEDS_AGE}</p>
                ) : c.rhr.status === "loading" ? (
                  <p>{T.RHR_LOADING}</p>
                ) : (
                  <p>
                    {T.RHR_UNAVAILABLE}{" "}
                    <button type="button" className="font-medium text-accent-400" onClick={() => setRhrTable(null)}>
                      {T.RETRY}
                    </button>
                  </p>
                )}
              </Readout>
            )}

            <fieldset className={`space-y-1.5 ${a.bp === null ? "print:hidden" : ""}`}>
              <legend className="text-sm font-medium text-surface-100">{T.Q.bp.label}</legend>
              <BpFields value={a.bp} onChange={(v) => set("bp", v)} />
            </fieldset>
            <Choice id="h-bp-when" label={T.Q.bp_when.label} options={T.Q.bp_when.options} value={a.bp_when} onChange={(v) => set("bp_when", v)} />
            <Choice id="h-bp-meds" label={T.Q.bp_meds.label} options={{ yes: T.YES, no: T.NO }} value={a.bp_meds} onChange={(v) => set("bp_meds", v)} />
            {c.bp.status === "ok" && (
              <Readout>
                <p className="font-medium text-white">{T.bpLine(c.bp.systolic, c.bp.diastolic, c.bp.category)}</p>
                {c.bp.severe ? <p className="font-medium text-amber-200">{T.BP_SEVERE_TEXT}</p> : c.bp.category !== "normal" && <p>{T.BP_DISCUSS}</p>}
                {c.bp.onMedication && <p>{T.BP_ON_MEDS}</p>}
                {c.bp.old && <p>{T.BP_OLD}</p>}
                <p className="text-xs text-surface-400">{T.BP_POPULATION}</p>
              </Readout>
            )}

            <LengthField id="h-waist" label={T.Q.waist.label} help={T.Q.waist.help} value={a.waist} defaultUnit={lengthUnit} onChange={(v) => set("waist", v)} />
            <LengthField id="h-height" label={T.Q.height.label} value={a.height} defaultUnit={lengthUnit} onChange={(v) => set("height", v)} />
            {c.whtr.status !== "none" && (
              <Readout>
                {c.whtr.status === "ok" ? (
                  <>
                    <p className="font-medium text-white">{T.whtrLine(c.whtr.ratio, c.whtr.band)}</p>
                    <p>{T.WHTR_WHY}</p>
                  </>
                ) : (
                  <p>{c.whtr.status === "needs_height" ? T.WHTR_NEEDS_HEIGHT : T.WHTR_NEEDS_WAIST}</p>
                )}
              </Readout>
            )}
          </Group>

          <Group title={T.GROUPS.activity} empty={none(a.sleep_hours, a.exercise_days, a.exercise_minutes, a.exercise_intensity, a.strength_days)}>
            <NumberField id="h-sleep" label={T.Q.sleep_hours.label} value={a.sleep_hours} step={0.5} min={BOUNDS.sleepHours.min} max={BOUNDS.sleepHours.max} onChange={(v) => set("sleep_hours", v)} />
            {c.sleep.status === "ok" && (
              <Readout>
                <p className="font-medium text-white">{T.sleepLine(c.sleep.hours, c.sleep.meets)}</p>
              </Readout>
            )}
            <NumberField id="h-ex-days" label={T.Q.exercise_days.label} value={a.exercise_days} min={BOUNDS.exerciseDays.min} max={BOUNDS.exerciseDays.max} onChange={(v) => set("exercise_days", v)} />
            <NumberField id="h-ex-min" label={T.Q.exercise_minutes.label} value={a.exercise_minutes} min={BOUNDS.exerciseMinutes.min} max={BOUNDS.exerciseMinutes.max} onChange={(v) => set("exercise_minutes", v)} />
            <Choice id="h-ex-int" label={T.Q.exercise_intensity.label} options={T.Q.exercise_intensity.options} value={a.exercise_intensity} onChange={(v) => set("exercise_intensity", v)} />
            <NumberField id="h-str" label={T.Q.strength_days.label} value={a.strength_days} min={BOUNDS.strengthDays.min} max={BOUNDS.strengthDays.max} onChange={(v) => set("strength_days", v)} />
            {c.activity.status === "ok" && (
              <Readout>
                {c.activity.weeklyMinutes === null ? (
                  <p>{T.AEROBIC_ADD}</p>
                ) : (
                  <p>
                    <span className="font-medium text-white">{c.activity.aerobicMet ? T.MET : T.NOT_YET}:</span> {T.activityMinutesLine(c.activity.weeklyMinutes)} {c.activity.aerobicMet ? T.AEROBIC_MET : T.AEROBIC_NOT_YET}
                  </p>
                )}
                {c.activity.strengthDays === null ? (
                  <p>{T.STRENGTH_ADD}</p>
                ) : (
                  <p>
                    <span className="font-medium text-white">{c.activity.strengthMet ? T.MET : T.NOT_YET}:</span> {T.strengthLine(c.activity.strengthDays, Boolean(c.activity.strengthMet))}
                  </p>
                )}
                <p className="text-xs text-surface-400">{T.ACTIVITY_POPULATION}</p>
              </Readout>
            )}
          </Group>

          <Group title={T.GROUPS.nicotine} empty={none(a.nicotine, a.smoker_at_home)}>
            <Choice id="h-nic" label={T.Q.nicotine.label} options={T.Q.nicotine.options} value={a.nicotine} onChange={(v) => set("nicotine", v)} dontKnow={T.PREFER_NOT} />
            <Choice id="h-nic-home" label={T.Q.smoker_at_home.label} options={{ yes: T.YES, no: T.NO }} value={a.smoker_at_home} onChange={(v) => set("smoker_at_home", v)} />
            {c.nicotine.status === "ok" && (
              <Readout>
                <p className="font-medium text-white">{T.nicotineLine(c.nicotine.category)}</p>
                {c.nicotine.smokerAtHome && <p>{T.NICOTINE_HOME}</p>}
              </Readout>
            )}
          </Group>

          <Group title={T.GROUPS.labs} empty={a.labs === null}>
            <Choice
              id="h-labs"
              label={T.Q.labs.label}
              options={{ yes: T.Q.labs.yes, no: T.Q.labs.no }}
              value={a.labs}
              onChange={(v) => set("labs", v === UNKNOWN ? "no" : v)}
            />
            {a.labs === "yes" && (
              <>
                <p className="text-xs text-surface-400">{T.Q.labs_units}</p>
                <NumberField id="h-tc" label={T.Q.total_cholesterol.label} value={a.total_cholesterol} min={BOUNDS.totalCholesterol.min} max={BOUNDS.totalCholesterol.max} onChange={(v) => set("total_cholesterol", v)} />
                <NumberField id="h-hdl" label={T.Q.hdl.label} value={a.hdl} min={BOUNDS.hdl.min} max={BOUNDS.hdl.max} onChange={(v) => set("hdl", v)} />
                <Choice id="h-chol-meds" label={T.Q.cholesterol_meds.label} options={{ yes: T.YES, no: T.NO }} value={a.cholesterol_meds} onChange={(v) => set("cholesterol_meds", v)} />
                <Choice id="h-diab" label={T.Q.diabetes.label} options={{ yes: T.YES, no: T.NO }} value={a.diabetes} onChange={(v) => set("diabetes", v)} />
                <NumberField id="h-fbg" label={T.Q.fasting_glucose.label} value={a.fasting_glucose} min={BOUNDS.fastingGlucose.min} max={BOUNDS.fastingGlucose.max} onChange={(v) => set("fasting_glucose", v)} />
                <NumberField id="h-a1c" label={T.Q.a1c.label} value={a.a1c} step={0.1} min={BOUNDS.a1c.min} max={BOUNDS.a1c.max} onChange={(v) => set("a1c", v)} />
                <Readout>
                  {c.labs.status === "ok" ? (
                    <>
                      {c.labs.nonHdl !== null && <p className="font-medium text-white">{T.nonHdlLine(c.labs.nonHdl)}</p>}
                      {c.labs.nonHdl !== null && c.labs.onCholesterolMedication && <p>{T.LIPIDS_ON_MEDS}</p>}
                      {c.labs.glucose && <p>{T.GLUCOSE_NAMES[c.labs.glucose]}</p>}
                    </>
                  ) : (
                    <p>{T.LABS_ADD}</p>
                  )}
                </Readout>
              </>
            )}
          </Group>

          <Group title={T.GROUPS.summary}>
            <p className="text-xs text-surface-400">{T.SUMMARY_SOURCE}</p>
            {summary.counted === 0 ? (
              <p className="text-sm text-surface-300">{T.SUMMARY_EMPTY}</p>
            ) : (
              <>
                <p className="text-sm text-white">
                  <strong>{T.summaryCountLine(summary.counted, summary.of)}</strong> · {T.summaryAverageLine(summary.average!, summary.counted)}
                </p>
                <ul className="grid gap-1 text-sm text-surface-300 sm:grid-cols-2">
                  {summary.measures.map((m) => (
                    <li key={m.measure}>
                      <span className="text-surface-100">{T.MEASURE_NAMES[m.measure]}:</span> {m.points !== null ? T.pointsLine(m.points) : T.measureReasonText(m.measure, m.reason!)}
                    </li>
                  ))}
                </ul>
              </>
            )}
            <p className="text-xs text-surface-400">{T.SUMMARY_NOT_COMPARED}</p>
          </Group>

          <Group title={T.GROUPS.nutrition} empty={none(...Object.values(a.nutrition))}>
            <p className="text-sm text-surface-300">{T.NUTRITION_LEAD}</p>
            {NUTRITION_QUESTIONS.map((q) => (
              <div key={q} className="space-y-1">
                <Choice
                  id={`h-n-${q}`}
                  label={T.NUTRITION_QUESTION_COPY[q].label}
                  options={T.NUTRITION_QUESTION_COPY[q].options}
                  order={NUTRITION_OPTIONS[q] as readonly string[]}
                  value={a.nutrition[q] as string | null}
                  onChange={(v) => setNutrition(q, v)}
                  dontKnow={T.PREFER_NOT}
                />
                {a.nutrition[q] !== null && a.nutrition[q] !== UNKNOWN && <p className="text-xs text-surface-400">{T.NUTRITION_NOTES[q]}</p>}
              </div>
            ))}
            <aside aria-labelledby="h-reds" className="rounded-lg border border-surface-600 bg-surface-800/60 p-3 text-sm text-surface-200">
              <h4 id="h-reds" className="font-semibold text-white">
                {T.REDS_TITLE}
              </h4>
              <p className="mt-1">{T.REDS_TEXT}</p>
              <ul className="mt-2 space-y-1">
                {SUPPORT_LINKS.map((l) => (
                  <li key={l.key}>
                    <a href={l.url} target="_blank" rel="noopener noreferrer" className="text-accent-400 underline hover:text-accent-300">
                      {T.SUPPORT_LINK_TEXT[l.key]}
                    </a>
                  </li>
                ))}
              </ul>
              <p className="mt-2">{T.REDS_EMERGENCY}</p>
            </aside>
          </Group>

          {card && hasAnswers(a) && (
            <div className="space-y-3 rounded-2xl border border-accent-500/40 bg-accent-500/5 p-4 print:hidden" data-testid="health-consent">
              {healthCardNeeded(health.consent) ? (
                <>
                  <p className="text-xs font-medium uppercase tracking-wide text-amber-200">{C.draft}</p>
                  <h3 className="text-lg font-bold text-white">{C.title}</h3>
                  <ul className="space-y-1.5 text-sm text-surface-200">
                    <li>{C.kept}</li>
                    <li>{C.why}</li>
                    <li>{C.notKept}</li>
                    <li>{C.delete}</li>
                  </ul>
                  {/* Two equal choices, neither pre-selected (D-167). */}
                  <div className="grid gap-3 sm:grid-cols-2" role="group" aria-label={C.title}>
                    <button type="button" className="btn-secondary" onClick={() => void answerCard("yes")}>
                      {C.yes}
                    </button>
                    <button type="button" className="btn-secondary" onClick={() => void answerCard("no")}>
                      {C.no}
                    </button>
                  </div>
                </>
              ) : health.consent.save === "yes" ? (
                <>
                  <p className="text-sm text-surface-200">{C.savedYes}</p>
                  <label className="flex items-start gap-2 text-sm text-surface-200">
                    <input
                      type="checkbox"
                      className="mt-1"
                      checked={health.consent.model_opt_in}
                      onChange={(e) => {
                        updateHealth((h) => ({ ...h, consent: setModelOptIn(h.consent, e.target.checked) }));
                        bump();
                      }}
                    />
                    <span>
                      {C.optInLabel} <span className="text-surface-400">{C.optInNote}</span>
                    </span>
                  </label>
                  <button type="button" className="text-sm font-medium text-surface-400 hover:text-red-300" onClick={() => void withdraw()}>
                    {C.withdraw}
                  </button>
                </>
              ) : (
                <p className="flex flex-wrap gap-x-2 text-sm text-surface-300">
                  <span>{C.savedNo}</span>
                  <button type="button" className="font-medium text-accent-400 hover:text-accent-300" onClick={() => void answerCard("yes")}>
                    {C.changeYes}
                  </button>
                </p>
              )}
            </div>
          )}
          {status && (
            <p className="text-sm text-surface-300 print:hidden" aria-live="polite" data-testid="health-status">
              {status}
            </p>
          )}

          <p className="text-xs text-surface-400">
            {T.NOT_ADVICE} {T.NEVER_CHANGES_FITNESS}
          </p>
          <div className="flex flex-wrap gap-3">
            <button type="button" className="text-sm font-medium text-surface-400 hover:text-surface-200" onClick={() => updateHealth((h) => ({ ...h, opened: false }))}>
              {T.HIDE_BUTTON}
            </button>
            <button type="button" className="text-sm font-medium text-surface-400 hover:text-red-300" onClick={() => void clear()}>
              {T.CLEAR_BUTTON}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

function BpFields({ value, onChange }: { value: HealthAnswers["bp"]; onChange: (v: HealthAnswers["bp"]) => void }) {
  const [sys, setSys] = useState(value && value !== UNKNOWN ? String(value.systolic) : "");
  const [dia, setDia] = useState(value && value !== UNKNOWN ? String(value.diastolic) : "");
  useEffect(() => {
    if (value === null) {
      setSys("");
      setDia("");
    }
  }, [value]);
  const commit = (s: string, d: string) => {
    setSys(s);
    setDia(d);
    const sn = Number(s);
    const dn = Number(d);
    const ok = s !== "" && d !== "" && Number.isInteger(sn) && Number.isInteger(dn) && sn >= BOUNDS.systolic.min && sn <= BOUNDS.systolic.max && dn >= BOUNDS.diastolic.min && dn <= BOUNDS.diastolic.max && dn < sn;
    onChange(ok ? { systolic: sn, diastolic: dn } : null);
  };
  // With "I don't know", only that choice prints (Save as PDF).
  const blank = value === UNKNOWN ? "print:hidden" : "";
  return (
    <div className="flex flex-wrap items-end gap-2">
      <label className={`text-xs text-surface-400 ${blank}`}>
        {T.Q.bp.systolic}
        <input type="number" inputMode="numeric" disabled={value === UNKNOWN} value={value === UNKNOWN ? "" : sys} onChange={(e) => commit(e.target.value, dia)} className={`${inputClass} mt-1 block w-24`} />
      </label>
      <span className={`pb-2 text-surface-400 ${blank}`}>/</span>
      <label className={`text-xs text-surface-400 ${blank}`}>
        {T.Q.bp.diastolic}
        <input type="number" inputMode="numeric" disabled={value === UNKNOWN} value={value === UNKNOWN ? "" : dia} onChange={(e) => commit(sys, e.target.value)} className={`${inputClass} mt-1 block w-24`} />
      </label>
      <button type="button" aria-pressed={value === UNKNOWN} className={chip(value === UNKNOWN)} onClick={() => onChange(value === UNKNOWN ? null : UNKNOWN)}>
        {T.DONT_KNOW}
      </button>
    </div>
  );
}
