import { createEffect, createMemo, createSignal, For, on, Show } from 'solid-js';
import { History } from 'lucide-solid';
import { bodyWeightList, exerciseByName, exerciseOnServer, exerciseSessions, fetchProgress } from '../lib/data';
import {
  formatClock,
  formatDay,
  formatDistance,
  formatLoad,
  formatTimedSet,
  formatWeight,
  isTimedSet,
  plural,
} from '../lib/format';
import { distanceUnit } from '../lib/prefs';
import { bodyWeightAt, chartPoints, isMixed, METRICS, metricsFor, normalizeSessions, records } from '../lib/progress';
import { fromMetres } from '../lib/units';
import LineChart from './LineChart';
import { EmptyState, Sheet, StatRow } from './ui';

// An exercise's history in brief, shared by its page (pages/ExerciseDetail.jsx)
// and the sheet the workout opens from "Last time".

/** Weight for display: converted values get one decimal at most. */
const w1 = (v) => formatWeight(Math.round(v * 10) / 10);

/**
 * The headline numbers of an exercise's normalised sessions, in `unit`:
 * sessions, and its heaviest set and best estimated 1RM (or, for holds,
 * cardio and bodyweight work, the longest, farthest or most reps).
 * `kind`: metricsFor(...)[0].
 */
export function exerciseStats(sessions, kind, unit) {
  const r = records(sessions);
  const count = { label: 'Sessions', value: sessions.length || null };
  if (kind === 'distance') {
    const total = sessions.reduce((m, s) => m + s.sets.reduce((t, set) => t + (set.distance_m ?? 0), 0), 0);
    return [
      count,
      { label: 'Farthest', value: r.farthest ? formatDistance(r.farthest.distance_m, distanceUnit()) : null },
      { label: 'Total', value: total ? formatDistance(total, distanceUnit()) : null },
    ];
  }
  if (kind === 'longest') {
    return [count, { label: 'Longest', value: r.longest ? formatClock(r.longest.duration_seconds) : null }];
  }
  if (kind === 'reps') {
    return [
      count,
      { label: 'Best set', value: r.bestReps?.reps ?? null, unit: r.bestReps?.reps === 1 ? 'rep' : 'reps' },
    ];
  }
  return [
    count,
    {
      label: 'Heaviest',
      value: r.topSet ? w1(r.topSet.weight) : null,
      unit: r.topSet ? `${unit} × ${r.topSet.reps}` : null,
    },
    { label: 'Best est. 1RM', value: r.best1RM ? w1(r.best1RM.value) : null, unit },
  ];
}

/** A session's working sets on one line, as logged: "60×8, 60×8 kg + 2 warm-ups". */
export function SessionSets(props) {
  const s = () => props.session;
  return (
    <span class="num block truncate font-medium">
      {s()
        .sets.map((set) =>
          isTimedSet(set) ? formatTimedSet(set, distanceUnit()) : `${formatLoad(set.original.weight)}×${set.reps}`,
        )
        .join(', ')}
      <Show when={s().sets.some((set) => set.original.weight > 0 && !isTimedSet(set))}>
        <span class="ml-1 text-[14px] font-normal text-label-2">{s().sets[0].original.unit}</span>
      </Show>
      <Show when={s().warmups}>
        <span class="ml-1 text-[14px] font-normal text-label-2">+ {plural(s().warmups, 'warm-up')}</span>
      </Show>
    </span>
  );
}

const RECENT = 5; // sessions listed
const CHARTED = 12; // sessions on the chart

/**
 * An exercise's history without leaving the workout: its best numbers, a chart
 * of its last sessions and the last few, newest first. `name` (null: closed),
 * `unit` (the workout's for it), onClose.
 */
export function ExerciseHistorySheet(props) {
  // What it shows: kept while the sheet slides away after `name` went null.
  const [shown, setShown] = createSignal(null);
  createEffect(() => props.name && setShown({ name: props.name, unit: props.unit }));
  const exercise = () => (shown() ? exerciseByName(shown().name) : null);
  const unit = () => shown()?.unit ?? 'kg';

  // The full history is on the server; the cached copy shows meanwhile, and offline.
  createEffect(
    on(
      () => props.name && exercise()?.id,
      (id) => {
        if (id && exerciseOnServer(id)) fetchProgress(id).catch(() => {});
      },
    ),
  );

  const raw = createMemo(() => (exercise() ? exerciseSessions(exercise().id) : []));
  const withBody = () => isMixed(raw()) && bodyWeightList().length > 0;
  const sessions = createMemo(() =>
    normalizeSessions(
      raw(),
      unit(),
      withBody() ? { bodyWeight: (at) => bodyWeightAt(bodyWeightList(), at, unit()) } : {},
    ),
  );
  const metric = () => metricsFor(raw())[0];
  const kind = () => METRICS[metric()]?.kind;
  const points = createMemo(() =>
    metric()
      ? chartPoints(sessions(), metric())
          .slice(-CHARTED)
          .map((p) => (kind() === 'distance' ? { ...p, y: fromMetres(p.y, distanceUnit()), metres: p.y } : p))
      : [],
  );
  const [selected, setSelected] = createSignal(null);
  createEffect(
    on(
      () => props.name,
      () => setSelected(null),
    ),
  );
  const index = () => {
    const n = points().length;
    return selected() == null || selected() >= n ? n - 1 : selected();
  };
  const point = () => points()[index()];
  const readout = () => {
    const p = point();
    if (!p) return '–';
    if (kind() === 'time') return formatClock(p.y);
    if (kind() === 'distance') return formatDistance(p.metres, distanceUnit());
    return METRICS[metric()].weighted ? w1(p.y) : String(p.y);
  };
  const readoutUnit = () => ({ weight: unit(), reps: 'reps' })[kind()] ?? '';
  const recent = () => sessions().slice(-RECENT).reverse();

  return (
    <Sheet open={!!props.name} onClose={() => props.onClose()} title={shown()?.name ?? ''}>
      <Show
        when={sessions().length}
        fallback={<EmptyState icon={History} title="Nothing logged yet" body="Sets you log show up here." />}
      >
        <StatRow stats={exerciseStats(sessions(), metric(), unit())} />

        <Show when={points().length > 1}>
          <section class="card mt-4 px-4 pt-3 pb-1" aria-label={`${METRICS[metric()].label} chart`}>
            <p class="t-foot font-medium text-label-2 uppercase">{METRICS[metric()].label}</p>
            <p class="num text-[28px] leading-9 font-semibold">
              {readout()}
              <span class="ml-1 text-[15px] font-medium text-label-2">{readoutUnit()}</span>
            </p>
            <p class="t-foot text-label-2">{point() ? formatDay(point().session.performed_at) : ' '}</p>
            <LineChart
              points={points()}
              selected={index()}
              onSelect={setSelected}
              formatY={{ time: formatClock, distance: (v) => `${Math.round(v * 10) / 10}` }[kind()] ?? undefined}
              label={`${METRICS[metric()].label} of ${shown()?.name} over the last ${plural(points().length, 'session')}. Use the arrow keys to read each one.`}
            />
          </section>
          <p class="group-footer">The last {plural(points().length, 'session')}.</p>
        </Show>

        <p class="group-header">Recent</p>
        <div class="group">
          <For each={recent()}>
            {(s) => (
              <div class="row">
                <span class="min-w-0 flex-1">
                  <span class="t-foot block text-label-2">{formatDay(s.performed_at)}</span>
                  <SessionSets session={s} />
                </span>
              </div>
            )}
          </For>
        </div>
      </Show>
    </Sheet>
  );
}
