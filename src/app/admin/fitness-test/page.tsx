"use client";

import { useCallback, useEffect, useState } from "react";
import { EARLY_MIN_N, MIN_N, TESTS, type TestId } from "@/lib/fitness-test/config";
import { adminHeaders, signOutAndReload } from "@/lib/admin-client";

interface Stats {
  totals: { source: string; contribute: boolean; submissions: number }[];
  buckets: { testId: number; variantKey: string; sex: string; n: number; seedN: number; total: number }[];
  flagged: { id: number; testId: number; variantKey: string; score: number; raw: unknown; flagReason: string | null; sex: string; ageGroup: string; bodyweightLb: number | null; source: string }[];
  seeds: { source: string; athletes: number }[];
  daily: { day: string; event: string; count: number }[];
}

const SAMPLE = [
  "athlete,sex,age,bodyweight_lb,test,variant,load_lb,reps,squat_lowest,time,thruster_lb",
  "a1,F,37,140,1,kipping_or_butterfly,105,14,,,",
  "a1,F,37,140,5,pullup,,,,7:41,55",
].join("\n");

export default function FitnessTestAdmin() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState("");
  const [label, setLabel] = useState("");
  const [csv, setCsv] = useState("");
  const [importResult, setImportResult] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [replace, setReplace] = useState(false);

  const load = useCallback(async () => {
    setError("");
    const res = await fetch("/api/admin/fitness-test", { headers: adminHeaders() });
    if (res.status === 401) return signOutAndReload();
    const data = await res.json();
    if (!res.ok) setError(data.error ?? "Failed to load");
    else setStats(data);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const seed = async (dryRun: boolean) => {
    setBusy(true);
    setImportResult("");
    const res = await fetch("/api/admin/fitness-test/seed", {
      method: "POST",
      headers: adminHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ label, csv, dryRun, replace }),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) return setImportResult(`Error: ${data.error}`);
    const errs = (data.errors ?? []) as { line: number; message: string }[];
    setImportResult(
      `${dryRun ? "Dry run" : "Imported"}: ${data.athletes} athletes, ${data.results} results${data.flagged ? `, ${data.flagged} flagged` : ""}${data.replaced ? ` (replaced ${data.replaced} earlier athletes)` : ""}.` +
        (errs.length ? `\n${errs.length} rows skipped:\n${errs.map((e) => `  line ${e.line}: ${e.message}`).join("\n")}` : "")
    );
    if (!dryRun) load();
  };

  const removeSeed = async (source: string) => {
    const l = source.replace(/^seed:/, "");
    if (!window.confirm(`Delete every row imported as ${source}?`)) return;
    await fetch(`/api/admin/fitness-test/seed?label=${encodeURIComponent(l)}`, { method: "DELETE", headers: adminHeaders() });
    load();
  };

  const review = async (id: number, action: "approve" | "delete") => {
    await fetch("/api/admin/fitness-test", { method: "PATCH", headers: adminHeaders({ "Content-Type": "application/json" }), body: JSON.stringify({ id, action }) });
    load();
  };

  const dailyByEvent = new Map<string, number>();
  for (const d of stats?.daily ?? []) dailyByEvent.set(d.event, (dailyByEvent.get(d.event) ?? 0) + d.count);

  return (
    <div className="section-container space-y-10 py-10">
      <div>
        <h1 className="text-3xl font-bold text-white">“How Fit Are You?” scorer</h1>
        <p className="mt-1 text-surface-400">Aggregates only. Seed rows are counted in n and marked here. A bucket shows an early read from n ≥ {EARLY_MIN_N} (all ages) and a full percentile from n ≥ {MIN_N}. Bench, deadlift and Tabata squat percentiles pool every variant of their test.</p>
        {error && <p className="mt-3 text-red-400">{error}</p>}
      </div>

      {stats && (
        <>
          <section>
            <h2 className="text-xl font-semibold text-white">Submissions</h2>
            <table className="mt-3 text-sm">
              <thead className="text-surface-400">
                <tr>
                  <th className="pr-6 text-left">Source</th>
                  <th className="pr-6 text-left">Contributing</th>
                  <th className="text-right">Athletes</th>
                </tr>
              </thead>
              <tbody className="text-surface-200">
                {stats.totals.map((t) => (
                  <tr key={`${t.source}-${t.contribute}`}>
                    <td className="pr-6">{t.source}</td>
                    <td className="pr-6">{t.contribute ? "yes" : "no"}</td>
                    <td className="text-right">{t.submissions}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-white">Funnel, last 30 days</h2>
            <p className="text-sm text-surface-400">First-party daily counts from production (no identifiers). Local-only athletes are counted here even though their results aren&apos;t stored.</p>
            <ul className="mt-2 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
              {[...dailyByEvent.entries()].map(([event, count]) => (
                <li key={event} className="rounded-lg border border-surface-700 p-3">
                  <span className="block text-surface-400">{event}</span>
                  <span className="text-xl font-bold text-white">{count}</span>
                </li>
              ))}
              {dailyByEvent.size === 0 && <li className="text-surface-400">No events yet.</li>}
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-white">Buckets (all ages)</h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-surface-400">
                  <tr>
                    <th className="pr-4">Test</th>
                    <th className="pr-4">Variant key</th>
                    <th className="pr-4">Sex</th>
                    <th className="pr-4 text-right">n (opted in)</th>
                    <th className="pr-4 text-right">of which seed</th>
                    <th className="text-right">All rows</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-800 text-surface-200">
                  {stats.buckets.map((b) => (
                    <tr key={`${b.variantKey}-${b.sex}`}>
                      <td className="pr-4">{TESTS[b.testId as TestId]?.short ?? b.testId}</td>
                      <td className="pr-4 font-mono text-xs">{b.variantKey}</td>
                      <td className="pr-4">{b.sex}</td>
                      <td className={`pr-4 text-right ${b.n >= MIN_N ? "text-green-300" : b.n >= EARLY_MIN_N ? "text-yellow-200" : ""}`}>{b.n}</td>
                      <td className="pr-4 text-right text-yellow-200">{b.seedN || ""}</td>
                      <td className="text-right text-surface-400">{b.total}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-white">Flagged results ({stats.flagged.length})</h2>
            <p className="text-sm text-surface-400">Unusual but possible values, excluded from percentiles until approved.</p>
            <ul className="mt-3 space-y-2 text-sm">
              {stats.flagged.map((f) => (
                <li key={f.id} className="rounded-lg border border-surface-700 p-3">
                  <p className="text-surface-200">
                    T{f.testId} · {f.sex} {f.ageGroup} {f.bodyweightLb ? `· ${f.bodyweightLb} lb` : ""} · <span className="font-mono text-xs">{f.variantKey}</span> · score {f.score}
                    {f.source !== "user" && <span className="text-yellow-200"> · {f.source}</span>}
                  </p>
                  <p className="text-yellow-200">{f.flagReason}</p>
                  <p className="font-mono text-xs text-surface-400">{JSON.stringify(f.raw)}</p>
                  <div className="mt-2 flex gap-4">
                    <button type="button" onClick={() => review(f.id, "approve")} className="text-green-300 hover:text-green-200">
                      Approve (count it)
                    </button>
                    <button type="button" onClick={() => review(f.id, "delete")} className="text-red-300 hover:text-red-200">
                      Delete
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-white">Seed imports</h2>
            <ul className="mt-2 space-y-1 text-sm text-surface-200">
              {stats.seeds.map((s) => (
                <li key={s.source}>
                  {s.source}: {s.athletes} athletes{" "}
                  <button type="button" onClick={() => removeSeed(s.source)} className="ml-2 text-red-300 hover:text-red-200">
                    delete batch
                  </button>
                </li>
              ))}
              {stats.seeds.length === 0 && <li className="text-surface-400">None yet.</li>}
            </ul>
          </section>
        </>
      )}

      <section className="max-w-3xl">
        <h2 className="text-xl font-semibold text-white">Import seed CSV</h2>
        <p className="mt-1 text-sm text-surface-400">
          Only anonymized results you have consent to use (e.g. a gym leaderboard). One row per test result; rows with the same <code>athlete</code> are one athlete. Columns:
          athlete, sex, age or age_group (or &ldquo;unknown&rdquo;), bodyweight_lb, test, division, variant, load_lb, reps, squat_lowest, pullups, dips, press_lb, breaks, time (mm:ss), run_m, thruster_lb. Full
          column notes in src/lib/fitness-test/seed-csv.ts.
        </p>
        <label className="mt-4 block text-sm text-surface-300">
          Label (becomes source &ldquo;seed:&lt;label&gt;&rdquo;)
          <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="gym-2026-leaderboard" className="mt-1 w-full rounded-lg border border-surface-600 bg-surface-800 px-3 py-2 text-white" />
        </label>
        <label className="mt-3 block text-sm text-surface-300">
          CSV
          <textarea value={csv} onChange={(e) => setCsv(e.target.value)} rows={10} placeholder={SAMPLE} className="mt-1 w-full rounded-lg border border-surface-600 bg-surface-800 px-3 py-2 font-mono text-xs text-white" />
        </label>
        <label className="mt-3 flex items-center gap-2 text-sm text-surface-300">
          <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
          Replace the existing batch with this label (use when re-importing an updated CSV)
        </label>
        <div className="mt-3 flex gap-3">
          <button type="button" disabled={busy} onClick={() => seed(true)} className="btn-secondary">
            Dry run
          </button>
          <button type="button" disabled={busy} onClick={() => seed(false)} className="btn-primary">
            Import
          </button>
        </div>
        {importResult && <pre className="mt-3 whitespace-pre-wrap rounded-lg bg-surface-800 p-3 text-xs text-surface-200">{importResult}</pre>}
      </section>
    </div>
  );
}
