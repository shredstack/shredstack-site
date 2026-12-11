"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FitnessProfile } from "@/lib/contracts/fitness-profile.schema";
import { bundledLibrary, libraryFor } from "@/lib/fitness-profile/bundled-library";
import { checkUpload, parseProfileFile } from "@/lib/fitness-profile/pipeline";
import { buildReview } from "@/lib/fitness-profile/review";
import { canSave, emptySourceBody, mergeAbout, type About, type AthleteStore } from "@/lib/fitness-profile/athlete";
import { LB_PER_KG } from "@/lib/fitness-profile/score/config";
import type { SchemaIssue } from "@/lib/fitness-profile/validate";
import { loadSelfReport, saveRemote, useAthlete } from "../athlete-client";
import { ProfileResults } from "./ProfileResults";
import { ReviewScreen, type ReviewAnswers } from "./ReviewScreen";
import { clearImport, loadImport, saveImport, type SaveOutcome, type StoredImport } from "./storage";

type Stage =
  | { kind: "start" }
  | { kind: "claiming" }
  | { kind: "claim_error"; message: string }
  | { kind: "invalid"; jsonError: boolean; issues: SchemaIssue[]; truncated: boolean }
  | { kind: "review"; profile: FitnessProfile; envelopeNote: string | null; source: "upload" | "link"; answers: ReviewAnswers; previous?: StoredImport }
  | { kind: "results"; stored: StoredImport };

const SAVE_NOTES: Record<SaveOutcome, string | null> = {
  saved: null,
  saved_without_excerpts: "Your profile was too big for this browser's storage, so it was saved without the workout snippets.",
  memory_only: "Your profile is too big for this browser's storage, so it's only kept until you close or reload this page.",
};

/** Review answers to start from: the shared "About you" (D-046) fills what the file doesn't say. */
function initialAnswers(profile: FitnessProfile, about: About | null, previous?: StoredImport | null): ReviewAnswers {
  const units = profile.athlete.units;
  const aboutBw = about?.bodyweight == null ? null : about.units === units ? about.bodyweight : units === "kg" ? Math.round((about.bodyweight / LB_PER_KG) * 10) / 10 : Math.round(about.bodyweight * LB_PER_KG);
  return {
    overrides: previous?.overrides ?? {},
    athlete: {
      sex: about?.sex ?? previous?.athlete.sex ?? profile.athlete.sex,
      age_group: about?.age_group ?? previous?.athlete.age_group ?? null,
      bodyweight: aboutBw ?? previous?.athlete.bodyweight ?? profile.athlete.bodyweight,
      units,
    },
  };
}

export function ImportFlow({ token }: { token?: string }) {
  const library = useMemo(() => bundledLibrary(), []);
  const [stage, setStage] = useState<Stage>({ kind: "start" });
  const [saveNote, setSaveNote] = useState<string | null>(null);
  const [syncNote, setSyncNote] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [athlete, updateAthlete] = useAthlete();
  const [saveRequest, setSaveRequest] = useState(0);

  // The upload page reopens a stored import; a claim link always claims first.
  useEffect(() => {
    if (token) return;
    const stored = loadImport();
    if (stored) setStage({ kind: "results", stored });
  }, [token]);

  const toReview = useCallback(
    (raw: unknown, source: "upload" | "link") => {
      const parsed = parseProfileFile(raw);
      if (!parsed.ok) {
        setStage({ kind: "invalid", jsonError: parsed.stage === "json", issues: parsed.issues, truncated: parsed.truncated });
        return;
      }
      const envelopeNote =
        parsed.envelope?.unansweredItems ? `Claude still had ${parsed.envelope.unansweredItems} question${parsed.envelope.unansweredItems === 1 ? "" : "s"} for you; they're below under “Needs your eyes”.` : null;
      // A new file replaces the stored one; keep its community id so new points replace the old ones.
      setStage({ kind: "review", profile: parsed.profile, envelopeNote, source, answers: initialAnswers(parsed.profile, athlete?.about ?? null, null) });
    },
    [athlete]
  );

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    const problem = checkUpload(file);
    setUploadError(problem);
    if (problem) return;
    toReview(await file.text(), "upload");
  };

  const claim = async () => {
    if (!token) return;
    setStage({ kind: "claiming" });
    try {
      const res = await fetch("/api/fitness-profile/imports/claim", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }) });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        // The link is used up now; drop it from the address bar too.
        window.history.replaceState(null, "", "/tools/fitness-test/import");
        toReview(data.profile, "link");
      } else if (res.status === 404) setStage({ kind: "claim_error", message: "This link has expired or was already used. Ask Claude to send your profile again." });
      else if (res.status === 429) setStage({ kind: "claim_error", message: "Too many tries from this network. Wait a minute and press the button again." });
      else setStage({ kind: "claim_error", message: "Something went wrong loading your profile. Try again, or ask Claude for the file instead." });
    } catch {
      setStage({ kind: "claim_error", message: "Couldn't reach ShredStack. Check your connection and try again (the link still works if it hasn't expired)." });
    }
  };

  const submitReview = (profile: FitnessProfile, source: "upload" | "link", answers: ReviewAnswers, previous?: StoredImport) => {
    const stored: StoredImport = {
      profile,
      overrides: answers.overrides,
      athlete: answers.athlete,
      imported_at: previous?.imported_at ?? new Date().toISOString(),
      source,
    };
    setSaveNote(SAVE_NOTES[saveImport(stored)]);
    // One shared "About you" for every path (D-046, D-056).
    const { sex, age_group, bodyweight, units } = answers.athlete;
    updateAthlete((a) => ({ ...a, about: mergeAbout(a.about, { sex, age_group: age_group as About["age_group"], bodyweight, units }) }));
    setStage({ kind: "results", stored });
    setSaveRequest((n) => n + 1);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  /** Clears the import from this device; with saving on, its server copy is removed too (D-074). */
  const deleteImport = async (a: AthleteStore) => {
    clearImport();
    setSaveNote(null);
    let removed = false;
    if (canSave(a.consent, a.about)) removed = (await saveRemote(a, [emptySourceBody(a, "import", library)])).status === "saved";
    setSyncNote("Deleted your imported profile from this device" + (removed ? " and its saved copy." : "."));
    setStage({ kind: "start" });
  };

  const selfReport = useMemo(() => (stage.kind === "results" ? loadSelfReport() : null), [stage]);

  // ── Render ──────────────────────────────────────────────────────────────────────────────────

  if (stage.kind === "review") {
    return (
      <ReviewScreen
        key={stage.profile.generated_at}
        model={buildReview(stage.profile, libraryFor(stage.profile.generator.library_version))}
        initial={stage.answers}
        envelopeNote={stage.envelopeNote}
        onSubmit={(answers) => submitReview(stage.profile, stage.source, answers, stage.previous)}
      />
    );
  }

  if (stage.kind === "results" && athlete) {
    return (
      <div className="space-y-4">
        <ProfileResults
          athlete={athlete}
          updateAthlete={updateAthlete}
          imported={stage.stored}
          selfReport={selfReport}
          saveRequest={saveRequest}
          onSaveHandled={() => setSaveRequest(0)}
          ownSource="import"
          saveNote={saveNote}
          gapFillHref="/tools/fitness-test/questions?mode=gaps"
          onEdit={() =>
            setStage({
              kind: "review",
              profile: stage.stored.profile,
              envelopeNote: null,
              source: stage.stored.source,
              answers: initialAnswers(stage.stored.profile, athlete.about, stage.stored),
              previous: stage.stored,
            })
          }
          onDelete={() => deleteImport(athlete)}
        />
        {!token && (
          <p className="text-sm text-surface-400">
            Have a newer file?{" "}
            <button type="button" onClick={() => setStage({ kind: "start" })} className="font-medium text-accent-400 hover:text-accent-300">
              Import it
            </button>{" "}
            (it replaces this one when you press See my profile).
          </p>
        )}
      </div>
    );
  }

  const panel = "rounded-2xl border border-surface-700 bg-surface-800/60 p-5 md:p-6";

  if (stage.kind === "results") {
    return <div className="h-64 animate-pulse rounded-2xl border border-surface-700 bg-surface-800/40" aria-label="Loading your profile" />;
  }

  if (stage.kind === "invalid") {
    return (
      <div className={panel} role="alert">
        <h2 className="text-xl font-bold text-white">{stage.jsonError ? "That file isn't readable JSON" : "This file isn't a ShredStack fitness profile, or it's from a newer version."}</h2>
        <p className="mt-2 text-surface-300">Nothing was stored. Ask Claude to export your fitness profile again and upload the new file.</p>
        {stage.issues.length > 0 && (
          <details className="mt-3 text-sm text-surface-300" open>
            <summary className="cursor-pointer text-surface-200">What didn&apos;t match ({stage.issues.length}{stage.truncated ? "+" : ""})</summary>
            <ul className="mt-2 space-y-1">
              {stage.issues.slice(0, 10).map((i, n) => (
                <li key={n}>
                  <code className="text-surface-100">{i.path || "(top level)"}</code>: {i.message}
                </li>
              ))}
            </ul>
          </details>
        )}
        <button type="button" onClick={() => setStage({ kind: "start" })} className="btn-secondary mt-4">
          Try another file
        </button>
      </div>
    );
  }

  if (token && stage.kind !== "start") {
    return (
      <div className={panel}>
        {stage.kind === "claiming" ? (
          <p className="text-surface-200" aria-live="polite">
            Loading your profile…
          </p>
        ) : (
          <>
            <p role="alert" className="text-surface-100">
              {stage.kind === "claim_error" ? stage.message : ""}
            </p>
            <p className="mt-3 text-sm text-surface-300">
              You can also{" "}
              <Link href="/tools/fitness-test/import" className="text-accent-400 underline hover:text-accent-300">
                upload the file
              </Link>{" "}
              Claude gives you.
            </p>
          </>
        )}
      </div>
    );
  }

  if (token) {
    return (
      <div className={panel}>
        <h2 className="text-2xl font-bold text-white">Your training profile is ready</h2>
        <p className="mt-2 text-surface-300">This link works once and expires 30 minutes after it was made.</p>
        <button type="button" onClick={claim} className="btn-primary mt-5">
          Load my profile
        </button>
        <p className="mt-3 text-xs text-surface-400">
          Loading moves your profile into this browser and deletes ShredStack&apos;s copy. Nothing is saved unless you say yes after your results.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {syncNote && (
        <p className="text-sm text-surface-300" aria-live="polite">
          {syncNote}
        </p>
      )}
      <div
        className={`${panel} border-dashed ${dragging ? "border-accent-400 bg-accent-500/10" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          onFile(e.dataTransfer.files[0]);
        }}
      >
        <h2 className="text-2xl font-bold text-white">Upload your fitness profile</h2>
        <p className="mt-2 text-surface-300">
          Drop the <code className="text-surface-100">shredstack-fitness-profile.json</code> file Claude gave you here, or choose it. It&apos;s read in your browser; nothing is uploaded
          to ShredStack.
        </p>
        <input ref={fileInput} type="file" accept=".json,application/json" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} aria-label="Choose your fitness profile file" />
        <button type="button" onClick={() => fileInput.current?.click()} className="btn-primary mt-5">
          Choose file
        </button>
        {uploadError && (
          <p role="alert" className="mt-3 text-sm text-red-300">
            {uploadError}
          </p>
        )}
      </div>
    </div>
  );
}
