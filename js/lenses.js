// A lens decides what the year grid's colors mean. Each lens gives:
//   color(answers)    -> a CSS color, or null when that day has no answer for it
//   describe(answers) -> short text for the tooltip / screen readers
//   legend            -> [{ color, label }]

import { QUESTIONS, HABITS, scoreDay } from './questions.js';

const SCALE = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)', 'var(--s5)'];
const byId = Object.fromEntries(QUESTIONS.map((q) => [q.id, q]));

function scaleLens(id, label) {
  const q = byId[id];
  return {
    id,
    label,
    color: (a) => (typeof a[id] === 'number' ? SCALE[a[id] - 1] ?? null : null),
    describe: (a) => {
      const opt = q.options.find((o) => o.value === a[id]);
      return opt ? `${label}: ${opt.label}` : `${label}: not answered`;
    },
    legend: q.options.map((o, i) => ({ color: SCALE[i], label: o.label })),
  };
}

const SLEEP_BUCKETS = [
  { max: 5, color: 'var(--s1)', label: 'Under 5h' },
  { max: 6, color: 'var(--s2)', label: '5–6h' },
  { max: 7, color: 'var(--s3)', label: '6–7h' },
  { max: 9.001, color: 'var(--s5)', label: '7–9h' },
  { max: Infinity, color: 'var(--over)', label: 'Over 9h' },
];

const sleepLens = {
  id: 'sleep',
  label: 'Sleep',
  color: (a) => {
    if (typeof a.sleepHours !== 'number') return null;
    return SLEEP_BUCKETS.find((b) => a.sleepHours < b.max).color;
  },
  describe: (a) => (typeof a.sleepHours === 'number' ? `Sleep: ${a.sleepHours}h` : 'Sleep: not answered'),
  legend: SLEEP_BUCKETS.map(({ color, label }) => ({ color, label })),
};

const scoreLens = {
  id: 'score',
  label: 'Day score',
  color: (a) => {
    const s = scoreDay(a);
    return s === null ? null : SCALE[Math.min(4, Math.floor(s * 5))];
  },
  describe: (a) => {
    const s = scoreDay(a);
    return s === null ? 'Day score: not enough answers' : `Day score: ${Math.round(s * 100)}/100`;
  },
  legend: [
    { color: SCALE[0], label: 'Rough' },
    { color: SCALE[1], label: '' },
    { color: SCALE[2], label: '' },
    { color: SCALE[3], label: '' },
    { color: SCALE[4], label: 'Great' },
  ],
};

const habitLenses = HABITS.map((q) => ({
  id: `habit:${q.id}`,
  label: q.habit,
  group: 'Habits',
  color: (a) => (a[q.id] === true ? 'var(--yes)' : a[q.id] === false ? 'var(--no)' : null),
  describe: (a) => `${q.habit}: ${a[q.id] === true ? 'yes' : a[q.id] === false ? 'no' : 'not answered'}`,
  legend: [
    { color: 'var(--yes)', label: 'Yes' },
    { color: 'var(--no)', label: 'No' },
  ],
}));

export const LENSES = [
  scaleLens('mood', 'Mood'),
  scoreLens,
  scaleLens('energy', 'Energy'),
  sleepLens,
  ...habitLenses,
];

export const lensById = (id) => LENSES.find((l) => l.id === id) ?? LENSES[0];
