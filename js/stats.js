import { addDays } from './dates.js';

/**
 * Streaks for a test over the day records.
 * test(answers) returns true (counts), false (breaks the streak) or null (not answered).
 * The current streak may end yesterday if today isn't answered yet, so opening the
 * app in the morning doesn't show a broken streak.
 */
export function streak(entries, test, today) {
  let key = today;
  if (!entries[key] || test(entries[key]) === null) key = addDays(key, -1);
  let current = 0;
  while (entries[key] && test(entries[key]) === true) {
    current++;
    key = addDays(key, -1);
  }

  let best = 0;
  let run = 0;
  let prev = null;
  for (const date of Object.keys(entries).sort()) {
    if (test(entries[date]) === true) {
      run = prev && addDays(prev, 1) === date ? run + 1 : 1;
      prev = date;
      best = Math.max(best, run);
    } else {
      run = 0;
      prev = null;
    }
  }
  return { current, best };
}

export const habitTest = (id) => (a) => (a[id] === true ? true : a[id] === false ? false : null);
export const checkinTest = () => true;
