// @vitest-environment happy-dom
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

// No IndexedDB in happy-dom: storage stays in memory. Nobody is signed in, so
// nothing is sent anywhere.
let s;
let data;
beforeAll(async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {}); // "IndexedDB unavailable"
  s = await import('./session');
  data = await import('./data');
});

const squatDay = (sets = 3, name = 'Squat', reps = [5, 5]) => ({
  id: 1,
  name: 'Leg',
  exercises: [
    { exercise_name: name, target_sets: sets, target_reps_min: reps[0], target_reps_max: reps[1], superset: null },
  ],
});
const set = (i, j) => s.draft().exercises[i].sets[j];
const type = (i, j, field, value) => s.updateDraft('exercises', i, 'sets', j, field, value);

describe('logging sets', () => {
  beforeEach(() => s.startWorkout({ planDay: squatDay() }));

  it('starts the next set as a copy of the one just logged', () => {
    type(0, 0, 'weight', '100'); // reps come from the plan's hint (5)
    expect(s.logSet(0, 0)).toBeNull();
    expect(set(0, 0)).toMatchObject({ weight: '100', reps: '5', done: true });
    expect(set(0, 1)).toMatchObject({ weight: '100', reps: '5', done: false });
    expect(set(0, 2)).toMatchObject({ weight: '', reps: '' }); // only the next one
    expect(s.draft().focus).toEqual({ ex: 0, set: 1 });
  });

  it("doesn't overwrite numbers already typed into the next set", () => {
    type(0, 1, 'weight', '90');
    type(0, 0, 'weight', '100');
    s.logSet(0, 0);
    expect(set(0, 1).weight).toBe('90');
  });

  it('normalises a decimal comma', () => {
    type(0, 0, 'weight', '62,5');
    s.logSet(0, 0);
    expect(set(0, 0).weight).toBe('62.5');
  });

  it('rejects a set without weight', () => {
    expect(s.logSet(0, 0)).toMatch(/weight/i);
    expect(set(0, 0).done).toBe(false);
  });

  it('rejects a set of 0 reps, and − stops at 1 rep', () => {
    type(0, 0, 'weight', '100');
    type(0, 0, 'reps', '0');
    expect(s.logSet(0, 0)).toMatch(/at least 1/);
    expect(set(0, 0).done).toBe(false);
    type(0, 0, 'reps', '2');
    s.stepField(0, 0, 'reps', -1);
    s.stepField(0, 0, 'reps', -1);
    expect(set(0, 0).reps).toBe('1');
  });
});

describe('bodyweight sets', () => {
  beforeEach(() => s.startWorkout({ planDay: squatDay(3, 'Push-up', [10, 15]) }));

  it('logs weight 0 (BW) and carries it into the next set', () => {
    type(0, 0, 'weight', '0');
    type(0, 0, 'reps', '12');
    expect(s.logSet(0, 0)).toBeNull();
    expect(set(0, 0)).toMatchObject({ weight: '0', reps: '12', done: true });
    expect(set(0, 1)).toMatchObject({ weight: '0', reps: '12' });
  });

  it('goes from BW to added weight with +, and back with −', () => {
    type(0, 0, 'weight', '0');
    s.stepField(0, 0, 'weight', 5);
    expect(set(0, 0).weight).toBe('5'); // e.g. a weighted push-up
    s.stepField(0, 0, 'weight', -5);
    s.stepField(0, 0, 'weight', -5);
    expect(set(0, 0).weight).toBe('0'); // never below BW
  });

  it('says how to log one when the weight is empty', () => {
    type(0, 0, 'reps', '12');
    expect(s.logSet(0, 0)).toMatch(/tap BW/);
  });
});

describe('adding a set', () => {
  it('copies the last logged set as values and previews it', () => {
    s.startWorkout({ planDay: squatDay(1) });
    type(0, 0, 'weight', '100');
    type(0, 0, 'reps', '6');
    s.logSet(0, 0);
    expect(s.addSetPreview(0)).toMatchObject({ type: 'reps', weight: '100', reps: '6', unit: 'kg' });
    s.addSet(0);
    expect(set(0, 1)).toMatchObject({ weight: '100', reps: '6', done: false });
    expect(s.draft().focus).toEqual({ ex: 0, set: 1 });
  });

  it('keeps a planned set’s suggestion a suggestion', () => {
    s.startWorkout({ planDay: squatDay(1) });
    s.addSet(0);
    expect(set(0, 1)).toMatchObject({ weight: '', reps: '' });
    expect(set(0, 1).hint).toMatchObject({ reps: '5' });
  });
});

describe('supersets', () => {
  beforeEach(() => {
    s.startWorkout();
    s.addExercise('Bench Press');
    s.addExercise('Barbell Row');
    s.linkWithNext(0);
  });

  it('alternates exercises and rests only after the round', () => {
    expect(s.groupMembers(0)).toEqual([0, 1]);
    type(0, 0, 'weight', '80');
    type(0, 0, 'reps', '8');
    s.logSet(0, 0);
    expect(s.draft().focus.ex).toBe(1);
    expect(s.draft().restEndsAt).toBeNull();
    type(1, 0, 'weight', '70');
    type(1, 0, 'reps', '10');
    s.logSet(1, 0);
    expect(s.draft().restEndsAt).not.toBeNull();
  });

  it('saves superset numbers only for groups that still have two logged exercises', () => {
    type(0, 0, 'weight', '80');
    type(0, 0, 'reps', '8');
    s.logSet(0, 0);
    let { workout } = s.buildWorkout();
    expect(workout.items).toHaveLength(1);
    expect(workout.items[0].superset).toBeNull();

    type(1, 0, 'weight', '70');
    type(1, 0, 'reps', '10');
    s.logSet(1, 0);
    ({ workout } = s.buildWorkout());
    expect(workout.items.map((i) => i.superset)).toEqual([1, 1]);
  });

  it('splits a superset where its switch is turned off', () => {
    s.addExercise('Curl');
    s.linkWithNext(1); // Bench, Row, Curl
    expect(s.groupMembers(0)).toEqual([0, 1, 2]);
    s.unlinkNext(1); // Row and Curl apart: Curl is left on its own
    expect(s.groupMembers(0)).toEqual([0, 1]);
    expect(s.draft().exercises[2].group).toBeNull();
    s.unlinkNext(0);
    expect(s.draft().exercises.map((e) => e.group)).toEqual([null, null, null]);
  });
});

describe('finishing', () => {
  it('refers to exercises by id, creating new ones', () => {
    s.startWorkout({ planDay: squatDay(1) });
    type(0, 0, 'weight', '100');
    s.logSet(0, 0);
    const { workout } = s.finishWorkout();
    const [item] = workout.items;
    expect(item.exercise_id).toMatch(/^[0-9a-f-]{36}$/);
    expect(data.exerciseById(item.exercise_id)?.name).toBe('Squat');
    expect(s.draft()).toBeNull();

    // the next workout with the same exercise reuses it
    s.startWorkout({ planDay: squatDay(1) });
    type(0, 0, 'weight', '102.5');
    s.logSet(0, 0);
    expect(s.finishWorkout().workout.items[0].exercise_id).toBe(item.exercise_id);
  });
});

describe('warm-up sets', () => {
  const kinds = () => s.draft().exercises[0].sets.map((x) => x.kind);

  it('go before the working sets, carry nothing into them and start no rest', () => {
    // An exercise with no history: nothing to ramp up to, so one warm-up per tap.
    s.startWorkout({ planDay: squatDay(2, 'Hack Squat') });
    s.addWarmup(0);
    s.addWarmup(0);
    expect(kinds()).toEqual(['warmup', 'warmup', 'working', 'working']);
    expect(s.draft().focus).toEqual({ ex: 0, set: 1 });

    type(0, 0, 'weight', '60');
    type(0, 0, 'reps', '5');
    s.logSet(0, 0);
    expect(set(0, 1)).toMatchObject({ weight: '60', reps: '5' }); // next warm-up: copied
    type(0, 1, 'weight', '80');
    s.logSet(0, 1);
    expect(set(0, 2)).toMatchObject({ weight: '', reps: '' }); // first working set: not copied
    expect(s.draft().restEndsAt).toBeNull();

    type(0, 2, 'weight', '100');
    s.logSet(0, 2);
    expect(s.draft().restEndsAt).not.toBeNull(); // working sets rest as usual
    expect(s.completedSetCount()).toBe(1);

    const { workout } = s.buildWorkout();
    expect(workout.items[0].sets.map((x) => x.kind)).toEqual(['warmup', 'warmup', 'working']);
  });

  it('ramp up to the working weight the first time, and can be taken back', () => {
    s.startWorkout({ planDay: squatDay(2) });
    s.updateDraft('exercises', 0, 'unit', 'kg');
    type(0, 0, 'weight', '100');
    const keys = s.addWarmup(0);
    expect(keys).toHaveLength(4);
    expect(kinds()).toEqual(['warmup', 'warmup', 'warmup', 'warmup', 'working', 'working']);
    expect([0, 1, 2, 3].map((j) => [set(0, j).hint.weight, set(0, j).hint.reps])).toEqual([
      ['20', '10'],
      ['40', '5'],
      ['60', '3'],
      ['80', '2'],
    ]);
    expect(s.draft().focus).toEqual({ ex: 0, set: 0 });
    s.logSet(0, 0); // as suggested: the empty bar for 10
    expect(set(0, 0)).toMatchObject({ weight: '20', reps: '10', done: true });
    expect(set(0, 1)).toMatchObject({ weight: '', reps: '' }); // keeps its own suggestion

    // Once warming up, another tap adds just one more.
    expect(s.addWarmup(0)).toHaveLength(1);
    expect(kinds().filter((k) => k === 'warmup')).toHaveLength(5);

    s.removeSets(s.draft().exercises[0].key, keys);
    expect(kinds()).toEqual(['warmup', 'working', 'working']);
  });

  it('are added one at a time with no working weight to aim at', () => {
    s.startWorkout({ planDay: squatDay(2, 'Hack Squat') });
    expect(s.addWarmup(0)).toHaveLength(1);
    expect(kinds()).toEqual(['warmup', 'working', 'working']);
  });

  it('come back from last time, with its numbers as hints', () => {
    const id = crypto.randomUUID();
    data.exercises.set([
      {
        id,
        name: 'Front Squat', // not used by other tests (they queue their own "Squat")
        last_unit: 'kg',
        last_performed_at: '2026-11-10T08:00:00Z',
        last_sets: [
          { weight: 60, reps: 5, kind: 'warmup' },
          { weight: 100, reps: 5, kind: 'working' },
        ],
      },
    ]);
    s.startWorkout({ planDay: squatDay(2, 'Front Squat', [5, 8]) }); // 5 reps last time: not at the top yet
    expect(kinds()).toEqual(['warmup', 'working', 'working']);
    expect(set(0, 0).hint).toMatchObject({ weight: 60, reps: 5 });
    expect(set(0, 1).hint).toMatchObject({ weight: 100, reps: 5 });
    data.exercises.set([]);
  });

  it("keep each set's own numbers from last time when logged as suggested", () => {
    data.exercises.set([
      {
        id: crypto.randomUUID(),
        name: 'Hack Squat', // not used by other tests
        last_unit: 'lb',
        last_performed_at: '2026-11-10T08:00:00Z',
        last_sets: [
          { weight: 45, reps: 10, kind: 'warmup' },
          { weight: 135, reps: 5, kind: 'warmup' },
          { weight: 185, reps: 8, kind: 'working' },
          { weight: 165, reps: 10, kind: 'working' },
          { weight: 145, reps: 12, kind: 'working' },
        ],
      },
    ]);
    s.startWorkout({ planDay: squatDay(3, 'Hack Squat', [8, 12]) });
    const shown = (j) => ['weight', 'reps'].map((f) => s.effectiveValue(s.draft().exercises[0], set(0, j), f));

    s.logSet(0, 0); // 45 × 10
    expect(shown(1)).toEqual(['135', '5']); // the ramp goes on
    type(0, 1, 'weight', '155'); // a changed warm-up still leaves the working sets alone
    s.logSet(0, 1);
    expect(shown(2)).toEqual(['185', '8']);

    s.logSet(0, 2); // as suggested: the drop set keeps last time's numbers
    expect(shown(3)).toEqual(['165', '10']);
    type(0, 3, 'weight', '170'); // changed: the next one follows
    s.logSet(0, 3);
    expect(set(0, 4)).toMatchObject({ weight: '170', reps: '10' });
    data.exercises.set([]);
  });

  it('can be turned into a working set and back', () => {
    s.startWorkout({ planDay: squatDay(1) });
    s.toggleWarmup(0, 0);
    expect(kinds()).toEqual(['warmup']);
    s.toggleWarmup(0, 0);
    expect(kinds()).toEqual(['working']);
  });
});

describe('suggestions and records', () => {
  const benchId = crypto.randomUUID();
  const withBench = (lastSets, extra = {}) =>
    data.exercises.set([
      {
        id: benchId,
        name: 'Incline Press',
        last_unit: 'kg',
        last_performed_at: '2026-11-10T08:00:00Z',
        last_sets: lastSets,
        times_performed: 3,
        best_weight: { weight: 60, reps: 12, weight_unit: 'kg' },
        best_e1rm: { weight: 60, reps: 12, weight_unit: 'kg' },
        best_reps: { weight: 60, reps: 12, weight_unit: 'kg' },
        ...extra,
      },
    ]);
  const day = (repMin, repMax) => squatDay(2, 'Incline Press', [repMin, repMax]);

  it('suggest the next weight once every set reached the top of the range', () => {
    withBench([
      { weight: 60, reps: 12, kind: 'working' },
      { weight: 60, reps: 12, kind: 'working' },
    ]);
    s.startWorkout({ planDay: day(8, 12) });
    expect(s.draft().exercises[0].suggestion).toMatchObject({ weight: 62.5, reps: 8, top: 60, repMax: 12 });
    expect(set(0, 0).hint).toMatchObject({ weight: 62.5, reps: 8 });
  });

  it("use the exercise's own step, and don't suggest before the top is reached", () => {
    withBench([{ weight: 60, reps: 12, kind: 'working' }], { increment: 5 });
    s.startWorkout({ planDay: day(8, 12) });
    expect(set(0, 0).hint.weight).toBe(65);
    withBench([{ weight: 60, reps: 11, kind: 'working' }]);
    s.startWorkout({ planDay: day(8, 12) });
    expect(s.draft().exercises[0].suggestion).toBeNull();
    expect(set(0, 0).hint).toMatchObject({ weight: 60, reps: 11 });
  });

  it('flag a set that beats the records, counting earlier sets of the workout', () => {
    withBench([{ weight: 60, reps: 12, kind: 'working' }]);
    s.startWorkout({ planDay: day(8, 12) });
    type(0, 0, 'weight', '62.5');
    type(0, 0, 'reps', '10');
    s.logSet(0, 0);
    expect(set(0, 0).pr).toEqual(['weight']); // 62.5 x 10 = 83.3 est. < 60 x 12 = 84
    type(0, 1, 'reps', '10');
    s.logSet(0, 1); // the same again: not a record any more
    expect(set(0, 1).pr).toEqual([]);
    expect(s.draftRecords()).toHaveLength(1);
    s.undoSet(0, 0);
    expect(set(0, 0).pr).toEqual([]);
  });

  it('flag nothing the first time an exercise is done', () => {
    data.exercises.set([]);
    s.startWorkout({ planDay: squatDay(2, 'Brand New Lift', [8, 12]) });
    type(0, 0, 'weight', '50');
    type(0, 0, 'reps', '10');
    s.logSet(0, 0);
    type(0, 1, 'weight', '55');
    s.logSet(0, 1);
    expect(s.draftRecords()).toEqual([]);
  });
});

describe('saving', () => {
  it('hands IndexedDB plain data (store proxies cannot be cloned)', () => {
    s.startWorkout({ planDay: squatDay(1, 'Clone Check', [8, 12]) });
    type(0, 0, 'weight', '40');
    type(0, 0, 'reps', '10');
    s.logSet(0, 0);
    const { workout } = s.finishWorkout();
    expect(() => structuredClone(workout)).not.toThrow();
  });
});

describe('repeating a workout', () => {
  it('starts with the same exercises, supersets and working set counts', () => {
    s.repeatWorkout({
      name: 'Push',
      plan_day_id: 7,
      items: [
        {
          exercise_name: 'Repeat Press',
          superset: 1,
          sets: [
            { weight: 40, reps: 5, kind: 'warmup' },
            { weight: 60, reps: 8 },
            { weight: 60, reps: 8 },
          ],
        },
        { exercise_name: 'Repeat Fly', superset: 1, sets: [{ weight: 15, reps: 12 }] },
        {
          exercise_name: 'Repeat Dip',
          superset: null,
          sets: [
            { weight: 0, reps: 10 },
            { weight: 0, reps: 9 },
            { weight: 0, reps: 8 },
          ],
        },
      ],
    });
    const d = s.draft();
    expect(d).toMatchObject({ mode: 'new', name: 'Push', planDayId: 7 });
    expect(d.exercises.map((e) => [e.name, e.sets.length])).toEqual([
      ['Repeat Press', 2],
      ['Repeat Fly', 1],
      ['Repeat Dip', 3],
    ]);
    expect(s.groupMembers(0)).toEqual([0, 1]);
    expect(d.exercises.every((e) => e.sets.every((x) => !x.done))).toBe(true);
  });
});

describe('discarding', () => {
  it('can be undone, unless another workout was started meanwhile', () => {
    s.startWorkout({ planDay: squatDay(2) });
    type(0, 0, 'weight', '100');
    s.logSet(0, 0);
    const copy = s.discardDraft();
    expect(s.draft()).toBeNull();
    expect(s.restoreDraft(copy)).toBe(true);
    expect(set(0, 0)).toMatchObject({ weight: '100', done: true });

    const again = s.discardDraft();
    s.startWorkout();
    expect(s.restoreDraft(again)).toBe(false); // the new one stays
    expect(s.draft().exercises).toHaveLength(0);
  });
});

describe('editing a logged workout', () => {
  const logged = {
    id: 'w1',
    name: 'Push',
    notes: '',
    performed_at: '2026-11-17T10:00:00Z',
    duration_seconds: 3000,
    items: [
      {
        exercise_name: 'Bench Press',
        weight_unit: 'kg',
        superset: 0,
        sets: [{ weight: 80, reps: 8, kind: 'working' }],
      },
      { exercise_name: 'Dip', weight_unit: 'kg', superset: 0, sets: [{ weight: 0, reps: 12, kind: 'working' }] },
    ],
  };
  beforeEach(() => {
    s.discardDraft();
    s.editWorkout(logged);
  });

  it('knows when nothing was changed', () => {
    s.focusSet(0, 0); // looking around isn't a change
    expect(s.draftChanged()).toBe(false);
  });

  it('notices a changed number, name or extra set', () => {
    type(0, 0, 'reps', '9');
    expect(s.draftChanged()).toBe(true);
    type(0, 0, 'reps', '8');
    expect(s.draftChanged()).toBe(false); // changed back
    s.updateDraft('name', 'Push A');
    expect(s.draftChanged()).toBe(true);
    s.updateDraft('name', 'Push');
    s.addSet(1);
    expect(s.draftChanged()).toBe(true);
  });

  it('ends when the start plus the duration says, and saves that duration untouched', () => {
    expect(s.draft().endedAt).toBe('2026-11-17T10:50:00.000Z');
    expect(s.buildWorkout().workout.duration_seconds).toBe(3000);
  });

  it('moves the end with the start, and changes the length with the end', () => {
    s.setStartTime('2026-11-16T09:00:00.000Z');
    expect(s.draft().endedAt).toBe('2026-11-16T09:50:00.000Z');
    expect(s.draftChanged()).toBe(true);
    expect(s.setEndTime('2026-11-16T10:15:00.000Z')).toBeNull();
    const { workout } = s.buildWorkout();
    expect(workout.performed_at).toBe('2026-11-16T09:00:00.000Z');
    expect(workout.duration_seconds).toBe(75 * 60);
  });

  it("won't end before it starts or last over a day", () => {
    expect(s.setEndTime('2026-11-17T09:59:00.000Z')).toMatch(/after it starts/);
    expect(s.setEndTime('2026-11-18T10:01:00.000Z')).toMatch(/24 hours/);
    expect(s.draft().endedAt).toBe('2026-11-17T10:50:00.000Z');
  });

  it('records no duration once the end is cleared', () => {
    s.setEndTime(null);
    expect(s.buildWorkout().workout.duration_seconds).toBeNull();
  });

  it('treats a new workout as worth keeping', () => {
    s.discardDraft();
    s.startWorkout();
    expect(s.draftChanged()).toBe(true);
  });
});

describe('when a new workout ended', () => {
  beforeEach(() => {
    s.discardDraft();
    s.startWorkout({ planDay: squatDay(1) });
    type(0, 0, 'weight', '100');
    s.logSet(0, 0);
  });

  it('is timed live until an end is set', () => {
    s.updateDraft('startedAt', new Date(Date.now() - 23 * 3600 * 1000).toISOString());
    expect(s.isLive()).toBe(true);
    expect(s.elapsedSeconds()).toBeGreaterThan(22 * 3600); // left open overnight
    const end = new Date(Date.parse(s.draft().startedAt) + 65 * 60 * 1000).toISOString();
    expect(s.setEndTime(end)).toBeNull();
    expect(s.isLive()).toBe(false);
    expect(s.finishWorkout().workout.duration_seconds).toBe(65 * 60);
  });

  it('back-dated without an end, records no duration', () => {
    s.setStartTime('2026-11-20T18:00:00.000Z');
    expect(s.isLive()).toBe(false);
    expect(s.buildWorkout().workout.duration_seconds).toBeNull();
  });

  it('clearing the end of a live workout makes it live again', () => {
    s.updateDraft('startedAt', new Date(Date.now() - 3600 * 1000).toISOString());
    s.setEndTime(new Date(Date.now() - 60_000).toISOString());
    expect(s.isLive()).toBe(false);
    expect(s.clockText()).toBe('Logged workout');
    s.setEndTime(null);
    expect(s.isLive()).toBe(true);
    expect(s.clockText()).toMatch(/^1:00:0\d$/);
  });

  it("won't start or end in the future", () => {
    const later = new Date(Date.now() + 3600 * 1000).toISOString();
    const start = s.draft().startedAt;
    expect(s.setStartTime(later)).toMatch(/future/);
    expect(s.setEndTime(later)).toMatch(/future/);
    expect(s.draft()).toMatchObject({ startedAt: start, endedAt: null });
    // Nor by moving the start, which takes the end along.
    s.setStartTime(new Date(Date.now() - 2 * 3600 * 1000).toISOString());
    s.setEndTime(new Date(Date.now() - 60_000).toISOString());
    expect(s.setStartTime(new Date(Date.now() - 1800 * 1000).toISOString())).toMatch(/future/);
  });
});

describe('a workout left open with nothing logged', () => {
  const hoursAgo = (h) => new Date(Date.now() - h * 3600 * 1000).toISOString();
  const comeBack = () => document.dispatchEvent(new Event('visibilitychange'));
  beforeEach(() => {
    s.discardDraft();
    s.startWorkout({ planDay: squatDay(1) });
  });

  it('goes away once it has been open for hours', () => {
    s.updateDraft('startedAt', hoursAgo(5));
    comeBack();
    expect(s.draft()).toBeNull();
  });

  it('stays while it is a past workout being logged (start moved, or an end set)', () => {
    expect(s.setStartTime(hoursAgo(26))).toBeNull();
    comeBack();
    expect(s.draft()).not.toBeNull();

    s.discardDraft();
    s.startWorkout();
    s.updateDraft('startedAt', hoursAgo(5));
    expect(s.setEndTime(hoursAgo(4))).toBeNull();
    comeBack();
    expect(s.draft()).not.toBeNull();
  });
});

describe('timed and cardio sets', () => {
  it('read a time as m:ss, or seconds (minutes for cardio)', () => {
    expect(s.parseDuration('1:30')).toBe(90);
    expect(s.parseDuration('90')).toBe(90);
    expect(s.parseDuration('25', 'min')).toBe(1500);
    expect(s.parseDuration('1:02:03')).toBe(3723);
    expect(s.parseDuration('')).toBe(null);
    expect(s.parseDuration('1:x')).toBeNaN();
  });

  it('log a hold as a time, carried into the next set, and saved with 0 reps', () => {
    s.startWorkout({ planDay: squatDay(2, 'Plank') });
    s.setExerciseType(0, 'time');
    expect(s.draft().exercises[0].type).toBe('time');
    expect(s.logSet(0, 0)).toMatch(/time/i);
    type(0, 0, 'time', '75');
    expect(s.logSet(0, 0)).toBeNull();
    expect(set(0, 0)).toMatchObject({ time: '1:15', done: true });
    expect(set(0, 1)).toMatchObject({ time: '1:15', done: false });
    s.stepField(0, 1, 'time', s.timeStepFor(0));
    expect(set(0, 1).time).toBe('1:20');
    s.logSet(0, 1);
    const { workout } = s.buildWorkout();
    expect(
      workout.items[0].sets.map(({ weight, reps, duration_seconds, distance_m }) => [
        weight,
        reps,
        duration_seconds,
        distance_m,
      ]),
    ).toEqual([
      [0, 0, 75, null],
      [0, 0, 80, null],
    ]);
  });

  it('time a hold with the stopwatch: stopping logs it', () => {
    s.startWorkout({ planDay: squatDay(1, 'Plank') });
    s.setExerciseType(0, 'time');
    s.startStopwatch(0, 0);
    expect(s.stopwatchFor(0, 0)).not.toBe(null);
    s.updateDraft('stopwatch', 'startedAt', new Date(Date.now() - 45_000).toISOString());
    expect(s.stopStopwatch(0, 0)).toBeNull();
    expect(set(0, 0)).toMatchObject({ time: '0:45', done: true });
    expect(s.draft().stopwatch).toBe(null);
  });

  it('log cardio as a distance and/or a time (a plain number is minutes), and start no rest timer', () => {
    s.startWorkout({ planDay: squatDay(2, 'Running') });
    s.setExerciseType(0, 'cardio');
    expect(s.logSet(0, 0)).toMatch(/distance or a time/i);
    type(0, 0, 'distance', '5');
    type(0, 0, 'time', '25');
    expect(s.logSet(0, 0)).toBeNull();
    expect(set(0, 0)).toMatchObject({ distance: '5', time: '25:00' });
    expect(s.draft().restEndsAt).toBe(null);
    type(0, 1, 'distance', '1,5');
    type(0, 1, 'time', '');
    s.updateDraft('exercises', 0, 'sets', 1, 'hint', null);
    expect(s.logSet(0, 1)).toBeNull();
    const sets = s.buildWorkout().workout.items[0].sets;
    expect(sets.map((x) => [x.distance_m, x.duration_seconds])).toEqual([
      [5000, 1500],
      [1500, null],
    ]);
  });

  it("can't change what a set is once one is logged", () => {
    s.startWorkout({ planDay: squatDay(2) });
    type(0, 0, 'weight', '100');
    s.logSet(0, 0);
    s.setExerciseType(0, 'time');
    expect(s.draft().exercises[0].type).toBe('reps');
  });
});

describe('a deload week', () => {
  it('suggests 90% of the weights and half the sets, and no step up', async () => {
    const prefs = await import('./prefs');
    const id = 'e-squat';
    data.exercises.set([
      {
        id,
        name: 'Deload Squat',
        muscle_group: 'quads',
        log_type: null,
        rep_min: 3,
        rep_max: 5,
        increment: 2.5,
        last_unit: 'kg',
        last_performed_at: new Date().toISOString(),
        times_performed: 4,
        last_sets: Array.from({ length: 4 }, () => ({ weight: 100, reps: 5, kind: 'working', rpe: null })),
      },
    ]);
    s.startWorkout({ planDay: squatDay(4, 'Deload Squat', [3, 5]) });
    expect(s.draft().exercises[0].suggestion).toMatchObject({ weight: 102.5 }); // every set at the top: up a step

    const now = Date.now();
    prefs.setDeloadWeek({
      start: new Date(now - 3600_000).toISOString(),
      end: new Date(now + 6 * 86400_000).toISOString(),
    });
    s.startWorkout({ planDay: squatDay(4, 'Deload Squat', [3, 5]) });
    const ex = s.draft().exercises[0];
    expect(ex.deload).toBe(true);
    expect(ex.suggestion).toBe(null);
    expect(ex.sets).toHaveLength(2);
    expect(ex.sets[0].hint).toMatchObject({ weight: 90, reps: 5 });
    prefs.setDeloadWeek(null);
    data.exercises.set([]);
  });
});
