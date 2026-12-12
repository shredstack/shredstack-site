"use client";

/**
 * "Answer a few questions" (Phase Q; docs/how-fit-are-you/plans/questionnaire.md "UX", D-090). The adaptive
 * engine (src/lib/fitness-profile/questionnaire/) picks each question; answers go straight into the shared
 * stores (D-091), so manual entry shows them and every path's results include them. Nothing is sent until
 * "See my results" and a yes on the consent card, exactly as on the other paths (D-055).
 *
 * Views: the flow (default), the summary (`?view=summary`) and the results (`?view=results`).
 * `?mode=gaps` asks a few questions for the thin areas of an imported profile (D-097). `?open=tests` opens the
 * quick tests (Phase 5 PR C, D-202), from the results page's "Among everyone" section.
 */
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { QUESTIONNAIRE } from "@/data/questionnaire";
import { answersFromAbout, canSave, emptySelfReport, manualSourceBody, type SelfReport } from "@/lib/fitness-profile/athlete";
import { bundledLibrary } from "@/lib/fitness-profile/bundled-library";
import {
  DESKTOP_GROUP_ABOUT,
  DESKTOP_GROUP_OTHER,
  STATUS_TEXT,
  answerText,
  answeredElsewhere,
  applyDraft,
  baselineFromResult,
  clearQuestionnaire,
  closedModules,
  draftFrom,
  emptyFlow,
  finished,
  hasProgress,
  markNoAnswer,
  nextItems,
  progress,
  sharpen,
  stopRuleMet,
  visited,
  type AnswerState,
  type Draft,
  type EngineInput,
  type FlowState,
  type FlowStatus,
  type QuestionnaireItem,
} from "@/lib/fitness-profile/questionnaire";
import { score } from "@/lib/fitness-profile/score";
import { loadSelfReport, saveRemote, saveSelfReport, useAthlete } from "../athlete-client";
import { ProfileResults } from "../import/ProfileResults";
import { loadImport, todayIso, type StoredImport } from "../import/storage";
import { QuestionCard } from "./QuestionCard";
import { loadFlow, saveFlow } from "./storage";

const BASE = "/tools/fitness-test/questions";
const MANUAL = "/tools/fitness-test/manual";
const panel = "rounded-2xl border border-surface-700 bg-surface-800/60 p-5 md:p-6";
const tap = "min-h-11";

export const RESULTS_BANNER = "Based on your answers. Import your logs or do the test week to raise confidence.";

const itemById = (id: string) => QUESTIONNAIRE.items.find((i) => i.id === id);
const gateLabels: Record<string, string> = Object.fromEntries(
  QUESTIONNAIRE.items.filter((i) => i.requires).map((i) => [i.id, bundledLibrary().benchmarks.get(i.slug!)?.name ?? i.id])
);

function useDesktop(): boolean {
  const [desktop, setDesktop] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const update = () => setDesktop(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return desktop;
}

export function Questionnaire() {
  const router = useRouter();
  const params = useSearchParams();
  const view = params.get("view") === "results" ? "results" : params.get("view") === "summary" ? "summary" : "flow";
  const wantsGaps = params.get("mode") === "gaps";
  const wantsTests = params.get("open") === "tests";
  const lib = useMemo(() => bundledLibrary(), []);
  const asOf = useMemo(() => todayIso(), []);
  const nowMs = useMemo(() => Date.now(), []);
  const desktop = useDesktop();
  const [athlete, updateAthlete] = useAthlete();
  const [sr, setSr] = useState<SelfReport | null>(null);
  const [flow, setFlow] = useState<FlowState | null>(null);
  const [imported, setImported] = useState<StoredImport | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [backToSummary, setBackToSummary] = useState(false);
  const [resumed, setResumed] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  /** On a grouped screen (nothing is committed until Next, so its cards never change under the athlete), "I don't know" / "Never tried" / "Skip" are toggles applied on Next. */
  const [pending, setPending] = useState<Record<string, Exclude<FlowStatus, "answered">>>({});
  const [saveRequest, setSaveRequest] = useState(0);
  const topRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSr(loadSelfReport() ?? emptySelfReport(new Date().toISOString()));
    const f = loadFlow();
    const imp = loadImport();
    setImported(imp);
    // A new gap-filling session starts its own count of questions (D-097).
    if (wantsGaps && imp) {
      const fresh = { ...f, gap_asked: [], focus: [] };
      saveFlow(fresh);
      setFlow(fresh);
      setResumed(true);
    } else if (wantsTests) {
      // Straight to the quick tests: About you first if it's missing, then the readiness check (D-202).
      const opened = f.opened.includes("tests") ? f : { ...f, opened: [...f.opened, "tests" as const] };
      saveFlow(opened);
      setFlow(opened);
      setResumed(true);
    } else {
      setFlow(f);
      // "Pick up where you left off" is for answers from an earlier visit, never for this one's.
      if (!hasProgress(f)) setResumed(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per visit
  }, []);

  const mode: EngineInput["mode"] = wantsGaps && imported ? "gaps" : "core";
  const baseline = useMemo(() => {
    if (mode !== "gaps" || !imported || !athlete) return null;
    const result = score(imported.profile, imported.overrides, answersFromAbout(athlete.about), lib, asOf);
    return baselineFromResult(result, lib, asOf);
  }, [mode, imported, athlete, lib, asOf]);

  if (!athlete || !sr || !flow) return <div className="h-64 animate-pulse rounded-2xl border border-surface-700 bg-surface-800/40" aria-label="Loading your answers" />;

  const input: EngineInput = { config: QUESTIONNAIRE, lib, about: athlete.about, sr, flow, asOf, mode, baseline };
  const href = (v?: "summary" | "results") => {
    const q = new URLSearchParams();
    if (v) q.set("view", v);
    if (mode === "gaps") q.set("mode", "gaps");
    const s = q.toString();
    return s ? `${BASE}?${s}` : BASE;
  };
  const go = (v?: "summary" | "results") => {
    setErrors({});
    setPending({});
    router.push(href(v));
    window.scrollTo({ top: 0 });
  };
  const commit = (next: AnswerState) => {
    if (next.about !== athlete.about) updateAthlete((a) => ({ ...a, about: next.about }));
    if (next.sr !== sr) {
      setSr(next.sr);
      saveSelfReport(next.sr);
    }
    setFlow(next.flow);
    saveFlow(next.flow);
  };
  /** Clear the questionnaire's own answers (manual entries and About you stay); with saving on, the saved copy follows, like "Clear all entries". */
  const startOver = () => {
    const now = new Date().toISOString();
    const cleared = clearQuestionnaire(sr, now);
    commit({ about: athlete.about, sr: cleared, flow: emptyFlow(now) });
    setResumed(true);
    if (canSave(athlete.consent, athlete.about)) void saveRemote(athlete, [manualSourceBody(athlete, cleared, lib, Date.now())]);
  };
  const seeResults = () => {
    setSaveRequest((n) => n + 1);
    go("results");
  };

  // ── Results ────────────────────────────────────────────────────────────────────────────────
  if (view === "results") {
    const empty = sr.lifts.length === 0 && sr.benchmarks.length === 0 && sr.levels.length === 0 && sr.tests.length === 0;
    if (empty && !imported) {
      return (
        <div className={panel}>
          <p className="text-surface-200">Nothing to show yet. Answer a lift, a run, a movement or a quick test first.</p>
          <Link href={BASE} className={`btn-primary mt-4 inline-flex items-center ${tap}`}>
            Answer a few questions
          </Link>
        </div>
      );
    }
    return (
      <div className="space-y-4">
        <p className="text-sm text-surface-300">
          <Link href={href("summary")} className="font-medium text-accent-400 hover:text-accent-300">
            ← Your answers
          </Link>
        </p>
        <ProfileResults
          athlete={athlete}
          updateAthlete={updateAthlete}
          imported={imported}
          selfReport={sr}
          saveRequest={saveRequest}
          onSaveHandled={() => setSaveRequest(0)}
          ownSource="manual"
          gapFillHref={imported ? `${BASE}?mode=gaps` : undefined}
          banner={
            imported ? null : (
              <p className="rounded-xl border border-violet-400/40 bg-violet-400/10 px-4 py-3 text-sm text-violet-100">
                {RESULTS_BANNER}{" "}
                <Link href="/tools/fitness-test/import" className="font-medium underline">
                  Import your logs
                </Link>{" "}
                ·{" "}
                <Link href="/tools/fitness-test" className="font-medium underline">
                  Do the test week
                </Link>
              </p>
            )
          }
        />
      </div>
    );
  }

  // ── Summary ────────────────────────────────────────────────────────────────────────────────
  const sh = sharpen(input);
  const modules = mode === "core" ? closedModules(input) : [];
  const startSharpen = () => {
    const next = { ...flow, focus: sh!.items, updated_at: new Date().toISOString() };
    setFlow(next);
    saveFlow(next);
    setEditing(null);
    setResumed(true);
    go();
  };
  const openModule = (m: string) => {
    const next = { ...flow, opened: [...flow.opened, m as FlowState["opened"][number]], updated_at: new Date().toISOString() };
    setFlow(next);
    saveFlow(next);
    setEditing(null);
    setResumed(true);
    go();
  };
  const sharpenButton = sh && (
    <button type="button" onClick={startSharpen} className={`btn-secondary ${tap}`}>
      Answer {sh.items.length} more to sharpen {sh.label}
    </button>
  );
  const moduleButtons = modules.map((m) => (
    <button key={m.module} type="button" onClick={() => openModule(m.module)} className={`${tap} rounded-lg border border-surface-600 px-4 text-sm font-medium text-surface-200 hover:border-surface-500`}>
      Add: {m.label} ({m.count} {m.count === 1 ? "question" : "questions"})
    </button>
  ));

  if (view === "summary") {
    const groups = visited(input);
    return (
      <div className="space-y-6">
        <div className={panel}>
          <h2 className="text-xl font-bold text-white">Your answers</h2>
          {groups.length === 0 && <p className="mt-2 text-surface-300">No answers yet.</p>}
          {groups.map((g) => (
            <div key={g.module} className="mt-4">
              <h3 className="text-sm font-semibold uppercase tracking-wide text-surface-400">{g.label}</h3>
              <ul className="mt-2 divide-y divide-surface-700 rounded-lg border border-surface-700">
                {g.items.map(({ item, status }) => {
                  const elsewhere = answeredElsewhere(sr, item);
                  return (
                    <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                      <span className="text-surface-200">
                        <span className="text-surface-400">{item.prompt}</span>{" "}
                        <strong className="text-white">{status === "answered" ? answerText(item, athlete.about, sr, flow, lib, gateLabels) : STATUS_TEXT[status]}</strong>
                      </span>
                      {elsewhere ? (
                        <Link href={item.kind === "ladder" ? `${MANUAL}#movement-${item.slug}` : MANUAL} className={`${tap} inline-flex items-center font-medium text-accent-400 hover:text-accent-300`}>
                          Edit in your entries
                        </Link>
                      ) : (
                        <button
                          type="button"
                          className={`${tap} font-medium text-accent-400 hover:text-accent-300`}
                          aria-label={`Edit: ${item.prompt}`}
                          onClick={() => {
                            setEditing(item.id);
                            setBackToSummary(true);
                            setResumed(true);
                            go();
                          }}
                        >
                          Edit
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {(stopRuleMet(input) || mode === "gaps") && (
            <button type="button" onClick={seeResults} className={`btn-primary ${tap}`}>
              See my results
            </button>
          )}
          {!finished(input) && (
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setResumed(true);
                go();
              }}
              className={`btn-secondary ${tap}`}
            >
              Keep going
            </button>
          )}
          {sharpenButton}
          {moduleButtons}
        </div>
        <StartOver
          onConfirm={() => {
            startOver();
            setEditing(null);
            go();
          }}
        />
      </div>
    );
  }

  // ── Flow ───────────────────────────────────────────────────────────────────────────────────
  if (mode === "core" && hasProgress(flow) && !resumed && !editing && !finished(input)) {
    return (
      <div className={panel}>
        <h2 className="text-xl font-bold text-white">Pick up where you left off?</h2>
        <p className="mt-2 text-surface-300">Your answers so far are saved on this device.</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <button type="button" onClick={() => setResumed(true)} className={`btn-primary ${tap}`}>
            Pick up where you left off
          </button>
          <Link href={href("summary")} className={`btn-secondary inline-flex items-center ${tap}`}>
            See your answers
          </Link>
        </div>
        <StartOver
          onConfirm={startOver}
        />
      </div>
    );
  }

  const first = nextItems(input, 1)[0];
  const max = desktop ? (first?.module === "about" ? DESKTOP_GROUP_ABOUT : DESKTOP_GROUP_OTHER) : 1;
  const editItem = editing ? itemById(editing) : undefined;
  const screen: QuestionnaireItem[] = editItem ? [editItem] : nextItems(input, max);
  const p = progress(input);
  const canSee = stopRuleMet(input);
  const draftOf = (i: QuestionnaireItem) => drafts[i.id] ?? draftFrom(i, { about: athlete.about, sr, flow }, lib, nowMs);
  const backTo = editing ? flow.order[flow.order.indexOf(editing) - 1] : flow.order[flow.order.length - 1];

  const afterVisit = () => {
    setDrafts({});
    setErrors({});
    setPending({});
    if (editing) {
      if (backToSummary) {
        setEditing(null);
        setBackToSummary(false);
        go("summary");
        return;
      }
      const at = flow.order.indexOf(editing);
      setEditing(flow.order[at + 1] ?? null);
    }
    topRef.current?.focus();
  };

  const next = () => {
    let state: AnswerState = { about: athlete.about, sr, flow };
    const errs: Record<string, string[]> = {};
    for (const item of screen) {
      if (answeredElsewhere(sr, item)) continue;
      const status = pending[item.id];
      if (status) {
        const out = markNoAnswer(state.sr, state.flow, item, status, new Date().toISOString(), mode === "gaps");
        state = { ...state, ...out };
        continue;
      }
      const r = applyDraft(item, draftOf(item), state, { nowMs, nowIso: new Date().toISOString(), lib, gapMode: mode === "gaps" });
      if (r.ok) state = r.state;
      else errs[item.id] = r.errors;
    }
    if (Object.keys(errs).length) {
      setErrors(errs);
      return;
    }
    commit(state);
    afterVisit();
  };

  const noAnswer = (item: QuestionnaireItem, status: Exclude<FlowStatus, "answered">) => {
    if (screen.length > 1) {
      setPending((p) => {
        const next = { ...p };
        if (next[item.id] === status) delete next[item.id];
        else next[item.id] = status;
        return next;
      });
      setErrors((e) => {
        const rest = { ...e };
        delete rest[item.id];
        return rest;
      });
      return;
    }
    const out = markNoAnswer(sr, flow, item, status, new Date().toISOString(), mode === "gaps");
    commit({ about: athlete.about, ...out });
    setDrafts((d) => {
      const rest = { ...d };
      delete rest[item.id];
      return rest;
    });
    setErrors((e) => {
      const rest = { ...e };
      delete rest[item.id];
      return rest;
    });
    if (screen.length === 1) afterVisit();
  };

  return (
    <div className="space-y-6">
      <div ref={topRef} tabIndex={-1} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-surface-700 bg-surface-800/60 px-4 py-3 text-sm outline-none">
        <p className="text-surface-200" aria-live="polite">
          {screen.length ? (mode === "gaps" ? `Quick question ${p.visited + 1} of ${p.total}` : `Question ${p.visited + 1} of about ${p.total}`) : `${p.visited} answered`}
        </p>
        <span className="flex flex-wrap items-center gap-3">
          <Link href={href("summary")} className={`${tap} inline-flex items-center font-medium text-accent-400 hover:text-accent-300`}>
            Your answers
          </Link>
          {(canSee || mode === "gaps") && (
            <button type="button" onClick={seeResults} className={`btn-primary ${tap} py-2`}>
              See my results
            </button>
          )}
        </span>
      </div>

      {screen.length === 0 ? (
        <div className={panel}>
          <h2 className="text-xl font-bold text-white">{mode === "gaps" ? "Thanks: that's the quick questions." : "That's everything for now."}</h2>
          <p className="mt-2 text-surface-300">
            {mode === "gaps" ? "Your answers are added to your imported profile." : "You can see your results, sharpen an area, or add a few more questions."}
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button type="button" onClick={seeResults} className={`btn-primary ${tap}`}>
              See my results
            </button>
            {sharpenButton}
            {moduleButtons}
          </div>
        </div>
      ) : (
        <>
          {canSee && sh && !editing && mode === "core" && (
            <p className="text-sm text-surface-300">
              Your results are ready. Want them sharper?{" "}
              <button type="button" onClick={startSharpen} className="font-medium text-accent-400 underline hover:text-accent-300">
                Answer {sh.items.length} more to sharpen {sh.label}
              </button>
            </p>
          )}
          <div className={screen.length > 1 ? "grid gap-4 lg:grid-cols-2" : ""}>
            {screen.map((item) => (
              <QuestionCard
                key={item.id}
                item={item}
                draft={draftOf(item)}
                onDraft={(patch) => setDrafts((all) => ({ ...all, [item.id]: { ...(all[item.id] ?? draftOf(item)), ...patch } }))}
                onNoAnswer={(status) => noAnswer(item, status)}
                pendingStatus={pending[item.id]}
                errors={errors[item.id] ?? []}
                lib={lib}
                units={athlete.about.units}
                nowMs={nowMs}
                gateLabels={gateLabels}
                answeredElsewhereHref={answeredElsewhere(sr, item) ? (item.kind === "ladder" ? `${MANUAL}#movement-${item.slug}` : MANUAL) : undefined}
              />
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {backTo && (
              <button
                type="button"
                onClick={() => {
                  setEditing(backTo);
                  setBackToSummary(false);
                  setErrors({});
                  setPending({});
                }}
                className={`${tap} rounded-lg border border-surface-600 px-4 text-sm font-medium text-surface-200 hover:border-surface-500`}
              >
                Back
              </button>
            )}
            <button type="button" onClick={next} className={`btn-primary ${tap}`}>
              {editing && backToSummary ? "Save" : "Next"}
            </button>
          </div>
          <p className="text-xs text-surface-400">Your answers stay on this device. Nothing is sent anywhere unless you say yes to saving on the results.</p>
        </>
      )}
    </div>
  );
}

function StartOver({ onConfirm }: { onConfirm: () => void }) {
  return (
    <button
      type="button"
      className={`${tap} mt-2 text-sm font-medium text-surface-400 hover:text-surface-200`}
      onClick={() => {
        if (window.confirm("Start over? This clears the answers you gave here on this device. Your entries on the manual page and About you stay.")) onConfirm();
      }}
    >
      Start over
    </button>
  );
}
