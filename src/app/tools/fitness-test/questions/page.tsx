import type { Metadata } from "next";
import { HealthSavingProvider } from "@/components/tools/fitness-test/health/HealthSaving";
import { healthSavingEnabled } from "@/lib/fitness-profile/health/config";
import Link from "next/link";
import { Suspense } from "react";
import { getTool, toolPath } from "@/data/tools";
import { ToolBreadcrumb } from "@/components/tools/ToolPage";
import { Questionnaire } from "@/components/tools/fitness-test/questions/Questionnaire";

const tool = getTool("fitness-test")!;

// Shows the athlete's own answers, so it isn't indexed (like manual entry).
export const metadata: Metadata = {
  title: "Answer a few questions | How Fit Are You?",
  description: "No logs? Answer about 15 quick questions and see how you compare, across strength, engine and gymnastics.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/** The questionnaire (Phase Q, D-090): docs/how-fit-are-you/product.md#questionnaire-answer-a-few-questions */
export default function Page() {
  return (
    <div className="py-12 md:py-16">
      <div className="section-container">
        <article className="mx-auto max-w-4xl">
          <ToolBreadcrumb tool={tool} extra="Answer a few questions" />
          <h1 className="text-4xl font-bold text-white md:text-5xl">Answer a few questions</h1>
          <p className="mt-3 mb-8 text-lg text-surface-300">
            About 15 quick questions, about 4 minutes. &ldquo;I don&apos;t know&rdquo; and &ldquo;Never tried&rdquo; are always fine: they simply aren&apos;t counted. Prefer to type
            everything at once?{" "}
            <Link href={`${toolPath(tool)}/manual`} className="text-accent-400 hover:text-accent-300">
              Enter your numbers
            </Link>
            .{" "}
            <Link href={`${toolPath(tool)}/methodology#privacy`} className="text-accent-400 hover:text-accent-300">
              Privacy
            </Link>
          </p>
          <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl border border-surface-700 bg-surface-800/40" aria-label="Loading your answers" />}>
            {/* Saving health answers: off unless FITNESS_HEALTH_SAVING is "on" on the server (D-167, D-188). */}
            <HealthSavingProvider enabled={healthSavingEnabled(process.env)}>
              <Questionnaire />
            </HealthSavingProvider>
          </Suspense>
        </article>
      </div>
    </div>
  );
}
