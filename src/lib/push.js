import { createEffect, createRoot, createSignal, on } from 'solid-js';
import { api, ApiError } from './api';
import { currentUser } from './auth';
import { setLabel } from './format';
import { isIOS, isStandalone } from './install';
import { goTo } from './nav';
import { draft } from './session';
import { load, save } from './storage';

// Notifications (Web Push) on this device: signing it up with the server,
// choosing what it's told about, and opening the app from a tapped one
// (public/push-sw.js shows them). The server sends them the moment something
// happens: a friend finished a workout, a high-five, the week's goal reached.
// And when your rest is over: the server has QStash call back then (see the
// rest timer's part at the bottom).
// On iPhone they only work in the app added to the Home Screen (iOS 16.4+).

/** What a device can be told about: [key, label] (the server's names). */
export const PUSH_KINDS = [
  ['rest_over', 'Your rest is over'],
  ['friend_workouts', 'A friend finishes a workout'],
  ['high_fives', 'Someone high-fives you'],
  ['team_goal', 'The week’s goal is reached'],
];

/**
 * Where this device stands: 'loading', 'install' (iPhone, not from the Home
 * Screen), 'unsupported', 'unavailable' (the server isn't set up for them),
 * 'denied' (turned off in the device's settings), 'off' or 'on'.
 */
const [pushState, setPushState] = createSignal('loading');
/** This device's choices, from the server: { friend_workouts, high_fives, team_goal }. */
const [pushPrefs, setPushPrefs] = createSignal(null);
/** The server can say when a rest is over (QStash is set up there). */
const [restAlerts, setRestAlerts] = createSignal(false);
export { pushState, pushPrefs, restAlerts };

let serverKey; // undefined: not asked yet; null: the server has no key

const supported = () =>
  typeof navigator !== 'undefined' &&
  'serviceWorker' in navigator &&
  typeof window !== 'undefined' &&
  'PushManager' in window &&
  'Notification' in window;

/**
 * The service worker: the one there is, or the one being set up on a first
 * visit (it registers just after the page loads). None in development.
 */
async function registration() {
  if (!supported()) return null;
  const now = await navigator.serviceWorker.getRegistration();
  if (now) return now;
  const later = new Promise((resolve) => setTimeout(() => resolve(null), 4000));
  return Promise.race([navigator.serviceWorker.ready, later]);
}
const subscription = async () => (await registration())?.pushManager.getSubscription() ?? null;

/**
 * The service worker once it runs: a push subscription needs an active one
 * ("Subscribing for push requires an active service worker"). Just after the
 * app is added to the Home Screen it's still installing, downloading the app
 * for offline use, so wait for it (up to `ms`).
 */
export async function activeRegistration(ms = 45_000) {
  const now = await registration();
  if (now?.active) return now;
  if (!supported()) throw new Error('This browser can’t show notifications');
  const later = new Promise((resolve) => setTimeout(() => resolve(null), ms));
  const ready = await Promise.race([navigator.serviceWorker.ready, later]);
  if (!ready?.active) throw new Error('The app is still finishing its install. Try again in a minute.');
  return ready;
}

/** Url-safe base64 to bytes (the VAPID key a subscription is made with). */
export function keyBytes(text) {
  const b64 = (text + '='.repeat((4 - (text.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

/** Whether a subscription was made with this key (the server's may have changed since). */
export function madeWith(sub, key) {
  const used = sub.options?.applicationServerKey;
  if (!used) return true; // the browser doesn't say: assume so
  const a = new Uint8Array(used);
  const b = keyBytes(key);
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

const endpointQuery = (sub) => `/push/subscription?endpoint=${encodeURIComponent(sub.endpoint)}`;

async function askKey() {
  if (serverKey === undefined) {
    const answer = await api('/push/key');
    serverKey = answer.public_key;
    setRestAlerts(!!answer.rest_alerts);
  }
  return serverKey;
}

/**
 * Find out where this device stands; when it's signed up, refresh the server's
 * copy (a subscription's keys can change) and read its choices. Quiet: on
 * Profile and when the app starts.
 */
export async function loadPush() {
  if (!supported()) return setPushState(isIOS() && !isStandalone() ? 'install' : 'unsupported');
  if (!(await registration())) return setPushState('unsupported');
  if (Notification.permission === 'denied') return setPushState('denied');
  await askKey().catch(() => {}); // offline: decide with what's known
  const sub = await subscription();
  const mine = load('pushUser') === currentUser()?.id;
  if (!sub || Notification.permission !== 'granted' || !mine) {
    return setPushState(serverKey === null ? 'unavailable' : 'off');
  }
  setPushState('on');
  try {
    setPushPrefs(await api('/push/subscription', { method: 'PUT', body: sub.toJSON() }));
  } catch {
    /* offline: the choices show once it's back */
  }
}

/**
 * Turn notifications on for this device: the permission first (iOS only asks
 * straight from a tap), then a subscription the server keeps. Resolves to true
 * once on; throws when the server can't take it.
 */
export async function enablePush() {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    setPushState(permission === 'denied' ? 'denied' : 'off');
    return false;
  }
  const key = await askKey();
  if (!key) {
    setPushState('unavailable');
    throw new Error('Notifications aren’t set up on the server yet');
  }
  const reg = await activeRegistration();
  let sub = await reg.pushManager.getSubscription();
  if (sub && !madeWith(sub, key)) {
    await sub.unsubscribe();
    sub = null;
  }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) });
  const prefs = await api('/push/subscription', {
    method: 'PUT',
    body: { ...sub.toJSON(), friend_workouts: true, high_fives: true, team_goal: true, rest_over: true },
  });
  save('pushUser', currentUser()?.id ?? null);
  setPushPrefs(prefs);
  setPushState('on');
  return true;
}

/** Turn notifications off for this device. */
export async function disablePush() {
  const sub = await subscription();
  if (sub) {
    await api(endpointQuery(sub), { method: 'DELETE' });
    await sub.unsubscribe().catch(() => {});
  }
  save('pushUser', null);
  setPushPrefs(null);
  setPushState('off');
}

/** Tell this device about one kind of thing, or not. */
export async function setPushKind(kind, on) {
  const sub = await subscription();
  if (!sub) return loadPush();
  setPushPrefs(await api('/push/subscription', { method: 'PUT', body: { ...sub.toJSON(), [kind]: on } }));
}

/** A notification to this device now, to see they work. */
export async function testPush() {
  const sub = await subscription();
  if (!sub) throw new Error('Turn notifications on first');
  try {
    await api('/push/test', { method: 'POST', body: { endpoint: sub.endpoint } });
  } catch (err) {
    if (err instanceof ApiError && (err.status === 410 || err.status === 404)) {
      // The push service forgot this device: sign it up again.
      await sub.unsubscribe().catch(() => {});
      setPushState('off');
      throw new Error('This device was signed out of notifications. Turn them on again.');
    }
    throw err;
  }
}

/**
 * Before signing out: this device stops getting the account's notifications.
 * Never holds the sign-out up for long (offline: the server forgets the device
 * once its push service says it's gone).
 */
export async function leavePush() {
  const quit = (async () => {
    const sub = await subscription();
    if (!sub) return;
    await api(endpointQuery(sub), { method: 'DELETE' }).catch(() => {});
    await sub.unsubscribe().catch(() => {});
  })();
  await Promise.race([quit, new Promise((resolve) => setTimeout(resolve, 3000))]).catch(() => {});
  save('pushUser', null);
}

// A tapped notification while the app is open: go where it points.
if (supported()) {
  navigator.serviceWorker.addEventListener('message', (event) => {
    if (event.data?.type === 'open' && typeof event.data.path === 'string') goTo(event.data.path);
  });
}

// ---- the rest timer -------------------------------------------------------------------

/** What the alert says: the set that's next ("Bench Press · Set 3"). */
export function nextSetText(d) {
  const focus = d?.focus;
  const ex = d?.exercises?.[focus?.ex];
  if (!ex || !(focus.set >= 0) || !ex.sets[focus.set]) return 'Time for your next set.';
  const label = setLabel(ex.sets, focus.set);
  return `${ex.name?.trim() || 'Next exercise'} · ${label === 'W' ? 'Warm-up' : `Set ${label}`}`;
}

async function scheduleRest(endsAt) {
  const sub = await subscription();
  if (!sub) return;
  await api('/push/rest', {
    method: 'PUT',
    body: { endpoint: sub.endpoint, ends_at: endsAt, body: nextSetText(draft()) },
  });
}

async function cancelRest() {
  const sub = await subscription();
  if (sub) await api(`/push/rest?endpoint=${encodeURIComponent(sub.endpoint)}`, { method: 'DELETE' });
}

// Whenever a rest starts, changes (+15 s) or stops, the server hears of it, so
// the alert comes when it's over, with the screen locked or in another app.
// While the app is on screen the timer chimes itself (lib/rest.js), so just
// before the end a visible app calls the alert off. Offline (no signal at the
// gym): no alert, the in-app timer still works.
createRoot(() => {
  let sending;
  let calling;
  let scheduled = null; // the end the server was told about
  createEffect(
    on(
      // Also when notifications come on (the app starts mid-rest, say).
      [() => draft()?.restEndsAt ?? null, pushState, restAlerts, () => pushPrefs()?.rest_over],
      ([endsAt]) => {
        clearTimeout(sending);
        clearTimeout(calling);
        if (pushState() !== 'on' || !restAlerts() || pushPrefs()?.rest_over === false) return;
        if (!endsAt) {
          if (scheduled && Date.parse(scheduled) > Date.now()) cancelRest().catch(() => {});
          scheduled = null;
          return;
        }
        const left = Date.parse(endsAt) - Date.now();
        if (left < 3000) return;
        // A few +15 s taps in a row make one call.
        sending = setTimeout(() => {
          scheduleRest(endsAt).then(
            () => (scheduled = endsAt),
            () => {},
          );
        }, 400);
        calling = setTimeout(() => {
          if (document.visibilityState === 'visible' && scheduled === endsAt) cancelRest().catch(() => {});
        }, left - 2500);
      },
    ),
  );
});
