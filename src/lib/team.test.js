import { describe, expect, it } from 'vite-plus/test';
import {
  celebrationDue,
  isCurrent,
  stepCounts,
  stepTowards,
  teamStep,
  togetherTotals,
  toGo,
  weekState,
  weeklyTitles,
} from './team';

const ME = 1;
// The week of Monday 21 Dec 2026; "now" is the Wednesday.
const NOW = new Date('2026-12-23T12:00:00').getTime();
const goal = (over = {}) => ({
  week_start: '2026-12-21',
  week_end: '2026-12-28',
  target: 5,
  total: 3,
  reached: false,
  trained: [4],
  weeks_reached: 2,
  streak: 1,
  last_week_reached: false,
  full_house_needed: 3,
  full_house_here: 1,
  ...over,
});
const tier = (target, unlocked = false, title = `T${target}`) => ({
  target,
  medal: 'bronze',
  xp: 100,
  title,
  description: '',
  unlocked_at: unlocked ? '2026-12-01T00:00:00Z' : null,
  workout_id: null,
});

describe('isCurrent', () => {
  it("is this week's goal only while its week is under way on this device", () => {
    expect(isCurrent(goal(), NOW)).toBe(true);
    expect(isCurrent(goal(), new Date('2026-12-28T00:00:01').getTime())).toBe(false); // cached from last week
    expect(isCurrent(goal(), new Date('2026-12-20T23:59:00').getTime())).toBe(false);
    expect(isCurrent(null, NOW)).toBe(false);
  });
});

describe('teamStep', () => {
  const workout = { performed_at: '2026-12-23T10:00:00' };

  it('counts the new workout on top of the goal as it was before the upload', () => {
    expect(teamStep(goal(), workout, ME, NOW)).toEqual({
      week_start: '2026-12-21',
      total: 4,
      target: 5,
      reachedNow: false,
      alreadyReached: false,
      joined: true,
    });
  });

  it('says when this workout is the one that reaches it', () => {
    const step = teamStep(goal({ total: 4, trained: [ME, 4] }), workout, ME, NOW);
    expect(step.reachedNow).toBe(true);
    expect(step.joined).toBe(false);
  });

  it('knows a goal already reached', () => {
    const step = teamStep(goal({ total: 5, reached: true }), workout, ME, NOW);
    expect(step).toMatchObject({ total: 6, reachedNow: false, alreadyReached: true, joined: true });
  });

  it("says nothing for last week's goal or a workout from another week", () => {
    expect(teamStep(goal(), workout, ME, new Date('2026-12-29T09:00:00').getTime())).toBeNull();
    expect(teamStep(goal(), { performed_at: '2026-12-18T10:00:00' }, ME, NOW)).toBeNull();
    expect(teamStep(null, workout, ME, NOW)).toBeNull();
  });
});

describe('stepTowards', () => {
  const progress = {
    achievements: [{ id: 'team_weeks', value: 1, tiers: [tier(1, true), tier(4, false, 'Best Teammate')] }],
  };
  const workout = { performed_at: '2026-12-23T10:00:00' };

  it('brings Goals Reached a week closer when the workout makes this week count', () => {
    const g = goal({ total: 4, weeks_reached: 1 });
    const step = teamStep(g, workout, ME, NOW);
    expect(stepCounts(step)).toBe(true);
    expect(stepTowards(progress, g, step)).toMatchObject({ have: 2, need: 4, tier: { title: 'Best Teammate' } });
  });

  it('says nothing when the week already counted or the goal is still ahead', () => {
    const counted = goal({ total: 5, reached: true, trained: [ME] });
    expect(stepTowards(progress, counted, teamStep(counted, workout, ME, NOW))).toBeNull();
    expect(stepTowards(progress, goal(), teamStep(goal(), workout, ME, NOW))).toBeNull();
  });
});

describe('weekState', () => {
  it('tells whether this week counts for the weekly titles yet', () => {
    expect(weekState(goal({ reached: true, trained: [ME] }), ME)).toBe('counted');
    expect(weekState(goal({ reached: true }), ME)).toBe('needs_you');
    expect(weekState(goal({ trained: [ME] }), ME)).toBe('needs_all');
    expect(weekState(goal(), ME)).toBe('open');
  });

  it('counts what is left', () => {
    expect(toGo(goal())).toBe(2);
    expect(toGo(goal({ total: 7 }))).toBe(0);
  });
});

describe('weeklyTitles', () => {
  const progress = {
    achievements: [
      { id: 'team_weeks', value: 1, tiers: [tier(1, true), tier(4, false, 'Best Teammate')] },
      { id: 'team_streak', value: 3, tiers: [tier(3, true), tier(8, false, 'Brothers in Arms')] },
      { id: 'full_house', value: 1, tiers: [tier(1, true)] }, // every tier done: nothing ahead
      { id: 'workouts', value: 9, tiers: [tier(10)] },
    ],
  };

  it("lists the next tier of each, the goal's numbers where they're fresher", () => {
    const rows = weeklyTitles(progress, goal({ weeks_reached: 2, streak: 1 }));
    expect(rows.map((r) => [r.achievement.id, r.tier.title, r.have, r.need])).toEqual([
      ['team_weeks', 'Best Teammate', 2, 4],
      ['team_streak', 'Brothers in Arms', 1, 8], // the streak under way, not the longest
    ]);
  });
});

describe('togetherTotals', () => {
  it('shows each running total against its next tier, with the part that has to be yours', () => {
    const progress = {
      achievements: [
        { id: 'team_bench', value: 312, own: 40, share: 0.05, tiers: [tier(500), tier(2000)] },
        { id: 'team_volume', value: 150_000, own: 9000, share: 0.05, tiers: [tier(100_000, true), tier(1_000_000)] },
        {
          id: 'team_distance',
          value: 1_200_000,
          own: 60_000,
          share: 0.05,
          tiers: [tier(100_000, true), tier(1_000_000, true)],
        },
      ],
    };
    const rows = togetherTotals(progress);
    expect(rows.map((r) => r.achievement.id)).toEqual(['team_volume', 'team_bench', 'team_distance']);
    const bench = rows.find((r) => r.achievement.id === 'team_bench');
    expect(bench).toMatchObject({ fraction: 312 / 500, own: 40, ownNeed: 25, done: false });
    expect(rows[0]).toMatchObject({ ownNeed: 50_000, done: false });
    expect(rows[2]).toMatchObject({ fraction: 1, done: true }); // the whole ladder done
  });
});

describe('celebrationDue', () => {
  it('celebrates a reached goal you were part of, once', () => {
    const reached = goal({ reached: true, total: 5, trained: [ME, 4] });
    expect(celebrationDue(reached, ME, null, NOW)).toEqual({ week_start: '2026-12-21', which: 'this' });
    expect(celebrationDue(reached, ME, '2026-12-21', NOW)).toBeNull();
    expect(celebrationDue(goal({ reached: true, total: 5 }), ME, null, NOW)).toBeNull(); // you weren't part of it
  });

  it("catches up on last week's when the week ended before the app was opened", () => {
    const g = goal({ last_week_reached: true });
    expect(celebrationDue(g, ME, '2026-12-07', NOW)).toEqual({ week_start: '2026-12-14', which: 'last' });
    expect(celebrationDue(g, ME, '2026-12-14', NOW)).toBeNull();
  });

  it("says nothing on last week's goal still cached", () => {
    const stale = goal({ reached: true, trained: [ME] });
    expect(celebrationDue(stale, ME, null, new Date('2026-12-29T09:00:00').getTime())).toBeNull();
  });
});
