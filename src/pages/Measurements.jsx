import { createEffect, createMemo, createSignal, For, on, Show, untrack } from 'solid-js';
import { Plus, Ruler, Trash2 } from 'lucide-solid';
import { deleteBodyMeasurement, logBodyMeasurement, measurementList } from '../lib/data';
import { formatDay, formatTime, plural, toLocalInput } from '../lib/format';
import { unit as weightUnit } from '../lib/prefs';
import { toast, undoable } from '../lib/toast';
import { changeOver, spanLabel } from '../lib/trend';
import LineChart from '../components/LineChart';
import { SwipeRow } from '../components/SwipeRow';
import { ChipToggle, EmptyState, PageHeader, Section, Segmented, Sheet, StatRow } from '../components/ui';

// Tape measurements: waist, chest, arm and thigh, any of them each time,
// charted one place at a time. Logged offline like weigh-ins (lib/data.js).

const DAY = 86_400_000;
const RANGES = [
  ['3m', '3M', 91 * DAY],
  ['1y', '1Y', 365 * DAY],
  ['all', 'All', Infinity],
];
const SITES = [
  ['waist', 'Waist'],
  ['chest', 'Chest'],
  ['arm', 'Arm'],
  ['thigh', 'Thigh'],
];
const LENGTH_UNITS = ['cm', 'in'];
const CM_PER_IN = 2.54;
const toUnit = (v, from, to) => (from === to ? v : to === 'cm' ? v * CM_PER_IN : v / CM_PER_IN);
/** One decimal at most. */
const d1 = (v) => `${Math.round(v * 10) / 10}`;
/** Inches for someone who weighs in pounds, centimetres otherwise. */
const defaultLength = () => (weightUnit() === 'lb' ? 'in' : 'cm');

function deleteWithUndo(entry) {
  const { id, measured_at, unit, waist, chest, arm, thigh } = entry;
  deleteBodyMeasurement(id);
  undoable('Measurements deleted', () => logBodyMeasurement({ id, measured_at, unit, waist, chest, arm, thigh }));
}

export default function Measurements() {
  const latest = () => measurementList()[0] ?? null;
  const [viewUnit, setViewUnit] = createSignal(untrack(() => latest()?.unit) ?? defaultLength());
  const [site, setSite] = createSignal(untrack(() => SITES.find(([key]) => latest()?.[key] != null)?.[0]) ?? 'waist');
  const [range, setRange] = createSignal('all');
  const [selected, setSelected] = createSignal(null);
  const [logging, setLogging] = createSignal(false);

  /** The entries that measured the place shown, newest first. */
  const entries = () => measurementList().filter((e) => e[site()] != null);
  const inView = (e) => toUnit(e[site()], e.unit, viewUnit());
  const change = createMemo(() => changeOver(entries(), inView));
  const signed = (delta) => {
    const shown = Math.round(delta * 10) / 10;
    return `${shown > 0 ? '+' : shown < 0 ? '−' : '±'}${d1(Math.abs(shown))}`;
  };
  const points = createMemo(() => {
    const cutoff = Date.now() - RANGES.find(([key]) => key === range())[2];
    return entries()
      .filter((e) => Date.parse(e.measured_at) >= cutoff)
      .map((e) => ({ x: Date.parse(e.measured_at), y: inView(e), entry: e }))
      .reverse();
  });
  createEffect(on([range, viewUnit, site], () => setSelected(null), { defer: true }));
  const selIndex = () => {
    const n = points().length;
    return selected() == null || selected() >= n ? n - 1 : selected();
  };
  const point = () => points()[selIndex()];
  const siteName = () => SITES.find(([key]) => key === site())[1];

  return (
    <>
      <PageHeader
        back="/profile"
        backLabel="You"
        title="Measurements"
        actions={
          <button
            type="button"
            class="btn btn-icon text-accent"
            aria-label="Log measurements"
            onClick={() => setLogging(true)}
          >
            <Plus size={26} strokeWidth={2.25} />
          </button>
        }
      />

      <Show
        when={measurementList().length}
        fallback={
          <div class="card mt-3">
            <EmptyState
              icon={Ruler}
              title="No measurements yet"
              body="Measure your waist, chest, arm and thigh now and then to see them change."
            >
              <button type="button" class="btn btn-primary" onClick={() => setLogging(true)}>
                Log Measurements
              </button>
            </EmptyState>
          </div>
        }
      >
        <Segmented class="mt-3" label="Place" value={site()} options={SITES} onChange={setSite} />
        <div class="mt-3">
          <StatRow
            stats={[
              { label: 'Latest', value: entries()[0] ? d1(inView(entries()[0])) : null, unit: viewUnit() },
              {
                label: change() ? spanLabel(change().days) : '30 days',
                value: change() ? signed(change().delta) : null,
                unit: change() ? viewUnit() : null,
              },
              { label: 'Times', value: entries().length || null },
            ]}
          />
        </div>

        <section class="card mt-3 px-4 pt-3 pb-1" aria-label={`${siteName()} chart`}>
          <Show
            when={points().length}
            fallback={
              <p class="t-sub py-16 text-center text-label-2">
                {entries().length
                  ? 'Nothing logged in this period.'
                  : `Your ${siteName().toLowerCase()} isn't measured yet.`}
              </p>
            }
          >
            <div aria-live="polite">
              <p class="num text-[34px] leading-10 font-semibold">
                {d1(point().y)}
                <span class="ml-1 text-[17px] font-medium text-label-2">{viewUnit()}</span>
              </p>
              <p class="t-foot text-label-2">
                {formatDay(point().entry.measured_at)} · {formatTime(point().entry.measured_at)}
              </p>
            </div>
            <LineChart
              points={points()}
              selected={selIndex()}
              onSelect={setSelected}
              label={`${siteName()}, ${plural(points().length, 'measurement')}. Use the arrow keys to read each one.`}
            />
          </Show>
          <div class="flex items-center justify-between gap-2 pt-1 pb-3">
            <ChipToggle
              label="Time range"
              value={range()}
              options={RANGES.map(([k, l]) => [k, l])}
              onChange={setRange}
              class="w-36"
            />
            <ChipToggle
              label="Unit"
              value={viewUnit()}
              options={LENGTH_UNITS.map((u) => [u, u])}
              onChange={setViewUnit}
            />
          </div>
        </section>
        <Show when={points().length === 1}>
          <p class="group-footer">Measure it again to see a trend.</p>
        </Show>

        <Section title="History" footer="Swipe an entry left to delete it.">
          <For each={measurementList()}>
            {(e) => (
              <SwipeRow actions={[{ label: 'Delete', icon: Trash2, tone: 'bad', onAction: () => deleteWithUndo(e) }]}>
                <div class="row">
                  <span class="min-w-0 flex-1">
                    <span class="t-foot block text-label-2">
                      {formatDay(e.measured_at)} · {formatTime(e.measured_at)}
                    </span>
                    <span class="num block truncate">
                      {SITES.filter(([key]) => e[key] != null)
                        .map(([key, label]) => `${label} ${d1(e[key])}`)
                        .join(' · ')}
                      <span class="ml-1 text-[14px] text-label-2">{e.unit}</span>
                    </span>
                  </span>
                </div>
              </SwipeRow>
            )}
          </For>
        </Section>
      </Show>

      <LogSheet open={logging()} latest={latest()} onClose={() => setLogging(false)} />
    </>
  );
}

function LogSheet(props) {
  const [values, setValues] = createSignal({});
  const [unit, setUnit] = createSignal(defaultLength());
  const [when, setWhen] = createSignal('');
  // Empty fields each time, last time's numbers as placeholders.
  createEffect(
    on(
      () => props.open,
      (open) => {
        if (!open) return;
        setValues({});
        setUnit(untrack(() => props.latest?.unit) ?? defaultLength());
        setWhen(toLocalInput(new Date().toISOString()));
      },
    ),
  );
  const placeholder = (key) => {
    const last = props.latest;
    return last?.[key] != null ? d1(toUnit(last[key], last.unit, unit())) : '–';
  };

  function submit(event) {
    event.preventDefault();
    const entry = {};
    for (const [key, label] of SITES) {
      const text = (values()[key] ?? '').trim();
      if (!text) continue;
      const v = Number(text.replace(',', '.'));
      if (!(v > 0 && v <= 400)) return toast(`Check your ${label.toLowerCase()}`, 'error');
      entry[key] = v;
    }
    if (!Object.keys(entry).length) return toast('Measure at least one place', 'error');
    const at = when() ? new Date(when()) : new Date();
    if (Number.isNaN(at.getTime())) return toast('Pick a date and time', 'error');
    logBodyMeasurement({ unit: unit(), measured_at: at.toISOString(), ...entry });
    toast('Measurements logged', 'success');
    props.onClose();
  }

  return (
    <Sheet open={props.open} onClose={() => props.onClose()} title="Log Measurements">
      <form onSubmit={submit}>
        <div class="group">
          <div class="row">
            <span class="flex-1 text-label-2">Unit</span>
            <ChipToggle label="Unit" value={unit()} options={LENGTH_UNITS.map((u) => [u, u])} onChange={setUnit} />
          </div>
          <For each={SITES}>
            {([key, label]) => (
              <label class="row">
                <span class="flex-1">{label}</span>
                <input
                  class="field-inline num w-24 flex-none text-right"
                  inputmode="decimal"
                  placeholder={placeholder(key)}
                  aria-label={`${label} in ${unit()}`}
                  value={values()[key] ?? ''}
                  onInput={(e) => setValues({ ...values(), [key]: e.currentTarget.value.replace(/[^\d.,]/g, '') })}
                />
                <span class="w-6 text-label-2">{unit()}</span>
              </label>
            )}
          </For>
          <label class="row">
            <span class="flex-1">Date</span>
            <input
              type="datetime-local"
              class="field-inline flex-none text-right text-label-2"
              aria-label="When"
              value={when()}
              onChange={(e) => setWhen(e.currentTarget.value)}
            />
          </label>
        </div>
        <p class="group-footer">
          Leave out any you didn't measure. Measure an arm and a thigh on the same side each time.
        </p>
        <button type="submit" class="btn btn-lg btn-primary btn-block mt-6">
          Save
        </button>
      </form>
    </Sheet>
  );
}
