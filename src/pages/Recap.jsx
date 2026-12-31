import { createEffect, createMemo, createSignal, For, on, Show } from 'solid-js';
import { Dynamic } from 'solid-js/web';
import { A } from '@solidjs/router';
import {
  CalendarDays,
  CalendarX2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Dumbbell,
  Flame,
  Hand,
  Moon,
  Play,
  Scale,
  Share,
  Sun,
  Sunrise,
  Sunset,
  Target,
  TrendingUp,
  Trophy,
} from 'lucide-solid';
import { OfflineError } from '../lib/api';
import { cachedRecap, fetchRecap, recapKey } from '../lib/data';
import { addDays, startOfWeek } from '../lib/dates';
import { fileDate } from '../lib/download';
import {
  formatDistance,
  formatDuration,
  formatLoad,
  formatNumber,
  formatTimedSet,
  isTimedSet,
  plural,
} from '../lib/format';
import { distanceUnit, setRecapSeen, unit } from '../lib/prefs';
import { describeRecords } from '../lib/records';
import { recapCard, recapTitle, yearCard } from '../lib/sharecard';
import { convert } from '../lib/units';
import {
  bestUnlocks,
  favouriteDay,
  liftGain,
  recordsByExercise,
  regionTotals,
  span,
  storyPages,
  timeOfDay,
} from '../lib/yearReview';
import { Badge } from '../components/Achievement';
import ShareSheet, { sharer } from '../components/ShareSheet';
import YearReview from '../components/YearReview';
import { EmptyState, PageHeader, Section, Segmented, Spinner } from '../components/ui';

// Where the page opens: the current week, unless something asked for another period first.
let opening = null;
/**
 * Open the recap at a period (`day`: any day in it), e.g. last week's from the
 * Today card. `play`: a year's story starts as soon as the year is there.
 */
export const openRecapAt = (period, day, { play = false } = {}) => (opening = { period, day: new Date(day), play });

const startOfMonth = (d) => new Date(d.getFullYear(), d.getMonth(), 1);
const startOfYear = (d) => new Date(d.getFullYear(), 0, 1);
const periodStart = (period, d) =>
  period === 'week' ? startOfWeek(d) : period === 'month' ? startOfMonth(d) : startOfYear(d);
const shift = (period, d, n) => {
  if (period === 'week') return addDays(startOfWeek(d), 7 * n);
  if (period === 'month') return new Date(d.getFullYear(), d.getMonth() + n, 1);
  return new Date(d.getFullYear() + n, 0, 1);
};

const rangeFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });
const monthFmt = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' });

/** "This Week", "Last Week", "2–8 Nov"; "This Month", "October 2026"; "This Year", "2025". */
function periodName(period, d) {
  const start = periodStart(period, d).getTime();
  const now = new Date();
  if (period === 'year') return start === startOfYear(now).getTime() ? 'This Year' : String(d.getFullYear());
  if (start === periodStart(period, now).getTime()) return period === 'week' ? 'This Week' : 'This Month';
  if (start === shift(period, now, -1).getTime())
    return period === 'week' ? 'Last Week' : monthFmt.format(new Date(start));
  if (period === 'month') return monthFmt.format(new Date(start));
  return `${rangeFmt.format(new Date(start))} – ${rangeFmt.format(addDays(new Date(start), 6))}`;
}

export default function Recap() {
  const start = opening ?? { period: 'week', day: new Date() };
  opening = null;
  const [period, setPeriod] = createSignal(start.period);
  const [day, setDay] = createSignal(start.day);
  const [recap, setRecap] = createSignal(cachedRecap(start.period, start.day));
  const [loading, setLoading] = createSignal(false);
  const [failed, setFailed] = createSignal(null);
  const [sharing, setSharing] = createSignal(false);
  const [playing, setPlaying] = createSignal(false);
  let playWhenReady = start.play;

  createEffect(
    on([period, day], async ([p, d]) => {
      const key = recapKey(p, periodStart(p, d));
      setRecap(cachedRecap(p, periodStart(p, d)));
      setFailed(null);
      setLoading(true);
      try {
        const fresh = await fetchRecap(p, periodStart(p, d));
        if (recapKey(period(), periodStart(period(), day())) === key) setRecap(fresh);
        setRecapSeen(p, periodStart(p, d));
        if (playWhenReady && storyPages(fresh).length) setPlaying(true);
      } catch (err) {
        setFailed(err instanceof OfflineError ? "You're offline" : err.message);
      } finally {
        setLoading(false);
        playWhenReady = false;
      }
    }),
  );

  const isCurrent = () => periodStart(period(), day()).getTime() >= periodStart(period(), new Date()).getTime();
  const pick = (p) => {
    setPeriod(p);
    setDay(periodStart(p, day()));
  };
  const isYear = () => r()?.period === 'year' && !!r().year;
  const word = () => period();
  const r = () => recap();
  const prev = () => r()?.previous;

  return (
    <>
      <PageHeader
        back="/profile"
        backLabel="You"
        title="Recap"
        actions={
          <Show when={r()?.totals.workouts}>
            <button
              type="button"
              class="btn btn-icon text-accent"
              aria-label="Share recap"
              onClick={() => setSharing(true)}
            >
              <Share size={22} />
            </button>
          </Show>
        }
      />

      <Segmented
        label="Period"
        value={period()}
        options={[
          ['week', 'Week'],
          ['month', 'Month'],
          ['year', 'Year'],
        ]}
        onChange={pick}
      />
      <div class="mt-3 flex items-center gap-1">
        <button
          type="button"
          class="btn btn-icon text-accent"
          aria-label={`Previous ${word()}`}
          onClick={() => setDay(shift(period(), day(), -1))}
        >
          <ChevronLeft size={26} />
        </button>
        <div class="min-w-0 flex-1 text-center">
          <p class="t-headline truncate">{periodName(period(), day())}</p>
          <p class="t-foot text-label-2">
            <Show when={r()} fallback={' '}>
              {recapTitle(r())}
            </Show>
          </p>
        </div>
        <button
          type="button"
          class="btn btn-icon text-accent disabled:opacity-30"
          aria-label={`Next ${word()}`}
          disabled={isCurrent()}
          onClick={() => setDay(shift(period(), day(), 1))}
        >
          <ChevronRight size={26} />
        </button>
      </div>

      <Show
        when={r()}
        fallback={
          <Show when={!loading()} fallback={<Spinner class="mx-auto mt-12 block text-label-2" />}>
            <div class="card mt-4">
              <EmptyState icon={CalendarX2} title="Couldn't load the recap" body={failed() ?? ''} />
            </div>
          </Show>
        }
      >
        <Show
          when={r().totals.workouts}
          fallback={
            <div class="card mt-4">
              <EmptyState
                icon={CalendarX2}
                title={`No workouts this ${word()}`}
                body={
                  prev()?.workouts
                    ? `Last ${word()}: ${plural(prev().workouts, 'workout')}.`
                    : 'Workouts you log show up here, with your records and titles.'
                }
              />
            </div>
          }
        >
          <Show
            when={isYear()}
            fallback={
              <>
                <Totals recap={r()} word={word()} />
                <Days recap={r()} />
                <Records recap={r()} />
                <Exercises recap={r()} />
                <Muscles recap={r()} />
                <Earned recap={r()} />
              </>
            }
          >
            <PlayCard recap={r()} onPlay={() => setPlaying(true)} />
            <Totals recap={r()} word={word()} />
            <YearDays recap={r()} />
            <Highlights recap={r()} />
            <Gains recap={r()} />
            <YearRecords recap={r()} />
            <Exercises recap={r()} />
            <Muscles recap={r()} />
            <Earned recap={r()} />
            <Along recap={r()} />
          </Show>
        </Show>
      </Show>

      <Show when={isYear()}>
        <YearReview open={playing()} recap={r()} onClose={() => setPlaying(false)} onShare={() => setSharing(true)} />
      </Show>

      <Show when={r()}>
        <ShareSheet
          open={sharing()}
          onClose={() => setSharing(false)}
          title={isYear() ? 'Share Your Year' : 'Share Recap'}
          filename={`recap-${period()}-${fileDate(new Date(`${r().start}T00:00:00`))}.png`}
          alt={`${recapTitle(r())}: a picture to share`}
          make={() =>
            (isYear() ? yearCard : recapCard)(r(), { who: sharer(), unit: unit(), distanceUnit: distanceUnit() })
          }
        />
      </Show>
    </>
  );
}

/** "+2", "−1 h 5 m", "Same": the change against the period before. */
function Delta(props) {
  const d = () => props.now - props.before;
  return (
    <p class="t-cap mt-0.5 truncate text-label-2">
      <Show when={props.before != null} fallback={' '}>
        <Show when={Math.abs(d()) >= (props.min ?? 1)} fallback={`Same as last ${props.word}`}>
          {d() > 0 ? '▲ ' : '▼ '}
          {props.format(Math.abs(d()))} vs last {props.word}
        </Show>
      </Show>
    </p>
  );
}

function Tile(props) {
  return (
    <div class="min-w-0 px-4 py-3">
      <p class="t-foot text-label-2">{props.label}</p>
      <p class="num mt-0.5 flex items-baseline gap-1 font-semibold">
        <span class="text-[26px] leading-8 whitespace-nowrap">{props.value}</span>
        <Show when={props.unit}>
          <span class="text-[14px] font-medium text-label-2">{props.unit}</span>
        </Show>
      </p>
      {props.children}
    </div>
  );
}

function Totals(props) {
  const t = () => props.recap.totals;
  // A year with nothing before it (the first one) has nothing to compare with.
  const none = { workouts: null, duration_seconds: null, working_sets: null, volume_kg: null, distance_m: null };
  const p = () => (props.recap.period === 'year' && !props.recap.previous.workouts ? none : props.recap.previous);
  const kg = (v) => convert(v, 'kg', unit());
  const showDistance = () => t().volume_kg === 0 && t().distance_m > 0;
  return (
    <div class="card mt-4 grid grid-cols-2 [&>*:nth-child(even)]:border-l-[0.5px] [&>*:nth-child(n+3)]:border-t-[0.5px] [&>*]:border-separator">
      <Tile label="Workouts" value={t().workouts}>
        <Delta now={t().workouts} before={p().workouts} word={props.word} format={String} />
      </Tile>
      <Tile label="Time" value={formatDuration(t().duration_seconds) ?? '–'}>
        <Delta
          now={t().duration_seconds}
          before={p().duration_seconds}
          word={props.word}
          format={formatDuration}
          min={60}
        />
      </Tile>
      <Tile label="Sets" value={t().working_sets}>
        <Delta now={t().working_sets} before={p().working_sets} word={props.word} format={String} />
      </Tile>
      <Show
        when={showDistance()}
        fallback={
          <Tile label="Volume" value={formatNumber(kg(t().volume_kg))} unit={unit()}>
            <Delta
              now={kg(t().volume_kg)}
              before={kg(p().volume_kg)}
              word={props.word}
              format={(v) => `${formatNumber(v)} ${unit()}`}
            />
          </Tile>
        }
      >
        <Tile label="Distance" value={formatDistance(t().distance_m, distanceUnit())}>
          <Delta
            now={t().distance_m}
            before={p().distance_m}
            word={props.word}
            format={(v) => formatDistance(v, distanceUnit())}
            min={10}
          />
        </Tile>
      </Show>
    </div>
  );
}

const iso = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** The days trained: a week's seven, or a month's calendar. */
function Days(props) {
  const trained = createMemo(() => new Set(props.recap.days));
  const start = () => new Date(`${props.recap.start}T00:00:00`);
  const cells = createMemo(() => {
    const first = start();
    const count = Math.round((new Date(`${props.recap.end}T00:00:00`) - first) / 86_400_000);
    const lead = props.recap.period === 'month' ? (first.getDay() + 6) % 7 : 0;
    return [...Array.from({ length: lead }, () => null), ...Array.from({ length: count }, (_, i) => addDays(first, i))];
  });
  return (
    <Section title={`${plural(props.recap.days.length, 'day')} trained`}>
      <div class="px-4 pt-3 pb-4">
        <div class="grid grid-cols-7 gap-1.5 text-center">
          <For each={['M', 'T', 'W', 'T', 'F', 'S', 'S']}>
            {(d) => <span class="t-cap font-semibold text-label-2">{d}</span>}
          </For>
          <For each={cells()}>
            {(d) => (
              <Show when={d} fallback={<span />}>
                <span
                  class="num mx-auto grid aspect-square w-full max-w-10 place-items-center rounded-full text-[14px] font-semibold"
                  classList={{
                    'bg-accent text-on-accent': trained().has(iso(d)),
                    'bg-fill text-label-2': !trained().has(iso(d)),
                  }}
                  aria-label={`${d.toDateString()}${trained().has(iso(d)) ? ': trained' : ''}`}
                >
                  {d.getDate()}
                </span>
              </Show>
            )}
          </For>
        </div>
      </div>
    </Section>
  );
}

function describeRecord(r) {
  if (isTimedSet(r)) return formatTimedSet(r, distanceUnit());
  return r.weight > 0 ? `${formatLoad(r.weight)} ${r.weight_unit} × ${r.reps}` : plural(r.reps, 'rep');
}

function Records(props) {
  return (
    <Show when={props.recap.records.length}>
      <Section title={plural(props.recap.records.length, 'Personal Record', 'Personal Records')}>
        <For each={props.recap.records}>
          {(rec) => (
            <A href={`/workouts/${rec.workout_id}`} class="row row-tap" style={{ '--sep-inset': '3.25rem' }}>
              <Trophy size={20} class="w-6 shrink-0 text-accent" />
              <span class="min-w-0 flex-1">
                <span class="block truncate font-medium">{rec.exercise_name}</span>
                <span class="t-foot block truncate text-label-2">{describeRecords(rec.kinds)}</span>
              </span>
              <span class="num row-value shrink-0">{describeRecord(rec)}</span>
              <ChevronRight size={17} class="-mr-1 shrink-0 text-label-3" />
            </A>
          )}
        </For>
      </Section>
    </Show>
  );
}

function Exercises(props) {
  const top = () => props.recap.exercises.slice(0, 5);
  const most = () => Math.max(1, ...top().map((e) => e.sets));
  return (
    <Section title="Most Trained">
      <For each={top()}>
        {(e) => (
          <A href={`/exercises/${e.exercise_id}`} class="row row-tap">
            <span class="min-w-0 flex-1">
              <span class="block truncate">{e.exercise_name}</span>
              <span class="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-fill">
                <span class="block h-full rounded-full bg-accent" style={{ width: `${(e.sets / most()) * 100}%` }} />
              </span>
            </span>
            <span class="num row-value shrink-0">{plural(e.sets, 'set')}</span>
            <ChevronRight size={17} class="-mr-1 shrink-0 text-label-3" />
          </A>
        )}
      </For>
    </Section>
  );
}

function Muscles(props) {
  const regions = createMemo(() => regionTotals(props.recap.muscles));
  const most = () => Math.max(1, ...regions().map((r) => r.sets));
  return (
    <Section title="Sets by Body Part">
      <div class="px-4 py-3">
        <For each={regions()}>
          {(region) => (
            <div class="flex items-center gap-3 py-1.5">
              <span class="t-sub w-20 shrink-0">{region.label}</span>
              <span class="h-2.5 flex-1 overflow-hidden rounded-full bg-fill">
                <span
                  class="block h-full rounded-full bg-accent"
                  style={{ width: `${(region.sets / most()) * 100}%` }}
                />
              </span>
              <span class="num t-sub w-8 shrink-0 text-right text-label-2">{region.sets}</span>
            </div>
          )}
        </For>
      </div>
    </Section>
  );
}

function Earned(props) {
  // A year's counts the titles' XP too, and the levels it went up.
  const y = () => props.recap.year;
  const xp = () => y()?.xp ?? props.recap.xp;
  // A year can reach dozens of titles: the best eight, the rest on request.
  const [all, setAll] = createSignal(false);
  const unlocks = () =>
    y()
      ? all()
        ? bestUnlocks(props.recap.unlocks)
        : bestUnlocks(props.recap.unlocks).slice(0, 8)
      : props.recap.unlocks;
  return (
    <Show when={xp() || props.recap.unlocks.length}>
      <Section title="Earned">
        <Show when={y() && y().level_end > y().level_start}>
          <div class="row">
            <span class="flex-1">Level</span>
            <span class="num font-semibold">
              {y().level_start} → <span class="text-accent">{y().level_end}</span>
            </span>
          </div>
        </Show>
        <Show when={xp()}>
          <div class="row">
            <span class="flex-1">{y() ? 'XP earned' : 'XP from workouts'}</span>
            <span class="num font-semibold text-accent">+{formatNumber(xp())} XP</span>
          </div>
        </Show>
        <For each={unlocks()}>
          {(u) => (
            <A href="/achievements" class="row row-tap" style={{ '--sep-inset': '4rem' }}>
              <Badge medal={u.medal} icon={u.icon} size={34} />
              <span class="min-w-0 flex-1 truncate font-medium">{u.title}</span>
              <ChevronRight size={17} class="-mr-1 shrink-0 text-label-3" />
            </A>
          )}
        </For>
        <Show when={y() && props.recap.unlocks.length > unlocks().length}>
          <button type="button" class="row row-tap w-full text-accent" onClick={() => setAll(true)}>
            Show all {props.recap.unlocks.length} titles
          </button>
        </Show>
      </Section>
    </Show>
  );
}

// ---- a year's own sections -------------------------------------------------------------

/** The story's way in: the year big, in the accent colours. */
function PlayCard(props) {
  const year = () => props.recap.start.slice(0, 4);
  return (
    <button type="button" class="year-play anim-pop mt-4" onClick={() => props.onPlay()}>
      <span class="min-w-0 flex-1 text-left">
        <span class="t-foot block font-semibold tracking-wide uppercase opacity-80">Your Year in Review</span>
        <span class="year-play-year num block">{year()}</span>
        <span class="t-sub block opacity-90">Every workout, record and title, page by page</span>
      </span>
      <span class="year-play-button" aria-hidden="true">
        <Play size={24} fill="currentColor" />
      </span>
      <span class="sr-only">Play</span>
    </button>
  );
}

const monthName = new Intl.DateTimeFormat('en-GB', { month: 'short' });

/** The year's days, month by month, trained ones filled (from the first month there was to train in). */
function YearDays(props) {
  const trained = createMemo(() => new Set(props.recap.days));
  const months = createMemo(() => {
    const s = span(props.recap);
    if (!s) return [];
    const list = [];
    for (let m = s.from.getMonth(); m <= s.to.getMonth(); m++) {
      const first = new Date(s.from.getFullYear(), m, 1);
      const count = new Date(s.from.getFullYear(), m + 1, 0).getDate();
      const lead = (first.getDay() + 6) % 7;
      list.push({
        month: m,
        name: monthName.format(first),
        workouts: props.recap.year.months[m],
        cells: [
          ...Array.from({ length: lead }, () => null),
          ...Array.from({ length: count }, (_, i) => addDays(first, i)),
        ],
      });
    }
    return list;
  });
  return (
    <Section title={`${plural(props.recap.days.length, 'day')} trained`}>
      <div class="grid grid-cols-3 gap-x-4 gap-y-4 px-4 pt-3 pb-4">
        <For each={months()}>
          {(m) => (
            <div class="min-w-0">
              <p class="t-foot flex items-baseline justify-between font-semibold">
                <span>{m.name}</span>
                <span class="num text-label-2">{m.workouts || ''}</span>
              </p>
              <div class="mt-1.5 grid grid-cols-7 gap-[3px]">
                <For each={m.cells}>
                  {(d) => (
                    <Show when={d} fallback={<span />}>
                      <span
                        class="aspect-square rounded-full"
                        classList={{ 'bg-accent': trained().has(iso(d)), 'bg-fill': !trained().has(iso(d)) }}
                        title={d.toDateString()}
                      />
                    </Show>
                  )}
                </For>
              </div>
            </div>
          )}
        </For>
      </div>
    </Section>
  );
}

const TIME_ICONS = { early: Sunrise, morning: Sun, afternoon: Sun, evening: Sunset, night: Moon };

function HighlightRow(props) {
  const inner = () => (
    <>
      <Dynamic component={props.icon} size={20} class="w-6 shrink-0 text-accent" />
      <span class="min-w-0 flex-1">
        <span class="block truncate">{props.label}</span>
        <Show when={props.sub}>
          <span class="t-foot block truncate text-label-2">{props.sub}</span>
        </Show>
      </span>
      <span class="num row-value shrink-0">{props.value}</span>
    </>
  );
  return (
    <Show
      when={props.href}
      fallback={
        <div class="row" style={{ '--sep-inset': '3.25rem' }}>
          {inner()}
        </div>
      }
    >
      <A href={props.href} class="row row-tap" style={{ '--sep-inset': '3.25rem' }}>
        {inner()}
        <ChevronRight size={17} class="-mr-1 shrink-0 text-label-3" />
      </A>
    </Show>
  );
}

/** The year's firsts, bests and habits. */
function Highlights(props) {
  const y = () => props.recap.year;
  const day = () => favouriteDay(y().weekdays);
  const time = () => timeOfDay(y().hours);
  const at = (iso) => formatWeekdayDate(iso);
  return (
    <Section title="Highlights">
      <Show when={y().first_workout}>
        {(w) => (
          <HighlightRow
            icon={CalendarDays}
            label={y().first_ever ? 'First workout ever' : 'First workout of the year'}
            sub={w().name?.trim() || null}
            value={at(w().performed_at)}
            href={`/workouts/${w().workout_id}`}
          />
        )}
      </Show>
      <Show when={y().longest_workout}>
        {(w) => (
          <HighlightRow
            icon={Clock}
            label="Longest workout"
            sub={[w().name?.trim(), at(w().performed_at)].filter(Boolean).join(' · ')}
            value={formatDuration(w().duration_seconds)}
            href={`/workouts/${w().workout_id}`}
          />
        )}
      </Show>
      <Show when={y().heaviest}>
        {(h) => (
          <HighlightRow
            icon={Dumbbell}
            label="Heaviest set"
            sub={h().exercise_name}
            value={`${formatLoad(h().weight)} ${h().weight_unit} × ${h().reps}`}
            href={`/workouts/${h().workout_id}`}
          />
        )}
      </Show>
      <Show when={y().week_streak > 1}>
        <HighlightRow
          icon={Flame}
          label="Best streak"
          sub="Weeks in a row with a workout"
          value={`${y().week_streak} weeks`}
        />
      </Show>
      <Show when={day()}>
        {(d) => <HighlightRow icon={CalendarDays} label="Favourite day" value={`${d().name}s · ${d().count}`} />}
      </Show>
      <Show when={time()}>
        {(tm) => (
          <HighlightRow
            icon={TIME_ICONS[tm().key]}
            label="Usual time"
            sub={`${Math.round(tm().share * 100)}% of workouts started then`}
            value={tm().label}
          />
        )}
      </Show>
    </Section>
  );
}

const weekdayDate = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
const formatWeekdayDate = (iso) => weekdayDate.format(new Date(iso));

/** The lifts that went up the most: estimated 1RM from their first workout of the year to their best. */
function Gains(props) {
  return (
    <Show when={props.recap.year.lifts.length}>
      <Section
        title="Strength Gains"
        footer="Estimated one-rep max, from each lift's first workout of the year to its best set."
      >
        <For each={props.recap.year.lifts}>
          {(lift) => (
            <A href={`/exercises/${lift.exercise_id}`} class="row row-tap" style={{ '--sep-inset': '3.25rem' }}>
              <TrendingUp size={20} class="w-6 shrink-0 text-accent" />
              <span class="min-w-0 flex-1">
                <span class="block truncate font-medium">{lift.exercise_name}</span>
                <span class="num t-foot block truncate text-label-2">
                  {formatLoad(lift.first_e1rm)} → {formatLoad(lift.best_e1rm)} {lift.weight_unit} · +
                  {liftGain(lift).percent}%
                </span>
              </span>
              <span class="num row-value shrink-0 font-semibold text-accent">
                +{formatLoad(liftGain(lift).amount)} {lift.weight_unit}
              </span>
              <ChevronRight size={17} class="-mr-1 shrink-0 text-label-3" />
            </A>
          )}
        </For>
      </Section>
    </Show>
  );
}

/** A year's records, by exercise: a year has too many to list one by one. */
function YearRecords(props) {
  const groups = createMemo(() => recordsByExercise(props.recap.records));
  const [all, setAll] = createSignal(false);
  const shown = () => (all() ? groups() : groups().slice(0, 6));
  return (
    <Show when={groups().length}>
      <Section title={plural(props.recap.records.length, 'Personal Record', 'Personal Records')}>
        <For each={shown()}>
          {(g) => (
            <A href={`/exercises/${g.exercise_id}`} class="row row-tap" style={{ '--sep-inset': '3.25rem' }}>
              <Trophy size={20} class="w-6 shrink-0 text-accent" />
              <span class="min-w-0 flex-1">
                <span class="block truncate font-medium">{g.exercise_name}</span>
                <span class="t-foot block truncate text-label-2">
                  Latest: {describeRecord(g.latest)} · {formatWeekdayDate(g.latest.performed_at)}
                </span>
              </span>
              <span class="num row-value shrink-0">× {g.count}</span>
              <ChevronRight size={17} class="-mr-1 shrink-0 text-label-3" />
            </A>
          )}
        </For>
        <Show when={groups().length > 6 && !all()}>
          <button type="button" class="row row-tap w-full text-accent" onClick={() => setAll(true)}>
            Show all {groups().length} exercises
          </button>
        </Show>
      </Section>
    </Show>
  );
}

/** Goals reached, body weight and high-fives over the year. */
function Along(props) {
  const y = () => props.recap.year;
  const bw = () => y().body_weight;
  const change = () => Math.round((bw().last - bw().first) * 10) / 10;
  return (
    <Show when={y().goals_reached || bw() || y().high_fives || y().high_fives_given}>
      <Section title="Along the Way">
        <Show when={y().goals_reached}>
          <HighlightRow icon={Target} label="Goals reached" value={y().goals_reached} href="/goals" />
        </Show>
        <Show when={bw()}>
          <HighlightRow
            icon={Scale}
            label="Body weight"
            sub={`${formatLoad(bw().first)} → ${formatLoad(bw().last)} ${bw().unit}`}
            value={change() ? `${change() > 0 ? '+' : '−'}${formatLoad(Math.abs(change()))} ${bw().unit}` : 'Steady'}
            href="/body"
          />
        </Show>
        <Show when={y().high_fives || y().high_fives_given}>
          <HighlightRow
            icon={Hand}
            label="High-fives received"
            sub={y().high_fives_given ? `And ${y().high_fives_given} given` : null}
            value={y().high_fives}
          />
        </Show>
      </Section>
    </Show>
  );
}
