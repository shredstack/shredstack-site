import type { Metadata } from "next";
import Link from "next/link";
import { buildMetadata } from "@/lib/seo";
import { POLICY_PATH } from "@/lib/fitness-profile/athlete/copy";
import { EARLY_MIN_N } from "@/lib/fitness-test/config";

/*
 * Consumer Health Data Privacy Policy for "How Fit Are You?" (Phase 2c; docs/how-fit-are-you/data-and-privacy.md).
 * DRAFT: written from research.md §7 for Sarah and a privacy lawyer to review. It isn't legal advice and
 * isn't in force until reviewed; the banner below says so. Keep it in step with data-and-privacy.md: any new
 * stored field updates both in the same change.
 */

// Bump when the policy text below changes.
const LAST_UPDATED = "2026-12-11";

export const metadata: Metadata = buildMetadata({
  title: "Consumer Health Data Privacy Policy",
  description: "What the How Fit Are You? tool saves, why, for how long, and how to delete it.",
  path: POLICY_PATH,
  noindex: true,
});

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-3 text-2xl font-bold text-white">{title}</h2>
      <div className="space-y-3 leading-relaxed text-surface-300">{children}</div>
    </section>
  );
}

export default function HealthDataPrivacyPage() {
  return (
    <div className="py-16">
      <div className="section-container max-w-3xl">
        <header className="mb-10">
          <h1 className="mb-4 text-4xl font-bold text-white">
            <span className="text-gradient-rainbow">Consumer Health Data Privacy Policy</span>
          </h1>
          <p className="text-surface-400">Last updated: {new Date(`${LAST_UPDATED}T00:00:00`).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}</p>
          <p className="mt-4 rounded-lg border border-amber-400/40 bg-amber-400/10 p-3 text-sm text-amber-100">
            Draft: this policy is waiting for a privacy lawyer&apos;s review and may change before it takes effect.
          </p>
        </header>

        <div className="space-y-10">
          <Section title="What this covers">
            <p>
              This policy covers the data ShredStack LLC keeps from the{" "}
              <Link href="/tools/fitness-test" className="text-accent-400 underline hover:text-accent-300">
                &ldquo;How Fit Are You?&rdquo;
              </Link>{" "}
              tool: the test week, a training history you import, numbers you type in, a short questionnaire, and optional health and habit answers. Some of it can count as consumer health data under laws
              such as Washington&apos;s My Health My Data Act and Nevada&apos;s SB 370, so we treat all of it that way.
            </p>
          </Section>

          <Section title="Nothing is saved unless you say yes">
            <p>
              Your results are worked out in your browser, and you see them whether or not you save anything. Before anything is saved, the tool asks a plain yes-or-no question,
              with neither answer picked for you. If you say no, nothing about you is sent to us. You can change your answer, or delete what was saved, at any time from your
              results.
            </p>
            <p>We don&apos;t save anything from anyone under 13. If you tell us you&apos;re under 13, nothing is saved.</p>
          </Section>

          <Section title="What we keep, if you say yes">
            <ul className="list-disc space-y-2 pl-5">
              <li>A random id made by your browser. It isn&apos;t linked to your name, email or device details.</li>
              <li>About you: sex, age group (and exact age if you gave it), bodyweight if you gave it, and your units.</li>
              <li>How you train, if you answer the questionnaire: the kind of training you do, how many days a week, and how long you&apos;ve trained.</li>
              <li>
                Your results: lift sets (lift, reps, load, whether it was a max effort), benchmark and Open scores with their division, and where you are on each movement&apos;s
                scaling ladder, each with the <strong className="text-white">month</strong> only, never the day.
              </li>
              <li>Which way you used the tool (test week, import, or answers you typed in or gave to the questionnaire), and the versions of our scoring model and movement library.</li>
              <li>If you link your profile to a ShredStack account (optional, below): which account it&apos;s linked to, and when you agreed to the link.</li>
            </ul>
          </Section>

          <Section title="What we never keep">
            <p>
              Your name, your email with your answers (if you link a ShredStack account, your email stays in that account and is never copied into your answers, results or the
              community percentiles), comments or notes, workout descriptions, workout ids, gym names, PushPress ids, exact dates, or your IP address. A training file you import is read in your browser; only the results listed above are saved.
            </p>
          </Section>

          <Section title="Why we keep it">
            <p>
              To build fairer comparisons for everyone: percentiles from real athletes of your sex and age group, published only for groups of at least {EARLY_MIN_N} people, and to improve
              the tool. We don&apos;t sell it, use it for ads, or share it with anyone else.
            </p>
            <p>
              Those percentiles are rebuilt every night from logged results you imported, never from numbers you typed in. What&apos;s published is group percentiles only: no
              random id, no individual result, no notes and no dates. Only the middle of a small group is published, so no published value has fewer than 5 people beyond it.
            </p>
          </Section>

          <Section title="Linking to a ShredStack account (optional)">
            <p>
              If you sign in with your email (we send you a sign-in link; there&apos;s no password), you can link your saved profile to your ShredStack account, so you can get it
              back on another device. Linking asks its own yes-or-no question first, and only once saving is on. Your email stays in your account: it&apos;s never added to your
              answers or results, and linking doesn&apos;t change what counts in the community percentiles.
            </p>
            <p>
              Each account links to one profile. If your account already has a different one, nothing is combined: you choose which profile to keep on that browser. Signing out
              keeps everything on your device and keeps the link. Answers you save later from a linked browser are linked too.
            </p>
            <p>
              On another device, signing in gets back your saved answers and &ldquo;About you&rdquo;. An imported training history isn&apos;t stored as a file, so you import it again
              there to see its results.
            </p>
          </Section>

          <Section title="Health and habit answers (optional, separate)">
            <p className="rounded-lg border border-amber-400/40 bg-amber-400/10 p-3 text-sm text-amber-100">
              Draft: this part describes saving that isn&apos;t switched on yet. It waits for the same legal review.
            </p>
            <p>
              The &ldquo;Health and habits&rdquo; section (resting heart rate, blood pressure, waist and height, sleep, exercise, nicotine, optional lab results, and nutrition
              habits) works in your browser and sends nothing by default. It isn&apos;t shown to anyone under 18. &ldquo;Clear my health answers on this device&rdquo; removes them
              from your browser.
            </p>
            <p>
              Saving them asks its own yes-or-no question, separate from the one above and only after a yes to it, with neither answer picked for you. With a yes we keep the
              answers in that section (numbers and fixed choices only, never free text) under the same random id, not linked to your name or email, and the version of the question
              you agreed to. A third, separate tick box, never pre-ticked, records whether you agree to them being used, not linked to your name or email, to improve how the tool
              estimates fitness; nothing uses them for that yet, and we&apos;ll ask again before anything does. Health answers are never used in the community percentiles, never
              sent to analytics or advertising, never sold, and never change your CrossFitter results. If you have no run time, your browser uses your exercise and body
              answers to show a rough cardio estimate; that estimate isn&apos;t saved or sent.
            </p>
            <p>
              Stopping saving deletes the saved copy. &ldquo;Delete my data&rdquo; and the 36-month clean-up delete them with everything else. If you link an account, getting
              your profile back on another device brings them back only if you agreed to the current version of the question.
            </p>
          </Section>

          <Section title="Who handles it for us">
            <p>Two service providers process it on our behalf: Vercel (hosting) and Neon (the database). No analytics or advertising scripts run on the tool&apos;s pages.</p>
          </Section>

          <Section title="How long we keep it">
            <p>
              Until you delete it. A job that runs every day deletes everything saved under an id that has had no activity for 36 months. Once your data is deleted, the next
              night&apos;s percentiles are built without it; the few earlier versions we keep for repairs hold group percentiles only, nothing that points to you. Test-week results saved before this
              question existed, and never confirmed since, are deleted 36 months after they were last updated. A profile linked to an account follows the same rule (signing in and
              getting your profile back count as activity), and its link is deleted with it.
            </p>
          </Section>

          <Section title="Your choices and rights">
            <ul className="list-disc space-y-2 pl-5">
              <li>
                <strong className="text-white">Delete:</strong> &ldquo;Delete my data&rdquo; on any results page removes everything saved from your browser, on every path, and
                turns saving off.
              </li>
              <li>
                <strong className="text-white">See what&apos;s kept:</strong> everything we save is also in your browser, on the pages where you entered it.
              </li>
              <li>
                <strong className="text-white">Withdraw:</strong> turning saving off stops anything new from being saved. Stopping saving health answers also deletes their
                saved copy.
              </li>
              <li>
                <strong className="text-white">Unlink:</strong> &ldquo;Unlink&rdquo; removes the link to your account; your answers stay saved, without your email. &ldquo;Delete
                my data&rdquo; deletes them and the link. If you got your profile on another device, that device stops saving it once it&apos;s deleted, and asks you again first.
              </li>
              <li>
                Questions, or a request we should handle for you (for example, an appeal under Washington or Nevada law):{" "}
                <Link href="/contact" className="text-accent-400 underline hover:text-accent-300">
                  contact us
                </Link>
                . Because we don&apos;t know who you are, we may ask you to make the request from the same browser.
              </li>
            </ul>
          </Section>

          <Section title="Changes">
            <p>If we change what we keep or why, we update this page and ask you again before saving anything under the new terms.</p>
          </Section>
        </div>
      </div>
    </div>
  );
}
