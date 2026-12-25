// How recovered each body part is, roughly: from the last time it was trained
// and how many working sets it got then. A rule of thumb, not physiology:
// under 4 sets ≈ a day, 4 to 9 ≈ two, 10 or more ≈ three.

import { MUSCLE_GROUPS, REGIONS, regionOf } from './exercises';
import { countedSets } from './format';

const HOUR = 3_600_000;
const KNOWN = new Set(MUSCLE_GROUPS.map(([key]) => key));
/** Sets within this long before the last session count with it (a split over two workouts that day). */
const SAME_DAY = 12 * HOUR;
/** Trained longer ago than this: just "ready", with no date to show. */
export const LATELY_DAYS = 14;

/** Hours a body part needs after `sets` working sets in a session. */
export const hoursNeeded = (sets) => (sets >= 10 ? 72 : sets >= 4 ? 48 : 24);

/**
 * Per body part (REGIONS order): { region, label, lastAt (ms, the end of its
 * last workout) | null, sets (that session's), readyAt (ms) | null, share
 * (0–1 of the way back), ready }. Workouts: [{ performed_at, duration_seconds?, items }];
 * `muscleOfItem(item)` names the group of a logged exercise.
 */
export function recovery(workouts, muscleOfItem, now = Date.now()) {
  const since = now - LATELY_DAYS * 24 * HOUR;
  // Each body part's sets, workout by workout (by when the workout ended).
  const hits = new Map(REGIONS.map(([region]) => [region, []]));
  for (const w of workouts) {
    const end = Date.parse(w.performed_at) + (w.duration_seconds ?? 0) * 1000;
    if (!(end >= since) || end > now) continue;
    for (const item of w.items) {
      const n = countedSets(item.sets).length;
      const named = muscleOfItem(item);
      if (!n || !KNOWN.has(named)) continue;
      const list = hits.get(regionOf(named));
      if (list) list.push([end, n]);
    }
  }
  return REGIONS.map(([region, label]) => {
    const list = hits.get(region);
    if (!list.length) return { region, label, lastAt: null, sets: 0, readyAt: null, share: 1, ready: true };
    const lastAt = Math.max(...list.map(([at]) => at));
    const sets = list.reduce((n, [at, count]) => n + (at > lastAt - SAME_DAY ? count : 0), 0);
    const need = hoursNeeded(sets) * HOUR;
    const share = Math.min(1, (now - lastAt) / need);
    return { region, label, lastAt, sets, readyAt: lastAt + need, share, ready: share >= 1 };
  });
}
