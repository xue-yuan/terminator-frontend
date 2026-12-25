import { describe, expect, it } from 'vite-plus/test';
import { greeting, inSeason, isFestive } from './season';

const day = (iso) => new Date(`${iso}T12:00:00`);

describe('the holidays', () => {
  it('run from 20 December to New Year’s Day', () => {
    expect(inSeason(day('2026-12-19'))).toBe(false);
    expect(inSeason(new Date(2026, 11, 20, 0, 0))).toBe(true);
    expect(inSeason(day('2026-12-25'))).toBe(true);
    expect(inSeason(new Date(2027, 0, 1, 23, 59))).toBe(true);
    expect(inSeason(new Date(2027, 0, 2, 0, 0))).toBe(false);
    expect(inSeason(day('2027-07-04'))).toBe(false);
  });

  it('are on all year with the Christmas theme', () => {
    expect(isFestive('ember', day('2027-07-04'))).toBe(false);
    expect(isFestive('christmas', day('2027-07-04'))).toBe(true);
    expect(isFestive('ember', day('2026-12-24'))).toBe(true);
  });

  it('greet by the day', () => {
    expect(greeting('ember', day('2026-12-19'))).toBe(null);
    expect(greeting('ember', day('2026-12-20'))).toBe('Merry Christmas');
    expect(greeting('ember', day('2026-12-26'))).toBe('Merry Christmas');
    expect(greeting('ember', day('2026-12-27'))).toBe('Happy Holidays');
    expect(greeting('ember', day('2026-12-31'))).toBe('Happy New Year');
    expect(greeting('cyberpunk', day('2027-01-01'))).toBe('Happy New Year');
    expect(greeting('ember', day('2027-01-02'))).toBe(null);
    expect(greeting('christmas', day('2027-07-04'))).toBe('Merry Christmas');
    expect(greeting('christmas', day('2026-12-31'))).toBe('Happy New Year');
  });
});
