// Warm-up sets worked out from the day's working weight: the empty bar for a
// barbell lift, then 40%, 60% and 80% of the working weight, fewer reps each
// time (a common ramp: it grooves the movement without tiring you out).

import { exerciseKey } from './exercises';

/** Lifts done with a full-size bar (20 kg / 45 lb), plus anything named Barbell. */
const BARBELL = new Set(
  [
    'Bench Press',
    'Close-Grip Bench Press',
    'Decline Bench Press',
    'Incline Bench Press',
    'Squat',
    'Front Squat',
    'Deadlift',
    'Romanian Deadlift',
    'Sumo Deadlift',
    'Overhead Press',
    'Barbell Row',
    'Hip Thrust',
  ].map(exerciseKey),
);

export const isBarbell = (name) => BARBELL.has(exerciseKey(name)) || /\bbarbell\b/i.test(name ?? '');

/** The empty bar, in the exercise's unit. */
export const barWeight = (unit) => (unit === 'lb' ? 45 : 20);

const RAMP = [
  [0.4, 5],
  [0.6, 3],
  [0.8, 2],
];
const BAR_REPS = 10;

/**
 * Warm-up sets for a working weight, lightest first: [{ weight, reps }]. Each
 * is rounded down to the exercise's weight `step`; one that comes out no
 * heavier than the set before it (or the empty bar) is left out, as is
 * anything at or over the working weight. Empty when there's nothing to ramp
 * up to (no weight, one too light for even one step, or a bar-only lift).
 */
export function warmupRamp(working, { step, barbell = false, unit = 'kg' }) {
  const w = Number(working);
  if (!Number.isFinite(w) || w <= 0 || !(step > 0)) return [];
  const sets = [];
  // Nothing goes on a barbell lighter than the bar itself.
  const floorStart = barbell ? barWeight(unit) : 0;
  let floor = floorStart;
  if (barbell && w > floorStart) sets.push({ weight: floorStart, reps: BAR_REPS });
  for (const [share, reps] of RAMP) {
    // A little slack so 0.6 × 100 isn't 59.999… and rounded down a step.
    const weight = Math.floor((w * share) / step + 1e-9) * step;
    const rounded = Number(weight.toFixed(2));
    if (rounded <= floor || rounded >= w) continue;
    sets.push({ weight: rounded, reps });
    floor = rounded;
  }
  return sets;
}
