// The words and colors of the check-in, kept free of the DOM so they can be tested.

import { lensById } from './lenses.js';

// Short replies shown after each answer: calm, a little playful, never preachy.
const SAY = {
  mood: {
    1: 'rough one. thanks for checking in anyway.',
    2: 'heavy day. noted, gently.',
    3: 'somewhere in between. that counts.',
    4: "nice. something's growing.",
    5: 'a bright one. keep it.',
  },
  energy: { 1: 'running on empty.', 2: 'low battery.', 3: 'steady.', 4: 'good charge.', 5: 'fully charged.' },
  wokeOnTime: { true: 'early bird.', false: 'slow start. it happens.' },
  water: { true: 'hydrated.', false: 'a glass tomorrow?' },
  exercise: { true: 'moved your body.', false: 'rest days are days too.' },
  meals: { true: 'fed and fueled.', false: 'something kind to eat tomorrow.' },
  screen: { true: 'your eyes say thanks.', false: 'screens won today.' },
  connect: { true: 'connection made.', false: 'maybe reach out tomorrow.' },
};

/** Words for a night's sleep; the buckets match the sleep lens colors. */
export function sleepWord(hours) {
  if (hours < 5) return 'barely slept';
  if (hours < 6) return 'short night';
  if (hours < 7) return 'almost there';
  if (hours <= 9) return 'solid sleep';
  return 'long rest';
}

/** The color an answer paints with, or null when it shows as a ring ("no"). */
export function answerColor(q, value) {
  if (value === undefined || value === null) return null;
  if (q.type === 'scale') return `var(--${q.id === 'energy' ? 'e' : 'm'}${value})`;
  if (q.type === 'yesno') return value ? `var(--h-${q.id})` : null;
  if (q.id === 'sleepHours') return lensById('sleep').look({ sleepHours: value })?.color ?? null;
  return 'var(--accent)';
}

export function answerLabel(q, value) {
  if (q.type === 'scale') return q.options.find((o) => o.value === value)?.label ?? '';
  if (q.type === 'yesno') return value ? 'yes' : 'no';
  if (q.type === 'number') return `${value}h`;
  return String(value);
}

/** The line shown at the top of the next screen: { label, text, color } or null. */
export function reply(q, value) {
  if (value === undefined || value === null || q.type === 'text') return null;
  const text = q.id === 'sleepHours' ? `${sleepWord(value)}.` : SAY[q.id]?.[String(value)];
  if (!text) return null;
  return { label: answerLabel(q, value), text, color: answerColor(q, value) ?? 'var(--muted)' };
}

/** The habit card's streak words. When a streak has ended, name the last run (3+ days) instead of the loss. */
export function streakLine(days, lastRun = 0) {
  if (days) return `${days}-day streak${days >= 3 ? ' · keep it going' : ''}`;
  if (lastRun >= 3) return `${lastRun} days last run · go again`;
  return 'start a new streak';
}

/** Keeps a sleep value inside the slider's range and on a half-hour step. */
export function clampSleep(hours, min = 3, max = 12) {
  return Math.min(max, Math.max(min, Math.round(hours * 2) / 2));
}

/* ---------- swiping habit cards ---------- */

// Past `distance` a swipe counts, and the card shows it (stamp at full, orb lit).
// A quick flick counts sooner, as long as it moved a little and kept its direction.
export const SWIPE = { distance: 80, flickMin: 30, flickSpeed: 0.45 }; // px, px, px per ms

/** How far along a swipe is, from -1 (counts as no) to 1 (counts as yes). */
export function swipeProgress(dx, distance = SWIPE.distance) {
  return Math.max(-1, Math.min(1, dx / distance));
}

/** What letting go means: true (yes), false (no) or null (spring back). vx is in px per ms. */
export function swipeResult(dx, vx = 0, rules = SWIPE) {
  if (Math.abs(dx) >= rules.distance) return dx > 0;
  const flick = Math.abs(dx) >= rules.flickMin
    && Math.abs(vx) >= rules.flickSpeed
    && Math.sign(vx) === Math.sign(dx);
  return flick ? dx > 0 : null;
}
