import { describe, expect, it } from 'vite-plus/test';
import { hoursNeeded, recovery } from './recovery';

const HOUR = 3_600_000;
const NOW = Date.parse('2026-12-25T12:00:00Z');
const MUSCLES = { 'Bench Press': 'chest', Squat: 'quads', Curl: 'biceps', Run: 'cardio', Mystery: null };
const muscleOfItem = (item) => MUSCLES[item.exercise_name] ?? null;
const sets = (n, extra = {}) => Array.from({ length: n }, () => ({ kind: 'working', weight: 50, reps: 5, ...extra }));
const workout = (hoursAgo, items, duration = 0) => ({
  performed_at: new Date(NOW - hoursAgo * HOUR - duration * 1000).toISOString(),
  duration_seconds: duration,
  items: items.map(([name, n]) => ({ exercise_name: name, sets: sets(n) })),
});
const byRegion = (list) => Object.fromEntries(list.map((r) => [r.region, r]));

describe('recovery', () => {
  it('needs more time after more sets', () => {
    expect([1, 3, 4, 9, 10, 20].map(hoursNeeded)).toEqual([24, 24, 48, 48, 72, 72]);
  });

  it('counts from the end of the last workout that trained each body part', () => {
    const r = byRegion(
      recovery(
        [
          workout(36, [['Squat', 12]]), // legs: 72 h needed, 36 h in
          workout(30, [['Bench Press', 3]], 3600), // chest: 24 h needed, ended 30 h ago
          workout(6, [['Curl', 5]]), // arms: 48 h needed, 6 h in
        ],
        muscleOfItem,
        NOW,
      ),
    );
    expect(r.legs).toMatchObject({ sets: 12, share: 0.5, ready: false, readyAt: NOW + 36 * HOUR });
    expect(r.chest).toMatchObject({ sets: 3, share: 1, ready: true });
    expect(r.arms.share).toBeCloseTo(6 / 48);
    expect(r.back).toMatchObject({ lastAt: null, ready: true });
  });

  it('adds up sessions the same day, but not an older one', () => {
    const r = byRegion(
      recovery(
        [workout(60, [['Bench Press', 10]]), workout(10, [['Bench Press', 3]]), workout(4, [['Bench Press', 2]])],
        muscleOfItem,
        NOW,
      ),
    );
    // 3 + 2 within 12 h: 5 sets, 48 h from the last one.
    expect(r.chest).toMatchObject({ sets: 5, readyAt: NOW + 44 * HOUR, ready: false });
  });

  it('leaves out cardio, unknown muscles, warm-ups and anything over two weeks old', () => {
    const r = recovery(
      [
        workout(2, [
          ['Run', 3],
          ['Mystery', 4],
        ]),
        workout(15 * 24, [['Squat', 10]]),
        {
          performed_at: new Date(NOW - HOUR).toISOString(),
          items: [{ exercise_name: 'Bench Press', sets: sets(3, { kind: 'warmup' }) }],
        },
      ],
      muscleOfItem,
      NOW,
    );
    expect(r.every((x) => x.ready && x.lastAt == null)).toBe(true);
    expect(r.map((x) => x.region)).toEqual(['chest', 'back', 'shoulders', 'arms', 'legs', 'core']);
  });
});
