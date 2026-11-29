/**
 * Shared HYROX race model, used by the HYROX Training Tracker (src/lib/hyrox-utils.ts) and the
 * CrossFit → HYROX Readiness tool (src/lib/tools/hyrox-readiness.ts), so both estimate a
 * finish the same way:
 *
 *   finish = (average 1 km run × 8) + (sum of the 8 station times) + transitions (Roxzone)
 *
 * Station order and distances: official HYROX 26/27 rulebook (see src/lib/hyrox/standards.ts).
 */

export const HYROX_STATIONS = [
  { id: 'skierg', name: 'SkiErg', raceDistance: '1,000m', unit: 'meters', allowedUnits: ['meters'] },
  { id: 'sled_push', name: 'Sled Push', raceDistance: '50m', unit: 'meters', allowedUnits: ['meters'] },
  { id: 'sled_pull', name: 'Sled Pull', raceDistance: '50m', unit: 'meters', allowedUnits: ['meters'] },
  { id: 'burpee_broad_jump', name: 'Burpee Broad Jumps', raceDistance: '80m', unit: 'meters', allowedUnits: ['meters', 'reps'] },
  { id: 'rowing', name: 'Rowing', raceDistance: '1,000m', unit: 'meters', allowedUnits: ['meters'] },
  { id: 'farmers_carry', name: 'Farmers Carry', raceDistance: '200m', unit: 'meters', allowedUnits: ['meters'] },
  { id: 'sandbag_lunges', name: 'Sandbag Lunges', raceDistance: '100m', unit: 'meters', allowedUnits: ['meters', 'reps'] },
  { id: 'wall_balls', name: 'Wall Balls', raceDistance: '100 reps', unit: 'reps', allowedUnits: ['reps'] },
] as const;

export type StationId = typeof HYROX_STATIONS[number]['id'];

export type SegmentId = StationId | 'run_1km';

export const RUN_SEGMENTS = 8;

/** The tracker's transition allowance: ~5 min total for the 8 transitions (Roxzone). */
export const TRANSITION_SECONDS = 300;

/** finish = run × 8 + stations + transitions. */
export function raceTotalSeconds(
  run1kmSeconds: number,
  stationSeconds: Record<StationId, number>,
  transitionSeconds: number = TRANSITION_SECONDS,
): number {
  const stationTotal = HYROX_STATIONS.reduce((sum, s) => sum + stationSeconds[s.id], 0);
  return run1kmSeconds * RUN_SEGMENTS + stationTotal + transitionSeconds;
}

export function formatTime(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

/** 5523 → "1:32:03" */
export function formatHms(totalSeconds: number): string {
  const s = Math.round(totalSeconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
}
