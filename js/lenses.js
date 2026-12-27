// A lens decides what the year grid's colors mean. Each lens gives:
//   look(answers)     -> { kind: 'fill', color } | { kind: 'ring' } | null (not answered)
//   describe(answers) -> short text for the tooltip / screen readers
//   legend            -> [{ color, label }] or [{ ring: true, label }]
//   dot               -> the lens's signature color, for its switcher chip
//
// Colors are CSS variables from styles.css, so they follow the theme:
//   --m1..5  mood, as inner weather (stormy indigo .. sunny yellow)
//   --e1..5  energy, a dim-to-bright amber battery
//   --z1..5  sleep, night sky: more rest, more light
//   --h-<id> one color per habit (water is aqua, exercise is coral, ...)

import { QUESTIONS, HABITS, scoreDay } from './questions.js';

const byId = Object.fromEntries(QUESTIONS.map((q) => [q.id, q]));
const fill = (color) => ({ kind: 'fill', color });
const RING = { kind: 'ring' };
const ramp = (prefix) => [1, 2, 3, 4, 5].map((i) => `var(--${prefix}${i})`);

function scaleLens(id, label, prefix) {
  const q = byId[id];
  const colors = ramp(prefix);
  const option = (a) => q.options.find((o) => o.value === a[id]);
  return {
    id,
    label,
    dot: colors[3],
    look: (a) => (option(a) ? fill(colors[a[id] - 1]) : null),
    describe: (a) => `${label}: ${option(a)?.label ?? 'not answered'}`,
    legend: q.options.map((o, i) => ({ color: colors[i], label: o.label })),
  };
}

const SLEEP_COLORS = ramp('z');
const SLEEP_BUCKETS = [
  { below: 5, label: 'under 5h' },
  { below: 6, label: '5–6h' },
  { below: 7, label: '6–7h' },
  { below: 9.001, label: '7–9h' },
  { below: Infinity, label: 'over 9h' },
];

const sleepLens = {
  id: 'sleep',
  label: 'Sleep',
  dot: SLEEP_COLORS[3],
  look: (a) => {
    if (typeof a.sleepHours !== 'number') return null;
    return fill(SLEEP_COLORS[SLEEP_BUCKETS.findIndex((b) => a.sleepHours < b.below)]);
  },
  describe: (a) => (typeof a.sleepHours === 'number' ? `Sleep: ${a.sleepHours}h` : 'Sleep: not answered'),
  legend: SLEEP_BUCKETS.map((b, i) => ({ color: SLEEP_COLORS[i], label: b.label })),
};

const MOOD_COLORS = ramp('m');
const scoreLens = {
  id: 'score',
  label: 'Day score',
  dot: MOOD_COLORS[4],
  look: (a) => {
    const s = scoreDay(a);
    return s === null ? null : fill(MOOD_COLORS[Math.min(4, Math.floor(s * 5))]);
  },
  describe: (a) => {
    const s = scoreDay(a);
    return s === null ? 'Day score: not enough answers' : `Day score: ${Math.round(s * 100)}/100`;
  },
  legend: MOOD_COLORS.map((color, i) => ({ color, label: ['rough', '', '', '', 'great'][i] })),
};

const habitLenses = HABITS.map((q) => {
  const color = `var(--h-${q.id})`;
  return {
    id: `habit:${q.id}`,
    label: q.habit,
    group: 'Habits',
    habitId: q.id,
    dot: color,
    look: (a) => (a[q.id] === true ? fill(color) : a[q.id] === false ? RING : null),
    describe: (a) => `${q.habit}: ${a[q.id] === true ? 'yes' : a[q.id] === false ? 'no' : 'not answered'}`,
    legend: [{ color, label: 'yes' }, { ring: true, label: 'no' }],
  };
});

export const LENSES = [
  scaleLens('mood', 'Mood', 'm'),
  scoreLens,
  scaleLens('energy', 'Energy', 'e'),
  sleepLens,
  ...habitLenses,
];

export const lensById = (id) => LENSES.find((l) => l.id === id) ?? LENSES[0];

/* ---------- legend ---------- */

/** Day counts per look: keyed by fill color, or by kind ('ring', 'logged', 'empty', 'future'). */
export function countLooks(looks) {
  const counts = new Map();
  for (const look of looks) {
    const key = look.kind === 'fill' ? look.color : look.kind;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

/**
 * The legend for a lens: its own colors, then the shared states, each with how
 * many days it covers. "not answered" only shows up when some days are.
 * Returns [{ kind: 'fill' | 'ring' | 'logged' | 'empty' | 'future', color?, label, count? }].
 */
export function legendRows(lens, counts) {
  const rows = lens.legend.map(({ color, label, ring }) => (ring
    ? { kind: 'ring', label, count: counts.get('ring') ?? 0 }
    : { kind: 'fill', color, label, count: counts.get(color) ?? 0 }));
  const logged = counts.get('logged') ?? 0;
  if (logged) rows.push({ kind: 'logged', color: 'var(--logged)', label: 'not answered', count: logged });
  const empty = counts.get('empty') ?? 0;
  const before = counts.get('before') ?? 0;
  // missed days only count once you've started; earlier days are "before you started"
  if (empty || !before) rows.push({ kind: 'empty', color: 'var(--empty)', label: 'no check-in', count: empty });
  if (before) rows.push({ kind: 'before', label: 'before you started', count: before });
  if (counts.get('future')) rows.push({ kind: 'future', label: 'not yet' });
  return rows;
}
