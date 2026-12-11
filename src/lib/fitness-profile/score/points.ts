/**
 * A benchmark score as one number, shared by the population layer, the evidence builders and manual entry.
 * Pure. (The retired community-points builders that lived here were removed with their tables in Phase 2d,
 * D-087.)
 */

/** A benchmark score as one number: time in seconds, rounds+reps as rounds×1000+reps, otherwise the number. */
export function benchmarkValue(score: string, scoreType: string): number | null {
  const s = score.trim();
  if (scoreType === "time") {
    const m = /^(?:(\d+):)?(\d{1,3}):(\d{2})(?:\.\d+)?$/.exec(s);
    if (!m) return null;
    return Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]);
  }
  if (scoreType === "rounds_reps") {
    const m = /^(\d+)\s*\+\s*(\d+)$/.exec(s);
    if (m) return Number(m[1]) * 1000 + Number(m[2]);
    return /^\d+$/.test(s) ? Number(s) * 1000 : null;
  }
  const n = /^(\d+(?:\.\d+)?)(?:\s*(?:reps?|cal|lb|lbs|m))?$/i.exec(s);
  return n ? Number(n[1]) : null;
}
