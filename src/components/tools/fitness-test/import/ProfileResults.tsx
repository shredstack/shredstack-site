"use client";

/**
 * The v2 results page with everything this browser has: an imported profile and manual entries, scored
 * together (src/lib/fitness-profile/self-report.ts), with the consent card before the first save and the
 * "Saving: on/off · Delete my data" line (D-055). Used by /tools/fitness-test/import, /manual and /questions.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { FitnessProfile } from "@/lib/contracts/fitness-profile.schema";
import {
  NO_DECISION,
  ageGate,
  answersFromAbout,
  canSave,
  cardNeeded,
  decide,
  importSourceBody,
  manualSourceBody,
  type AthleteStore,
  type SelfReport,
} from "@/lib/fitness-profile/athlete";
import { CONSENT_COPY, SAVING_COPY } from "@/lib/fitness-profile/athlete/copy";
import type { SourceBody } from "@/lib/fitness-profile/athlete/handlers";
import { bundledLibrary, libraryFor } from "@/lib/fitness-profile/bundled-library";
import { communityNeeded, metricsNeeded, scorePopulation } from "@/lib/fitness-profile/population";
import type { Overrides } from "@/lib/fitness-profile/score";
import { scoreWithSelfReport } from "@/lib/fitness-profile/self-report";
import { deleteRemote, saveRemote } from "../athlete-client";
import { AccountPanel } from "../Account";
import { ConsentCard, SavingLine } from "../Consent";
import { HealthSection } from "../health/HealthSection";
import { useHealth } from "../health/health-client";
import { HEALTH_RHR, NO_HEALTH_DECISION, hasAnswers, healthAllowed } from "@/lib/fitness-profile/health";
import { everyoneFromAnswers, huntTablesNeeded, type HuntAbout, type RhrTableState } from "@/lib/fitness-profile/health/hunt";
import { chooseRun } from "@/lib/fitness-profile/population/everyone";
import { MANDSAGER } from "@/lib/reference-data/config";
import { loadReferenceTable } from "@/lib/reference-data/client";
import { Results } from "./Results";
import { todayIso } from "./storage";
import { useReferenceTables } from "./useReferenceTables";

export interface ImportedInput {
  profile: FitnessProfile;
  overrides: Overrides;
}

/** Every source this page shows, as request bodies (an import, manual entries). */
export function sourcesFor(a: AthleteStore, imported: ImportedInput | null, sr: SelfReport | null): SourceBody[] {
  const now = Date.now();
  const out: SourceBody[] = [];
  // An import is read with its own library version (D-147); manual entries with the current one.
  if (imported) out.push(importSourceBody(a, imported.profile, imported.overrides, libraryFor(imported.profile.generator.library_version), now));
  if (sr) out.push(manualSourceBody(a, sr, bundledLibrary(), now));
  return out;
}

export function ProfileResults({
  athlete,
  updateAthlete,
  imported,
  selfReport,
  saveRequest,
  onSaveHandled,
  ownSource,
  onEdit,
  onDelete,
  saveNote,
  banner,
  gapFillHref,
}: {
  athlete: AthleteStore;
  updateAthlete: (fn: (a: AthleteStore) => AthleteStore) => void;
  imported: ImportedInput | null;
  selfReport: SelfReport | null;
  /** Non-zero after the athlete changed their answers or entries: save (if saving is on), then `onSaveHandled`. */
  saveRequest: number;
  onSaveHandled: () => void;
  /** The path this page edits: a save request re-sends only that source ("Yes" sends every source shown). */
  ownSource: SourceBody["kind"];
  onEdit?: () => void;
  onDelete?: () => void;
  saveNote?: string | null;
  /** Shown above the consent card (the questionnaire's "Based on your answers" banner). */
  banner?: ReactNode;
  /** With an import: "Answer a few quick questions" next to "Add data to see …" (gap-filling, D-097). */
  gapFillHref?: string;
}) {
  // The import's own library version when ShredStack accepts it (D-147), else the current library.
  const libraryVersion = imported?.profile.generator.library_version;
  const lib = useMemo(() => libraryFor(libraryVersion), [libraryVersion]);
  const asOf = useMemo(() => todayIso(), []);
  const [syncNote, setSyncNote] = useState<string | null>(null);
  const [linked, setLinked] = useState(false);
  const onLinkedChange = useCallback((v: boolean) => setLinked(v), []);
  const answers = answersFromAbout(athlete.about);
  // Health and habits (Phase 5 PR B): its own store, on the device unless the athlete says yes to its own card.
  const [health, updateHealth, clearHealth] = useHealth();
  const { result, provenance } = useMemo(
    () => scoreWithSelfReport(imported, selfReport, answers, lib, asOf),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- answers is rebuilt from athlete.about each render
    [imported, selfReport, athlete.about, lib, asOf]
  );
  // Exact age, when About you has one, picks the athlete's own decade for "Among everyone" (D-173); the quick tests'
  // results (on this device only, D-202) add skills to it.
  const age = athlete.about.age;
  const tests = selfReport?.tests;
  // With no eligible run, a rough cardio estimate from the health answers (Phase 5 PR B-2, D-190, D-195): composed here,
  // on the device, after the population layer, which never sees it. A run always wins.
  const about = athlete.about;
  const huntAbout: HuntAbout = useMemo(() => ({ sex: about.sex, age_group: about.age_group, age: about.age, bodyweight: about.bodyweight, units: about.units }), [about.sex, about.age_group, about.age, about.bodyweight, about.units]);
  const hasRun = useMemo(() => chooseRun(result.benchmarks, asOf, provenance) !== null, [result, asOf, provenance]);
  const huntNeeds = huntTablesNeeded(hasRun, health?.answers ?? null, huntAbout);
  const baseMetrics = useMemo(() => metricsNeeded(result, lib, asOf, { age, provenance, tests }), [result, lib, asOf, age, provenance, tests]);
  const metrics = useMemo(() => (huntNeeds.mandsager && !baseMetrics.includes(MANDSAGER.metric) ? [...baseMetrics, MANDSAGER.metric] : baseMetrics), [baseMetrics, huntNeeds.mandsager]);
  const wantsCommunity = useMemo(() => communityNeeded(result, lib, asOf), [result, lib, asOf]);
  const { tables, retry } = useReferenceTables(metrics, wantsCommunity);
  const population = useMemo(() => scorePopulation(result, lib, tables, asOf, provenance, { age, tests }), [result, lib, tables, asOf, provenance, age, tests]);
  // The resting-heart-rate table, only to fill a missing value (D-193). Loaded once; the health section shares the fetch.
  const [rhrTable, setRhrTable] = useState<RhrTableState | null>(null);
  useEffect(() => {
    if (!huntNeeds.rhr || rhrTable !== null) return;
    setRhrTable("loading");
    loadReferenceTable(HEALTH_RHR.tableId).then(setRhrTable, () => setRhrTable("failed"));
  }, [huntNeeds.rhr, rhrTable]);
  const fromAnswers = useMemo(
    () => everyoneFromAnswers(population.everyone.cardio, health?.answers ?? null, huntAbout, tables, rhrTable ?? "loading"),
    [population.everyone.cardio, health?.answers, huntAbout, tables, rhrTable]
  );
  // Save as PDF leaves Health and habits out unless the athlete ticks "Include health and habits" (not stored).
  const [pdfHealth, setPdfHealth] = useState(false);
  const healthPrintable = Boolean(health?.opened && hasAnswers(health.answers) && healthAllowed({ sex: about.sex, age: about.age, age_group: about.age_group }));
  const openHealth = useCallback(() => {
    updateHealth((h) => ({ ...h, opened: true }));
    window.requestAnimationFrame(() => document.getElementById("fp-health")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }, [updateHealth]);

  const save = async (a: AthleteStore, only?: SourceBody["kind"]) => {
    const r = await saveRemote(a, sourcesFor(a, imported, selfReport).filter((s) => !only || s.kind === only));
    if (r.status === "error") setSyncNote(SAVING_COPY.saveFailed);
    if (r.status === "deleted") {
      // Deleted on another device (D-115): ask again before saving anything.
      updateAthlete((x) => ({ ...x, consent: { ...NO_DECISION }, was_linked: false }));
      setSyncNote(SAVING_COPY.deletedElsewhere);
    }
    if (r.status === "saved") {
      setSyncNote(null);
      if (r.retiredCleared) updateAthlete((x) => ({ ...x, retired_ids: [] }));
    }
  };

  // Save after the page's own changes (a new review, new entries); never on a plain visit.
  const handled = useRef(0);
  useEffect(() => {
    if (!saveRequest || saveRequest === handled.current) return;
    handled.current = saveRequest;
    onSaveHandled();
    if (canSave(athlete.consent, athlete.about)) void save(athlete, ownSource);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per request
  }, [saveRequest]);

  const answer = (choice: "yes" | "no") => {
    const next = { ...athlete, consent: decide(choice, new Date().toISOString()) };
    updateAthlete(() => next);
    setSyncNote(choice === "yes" ? CONSENT_COPY.answeredYes : CONSENT_COPY.answeredNo);
    if (choice === "yes") void save(next);
  };

  const showCard = cardNeeded(athlete.consent, athlete.about) || ageGate(athlete.about) === "under_13";
  const turnOn = () => {
    updateAthlete((a) => ({ ...a, consent: { ...NO_DECISION } }));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <Results
      result={result}
      population={population}
      provenance={provenance}
      onRetry={() => {
        population.tables.failed.forEach(retry);
        if (rhrTable === "failed") setRhrTable(null);
      }}
      cardioFromAnswers={fromAnswers}
      onOpenHealth={openHealth}
      saveNote={saveNote ?? null}
      syncNote={syncNote}
      onEdit={onEdit}
      onDelete={onDelete}
      gapFillHref={gapFillHref}
      pdfHealth={healthPrintable ? { checked: pdfHealth, onChange: setPdfHealth } : undefined}
      health={
        <div className={healthPrintable && pdfHealth ? undefined : "print:hidden"}>
          <HealthSection athlete={athlete} health={health} updateHealth={updateHealth} clearHealth={clearHealth} cardioFromAnswers={fromAnswers?.status === "ok"} />
        </div>
      }
      top={
        banner || showCard ? (
          <>
            {banner}
            {showCard ? (
              <div className="print:hidden">
                <ConsentCard
                about={athlete.about}
                onAnswer={answer}
                  onAge={(ok) => updateAthlete((a) => ({ ...a, about: { ...a.about, is_13_or_older: ok } }))}
                />
              </div>
            ) : null}
          </>
        ) : null
      }
      saving={
        <>
          <SavingLine
            consent={athlete.consent}
            about={athlete.about}
            onTurnOn={turnOn}
            confirmText={linked ? SAVING_COPY.confirmDeleteLinked : undefined}
            onDelete={async () => {
              if (await deleteRemote(athlete)) {
                // The link goes with the data (D-115); this browser no longer shares the id with an account.
                updateAthlete((a) => ({ ...a, consent: decide("no", new Date().toISOString()), retired_ids: [], was_linked: false }));
                // The health row went with the athlete (cascade); its card asks again before anything is saved.
                updateHealth((h) => ({ ...h, consent: { ...NO_HEALTH_DECISION } }));
                setSyncNote(SAVING_COPY.deleted);
              } else setSyncNote(SAVING_COPY.deleteFailed);
            }}
          />
          <AccountPanel athlete={athlete} updateAthlete={updateAthlete} onTurnOn={turnOn} onLinkedChange={onLinkedChange} />
        </>
      }
    />
  );
}
