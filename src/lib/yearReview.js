// The year in review: what the story (components/YearReview.jsx), the year's
// recap page and its share card say, worked out from a year's recap
// (GET /recap?period=year, its highlights in `recap.year`). Pure, so it takes
// "now" rather than reading the clock.

import { MUSCLE_GROUPS, REGIONS, regionOf } from './exercises';
import { convert } from './units';

const KNOWN = new Set(MUSCLE_GROUPS.map(([key]) => key));

/**
 * Working sets per body part ({ chest: 12, quads: 6 } → chest, legs...), every
 * body part listed (Cardio and Other only when there are some), in REGIONS order.
 * -> [{ key, label, sets }]
 */
export function regionTotals(muscles) {
  const sets = {};
  for (const [muscle, n] of Object.entries(muscles ?? {})) {
    const group = KNOWN.has(muscle) ? muscle : 'other';
    const region = group === 'cardio' ? 'cardio' : regionOf(group);
    sets[region] = (sets[region] ?? 0) + n;
  }
  return [...REGIONS.map(([key, label]) => [key, label]), ['cardio', 'Cardio'], ['other', 'Other']]
    .map(([key, label]) => ({ key, label, sets: sets[key] ?? 0 }))
    .filter((r) => r.sets || REGIONS.some(([key]) => key === r.key));
}

/**
 * The year Today offers to review: from 20 December the one ending, and all of
 * January the one just ended. Null the rest of the year.
 */
export function reviewYear(now = new Date()) {
  if (now.getMonth() === 11 && now.getDate() >= 20) return now.getFullYear();
  if (now.getMonth() === 0) return now.getFullYear() - 1;
  return null;
}

const dayOf = (iso) => new Date(`${iso}T00:00:00`);
const DAY = 86_400_000;

/**
 * The days the year's calendar shows: from 1 January (or, in the year someone
 * started, their first workout) to the last day of the year, or today while
 * it's still going. -> { from: Date, to: Date } (both days included), or null
 * when nothing was logged.
 */
export function span(recap, now = new Date()) {
  if (!recap?.totals.workouts) return null;
  const first = recap.year?.first_workout ? new Date(recap.year.first_workout.performed_at) : null;
  const from =
    recap.year?.first_ever && first
      ? new Date(first.getFullYear(), first.getMonth(), first.getDate())
      : dayOf(recap.start);
  const last = new Date(dayOf(recap.end).getTime() - DAY);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return { from, to: today < last ? (today < from ? from : today) : last };
}

/** Days in a span, both ends included. */
export const spanDays = (s) => (s ? Math.round((s.to - s.from) / DAY) + 1 : 0);

/** Workouts a week on average over the span (one decimal); null under a week. */
export function perWeek(recap, now = new Date()) {
  const days = spanDays(span(recap, now));
  if (days < 7) return null;
  return Math.round((recap.totals.workouts / (days / 7)) * 10) / 10;
}

export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** The weekday most workouts were on (the earliest in the week on a tie): { index, name, count } or null. */
export function favouriteDay(weekdays) {
  const most = Math.max(0, ...(weekdays ?? []));
  if (!most) return null;
  const index = weekdays.indexOf(most);
  return { index, name: WEEKDAYS[index], count: most };
}

/** Parts of the day, by the hour a workout started (`to` excluded; the night runs past midnight). */
export const TIMES_OF_DAY = [
  { key: 'early', label: 'Early Bird', hours: [4, 5, 6, 7] },
  { key: 'morning', label: 'Morning', hours: [8, 9, 10, 11] },
  { key: 'afternoon', label: 'Afternoon', hours: [12, 13, 14, 15, 16] },
  { key: 'evening', label: 'Evening', hours: [17, 18, 19, 20] },
  { key: 'night', label: 'Night Owl', hours: [21, 22, 23, 0, 1, 2, 3] },
];

/** The part of the day most workouts started in (the earlier on a tie): { key, label, count, share } or null. */
export function timeOfDay(hours) {
  const total = (hours ?? []).reduce((a, b) => a + b, 0);
  if (!total) return null;
  let best = null;
  for (const t of TIMES_OF_DAY) {
    const count = t.hours.reduce((n, h) => n + (hours[h] ?? 0), 0);
    if (!best || count > best.count) best = { key: t.key, label: t.label, count };
  }
  return { ...best, share: best.count / total };
}

/** Heavy things to weigh the year's volume against, lightest first (kg). */
export const WEIGHTS = [
  { key: 'piano', one: 'grand piano', many: 'grand pianos', kg: 480 },
  { key: 'car', one: 'car', many: 'cars', kg: 1_500 },
  { key: 'bus', one: 'double-decker bus', many: 'double-decker buses', kg: 12_000 },
  { key: 'plane', one: 'passenger jet', many: 'passenger jets', kg: 41_000 },
  { key: 'whale', one: 'blue whale', many: 'blue whales', kg: 150_000 },
  { key: 'station', one: 'space station', many: 'space stations', kg: 420_000 },
];

/** Distances to measure the year's cardio against, shortest first (m). */
export const DISTANCES = [
  { key: 'track', one: 'lap of a running track', many: 'laps of a running track', m: 400 },
  { key: '5k', one: '5K run', many: '5K runs', m: 5_000 },
  { key: 'marathon', one: 'marathon', many: 'marathons', m: 42_195 },
];

/** A count to say "about N": whole from 10, to one decimal below (no ".0"). */
const about = (n) => (n >= 10 ? Math.round(n) : Math.round(n * 10) / 10);

/** The heaviest thing the amount makes at least one of: { key, count, word } (word fits the count), or null. */
function measure(list, amount, size) {
  if (!(amount > 0)) return null;
  const thing = [...list].reverse().find((t) => amount >= t[size]) ?? null;
  if (!thing) return null;
  const count = about(amount / thing[size]);
  return { key: thing.key, count, word: count === 1 ? thing.one : thing.many };
}

/** "About 3.4 cars": the year's volume (kg) against heavy things. */
export const weighAgainst = (kg) => measure(WEIGHTS, kg, 'kg');
/** "About 2 marathons": the year's distance (m) against runs. */
export const runAgainst = (m) => measure(DISTANCES, m, 'm');

/**
 * The records of the year by exercise, the most first (then the latest record
 * first): [{ exercise_id, exercise_name, count, latest }] (latest: its last record).
 */
export function recordsByExercise(records) {
  const by = new Map();
  for (const r of records ?? []) {
    const entry = by.get(r.exercise_id) ?? { exercise_id: r.exercise_id, exercise_name: r.exercise_name, count: 0 };
    entry.count++;
    if (!entry.latest || r.performed_at >= entry.latest.performed_at) entry.latest = r;
    by.set(r.exercise_id, entry);
  }
  return [...by.values()].sort((a, b) => b.count - a.count || (a.latest.performed_at < b.latest.performed_at ? 1 : -1));
}

const MEDAL_RANK = { special: 5, platinum: 4, gold: 3, silver: 2, bronze: 1 };
/** Titles reached (recap.unlocks), the best medals first, then the latest. */
export const bestUnlocks = (unlocks) =>
  [...(unlocks ?? [])].sort(
    (a, b) => (MEDAL_RANK[b.medal] ?? 0) - (MEDAL_RANK[a.medal] ?? 0) || (a.unlocked_at < b.unlocked_at ? 1 : -1),
  );

/** A lift's gain in its estimated 1RM: { amount, percent } (percent whole). */
export function liftGain(lift) {
  const amount = Math.round((lift.best_e1rm - lift.first_e1rm) * 10) / 10;
  return { amount, percent: Math.round((amount / lift.first_e1rm) * 100) };
}

/** The year's volume in the asked unit. */
export const yearVolume = (recap, unit) => convert(recap.totals.volume_kg, 'kg', unit);

/**
 * The story's pages, in order: the ones with something to say. Every year
 * with a workout has the opening, the workouts and the closing page.
 * -> ['intro', 'start', 'workouts', ...]
 */
export function storyPages(recap) {
  const t = recap?.totals;
  const y = recap?.year;
  if (!t?.workouts || !y) return [];
  const pages = ['intro'];
  if (y.first_workout) pages.push('start');
  pages.push('workouts');
  if (t.duration_seconds >= 600) pages.push('time');
  if (t.volume_kg > 0) pages.push('volume');
  if (t.distance_m >= 1000) pages.push('distance');
  if (recap.exercises.length) pages.push('top');
  if (y.lifts.length || y.heaviest) pages.push('strength');
  if (recap.records.length) pages.push('records');
  if (t.workouts >= 3) pages.push('rhythm');
  if (Object.values(recap.muscles).some(Boolean)) pages.push('body');
  if (y.xp > 0 || recap.unlocks.length) pages.push('level');
  if (y.goals_reached || y.body_weight || y.high_fives || y.high_fives_given) pages.push('along');
  pages.push('outro');
  return pages;
}
