import { describe, expect, it } from 'vite-plus/test';
import { isBarbell, warmupRamp } from './warmup';

describe('warm-up ramp', () => {
  it('starts with the empty bar for a barbell lift, then 40 / 60 / 80%', () => {
    expect(warmupRamp(100, { step: 2.5, barbell: true })).toEqual([
      { weight: 20, reps: 10 },
      { weight: 40, reps: 5 },
      { weight: 60, reps: 3 },
      { weight: 80, reps: 2 },
    ]);
  });

  it('rounds down to the step, in pounds too', () => {
    expect(warmupRamp(225, { step: 5, barbell: true, unit: 'lb' })).toEqual([
      { weight: 45, reps: 10 },
      { weight: 90, reps: 5 },
      { weight: 135, reps: 3 },
      { weight: 180, reps: 2 },
    ]);
    expect(warmupRamp(62.5, { step: 2.5 })).toEqual([
      { weight: 25, reps: 5 },
      { weight: 37.5, reps: 3 },
      { weight: 50, reps: 2 },
    ]);
  });

  it('leaves out sets no heavier than the bar or the one before', () => {
    // 40% of 40 is 16, under the bar.
    expect(warmupRamp(40, { step: 2.5, barbell: true })).toEqual([
      { weight: 20, reps: 10 },
      { weight: 22.5, reps: 3 },
      { weight: 30, reps: 2 },
    ]);
    // 10 kg with 5 kg steps: only 40% → 0 and 60% → 5 and 80% → 5, so one set.
    expect(warmupRamp(10, { step: 5 })).toEqual([{ weight: 5, reps: 3 }]);
    // Working with the empty bar: nothing lighter goes on a barbell.
    expect(warmupRamp(20, { step: 2.5, barbell: true })).toEqual([]);
  });

  it('has nothing to ramp up to without a weight', () => {
    expect(warmupRamp('', { step: 2.5 })).toEqual([]);
    expect(warmupRamp(0, { step: 2.5, barbell: true })).toEqual([]);
    expect(warmupRamp(2, { step: 2.5 })).toEqual([]);
  });

  it('knows the barbell lifts', () => {
    expect(isBarbell('bench press')).toBe(true);
    expect(isBarbell('Barbell Curl')).toBe(true);
    expect(isBarbell('Dumbbell Bench Press')).toBe(false);
    expect(isBarbell('Leg Press')).toBe(false);
  });
});
