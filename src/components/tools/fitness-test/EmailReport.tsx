"use client";

import { useState } from "react";
import { TEST_IDS, type TestId } from "@/lib/fitness-test/config";
import type { TestInput } from "@/lib/fitness-test/scoring";
import type { StoredProfile, Units } from "./storage";
import { inputClass } from "./ui";

/**
 * "Email me my results": sends the full report (every test, the profile, the retest date) to
 * any address. No account: the results go up with the request and nothing is stored.
 */
export function EmailReport({
  event,
  anonId,
  profile,
  units,
  inputs,
  showEstimate,
  retestMonths,
  defaultEmail,
  honeypot,
}: {
  event: string;
  anonId: string;
  profile: StoredProfile;
  units: Units;
  inputs: Partial<Record<TestId, TestInput>>;
  showEstimate: boolean;
  retestMonths: number;
  defaultEmail?: string;
  honeypot: string;
}) {
  const [email, setEmail] = useState(defaultEmail ?? "");
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [sentTo, setSentTo] = useState("");
  const [error, setError] = useState("");
  const count = TEST_IDS.filter((id) => inputs[id]).length;

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus("sending");
    setError("");
    try {
      const { division, ...rest } = profile;
      const res = await fetch("/api/fitness-test/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          event,
          anonId,
          profile: { sex: rest.sex, age: rest.age, ageGroup: rest.ageGroup, bodyweightLb: rest.bodyweightLb },
          division,
          units,
          showEstimate,
          retestMonths,
          results: TEST_IDS.filter((id) => inputs[id]).map((id) => inputs[id]),
          website: honeypot,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Couldn't send the email");
      setSentTo(email);
      setStatus("sent");
    } catch (err) {
      setStatus("error");
      setError(err instanceof Error ? err.message : "Couldn't send the email");
    }
  };

  return (
    <div className="rounded-2xl border border-accent-500/30 bg-accent-500/5 p-5">
      <h3 className="text-lg font-bold text-white">Email me my results</h3>
      {status === "sent" ? (
        <div className="mt-2 space-y-2 text-sm">
          <p className="text-green-300" aria-live="polite">
            Sent to <strong className="text-white">{sentTo}</strong>. It can take a minute; check spam if it doesn&apos;t show up.
          </p>
          <button type="button" onClick={() => setStatus("idle")} className="font-medium text-accent-400 hover:text-accent-300">
            Send an updated copy
          </button>
        </div>
      ) : (
        <form onSubmit={send} className="mt-2 space-y-3">
          <p className="text-sm text-surface-300">
            Your full report in your inbox: {count === 5 ? "all five tests" : `the ${count} ${count === 1 ? "test" : "tests"} you've logged`}, community percentiles, 2003 points
            {count >= 3 ? ", your weakest link and profile shape" : ""}, plus your retest date as a calendar file. No account needed, and we don&apos;t save your address or add
            it to any list.
          </p>
          <label htmlFor="ft-report-email" className="sr-only">
            Email
          </label>
          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              id="ft-report-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className={inputClass}
            />
            <button type="submit" disabled={status === "sending"} className="btn-primary shrink-0 disabled:opacity-60">
              {status === "sending" ? "Sending…" : "Email my results"}
            </button>
          </div>
          {error && (
            <p role="alert" className="text-sm text-red-300">
              {error}
            </p>
          )}
        </form>
      )}
    </div>
  );
}
