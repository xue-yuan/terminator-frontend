// This week's goal for everyone together (GET /community/goal, cached as
// `teamGoal` in lib/data.js) and the community titles it leads to (GET
// /progress), worked out for showing: on Today, on Community and on the
// Workout Complete card.

import { nextTier } from './achievements';
import { addDays } from './dates';

/** A date the server sends ("2026-12-21"), as this device's midnight that day. */
const midnight = (day) => new Date(`${day}T00:00:00`).getTime();
/** A local date written the server's way ("2026-12-21"), so the two compare as strings. */
const isoDay = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** The goal is this week's, not last week's still cached: its week is under way on this device's clock. */
export const isCurrent = (goal, now = Date.now()) =>
  !!goal && midnight(goal.week_start) <= now && now < midnight(goal.week_end);

/** Workouts still to go (0 once reached). */
export const toGo = (goal) => Math.max(0, goal.target - goal.total);

/**
 * What a workout just finished does for this week's goal, from the goal as it
 * stood before the workout was uploaded (so the workout isn't in it yet):
 * { week_start, total, target, reachedNow, alreadyReached, joined }, or null when that
 * can't be said (nothing cached, last week's goal, or a workout from another week).
 * reachedNow: this workout reached it. joined: your first workout this week.
 */
export function teamStep(goal, workout, meId, now = Date.now()) {
  if (!isCurrent(goal, now)) return null;
  const at = Date.parse(workout.performed_at);
  if (!(at >= midnight(goal.week_start) && at < midnight(goal.week_end))) return null;
  const total = goal.total + 1;
  return {
    week_start: goal.week_start,
    total,
    target: goal.target,
    reachedNow: goal.total < goal.target && total >= goal.target,
    alreadyReached: goal.total >= goal.target,
    joined: !goal.trained.includes(meId),
  };
}

/** The step makes this week count for you: the goal reached, and you trained in it. */
export const stepCounts = (step) => !!step && (step.reachedNow || (step.alreadyReached && step.joined));

/**
 * The Goals Reached title a workout's step brings closer, when it makes this
 * week count for you: { achievement, tier, have (this week included), need }, or null.
 */
export function stepTowards(progress, goal, step) {
  if (!stepCounts(step)) return null;
  const a = byId(progress).get('team_weeks');
  const tier = a && nextTier(a);
  if (!tier) return null;
  return {
    achievement: a,
    tier,
    have: Math.floor(Math.max(a.value, goal.weeks_reached)) + 1,
    need: Number(tier.target),
  };
}

/**
 * How this week stands for the weekly community titles:
 * 'counted'   the goal is reached and you trained: this week counts
 * 'needs_you' the goal is reached, but you haven't trained yet
 * 'needs_all' you trained; it counts once the goal is reached
 * 'open'      neither yet
 */
export function weekState(goal, meId) {
  const trained = goal.trained.includes(meId);
  if (goal.reached) return trained ? 'counted' : 'needs_you';
  return trained ? 'needs_all' : 'open';
}

const WEEKLY = ['team_weeks', 'team_streak', 'full_house'];
const TOGETHER = ['team_workouts', 'team_volume', 'team_bench', 'team_squat', 'team_deadlift', 'team_distance'];

const byId = (progress) => new Map((progress?.achievements ?? []).map((a) => [a.id, a]));

/**
 * The weekly community titles still ahead, each with its next tier and how far
 * along it is, in weeks: [{ achievement, tier, have, need }]. `have` comes from
 * the goal where it's fresher (it moves within the week), else from progress.
 * Goal Streak counts the streak under way (the tiers go by the longest one).
 */
export function weeklyTitles(progress, goal) {
  const all = byId(progress);
  return WEEKLY.flatMap((id) => {
    const a = all.get(id);
    const tier = a && nextTier(a);
    if (!tier) return [];
    const have =
      id === 'team_weeks' ? Math.max(a.value, goal.weeks_reached) : id === 'team_streak' ? goal.streak : a.value;
    return [{ achievement: a, tier, have: Math.floor(have), need: Number(tier.target) }];
  });
}

/**
 * Everyone's running totals, each with its next tier: [{ achievement, tier,
 * fraction (of the tier), own, ownNeed (your part it takes, null when not
 * known) }]. A finished ladder shows its top tier at a full bar.
 */
export function togetherTotals(progress) {
  const all = byId(progress);
  return TOGETHER.flatMap((id) => {
    const a = all.get(id);
    if (!a || !a.tiers.length) return [];
    const tier = nextTier(a) ?? a.tiers.at(-1);
    const target = Number(tier.target);
    return [
      {
        achievement: a,
        tier,
        done: !nextTier(a),
        fraction: Math.min(1, a.value / target),
        own: a.own ?? 0,
        ownNeed: a.share ? Math.ceil(target * a.share) : null,
      },
    ];
  });
}

/**
 * Which reached goal you haven't celebrated yet: { week_start, which: 'this' | 'last' },
 * or null. `celebrated`: the week_start of the last one celebrated (null if none).
 * Only goals you were part of (you trained that week); last week's only until this
 * week's is celebrated in turn.
 */
export function celebrationDue(goal, meId, celebrated, now = Date.now()) {
  if (!isCurrent(goal, now) || meId == null) return null;
  if (goal.reached && goal.trained.includes(meId)) {
    return celebrated !== null && celebrated >= goal.week_start ? null : { week_start: goal.week_start, which: 'this' };
  }
  if (goal.last_week_reached) {
    const day = isoDay(addDays(new Date(midnight(goal.week_start)), -7));
    return celebrated !== null && celebrated >= day ? null : { week_start: day, which: 'last' };
  }
  return null;
}
