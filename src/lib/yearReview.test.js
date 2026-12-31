import { describe, expect, it } from 'vite-plus/test';
import {
  bestUnlocks,
  favouriteDay,
  liftGain,
  perWeek,
  recordsByExercise,
  regionTotals,
  reviewYear,
  runAgainst,
  span,
  spanDays,
  storyPages,
  timeOfDay,
  weighAgainst,
} from './yearReview';

const at = (y, m, d) => new Date(y, m - 1, d, 12);

const year = (overrides = {}) => ({
  first_workout: { workout_id: 'w1', name: 'Push', performed_at: '2026-11-16T11:00:00Z', duration_seconds: 3600 },
  first_ever: false,
  longest_workout: null,
  months: Array(12).fill(0),
  weekdays: Array(7).fill(0),
  hours: Array(24).fill(0),
  active_weeks: 1,
  week_streak: 1,
  lifts: [],
  heaviest: null,
  xp: 0,
  level_start: 1,
  level_end: 1,
  high_fives: 0,
  high_fives_given: 0,
  goals_reached: 0,
  body_weight: null,
  ...overrides,
});

const recap = ({ totals = {}, ...rest } = {}) => ({
  period: 'year',
  start: '2026-01-01',
  end: '2027-01-01',
  totals: { workouts: 1, duration_seconds: 0, working_sets: 0, reps: 0, volume_kg: 0, distance_m: 0, ...totals },
  records: [],
  exercises: [],
  muscles: {},
  unlocks: [],
  xp: 0,
  year: year(),
  ...rest,
});

describe('the year to review', () => {
  it('is the one ending from 20 December, and the one just ended in January', () => {
    expect(reviewYear(at(2026, 12, 19))).toBe(null);
    expect(reviewYear(at(2026, 12, 20))).toBe(2026);
    expect(reviewYear(at(2026, 12, 31))).toBe(2026);
    expect(reviewYear(at(2027, 1, 1))).toBe(2026);
    expect(reviewYear(at(2027, 1, 31))).toBe(2026);
    expect(reviewYear(at(2027, 2, 1))).toBe(null);
  });
});

describe('the span of the year', () => {
  it('runs from 1 January to the end of the year, or today while it lasts', () => {
    const r = recap();
    expect(span(r, at(2027, 3, 1))).toEqual({ from: new Date(2026, 0, 1), to: new Date(2026, 11, 31) });
    expect(span(r, at(2026, 6, 30)).to).toEqual(new Date(2026, 5, 30));
    expect(spanDays(span(r, at(2027, 3, 1)))).toBe(365);
  });

  it('starts at the first workout in the year someone started', () => {
    const r = recap({ year: year({ first_ever: true }) });
    const s = span(r, at(2026, 12, 31));
    expect(s.from).toEqual(new Date(2026, 10, 16));
    expect(spanDays(s)).toBe(46);
    expect(span(recap({ totals: { workouts: 0 } }))).toBe(null);
  });

  it('averages workouts a week over it', () => {
    const r = recap({ totals: { workouts: 21 }, year: year({ first_ever: true }) });
    expect(perWeek(r, at(2026, 12, 31))).toBe(3.2); // 21 in 46 days
    expect(perWeek(r, at(2026, 11, 20))).toBe(null); // under a week in
  });
});

describe('habits', () => {
  it('finds the favourite weekday', () => {
    expect(favouriteDay([0, 0, 0, 0, 0, 0, 0])).toBe(null);
    expect(favouriteDay([3, 1, 3, 0, 0, 2, 0])).toEqual({ index: 0, name: 'Monday', count: 3 });
    expect(favouriteDay([0, 0, 0, 0, 0, 0, 4]).name).toBe('Sunday');
  });

  it('finds the time of day, the night running past midnight', () => {
    const hours = Array(24).fill(0);
    expect(timeOfDay(hours)).toBe(null);
    hours[22] = 2;
    hours[1] = 2;
    hours[18] = 3;
    expect(timeOfDay(hours)).toEqual({ key: 'night', label: 'Night Owl', count: 4, share: 4 / 7 });
    hours[19] = 1;
    expect(timeOfDay(hours).key).toBe('evening'); // the earlier part wins a tie
    const morning = Array(24).fill(0);
    morning[7] = 1;
    expect(timeOfDay(morning).label).toBe('Early Bird');
  });
});

describe('comparisons', () => {
  it('weigh the volume against the heaviest thing it makes one of', () => {
    expect(weighAgainst(0)).toBe(null);
    expect(weighAgainst(300)).toBe(null);
    expect(weighAgainst(480)).toEqual({ key: 'piano', count: 1, word: 'grand piano' });
    expect(weighAgainst(5_100)).toEqual({ key: 'car', count: 3.4, word: 'cars' });
    expect(weighAgainst(152_340)).toEqual({ key: 'whale', count: 1, word: 'blue whale' });
    expect(weighAgainst(9_000_000)).toEqual({ key: 'station', count: 21, word: 'space stations' });
  });

  it('measure the distance in runs', () => {
    expect(runAgainst(100)).toBe(null);
    expect(runAgainst(1_200)).toEqual({ key: 'track', count: 3, word: 'laps of a running track' });
    expect(runAgainst(84_390)).toEqual({ key: 'marathon', count: 2, word: 'marathons' });
  });
});

describe('records and lifts', () => {
  it('group the records by exercise, the most first', () => {
    const rec = (id, at) => ({ exercise_id: id, exercise_name: id, performed_at: at });
    const grouped = recordsByExercise([
      rec('bench', '2026-11-20T10:00:00Z'),
      rec('squat', '2026-11-21T10:00:00Z'),
      rec('bench', '2026-12-20T10:00:00Z'),
      rec('row', '2026-12-22T10:00:00Z'),
    ]);
    expect(grouped.map((g) => [g.exercise_id, g.count])).toEqual([
      ['bench', 2],
      ['row', 1],
      ['squat', 1],
    ]);
    expect(grouped[0].latest.performed_at).toBe('2026-12-20T10:00:00Z');
  });

  it('put the best titles first, then the latest', () => {
    const u = (medal, at) => ({ medal, unlocked_at: at });
    const sorted = bestUnlocks([
      u('bronze', '2026-12-01'),
      u('gold', '2026-03-01'),
      u('bronze', '2026-12-20'),
      u('special', '2026-01-02'),
    ]);
    expect(sorted.map((x) => `${x.medal} ${x.unlocked_at}`)).toEqual([
      'special 2026-01-02',
      'gold 2026-03-01',
      'bronze 2026-12-20',
      'bronze 2026-12-01',
    ]);
  });

  it('say how much a lift went up', () => {
    expect(liftGain({ first_e1rm: 93.3, best_e1rm: 105.8 })).toEqual({ amount: 12.5, percent: 13 });
  });

  it('add sets up by body part', () => {
    const regions = regionTotals({ chest: 10, quads: 4, glutes: 2, cardio: 1, mystery: 3 });
    expect(regions.find((r) => r.key === 'legs').sets).toBe(6);
    expect(regions.find((r) => r.key === 'other').sets).toBe(3);
    expect(regions.find((r) => r.key === 'back').sets).toBe(0); // listed even without sets
    expect(regionTotals({ chest: 1 }).some((r) => r.key === 'cardio')).toBe(false);
  });
});

describe('the story', () => {
  it('has nothing without a workout', () => {
    expect(storyPages(recap({ totals: { workouts: 0 } }))).toEqual([]);
    expect(storyPages({ ...recap(), year: null })).toEqual([]);
  });

  it('always opens, counts the workouts and closes', () => {
    expect(storyPages(recap({ year: year({ first_workout: null }) }))).toEqual(['intro', 'workouts', 'outro']);
  });

  it('has a page for each thing there is to say', () => {
    const full = recap({
      totals: { workouts: 21, duration_seconds: 80_000, volume_kg: 150_000, distance_m: 5_000 },
      exercises: [{ exercise_id: 'b', exercise_name: 'Bench Press', sets: 60 }],
      records: [{ exercise_id: 'b' }],
      muscles: { chest: 60 },
      year: year({ lifts: [{}], xp: 900, high_fives: 2 }),
    });
    expect(storyPages(full)).toEqual([
      'intro',
      'start',
      'workouts',
      'time',
      'volume',
      'distance',
      'top',
      'strength',
      'records',
      'rhythm',
      'body',
      'level',
      'along',
      'outro',
    ]);
  });
});
