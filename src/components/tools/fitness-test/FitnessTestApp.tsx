"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CURRENT_EVENT, TEST_IDS, type TestId } from "@/lib/fitness-test/config";
import { ageGroupLabel, type TestPercentiles } from "@/lib/fitness-test/percentile";
import { formatNumber, lbToKg, scoreTest, type TestInput } from "@/lib/fitness-test/scoring";
import { buildSummary } from "@/lib/fitness-test/summary";
import { EmailReport } from "./EmailReport";
import { ContributeCheckbox, PrivacyPanel, ProfileForm, type SessionState } from "./Panels";
import type { PercentileState } from "./ResultPanel";
import { clearState, countMetric, downloadFile, freshState, loadState, saveState, type StoredEntry, type StoredProfile, type StoredState } from "./storage";
import { Summary } from "./Summary";
import { TestCard } from "./TestCard";
import { Checkbox } from "./ui";

const EVENT = CURRENT_EVENT.slug;

interface ServerSubmission {
  event: string;
  profile: Omit<StoredProfile, "division">;
  contribute: boolean;
  results: { test: TestId; input: TestInput; updatedAt: string }[];
}

/** Merge the account's history into this device: the newest copy of each test wins. */
function mergeServer(local: StoredState, subs: ServerSubmission[]): StoredState {
  const next: StoredState = { ...local, events: { ...local.events } };
  for (const sub of subs) {
    const ev = { ...(next.events[sub.event] ?? {}) };
    for (const r of sub.results) {
      const mine = ev[r.test];
      if (!mine || new Date(r.updatedAt) > new Date(mine.savedAt)) ev[r.test] = { input: r.input, savedAt: r.updatedAt };
    }
    next.events[sub.event] = ev;
    if (sub.event === EVENT && !local.profile) {
      next.profile = { ...sub.profile, division: "rx" };
      next.contribute = sub.contribute;
    }
  }
  return next;
}

function percentileUrl(profile: StoredProfile, input: TestInput): string {
  const s = scoreTest(input, profile.bodyweightLb);
  const q = new URLSearchParams({ test: String(input.test), sex: profile.sex, age_group: profile.ageGroup, variant_key: s.variantKey, score: String(s.score) });
  for (const [k, v] of Object.entries(s.components)) q.set(k, String(v));
  return `/api/fitness-test/percentile?${q}`;
}

export function FitnessTestApp() {
  const [state, setState] = useState<StoredState | null>(null);
  const [session, setSession] = useState<SessionState>({ status: "unknown" });
  const [editingProfile, setEditingProfile] = useState(false);
  const [started, setStarted] = useState(false);
  const [states, setStates] = useState<Partial<Record<TestId, PercentileState>>>({});
  const [syncNote, setSyncNote] = useState<string | null>(null);
  const honeypot = useRef("");
  const fetched = useRef<Partial<Record<TestId, string>>>({});

  // Load this device's data, then the account's (if signed in).
  useEffect(() => {
    const local = loadState();
    setState(local);
    fetch("/api/fitness-test/me")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { authenticated: boolean; email: string; submissions: ServerSubmission[] } | null) => {
        if (data?.authenticated) {
          setSession({ status: "signed-in", email: data.email });
          setState((s) => (s ? mergeServer(s, data.submissions) : s));
        } else setSession({ status: "anonymous" });
      })
      .catch(() => setSession({ status: "anonymous" }));
  }, []);

  useEffect(() => {
    if (state) saveState(state);
  }, [state]);

  const entries = useMemo(() => (state?.events[EVENT] ?? {}) as Partial<Record<TestId, StoredEntry>>, [state]);
  const inputs = useMemo(() => {
    const out: Partial<Record<TestId, TestInput>> = {};
    for (const id of TEST_IDS) if (entries[id]) out[id] = entries[id]!.input;
    return out;
  }, [entries]);

  // Server sync: signed-in athletes always (their history); anonymous ones only when opted
  // in. An anonymous opt-out sends contribute=false, which deletes their server rows.
  // lastSync holds the last body sent; "" means nothing of ours is on the server as anonymous.
  const lastSync = useRef<string>("");
  useEffect(() => {
    if (!state?.profile || session.status === "unknown") return;
    const signedIn = session.status === "signed-in";
    if (!signedIn && !state.contribute && lastSync.current === "") return;
    const body = {
      event: EVENT,
      anonId: state.anonId,
      profile: { sex: state.profile.sex, age: state.profile.age, ageGroup: state.profile.ageGroup, bodyweightLb: state.profile.bodyweightLb },
      contribute: state.contribute,
      results: TEST_IDS.filter((id) => inputs[id]).map((id) => inputs[id]),
      website: honeypot.current,
    };
    const key = JSON.stringify(body);
    if (key === lastSync.current) return;
    const t = setTimeout(async () => {
      try {
        const res = await fetch("/api/fitness-test/results", { method: "POST", headers: { "Content-Type": "application/json" }, body: key });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "save failed");
        lastSync.current = !signedIn && !state.contribute ? "" : key;
        setSyncNote(
          data.deleted
            ? "Removed your results from the community data."
            : state.contribute
              ? `Your ${body.results.length === 1 ? "result is" : `${body.results.length} results are`} in the community data.${signedIn ? " Synced to your account." : ""}`
              : "Synced to your account (not added to the community data)."
        );
      } catch {
        setSyncNote("Couldn't reach the server, so your results are saved on this device only for now. They'll sync next time.");
      }
    }, 800);
    return () => clearTimeout(t);
  }, [state?.profile, state?.contribute, state?.anonId, inputs, session.status]);

  // Community percentiles for each saved test (refetched when a result or the profile changes).
  useEffect(() => {
    const profile = state?.profile;
    if (!profile) return;
    for (const id of TEST_IDS) {
      const input = inputs[id];
      if (!input) {
        delete fetched.current[id];
        continue;
      }
      const url = percentileUrl(profile, input);
      if (fetched.current[id] === url) continue;
      fetched.current[id] = url;
      setStates((s) => ({ ...s, [id]: { status: "loading" } }));
      fetch(url, { headers: { "x-ft-anon": state.anonId } })
        .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
        .then((data: { score: TestPercentiles["score"]; components: TestPercentiles["components"] }) => {
          if (fetched.current[id] !== url) return;
          setStates((s) => ({ ...s, [id]: { status: "ready", data: { score: data.score, components: data.components ?? {} } } }));
        })
        .catch(() => {
          if (fetched.current[id] === url) setStates((s) => ({ ...s, [id]: { status: "error" } }));
        });
    }
  }, [inputs, state?.profile, state?.anonId]);

  const update = useCallback((fn: (s: StoredState) => StoredState) => setState((s) => (s ? fn(s) : s)), []);

  const saveResult = (input: TestInput) => {
    update((s) => ({ ...s, events: { ...s.events, [EVENT]: { ...(s.events[EVENT] ?? {}), [input.test]: { input, savedAt: new Date().toISOString() } } } }));
    countMetric("test_saved");
  };

  const removeResult = (test: TestId) => {
    update((s) => {
      const ev = { ...(s.events[EVENT] ?? {}) };
      delete ev[test];
      return { ...s, events: { ...s.events, [EVENT]: ev } };
    });
  };

  const deleteAll = async () => {
    const anonId = state?.anonId ?? "";
    try {
      await fetch("/api/fitness-test/results", { method: "DELETE", headers: { "x-ft-anon": anonId } });
    } catch {
      // Local data is cleared regardless; the server copy can be deleted on the next try.
    }
    clearState();
    lastSync.current = "";
    fetched.current = {};
    setStates({});
    setState(freshState());
    setStarted(false);
    setSyncNote(null);
  };

  const signOut = async () => {
    await fetch("/api/smart-cfd/auth/logout", { method: "POST" }).catch(() => {});
    // The account already holds these results; if this device kept contributing it would
    // upload them again as a new anonymous athlete and count you twice.
    lastSync.current = "";
    update((s) => ({ ...s, contribute: false }));
    setSession({ status: "anonymous" });
    setSyncNote(state?.contribute ? "Signed out. Your account's results stay in the community data; this device has stopped sharing." : null);
  };

  const exportJson = () => {
    if (!state?.profile) return;
    const percentiles: Partial<Record<TestId, TestPercentiles>> = {};
    for (const id of TEST_IDS) {
      const s = states[id];
      if (s?.status === "ready") percentiles[id] = s.data;
    }
    const snapshot = buildSummary({ eventSlug: EVENT, profile: state.profile, inputs, percentiles });
    downloadFile("fitness-profile.json", "application/json", JSON.stringify({ exportedAt: new Date().toISOString(), ...snapshot }, null, 2));
    countMetric("export");
  };

  if (!state) {
    return <div className="h-64 animate-pulse rounded-2xl border border-surface-700 bg-surface-800/40" aria-label="Loading the scorer" />;
  }

  const profile = state.profile;

  if (!profile || editingProfile) {
    return (
      <div className="rounded-2xl border border-surface-700 bg-surface-800/60 p-5 md:p-6">
        {!profile && !started ? (
          <div>
            <h2 className="text-2xl font-bold text-white">Score your test week honestly</h2>
            <p className="mt-2 text-surface-300">
              Log the five &ldquo;How Fit Are You?&rdquo; tests, scaled or RX, in any order across the week. You&apos;ll see how you compare with athletes of your sex, age group
              and exact variation, the original CrossFit points only where they&apos;re a fair comparison, and the profile shape that points at your weakest link.
            </p>
            <p className="mt-2 text-sm text-surface-400">
              Free, no sign-in. Your anonymized scores (no name, no email) feed the community percentiles; you can turn that off before you log anything.{" "}
              <a href="#why-not-the-table" className="text-accent-400 underline hover:text-accent-300">
                Why the original table doesn&apos;t work for most athletes
              </a>
            </p>
            <button type="button" onClick={() => setStarted(true)} className="btn-primary mt-5">
              Start
            </button>
          </div>
        ) : (
          <>
            <h2 className="mb-4 text-xl font-bold text-white">{profile ? "Edit your profile" : "About you"}</h2>
            <ProfileForm
              initial={profile}
              units={state.units}
              onUnits={(units) => update((s) => ({ ...s, units }))}
              onCancel={profile ? () => setEditingProfile(false) : undefined}
              onSave={(p, hp) => {
                honeypot.current = hp;
                update((s) => ({ ...s, profile: p }));
                setEditingProfile(false);
                countMetric("profile_saved");
              }}
            />
            {!profile && (
              <div className="mt-5 rounded-xl border border-surface-700 bg-surface-900/40 p-4">
                <ContributeCheckbox
                  checked={state.contribute}
                  onChange={(v) => {
                    update((s) => ({ ...s, contribute: v }));
                    countMetric(v ? "opt_in" : "opt_out");
                  }}
                />
              </div>
            )}
          </>
        )}
      </div>
    );
  }

  const bw = profile.bodyweightLb
    ? state.units === "kg"
      ? `${formatNumber(lbToKg(profile.bodyweightLb), 1)} kg`
      : `${formatNumber(profile.bodyweightLb, 1)} lb`
    : null;
  const done = TEST_IDS.filter((id) => inputs[id]).length;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-surface-700 bg-surface-800/60 px-4 py-3 text-sm">
        <p className="text-surface-200">
          <span className="font-semibold text-white">{profile.sex === "female" ? "Women" : "Men"}</span> · {ageGroupLabel(profile.ageGroup)}
          {bw && <> · {bw}</>} · {profile.division === "masters" ? "Masters 55+" : profile.division === "scaled" ? "Scaled" : "RX"} · {state.units}
        </p>
        <button type="button" onClick={() => setEditingProfile(true)} className="font-medium text-accent-400 hover:text-accent-300">
          Edit profile
        </button>
      </div>

      <section aria-labelledby="ft-tests">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="ft-tests" className="text-2xl font-bold text-white">
            The five tests
          </h2>
          <span className="text-sm text-surface-400">{done} of 5 logged · any order, any day</span>
        </div>
        {profile.sex === "female" && (
          <div className="mt-3 rounded-xl border border-dashed border-rainbow-pink/40 p-3">
            <Checkbox
              checked={state.showEstimate}
              onChange={(v) => {
                update((s) => ({ ...s, showEstimate: v }));
                if (v) countMetric("estimate_on");
              }}
            >
              Show a sex-adjusted estimate of the 2003 points <span className="text-surface-400">(experimental, clearly labeled, not a CrossFit standard)</span>
            </Checkbox>
          </div>
        )}
        <div className="mt-4 space-y-3">
          {TEST_IDS.map((id) => (
            <TestCard
              key={`${id}-${entries[id]?.savedAt ?? "new"}-${state.units}`}
              test={id}
              entry={entries[id]}
              profile={profile}
              units={state.units}
              percentile={states[id] ?? { status: "loading" }}
              showEstimate={state.showEstimate}
              contribute={state.contribute}
              onSave={saveResult}
              onDelete={() => removeResult(id)}
            />
          ))}
        </div>
      </section>

      <section aria-labelledby="ft-summary">
        <h2 id="ft-summary" className="mb-4 text-2xl font-bold text-white">
          Your fitness profile
        </h2>
        <Summary
          inputs={inputs}
          states={states}
          profile={profile}
          units={state.units}
          showEstimate={state.showEstimate}
          retestMonths={state.retestMonths}
          onRetestMonths={(m) => update((s) => ({ ...s, retestMonths: m }))}
        />
        {done > 0 && (
          <div id="ft-email" className="mt-6 scroll-mt-24">
            <EmailReport
              event={EVENT}
              anonId={state.anonId}
              profile={profile}
              units={state.units}
              inputs={inputs}
              showEstimate={state.showEstimate}
              retestMonths={state.retestMonths}
              defaultEmail={session.status === "signed-in" ? session.email : undefined}
              honeypot={honeypot.current}
            />
          </div>
        )}
      </section>

      <section id="ft-privacy" aria-labelledby="ft-privacy-heading" className="scroll-mt-24">
        <h2 id="ft-privacy-heading" className="mb-4 text-2xl font-bold text-white">
          Save &amp; privacy
        </h2>
        <PrivacyPanel
          session={session}
          contribute={state.contribute}
          onContribute={(v) => {
            update((s) => ({ ...s, contribute: v }));
            countMetric(v ? "opt_in" : "opt_out");
            if (!v && session.status !== "signed-in") {
              // Opting out removes anything this browser contributed, including on earlier visits.
              lastSync.current = "";
              fetch("/api/fitness-test/results", { method: "DELETE", headers: { "x-ft-anon": state.anonId } })
                .then((res) => setSyncNote(res.ok ? "Removed your results from the community data." : null))
                .catch(() => setSyncNote("Couldn't reach the server to remove your shared results. Try again in a moment."));
            }
          }}
          syncNote={syncNote}
          onSignOut={signOut}
          onDeleteAll={deleteAll}
          onExport={exportJson}
          hasResults={done > 0}
        />
      </section>
    </div>
  );
}
