"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FitnessProfile } from "@/lib/contracts/fitness-profile.schema";
import { bundledLibrary } from "@/lib/fitness-profile/bundled-library";
import { checkUpload, parseProfileFile } from "@/lib/fitness-profile/pipeline";
import { buildReview } from "@/lib/fitness-profile/review";
import { metricsNeeded, scorePopulation } from "@/lib/fitness-profile/population";
import { score, type ProfileResult } from "@/lib/fitness-profile/score";
import { buildContribution } from "@/lib/fitness-profile/score/points";
import type { SchemaIssue } from "@/lib/fitness-profile/validate";
import { ReviewScreen, type ReviewAnswers } from "./ReviewScreen";
import { Results } from "./Results";
import { clearImport, loadImport, newContributionId, saveImport, todayIso, type SaveOutcome, type StoredImport } from "./storage";
import { useReferenceTables } from "./useReferenceTables";

type Stage =
  | { kind: "start" }
  | { kind: "claiming" }
  | { kind: "claim_error"; message: string }
  | { kind: "invalid"; jsonError: boolean; issues: SchemaIssue[]; truncated: boolean }
  | { kind: "review"; profile: FitnessProfile; envelopeNote: string | null; source: "upload" | "link"; answers: ReviewAnswers; previous?: StoredImport; contributionId?: string }
  | { kind: "results"; stored: StoredImport };

const SAVE_NOTES: Record<SaveOutcome, string | null> = {
  saved: null,
  saved_without_excerpts: "Your profile was too big for this browser's storage, so it was saved without the workout snippets.",
  memory_only: "Your profile is too big for this browser's storage, so it's only kept until you close or reload this page.",
};

function initialAnswers(profile: FitnessProfile, previous?: StoredImport | null): ReviewAnswers {
  return {
    overrides: previous?.overrides ?? {},
    athlete: previous?.athlete ?? {
      sex: profile.athlete.sex,
      age_group: null,
      bodyweight: profile.athlete.bodyweight,
      units: profile.athlete.units,
    },
    contribute: previous ? previous.contribute : profile.consent.contribute_to_community,
  };
}

async function postJson(url: string, method: "POST" | "DELETE", body: unknown) {
  return fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}

export function ImportFlow({ token }: { token?: string }) {
  const library = useMemo(() => bundledLibrary(), []);
  const [stage, setStage] = useState<Stage>({ kind: "start" });
  const [saveNote, setSaveNote] = useState<string | null>(null);
  const [syncNote, setSyncNote] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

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
      setStage({ kind: "review", profile: parsed.profile, envelopeNote, source, answers: initialAnswers(parsed.profile, null), contributionId: loadImport()?.contribution_id });
    },
    []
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
      const res = await postJson("/api/fitness-profile/imports/claim", "POST", { token });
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

  /** Share or withdraw community data points to match the toggle. Returns the contribution id to keep. */
  const syncContribution = async (result: ProfileResult, contribute: boolean, existingId: string | undefined): Promise<string | undefined> => {
    if (!contribute) {
      if (!existingId) return undefined;
      try {
        const res = await postJson("/api/fitness-profile/contributions", "DELETE", { contribution_id: existingId });
        setSyncNote(res.ok ? "Removed your data points from the community data." : "Couldn't remove your shared data points right now; try again from this page.");
        return res.ok ? undefined : existingId;
      } catch {
        setSyncNote("Couldn't reach ShredStack to remove your shared data points; try again from this page.");
        return existingId;
      }
    }
    const id = existingId ?? newContributionId();
    const body = buildContribution(result, id);
    if (!body) return existingId;
    try {
      const res = await postJson("/api/fitness-profile/contributions", "POST", body);
      setSyncNote(res.ok ? `Shared ${body.points.length} anonymized data points with the community.` : "Couldn't share your data points right now. Your profile is still saved on this device.");
      return res.ok ? id : existingId;
    } catch {
      setSyncNote("Couldn't reach ShredStack to share your data points. Your profile is still saved on this device.");
      return existingId;
    }
  };

  const submitReview = async (profile: FitnessProfile, source: "upload" | "link", answers: ReviewAnswers, previous?: StoredImport, carriedId?: string) => {
    const stored: StoredImport = {
      profile,
      overrides: answers.overrides,
      athlete: answers.athlete,
      contribute: answers.contribute,
      contribution_id: previous?.contribution_id ?? carriedId,
      imported_at: previous?.imported_at ?? new Date().toISOString(),
      source,
    };
    setSaveNote(SAVE_NOTES[saveImport(stored)]);
    setSyncNote(null);
    setStage({ kind: "results", stored });
    window.scrollTo({ top: 0, behavior: "smooth" });
    const result = score(profile, answers.overrides, answers.athlete, library, todayIso());
    const id = await syncContribution(result, answers.contribute, stored.contribution_id);
    if (id !== stored.contribution_id) {
      const next = { ...stored, contribution_id: id };
      saveImport(next);
      setStage((s) => (s.kind === "results" ? { kind: "results", stored: next } : s));
    }
  };

  const deleteAll = async (stored: StoredImport) => {
    if (stored.contribution_id) {
      await postJson("/api/fitness-profile/contributions", "DELETE", { contribution_id: stored.contribution_id }).catch(() => null);
    }
    clearImport();
    setSaveNote(null);
    setSyncNote("Deleted your imported profile from this device" + (stored.contribution_id ? " and your data points from the community data." : "."));
    setStage({ kind: "start" });
  };

  const asOf = useMemo(() => todayIso(), []);
  const result = useMemo(
    () => (stage.kind === "results" ? score(stage.stored.profile, stage.stored.overrides, stage.stored.athlete, library, asOf) : null),
    [stage, library, asOf]
  );
  // Population layer (Phase 2b): Half 1 renders at once; reference tables load lazily, only the ones needed.
  const metrics = useMemo(() => (result ? metricsNeeded(result, library, asOf) : []), [result, library, asOf]);
  const { tables, retry } = useReferenceTables(metrics);
  const population = useMemo(() => (result ? scorePopulation(result, library, tables, asOf) : null), [result, library, tables, asOf]);

  // ── Render ──────────────────────────────────────────────────────────────────────────────────

  if (stage.kind === "review") {
    return (
      <ReviewScreen
        key={stage.profile.generated_at}
        model={buildReview(stage.profile, library)}
        initial={stage.answers}
        envelopeNote={stage.envelopeNote}
        onSubmit={(answers) => submitReview(stage.profile, stage.source, answers, stage.previous, stage.contributionId)}
      />
    );
  }

  if (stage.kind === "results" && result && population) {
    return (
      <div className="space-y-4">
        <Results
          result={result}
          population={population}
          onRetry={() => population.tables.failed.forEach(retry)}
          saveNote={saveNote}
          syncNote={syncNote}
          onEdit={() =>
            setStage({
              kind: "review",
              profile: stage.stored.profile,
              envelopeNote: null,
              source: stage.stored.source,
              answers: initialAnswers(stage.stored.profile, stage.stored),
              previous: stage.stored,
            })
          }
          onDelete={() => deleteAll(stage.stored)}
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
          Loading moves your profile into this browser and deletes ShredStack&apos;s copy. Nothing is shared unless you turn on community sharing on the next screen.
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
