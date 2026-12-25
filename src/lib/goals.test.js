import { describe, expect, it } from 'vite-plus/test';
import { bestLift, daysLeft, direction, goalProblem, goalProgress, goalTitle } from './goals';

const lift = { kind: 'lift', target: 100, reps: 1, unit: 'kg', start: 80 };

describe('best lift', () => {
  const sessions = [
    {
      weight_unit: 'kg',
      sets: [
        { weight: 90, reps: 3, kind: 'working' },
        { weight: 95, reps: 1, kind: 'working' },
        { weight: 120, reps: 1, kind: 'warmup' }, // warm-ups never count
      ],
    },
    { weight_unit: 'lb', sets: [{ weight: 225, reps: 5, kind: 'working' }] }, // 102.06 kg
  ];

  it('takes the heaviest set with enough reps, in the goal’s unit', () => {
    expect(bestLift({ sessions }, 1, 'kg')).toBeCloseTo(102.06, 2);
    expect(bestLift({ sessions }, 6, 'kg')).toBe(null);
    expect(bestLift({ sessions: sessions.slice(0, 1) }, 2, 'kg')).toBe(90);
    expect(bestLift({ sessions: sessions.slice(0, 1) }, 1, 'lb')).toBeCloseTo(209.44, 2);
  });

  it('counts the best set on record (older than the sessions on the device)', () => {
    expect(bestLift({ sessions, best: { weight: 110, reps: 2, weight_unit: 'kg' } }, 2, 'kg')).toBe(110);
    expect(bestLift({ sessions: [], best: { weight: 110, reps: 2, weight_unit: 'kg' } }, 3, 'kg')).toBe(null);
  });
});

describe('progress', () => {
  it('runs from where you started to the target', () => {
    expect(goalProgress(lift, 90)).toEqual({ current: 90, share: 0.5, reached: false });
    expect(goalProgress(lift, 100)).toMatchObject({ share: 1, reached: true });
    expect(goalProgress(lift, 70).share).toBe(0); // under where you started
    expect(goalProgress({ ...lift, start: null }, 50).share).toBe(0.5); // from nothing
  });

  it('goes down for a weight to lose, up for one to gain', () => {
    const lose = { kind: 'body_weight', target: 72, unit: 'kg', start: 80 };
    expect(direction(lose)).toBe('down');
    expect(goalProgress(lose, 76)).toEqual({ current: 76, share: 0.5, reached: false });
    expect(goalProgress(lose, 71.8).reached).toBe(true);
    const gain = { kind: 'body_weight', target: 70, unit: 'kg', start: 64 };
    expect(direction(gain)).toBe('up');
    expect(goalProgress(gain, 67).share).toBe(0.5);
    // No weigh-in when it was set: the way to go is from where you are.
    expect(direction({ kind: 'body_weight', target: 72, start: null }, 75)).toBe('down');
  });

  it('stays reached once reached', () => {
    const done = { ...lift, achieved_at: '2026-12-24T10:00:00Z' };
    expect(goalProgress(done, 85)).toMatchObject({ share: 1, reached: true });
    expect(goalProgress(done, null)).toMatchObject({ share: 1, reached: true });
    expect(goalProgress(lift, null)).toEqual({ current: null, share: 0, reached: false });
  });
});

describe('words', () => {
  it('names a goal', () => {
    expect(goalTitle(lift, 'Bench Press')).toBe('Bench Press 100 kg');
    expect(goalTitle({ ...lift, reps: 5, target: 82.5 }, 'Squat')).toBe('Squat 82.5 kg × 5');
    expect(goalTitle({ kind: 'body_weight', target: 160, unit: 'lb' })).toBe('Body weight 160 lb');
  });

  it('counts the days to a deadline, the day itself included', () => {
    const now = new Date(2026, 11, 25, 15, 0);
    expect(daysLeft({ deadline: null }, now)).toBe(null);
    expect(daysLeft({ deadline: '2026-12-25' }, now)).toBe(0); // today is the last day
    expect(daysLeft({ deadline: '2026-12-31' }, now)).toBe(6);
    expect(daysLeft({ deadline: '2026-12-24' }, now)).toBe(-1);
  });

  it('turns down a goal you’ve already reached', () => {
    expect(goalProblem({ kind: 'lift', target: 100, reps: 1 }, 90)).toBe('');
    expect(goalProblem({ kind: 'lift', target: 90, reps: 1 }, 90)).toMatch(/aim higher/);
    expect(goalProblem({ kind: 'lift', target: 100, reps: 0 }, null)).toMatch(/Reps/);
    expect(goalProblem({ kind: 'body_weight', target: 0 }, 80)).toMatch(/weight to reach/);
    expect(goalProblem({ kind: 'body_weight', target: 80 }, 80)).toMatch(/weight now/);
    expect(goalProblem({ kind: 'body_weight', target: 75 }, null)).toBe('');
  });
});
