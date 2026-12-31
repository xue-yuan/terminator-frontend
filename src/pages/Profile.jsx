import { createEffect, createSignal, For, on, Show } from 'solid-js';
import { A } from '@solidjs/router';
import {
  Bell,
  BookOpen,
  CalendarRange,
  ChevronRight,
  Download,
  Music,
  RotateCw,
  Ruler,
  Scale,
  Share,
  ShieldCheck,
  Target,
  Trash2,
  TriangleAlert,
  Users,
  X,
} from 'lucide-solid';
import { api } from '../lib/api';
import { currentUser, isAdmin, signOut, updateUser } from '../lib/auth';
import { levelProgress, unlocks } from '../lib/achievements';
import { bodyWeightList, community, goalList, measurementList, progression, refreshAll } from '../lib/data';
import { formatDay, formatWeight, plural } from '../lib/format';
import { canPromptInstall, isIOS, isStandalone, promptInstall } from '../lib/install';
import { online } from '../lib/network';
import {
  celebrate,
  distanceUnit,
  restSeconds,
  restSound,
  setCelebrate,
  setDistanceUnit,
  setRestSeconds,
  setRestSound,
  setUnit,
  setWeightStepKg,
  setWeightStepLb,
  unit,
  weightStepKg,
  weightStepLb,
} from '../lib/prefs';
import { discardEntry, failedEntries, pendingEntries, retryFailed } from '../lib/sync';
import { connectSpotify, disconnectSpotify, spotifyStatus } from '../lib/spotify';
import { setTheme, theme } from '../lib/theme';
import { toast } from '../lib/toast';
import {
  disablePush,
  enablePush,
  leavePush,
  loadPush,
  PUSH_KINDS,
  pushPrefs,
  pushState,
  restAlerts,
  setPushKind,
  testPush,
} from '../lib/push';
import { BUILD, checkForUpdate } from '../lib/updates';
import { Badge, CommunityTag, XpBar } from '../components/Achievement';
import DataTransfer from '../components/DataTransfer';
import { SwipeRow } from '../components/SwipeRow';
import ThemePicker from '../components/ThemePicker';
import { ConfirmSheet, PageHeader, Section, Segmented, Sheet, Spinner, Switch } from '../components/ui';

/** What a queued change is, for the list of rejected ones. */
function describeEntry(entry) {
  if (entry.type === 'exercise') return `Exercise: ${entry.data?.name ?? ''}`;
  if (entry.type === 'goal') return entry.op === 'delete' ? 'Delete goal' : 'Goal';
  if (entry.type === 'bodyMeasurement') return entry.op === 'delete' ? 'Delete measurements' : 'Measurements';
  if (entry.type === 'bodyWeight') {
    return entry.op === 'delete' ? 'Delete weigh-in' : `Body weight: ${entry.data?.weight} ${entry.data?.unit}`;
  }
  return entry.op === 'delete' ? 'Delete workout' : entry.data?.name || 'Workout';
}

/** A setting whose choices sit under its label in the same cell. */
function Choice(props) {
  return (
    <div class="px-4 py-3">
      <div class="mb-2 flex items-baseline justify-between gap-3">
        <span>{props.label}</span>
        <Show when={props.hint}>
          <span class="t-foot text-right text-label-2">{props.hint}</span>
        </Show>
      </div>
      {props.children}
    </div>
  );
}

const initials = (name) =>
  (name ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('') || '?';

export default function Profile() {
  const user = currentUser;
  const [confirmSignOut, setConfirmSignOut] = createSignal(false);
  const unsynced = () => pendingEntries().length + failedEntries().length;
  async function leaveAndSignOut() {
    await leavePush(); // this device stops getting the account's notifications
    await signOut();
  }

  const [spotifyBusy, setSpotifyBusy] = createSignal(false);
  async function connect() {
    setSpotifyBusy(true);
    try {
      await connectSpotify(); // leaves for Spotify's sign-in; keep the spinner until the page goes
      setTimeout(() => setSpotifyBusy(false), 5000);
    } catch (err) {
      toast(err.message, 'error');
      setSpotifyBusy(false);
    }
  }
  async function disconnect() {
    setSpotifyBusy(true);
    try {
      await disconnectSpotify();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setSpotifyBusy(false);
    }
  }

  const [retrying, setRetrying] = createSignal(false);
  const retry = async () => {
    setRetrying(true);
    try {
      await retryFailed();
    } finally {
      setRetrying(false);
    }
  };

  const [editingName, setEditingName] = createSignal(false);

  return (
    <>
      <PageHeader
        title="You"
        actions={
          <button type="button" class="btn btn-plain h-11 px-2" onClick={() => setEditingName(true)}>
            Edit
          </button>
        }
      />

      {/* You, the title you wear and your level: tap for the achievements. */}
      <A href="/achievements" class="card mt-2 block px-4 py-3 transition-opacity active:opacity-70">
        <span class="flex items-center gap-3">
          <span class="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-accent to-accent-2 text-[22px] font-semibold text-on-accent">
            {initials(user()?.full_name)}
          </span>
          <span class="min-w-0 flex-1">
            <span class="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
              <span class="t-title3 max-w-full truncate">{user()?.full_name || 'You'}</span>
              <Show when={progression.data()?.community_title}>{(t) => <CommunityTag title={t()} />}</Show>
            </span>
            <Show when={progression.data()?.title}>
              {(title) => (
                <span class="t-sub flex items-center gap-1.5 truncate font-medium">
                  <Badge medal={title().medal} icon="star" size={16} /> {title().title}
                </span>
              )}
            </Show>
            <span class="t-foot block truncate text-label-2">{user()?.email}</span>
          </span>
          <ChevronRight size={17} class="-mr-1 shrink-0 text-label-3" />
        </span>
        <Show when={progression.data()}>
          {(p) => {
            const level = () => levelProgress(p().xp, p().rules.level_step);
            return (
              <span class="mt-3 flex items-center gap-3">
                <span class="t-foot shrink-0 font-semibold">Level {level().level}</span>
                <span class="flex-1">
                  <XpBar fraction={level().fraction} />
                </span>
                <span class="num t-cap shrink-0 text-label-2">
                  {unlocks(p()).length} {unlocks(p()).length === 1 ? 'title' : 'titles'}
                </span>
              </span>
            );
          }}
        </Show>
      </A>

      {/* Only shown when something needs you: the server refused a change. */}
      <Show when={failedEntries().length}>
        <Section
          title="Couldn't upload"
          footer="The server refused these changes. Retry them, or swipe one left to discard it."
        >
          <For each={failedEntries()}>
            {(entry) => (
              <SwipeRow
                actions={[{ label: 'Discard', icon: Trash2, tone: 'bad', onAction: () => discardEntry(entry.version) }]}
              >
                <div class="row" style={{ '--sep-inset': '3.25rem' }}>
                  <TriangleAlert size={20} class="w-6 shrink-0 text-bad" />
                  <div class="min-w-0 flex-1">
                    <p class="truncate">
                      {describeEntry(entry)}
                      <Show when={entry.type === 'workout' && entry.data}> · {formatDay(entry.data.performed_at)}</Show>
                    </p>
                    <p class="t-foot text-label-2">{entry.error}</p>
                  </div>
                </div>
              </SwipeRow>
            )}
          </For>
          <button
            type="button"
            class="row row-tap text-accent"
            style={{ '--sep-inset': '3.25rem' }}
            disabled={!online() || retrying()}
            onClick={retry}
          >
            <RotateCw size={19} class="w-6" classList={{ 'animate-spin': retrying() }} /> Retry All
          </button>
        </Section>
      </Show>

      <Section class="mt-2">
        <A href="/goals" class="row row-tap" style={{ '--sep-inset': '3.75rem' }}>
          <span class="row-icon bg-[#ff3b30]">
            <Target size={18} />
          </span>
          <span class="flex-1">Goals</span>
          <span class="row-value t-sub">
            <Show when={goalList().filter((g) => !g.achieved_at).length} fallback="Set one">
              {(n) => `${n()} working towards`}
            </Show>
          </span>
          <ChevronRight size={17} class="-mr-1 shrink-0 text-label-3" />
        </A>
        <A href="/recap" class="row row-tap" style={{ '--sep-inset': '3.75rem' }}>
          <span class="row-icon bg-[#ff9500]">
            <CalendarRange size={18} />
          </span>
          <span class="flex-1">Recap</span>
          <span class="row-value t-sub">Your week and month</span>
          <ChevronRight size={17} class="-mr-1 shrink-0 text-label-3" />
        </A>
        <A href="/community" class="row row-tap" style={{ '--sep-inset': '3.75rem' }}>
          <span class="row-icon bg-[#5856d6]">
            <Users size={18} />
          </span>
          <span class="flex-1">Community</span>
          <span class="row-value t-sub">
            <Show when={community.data()?.length} fallback="Who trains here">
              {(n) => plural(n(), 'player')}
            </Show>
          </span>
          <ChevronRight size={17} class="-mr-1 shrink-0 text-label-3" />
        </A>
      </Section>

      <Section title="Body">
        <A href="/body" class="row row-tap" style={{ '--sep-inset': '3.75rem' }}>
          <span class="row-icon bg-[#34c759]">
            <Scale size={18} />
          </span>
          <span class="shrink-0">Weight &amp; Body Fat</span>
          <span class="row-value t-sub min-w-0 flex-1 truncate text-right">
            <Show when={bodyWeightList()[0]}>
              {(last) =>
                [
                  `${formatWeight(last().weight)} ${last().unit}`,
                  // When it was is on the Body page: next to the long label it only got cut off.
                  last().body_fat != null ? `${Math.round(last().body_fat * 10) / 10}%` : null,
                ]
                  .filter(Boolean)
                  .join(' · ')
              }
            </Show>
          </span>
          <ChevronRight size={17} class="-mr-1 shrink-0 text-label-3" />
        </A>
        <A href="/measurements" class="row row-tap" style={{ '--sep-inset': '3.75rem' }}>
          <span class="row-icon bg-[#5ac8fa]">
            <Ruler size={18} />
          </span>
          <span class="shrink-0">Measurements</span>
          <span class="row-value t-sub min-w-0 flex-1 truncate text-right">
            <Show when={measurementList()[0]?.waist != null}>
              Waist {Math.round(measurementList()[0].waist * 10) / 10} {measurementList()[0].unit}
            </Show>
          </span>
          <ChevronRight size={17} class="-mr-1 shrink-0 text-label-3" />
        </A>
      </Section>

      <Show when={isAdmin()}>
        <Section title="Admin">
          <A href="/admin/library" class="row row-tap" style={{ '--sep-inset': '3.75rem' }}>
            <span class="row-icon bg-accent">
              <BookOpen size={18} />
            </span>
            <span class="flex-1">Exercise Library</span>
            <span class="row-value t-sub">Built-in exercises</span>
            <ChevronRight size={17} class="-mr-1 shrink-0 text-label-3" />
          </A>
          <A href="/admin" class="row row-tap" style={{ '--sep-inset': '3.75rem' }}>
            <span class="row-icon bg-[#5e5ce6]">
              <ShieldCheck size={18} />
            </span>
            <span class="flex-1">Access</span>
            <span class="row-value t-sub">Who can use the app</span>
            <ChevronRight size={17} class="-mr-1 shrink-0 text-label-3" />
          </A>
        </Section>
      </Show>

      <Section title="Training">
        <Choice label="Rest timer" hint="After each logged set">
          <Segmented
            label="Rest timer"
            value={restSeconds()}
            options={[
              [0, 'Off'],
              [60, '1:00'],
              [90, '1:30'],
              [120, '2:00'],
              [180, '3:00'],
            ]}
            onChange={setRestSeconds}
          />
        </Choice>
        <div class="row">
          <span class="flex-1">
            Sound when rest is over
            <span class="t-foot block text-label-2">
              A short chime over your music, while the app is open. Silent mode mutes it.
            </span>
          </span>
          <Switch label="Sound when rest is over" checked={restSound()} onChange={setRestSound} />
        </div>
        <div class="row">
          <span class="flex-1">
            Celebrate finished workouts
            <span class="t-foot block text-label-2">Confetti and a short fanfare. Silent mode mutes the sound.</span>
          </span>
          <Switch label="Celebrate finished workouts" checked={celebrate()} onChange={setCelebrate} />
        </div>
        <Choice label="Default unit" hint="New exercises and totals">
          <Segmented
            label="Default unit"
            value={unit()}
            options={[
              ['kg', 'kg'],
              ['lb', 'lb'],
            ]}
            onChange={setUnit}
          />
        </Choice>
        <Choice label="Distance unit" hint="Cardio">
          <Segmented
            label="Distance unit"
            value={distanceUnit()}
            options={[
              ['km', 'km'],
              ['mi', 'mi'],
            ]}
            onChange={setDistanceUnit}
          />
        </Choice>
        <Choice label="Weight step (kg)" hint="The − / + buttons">
          <Segmented
            label="Weight step in kg"
            value={weightStepKg()}
            options={[
              [1, '1'],
              [2, '2'],
              [2.5, '2.5'],
              [5, '5'],
            ]}
            onChange={setWeightStepKg}
          />
        </Choice>
        <Choice label="Weight step (lb)" hint="The − / + buttons">
          <Segmented
            label="Weight step in lb"
            value={weightStepLb()}
            options={[
              [2.5, '2.5'],
              [5, '5'],
              [10, '10'],
            ]}
            onChange={setWeightStepLb}
          />
        </Choice>
      </Section>
      <p class="group-footer">
        Each exercise remembers the unit you last logged it in; change it from the exercise's menu while logging.
      </p>

      <Notifications />

      <Show when={spotifyStatus().configured}>
        <Section title="Music">
          <div class="row" style={{ '--sep-inset': '3.75rem' }}>
            <span class="row-icon bg-[#1db954]">
              <Music size={18} />
            </span>
            <div class="min-w-0 flex-1">
              <p>Spotify</p>
              <p class="t-foot text-label-2">
                <Show when={spotifyStatus().connected} fallback="Control playback while logging (needs Premium)">
                  Connected: controls show while logging
                </Show>
              </p>
            </div>
            <Show
              when={spotifyStatus().connected}
              fallback={
                <button
                  type="button"
                  class="btn btn-sm btn-primary"
                  aria-busy={spotifyBusy()}
                  disabled={!online()}
                  onClick={connect}
                >
                  Connect
                </button>
              }
            >
              <button
                type="button"
                class="btn btn-sm btn-gray"
                aria-busy={spotifyBusy()}
                disabled={!online()}
                onClick={disconnect}
              >
                Disconnect
              </button>
            </Show>
          </div>
        </Section>
      </Show>

      <Section
        title="Data"
        footer={`Import a Terminator backup or CSV, or a CSV from Strong or Hevy. Importing the same file again updates instead of duplicating.${online() ? '' : ' Needs a connection.'}`}
      >
        <DataTransfer />
      </Section>

      <Section
        title="Appearance"
        footer="Every theme comes in light and dark. Automatic follows your iPhone’s setting."
      >
        <ThemePicker />
        <Choice label="Light or Dark">
          <Segmented
            label="Light or dark"
            value={theme()}
            options={[
              ['system', 'Automatic'],
              ['light', 'Light'],
              ['dark', 'Dark'],
            ]}
            onChange={setTheme}
          />
        </Choice>
      </Section>

      <Section title="App">
        <div class="row">
          <div class="min-w-0 flex-1">
            <Show when={!isStandalone()} fallback={<p>Installed on this device</p>}>
              <p>Install the app</p>
              <p class="t-foot text-label-2">
                <Show when={isIOS() && !canPromptInstall()} fallback="Home screen icon, full screen, works offline.">
                  In Safari tap <Share size={13} class="inline align-[-2px]" /> Share → “Add to Home Screen”.
                </Show>
              </p>
            </Show>
          </div>
          <Show when={canPromptInstall()}>
            <button type="button" class="btn btn-sm btn-primary" onClick={promptInstall}>
              <Download size={14} /> Install
            </button>
          </Show>
        </div>
        <VersionRow />
      </Section>

      <div class="group mt-8">
        <button type="button" class="row row-tap justify-center text-bad" onClick={() => setConfirmSignOut(true)}>
          Sign Out
        </button>
      </div>

      <NameSheet open={editingName()} onClose={() => setEditingName(false)} />

      <ConfirmSheet
        open={confirmSignOut()}
        onClose={() => setConfirmSignOut(false)}
        onConfirm={leaveAndSignOut}
        title="Sign Out?"
        confirmLabel="Sign Out"
        danger={unsynced() > 0}
      >
        <Show when={unsynced()} fallback="Your data stays safe on the server.">
          {plural(unsynced(), 'change')} {unsynced() === 1 ? "hasn't" : "haven't"} been uploaded yet and will be lost.
          Connect to the internet first if you can.
        </Show>
      </ConfirmSheet>
    </>
  );
}

const NAME_MAX = 40; // the server's limit too

/** Your name as others see it (Community, share cards): it starts as your Google account's. */
function NameSheet(props) {
  const [name, setName] = createSignal('');
  const [busy, setBusy] = createSignal(false);
  let input;
  createEffect(
    on(
      () => props.open,
      (open) => {
        if (!open) return;
        setName(currentUser()?.full_name ?? '');
        // After the sheet has risen: focusing during the slide makes iOS jump.
        setTimeout(() => input?.focus(), 320);
      },
    ),
  );
  const tidy = () => name().split(/\s+/).filter(Boolean).join(' ');
  const changed = () => tidy() !== (currentUser()?.full_name ?? '');

  async function save(e) {
    e.preventDefault();
    if (!tidy() || busy()) return;
    if (!changed()) return props.onClose();
    setBusy(true);
    try {
      updateUser(await api('/users/me', { method: 'PATCH', body: { full_name: tidy() } }));
      refreshAll({ force: true }); // the community list has your new name
      toast('Name changed', 'success');
      props.onClose();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={props.open} onClose={() => props.onClose()} title="Your Name" locked={busy()}>
      <form onSubmit={save}>
        <div class="group">
          <label class="row">
            <input
              ref={input}
              class="field-inline"
              aria-label="Name"
              placeholder="Name"
              autocomplete="nickname"
              enterkeyhint="done"
              maxlength={NAME_MAX}
              value={name()}
              onInput={(e) => setName(e.currentTarget.value)}
            />
            <Show when={name()}>
              <button
                type="button"
                class="-mr-1.5 grid size-8 shrink-0 place-items-center active:opacity-60"
                aria-label="Clear name"
                onClick={() => {
                  setName('');
                  input.focus();
                }}
              >
                <span class="grid size-[18px] place-items-center rounded-full bg-label-3 text-card">
                  <X size={12} strokeWidth={3.5} />
                </span>
              </button>
            </Show>
          </label>
        </div>
        <p class="group-footer">
          What everyone sees in Community and on the pictures you share.{online() ? '' : ' Needs a connection.'}
        </p>
        <button
          type="submit"
          class="btn btn-lg btn-primary btn-block mt-4"
          aria-busy={busy()}
          disabled={!tidy() || !online()}
        >
          Save
        </button>
      </form>
    </Sheet>
  );
}

/** Which version this is (build time, commit), and a way to look for a newer one. */
function VersionRow() {
  const [checking, setChecking] = createSignal(false);
  const built = new Date(BUILD.time).toLocaleString('en', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });

  async function check() {
    setChecking(true);
    try {
      const result = await checkForUpdate();
      // 'ready': the "new version" prompt shows by itself.
      if (result === 'latest') toast("You're on the latest version", 'success');
      if (result === 'unavailable') toast(online() ? "Updates aren't available here" : "You're offline", 'error');
    } finally {
      setChecking(false);
    }
  }

  return (
    <div class="row">
      <span class="min-w-0 flex-1">
        Version
        <span class="t-foot num block text-label-2">
          {built}
          {BUILD.commit ? ` · ${BUILD.commit}` : ''}
        </span>
      </span>
      <button type="button" class="btn btn-sm" aria-busy={checking()} disabled={checking()} onClick={check}>
        Check for Updates
      </button>
    </div>
  );
}

/**
 * Notifications on this device (lib/push.js): on or off, and what about. Each
 * change waits on the server, with a spinner, and says so when it can't.
 */
function Notifications() {
  const [busy, setBusy] = createSignal(null); // 'main', a kind, or 'test'
  loadPush();
  const run = async (what, job) => {
    setBusy(what);
    try {
      return await job();
    } catch (err) {
      toast(err.message || "Couldn't change notifications", 'error');
    } finally {
      setBusy(null);
    }
  };
  const toggle = (on) =>
    run('main', async () => {
      if (!on) return disablePush();
      const done = await enablePush();
      if (done) toast('Notifications are on', 'success');
    });
  const note = () =>
    ({
      install:
        'On iPhone, notifications work in the app on your Home Screen: open this page in Safari, tap Share, then Add to Home Screen.',
      unsupported: 'This browser can’t show notifications.',
      unavailable: 'Notifications aren’t set up on the server yet.',
      denied: 'Notifications are turned off for Terminator. Turn them on in Settings → Notifications → Terminator.',
    })[pushState()];
  return (
    <>
      <Section title="Notifications">
        <div class="row" style={{ '--sep-inset': '3.75rem' }}>
          <span class="row-icon bg-[#ff3b30]">
            <Bell size={18} />
          </span>
          <span class="flex-1">
            Notifications
            <Show when={note()}>
              <span class="t-foot block text-label-2">{note()}</span>
            </Show>
          </span>
          <Show when={pushState() === 'loading' || busy() === 'main'}>
            <Spinner class="text-label-2" />
          </Show>
          <Show when={pushState() === 'on' || pushState() === 'off'}>
            <Switch label="Notifications" checked={pushState() === 'on'} disabled={!!busy()} onChange={toggle} />
          </Show>
        </div>
        <Show when={pushState() === 'on'}>
          <For each={PUSH_KINDS.filter(([kind]) => kind !== 'rest_over' || restAlerts())}>
            {([kind, label]) => (
              <div class="row">
                <span class="flex-1">{label}</span>
                <Show when={busy() === kind}>
                  <Spinner class="text-label-2" />
                </Show>
                <Switch
                  label={label}
                  checked={pushPrefs()?.[kind] ?? true}
                  disabled={!!busy() || !pushPrefs()}
                  onChange={(on) => run(kind, () => setPushKind(kind, on))}
                />
              </div>
            )}
          </For>
          <button
            type="button"
            class="row row-tap w-full text-accent"
            aria-busy={busy() === 'test'}
            disabled={!!busy()}
            onClick={() =>
              run('test', async () => {
                await testPush();
                toast('Sent. It should show up in a moment', 'success');
              })
            }
          >
            <span class="flex-1 text-left">Send a Test Notification</span>
            <Show when={busy() === 'test'}>
              <Spinner class="text-label-2" />
            </Show>
          </button>
        </Show>
      </Section>
      <p class="group-footer">
        Sent the moment it happens, on this device only. They say who and when, never what anyone lifted.
      </p>
    </>
  );
}
