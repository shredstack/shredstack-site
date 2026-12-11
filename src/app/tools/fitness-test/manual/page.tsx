import type { Metadata } from "next";
import { HealthSavingProvider } from "@/components/tools/fitness-test/health/HealthSaving";
import { healthSavingEnabled } from "@/lib/fitness-profile/health/config";
import Link from "next/link";
import { Suspense } from "react";
import { getTool, toolPath } from "@/data/tools";
import { ToolBreadcrumb } from "@/components/tools/ToolPage";
import { ManualEntry } from "@/components/tools/fitness-test/manual/ManualEntry";

const tool = getTool("fitness-test")!;

// Shows the athlete's own numbers, so it isn't indexed.
export const metadata: Metadata = {
  title: "Enter or edit your numbers | How Fit Are You?",
  description: "Type in your lifts, benchmarks and where you are on each gymnastics movement, and see how you compare.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/** Manual entry (D-058): docs/how-fit-are-you/product.md#manual-entry-enter-or-edit-your-numbers */
export default function Page() {
  return (
    <div className="py-12 md:py-16">
      <div className="section-container">
        <article className="mx-auto max-w-4xl">
          <ToolBreadcrumb tool={tool} extra="Enter your numbers" />
          <h1 className="text-4xl font-bold text-white md:text-5xl">Enter or edit your numbers</h1>
          <p className="mt-3 mb-8 text-lg text-surface-300">
            No PushPress history? Type in what you know: a few lifts, a benchmark or two, and where you are on each movement. Add as much or as little as you like.{" "}
            <Link href={`${toolPath(tool)}/methodology#privacy`} className="text-accent-400 hover:text-accent-300">
              Privacy
            </Link>
          </p>
          <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl border border-surface-700 bg-surface-800/40" aria-label="Loading your entries" />}>
            {/* Saving health answers: off unless FITNESS_HEALTH_SAVING is "on" on the server (D-167, D-188). */}
            <HealthSavingProvider enabled={healthSavingEnabled(process.env)}>
              <ManualEntry />
            </HealthSavingProvider>
          </Suspense>
        </article>
      </div>
    </div>
  );
}
