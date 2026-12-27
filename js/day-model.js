// Words for the day view, kept free of the DOM so they can be tested.

import { addDays } from './dates.js';

/** How many days in a row, ending on `key`, had the same mood as `key`. 0 if no mood. */
export function moodRun(entries, key) {
  const mood = entries[key]?.mood;
  if (!mood) return 0;
  let n = 0;
  for (let d = key; entries[d]?.mood === mood; d = addDays(d, -1)) n++;
  return n;
}

/** 1st, 2nd, 3rd, 4th, 11th, 12th, 13th, 21st ... */
export function ordinal(n) {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${{ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] ?? 'th'}`;
}

/** Short habit names that fit under a small icon. */
const SHORT = { wokeOnTime: 'woke', meals: 'meals' };
export const habitShortName = (q) => SHORT[q.id] ?? q.habit.toLowerCase();

/** The day view's headline and main button for a day. */
export function dayWords({ hasEntry, isToday }) {
  if (hasEntry) return { action: 'edit this day' };
  if (isToday) {
    return { headline: "today's still open.", body: 'a minute, ten small questions.', action: 'check in →' };
  }
  return {
    headline: 'no check-in.',
    body: 'missed days happen. you can still fill this one in from memory.',
    action: 'fill it in →',
  };
}
