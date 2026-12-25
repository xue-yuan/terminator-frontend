import { describe, expect, it } from 'vite-plus/test';
import { untilNextSecond } from './now';

describe('untilNextSecond', () => {
  it('waits for the next whole second of a countdown, just past it', () => {
    const end = 60_000;
    expect(untilNextSecond(end, 59_000 - 3_250)).toBe(250 + 15); // 4.25 s left: 4 s left in 250 ms
    expect(untilNextSecond(end, 55_000)).toBe(1000 + 15); // right on a second: the next one
    expect(untilNextSecond(end, 55_015)).toBe(985 + 15);
  });

  it('keeps counting seconds past the anchor, as a stopwatch does', () => {
    const start = 10_000;
    expect(untilNextSecond(start, 12_300)).toBe(700 + 15);
    expect(untilNextSecond(start, 61_015)).toBe(985 + 15); // and stays on time, tick after tick
  });
});
