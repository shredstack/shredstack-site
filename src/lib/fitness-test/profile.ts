/**
 * The overall profile (spec §5): ten-skill and energy-system domains, the weakest link,
 * the balance note for multiplied tests, the overall percentile and the retest date.
 */
import { BALANCE_GAP_POINTS, DOMAINS, TEST_IDS, type MetricKey, type TestId } from "./config";
import type { PercentileResult, TestPercentiles } from "./percentile";
import { componentLabel, type TestInput } from "./scoring";

export interface DomainScore {
  key: string;
  label: string;
  group: "skills" | "energy";
  /** Weighted mean of the available percentiles, or null when none are available. */
  value: number | null;
  /** Share (0–1) of the domain's total weight that had data. */
  coverage: number;
  tests: TestId[];
}

function pct(r: PercentileResult | undefined): number | null {
  return r && r.status === "ok" ? r.percentile : null;
}

export function metricPercentile(p: TestPercentiles | undefined, metric: MetricKey): number | null {
  if (!p) return null;
  return metric === "score" ? pct(p.score) : pct(p.components[metric]);
}

export function domainScores(percentiles: Partial<Record<TestId, TestPercentiles>>): DomainScore[] {
  return DOMAINS.map((d) => {
    let sum = 0;
    let wHave = 0;
    let wAll = 0;
    const tests: TestId[] = [];
    for (const [id, cell] of Object.entries(d.weights) as [string, { weight: number; metric: MetricKey }][]) {
      const tid = Number(id) as TestId;
      wAll += cell.weight;
      const v = metricPercentile(percentiles[tid], cell.metric);
      if (v === null || cell.weight <= 0) continue;
      sum += v * cell.weight;
      wHave += cell.weight;
      tests.push(tid);
    }
    return {
      key: d.key,
      label: d.label,
      group: d.group,
      value: wHave > 0 ? Math.round((sum / wHave) * 10) / 10 : null,
      coverage: wAll > 0 ? Math.round((wHave / wAll) * 100) / 100 : 0,
      tests,
    };
  });
}

export function median(xs: number[]): number | null {
  if (xs.length === 0) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Median of the five test percentiles; only with at least 4 valid (spec §5.2). */
export function overallPercentile(percentiles: Partial<Record<TestId, TestPercentiles>>): { value: number | null; validTests: number } {
  const vals = TEST_IDS.map((id) => pct(percentiles[id]?.score)).filter((v): v is number => v !== null);
  return { value: vals.length >= 4 ? median(vals) : null, validTests: vals.length };
}

export interface ComponentPoint {
  test: TestId;
  metric: MetricKey;
  label: string;
  percentile: number;
}

/**
 * The "parts" of the battery: bench, pull-ups, C&J, Tabata squat, muscle-ups, deadlift,
 * HSPU and the chipper. Multiplied tests contribute their components, not the product.
 */
export function componentPoints(inputs: Partial<Record<TestId, TestInput>>, percentiles: Partial<Record<TestId, TestPercentiles>>): ComponentPoint[] {
  const out: ComponentPoint[] = [];
  const add = (test: TestId, metric: MetricKey) => {
    const input = inputs[test];
    const v = metricPercentile(percentiles[test], metric);
    if (input && v !== null) out.push({ test, metric, label: componentLabel(input, metric), percentile: v });
  };
  add(1, "load");
  add(1, "reps");
  add(2, "score");
  add(3, "squat");
  add(3, "reps");
  add(4, "load");
  add(4, "reps");
  add(5, "score");
  return out;
}

/** 1 → "1st", 22 → "22nd", 71 → "71st", 13 → "13th" (rounds first). */
export function ordinal(n: number): string {
  const r = Math.round(n);
  const s = r % 100 >= 11 && r % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[r % 10] ?? "th";
  return `${r}${s}`;
}

/** "Bench press 1RM" → "bench press 1RM" (keeps acronyms intact). */
export function lowerFirst(s: string): string {
  return s.charAt(0).toLowerCase() + s.slice(1);
}

const PLAIN: Record<string, string> = {
  "1:load": "Pressing strength",
  "1:reps": "Pulling stamina",
  "2:score": "Barbell power and stamina",
  "3:squat": "Squat stamina",
  "3:reps": "Ring gymnastics",
  "4:load": "Pulling strength from the floor",
  "4:reps": "Handstand pressing",
  "5:score": "Mixed-modal conditioning",
};

export interface WeakestLink {
  domain: DomainScore | null;
  component: ComponentPoint | null;
  othersMedian: number | null;
  sentence: string | null;
}

export function weakestLink(domains: DomainScore[], components: ComponentPoint[]): WeakestLink {
  const measured = domains.filter((d) => d.value !== null);
  const domain = measured.length ? measured.reduce((a, b) => (b.value! < a.value! ? b : a)) : null;
  if (components.length < 2) return { domain, component: null, othersMedian: null, sentence: null };
  const component = components.reduce((a, b) => (b.percentile < a.percentile ? b : a));
  const othersMedian = median(components.filter((c) => c !== component).map((c) => c.percentile));
  const theme = PLAIN[`${component.test}:${component.metric}`] ?? component.label;
  const sentence = `${theme} is your limiter: your ${lowerFirst(component.label)} percentile is ${Math.round(component.percentile)} vs. a median of ${Math.round(othersMedian!)} across your other components.`;
  return { domain, component, othersMedian, sentence };
}

export interface BalanceNote {
  test: TestId;
  stronger: string;
  weaker: string;
  gap: number;
  sentence: string;
}

/**
 * T1, T3 and T4 multiply two numbers, so the weaker half costs more than it would in a sum:
 * doubling a weak side doubles the score. Flag a gap of BALANCE_GAP_POINTS or more.
 */
export function balanceNotes(inputs: Partial<Record<TestId, TestInput>>, percentiles: Partial<Record<TestId, TestPercentiles>>): BalanceNote[] {
  const pairs: [TestId, MetricKey, MetricKey][] = [
    [1, "load", "reps"],
    [3, "squat", "reps"],
    [4, "load", "reps"],
  ];
  const notes: BalanceNote[] = [];
  for (const [test, a, b] of pairs) {
    const input = inputs[test];
    const pa = metricPercentile(percentiles[test], a);
    const pb = metricPercentile(percentiles[test], b);
    if (!input || pa === null || pb === null) continue;
    const gap = Math.abs(pa - pb);
    if (gap < BALANCE_GAP_POINTS) continue;
    const [strong, weak] = pa > pb ? [a, b] : [b, a];
    const stronger = componentLabel(input, strong);
    const weaker = componentLabel(input, weak);
    notes.push({
      test,
      stronger,
      weaker,
      gap: Math.round(gap),
      sentence: `${weaker} (${ordinal(Math.min(pa, pb))} percentile) is holding back your ${lowerFirst(stronger)} (${ordinal(Math.max(pa, pb))}). Because the score multiplies them, a gain on the weaker side moves it most.`,
    });
  }
  return notes;
}

/** YYYY-MM-DD n months after `from` (clamped to the month's last day). */
export function addMonths(from: string, months: number): string {
  const [y, m, d] = from.split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, last));
  return target.toISOString().slice(0, 10);
}

/** An all-day calendar event (RFC 5545) for the retest. */
export function retestIcs({ date, url, uid, now = new Date() }: { date: string; url: string; uid: string; now?: Date }): string {
  const ymd = date.replace(/-/g, "");
  const next = new Date(`${date}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//ShredStack//How Fit Are You Scorer//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${uid}@shredstack.net`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${ymd}`,
    `DTEND;VALUE=DATE:${next.toISOString().slice(0, 10).replace(/-/g, "")}`,
    `SUMMARY:${esc("Retest: How Fit Are You? (5 tests)")}`,
    `DESCRIPTION:${esc(`Time to retest your weakest link. Log your results: ${url}`)}`,
    `URL:${url}`,
    "BEGIN:VALARM",
    "TRIGGER:-P7D",
    "ACTION:DISPLAY",
    `DESCRIPTION:${esc("Retest week is in 7 days")}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
