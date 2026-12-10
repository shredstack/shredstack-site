"use client";

import Link from "next/link";
import { useState } from "react";
import { AGE_GROUPS, EARLY_MIN_N, HARD_LIMITS, MIN_N } from "@/lib/fitness-test/config";
import { ageGroupFor, kgToLb, lbToKg, parseProfile, type AthleteProfile } from "@/lib/fitness-test/scoring";
import type { Division, StoredProfile, Units } from "./storage";
import { Checkbox, NumberField, Segmented, SelectField, inputClass, labelClass } from "./ui";

export function ProfileForm({
  initial,
  units,
  onUnits,
  onSave,
  onCancel,
}: {
  initial?: StoredProfile;
  units: Units;
  onUnits: (u: Units) => void;
  onSave: (p: StoredProfile, honeypot: string) => void;
  onCancel?: () => void;
}) {
  const [sex, setSex] = useState<AthleteProfile["sex"] | undefined>(initial?.sex);
  const [age, setAge] = useState(initial?.age !== undefined ? String(initial.age) : "");
  const [ageGroup, setAgeGroup] = useState<string>(initial?.ageGroup ?? "");
  const [bw, setBw] = useState(initial?.bodyweightLb !== undefined ? String(units === "kg" ? lbToKg(initial.bodyweightLb) : initial.bodyweightLb) : "");
  const [division, setDivision] = useState<Division>(initial?.division ?? "rx");
  const [website, setWebsite] = useState("");
  const [errors, setErrors] = useState<string[]>([]);

  const ageNum = age.trim() === "" ? undefined : Number(age);
  const derivedGroup = ageNum !== undefined && Number.isInteger(ageNum) && ageNum >= HARD_LIMITS.age.min && ageNum <= HARD_LIMITS.age.max ? ageGroupFor(ageNum) : undefined;

  const switchUnits = (u: Units) => {
    if (u === units) return;
    const n = Number(bw);
    if (bw.trim() !== "" && Number.isFinite(n)) setBw(String(u === "kg" ? lbToKg(n) : Math.round(kgToLb(n))));
    onUnits(u);
  };

  const submit = () => {
    const bwNum = bw.trim() === "" ? undefined : Number(bw);
    const bodyweightLb = bwNum === undefined ? undefined : units === "kg" ? kgToLb(bwNum) : bwNum;
    const parsed = parseProfile({ sex, age: ageNum, ageGroup: derivedGroup ?? ageGroup, bodyweightLb });
    if (!parsed.profile) {
      setErrors(parsed.errors);
      return;
    }
    setErrors([]);
    onSave({ ...parsed.profile, division }, website);
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      noValidate
      className="space-y-5"
    >
      <Segmented
        label="Compare me with"
        value={sex}
        options={[
          { value: "female", label: "Women" },
          { value: "male", label: "Men" },
        ]}
        onChange={setSex}
      />
      <p className="-mt-3 text-xs text-surface-400">Used only to pick the group you&apos;re ranked against, since the tests use different loads and standards.</p>

      <div className="grid gap-4 sm:grid-cols-2">
        <NumberField label="Age" value={age} onChange={setAge} required={false} hint="Or pick your age group." />
        <SelectField
          label="Age group"
          value={derivedGroup ?? ageGroup}
          options={[{ value: "", label: "Choose…" }, ...AGE_GROUPS.map((g) => ({ value: g.key as string, label: g.label }))]}
          onChange={(v) => {
            setAgeGroup(v);
            if (derivedGroup && v !== derivedGroup) setAge("");
          }}
          hint="Same groups as the Open."
        />
      </div>

      <div>
        <div className="flex items-end justify-between gap-3">
          <span className={labelClass}>Units for loads and bodyweight</span>
          <div className="flex overflow-hidden rounded-lg border border-surface-600 text-sm" role="group" aria-label="Units">
            {(["lb", "kg"] as Units[]).map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => switchUnits(u)}
                aria-pressed={units === u}
                className={`px-4 py-2 font-semibold ${units === u ? "bg-accent-500/20 text-white" : "text-surface-300 hover:text-white"}`}
              >
                {u}
              </button>
            ))}
          </div>
        </div>
        <div className="mt-3">
          <NumberField label="Bodyweight" suffix={units} decimal value={bw} onChange={setBw} required={false} hint="Adds bodyweight ratios. Stored only if you enter it." />
        </div>
      </div>

      <Segmented
        label="How are you doing the tests?"
        value={division}
        options={[
          { value: "rx", label: "RX" },
          { value: "scaled", label: "Scaled" },
          { value: "masters", label: "Masters 55+" },
        ]}
        onChange={setDivision}
      />
      <p className="-mt-3 text-xs text-surface-400">Only sets the starting choices on each test. You pick the exact variation per movement.</p>

      {/* Honeypot: hidden from people, tempting to bots. */}
      <div className="absolute -left-[9999px] h-px w-px overflow-hidden" aria-hidden="true">
        <label>
          Website
          <input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} className={inputClass} />
        </label>
      </div>

      {errors.length > 0 && (
        <ul role="alert" className="list-disc space-y-1 rounded-lg border border-red-500/30 bg-red-500/10 p-3 pl-7 text-sm text-red-300">
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap gap-3">
        <button type="submit" className="btn-primary">
          {initial ? "Save profile" : "Continue to the tests"}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} className="btn-secondary">
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

/**
 * The community opt-out. On by default, shown before anything is sent (under the profile form on
 * first run) and again under "Save & privacy". Unticking deletes what this browser shared.
 */
export function ContributeCheckbox({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <Checkbox checked={checked} onChange={onChange}>
      <strong className="text-white">Add my anonymized results to the community percentiles.</strong>{" "}
      <span className="text-surface-300">
        On by default, because every result makes the percentiles better for the next athlete. Stored: sex, age group, bodyweight if you gave it, and your scores. Never
        your name or email. Untick anytime: your shared results are deleted and stay on this device only. Percentiles show from n = {EARLY_MIN_N} as an early read and
        are full from n = {MIN_N}.
      </span>
    </Checkbox>
  );
}

export type SessionState ={ status: "unknown" } | { status: "anonymous" } | { status: "signed-in"; email: string };

export function PrivacyPanel({
  session,
  contribute,
  onContribute,
  syncNote,
  onSignOut,
  onDeleteAll,
  onExport,
  hasResults,
}: {
  session: SessionState;
  contribute: boolean;
  onContribute: (v: boolean) => void;
  syncNote: string | null;
  onSignOut: () => void;
  onDeleteAll: () => void;
  onExport: () => void;
  hasResults: boolean;
}) {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [error, setError] = useState("");

  const signIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus("sending");
    setError("");
    try {
      const res = await fetch("/api/smart-cfd/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, redirectTo: "/tools/fitness-test" }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Couldn't send the link");
      setStatus("sent");
    } catch (err) {
      setStatus("error");
      setError(err instanceof Error ? err.message : "Couldn't send the link");
    }
  };

  const signedIn = session.status === "signed-in";

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-surface-700 bg-surface-800/60 p-4">
        <ContributeCheckbox checked={contribute} onChange={onContribute} />
        {syncNote && (
          <p className="mt-3 text-sm text-surface-300" aria-live="polite">
            {syncNote}
          </p>
        )}
      </div>

      <div className="rounded-xl border border-surface-700 bg-surface-800/60 p-4">
        <h3 className="font-semibold text-white">Keep your history across devices and years (optional)</h3>
        {signedIn ? (
          <div className="mt-2 space-y-2 text-sm text-surface-300">
            <p>
              Signed in as <strong className="text-white">{session.email}</strong>. Your results sync to your account so next year&apos;s retest can compare against this one.
            </p>
            <button type="button" onClick={onSignOut} className="font-medium text-accent-400 hover:text-accent-300">
              Sign out
            </button>
          </div>
        ) : status === "sent" ? (
          <p className="mt-2 text-sm text-green-300">Check your email for a sign-in link (it expires in 15 minutes). Your results on this device come with you.</p>
        ) : (
          <form onSubmit={signIn} className="mt-2 space-y-3">
            <p className="text-sm text-surface-300">
              Sign in to sync your results to other devices and compare next year&apos;s retest. No password: this emails you a sign-in link, not your results.{" "}
              <a href="#ft-email" className="text-accent-400 underline hover:text-accent-300">
                Just want your results by email?
              </a>
            </p>
            <label htmlFor="ft-email" className="sr-only">
              Email
            </label>
            <div className="flex flex-col gap-3 sm:flex-row">
              <input
                id="ft-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className={inputClass}
              />
              <button type="submit" disabled={status === "sending"} className="btn-secondary shrink-0 disabled:opacity-60">
                {status === "sending" ? "Sending…" : "Email me a sign-in link"}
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

      <p className="text-sm text-surface-400">
        Imported a profile from your training history? It stays in your browser too. A link import is held encrypted for at most 30 minutes and deleted when you open it, and
        sharing it with the community is off by default (derived data points only).{" "}
        <Link href="/tools/fitness-test/methodology#privacy" className="text-accent-400 underline hover:text-accent-300">
          Details
        </Link>
      </p>

      <div className="flex flex-wrap gap-x-6 gap-y-3 text-sm">
        {hasResults && (
          <button type="button" onClick={onExport} className="font-medium text-accent-400 hover:text-accent-300">
            Download my data (JSON)
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            const msg = signedIn
              ? "Delete all your fitness test data from ShredStack (every event) and this device? This can't be undone."
              : "Clear your fitness test data from this device (and any results you added to the community)? This can't be undone.";
            if (window.confirm(msg)) onDeleteAll();
          }}
          className="font-medium text-surface-400 hover:text-red-300"
        >
          {signedIn ? "Delete all my data" : "Clear my data"}
        </button>
      </div>
    </div>
  );
}
