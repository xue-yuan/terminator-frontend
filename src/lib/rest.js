import { createEffect, createRoot, on } from 'solid-js';
import { useSecondsOf } from './now';
import { restSound } from './prefs';
import { draft, stopRest } from './session';
import { chime } from './sound';

// The rest timer's clock, app-wide: it buzzes when rest is over and clears
// itself a few seconds later on whichever page you are, not only the workout.
// It ticks once a second, as each second of the countdown turns (the bars
// glide between ticks with a 1 s CSS transition), and not at all when not resting.
const endsAt = () => (draft()?.restEndsAt ? Date.parse(draft().restEndsAt) : null);
const now = createRoot(() => useSecondsOf(endsAt));

/** Seconds of rest left (0 = over, shown briefly), or null when not resting. */
export const restRemaining = () => {
  const end = endsAt();
  return end == null ? null : Math.max(0, Math.ceil((end - now()) / 1000));
};

/** Share of the rest still to go, 1 -> 0 (smooth, for a progress bar or ring). */
export const restProgress = () => {
  const end = endsAt();
  if (end == null) return 0;
  return Math.min(1, Math.max(0, (end - now()) / (Math.max(1, draft().restTotal || 1) * 1000)));
};

createRoot(() => {
  createEffect(
    on(restRemaining, (left, prev) => {
      if (left !== 0 || !(prev > 0)) return;
      // Back from a locked screen long after rest ended: a chime now would be noise.
      if (Date.now() - endsAt() > 3000) return;
      navigator.vibrate?.([250, 120, 250]);
      if (restSound()) chime();
    }),
  );
  createEffect(() => {
    const end = endsAt();
    if (end != null && now() - end > 5000) stopRest();
  });
});
