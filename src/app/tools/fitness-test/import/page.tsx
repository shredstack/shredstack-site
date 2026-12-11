import type { Metadata } from "next";
import { HealthSavingProvider } from "@/components/tools/fitness-test/health/HealthSaving";
import { healthSavingEnabled } from "@/lib/fitness-profile/health/config";
import { ImportFlow } from "@/components/tools/fitness-test/import/ImportFlow";
import { ImportPageShell } from "@/components/tools/fitness-test/import/ImportPageShell";

// The page can show an imported profile, so it isn't indexed (next.config also sends X-Robots-Tag,
// Referrer-Policy: no-referrer and Cache-Control: no-store for /tools/fitness-test/import/*).
export const metadata: Metadata = {
  title: "Import your fitness profile | How Fit Are You?",
  description: "Upload the fitness profile Claude exported from your PushPress history and see where you stand on every movement.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function Page() {
  return (
    <ImportPageShell>
      {/* Saving health answers: off unless FITNESS_HEALTH_SAVING is "on" on the server (D-167, D-188). */}
            <HealthSavingProvider enabled={healthSavingEnabled(process.env)}>
              <ImportFlow />
            </HealthSavingProvider>
    </ImportPageShell>
  );
}
