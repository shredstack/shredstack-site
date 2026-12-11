"use client";

/**
 * Manual entry, "Enter or edit your numbers" (product.md "Manual entry", D-058): the questionnaire's future
 * "edit all answers" table, on the shared ft.selfReport.v1 store. Entries save to this device as you go;
 * the server gets them only after "See my results" and a yes on the consent card (D-055).
 *
 * Views: the edit table (default; `#movement-<slug>` scrolls to a movement's picker) and the results
 * (`?view=results`), which combine these entries with an imported profile, if there is one.
 */
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  AGE_GROUPS,
} from "@/lib/fitness-test/config";
import {
  SCORE_HINT,
  benchmarkOptions,
  canSave,
  emptySelfReport,
  emptySourceBody,
  ladderMovements,
  ladderOptions,
  liftOptions,
  mergeAbout,
  monthIssue,
  monthOfMs,
  scoreReadable,
  type About,
  type SelfReport,
  type SelfReportLevel,
} from "@/lib/fitness-profile/athlete";
import { bundledLibrary } from "@/lib/fitness-profile/bundled-library";
import { loadSelfReport, newUuid, saveRemote, saveSelfReport, useAthlete } from "../athlete-client";
import { AccountPanel } from "../Account";
import { ProfileResults } from "../import/ProfileResults";
import { loadImport, type StoredImport } from "../import/storage";
import { NumberField, Segmented, SelectField, TimeField, inputClass, labelClass } from "../ui";

const panel = "rounded-2xl border border-surface-700 bg-surface-800/60 p-5 md:p-6";
const shortId = () => newUuid().slice(0, 8);

function MonthField({ label, value, onChange, max }: { label: string; value: string; onChange: (v: string) => void; max: string }) {
  const id = `month-${label.replace(/\W+/g, "-").toLowerCase()}`;
  return (
    <div>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <input id={id} type="month" min="2000-01" max={max} value={value} onChange={(e) => onChange(e.target.value)} placeholder="2026-11" className={`${inputClass} mt-1`} />
    </div>
  );
}

function Errors({ list }: { list: string[] }) {
  if (!list.length) return null;
  return (
    <ul role="alert" className="mt-3 space-y-1 rounded-lg border border-amber-400/40 bg-amber-400/10 p-3 text-sm text-amber-100">
      {list.map((e) => (
        <li key={e}>{e}</li>
      ))}
    </ul>
  );
}

function AboutSection({ about, onChange }: { about: About; onChange: (patch: Partial<About>) => void }) {
  const [bw, setBw] = useState(about.bodyweight === null ? "" : String(about.bodyweight));
  return (
    <section aria-labelledby="mf-about" className={panel}>
      <h2 id="mf-about" className="text-xl font-bold text-white">
        About you
      </h2>
      <p className="mt-1 text-sm text-surface-300">Shared with your imported profile and the test week: one set of answers.</p>
      <div className="mt-4 grid gap-4 md:grid-cols-3">
        <Segmented
          label="Compare me with"
          value={about.sex ?? undefined}
          options={[
            { value: "female", label: "Women" },
            { value: "male", label: "Men" },
          ]}
          onChange={(sex) => onChange({ sex })}
        />
        <SelectField
          label="Age group (optional)"
          value={about.age_group ?? ""}
          options={[{ value: "", label: "Choose…" }, ...AGE_GROUPS.map((g) => ({ value: g.key as string, label: g.label }))]}
          onChange={(v) => onChange({ age_group: (v || null) as About["age_group"] })}
          hint="Used to compare you with your age group."
        />
        <div>
          <NumberField
            label="Bodyweight"
            value={bw}
            onChange={(v) => {
              setBw(v);
              const n = Number(v);
              onChange({ bodyweight: v.trim() && Number.isFinite(n) && n > 0 ? n : null });
            }}
            suffix={about.units}
            decimal
            required={false}
            hint="For strength-to-bodyweight ratios and size-matched comparisons."
          />
          <div className="mt-2 flex gap-2 text-sm" role="group" aria-label="Units">
            {(["lb", "kg"] as const).map((u) => (
              <button key={u} type="button" aria-pressed={about.units === u} onClick={() => onChange({ units: u })} className={`rounded-md border px-3 py-1 ${about.units === u ? "border-accent-400 text-white" : "border-surface-600 text-surface-300"}`}>
                {u}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function LiftsSection({ sr, units, onChange, nowMs }: { sr: SelfReport; units: "lb" | "kg"; onChange: (s: SelfReport) => void; nowMs: number }) {
  const lib = useMemo(() => bundledLibrary(), []);
  const options = useMemo(() => liftOptions(lib), [lib]);
  const [lift, setLift] = useState("");
  const [reps, setReps] = useState<"1" | "3" | "5" | undefined>(undefined);
  const [load, setLoad] = useState("");
  const [month, setMonth] = useState(monthOfMs(nowMs));
  const [maxEffort, setMaxEffort] = useState<"yes" | "no" | undefined>(undefined);
  const [errors, setErrors] = useState<string[]>([]);
  const add = () => {
    const e: string[] = [];
    const n = Number(load);
    if (!lift) e.push("Pick a lift.");
    if (!reps) e.push("Pick 1, 3 or 5 reps.");
    if (!load.trim() || !Number.isFinite(n) || n <= 0) e.push(`Add the load in ${units}.`);
    const m = monthIssue(month, nowMs);
    if (m) e.push(m);
    if (!maxEffort) e.push("Say whether it was a max effort.");
    setErrors(e);
    if (e.length) return;
    onChange({ ...sr, lifts: [...sr.lifts, { id: shortId(), lift, reps: Number(reps) as 1 | 3 | 5, load: n, unit: units, month, max_effort: maxEffort === "yes" }] });
    setLoad("");
  };
  const name = (slug: string) => options.find((o) => o.slug === slug)?.name ?? slug;
  const chosen = options.find((o) => o.slug === lift);
  return (
    <section aria-labelledby="mf-lifts" className={panel}>
      <h2 id="mf-lifts" className="text-xl font-bold text-white">
        Lifts
      </h2>
      <p className="mt-1 text-sm text-surface-300">
        Your best recent set. Lifts marked ◆ are compared with a population; the others show as your history. Snatch and clean &amp; jerk compare from singles only.
      </p>
      {sr.lifts.length > 0 && (
        <ul className="mt-3 divide-y divide-surface-700 rounded-lg border border-surface-700">
          {sr.lifts.map((l) => (
            <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm text-surface-200">
              <span>
                <strong className="text-white">{name(l.lift)}</strong> · {l.reps} × {l.load} {l.unit} · {l.month}
                {!l.max_effort && <span className="text-surface-400"> · not a max effort</span>}
              </span>
              <button type="button" className="text-surface-400 hover:text-red-300" onClick={() => onChange({ ...sr, lifts: sr.lifts.filter((x) => x.id !== l.id) })}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <SelectField
          label="Lift"
          value={lift}
          options={[{ value: "", label: "Choose…" }, ...options.map((o) => ({ value: o.slug, label: `${o.name}${o.population ? " ◆" : ""}` }))]}
          onChange={setLift}
          hint={chosen?.singlesOnly ? "Compared from a single (1 rep) only." : undefined}
        />
        <Segmented label="Reps" value={reps} options={[{ value: "1", label: "1" }, { value: "3", label: "3" }, { value: "5", label: "5" }]} onChange={setReps} />
        <NumberField label="Load" value={load} onChange={setLoad} suffix={units} decimal />
        <MonthField label="Lift month" value={month} onChange={setMonth} max={monthOfMs(nowMs)} />
        <Segmented label="Was this a max effort?" value={maxEffort} options={[{ value: "yes", label: "Yes" }, { value: "no", label: "No" }]} onChange={setMaxEffort} />
      </div>
      <Errors list={errors} />
      <button type="button" className="btn-secondary mt-4" onClick={add}>
        Add lift
      </button>
    </section>
  );
}

function BenchmarksSection({ sr, onChange, nowMs }: { sr: SelfReport; onChange: (s: SelfReport) => void; nowMs: number }) {
  const lib = useMemo(() => bundledLibrary(), []);
  const options = useMemo(() => benchmarkOptions(lib), [lib]);
  const [slug, setSlug] = useState("");
  const [division, setDivision] = useState<"rx" | "scaled" | undefined>(undefined);
  const [score, setScore] = useState("");
  const [min, setMin] = useState("");
  const [sec, setSec] = useState("");
  const [month, setMonth] = useState(monthOfMs(nowMs));
  const [errors, setErrors] = useState<string[]>([]);
  const chosen = options.find((o) => o.slug === slug);
  const add = () => {
    const typed = chosen?.scoreType === "time" ? (min || sec ? `${Number(min || 0)}:${String(Number(sec || 0)).padStart(2, "0")}` : "") : score.trim();
    const e: string[] = [];
    if (!chosen) e.push("Pick a benchmark.");
    if (!division) e.push("Pick Rx or Scaled.");
    if (chosen && !scoreReadable(chosen.scoreType, typed)) e.push(`Add your score. ${SCORE_HINT[chosen.scoreType] ?? ""}`.trim());
    if (chosen?.scoreType === "time" && Number(sec) > 59) e.push("Seconds go up to 59.");
    const m = monthIssue(month, nowMs);
    if (m) e.push(m);
    setErrors(e);
    if (e.length || !chosen || !division) return;
    onChange({ ...sr, benchmarks: [...sr.benchmarks, { id: shortId(), slug: chosen.slug, division, score: typed, month }] });
    setScore("");
    setMin("");
    setSec("");
  };
  const name = (s: string) => options.find((o) => o.slug === s)?.name ?? s;
  return (
    <section aria-labelledby="mf-benchmarks" className={panel}>
      <h2 id="mf-benchmarks" className="text-xl font-bold text-white">
        Benchmarks
      </h2>
      <p className="mt-1 text-sm text-surface-300">
        Only Rx results of the workout as written get a percentile. Scaled results are kept as history. Benchmarks marked ◆ are compared with a population.
      </p>
      {sr.benchmarks.length > 0 && (
        <ul className="mt-3 divide-y divide-surface-700 rounded-lg border border-surface-700">
          {sr.benchmarks.map((b) => (
            <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm text-surface-200">
              <span>
                <strong className="text-white">{name(b.slug)}</strong> · {b.division === "rx" ? "Rx" : "Scaled"} · {b.score} · {b.month}
              </span>
              <button type="button" className="text-surface-400 hover:text-red-300" onClick={() => onChange({ ...sr, benchmarks: sr.benchmarks.filter((x) => x.id !== b.id) })}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <SelectField
          label="Benchmark"
          value={slug}
          options={[{ value: "", label: "Choose…" }, ...options.map((o) => ({ value: o.slug, label: `${o.name}${o.population ? " ◆" : ""}` }))]}
          onChange={setSlug}
        />
        <Segmented label="Division" value={division} options={[{ value: "rx", label: "Rx" }, { value: "scaled", label: "Scaled" }]} onChange={setDivision} />
        {chosen?.scoreType === "time" ? (
          <TimeField label="Time" min={min} sec={sec} onChange={(m, s) => { setMin(m); setSec(s); }} />
        ) : (
          <div>
            <label htmlFor="mf-score" className={labelClass}>
              Score
            </label>
            <input id="mf-score" type="text" inputMode={chosen?.scoreType === "rounds_reps" ? "text" : "numeric"} value={score} onChange={(e) => setScore(e.target.value)} placeholder={chosen ? SCORE_HINT[chosen.scoreType] : "Pick a benchmark first"} className={`${inputClass} mt-1`} />
          </div>
        )}
        <MonthField label="Benchmark month" value={month} onChange={setMonth} max={monthOfMs(nowMs)} />
      </div>
      <Errors list={errors} />
      <button type="button" className="btn-secondary mt-4" onClick={add}>
        Add benchmark
      </button>
    </section>
  );
}

function MovementsSection({ sr, onChange, nowMs }: { sr: SelfReport; onChange: (s: SelfReport) => void; nowMs: number }) {
  const lib = useMemo(() => bundledLibrary(), []);
  const movements = useMemo(() => ladderMovements(lib), [lib]);
  const setLevel = (slug: string, level: SelfReportLevel | null) =>
    onChange({ ...sr, levels: [...sr.levels.filter((l) => l.slug !== slug), ...(level ? [level] : [])] });
  return (
    <section aria-labelledby="mf-movements" className={panel}>
      <h2 id="mf-movements" className="text-xl font-bold text-white">
        Movements
      </h2>
      <p className="mt-1 text-sm text-surface-300">
        Where are you today on each movement&apos;s scaling ladder? Leave anything you&apos;re unsure of at &ldquo;I don&apos;t know&rdquo;: it simply isn&apos;t counted. Your imported history wins over
        what you pick here; these fill the gaps.
      </p>
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        {movements.map((m) => {
          const steps = ladderOptions(lib, m.slug);
          const current = sr.levels.find((l) => l.slug === m.slug) ?? null;
          const isRx = current ? steps.find((s) => s.id === current.step_id)?.isRx ?? false : false;
          return (
            <div key={m.slug} id={`movement-${m.slug}`} className="scroll-mt-24 rounded-xl border border-surface-700 bg-surface-900/40 p-3 target:border-accent-400">
              <label htmlFor={`mf-level-${m.slug}`} className="font-semibold text-white">
                {m.name}
              </label>
              <select
                id={`mf-level-${m.slug}`}
                value={current?.step_id ?? ""}
                onChange={(e) => setLevel(m.slug, e.target.value ? { slug: m.slug, step_id: e.target.value, rx_frequency: null, month: monthOfMs(nowMs) } : null)}
                className={`${inputClass} mt-1 py-2 text-base`}
              >
                <option value="">I don&apos;t know</option>
                {steps.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.isRx ? `◎ ${s.name} (RX)` : s.name}
                  </option>
                ))}
              </select>
              {current && isRx && (
                <div className="mt-2">
                  <Segmented
                    label="How often do you do it as written?"
                    value={current.rx_frequency ?? undefined}
                    options={[
                      { value: "sometimes", label: "Sometimes" },
                      { value: "most", label: "Most of the time" },
                    ]}
                    onChange={(v) => setLevel(m.slug, { ...current, rx_frequency: v })}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function ManualEntry() {
  const router = useRouter();
  const params = useSearchParams();
  const view = params.get("view") === "results" ? "results" : "edit";
  const lib = useMemo(() => bundledLibrary(), []);
  const [athlete, updateAthlete] = useAthlete();
  const [sr, setSr] = useState<SelfReport | null>(null);
  const [imported, setImported] = useState<StoredImport | null>(null);
  const [saveRequest, setSaveRequest] = useState(0);
  const [note, setNote] = useState<string | null>(null);
  const nowMs = useMemo(() => Date.now(), []);

  useEffect(() => {
    setSr(loadSelfReport() ?? emptySelfReport(new Date().toISOString()));
    setImported(loadImport());
  }, []);

  // A deep link (#movement-<slug>) from a results card: scroll to that movement's picker once it renders.
  useEffect(() => {
    if (view !== "edit" || !sr) return;
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (id) document.getElementById(id)?.scrollIntoView({ block: "center" });
  }, [view, sr]);

  if (!athlete || !sr) return <div className="h-64 animate-pulse rounded-2xl border border-surface-700 bg-surface-800/40" aria-label="Loading your entries" />;

  const change = (next: SelfReport) => {
    setSr(next);
    saveSelfReport(next);
  };
  const empty = sr.lifts.length === 0 && sr.benchmarks.length === 0 && sr.levels.length === 0;

  if (view === "results") {
    if (empty && !imported) {
      return (
        <div className={panel}>
          <p className="text-surface-200">Nothing to show yet. Add a lift, a benchmark or a movement level first.</p>
          <Link href="/tools/fitness-test/manual" className="btn-primary mt-4 inline-block">
            Add entries
          </Link>
        </div>
      );
    }
    return (
      <div className="space-y-4">
        <p className="text-sm text-surface-300">
          <Link href="/tools/fitness-test/manual" className="font-medium text-accent-400 hover:text-accent-300">
            ← Back to your entries
          </Link>
        </p>
        <ProfileResults athlete={athlete} updateAthlete={updateAthlete} imported={imported} selfReport={sr} saveRequest={saveRequest} onSaveHandled={() => setSaveRequest(0)} ownSource="manual" saveNote={note} gapFillHref={imported ? "/tools/fitness-test/questions?mode=gaps" : undefined} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {note && (
        <p className="text-sm text-surface-300" aria-live="polite">
          {note}
        </p>
      )}
      <AboutSection about={athlete.about} onChange={(patch) => updateAthlete((a) => ({ ...a, about: mergeAbout(a.about, patch) }))} />
      <LiftsSection sr={sr} units={athlete.about.units} onChange={change} nowMs={nowMs} />
      <BenchmarksSection sr={sr} onChange={change} nowMs={nowMs} />
      <MovementsSection sr={sr} onChange={change} nowMs={nowMs} />
      <div className="flex flex-wrap items-center gap-4">
        <button
          type="button"
          className="btn-primary"
          onClick={() => {
            setSaveRequest((n) => n + 1);
            router.push("/tools/fitness-test/manual?view=results");
            window.scrollTo({ top: 0 });
          }}
        >
          See my results
        </button>
        {!empty && (
          <button
            type="button"
            className="text-sm font-medium text-surface-400 hover:text-red-300"
            onClick={async () => {
              if (!window.confirm("Clear all your entries from this device (and their saved copy, if saving is on)?")) return;
              const cleared = emptySelfReport(new Date().toISOString());
              change(cleared);
              if (canSave(athlete.consent, athlete.about)) await saveRemote(athlete, [emptySourceBody(athlete, "manual", lib)]);
              setNote("Cleared your entries.");
            }}
          >
            Clear all entries
          </button>
        )}
      </div>
      <p className="text-xs text-surface-400">Your entries stay on this device. Nothing is sent anywhere unless you say yes to saving on the results.</p>
      {/* Sign in to save to an account, or get a saved profile on a new device (D-119, D-120). */}
      <AccountPanel athlete={athlete} updateAthlete={updateAthlete} onTurnOn={() => router.push("/tools/fitness-test/manual?view=results")} />
    </div>
  );
}
