import { createEffect, createSignal, onCleanup } from 'solid-js';

/** Current time as a signal, ticking every `ms` while the calling component is mounted. */
export function useNow(ms = 1000) {
  const [now, setNow] = createSignal(Date.now());
  const timer = setInterval(() => setNow(Date.now()), ms);
  onCleanup(() => clearInterval(timer));
  return now;
}

// A tick lands this long after the second turns, so a display rounding the time
// to whole seconds has already moved on (timers never fire early, only late).
const SLACK_MS = 15;

/** Milliseconds from `now` until the next whole second counted from `anchor` (plus the slack). */
export function untilNextSecond(anchor, now) {
  const ms = (((anchor - now) % 1000) + 1000) % 1000;
  return (ms || 1000) + SLACK_MS;
}

/**
 * Current time as a signal that ticks once a second, right as the seconds turn
 * counting from `anchor()` (a time in ms: a countdown's end, a stopwatch's start),
 * and not at all while it is null. A clock showing whole seconds changes on time,
 * with a quarter or a fifth of the wake-ups of a fast interval.
 */
export function useSecondsOf(anchor) {
  const [now, setNow] = createSignal(Date.now());
  let timer = null;
  let at = null;
  const tick = () => {
    clearTimeout(timer);
    const t = Date.now();
    setNow(t);
    timer = setTimeout(tick, untilNextSecond(at, t));
  };
  createEffect(() => {
    at = anchor();
    clearTimeout(timer);
    timer = null;
    if (at != null) tick();
  });
  // Back from a locked screen or another app: timers were paused meanwhile, the clock wasn't.
  const onVisible = () => document.visibilityState === 'visible' && timer && tick();
  document.addEventListener('visibilitychange', onVisible);
  onCleanup(() => {
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', onVisible);
  });
  return now;
}
