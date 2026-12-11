"use client";

/**
 * The paths on /tools/fitness-test (product.md "Landing", D-096): one first question, "Do you log workouts
 * in PushPress?", recommends the import (yes) or the questionnaire (no). Every path stays visible either
 * way: import, questions, manual entry, and the test week below. The answer isn't stored or sent anywhere.
 */
import Link from "next/link";
import { useState } from "react";
import { ImportEntryCard } from "./import/ImportEntryCard";
import { Segmented } from "./ui";

export const PATH_QUESTION = "Do you log workouts in PushPress?";

function QuestionsEntryCard({ badge, highlighted }: { badge: string; highlighted: boolean }) {
  return (
    <section aria-labelledby="ft-questions-heading" className={`rounded-2xl border p-5 md:p-6 ${highlighted ? "border-accent-500/40 bg-accent-500/5" : "border-surface-700 bg-surface-800/40"}`}>
      <p className="text-xs font-semibold uppercase tracking-wider text-accent-300">{badge}</p>
      <h2 id="ft-questions-heading" className="mt-1 text-2xl font-bold text-white">
        Answer a few questions
      </h2>
      <p className="mt-2 text-surface-300">
        About 15 quick questions, about 4 minutes: a few lifts, a run, and where you are on some movements. &ldquo;I don&apos;t know&rdquo; is always fine.
      </p>
      <Link href="/tools/fitness-test/questions" className="btn-primary mt-4 inline-flex min-h-11 items-center">
        Start the questions
      </Link>
      <p className="mt-4 text-sm text-surface-300">
        Prefer to type everything at once?{" "}
        <Link href="/tools/fitness-test/manual" className="font-medium text-accent-400 underline hover:text-accent-300">
          Enter your numbers
        </Link>
        .
      </p>
    </section>
  );
}

export function PathChooser() {
  const [logs, setLogs] = useState<"yes" | "no" | undefined>(undefined);
  const importCard = <ImportEntryCard key="import" badge={logs === "yes" ? "Recommended for you" : "New · recommended if you use PushPress"} highlighted={logs !== "no"} />;
  const questionsCard = <QuestionsEntryCard key="questions" badge={logs === "no" ? "Recommended for you" : "New · no logs needed"} highlighted={logs === "no"} />;
  return (
    <div className="mb-8 space-y-4">
      <div>
        <h2 className="text-2xl font-bold text-white">Find out where you&apos;re at</h2>
        <p className="mt-1 text-surface-300">Pick whichever starting point fits you. Every path ends on the same results, and you can add more later.</p>
      </div>
      <div className="max-w-md">
        <Segmented label={PATH_QUESTION} value={logs} options={[{ value: "yes", label: "Yes" }, { value: "no", label: "No" }]} onChange={setLogs} />
        <p className="mt-2 text-sm text-surface-300" aria-live="polite">
          {logs === "yes" ? "Start from your training history: it's the most complete picture." : logs === "no" ? "Answer a few questions: no logs needed." : "Every path ends on the same results."}
        </p>
      </div>
      <div className="grid gap-4">{logs === "no" ? [questionsCard, importCard] : [importCard, questionsCard]}</div>
      <p className="text-sm text-surface-400">Doing CrossFit&apos;s 5 &ldquo;How Fit Are You?&rdquo; tests at your gym? Score them below.</p>
    </div>
  );
}
