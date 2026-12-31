import { createEffect, createMemo, createSignal, For, Match, on, onCleanup, onMount, Show, Switch } from 'solid-js';
import { Dynamic } from 'solid-js/web';
import {
  Bus,
  Car,
  Clock,
  Dumbbell,
  Fish,
  Flame,
  Footprints,
  Hand,
  Moon,
  Piano,
  Plane,
  Satellite,
  Scale,
  Share,
  Sun,
  Sunrise,
  Sunset,
  Target,
  TrendingUp,
  Trophy,
  X,
} from 'lucide-solid';
import { confetti, countUp } from '../lib/celebrate';
import { formatDistance, formatDuration, formatLoad, formatNumber, plural } from '../lib/format';
import { reducedMotion } from '../lib/motion';
import { celebrate, distanceUnit, unit } from '../lib/prefs';
import { palette } from '../lib/theme';
import { convert, fromMetres } from '../lib/units';
import {
  bestUnlocks,
  favouriteDay,
  liftGain,
  perWeek,
  recordsByExercise,
  regionTotals,
  runAgainst,
  span,
  spanDays,
  storyPages,
  timeOfDay,
  weighAgainst,
  WEEKDAYS,
  yearVolume,
} from '../lib/yearReview';
import { Badge } from './Achievement';
import { Logo } from './ui';

// How long each page stays before the next (ms); the last one stays until closed.
const PAGE_MS = 6500;
const SHORT_MS = { intro: 4500, start: 5500 };

const THINGS = { piano: Piano, car: Car, bus: Bus, plane: Plane, whale: Fish, station: Satellite };
const TIME_ICONS = { early: Sunrise, morning: Sun, afternoon: Sun, evening: Sunset, night: Moon };

const longDate = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long' });
const shortDate = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });
const weekday = new Intl.DateTimeFormat('en-GB', { weekday: 'long' });
const MONTH_LETTERS = 'JFMAMJJASOND'.split('');

/**
 * The year in review as a story: full-screen pages, one after another (tap the
 * right side for the next, the left for the one before, hold to pause, swipe
 * down or ✕ to close), from a year's recap (GET /recap?period=year). The last
 * page sums it up, with Share (props.onShare) and Done.
 * props: open, recap, onClose, onShare.
 */
export default function YearReview(props) {
  let dialog;
  let frame;
  const pages = createMemo(() => storyPages(props.recap));
  const [index, setIndex] = createSignal(0);
  const [paused, setPaused] = createSignal(false);
  const page = () => pages()[index()] ?? null;
  const last = () => index() >= pages().length - 1;
  const year = () => Number(props.recap?.start.slice(0, 4));

  createEffect(
    on(
      () => props.open,
      (open) => {
        if (!dialog) return;
        if (open) {
          setIndex(0);
          setPaused(false);
          delete dialog.dataset.closing;
          if (!dialog.open) dialog.showModal();
        } else if (dialog.open) {
          dialog.dataset.closing = '';
          setTimeout(() => {
            delete dialog.dataset.closing;
            dialog.close();
          }, 220);
        }
      },
    ),
  );

  const next = () => (last() ? null : setIndex(index() + 1));
  const prev = () => setIndex(Math.max(0, index() - 1));
  const close = () => props.onClose();

  // Nothing moves on while the app is in the background.
  const onVisibility = () => document.hidden && setPaused(true);
  onMount(() => document.addEventListener('visibilitychange', onVisibility));
  onCleanup(() => document.removeEventListener('visibilitychange', onVisibility));

  // Taps, holds and the swipe down: on the page, not on its buttons.
  let down = null;
  let holding;
  const onPointerDown = (e) => {
    if (e.button > 0 || e.target.closest('button, a')) return;
    down = { x: e.clientX, y: e.clientY, held: false, dragged: false, id: e.pointerId };
    e.currentTarget.setPointerCapture?.(e.pointerId);
    holding = setTimeout(() => {
      if (!down) return;
      down.held = true;
      setPaused(true);
    }, 220);
  };
  const onPointerMove = (e) => {
    if (!down || e.pointerId !== down.id) return;
    const dy = e.clientY - down.y;
    if (!down.dragged && dy > 12 && Math.abs(e.clientX - down.x) < dy) {
      down.dragged = true;
      clearTimeout(holding);
      setPaused(true);
    }
    if (down.dragged) {
      const d = Math.max(0, dy);
      frame.style.transition = 'none';
      frame.style.transform = `translateY(${d * 0.7}px) scale(${1 - Math.min(d, 400) / 2400})`;
      frame.style.opacity = String(1 - Math.min(d, 400) / 900);
    }
  };
  const settle = () => {
    frame.style.transition = '';
    frame.style.transform = '';
    frame.style.opacity = '';
  };
  const onPointerUp = (e) => {
    if (!down || e.pointerId !== down.id) return;
    clearTimeout(holding);
    const { x, y, held, dragged } = down;
    down = null;
    if (dragged) {
      if (e.clientY - y > 110) close();
      else setPaused(false);
      settle();
      return;
    }
    if (held) return setPaused(false);
    const rect = e.currentTarget.getBoundingClientRect();
    if (Math.abs(e.clientX - x) > 30) return; // a drag sideways: nothing
    setPaused(false);
    if (x - rect.left < rect.width * 0.3) prev();
    else next();
  };
  const onPointerCancel = () => {
    clearTimeout(holding);
    down = null;
    settle();
    setPaused(false);
  };
  const onKeyDown = (e) => {
    if (e.key === 'ArrowRight') next();
    else if (e.key === 'ArrowLeft') prev();
    else if (e.key === ' ' && !e.target.closest('button')) {
      e.preventDefault();
      setPaused(!paused());
    } else return;
    e.preventDefault();
  };

  const ms = (p) => SHORT_MS[p] ?? PAGE_MS;

  return (
    <dialog
      ref={dialog}
      class="story"
      data-theme="dark"
      data-palette={palette()}
      data-paused={paused() ? '' : undefined}
      aria-label={`Your ${year()} in review`}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onKeyDown={onKeyDown}
    >
      <div ref={frame} class="story-frame" tabIndex={-1} autofocus>
        <div class="story-glow" data-page={page() ?? ''} aria-hidden="true" />
        <div class="story-top">
          <div class="story-bars" aria-hidden="true">
            <For each={pages()}>
              {(p, i) => (
                <span class="story-bar">
                  <span
                    class="story-fill"
                    classList={{
                      'is-done': i() < index() || (i() === index() && last()),
                      'is-now': i() === index() && !last(),
                    }}
                    style={{ 'animation-duration': `${ms(p)}ms` }}
                    onAnimationEnd={() => i() === index() && next()}
                  />
                </span>
              )}
            </For>
          </div>
          <div class="mt-3 flex items-center gap-2">
            <Logo class="h-6 w-6 rounded-[7px]" />
            <span class="t-foot font-semibold tracking-wide text-label-2">{year()} in Review</span>
            <button type="button" class="story-close ml-auto" aria-label="Close" onClick={close}>
              <X size={20} strokeWidth={2.5} />
            </button>
          </div>
        </div>

        <div
          class="story-surface"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerCancel}
        >
          <Show when={props.open && props.recap && page()} keyed>
            {(p) => (
              <div class="story-page" aria-live="polite">
                <Page kind={p} recap={props.recap} year={year()} onShare={props.onShare} onDone={close} />
              </div>
            )}
          </Show>
        </div>
        <Show when={!last()}>
          <p class="story-hint t-cap" aria-hidden="true">
            {index() === 0 ? 'Tap to continue · hold to pause' : ' '}
          </p>
        </Show>
        <span class="sr-only">
          Page {index() + 1} of {pages().length}. Use the arrow keys to move between pages.
        </span>
      </div>
    </dialog>
  );
}

// ---- pages --------------------------------------------------------------------------

/** One after another: style={rise(1)}, rise(2)... */
const rise = (n) => ({ 'animation-delay': `${120 + n * 110}ms` });

function Eyebrow(props) {
  return (
    <p class="story-eyebrow story-rise" style={rise(0)}>
      {props.children}
    </p>
  );
}

/** A number counting up from 0 as the page comes in. */
function Count(props) {
  const [t, setT] = createSignal(0);
  onMount(() => onCleanup(countUp(setT, { delay: props.delay ?? 280, duration: props.duration ?? 1200 })));
  return <>{(props.format ?? formatNumber)(props.value * t())}</>;
}

function Big(props) {
  return (
    <p class="story-big story-rise" classList={{ 'is-long': props.long }} style={rise(props.n ?? 1)}>
      <span class="num">{props.children}</span>
      <Show when={props.unit}>
        <span class="story-unit">{props.unit}</span>
      </Show>
    </p>
  );
}

function Line(props) {
  return (
    <p class={`story-line story-rise ${props.class ?? ''}`} style={rise(props.n ?? 2)}>
      {props.children}
    </p>
  );
}

function Page(props) {
  const r = () => props.recap;
  const y = () => r().year;
  const t = () => r().totals;
  return (
    <Switch>
      <Match when={props.kind === 'intro'}>
        <Intro {...props} />
      </Match>
      <Match when={props.kind === 'start'}>
        <Start {...props} />
      </Match>
      <Match when={props.kind === 'workouts'}>
        <Workouts {...props} />
      </Match>
      <Match when={props.kind === 'time'}>
        <Time {...props} />
      </Match>
      <Match when={props.kind === 'volume'}>
        <Volume {...props} />
      </Match>
      <Match when={props.kind === 'distance'}>
        <Eyebrow>Distance Covered</Eyebrow>
        <Big unit={distanceUnit()}>
          <Count
            value={fromMetres(t().distance_m, distanceUnit())}
            format={(v) => (v >= 100 ? formatNumber(v) : v.toFixed(1))}
          />
        </Big>
        <Show when={runAgainst(t().distance_m)}>
          {(m) => (
            <Line>
              About {m().count} {m().word}.
            </Line>
          )}
        </Show>
        <div class="story-rise mt-10" style={rise(3)}>
          <Footprints size={72} strokeWidth={1.5} class="text-accent" />
        </div>
      </Match>
      <Match when={props.kind === 'top'}>
        <Top {...props} />
      </Match>
      <Match when={props.kind === 'strength'}>
        <Strength {...props} />
      </Match>
      <Match when={props.kind === 'records'}>
        <Records {...props} />
      </Match>
      <Match when={props.kind === 'rhythm'}>
        <Rhythm {...props} />
      </Match>
      <Match when={props.kind === 'body'}>
        <Body {...props} />
      </Match>
      <Match when={props.kind === 'level'}>
        <Level {...props} />
      </Match>
      <Match when={props.kind === 'along'}>
        <Along year={y()} />
      </Match>
      <Match when={props.kind === 'outro'}>
        <Outro {...props} />
      </Match>
    </Switch>
  );
}

function Intro(props) {
  const y = () => props.recap.year;
  const started = () => {
    const first = y().first_workout && new Date(y().first_workout.performed_at);
    return y().first_ever && first && first.getMonth() > 0 ? first : null;
  };
  return (
    <div class="flex flex-1 flex-col justify-center">
      <Eyebrow>Your Year in Review</Eyebrow>
      <h2 class="story-year story-rise" style={rise(1)}>
        {props.year}
      </h2>
      <Line n={3}>
        <Show when={started()} fallback="Every set you logged, every record you broke. Here's how it went.">
          {(d) => `From your very first workout on ${longDate.format(d())} to today. Here's how it went.`}
        </Show>
      </Line>
    </div>
  );
}

function Start(props) {
  const w = () => props.recap.year.first_workout;
  const at = () => new Date(w().performed_at);
  const name = () => w().name?.trim() || 'a workout';
  const since = () => spanDays(span(props.recap)) - 1;
  return (
    <>
      <Eyebrow>{props.recap.year.first_ever ? 'Day One' : `First Workout of ${props.year}`}</Eyebrow>
      <p class="story-line story-rise !mt-6 !text-label" style={rise(1)}>
        {weekday.format(at())}
      </p>
      <p class="story-headline story-rise" style={rise(1)}>
        {longDate.format(at())}
      </p>
      <Line n={2}>
        <Show when={props.recap.year.first_ever} fallback={<>{name()} got the year going.</>}>
          It all started with <b class="text-label">{name()}</b>.
        </Show>
      </Line>
      <Show when={props.recap.year.first_ever && since() > 0}>
        <Line n={4}>{plural(since(), 'day')} later, here's what you've done.</Line>
      </Show>
      <div class="story-rise mt-10" style={rise(4)}>
        <span class="story-medallion">
          <Dumbbell size={44} strokeWidth={2} />
        </span>
      </div>
    </>
  );
}

function Workouts(props) {
  const t = () => props.recap.totals;
  const week = () => perWeek(props.recap);
  const s = () => span(props.recap);
  const weeks = () => Math.ceil((spanDays(s()) + ((s().from.getDay() + 6) % 7)) / 7);
  return (
    <>
      <Eyebrow>You Showed Up</Eyebrow>
      <Big unit={t().workouts === 1 ? 'workout' : 'workouts'}>
        <Count value={t().workouts} />
      </Big>
      <Line>
        On {plural(props.recap.days.length, 'day')}
        <Show when={week()}>{(n) => <> · {n()} a week on average</>}</Show>
      </Line>
      <div class="story-rise mt-8" style={rise(3)}>
        <Show when={weeks() <= 12} fallback={<MonthBars recap={props.recap} />}>
          <DayDots recap={props.recap} span={s()} weeks={weeks()} />
        </Show>
      </div>
      <Show when={props.recap.year.active_weeks > 1}>
        <Line n={5} class="t-foot">
          {plural(props.recap.year.active_weeks, 'week')} with a workout
          <Show when={props.recap.year.week_streak > 1}> · {props.recap.year.week_streak} in a row at best</Show>
        </Line>
      </Show>
    </>
  );
}

const iso = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** The span's days, a week a row (Monday first), trained ones lit one after another. */
function DayDots(props) {
  const trained = createMemo(() => new Set(props.recap.days));
  const cells = createMemo(() => {
    const first = new Date(props.span.from);
    first.setDate(first.getDate() - ((first.getDay() + 6) % 7));
    let lit = 0;
    return Array.from({ length: props.weeks * 7 }, (_, i) => {
      const d = new Date(first);
      d.setDate(first.getDate() + i);
      const inside = d >= props.span.from && d <= props.span.to;
      const on = inside && trained().has(iso(d));
      return {
        key: iso(d),
        inside,
        on,
        order: on ? lit++ : 0,
        label: `${shortDate.format(d)}${on ? ': trained' : ''}`,
      };
    });
  });
  const size = () => Math.min(34, Math.floor(260 / props.weeks) - 5);
  return (
    <div>
      <div class="story-dots" style={{ '--cell': `${size()}px` }}>
        <For each={'MTWTFSS'.split('')}>
          {(l) => <span class="t-cap text-center font-semibold text-label-3">{l}</span>}
        </For>
        <For each={cells()}>
          {(c) => (
            <span
              class="story-dot"
              classList={{ 'is-on': c.on, 'is-out': !c.inside }}
              style={c.on ? { 'animation-delay': `${700 + c.order * 45}ms` } : undefined}
              title={c.inside ? c.label : undefined}
            />
          )}
        </For>
      </div>
    </div>
  );
}

/** Workouts a month, January to December, growing in one after another. */
function MonthBars(props) {
  const months = () => props.recap.year.months;
  const most = () => Math.max(1, ...months());
  return (
    <div class="story-months" role="img" aria-label={`Workouts a month: ${months().join(', ')}`}>
      <For each={months()}>
        {(n, i) => (
          <div class="flex flex-col items-center gap-1.5">
            <span class="num t-cap font-semibold text-label-2">{n || ''}</span>
            <span class="story-month-track">
              <span
                class="story-month-bar"
                style={{
                  height: `${Math.max(n ? 6 : 0, (n / most()) * 100)}%`,
                  'animation-delay': `${600 + i() * 60}ms`,
                }}
              />
            </span>
            <span class="t-cap font-semibold text-label-3">{MONTH_LETTERS[i()]}</span>
          </div>
        )}
      </For>
    </div>
  );
}

function Time(props) {
  const t = () => props.recap.totals;
  const hours = () => t().duration_seconds / 3600;
  const avg = () => formatDuration(t().duration_seconds / t().workouts);
  const films = () => Math.floor(hours() / 2);
  const longest = () => props.recap.year.longest_workout;
  return (
    <>
      <Eyebrow>Time Well Spent</Eyebrow>
      <Show
        when={hours() >= 2}
        fallback={
          <Big unit="minutes">
            <Count value={Math.round(t().duration_seconds / 60)} />
          </Big>
        }
      >
        <Big unit="hours">
          <Count value={hours()} format={(v) => (hours() >= 100 ? formatNumber(v) : v.toFixed(1))} />
        </Big>
      </Show>
      <Line>
        About {avg()} a workout
        <Show when={films() >= 2}>, or {films()} films back to back</Show>.
      </Line>
      <Show when={longest()}>
        {(w) => (
          <div class="story-card story-rise mt-8" style={rise(4)}>
            <span class="story-chip">
              <Clock size={20} />
            </span>
            <span class="min-w-0 flex-1">
              <span class="t-foot block text-label-2">Longest workout</span>
              <span class="block truncate font-semibold">{w().name?.trim() || 'Workout'}</span>
            </span>
            <span class="text-right">
              <span class="num block font-semibold text-accent">{formatDuration(w().duration_seconds)}</span>
              <span class="t-foot block text-label-2">{shortDate.format(new Date(w().performed_at))}</span>
            </span>
          </div>
        )}
      </Show>
    </>
  );
}

function Volume(props) {
  const t = () => props.recap.totals;
  const thing = () => weighAgainst(t().volume_kg);
  const icons = () => Math.max(1, Math.min(10, Math.round(thing()?.count ?? 0)));
  return (
    <>
      <Eyebrow>Heavy Lifting</Eyebrow>
      <Big unit={unit()} long={formatNumber(yearVolume(props.recap, unit())).length > 6}>
        <Count value={yearVolume(props.recap, unit())} />
      </Big>
      <Line>
        Lifted over {plural(formatNumber(t().working_sets), 'set')} and {plural(formatNumber(t().reps), 'rep')}.
      </Line>
      <Show when={thing()}>
        {(th) => (
          <>
            <div class="story-things story-rise mt-10" style={rise(3)} aria-hidden="true">
              <For each={Array.from({ length: icons() })}>
                {(_, i) => (
                  <span class="story-thing" style={{ 'animation-delay': `${800 + i() * 90}ms` }}>
                    <Dynamic component={THINGS[th().key]} size={icons() > 5 ? 34 : 46} strokeWidth={1.75} />
                  </span>
                )}
              </For>
            </div>
            <Line n={4}>
              That's about <b class="text-label">{th().count}</b> {th().word}.
            </Line>
          </>
        )}
      </Show>
    </>
  );
}

function Top(props) {
  const list = () => props.recap.exercises.slice(0, 5);
  const most = () => Math.max(1, ...list().map((e) => e.sets));
  const first = () => list()[0];
  return (
    <>
      <Eyebrow>Your Go-To Exercise</Eyebrow>
      <p class="story-headline story-rise" style={rise(1)}>
        {first().exercise_name}
      </p>
      <Line>
        {plural(first().sets, 'set')}
        <Show when={first().volume_kg > 0}>
          {' '}
          · {formatNumber(convert(first().volume_kg, 'kg', unit()))} {unit()} lifted
        </Show>
      </Line>
      <Show when={list().length > 1}>
        <ol class="story-rise mt-8 flex flex-col gap-3" style={rise(3)}>
          <For each={list()}>
            {(e, i) => (
              <li class="flex items-center gap-3">
                <span class="num w-5 shrink-0 text-right font-bold text-label-3">{i() + 1}</span>
                <span class="min-w-0 flex-1">
                  <span class="flex items-baseline gap-2">
                    <span class="min-w-0 flex-1 truncate font-semibold">{e.exercise_name}</span>
                    <span class="num t-foot shrink-0 text-label-2">{plural(e.sets, 'set')}</span>
                  </span>
                  <span class="story-track mt-1.5">
                    <span
                      class="story-grow"
                      style={{ width: `${(e.sets / most()) * 100}%`, 'animation-delay': `${700 + i() * 90}ms` }}
                    />
                  </span>
                </span>
              </li>
            )}
          </For>
        </ol>
      </Show>
    </>
  );
}

function Strength(props) {
  const y = () => props.recap.year;
  const top = () => y().lifts[0] ?? null;
  const rest = () => y().lifts.slice(1, 4);
  const h = () => y().heaviest;
  return (
    <>
      <Eyebrow>{y().first_ever ? 'Stronger Than Day One' : 'Stronger Than You Started'}</Eyebrow>
      <Show
        when={top()}
        fallback={
          <>
            <Big unit={h().weight_unit}>
              <Count value={h().weight} format={(v) => formatLoad(Math.round(v * 2) / 2)} />
            </Big>
            <Line>
              Your heaviest set: {h().exercise_name}, {plural(h().reps, 'rep')}.
            </Line>
          </>
        }
      >
        {(lift) => (
          <>
            <p class="story-headline story-rise" style={rise(1)}>
              {lift().exercise_name}
            </p>
            <p class="story-rise mt-3 flex flex-wrap items-baseline gap-x-3" style={rise(2)}>
              <span class="num text-[34px] font-bold text-label-2">{formatLoad(lift().first_e1rm)}</span>
              <span class="text-[28px] text-label-3">→</span>
              <span class="num story-gradient text-[56px] leading-none font-bold">
                <Count value={lift().best_e1rm} format={(v) => formatLoad(Math.round(v * 10) / 10)} delay={600} />
              </span>
              <span class="text-[20px] font-semibold text-accent-2">{lift().weight_unit}</span>
            </p>
            <Line n={3}>
              Estimated one-rep max, <b class="text-label">+{liftGain(lift()).percent}%</b>. Best set{' '}
              <span class="whitespace-nowrap">
                {formatLoad(lift().weight)} {lift().weight_unit} × {lift().reps}
              </span>
              .
            </Line>
            <Show when={rest().length}>
              <div class="story-rise mt-7 flex flex-col gap-2" style={rise(4)}>
                <For each={rest()}>
                  {(l) => (
                    <div class="story-card !py-2.5">
                      <TrendingUp size={20} class="shrink-0 text-accent" />
                      <span class="min-w-0 flex-1 truncate font-semibold">{l.exercise_name}</span>
                      <span class="num shrink-0 font-semibold text-accent">
                        +{formatLoad(liftGain(l).amount)} {l.weight_unit}
                      </span>
                    </div>
                  )}
                </For>
              </div>
            </Show>
            <Show when={h() && (h().exercise_id !== lift().exercise_id || h().weight !== lift().weight)}>
              <Line n={5} class="t-foot">
                Heaviest set: {h().exercise_name}, {formatLoad(h().weight)} {h().weight_unit} × {h().reps}
              </Line>
            </Show>
          </>
        )}
      </Show>
    </>
  );
}

function Records(props) {
  const groups = () => recordsByExercise(props.recap.records);
  return (
    <>
      <Eyebrow>Record Breaker</Eyebrow>
      <Big unit={props.recap.records.length === 1 ? 'personal record' : 'personal records'}>
        <Count value={props.recap.records.length} />
      </Big>
      <Line>Across {plural(groups().length, 'exercise')}.</Line>
      <div class="story-rise mt-8 flex flex-col gap-2" style={rise(3)}>
        <For each={groups().slice(0, 4)}>
          {(g, i) => (
            <div class="story-card story-pop !py-2.5" style={{ 'animation-delay': `${650 + i() * 110}ms` }}>
              <Trophy size={20} class="shrink-0 text-accent" />
              <span class="min-w-0 flex-1 truncate font-semibold">{g.exercise_name}</span>
              <span class="num shrink-0 font-semibold text-label-2">× {g.count}</span>
            </div>
          )}
        </For>
      </div>
    </>
  );
}

function Rhythm(props) {
  const y = () => props.recap.year;
  const day = () => favouriteDay(y().weekdays);
  const time = () => timeOfDay(y().hours);
  const most = () => Math.max(1, ...y().weekdays);
  return (
    <>
      <Eyebrow>Your Rhythm</Eyebrow>
      <Show when={day()}>
        {(d) => (
          <>
            <p class="story-headline story-rise" style={rise(1)}>
              {d().name}s
            </p>
            <Line>were your day: {plural(d().count, 'workout')}.</Line>
          </>
        )}
      </Show>
      <div class="story-week story-rise mt-7" style={rise(3)} aria-hidden="true">
        <For each={y().weekdays}>
          {(n, i) => (
            <div class="flex flex-col items-center gap-1.5">
              <span class="story-month-track !h-24">
                <span
                  class="story-month-bar"
                  classList={{ 'is-dim': i() !== day()?.index }}
                  style={{
                    height: `${Math.max(n ? 8 : 0, (n / most()) * 100)}%`,
                    'animation-delay': `${600 + i() * 60}ms`,
                  }}
                />
              </span>
              <span class="t-cap font-semibold text-label-2">{WEEKDAYS[i()][0]}</span>
            </div>
          )}
        </For>
      </div>
      <div class="story-rise mt-7 flex flex-col gap-2" style={rise(4)}>
        <Show when={time()}>
          {(tm) => (
            <div class="story-card !py-2.5">
              <Dynamic component={TIME_ICONS[tm().key]} size={20} class="shrink-0 text-accent" />
              <span class="min-w-0 flex-1 font-semibold">{tm().label}</span>
              <span class="t-foot shrink-0 text-label-2">{Math.round(tm().share * 100)}% of workouts</span>
            </div>
          )}
        </Show>
        <Show when={y().week_streak > 1}>
          <div class="story-card !py-2.5">
            <Flame size={20} class="shrink-0 text-accent" />
            <span class="min-w-0 flex-1 font-semibold">{y().week_streak} weeks in a row</span>
            <span class="t-foot shrink-0 text-label-2">best streak</span>
          </div>
        </Show>
      </div>
    </>
  );
}

function Body(props) {
  const regions = () => regionTotals(props.recap.muscles).filter((r) => r.sets);
  const total = () => regions().reduce((n, r) => n + r.sets, 0);
  const sorted = () => [...regions()].sort((a, b) => b.sets - a.sets);
  const most = () => Math.max(1, ...regions().map((r) => r.sets));
  return (
    <>
      <Eyebrow>Where the Work Went</Eyebrow>
      <p class="story-headline story-rise" style={rise(1)}>
        {sorted()[0].label}
      </p>
      <Line>Got {Math.round((sorted()[0].sets / total()) * 100)}% of your sets.</Line>
      <div class="story-rise mt-8 flex flex-col gap-3" style={rise(3)}>
        <For each={sorted()}>
          {(r, i) => (
            <div class="flex items-center gap-3">
              <span class="t-sub w-20 shrink-0 font-semibold">{r.label}</span>
              <span class="story-track flex-1 !h-3">
                <span
                  class="story-grow"
                  classList={{ 'is-dim': i() > 0 }}
                  style={{ width: `${(r.sets / most()) * 100}%`, 'animation-delay': `${650 + i() * 80}ms` }}
                />
              </span>
              <span class="num t-sub w-9 shrink-0 text-right text-label-2">{r.sets}</span>
            </div>
          )}
        </For>
      </div>
    </>
  );
}

function Level(props) {
  const y = () => props.recap.year;
  const badges = () => bestUnlocks(props.recap.unlocks).slice(0, 10);
  const more = () => props.recap.unlocks.length - badges().length;
  return (
    <>
      <Eyebrow>Level Up</Eyebrow>
      <p class="story-big story-rise" style={rise(1)}>
        <Show when={y().level_end > y().level_start} fallback={<span class="num">Level {y().level_end}</span>}>
          <span class="num text-label-2">{y().level_start}</span>
          <span class="story-unit !text-[2.5rem] !text-label-3">→</span>
          <span class="num story-gradient">
            <Count value={y().level_end} format={(v) => String(Math.max(y().level_start, Math.round(v)))} delay={500} />
          </span>
        </Show>
      </p>
      <Line>
        <Show when={y().level_end > y().level_start} fallback={<>+{formatNumber(y().xp)} XP this year.</>}>
          <b class="text-label">+{formatNumber(y().xp)} XP</b> earned on the way up.
        </Show>
      </Line>
      <Show when={badges().length}>
        <p class="story-line story-rise !mt-8 !text-label" style={rise(3)}>
          {plural(props.recap.unlocks.length, 'title')} earned
        </p>
        <div class="story-rise mt-4 flex flex-wrap gap-3" style={rise(3)}>
          <For each={badges()}>
            {(u, i) => (
              <span class="story-pop" style={{ 'animation-delay': `${700 + i() * 80}ms` }} title={u.title}>
                <Badge medal={u.medal} icon={u.icon} size={50} />
              </span>
            )}
          </For>
          <Show when={more() > 0}>
            <span class="story-pop grid h-[50px] place-items-center px-1 font-semibold text-label-2">+{more()}</span>
          </Show>
        </div>
      </Show>
    </>
  );
}

function Along(props) {
  const y = () => props.year;
  const bw = () => y().body_weight;
  const change = () => Math.round((bw().last - bw().first) * 10) / 10;
  const rows = () =>
    [
      y().goals_reached && { icon: Target, title: plural(y().goals_reached, 'goal'), note: 'reached' },
      bw() && {
        icon: Scale,
        title: `${formatLoad(bw().first)} → ${formatLoad(bw().last)} ${bw().unit}`,
        note: change() ? `${change() > 0 ? '+' : '−'}${formatLoad(Math.abs(change()))} ${bw().unit}` : 'held steady',
      },
      y().high_fives && { icon: Hand, title: plural(y().high_fives, 'high-five'), note: 'from friends' },
      y().high_fives_given && { icon: Hand, title: plural(y().high_fives_given, 'high-five'), note: 'given' },
    ].filter(Boolean);
  return (
    <>
      <Eyebrow>Along the Way</Eyebrow>
      <p class="story-headline story-rise" style={rise(1)}>
        More than sets and reps
      </p>
      <div class="mt-8 flex flex-col gap-2">
        <For each={rows()}>
          {(row, i) => (
            <div class="story-card story-pop" style={{ 'animation-delay': `${450 + i() * 120}ms` }}>
              <span class="story-chip">
                <Dynamic component={row.icon} size={20} />
              </span>
              <span class="min-w-0 flex-1 truncate font-semibold">{row.title}</span>
              <span class="t-foot shrink-0 text-label-2">{row.note}</span>
            </div>
          )}
        </For>
      </div>
    </>
  );
}

function Outro(props) {
  const t = () => props.recap.totals;
  onMount(() => {
    if (celebrate()) setTimeout(() => confetti({ volleys: 2 }), reducedMotion() ? 0 : 450);
  });
  const tiles = () => [
    { label: 'Workouts', value: formatNumber(t().workouts) },
    { label: 'Time', value: formatDuration(t().duration_seconds) ?? '–' },
    t().volume_kg > 0 || !t().distance_m
      ? { label: 'Volume', value: formatNumber(yearVolume(props.recap, unit())), unit: unit() }
      : { label: 'Distance', value: formatDistance(t().distance_m, distanceUnit()) },
    { label: 'Records', value: formatNumber(props.recap.records.length) },
  ];
  return (
    <div class="flex flex-1 flex-col">
      <Eyebrow>That's a Wrap on</Eyebrow>
      <h2 class="story-year story-rise !text-[96px]" style={rise(1)}>
        {props.year}
      </h2>
      <div class="story-rise mt-6 grid grid-cols-2 gap-2.5" style={rise(2)}>
        <For each={tiles()}>
          {(tile) => (
            <div class="story-tile">
              <span class="t-cap block font-semibold tracking-wider text-label-2 uppercase">{tile.label}</span>
              <span class="num mt-1 block truncate text-[26px] leading-8 font-bold">
                {tile.value}
                <Show when={tile.unit}>
                  <span class="ml-1 text-[15px] font-semibold text-accent-2">{tile.unit}</span>
                </Show>
              </span>
            </div>
          )}
        </For>
      </div>
      <Line n={3}>Here's to {props.year + 1}. Keep showing up.</Line>
      <div class="story-rise mt-auto flex flex-col gap-2 pt-8" style={rise(4)}>
        <button type="button" class="btn btn-lg btn-primary btn-block" onClick={() => props.onShare?.()}>
          <Share size={19} /> Share Your Year
        </button>
        <button type="button" class="btn btn-lg btn-gray btn-block" onClick={() => props.onDone()}>
          Done
        </button>
      </div>
    </div>
  );
}
