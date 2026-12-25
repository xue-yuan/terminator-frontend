import { createEffect, createMemo, createSignal, For, Show } from 'solid-js';
import { Ban, ChevronRight, Dumbbell } from 'lucide-solid';
import { DEMO_CREDIT, DEMOS, demoClip, demoStill } from '../lib/demos';
import { SearchInput, Sheet } from './ui';

// The art is drawn on white, so it sits on a white tile in dark mode too.
// Corners go with the size: pass `radius` (a rounded-* class) where it isn't the usual 10px.
const TILE = 'block shrink-0 overflow-hidden bg-white ring-[0.5px] ring-black/10';

/**
 * One frame of an exercise's demo, or a plain tile when it has none (so names
 * in a list stay lined up). Decorative: the name next to it says what it is.
 * Size it with `class` (default size-10), and round it with `radius` (default rounded-[10px]).
 */
export function DemoThumb(props) {
  return (
    <Show
      when={props.id}
      fallback={
        <span
          class={`flex shrink-0 items-center justify-center bg-fill text-label-3 ${props.radius ?? 'rounded-[10px]'} ${props.class ?? 'size-10'}`}
        >
          <Dumbbell size={18} />
        </span>
      }
    >
      <span class={`${TILE} ${props.radius ?? 'rounded-[10px]'} ${props.class ?? 'size-10'}`}>
        <img
          src={demoStill(props.id)}
          alt=""
          width="180"
          height="180"
          loading="lazy"
          decoding="async"
          draggable={false}
          class="size-full object-contain"
        />
      </span>
    </Show>
  );
}

/** The demo playing, with the credit its maker asks for. */
export function DemoClip(props) {
  return (
    <figure class={props.class}>
      <div class={`${TILE} mx-auto aspect-square w-full max-w-60 rounded-2xl`}>
        <img
          src={demoClip(props.id)}
          alt={`How ${props.name ?? 'it'}'s done`}
          width="180"
          height="180"
          draggable={false}
          class="size-full object-contain"
        />
      </div>
      <figcaption class="t-foot mt-2 text-center text-label-3">{DEMO_CREDIT}</figcaption>
    </figure>
  );
}

/** A sheet playing an exercise's demo. `demo`: { id, name, zh? } while open, else null. */
export function DemoSheet(props) {
  // What it shows: kept while it slides away after `demo` went null.
  const [shown, setShown] = createSignal(null);
  createEffect(() => props.demo && setShown(props.demo));
  return (
    <Sheet open={!!props.demo} onClose={() => props.onClose()} title={shown()?.name ?? ''}>
      <Show when={shown()}>
        {(demo) => (
          <>
            <Show when={demo().zh}>
              <p class="t-sub -mt-1 mb-3 pl-1 text-label-2">{demo().zh}</p>
            </Show>
            <DemoClip id={demo().id} name={demo().name} class="mt-2" />
          </>
        )}
      </Show>
    </Sheet>
  );
}

/** A card with the demo playing small; tapping it plays it bigger in a sheet. */
export function DemoCard(props) {
  const [watching, setWatching] = createSignal(false);
  return (
    <>
      <button
        type="button"
        class={`card flex w-full items-center gap-4 p-3 text-left active:opacity-70 ${props.class ?? ''}`}
        onClick={() => setWatching(true)}
      >
        <span class={`${TILE} size-24 rounded-[10px]`}>
          <img
            src={demoClip(props.id)}
            alt=""
            width="180"
            height="180"
            draggable={false}
            class="size-full object-contain"
          />
        </span>
        <span class="min-w-0 flex-1">
          <span class="t-headline block">How it's done</span>
          <span class="t-foot block text-label-2">Tap to watch it bigger.</span>
          <span class="t-foot mt-1.5 block text-label-3">{DEMO_CREDIT}</span>
        </span>
        <ChevronRight size={17} class="-mr-1 shrink-0 text-label-3" />
      </button>
      <DemoSheet
        demo={watching() ? { id: props.id, name: props.name, zh: props.zh } : null}
        onClose={() => setWatching(false)}
      />
    </>
  );
}

/** Choose one of the bundled demos, or none (admins, for a library entry). */
export function DemoPicker(props) {
  const [query, setQuery] = createSignal('');
  const options = createMemo(() => {
    const words = query().toLowerCase().split(/\s+/).filter(Boolean);
    return Object.entries(DEMOS)
      .filter(([id, label]) => words.every((w) => label.toLowerCase().includes(w) || id === w))
      .sort((a, b) => a[1].localeCompare(b[1]));
  });
  const ring = (selected) => (selected ? 'ring-[2.5px] ring-accent' : '');

  return (
    <div>
      <SearchInput placeholder="Search demos, e.g. cable row" label="Search demos" value={query()} onInput={setQuery} />
      <div class="mt-3 grid grid-cols-4 gap-x-2 gap-y-3" role="radiogroup" aria-label="Demo">
        <Show when={!query().trim()}>
          <button
            type="button"
            role="radio"
            aria-checked={!props.value}
            class="flex flex-col items-center gap-1 text-center active:opacity-60"
            disabled={props.disabled}
            onClick={() => props.onPick(null)}
          >
            <span
              class={`flex aspect-square w-full items-center justify-center rounded-[10px] bg-fill text-label-3 ${ring(!props.value)}`}
            >
              <Ban size={22} />
            </span>
            <span class="text-[11px] leading-tight text-label-2">None</span>
          </button>
        </Show>
        <For each={options()} fallback={<p class="t-sub col-span-4 py-6 text-center text-label-2">No demo matches.</p>}>
          {([id, label]) => (
            <button
              type="button"
              role="radio"
              aria-checked={props.value === id}
              class="flex min-w-0 flex-col items-center gap-1 text-center active:opacity-60"
              disabled={props.disabled}
              onClick={() => props.onPick(id)}
            >
              <DemoThumb id={id} class={`aspect-square w-full ${ring(props.value === id)}`} />
              <span class="line-clamp-2 text-[11px] leading-tight text-label-2">{label}</span>
            </button>
          )}
        </For>
      </div>
    </div>
  );
}
