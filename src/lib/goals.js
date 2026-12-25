// Goals of your own (GET /goals): lift a weight for some reps in an exercise,
// or get your body weight to a number, by a date if you like. Where each one
// stands is worked out here from what's on the device; nobody else sees them,
// and they give no XP or titles.

import { formatWeight } from './format';
import { convert } from './units';

const DAY = 86_400_000;

/**
 * The heaviest weight (in `unit`) lifted for at least `reps` reps in a working
 * set: from an exercise's sessions ([{ weight_unit, sets: [{ weight, reps, kind }] }])
 * and its best set on record (the server's best_weight: { weight, reps, weight_unit }),
 * whichever is heavier. Null when nothing qualifies.
 */
export function bestLift({ sessions = [], best = null }, reps, unit) {
  let top = null;
  const consider = (weight, setReps, from) => {
    if (!(weight > 0) || !(setReps >= reps)) return;
    const value = convert(weight, from, unit);
    if (top == null || value > top) top = value;
  };
  for (const s of sessions) {
    for (const set of s.sets) if (set.kind !== 'warmup') consider(set.weight, set.reps, s.weight_unit ?? 'kg');
  }
  if (best) consider(best.weight, best.reps, best.weight_unit ?? 'kg');
  return top;
}

/** A body weight goal is to lose (down) when its target is under where you started (or are now). */
export function direction(goal, current) {
  if (goal.kind !== 'body_weight') return 'up';
  const from = goal.start ?? current;
  return from != null && goal.target < from ? 'down' : 'up';
}

/**
 * Where a goal stands, given the value now (in the goal's unit; null when
 * unknown): { current, share (0–1 of the way from where you started), reached }.
 * Once reached (achieved_at), it stays reached.
 */
export function goalProgress(goal, current) {
  const down = direction(goal, current) === 'down';
  if (current == null) return { current: null, share: goal.achieved_at ? 1 : 0, reached: !!goal.achieved_at };
  const hit = down ? current <= goal.target : current >= goal.target;
  const start = goal.start ?? (down ? current : 0);
  const span = goal.target - start;
  const share = hit || goal.achieved_at ? 1 : span ? Math.min(1, Math.max(0, (current - start) / span)) : 0;
  return { current, share, reached: hit || !!goal.achieved_at };
}

/** "Bench Press 100 kg × 3", "Body weight 72 kg". `name`: the lift's exercise. */
export function goalTitle(goal, name) {
  const weight = `${formatWeight(goal.target)} ${goal.unit}`;
  if (goal.kind === 'body_weight') return `Body weight ${weight}`;
  return `${name ?? 'Lift'} ${weight}${goal.reps > 1 ? ` × ${goal.reps}` : ''}`;
}

/** Whole days until a goal's deadline (a date, 'YYYY-MM-DD', at the end of that day); negative once past. Null without one. */
export function daysLeft(goal, now = new Date()) {
  if (!goal.deadline) return null;
  const [y, m, d] = goal.deadline.split('-').map(Number);
  const end = new Date(y, m - 1, d + 1).getTime(); // the start of the next day
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
  return Math.round((end - today) / DAY);
}

/**
 * What a new goal can't be: '' when fine, else why. `current`: where you are
 * now (null: not known yet).
 */
export function goalProblem({ kind, target, reps }, current) {
  if (!(target > 0)) return kind === 'lift' ? 'Enter the weight to lift' : 'Enter the weight to reach';
  if (kind === 'lift' && !(reps >= 1 && reps <= 100)) return 'Reps must be 1–100';
  if (current != null && kind === 'lift' && current >= target) return "You've lifted that already: aim higher";
  if (current != null && kind === 'body_weight' && Math.abs(current - target) < 0.05) return "That's your weight now";
  return '';
}
