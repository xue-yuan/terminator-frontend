// Someone's initials in a colour of their own, as Community shows the players.

import { For } from 'solid-js';

const initials = (name) =>
  (name ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('') || '?';

// Avatar colours (iOS system colours), the same for someone every time.
const COLORS = ['#ff9500', '#34c759', '#5856d6', '#ff2d55', '#007aff', '#af52de', '#30b0c7', '#a2845e'];

/** Someone's initials in their colour; yours in the accent, as on the You tab. */
export default function Avatar(props) {
  return (
    <span
      class="flex shrink-0 items-center justify-center rounded-full font-semibold text-white"
      classList={{ 'bg-gradient-to-br from-accent to-accent-2 !text-on-accent': !!props.you }}
      style={{
        background: props.you ? undefined : COLORS[props.id % COLORS.length],
        width: `${props.size ?? 44}px`,
        height: `${props.size ?? 44}px`,
        'font-size': `${Math.round((props.size ?? 44) * 0.38)}px`,
      }}
      aria-hidden="true"
    >
      {initials(props.name)}
    </span>
  );
}

/** Up to `max` faces overlapping, ringed in the card colour. people: [{ id, name, you }]. */
export function AvatarStack(props) {
  return (
    <span class="flex -space-x-2">
      <For each={props.people.slice(0, props.max ?? 8)}>
        {(p) => (
          <span class="rounded-full ring-2 ring-[var(--card)]">
            <Avatar id={p.id} name={p.name} you={p.you} size={props.size ?? 28} />
          </span>
        )}
      </For>
    </span>
  );
}
