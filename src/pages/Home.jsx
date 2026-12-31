import { createMemo, createSignal, For, Show } from 'solid-js';
import { A, useNavigate } from '@solidjs/router';
import { BatteryLow, CalendarRange, Check, ChevronRight, Dumbbell, Play, TrendingDown, Users } from 'lucide-solid';
import { reviewYear } from '../lib/yearReview';
import { cachedRecap, community, demoOf, goalList, progression, summary, teamGoal, workoutList } from '../lib/data';
import { statusOf, titleOf } from '../lib/goalStatus';
import { deadlineText, GoalBar, nowText } from './Goals';
import { currentUser } from '../lib/auth';
import { isCurrent, toGo, weeklyTitles, weekState } from '../lib/team';
import { addDays, startOfWeek } from '../lib/dates';
import { recapWasSeen } from '../lib/prefs';
import { openRecapAt } from './Recap';
import { describeTarget, formatDay, plural, setCount } from '../lib/format';
import { useNow } from '../lib/now';
import { greeting } from '../lib/season';
import { palette } from '../lib/theme';
import { clockText, completedSetCount, draft, isLive } from '../lib/session';
import {
  currentDeload,
  deloadSuggestion,
  endDeload,
  muscleRecovery,
  muscleWeeks,
  nextPlanDayId,
  snoozeDeload,
  startDeload,
  totalWorkouts,
  weekStreak,
  workoutsThisWeek,
} from '../lib/stats';
import { toast } from '../lib/toast';
import { confirmDiscard, useStart } from '../components/StartSheet';
import { EmptyState, PageHeader, SectionTitle, StatRow } from '../components/ui';
import { DemoThumb } from '../components/Demo';
import ExerciseNumber from '../components/ExerciseNumber';
import MuscleBars from '../components/MuscleBars';
import WeekStrip from '../components/WeekStrip';
import { AvatarStack } from '../components/Avatar';
import { Badge } from '../components/Achievement';
import { WorkoutList } from '../components/WorkoutRow';

// "Thursday 25 December"; over the holidays (lib/season.js) "Merry Christmas · Thu 25 Dec".
function today() {
  const now = new Date();
  const hello = greeting(palette(), now);
  if (!hello) return now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  return `${hello} · ${now.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}`;
}

export default function Home() {
  const { openSheet, startDay, resume } = useStart();
  const s = () => summary.data();
  const plan = () => s()?.active_plan;
  const [picked, setPicked] = createSignal(null);
  const muscles = createMemo(() => muscleWeeks(2));
  const day = () => {
    const days = plan()?.days ?? [];
    return days.find((d) => d.id === (picked() ?? nextPlanDayId())) ?? days[0];
  };

  return (
    <>
      <PageHeader eyebrow={today()} title="Today" />

      <WeekStrip />
      <div class="mt-3">
        <StatRow
          stats={[
            { label: 'This week', value: workoutsThisWeek() },
            { label: 'Streak', value: weekStreak(), unit: weekStreak() === 1 ? 'week' : 'weeks' },
            { label: 'Total', value: totalWorkouts() },
          ]}
        />
      </div>

      <YearCard />
      <Deload />
      <RecapCard />
      <TeamCard />

      <Show
        when={draft()}
        fallback={
          <UpNext
            plan={plan()}
            day={day()}
            nextId={nextPlanDayId()}
            onPick={setPicked}
            onStart={startDay}
            onEmpty={openSheet}
          />
        }
      >
        <InProgress onResume={resume} />
      </Show>

      <Recovery />
      <GoalsCard />

      <Show when={workoutList().length}>
        <SectionTitle
          action={
            <A href="/muscles" class="text-[17px] text-accent">
              See All
            </A>
          }
        >
          Sets This Week
        </SectionTitle>
        <MuscleBars weeks={muscles()} />
      </Show>

      <SectionTitle
        action={
          <Show when={workoutList().length > 3}>
            <A href="/history" class="text-[17px] text-accent">
              See All
            </A>
          </Show>
        }
      >
        Recent
      </SectionTitle>
      <Show
        when={workoutList().length}
        fallback={
          <div class="group">
            <EmptyState icon={Dumbbell} title="No workouts yet" body="Finished workouts show up here." />
          </div>
        }
      >
        <WorkoutList workouts={workoutList().slice(0, 4)} />
      </Show>
    </>
  );
}

const HOUR = 3_600_000;
/** "3 h", "2 days": until a body part is back. */
function untilReady(ms) {
  const hours = Math.max(1, Math.ceil(ms / HOUR));
  return hours < 24 ? `${hours} h` : plural(Math.round(hours / 24), 'day');
}

/** "5h ago", "3d ago": short enough for a third of the screen. */
const shortAgo = (ms) =>
  ms < 24 * HOUR ? `${Math.max(1, Math.round(ms / HOUR))}h ago` : `${Math.floor(ms / (24 * HOUR))}d ago`;

/**
 * Each body part's recovery, roughly (lib/recovery.js): ready, or how long
 * until it is, and when it was last trained. Helps pick what to train today.
 */
function Recovery() {
  const now = useNow(60_000);
  const list = createMemo(() => muscleRecovery(now()));
  return (
    <Show when={list().some((r) => r.lastAt)}>
      <SectionTitle>Recovery</SectionTitle>
      <div class="card grid grid-cols-3 [&>*]:border-separator [&>*:nth-child(n+4)]:border-t-[0.5px] [&>*:not(:nth-child(3n+1))]:border-l-[0.5px]">
        <For each={list()}>
          {(r) => (
            <div class="min-w-0 px-3.5 py-3">
              <p class="t-sub truncate font-medium">{r.label}</p>
              <span class="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-fill">
                <span
                  class="block h-full w-full origin-left rounded-full transition-transform duration-500"
                  classList={{ 'bg-ok': r.ready, 'bg-accent': !r.ready }}
                  style={{ transform: `scaleX(${Math.max(0.04, r.share)})` }}
                />
              </span>
              <p class="t-foot mt-1.5 truncate font-semibold" classList={{ 'text-ok': r.ready }}>
                {r.ready ? 'Ready' : `In ${untilReady(r.readyAt - now())}`}
              </p>
              <p class="t-cap truncate text-label-2">
                {r.lastAt ? `${plural(r.sets, 'set')} · ${shortAgo(now() - r.lastAt)}` : 'Not lately'}
              </p>
            </div>
          )}
        </For>
      </div>
      <p class="group-footer">
        A rough guide from each body part's last sets: under 4 takes about a day, 4–9 two, 10 or more three.
      </p>
    </Show>
  );
}

/** The goals you're working towards (up to three), how close each is. Opens Goals. */
function GoalsCard() {
  const active = () => goalList().filter((g) => !g.achieved_at);
  return (
    <Show when={active().length}>
      <SectionTitle
        action={
          <Show when={active().length > 3}>
            <A href="/goals" class="text-[17px] text-accent">
              See All
            </A>
          </Show>
        }
      >
        Goals
      </SectionTitle>
      <div class="group">
        <For each={active().slice(0, 3)}>
          {(goal) => {
            const status = () => statusOf(goal);
            return (
              <A href="/goals" class="row row-tap">
                <span class="min-w-0 flex-1 py-0.5">
                  <span class="flex items-baseline gap-2">
                    <span class="min-w-0 flex-1 truncate font-medium">{titleOf(goal)}</span>
                    <span class="num t-sub shrink-0 text-label-2">{Math.round(status().share * 100)}%</span>
                  </span>
                  <GoalBar share={status().share} reached={status().reached} />
                  <span class="t-foot mt-1 block truncate text-label-2">
                    {[nowText(goal, status()), deadlineText(goal)].filter(Boolean).join(' · ')}
                  </span>
                </span>
                <ChevronRight size={17} class="-mr-1 shrink-0 text-label-3" />
              </A>
            );
          }}
        </For>
      </div>
    </Show>
  );
}

function InProgress(props) {
  const now = useNow();
  return (
    <>
      <SectionTitle>In Progress</SectionTitle>
      <div class="card p-4">
        <p class="t-foot flex items-center gap-1.5 font-semibold text-accent">
          <Show when={isLive()} fallback={clockText()}>
            <span class="h-2 w-2 animate-pulse rounded-full bg-accent" />
            Live
          </Show>
        </p>
        <p class="t-title2 mt-0.5 truncate">{draft().name || 'Workout'}</p>
        <p class="t-sub text-label-2">
          {/* Only a workout timed live has a clock running (not an edit or a past one). */}
          <Show when={isLive()}>
            <span class="num">{(now(), clockText())}</span> ·{' '}
          </Show>
          {plural(completedSetCount(), 'set')} logged
        </p>
        <button type="button" class="btn btn-lg btn-primary btn-block mt-3" onClick={() => props.onResume()}>
          Resume
        </button>
        <button type="button" class="btn btn-destructive btn-block mt-1" onClick={() => confirmDiscard()}>
          {draft().mode === 'edit' ? 'Discard Changes' : 'Discard Workout'}
        </button>
      </div>
    </>
  );
}

function UpNext(props) {
  return (
    <Show
      when={props.plan?.days.length}
      fallback={
        <>
          <SectionTitle>Ready When You Are</SectionTitle>
          <div class="card p-4">
            <button type="button" class="btn btn-lg btn-primary btn-block" onClick={() => props.onStart(null)}>
              <Play size={18} fill="currentColor" /> Start Workout
            </button>
            <Show when={!props.plan}>
              <p class="t-foot mt-3 text-center text-label-2">
                <A href="/plans" class="text-accent">
                  Follow a plan
                </A>{' '}
                and your next session will be waiting here.
              </p>
            </Show>
          </div>
        </>
      }
    >
      <SectionTitle
        action={
          <A href={`/plans/${props.plan.id}`} class="flex max-w-[50%] items-center text-[17px] text-accent">
            <span class="truncate">{props.plan.name}</span>
            <ChevronRight size={18} class="-mr-1 shrink-0" />
          </A>
        }
      >
        {props.day.id === props.nextId ? 'Up Next' : 'Selected'}
      </SectionTitle>

      <div class="group">
        <div class="px-4 pt-3.5">
          <p class="t-title1 truncate">{props.day.name}</p>
          <div
            class="no-scrollbar -mx-4 mt-2 flex gap-1.5 overflow-x-auto px-4 pb-3"
            role="tablist"
            aria-label="Plan days"
          >
            <For each={props.plan.days}>
              {(d) => (
                <button
                  type="button"
                  role="tab"
                  aria-selected={d.id === props.day.id}
                  class="h-8 shrink-0 rounded-full px-3.5 text-[14px] font-medium transition-colors"
                  classList={{
                    'bg-label text-bg': d.id === props.day.id,
                    'bg-fill text-label': d.id !== props.day.id,
                  }}
                  onClick={() => props.onPick(d.id)}
                >
                  {d.name}
                  <Show when={d.id === props.nextId && d.id !== props.day.id}>
                    <span class="ml-1 text-accent">•</span>
                  </Show>
                </button>
              )}
            </For>
          </div>
        </div>
        <For each={props.day.exercises} fallback={<p class="row text-label-2">No exercises in this day.</p>}>
          {(ex, i) => (
            <div class="row !py-2" style={{ '--sep-inset': '6.25rem' }}>
              <ExerciseNumber exercises={props.day.exercises} index={i()} />
              <DemoThumb id={demoOf(ex.exercise_name)} class="size-9" />
              <span class="min-w-0 flex-1 truncate">{ex.exercise_name}</span>
              <span class="num row-value t-sub">{describeTarget(ex)}</span>
            </div>
          )}
        </For>
        <div class="p-4 pt-3">
          <button type="button" class="btn btn-lg btn-primary btn-block" onClick={() => props.onStart(props.day)}>
            <Play size={18} fill="currentColor" /> Start {props.day.name}
          </button>
          <button type="button" class="btn btn-plain btn-block mt-1" onClick={() => props.onStart(null)}>
            Or start an empty workout
          </button>
        </div>
      </div>
    </Show>
  );
}

/** "A, B and C" */
const listNames = (names) =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

/**
 * A deload week: suggested when lifts stall after hard weeks (or after a long
 * block of them), and a reminder while one is on (lib/deload.js).
 */
function Deload() {
  const advice = createMemo(() => deloadSuggestion());
  const on = () => currentDeload();
  const start = () => {
    startDeload();
    toast('Deload week started: new workouts go lighter until it ends', 'success');
  };
  return (
    <Show
      when={on()}
      fallback={
        <Show when={advice()}>
          {(a) => (
            <div class="card anim-pop mt-3 p-4" role="status">
              <div class="flex items-start gap-3">
                <span class="row-icon mt-0.5 shrink-0 bg-accent">
                  <BatteryLow size={18} />
                </span>
                <div class="min-w-0 flex-1">
                  <p class="t-headline">Time for a deload week?</p>
                  <p class="t-sub mt-0.5 text-label-2">
                    <Show
                      when={a().reason === 'stalled'}
                      fallback={`You've trained hard for ${a().hardWeeks} weeks straight.`}
                    >
                      {listNames(
                        a()
                          .stalled.slice(0, 3)
                          .map((l) => l.name),
                      )}
                      {a().stalled.length > 3 ? ` and ${a().stalled.length - 3} more` : ''} haven't gone up in 3
                      sessions.
                    </Show>{' '}
                    A lighter week (90% of your weights, half the sets) lets fatigue clear, so you come back stronger.
                  </p>
                </div>
              </div>
              <div class="mt-3 grid grid-cols-2 gap-2">
                <button type="button" class="btn btn-gray" onClick={snoozeDeload}>
                  Not Now
                </button>
                <button type="button" class="btn btn-primary" onClick={start}>
                  Start Deload
                </button>
              </div>
            </div>
          )}
        </Show>
      }
    >
      <div class="card mt-3 flex items-center gap-3 px-4 py-3">
        <span class="row-icon shrink-0 bg-accent">
          <TrendingDown size={18} />
        </span>
        <div class="min-w-0 flex-1">
          <p class="font-semibold">Deload week</p>
          <p class="t-foot text-label-2">Until {formatDay(on().end)}: 90% of your weights, half the sets.</p>
        </div>
        <button type="button" class="btn btn-sm btn-gray shrink-0" onClick={endDeload}>
          End
        </button>
      </div>
    </Show>
  );
}

/**
 * From 20 December through January, the year in review (lib/yearReview.js
 * reviewYear), until its recap is opened: a tap plays its story.
 */
function YearCard() {
  const navigate = useNavigate();
  const due = createMemo(() => {
    const year = reviewYear(new Date());
    if (year == null) return null;
    const start = new Date(year, 0, 1);
    if (recapWasSeen('year', start)) return null;
    const end = new Date(year + 1, 0, 1).getTime();
    const trained = workoutList().some((w) => {
      const t = Date.parse(w.performed_at);
      return t >= start.getTime() && t < end;
    });
    // The device keeps the latest workouts only: the year's count comes from its recap, once fetched.
    return trained ? { year, start, workouts: cachedRecap('year', start)?.totals.workouts ?? null } : null;
  });
  const open = () => {
    openRecapAt('year', due().start, { play: true });
    navigate('/recap');
  };
  return (
    <Show when={due()}>
      {(d) => (
        <button type="button" class="year-play anim-pop mt-3" onClick={open}>
          <span class="min-w-0 flex-1 text-left">
            <span class="t-foot block font-semibold tracking-wide uppercase opacity-80">Your Year in Review</span>
            <span class="year-play-year num block">{d().year}</span>
            <span class="t-sub block opacity-90">
              {d().workouts
                ? `${plural(d().workouts, 'workout')} · tap to relive it`
                : 'Tap to relive it, page by page'}
            </span>
          </span>
          <span class="year-play-button" aria-hidden="true">
            <Play size={24} fill="currentColor" />
          </span>
        </button>
      )}
    </Show>
  );
}

/**
 * At the start of a week (Monday to Wednesday), last week in brief, until its
 * recap is opened; on the first three days of a month, last month's.
 */
function RecapCard() {
  const navigate = useNavigate();
  const due = createMemo(() => {
    const now = new Date();
    const week = startOfWeek(now);
    const candidates = [];
    if ((now.getDay() + 6) % 7 <= 2) candidates.push({ period: 'week', start: addDays(week, -7), end: week });
    if (now.getDate() <= 3) {
      candidates.push({
        period: 'month',
        start: new Date(now.getFullYear(), now.getMonth() - 1, 1),
        end: new Date(now.getFullYear(), now.getMonth(), 1),
      });
    }
    for (const c of candidates.reverse()) {
      if (recapWasSeen(c.period, c.start)) continue;
      const done = workoutList().filter((w) => {
        const t = Date.parse(w.performed_at);
        return t >= c.start.getTime() && t < c.end.getTime();
      });
      if (done.length) return { ...c, workouts: done.length, sets: done.reduce((n, w) => n + setCount(w), 0) };
    }
    return null;
  });
  const open = () => {
    openRecapAt(due().period, due().start);
    navigate('/recap');
  };
  return (
    <Show when={due()}>
      {(d) => (
        <button
          type="button"
          class="card anim-pop mt-3 flex w-full items-center gap-3 px-4 py-3 text-left active:opacity-70"
          onClick={open}
        >
          <span class="row-icon shrink-0 bg-[#ff9500]">
            <CalendarRange size={18} />
          </span>
          <span class="min-w-0 flex-1">
            <span class="block font-semibold">
              {d().period === 'week' ? 'Your Week in Review' : 'Your Month in Review'}
            </span>
            <span class="t-foot block truncate text-label-2">
              {plural(d().workouts, 'workout')} · {plural(d().sets, 'set')}
            </span>
          </span>
          <ChevronRight size={17} class="-mr-1 shrink-0 text-label-3" />
        </button>
      )}
    </Show>
  );
}

/**
 * This week's goal for everyone together, in brief: how far along, who's in,
 * and what it does for your next community title. Opens Community.
 */
function TeamCard() {
  const navigate = useNavigate();
  const goal = () => (isCurrent(teamGoal.data()) ? teamGoal.data() : null);
  const people = () => {
    const byId = new Map((community.data() ?? []).map((p) => [p.id, p]));
    return goal().trained.map((id) => byId.get(id) ?? { id });
  };
  // The Goals Reached title this week leads to (or counts for).
  const next = () => weeklyTitles(progression.data(), goal()).find((r) => r.achievement.id === 'team_weeks');
  const line = () => {
    const state = weekState(goal(), currentUser()?.id);
    if (state === 'counted') return 'Reached, and this week counts';
    if (state === 'needs_you') return 'Reached! Train to be part of it';
    if (state === 'needs_all') return `${plural(toGo(goal()), 'workout')} to go · you’re in`;
    return `${plural(toGo(goal()), 'workout')} to go · train to be part of it`;
  };
  return (
    <Show when={goal()}>
      {(g) => (
        <button
          type="button"
          class="card mt-3 block w-full px-4 pt-3 pb-3.5 text-left active:opacity-70"
          onClick={() => navigate('/community')}
        >
          <span class="flex items-center gap-3">
            <span class="row-icon shrink-0 bg-accent text-on-accent">
              <Users size={18} />
            </span>
            <span class="min-w-0 flex-1">
              <span class="block font-semibold">This Week Together</span>
              <span class="t-foot block truncate text-label-2">{line()}</span>
            </span>
            <Show
              when={g().reached}
              fallback={
                <span class="num shrink-0 font-semibold">
                  {g().total}
                  <span class="text-label-2"> / {g().target}</span>
                </span>
              }
            >
              <span class="pill pill-accent shrink-0">
                <Check size={12} strokeWidth={3} /> {g().total} / {g().target}
              </span>
            </Show>
            <ChevronRight size={17} class="-mr-1 shrink-0 text-label-3" />
          </span>
          <span class="mt-2.5 flex items-center gap-2.5">
            <span class="block h-1.5 flex-1 overflow-hidden rounded-full bg-fill" role="presentation">
              <span
                class="block h-full rounded-full bg-accent transition-[width] duration-700 ease-ios"
                style={{ width: `${Math.min(100, (g().total / g().target) * 100)}%` }}
              />
            </span>
            <Show when={g().trained.length}>
              <AvatarStack people={people()} size={22} max={5} />
            </Show>
          </span>
          <Show when={next()}>
            {(n) => (
              <span class="t-foot mt-2 flex items-center gap-1.5 text-label-2">
                <Badge medal={n().tier.medal} icon={n().achievement.icon} size={16} />
                <span class="min-w-0 truncate">
                  Next title: <span class="font-medium text-label">{n().tier.title}</span>
                </span>
                <span class="num ml-auto shrink-0">
                  {n().have} / {plural(n().need, 'week')}
                </span>
              </span>
            )}
          </Show>
        </button>
      )}
    </Show>
  );
}
