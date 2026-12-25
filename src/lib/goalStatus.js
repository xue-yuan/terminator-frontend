// Goals against what's on the device: where each stands now, and a small
// celebration the first time one is reached (marked on the goal, so it
// happens once, on one device). The rules themselves are in lib/goals.js.

import { createEffect, createRoot } from 'solid-js';
import { confetti } from './celebrate';
import { bodyWeightList, exerciseById, exerciseSessions, goalList, saveGoal } from './data';
import { bestLift, goalProgress, goalTitle } from './goals';
import { goTo } from './nav';
import { celebrate } from './prefs';
import { toast } from './toast';
import { convert } from './units';

/** Where you are now, in the goal's unit: your best lift for its reps, or your latest weigh-in. Null if unknown. */
export function currentFor(goal) {
  if (goal.kind === 'body_weight') {
    const last = bodyWeightList()[0];
    return last ? convert(last.weight, last.unit, goal.unit) : null;
  }
  const exercise = exerciseById(goal.exercise_id);
  return bestLift(
    { sessions: exerciseSessions(goal.exercise_id), best: exercise?.best_weight },
    goal.reps ?? 1,
    goal.unit,
  );
}

/** { current, share, reached } (lib/goals.js goalProgress). */
export const statusOf = (goal) => goalProgress(goal, currentFor(goal));
export const titleOf = (goal) => goalTitle(goal, exerciseById(goal.exercise_id)?.name);

/** A goal as it's saved (lib/data.js saveGoal): without what only the device adds. */
export const goalFields = ({
  id,
  kind,
  exercise_id,
  target,
  reps,
  unit,
  start,
  deadline,
  achieved_at,
  created_at,
}) => ({
  id,
  kind,
  exercise_id: exercise_id ?? null,
  target,
  reps: reps ?? null,
  unit,
  start: start ?? null,
  deadline: deadline ?? null,
  achieved_at: achieved_at ?? null,
  created_at,
});

/** Start watching (once, when the app starts): a goal just reached gets its date and a toast with confetti. */
export function watchGoals() {
  createRoot(() =>
    createEffect(() => {
      for (const goal of goalList()) {
        if (goal.achieved_at || !statusOf(goal).reached) continue;
        saveGoal({ ...goalFields(goal), achieved_at: new Date().toISOString() });
        toast(`Goal reached: ${titleOf(goal)}`, 'pr', { action: { label: 'View', run: () => goTo('/goals') } });
        if (celebrate()) confetti({ volleys: 2 });
      }
    }),
  );
}
