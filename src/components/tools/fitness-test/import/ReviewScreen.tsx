"use client";

import { useId, useState } from "react";
import { AGE_GROUPS } from "@/lib/fitness-test/config";
import { shortDate, type ReviewItem, type ReviewModel, type StepOption } from "@/lib/fitness-profile/review";
import { EXCLUDE, INCLUDE, type AthleteAnswers, type Overrides } from "@/lib/fitness-profile/score";
import { Checkbox, NumberField, Segmented, SelectField, inputClass, labelClass } from "../ui";

const DIVISION: Record<string, string> = { rx: "Rx", scaled: "Scaled", foundations: "Foundations" };

function Card({ title, count, children, tone = "default" }: { title: string; count?: number; children: React.ReactNode; tone?: "default" | "warn" }) {
  return (
    <section className={`rounded-xl border p-4 md:p-5 ${tone === "warn" ? "border-amber-400/30 bg-amber-400/5" : "border-surface-700 bg-surface-800/60"}`}>
      <h3 className="text-lg font-semibold text-white">
        {title}
        {count !== undefined && <span className="ml-2 text-surface-400">({count})</span>}
      </h3>
      <div className="mt-3">{children}</div>
    </section>
  );
}

function StepPicker({ item, options, value, onChange }: { item: ReviewItem; options: StepOption[]; value: string | undefined; onChange: (v: string | undefined) => void }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="sr-only">
        What did you do for {item.movementName} on {shortDate(item.date)}?
      </label>
      <select id={id} value={value ?? ""} onChange={(e) => onChange(e.target.value || undefined)} className={`${inputClass} py-2 text-base`}>
        <option value="">Leave it out</option>
        {item.guess && <option value={INCLUDE}>Use the export&apos;s guess: {item.guess.name}</option>}
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
            {o.isRx ? " (RX)" : ""}
          </option>
        ))}
      </select>
    </div>
  );
}

function ItemHeader({ item }: { item: ReviewItem }) {
  return (
    <>
      <p className="text-sm text-surface-200">
        <span className="font-semibold text-white">{shortDate(item.date)}</span> · {DIVISION[item.division]}
        {item.excerpt && <span className="text-surface-400"> · {item.excerpt}</span>}
      </p>
      <p className="mt-0.5 text-xs text-surface-400">{item.evidence}</p>
    </>
  );
}

export interface ReviewAnswers {
  overrides: Overrides;
  athlete: AthleteAnswers;
  contribute: boolean;
}

export function ReviewScreen({
  model,
  initial,
  onSubmit,
  envelopeNote,
}: {
  model: ReviewModel;
  initial: ReviewAnswers;
  onSubmit: (answers: ReviewAnswers) => void;
  envelopeNote?: string | null;
}) {
  const [overrides, setOverrides] = useState<Overrides>(initial.overrides);
  const [athlete, setAthlete] = useState<AthleteAnswers>(initial.athlete);
  const [bw, setBw] = useState(initial.athlete.bodyweight ? String(initial.athlete.bodyweight) : "");
  const [contribute, setContribute] = useState(initial.contribute);
  const [errors, setErrors] = useState<string[]>([]);

  const set = (id: string, v: string | undefined) =>
    setOverrides((o) => {
      const next = { ...o };
      if (v === undefined) delete next[id];
      else next[id] = v;
      return next;
    });

  const submit = () => {
    const problems: string[] = [];
    if (!athlete.sex) problems.push("Choose women's or men's RX loads (needed to compare your loads with RX).");
    if (contribute && !athlete.age_group) problems.push("Choose your age group to share with the community, or turn sharing off.");
    const bodyweight = bw.trim() ? Number(bw) : null;
    if (bodyweight !== null && (!Number.isFinite(bodyweight) || bodyweight < 50 || bodyweight > (athlete.units === "kg" ? 230 : 500)))
      problems.push(`Check your bodyweight (${athlete.units}).`);
    setErrors(problems);
    if (problems.length) return;
    onSubmit({ overrides, athlete: { ...athlete, bodyweight }, contribute });
  };

  const c = model.chips;
  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-surface-700 bg-surface-800/60 p-5 md:p-6">
        <h2 className="text-2xl font-bold text-white">Here&apos;s what we found</h2>
        <ul className="mt-3 flex flex-wrap gap-2 text-sm" aria-label="Summary of your file">
          {[`${c.lifts} lifts`, `${c.benchmarks} benchmarks`, `${c.movements} movements`, `${c.open} Open workouts`, c.window].map((chip) => (
            <li key={chip} className="rounded-full border border-surface-600 bg-surface-900/60 px-3 py-1 text-surface-200">
              {chip}
            </li>
          ))}
        </ul>
        {envelopeNote && <p className="mt-3 text-sm text-amber-200">{envelopeNote}</p>}
        {model.libraryMismatch && (
          <p className="mt-3 text-sm text-amber-200">
            Your file was made with movement library {model.libraryMismatch.file}; this page uses {model.libraryMismatch.current}. Anything that doesn&apos;t match is listed under
            &ldquo;Couldn&apos;t use&rdquo;.
          </p>
        )}
      </div>

      <Card title="About you">
        <div className="grid gap-4 md:grid-cols-3">
          <Segmented
            label={model.athlete.sex ? "RX loads" : "RX loads (needed)"}
            value={athlete.sex ?? undefined}
            options={[
              { value: "female", label: "Women's" },
              { value: "male", label: "Men's" },
            ]}
            onChange={(sex) => setAthlete((a) => ({ ...a, sex }))}
          />
          <SelectField
            label={contribute ? "Age group (needed to share)" : "Age group (optional)"}
            value={athlete.age_group ?? ""}
            options={[{ value: "", label: "Choose…" }, ...AGE_GROUPS.map((g) => ({ value: g.key as string, label: g.label }))]}
            onChange={(v) => setAthlete((a) => ({ ...a, age_group: v || null }))}
            hint="Used to compare you with your age group."
          />
          <NumberField label="Bodyweight" value={bw} onChange={setBw} suffix={athlete.units} decimal required={false} hint="For strength-to-bodyweight ratios and size-matched comparisons." />
        </div>
      </Card>

      {model.needsEyesCount > 0 && (
        <Card title="Needs your eyes" count={model.needsEyesCount} tone="warn">
          <p className="mb-4 text-sm text-surface-300">
            The export couldn&apos;t tell which version you did for these. Pick one, or leave it out (anything left out simply doesn&apos;t count; it never counts against you).
          </p>
          <div className="space-y-6">
            {model.needsEyes.map((g) => (
              <GroupBlock key={g.movement} group={g} overrides={overrides} set={set} />
            ))}
          </div>
        </Card>
      )}

      {model.leftOut.length > 0 && (
        <Card title="Left out for safety" count={model.leftOut.length}>
          <p className="mb-3 text-sm text-surface-300">Your notes mentioned pain on these days, so they don&apos;t count toward your level unless you say so.</p>
          <ul className="space-y-3">
            {model.leftOut.map((item) => (
              <li key={item.exposureId} className="rounded-lg border border-surface-700 bg-surface-900/40 p-3">
                <p className="text-sm font-medium text-surface-100">{item.movementName}</p>
                <ItemHeader item={item} />
                <div className="mt-2">
                  <Checkbox checked={overrides[item.exposureId] === INCLUDE} onChange={(v) => set(item.exposureId, v ? INCLUDE : undefined)}>
                    Count it anyway{item.guess ? ` (as ${item.guess.name})` : ""}
                  </Checkbox>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card title="From the export">
        <ul className="space-y-2 text-sm text-surface-300">
          <li>
            {model.fromExport.scoresTotal} scores in the window
            {model.fromExport.missingDescriptions > 0 && `; ${model.fromExport.missingDescriptions} had no workout description, so they couldn't be read`}.
          </li>
          {model.fromExport.insufficient.length > 0 && <li>Not enough evidence yet: {model.fromExport.insufficient.map((m) => m.name).join(", ")}.</li>}
          {model.fromExport.other.length > 0 && (
            <li>Not in our library yet: {model.fromExport.other.map((o) => `${o.name} (${o.exposures})`).join(", ")}.</li>
          )}
          {model.fromExport.warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      </Card>

      {model.couldntUse.length > 0 && (
        <Card title="Couldn't use" count={model.couldntUse.length}>
          <ul className="space-y-1 text-sm text-surface-300">
            {model.couldntUse.map((u) => (
              <li key={u.path}>
                <code className="text-surface-100">{u.ref}</code>: {u.reason}.
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card title="Open history">
        {model.open.length ? (
          <>
            <p className="text-sm text-surface-300">
              We found {model.open.length} Open workout{model.open.length === 1 ? "" : "s"}.
            </p>
            <ul className="mt-2 space-y-1 text-sm text-surface-200">
              {model.open.map((o) => (
                <li key={`${o.open_id}-${o.date}`}>
                  <span className="font-semibold text-white">{o.open_id}</span> · {DIVISION[o.division]} · {o.score}
                  {o.total_reps !== null && o.score !== String(o.total_reps) && ` · ${o.total_reps} reps`}
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="text-sm text-surface-300">No Open workouts in your file.</p>
        )}
      </Card>

      <Card title="Community sharing">
        <Checkbox checked={contribute} onChange={setContribute}>
          <strong className="text-white">Add my anonymized data points to the community data.</strong>{" "}
          <span className="text-surface-300">
            Off unless you turn it on. Stored: sex, age group, a 10 lb (5 kg) bodyweight band if you gave one, and derived numbers only: each movement&apos;s level, your load
            level on lifts in workouts, estimated maxes, benchmark and Open scores, each with a month. Never your notes, workout details, exact dates or file. Delete it any
            time.
          </span>
        </Checkbox>
      </Card>

      {errors.length > 0 && (
        <ul role="alert" className="space-y-1 rounded-lg border border-red-400/40 bg-red-500/10 p-3 text-sm text-red-200">
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
      <button type="button" onClick={submit} className="btn-primary">
        See my profile
      </button>
      <p className="text-xs text-surface-400">Nothing is sent anywhere until you press this, and only if community sharing is on.</p>
    </div>
  );
}

function GroupBlock({ group, overrides, set }: { group: ReviewModel["needsEyes"][number]; overrides: Overrides; set: (id: string, v: string | undefined) => void }) {
  const [bulk, setBulk] = useState<Record<string, string>>({});
  return (
    <div>
      <h4 className="font-semibold text-surface-100">{group.name}</h4>
      {group.similar.map((s) => (
        <div key={s.division} className="mt-2 flex flex-col gap-2 rounded-lg border border-dashed border-surface-600 p-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label className={labelClass} htmlFor={`bulk-${group.movement}-${s.division}`}>
              Apply to all {s.exposureIds.length} {DIVISION[s.division]} results
            </label>
            <select
              id={`bulk-${group.movement}-${s.division}`}
              value={bulk[s.division] ?? ""}
              onChange={(e) => setBulk((b) => ({ ...b, [s.division]: e.target.value }))}
              className={`${inputClass} mt-1 py-2 text-base`}
            >
              <option value="">Choose…</option>
              <option value={EXCLUDE}>Leave them all out</option>
              {group.options.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                  {o.isRx ? " (RX)" : ""}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            className="btn-secondary shrink-0"
            disabled={!bulk[s.division]}
            onClick={() => s.exposureIds.forEach((id) => set(id, bulk[s.division] === EXCLUDE ? undefined : bulk[s.division]))}
          >
            Apply
          </button>
        </div>
      ))}
      <ul className="mt-3 space-y-3">
        {group.items.map((item) => (
          <li key={item.exposureId} className="grid gap-2 rounded-lg border border-surface-700 bg-surface-900/40 p-3 md:grid-cols-[1fr_minmax(0,18rem)] md:items-center">
            <div>
              <ItemHeader item={item} />
            </div>
            <StepPicker item={item} options={group.options} value={overrides[item.exposureId]} onChange={(v) => set(item.exposureId, v)} />
          </li>
        ))}
      </ul>
    </div>
  );
}
