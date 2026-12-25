// Saying so when a title is unlocked. The server works unlocks out from the
// history, so they show up whenever the achievements refresh (after a workout
// or weigh-in reaches it). On the Workout Complete card they join the card;
// anywhere else a toast says so, with a button to the Achievements page.
// A title given by hand gets a card of its own (components/TitleGift.jsx) as
// soon as the app opens, however long ago it was given.
// The community's weekly goal, once reached, gets a moment too: once a week, for
// everyone who trained that week (on the Workout Complete card when your
// workout is the one that reaches it or joins it, otherwise a toast).

import { createEffect, createRoot, createSignal, on } from 'solid-js';
import { isGranted, unlocks } from './achievements';
import { currentUser } from './auth';
import { addFreshUnlocks, celebrating, confetti } from './celebrate';
import { progression, teamGoal } from './data';
import { celebrate as celebrations } from './prefs';
import { celebrationDue } from './team';
import { plural } from './format';
import { goTo } from './nav';
import { loadPref, savePref } from './storage';
import { toast } from './toast';

// What each account has seen (prefs outlive signing out, and someone else may sign in next).
const LEGACY_SEEN = 'seenUnlocks'; // before it was per account
const seenKey = () => `seenUnlocks:${currentUser()?.id}`;
// Older than this, an unlock is news from another device or the history: noted, not announced.
const RECENT_MS = 2 * 24 * 3600 * 1000;

const view = { label: 'View', run: () => goTo('/achievements') };
const recent = (u) => Date.now() - Date.parse(u.tier.unlocked_at) < RECENT_MS;

// Titles given by hand waiting for their card, first one on screen.
const [gifts, setGifts] = createSignal([]);
export { gifts };
/** The card on screen was closed: on to the next one, if any. */
export const dismissGift = () => setGifts((list) => list.slice(1));
const showGifts = (list) =>
  setGifts((queued) => [...queued, ...list.filter((u) => !queued.some((q) => q.key === u.key))]);

/** Start watching (once, when the app starts). */
export function watchUnlocks() {
  createRoot(() =>
    createEffect(
      on(
        () => progression.data(),
        (progress) => {
          if (!progress) return;
          const all = unlocks(progress);
          const key = seenKey();
          const seen = loadPref(key, null) ?? loadPref(LEGACY_SEEN, null);
          savePref(
            key,
            all.map((u) => u.key),
          );
          savePref(LEGACY_SEEN, null);
          if (seen === null) {
            // The first time on this device: what the history already earned, in one go
            // (a title given in the last couple of days still gets its card).
            const given = all.filter((u) => isGranted(u.achievement) && recent(u));
            showGifts(given);
            const earned = all.filter((u) => !given.includes(u));
            if (earned.length) {
              toast(`Level ${progress.level} · ${plural(earned.length, 'title')} from your history`, 'pr', {
                action: view,
              });
            }
            return;
          }
          const known = new Set(seen);
          const unseen = all.filter((u) => !known.has(u.key));
          showGifts(unseen.filter((u) => isGranted(u.achievement)));
          const fresh = unseen.filter((u) => !isGranted(u.achievement) && recent(u));
          if (!fresh.length) return;
          const card = celebrating();
          const forCard = card ? fresh.filter((u) => u.tier.workout_id === card || u.achievement.id === 'level') : [];
          if (forCard.length) addFreshUnlocks(forCard);
          const rest = fresh.filter((u) => !forCard.includes(u));
          if (rest.length === 1) toast(`New title: ${rest[0].tier.title}`, 'pr', { action: view });
          else if (rest.length)
            toast(`${plural(rest.length, 'new title')}: ${rest.map((u) => u.tier.title).join(', ')}`, 'pr', {
              action: view,
            });
        },
      ),
    ),
  );
}

// ---- the weekly goal reached ---------------------------------------------------------

// The week_start of the last reached goal celebrated, per account.
const teamKey = () => `teamCelebrated:${currentUser()?.id}`;

/** This week's (or last week's) reached goal has been celebrated: not again. */
export function markTeamCelebrated(weekStart) {
  const before = loadPref(teamKey(), null);
  if (before === null || before < weekStart) savePref(teamKey(), weekStart);
}

/** Start watching (once, when the app starts). */
export function watchTeamGoal() {
  createRoot(() =>
    createEffect(
      on(
        () => teamGoal.data(),
        (goal) => {
          if (!goal || !currentUser()) return;
          const due = celebrationDue(goal, currentUser().id, loadPref(teamKey(), null));
          if (!due) return;
          markTeamCelebrated(due.week_start);
          toast(
            due.which === 'this'
              ? `Goal reached together: ${goal.total} / ${plural(goal.target, 'workout')} this week`
              : 'Last week’s goal was reached together',
            'pr',
            { action: { label: 'View', run: () => goTo('/community') } },
          );
          if (celebrations()) confetti({ volleys: 1 });
        },
      ),
    ),
  );
}
