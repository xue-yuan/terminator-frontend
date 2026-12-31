import { createEffect, createSignal, For, onCleanup, onMount, Show } from 'solid-js';
import { Dynamic } from 'solid-js/web';
import { A } from '@solidjs/router';
import { Check, ChevronLeft, Info, Search, TriangleAlert, Trophy, X } from 'lucide-solid';
import { toasts } from '../lib/toast';
import { reducedMotion } from '../lib/motion';
import { useBack, useBackTarget } from '../lib/nav';

/**
 * Flat mark, in the theme's colour: a weight plate whose hole is an eye
 * (public/favicon.svg is the app icon's full version).
 */
export function Logo(props) {
  return (
    <svg viewBox="0 0 512 512" class={props.class} aria-hidden="true">
      <rect width="512" height="512" rx="112" fill="var(--accent)" />
      <circle cx="256" cy="256" r="176" fill="#111" />
      <circle cx="256" cy="256" r="134" fill="none" stroke="#fff" stroke-opacity="0.14" stroke-width="6" />
      <circle cx="256" cy="256" r="74" fill="#2c2c30" />
      <rect x="230" y="230" width="52" height="52" rx="13" fill="#fff" />
    </svg>
  );
}

/**
 * The round ⓧ at the end of a text field that empties it, like iOS. It keeps the
 * field focused (the keyboard stays up); place it in a relative box around the
 * field, which needs room for it on the right (pr-9).
 */
export function ClearButton(props) {
  return (
    <button
      type="button"
      class="absolute top-1/2 right-1 z-10 flex size-9 -translate-y-1/2 items-center justify-center text-label-3 active:opacity-50"
      aria-label={props.label ?? 'Clear'}
      // Not on pointerdown: the field would lose focus (and the keyboard) first.
      onPointerDown={(e) => e.preventDefault()}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => props.onClear()}
    >
      <span class="flex size-[18px] items-center justify-center rounded-full bg-label-3 text-bg">
        <X size={11} strokeWidth={3.5} />
      </span>
    </button>
  );
}

/** A search field with a clear button once something is typed. */
export function SearchInput(props) {
  return (
    <label class={`relative block ${props.class ?? ''}`}>
      <Search size={18} class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-label-2" />
      <input
        type="search"
        class="field h-10 bg-fill pr-9 pl-9"
        placeholder={props.placeholder ?? 'Search'}
        aria-label={props.label}
        autocomplete="off"
        value={props.value}
        onInput={(e) => props.onInput(e.currentTarget.value)}
      />
      <Show when={props.value}>
        <ClearButton label="Clear search" onClear={() => props.onInput('')} />
      </Show>
    </label>
  );
}

export const Spinner = (props) => <span class={`spinner ${props.class ?? ''}`} role="status" aria-label="Loading" />;

/**
 * Page header, like an iOS navigation bar with a large title: the back button
 * and actions sit on a bar pinned to the top, then the large title (with a
 * small line above it). Once the large title scrolls up under the bar, the bar
 * turns to frosted glass and shows the title small in its middle. Clears the
 * status bar in standalone mode.
 */
export function PageHeader(props) {
  const back = useBack();
  useBackTarget(() => props.back);
  const [compact, setCompact] = createSignal(false);
  let bar;
  let title;
  onMount(() => {
    let frame = 0;
    const check = () => {
      frame = 0;
      if (bar && title) setCompact(title.getBoundingClientRect().bottom <= bar.getBoundingClientRect().bottom);
    };
    const schedule = () => (frame ||= requestAnimationFrame(check));
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    schedule(); // a page come back to may open scrolled down
    onCleanup(() => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    });
  });
  // The bar is the page's child, not the header's: sticky stays within its parent.
  return (
    <>
      <div
        ref={bar}
        class="nav-bar sticky top-0 z-30 -mx-4 px-4"
        data-compact={compact() ? '' : undefined}
        style={{ 'padding-top': 'calc(env(safe-area-inset-top) + 0.25rem)' }}
      >
        <div class="relative -mx-2 flex min-h-11 items-center gap-1">
          <Show when={props.back}>
            <button
              type="button"
              class="relative z-10 flex h-11 min-w-0 items-center gap-0.5 pr-2 text-[17px] text-accent active:opacity-50"
              onClick={() => back(props.back)}
            >
              <ChevronLeft size={28} strokeWidth={2.25} class="-mr-0.5 shrink-0" />
              <span class="truncate">{props.backLabel ?? 'Back'}</span>
            </button>
          </Show>
          <div class="flex-1" />
          <div class="relative z-10 flex items-center gap-1 pr-0.5">{props.actions}</div>
          {/* The title, small, once the large one is gone (screen readers have the large one). */}
          <p class="nav-title t-headline" aria-hidden="true">
            {props.title}
          </p>
        </div>
      </div>
      <header class="mb-2">
        <Show when={props.eyebrow}>
          <p class="eyebrow t-foot font-semibold tracking-wide text-label-2 uppercase">{props.eyebrow}</p>
        </Show>
        <h1 ref={title} class="t-large break-words">
          {props.title}
        </h1>
        <Show when={props.subtitle}>
          <p class="t-sub mt-0.5 text-label-2">{props.subtitle}</p>
        </Show>
      </header>
    </>
  );
}

/**
 * An inset grouped section: small uppercase header (with an optional action on
 * the right), the rows in a rounded card, and an optional footnote.
 */
export function Section(props) {
  return (
    <section class={props.class}>
      <Show when={props.title || props.action}>
        <div class="group-header flex items-end justify-between gap-3">
          <span class="min-w-0 truncate">{props.title}</span>
          <Show when={props.action}>
            <span class="shrink-0 text-[15px] tracking-normal normal-case">{props.action}</span>
          </Show>
        </div>
      </Show>
      <div class="group" classList={{ 'mt-6': !props.title && !props.action }}>
        {props.children}
      </div>
      <Show when={props.footer}>
        <p class="group-footer">{props.footer}</p>
      </Show>
    </section>
  );
}

/** A bold content heading (like "Recent" in Apple's apps), with an optional action. */
export function SectionTitle(props) {
  return (
    <div class="mt-7 mb-2 flex items-baseline justify-between gap-3 px-1">
      <h2 class="t-title3 font-bold">{props.children}</h2>
      {props.action}
    </div>
  );
}

/** Big numbers side by side in one card. */
export function StatRow(props) {
  return (
    <div class="card grid" style={{ 'grid-template-columns': `repeat(${props.stats.length}, minmax(0, 1fr))` }}>
      <For each={props.stats}>
        {(s, i) => (
          <div class="min-w-0 px-3.5 py-3" classList={{ 'border-l-[0.5px] border-separator': i() > 0 }}>
            <p class="t-foot truncate text-label-2">{s.label}</p>
            {/* A long unit ("lb × 10") drops under the number rather than squeezing it. */}
            <p class="num mt-0.5 flex flex-wrap items-baseline gap-x-1 font-semibold">
              <span class="text-[24px] leading-8 whitespace-nowrap">{s.value ?? '–'}</span>
              {/* No unit next to "–": a dash isn't a number of anything. */}
              <Show when={s.unit && s.value != null}>
                <span class="text-[14px] leading-5 font-medium whitespace-nowrap text-label-2">{s.unit}</span>
              </Show>
            </p>
          </div>
        )}
      </For>
    </div>
  );
}

/** iOS segmented control. options: [[value, label]]; the white thumb slides to the selected one. */
export function Segmented(props) {
  const index = () => props.options.findIndex(([value]) => value === props.value);
  return (
    <div
      class={`seg ${props.class ?? ''}`}
      classList={{ 'opacity-50': !!props.disabled }}
      role="radiogroup"
      aria-label={props.label}
      aria-disabled={props.disabled ? 'true' : undefined}
    >
      <Show when={index() >= 0}>
        <span
          class="seg-thumb"
          aria-hidden="true"
          style={{
            width: `calc((100% - 4px) / ${props.options.length})`,
            transform: `translateX(${index() * 100}%)`,
          }}
        />
      </Show>
      <For each={props.options}>
        {([value, label]) => (
          <button
            type="button"
            role="radio"
            aria-checked={props.value === value}
            disabled={props.disabled}
            onClick={() => props.value !== value && props.onChange(value)}
          >
            {label}
          </button>
        )}
      </For>
    </div>
  );
}

/** Compact segmented control (kg / lb, 3M / 1Y / All). */
export const ChipToggle = (props) => <Segmented {...props} class={`min-w-24 ${props.class ?? ''}`} />;

/** Switch between the two views of the Log tab. */
export function LogTabs(props) {
  const tabs = [
    ['/history', 'Workouts', 'workouts'],
    ['/calendar', 'Calendar', 'calendar'],
    ['/exercises', 'Exercises', 'exercises'],
  ];
  const index = () => tabs.findIndex(([, , key]) => key === props.active);
  return (
    <nav class="seg mt-2 mb-1" aria-label="Log views">
      <span
        class="seg-thumb"
        aria-hidden="true"
        style={{ width: `calc((100% - 4px) / ${tabs.length})`, transform: `translateX(${index() * 100}%)` }}
      />
      <For each={tabs}>
        {([href, label, key]) => (
          <A href={href} aria-current={props.active === key ? 'page' : undefined}>
            {label}
          </A>
        )}
      </For>
    </nav>
  );
}

/** iOS switch. */
export function Switch(props) {
  return (
    <button
      type="button"
      role="switch"
      class="switch"
      aria-checked={!!props.checked}
      aria-label={props.label}
      disabled={props.disabled}
      onClick={() => props.onChange(!props.checked)}
    />
  );
}

/** Marks a set that broke a personal record. */
export function PrTag(props) {
  return (
    <span class="pill pill-accent shrink-0" title={props.title}>
      <Trophy size={11} strokeWidth={2.5} /> PR
    </span>
  );
}

/** Nothing here yet: a centred icon, title and line of help (iOS "content unavailable"). */
export function EmptyState(props) {
  return (
    <div class="px-6 py-12 text-center">
      <Show when={props.icon}>
        <Dynamic component={props.icon} size={44} strokeWidth={1.5} class="mx-auto mb-3 text-label-3" />
      </Show>
      <p class="t-title3 font-bold">{props.title}</p>
      <Show when={props.body}>
        <p class="t-sub mx-auto mt-1.5 max-w-xs text-label-2">{props.body}</p>
      </Show>
      <Show when={props.children}>
        <div class="mt-5">{props.children}</div>
      </Show>
    </div>
  );
}

/**
 * Bottom sheet built on <dialog>. Controlled by `open`. Drag the top of it down
 * to dismiss, like an iOS sheet.
 */
export function Sheet(props) {
  let dialog;
  let closing;
  createEffect(() => {
    if (!dialog) return;
    if (props.open) {
      clearTimeout(closing);
      delete dialog.dataset.closing;
      dialog.style.transform = '';
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open && !('closing' in dialog.dataset)) {
      // Let it slide away (index.css) before it really closes.
      dialog.dataset.closing = '';
      closing = setTimeout(() => {
        delete dialog.dataset.closing;
        dialog.style.transform = '';
        dialog.close();
      }, 260); // matches sheet-down in index.css
    }
  });

  // Drag down to dismiss, like an iOS sheet: by the title bar at any time, or
  // anywhere while the sheet is scrolled to the top (scrolled down, a drag
  // down scrolls it back up). With a finger that takes touch events: only a
  // non-passive touchmove can take a vertical drag over from the browser
  // (pointer events get cancelled). A mouse drags the title bar.
  let drag = null;
  const follow = (dy) => (dialog.style.transform = dy ? `translateY(${dy}px)` : '');
  const release = () => {
    const { dy, v } = drag;
    drag = null;
    if (dy > 110 || (dy > 30 && v > 0.6)) return props.onClose();
    if (dy && !reducedMotion()) {
      dialog.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], {
        duration: 300,
        easing: 'cubic-bezier(0.32, 0.72, 0, 1)',
      });
    }
    follow(0);
  };
  /** Something between the finger and the sheet scrolls by itself, or is scrolled down. */
  const scrollsFirst = (el) => {
    for (; el && el !== dialog; el = el.parentElement) {
      if (el.matches('textarea, input[type=range], [role=listbox]')) return true;
      if (el.scrollTop > 0 && el.scrollHeight > el.clientHeight) return true;
    }
    return dialog.scrollTop > 0;
  };
  const onTouchStart = (e) => {
    const t = e.touches[0];
    drag =
      e.touches.length === 1 && !props.locked && e.target !== dialog // the dialog itself: its backdrop
        ? { x: t.clientX, y: t.clientY, bar: !!e.target.closest('[data-sheet-bar]'), target: e.target, active: false }
        : null;
  };
  const onTouchMove = (e) => {
    if (!drag) return;
    const t = e.touches[0];
    if (!drag.active) {
      const dx = t.clientX - drag.x;
      const dy = t.clientY - drag.y;
      if (Math.hypot(dx, dy) < 10) return;
      if (!(dy > Math.abs(dx) * 1.2) || (!drag.bar && scrollsFirst(drag.target))) {
        drag = null; // a scroll, or a sideways swipe: not ours
        return;
      }
      Object.assign(drag, { active: true, y: t.clientY, lastY: t.clientY, lastT: e.timeStamp, v: 0, dy: 0 });
    }
    e.preventDefault();
    drag.dy = Math.max(0, t.clientY - drag.y);
    drag.v = (t.clientY - drag.lastY) / Math.max(1, e.timeStamp - drag.lastT);
    drag.lastY = t.clientY;
    drag.lastT = e.timeStamp;
    follow(drag.dy);
  };
  const onTouchEnd = () => {
    if (drag?.active) release();
    else drag = null;
  };
  const onPointerDown = (e) => {
    if (e.pointerType === 'touch' || props.locked || e.button > 0 || e.target.closest('button')) return;
    drag = { y: e.clientY, t: e.timeStamp, dy: 0, v: 0 };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e) => {
    if (!drag || e.pointerType === 'touch') return;
    drag.dy = Math.max(0, e.clientY - drag.y);
    drag.v = drag.dy / Math.max(1, e.timeStamp - drag.t);
    follow(drag.dy);
  };
  const onPointerUp = (e) => {
    if (drag && e.pointerType !== 'touch') release();
  };
  const listen = (el) => {
    dialog = el;
    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd);
    el.addEventListener('touchcancel', onTouchEnd);
  };

  return (
    <dialog
      ref={listen}
      class="sheet"
      aria-label={props.title}
      // Only user dismissals (Esc) should report back; a programmatic close
      // (open -> false) must not clobber state, e.g. when switching sheets.
      onClose={() => props.open && props.onClose()}
      // While `locked` (waiting on the server) Esc and the backdrop don't dismiss it.
      onCancel={(e) => props.locked && e.preventDefault()}
      onClick={(e) => e.target === dialog && !props.locked && props.onClose()}
    >
      <div
        class="sticky top-0 z-10 touch-none bg-bg px-4 pt-1.5 pb-2"
        data-sheet-bar
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <div class="grabber" />
        <div class="mt-2 flex items-center gap-2">
          {/* Focus starts here (showModal focuses autofocus): not on the close button, which would show a focus ring. */}
          <h2
            class="t-headline min-w-0 flex-1 truncate pl-1 text-[19px] font-bold outline-none"
            tabindex="-1"
            autofocus
          >
            {props.title}
          </h2>
          <button
            type="button"
            class="btn btn-round"
            aria-label="Close"
            disabled={props.locked}
            onClick={() => props.onClose()}
          >
            <X size={16} strokeWidth={3} />
          </button>
        </div>
      </div>
      {/* The sheet floats above the home indicator (index.css), so no safe-area padding of its own. */}
      <div class="px-4 pt-1 pb-5">{props.children}</div>
    </dialog>
  );
}

/**
 * Confirm or cancel, like an iOS action sheet. When onConfirm returns a promise
 * (it waits on the server), the sheet stays up with a spinner on the button
 * until it settles.
 */
export function ConfirmSheet(props) {
  const [busy, setBusy] = createSignal(false);
  async function confirm() {
    // Confirm first: the handler may need the state that opened the sheet,
    // which closing it can clear.
    const pending = props.onConfirm();
    if (pending?.then) {
      setBusy(true);
      try {
        await pending;
      } finally {
        setBusy(false);
      }
    }
    props.onClose();
  }
  return (
    <Sheet open={props.open} onClose={props.onClose} title={props.title} locked={busy()}>
      <Show when={props.children}>
        <p class="t-sub mb-4 px-1 text-label-2">{props.children}</p>
      </Show>
      <div class="grid gap-2">
        <button
          type="button"
          class={`btn btn-lg btn-block ${props.danger ? 'bg-card text-bad [--busy-fg:var(--bad)]' : 'btn-primary'}`}
          aria-busy={busy()}
          onClick={confirm}
        >
          {props.confirmLabel ?? 'Confirm'}
        </button>
        <button type="button" class="btn btn-lg btn-block bg-card" disabled={busy()} onClick={() => props.onClose()}>
          Cancel
        </button>
      </div>
    </Sheet>
  );
}

const TOAST_STYLE = {
  success: { icon: Check, tone: 'bg-ok' },
  error: { icon: TriangleAlert, tone: 'bg-bad' },
  info: { icon: Info, tone: 'bg-label-2' },
  pr: { icon: Trophy, tone: 'bg-accent' },
};

/**
 * Banners at the top of the screen. They never take a tap: whatever is under
 * one (a back button, Finish) still works, and they leave on their own.
 *
 * The stack is a popover so it renders in the top layer, above an open sheet
 * (<dialog>) too. Where popovers aren't supported it's a plain fixed element.
 */
export function Toaster() {
  let stack;
  let shown = 0;
  createEffect(() => {
    const count = toasts().length;
    const added = count > shown;
    shown = count;
    if (!stack?.showPopover) return;
    const open = stack.matches(':popover-open');
    if (!count) {
      if (open) stack.hidePopover();
    } else if (!open) {
      stack.showPopover();
    } else if (added && document.querySelector('dialog[open]')) {
      // A sheet opened after the stack was shown sits above it: move to the top.
      stack.hidePopover();
      stack.showPopover();
    }
  });
  return (
    <div
      ref={stack}
      popover="manual"
      class="pointer-events-none fixed inset-x-0 top-0 bottom-auto z-[60] mx-auto my-0 flex h-auto w-full max-w-sm flex-col items-center gap-2 overflow-visible border-0 bg-transparent px-4 text-label"
      style={{ 'padding-top': 'calc(env(safe-area-inset-top) + 0.5rem)' }}
      aria-live="polite"
    >
      <For each={toasts()}>
        {(t) => {
          const style = TOAST_STYLE[t.kind] ?? TOAST_STYLE.info;
          return (
            <div
              class="toast flex max-w-full items-center gap-2.5 rounded-full bg-elevated py-2 pr-4 pl-2 shadow-[0_8px_30px_rgb(0_0_0/0.16)] ring-[0.5px] ring-black/5"
              classList={{ 'toast-leaving': t.leaving() }}
            >
              <span
                class={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-white ${style.tone}`}
                aria-hidden="true"
              >
                <Dynamic component={style.icon} size={15} strokeWidth={3} />
              </span>
              <p class="t-sub min-w-0 font-semibold">{t.message}</p>
              <Show when={t.action}>
                <button
                  type="button"
                  class="pointer-events-auto -my-2 -mr-2 ml-1 h-11 shrink-0 px-2 text-[15px] font-semibold text-accent active:opacity-50"
                  onClick={() => t.action.run()}
                >
                  {t.action.label}
                </button>
              </Show>
            </div>
          );
        }}
      </For>
    </div>
  );
}
