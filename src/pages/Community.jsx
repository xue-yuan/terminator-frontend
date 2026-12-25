import { createMemo, createSignal, For, onCleanup, onMount, Show } from 'solid-js';
import { A } from '@solidjs/router';
import { Check, Hand, Users } from 'lucide-solid';
import { OfflineError } from '../lib/api';
import { community, feed, highFive, progression, refreshAll, teamGoal } from '../lib/data';
import { describeAmount, describeProgress, topTier } from '../lib/achievements';
import { currentUser } from '../lib/auth';
import { togetherTotals, weeklyTitles, weekState } from '../lib/team';
import { addDays, startOfDay } from '../lib/dates';
import { formatDay, formatTime, plural } from '../lib/format';
import { toast } from '../lib/toast';
import { Badge, CommunityTag } from '../components/Achievement';
import Avatar, { AvatarStack } from '../components/Avatar';
import { EmptyState, PageHeader, Section, Spinner } from '../components/ui';

/**
 * Everyone who trains here: this week's goal for everyone together, who
 * finished a workout and when (high-five it), and the players with their
 * titles. By name, never ranked: everyone trains for themselves.
 */
export default function Community() {
  const [failed, setFailed] = createSignal(null);
  onMount(async () => {
    await Promise.all([community.refresh(), teamGoal.refresh(), feed.refresh()]);
    refreshAll(); // high-fives on your workouts, among the rest
    const err = community.error() ?? teamGoal.error() ?? feed.error();
    if (err) setFailed(err.message);
    else if (!community.data() && !navigator.onLine) setFailed(new OfflineError().message);
  });
  const players = () => community.data() ?? [];
  const byId = createMemo(() => new Map(players().map((p) => [p.id, p])));

  return (
    <>
      <PageHeader back="/profile" backLabel="You" title="Community" />
      <Show
        when={players().length}
        fallback={
          <Show when={!community.loading()} fallback={<Spinner class="mx-auto mt-12 block text-label-2" />}>
            <div class="card mt-3">
              <EmptyState icon={Users} title="Couldn't load who's here" body={failed() ?? "You're offline."} />
            </div>
          </Show>
        }
      >
        <Show when={teamGoal.data()}>{(goal) => <Goal goal={goal()} byId={byId()} />}</Show>
        <Feed />
        <Show when={progression.data()}>{(p) => <Together progress={p()} />}</Show>

        <Section
          title={plural(players().length, 'player')}
          footer="Everyone who trains here, by name. Wear your titles from Achievements and everyone here sees them."
        >
          <For each={players()}>
            {(p) => (
              <div class="row" style={{ '--sep-inset': '4.25rem' }}>
                <Avatar id={p.id} name={p.name} you={p.you} />
                <span class="min-w-0 flex-1">
                  {/* The tags go to the next line rather than cutting the name short. */}
                  <span class="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
                    <span class="max-w-full truncate font-medium">{p.name}</span>
                    <Show when={p.you}>
                      <span class="pill shrink-0">You</span>
                    </Show>
                    <Show when={p.community_title}>{(t) => <CommunityTag title={t()} />}</Show>
                  </span>
                  <Show when={p.title} fallback={<span class="t-foot block truncate text-label-3">No title yet</span>}>
                    <span class="t-sub flex items-center gap-1.5 truncate font-medium">
                      <Badge medal={p.title.medal} icon="star" size={16} /> {p.title.title}
                    </span>
                  </Show>
                </span>
                <span class="num t-foot shrink-0 font-semibold text-label-2">Lv {p.level}</span>
              </div>
            )}
          </For>
        </Section>
      </Show>
    </>
  );
}

/** This week's goal for everyone together: how far along it is, and who has trained. */
function Goal(props) {
  const g = () => props.goal;
  const left = () => Math.max(0, g().target - g().total);
  const sunday = () => addDays(new Date(`${g().week_end}T00:00:00`), -1);
  return (
    <Section
      class="mt-2"
      title="This Week Together"
      footer={
        (g().weeks_reached
          ? `You've been part of ${plural(g().weeks_reached, 'reached goal')}${g().streak > 1 ? `, ${g().streak} weeks in a row` : ''}. `
          : '') + 'A week counts toward the community titles above when the goal is reached and you trained that week.'
      }
    >
      <div class="px-4 pt-3 pb-4">
        <div class="flex items-baseline justify-between gap-3">
          <p class="num">
            <span class="text-[34px] leading-10 font-semibold">{g().total}</span>
            <span class="ml-1 text-[17px] font-medium text-label-2">/ {plural(g().target, 'workout')}</span>
          </p>
          <Show
            when={g().reached}
            fallback={
              <span class="t-foot text-label-2">
                {left()} to go · ends {formatDay(sunday())}
              </span>
            }
          >
            <span class="pill pill-accent shrink-0">
              <Check size={12} strokeWidth={3} /> Reached
            </span>
          </Show>
        </div>
        <div
          class="mt-2 h-2.5 overflow-hidden rounded-full bg-fill"
          role="progressbar"
          aria-valuemin="0"
          aria-valuemax={g().target}
          aria-valuenow={g().total}
        >
          <div
            class="h-full rounded-full bg-accent transition-[width] duration-700 ease-ios"
            style={{ width: `${Math.min(100, (g().total / g().target) * 100)}%` }}
          />
        </div>
        <Show when={g().trained.length}>
          <div class="mt-3 flex items-center gap-2">
            <AvatarStack people={g().trained.map((id) => props.byId.get(id) ?? { id })} />
            <span class="t-foot text-label-2">{plural(g().trained.length, 'player')} trained this week</span>
          </div>
        </Show>
      </div>
      <For each={weeklyTitles(progression.data(), g())}>{(row) => <WeeklyTitle row={row} goal={g()} />}</For>
    </Section>
  );
}

/**
 * A weekly community title still ahead: its next tier, how many weeks along,
 * and what this week does for it.
 */
function WeeklyTitle(props) {
  const a = () => props.row.achievement;
  const state = () => weekState(props.goal, currentUser()?.id);
  const unit = () => (a().id === 'team_streak' ? 'in a row' : props.row.need === 1 ? 'week' : 'weeks');
  const note = () => {
    const s = state();
    if (a().id === 'full_house') {
      const { full_house_needed: needed, full_house_here: here } = props.goal;
      if (needed < 2) return { text: 'Once two or more people train regularly' };
      if (here >= needed) return { text: 'Everyone’s here this week!', done: true };
      return { text: `${here} of ${needed} here this week` };
    }
    if (a().id === 'team_streak') {
      if (s === 'counted') return { text: 'This week keeps it going', done: true };
      if (s === 'needs_all') return { text: 'Keeps going once the goal is reached' };
      return {
        text: props.goal.streak
          ? 'Train this week to keep it going'
          : 'Train in a week the goal is reached to start one',
      };
    }
    if (s === 'counted') return { text: 'This week counts', done: true };
    if (s === 'needs_you') return { text: 'Reached: train this week to count it' };
    if (s === 'needs_all') return { text: 'You’re in · counts once it’s reached' };
    return { text: 'Train in a week the goal is reached' };
  };
  return (
    <A href="/achievements" class="row row-tap" style={{ '--sep-inset': '3.75rem' }}>
      <Badge medal={props.row.tier.medal} icon={a().icon} size={32} />
      <span class="min-w-0 flex-1">
        <span class="block truncate font-medium">{props.row.tier.title}</span>
        <span class="t-foot flex items-start gap-1 text-label-2" classList={{ '!text-accent': !!note().done }}>
          <Show when={note().done}>
            <Check size={12} strokeWidth={3} class="mt-[3px] shrink-0" />
          </Show>
          <span>{note().text}</span>
        </span>
      </span>
      <span class="num t-foot shrink-0 text-right font-semibold text-label-2">
        {props.row.have} / {props.row.need}
        <span class="block font-normal">{unit()}</span>
      </span>
    </A>
  );
}

/**
 * Everyone's running totals (bench sets, tonnage...), each against its next
 * community title, with your part of it and the part a title needs to be yours.
 */
function Together(props) {
  const rows = () => togetherTotals(props.progress);
  return (
    <Show when={rows().length}>
      <Section
        title="Together So Far"
        footer="Everything everyone has done since the start. A title comes once the total gets there and enough of it is yours."
      >
        <For each={rows()}>
          {(row) => {
            const a = () => row.achievement;
            const enough = () => row.ownNeed == null || row.own >= row.ownNeed;
            return (
              <A href="/achievements" class="row row-tap items-start" style={{ '--sep-inset': '3.75rem' }}>
                <Badge medal={topTier(a())?.medal} icon={a().icon} size={32} />
                <span class="min-w-0 flex-1">
                  <span class="flex items-baseline justify-between gap-3">
                    <span class="min-w-0 truncate font-medium">{a().name}</span>
                    <Show
                      when={!row.done}
                      fallback={
                        <span class="t-foot inline-flex shrink-0 items-center gap-0.5 font-semibold text-accent">
                          <Check size={12} strokeWidth={3} /> Done
                        </span>
                      }
                    >
                      <span class="num t-foot shrink-0 font-semibold text-label-2">
                        {describeProgress(a(), row.tier.target)}
                      </span>
                    </Show>
                  </span>
                  <span class="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-fill" role="presentation">
                    <span
                      class="block h-full rounded-full bg-accent transition-[width] duration-700 ease-ios"
                      style={{ width: `${row.fraction * 100}%` }}
                    />
                  </span>
                  <span class="t-foot mt-1 flex items-center gap-3 text-label-2">
                    <span class="min-w-0 flex-1 truncate">{row.done ? row.tier.title : `Next: ${row.tier.title}`}</span>
                    <span
                      class="num inline-flex shrink-0 items-center gap-0.5"
                      classList={{ 'text-accent': !row.done && enough() }}
                    >
                      <Show
                        when={!row.done && !enough()}
                        fallback={
                          <>
                            <Show when={!row.done}>
                              <Check size={12} strokeWidth={3} />
                            </Show>
                            Your part {describeAmount(a(), row.own)}
                          </>
                        }
                      >
                        Your part {describeAmount(a(), row.own)} / {describeAmount(a(), row.ownNeed)}
                      </Show>
                    </span>
                  </span>
                </span>
              </A>
            );
          }}
        </For>
      </Section>
    </Show>
  );
}

/** Who finished a workout today, and when (nothing more about it), with a high-five for each. */
function Feed() {
  const [busy, setBusy] = createSignal(null);
  // Today only, by this device's clock: what's cached from yesterday goes, and so does
  // everything when the app comes back after midnight (and fetches the new day's).
  const [today, setToday] = createSignal(startOfDay(new Date()).getTime());
  const onVisible = () => {
    if (document.visibilityState !== 'visible') return;
    const now = startOfDay(new Date()).getTime();
    if (now === today()) return;
    setToday(now);
    feed.refresh();
  };
  document.addEventListener('visibilitychange', onVisible);
  onCleanup(() => document.removeEventListener('visibilitychange', onVisible));
  const items = () => (feed.data() ?? []).filter((f) => Date.parse(f.at) >= today());
  const toggle = async (item) => {
    navigator.vibrate?.(8);
    setBusy(item.workout_id);
    try {
      await highFive(item.workout_id, !item.high_fived);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(null);
    }
  };
  return (
    <Section title="Today">
      <For each={items()} fallback={<p class="row t-sub text-label-2">Workouts finished today show up here.</p>}>
        {(item) => (
          <div class="row" style={{ '--sep-inset': '4.25rem' }}>
            <Avatar id={item.player_id} name={item.name} you={item.you} size={40} />
            <span class="min-w-0 flex-1">
              <span class="block truncate font-medium">{item.you ? 'You' : item.name}</span>
              <span class="t-foot block truncate text-label-2">Finished a workout · {formatTime(item.at)}</span>
              <Show when={item.you && item.high_fivers.length}>
                <span class="t-foot flex items-center gap-1 text-accent">
                  <Hand size={13} class="shrink-0" />
                  <span class="truncate">{item.high_fivers.join(', ')} high-fived</span>
                </span>
              </Show>
            </span>
            <Show when={!item.you}>
              <button
                type="button"
                class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-transform active:scale-90 disabled:opacity-60"
                classList={{
                  'bg-accent text-on-accent': item.high_fived,
                  'bg-accent-soft text-accent': !item.high_fived,
                }}
                aria-pressed={item.high_fived}
                aria-label={`High-five ${item.name}`}
                title={item.high_fived ? 'High-fived' : 'High-five'}
                disabled={busy() === item.workout_id}
                onClick={() => toggle(item)}
              >
                <Hand size={19} classList={{ 'anim-pop': item.high_fived }} />
              </button>
            </Show>
          </div>
        )}
      </For>
    </Section>
  );
}
