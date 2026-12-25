import { createEffect, createSignal, For, on, Show, untrack } from 'solid-js';
import { ChevronRight, Plus, Target, Trash2, Trophy } from 'lucide-solid';
import {
  bodyWeightList,
  deleteGoal,
  ensureExercise,
  exerciseById,
  exerciseByName,
  exerciseOptions,
  goalList,
  saveGoal,
} from '../lib/data';
import { formatDay, formatWeight, plural } from '../lib/format';
import { daysLeft, goalProblem } from '../lib/goals';
import { currentFor, goalFields, statusOf, titleOf } from '../lib/goalStatus';
import { unit as defaultUnit } from '../lib/prefs';
import { toast, undoable } from '../lib/toast';
import { convert, UNITS } from '../lib/units';
import ExerciseNameInput from '../components/ExerciseNameInput';
import { SwipeRow } from '../components/SwipeRow';
import { ChipToggle, EmptyState, PageHeader, Section, Segmented, Sheet } from '../components/ui';

// Your goals: a lift to reach or a body weight to get to, how close you are,
// and the ones reached. Private, and nothing is awarded for them (lib/goals.js).

/** One decimal at most. */
const w1 = (v) => formatWeight(Math.round(v * 10) / 10);
const dateFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });

/** "by 31 Mar · 96 days left", "by 24 Dec · past", "Last day today". */
export function deadlineText(goal) {
  const left = daysLeft(goal);
  if (left == null) return null;
  const [y, m, d] = goal.deadline.split('-').map(Number);
  const by = `by ${dateFmt.format(new Date(y, m - 1, d))}`;
  if (left < 0) return `${by} · past`;
  if (left === 0) return `${by} · last day`;
  return `${by} · ${plural(left, 'day')} left`;
}

/** "Now 90 kg · from 80", or why there's no "now" yet. */
export function nowText(goal, status) {
  if (status.current == null) return goal.kind === 'lift' ? 'Not lifted yet' : 'No weigh-in yet';
  const now = `Now ${w1(status.current)} ${goal.unit}`;
  return goal.start != null ? `${now} · from ${w1(goal.start)}` : now;
}

/** A goal's progress bar: accent on the way, green once reached. */
export function GoalBar(props) {
  return (
    <span class="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-fill">
      <span
        class="block h-full w-full origin-left rounded-full transition-transform duration-500"
        classList={{ 'bg-ok': props.reached, 'bg-accent': !props.reached }}
        style={{ transform: `scaleX(${Math.max(0.03, props.share)})` }}
      />
    </span>
  );
}

function removeWithUndo(goal) {
  const saved = goalFields(goal);
  deleteGoal(goal.id);
  undoable('Goal deleted', () => saveGoal(saved));
}

export default function Goals() {
  const [editing, setEditing] = createSignal(null); // null | 'new' | a goal
  const active = () => goalList().filter((g) => !g.achieved_at);
  const reached = () =>
    goalList()
      .filter((g) => g.achieved_at)
      .sort((a, b) => b.achieved_at.localeCompare(a.achieved_at));

  return (
    <>
      <PageHeader
        back="/profile"
        backLabel="You"
        title="Goals"
        actions={
          <button
            type="button"
            class="btn btn-icon text-accent"
            aria-label="New goal"
            onClick={() => setEditing('new')}
          >
            <Plus size={26} strokeWidth={2.25} />
          </button>
        }
      />

      <Show
        when={goalList().length}
        fallback={
          <div class="card mt-3">
            <EmptyState
              icon={Target}
              title="No goals yet"
              body="Set a lift to reach or a body weight to get to, and see how close you are."
            >
              <button type="button" class="btn btn-primary" onClick={() => setEditing('new')}>
                Set a Goal
              </button>
            </EmptyState>
          </div>
        }
      >
        <Show when={active().length}>
          <Section title="Working Towards" footer="Swipe a goal left to delete it.">
            <For each={active()}>
              {(goal) => {
                const status = () => statusOf(goal);
                return (
                  <SwipeRow
                    actions={[{ label: 'Delete', icon: Trash2, tone: 'bad', onAction: () => removeWithUndo(goal) }]}
                  >
                    <button type="button" class="row row-tap w-full text-left" onClick={() => setEditing(goal)}>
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
                    </button>
                  </SwipeRow>
                );
              }}
            </For>
          </Section>
        </Show>

        <Show when={reached().length}>
          <Section title="Reached">
            <For each={reached()}>
              {(goal) => (
                <SwipeRow
                  actions={[{ label: 'Delete', icon: Trash2, tone: 'bad', onAction: () => removeWithUndo(goal) }]}
                >
                  <div class="row" style={{ '--sep-inset': '3.25rem' }}>
                    <Trophy size={20} class="w-6 shrink-0 text-ok" />
                    <span class="min-w-0 flex-1 truncate font-medium">{titleOf(goal)}</span>
                    <span class="t-sub shrink-0 text-label-2">{formatDay(goal.achieved_at)}</span>
                  </div>
                </SwipeRow>
              )}
            </For>
          </Section>
        </Show>
      </Show>

      <GoalSheet goal={editing()} onClose={() => setEditing(null)} />
    </>
  );
}

/** Set a goal (`goal` 'new') or change one (`goal` a goal); null: closed. */
function GoalSheet(props) {
  const [kind, setKind] = createSignal('lift');
  const [name, setName] = createSignal('');
  const [target, setTarget] = createSignal('');
  const [reps, setReps] = createSignal('1');
  const [unit, setUnit] = createSignal(defaultUnit());
  const [deadline, setDeadline] = createSignal('');
  const editing = () => props.goal && props.goal !== 'new';
  // What it shows: kept while the sheet slides away.
  const [title, setTitle] = createSignal('');

  createEffect(
    on(
      () => props.goal,
      (goal) => {
        if (!goal) return;
        untrack(() => {
          if (goal === 'new') {
            setTitle('New Goal');
            setKind('lift');
            setName('');
            setTarget('');
            setReps('1');
            setUnit(defaultUnit());
            setDeadline('');
          } else {
            setTitle('Edit Goal');
            setKind(goal.kind);
            setName(exerciseById(goal.exercise_id)?.name ?? '');
            setTarget(String(goal.target));
            setReps(String(goal.reps ?? 1));
            setUnit(goal.unit);
            setDeadline(goal.deadline ?? '');
          }
        });
      },
    ),
  );
  // A new goal's weight is in the lift's unit (as you log it) or your weigh-ins'.
  createEffect(
    on([kind, name], ([k, n]) => {
      if (editing()) return;
      if (k === 'body_weight') setUnit(bodyWeightList()[0]?.unit ?? defaultUnit());
      else setUnit(exerciseByName(n)?.last_unit ?? defaultUnit());
    }),
  );

  const number = (v) => Number(String(v).replace(',', '.'));
  /** The goal as it would be saved, without its id. */
  const draft = () => {
    const exercise = kind() === 'lift' ? exerciseByName(name()) : null;
    return {
      kind: kind(),
      exercise_id: exercise?.id ?? null,
      target: number(target()),
      reps: kind() === 'lift' ? Math.round(number(reps())) : null,
      unit: unit(),
    };
  };
  const now = () => {
    const d = draft();
    if (d.kind === 'lift' && !d.exercise_id) return null;
    return currentFor(d);
  };
  const noWeighIn = () => kind() === 'body_weight' && !bodyWeightList().length;

  function submit(event) {
    event.preventDefault();
    if (kind() === 'lift' && !name().trim()) return toast('Pick the exercise', 'error');
    if (noWeighIn()) return toast('Log your weight first', 'error');
    const d = draft();
    const current = now();
    if (editing()) {
      const problem = goalProblem(d, null); // an edited goal keeps where it started
      if (problem) return toast(problem, 'error');
      const was = props.goal;
      // Where it started, in the unit it's now in.
      const start = was.start != null && was.unit !== d.unit ? convert(was.start, was.unit, d.unit) : was.start;
      saveGoal({
        ...goalFields(was),
        target: d.target,
        reps: d.reps,
        unit: d.unit,
        start,
        deadline: deadline() || null,
      });
      toast('Goal saved', 'success');
      return props.onClose();
    }
    const problem = goalProblem(d, current);
    if (problem) return toast(problem, 'error');
    const exercise_id = d.kind === 'lift' ? (d.exercise_id ?? ensureExercise(name().trim())) : null;
    saveGoal({ ...d, exercise_id, start: current, deadline: deadline() || null, achieved_at: null });
    toast('Goal set', 'success');
    props.onClose();
  }

  const remove = () => {
    const goal = props.goal;
    props.onClose();
    removeWithUndo(goal);
  };

  return (
    <Sheet open={!!props.goal} onClose={() => props.onClose()} title={title()}>
      <form onSubmit={submit}>
        <Show when={!editing()}>
          <Segmented
            label="Goal"
            value={kind()}
            options={[
              ['lift', 'Lift'],
              ['body_weight', 'Body Weight'],
            ]}
            onChange={setKind}
          />
        </Show>

        <div class="group" classList={{ 'mt-4': !editing() }}>
          <Show when={kind() === 'lift'}>
            <Show
              when={!editing()}
              fallback={
                <div class="row">
                  <span class="flex-1">Exercise</span>
                  <span class="row-value truncate">{name()}</span>
                </div>
              }
            >
              <div class="px-4 py-2">
                <ExerciseNameInput
                  class="field h-11"
                  placeholder="Exercise"
                  value={name()}
                  suggestions={exerciseOptions()}
                  onInput={setName}
                  onCommit={() => setName(name().trim())}
                />
              </div>
            </Show>
          </Show>
          <div class="row">
            <span class="flex-1">{kind() === 'lift' ? 'Weight' : 'Target weight'}</span>
            <input
              class="field-inline num w-24 flex-none text-right"
              inputmode="decimal"
              placeholder="0"
              aria-label="Target weight"
              value={target()}
              onInput={(e) => setTarget(e.currentTarget.value.replace(/[^\d.,]/g, ''))}
              onFocus={(e) => e.currentTarget.select()}
            />
            <ChipToggle label="Unit" value={unit()} options={UNITS.map((u) => [u, u])} onChange={setUnit} />
          </div>
          <Show when={kind() === 'lift'}>
            <label class="row">
              <span class="flex-1">For at least</span>
              <input
                class="field-inline num w-16 flex-none text-right"
                inputmode="numeric"
                aria-label="Reps"
                value={reps()}
                onInput={(e) => setReps(e.currentTarget.value.replace(/\D/g, ''))}
                onFocus={(e) => e.currentTarget.select()}
              />
              <span class="text-label-2">{number(reps()) === 1 ? 'rep' : 'reps'}</span>
            </label>
          </Show>
          <label class="row">
            <span class="flex-1">By</span>
            <input
              type="date"
              class="field-inline flex-none text-right text-label-2"
              aria-label="Deadline (optional)"
              value={deadline()}
              onChange={(e) => setDeadline(e.currentTarget.value)}
            />
          </label>
        </div>
        <p class="group-footer">
          <Show
            when={!noWeighIn()}
            fallback="A body weight goal starts from your latest weigh-in: log your weight first (You → Body)."
          >
            <Show when={now() != null} fallback="Pick a date if you want one; leave it empty if not.">
              {kind() === 'lift' ? 'Your best' : 'Your weight now'}: {w1(now())} {unit()}
              {kind() === 'lift' && number(reps()) > 1 ? ` for ${reps()}+ reps` : ''}. The date is optional.
            </Show>
          </Show>
        </p>

        <button type="submit" class="btn btn-lg btn-primary btn-block mt-6">
          {editing() ? 'Save' : 'Set Goal'}
        </button>
        <Show when={editing()}>
          <button type="button" class="btn btn-lg btn-plain btn-block mt-2 text-bad" onClick={remove}>
            Delete Goal
          </button>
        </Show>
      </form>
    </Sheet>
  );
}
