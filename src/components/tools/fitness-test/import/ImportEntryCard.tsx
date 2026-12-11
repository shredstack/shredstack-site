"use client";

import Link from "next/link";
import { useState } from "react";

export const EXPORT_PROMPT =
  "Use the ShredStack PushPress connector to export my fitness profile for ShredStack. Ask me about anything it marks as needs-review.";

/**
 * The "From my training history" entry on /tools/fitness-test (design spec §7.1–7.2), inside the path chooser
 * (PathChooser.tsx). The v1 flow below is unchanged.
 */
export function ImportEntryCard({ badge = "New · recommended if you use PushPress", highlighted = true }: { badge?: string; highlighted?: boolean }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(EXPORT_PROMPT);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };
  return (
    <section aria-labelledby="ft-history-heading" className={`rounded-2xl border p-5 md:p-6 ${highlighted ? "border-accent-500/40 bg-accent-500/5" : "border-surface-700 bg-surface-800/40"}`}>
      <p className="text-xs font-semibold uppercase tracking-wider text-accent-300">{badge}</p>
      <h2 id="ft-history-heading" className="mt-1 text-2xl font-bold text-white">
        From my training history
      </h2>
      <p className="mt-2 text-surface-300">
        Skip the test week: use your real lifts, benchmarks and how you scale gymnastics. Takes about 3 minutes with the PushPress connector in Claude.
      </p>
      <ol className="mt-4 space-y-3 text-sm text-surface-200">
        <li>
          <strong className="text-white">1. Connect</strong> the{" "}
          <Link href="/tools/pushpress-ai-connector#setup" className="text-accent-400 underline hover:text-accent-300">
            ShredStack PushPress connector
          </Link>{" "}
          (skip if you have).
        </li>
        <li>
          <strong className="text-white">2. Copy this prompt</strong> into Claude:
          <div className="mt-2 flex flex-col gap-2 rounded-lg border border-surface-600 bg-surface-900/70 p-3 sm:flex-row sm:items-start">
            <code className="flex-1 whitespace-pre-wrap text-surface-100">{EXPORT_PROMPT}</code>
            <button type="button" onClick={copy} className="btn-secondary shrink-0 py-1.5 text-sm">
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
        </li>
        <li>
          <strong className="text-white">3. Open the link Claude gives you</strong> (it works once and expires in 30 minutes), or{" "}
          <Link href="/tools/fitness-test/import" className="text-accent-400 underline hover:text-accent-300">
            upload the file
          </Link>
          .
        </li>
      </ol>
      <p className="mt-4 text-sm text-surface-300">
        No PushPress history?{" "}
        <Link href="/tools/fitness-test/questions" className="font-medium text-accent-400 underline hover:text-accent-300">
          Answer a few questions
        </Link>{" "}
        or{" "}
        <Link href="/tools/fitness-test/manual" className="font-medium text-accent-400 underline hover:text-accent-300">
          enter your numbers
        </Link>{" "}
        instead.
      </p>
    </section>
  );
}
