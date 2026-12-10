/**
 * Recency weighting and the decayed weighted median, ported from the PushPress MCP
 * (fitness_profile.py: _days, _decayed_median) so both sides compute the same number. Pure: `asOf` is
 * always passed in; nothing here reads the clock.
 */

const DAY_MS = 86_400_000;

/** Whole days from `date` to `asOf` (both YYYY-MM-DD), like Python's (today - date).days. */
export function daysBetween(date: string, asOf: string): number {
  return Math.round((Date.parse(`${asOf}T00:00:00Z`) - Date.parse(`${date}T00:00:00Z`)) / DAY_MS);
}

/** 0.5^(age_days / half_life) */
export const recencyWeight = (date: string, asOf: string, halfLifeDays: number) => 0.5 ** (daysBetween(date, asOf) / halfLifeDays);

/**
 * Python's round(x, 3): correctly rounded from the exact binary value, ties to even. At 3 decimals a float
 * is exactly halfway only when it is an odd multiple of 1/16 (x = m/2000 with m odd must be dyadic, so 125 | m),
 * so that case is handled explicitly; every other value rounds the same way toFixed does.
 */
export function pyRound3(x: number): number {
  const sixteenths = x * 16; // exact: multiplying by a power of two
  if (Number.isInteger(sixteenths) && Math.abs(sixteenths % 2) === 1) {
    const lo = Math.floor(x * 1000); // exact for these values (x * 1000 = k + 0.5)
    const even = lo % 2 === 0 ? lo : lo + 1;
    return Number((even / 1000).toFixed(3));
  }
  return Number(x.toFixed(3));
}

export interface WeightedPoint {
  date: string;
  value: number;
  /** Extra multiplier on top of recency (heavy-RX weighting, comparability). 1 = the MCP's plain version. */
  factor?: number;
}

/**
 * The MCP's _decayed_median: sort by (value, weight), walk until the cumulative weight reaches half the
 * total, return that value rounded to 3 decimals. With every factor = 1 it equals the MCP's
 * summary.load_lens_b_median for the same points and day.
 */
export function decayedMedian(points: readonly WeightedPoint[], asOf: string, halfLifeDays: number): number | null {
  const weighted = points
    .map((p) => [p.value, recencyWeight(p.date, asOf, halfLifeDays) * (p.factor ?? 1)] as const)
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (!weighted.length) return null;
  let sum = 0;
  for (const [, w] of weighted) sum += w;
  const half = sum / 2;
  let total = 0;
  for (const [value, w] of weighted) {
    total += w;
    if (total >= half) return pyRound3(value);
  }
  return pyRound3(weighted[weighted.length - 1][0]);
}

export const monthOf = (date: string) => `${date.slice(0, 7)}-01`;
