// @vitest-environment happy-dom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

vi.mock('./sound', () => ({ chime: vi.fn(() => true), primeSound: vi.fn() }));

let s;
let rest;
let sound;
beforeAll(async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {}); // "IndexedDB unavailable"
  s = await import('./session');
  rest = await import('./rest');
  sound = await import('./sound');
});

beforeEach(() => {
  vi.useFakeTimers();
  sound.chime.mockClear();
  s.startWorkout({});
});
afterEach(() => {
  s.stopRest();
  vi.useRealTimers();
});

describe('end of rest', () => {
  it('chimes once when the countdown reaches zero', () => {
    s.startRest(2);
    vi.advanceTimersByTime(1500);
    expect(rest.restRemaining()).toBe(1);
    expect(sound.chime).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(rest.restRemaining()).toBe(0);
    expect(sound.chime).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(2000);
    expect(sound.chime).toHaveBeenCalledTimes(1);
  });

  it('ticks once a second, right as each second of the countdown turns', () => {
    s.startRest(3);
    vi.advanceTimersByTime(1005);
    expect(rest.restRemaining()).toBe(3); // the last tick was at the start
    vi.advanceTimersByTime(15);
    expect(rest.restRemaining()).toBe(2); // just past 1 s
    vi.advanceTimersByTime(990); // 2.01 s
    expect(rest.restRemaining()).toBe(2);
    vi.advanceTimersByTime(10); // 2.02 s
    expect(rest.restRemaining()).toBe(1);
    vi.advanceTimersByTime(1000);
    expect(rest.restRemaining()).toBe(0);
    expect(sound.chime).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(1); // one timer waiting, no fast interval
  });

  it('clears itself a few seconds after', () => {
    s.startRest(1);
    vi.advanceTimersByTime(7000);
    expect(rest.restRemaining()).toBeNull();
  });

  it('stays quiet when the app comes back long after rest ended (screen was locked)', () => {
    s.startRest(2);
    vi.advanceTimersByTime(500);
    // Timers don't run while iOS has the app suspended; the clock does. Coming back looks at it at once.
    vi.setSystemTime(Date.now() + 60_000);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(sound.chime).not.toHaveBeenCalled();
    expect(rest.restRemaining()).toBeNull();
  });
});
