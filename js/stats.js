import { addDays, parseKey } from './dates.js';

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

/**
 * The length of the most recent run that ended on or before `from`, looking
 * back at most `lookback` days for it. 0 if there isn't one. Used when a streak
 * has ended, to name the run you had instead of the loss.
 */
export function lastRun(entries, test, from, lookback = 30) {
  let key = from;
  for (let i = 0; i < lookback && !(entries[key] && test(entries[key]) === true); i++) key = addDays(key, -1);
  let run = 0;
  while (entries[key] && test(entries[key]) === true) {
    run++;
    key = addDays(key, -1);
  }
  return run;
}

export const habitTest = (id) => (a) => (a[id] === true ? true : a[id] === false ? false : null);
export const checkinTest = () => true;

/* ---------- year numbers for the stats section ---------- */

const inYear = (entries, year) => Object.keys(entries).filter((k) => k.startsWith(`${year}-`));
const dayIndex = (key) => Math.round(parseKey(key) / 864e5);

/** Days of `year` up to and including today (the whole year if it's past, 0 if it's ahead). */
export function daysSoFar(year, today) {
  const last = year < Number(today.slice(0, 4)) ? `${year}-12-31` : today;
  if (last.slice(0, 4) !== String(year)) return 0;
  return dayIndex(last) - dayIndex(`${year}-01-01`) + 1;
}

/** How many days of `year` have a check-in, out of the days so far. */
export function daysLogged(entries, year, today) {
  const total = daysSoFar(year, today);
  const logged = inYear(entries, year).filter((k) => k <= today).length;
  return { logged, total, share: total ? logged / total : null };
}

/** Count of days per mood (index 0 = mood 1). `top` is the most common mood index, or null. */
export function moodMix(entries, year, moods = 5) {
  const counts = Array(moods).fill(0);
  for (const k of inYear(entries, year)) {
    const m = entries[k].mood;
    if (Number.isInteger(m) && m >= 1 && m <= moods) counts[m - 1]++;
  }
  const most = Math.max(...counts);
  return { counts, top: most ? counts.indexOf(most) : null };
}

/** Share of "yes" among answered days for a habit, over the year (null if never answered). */
export function yesRate(entries, year, id) {
  let yes = 0;
  let answered = 0;
  for (const k of inYear(entries, year)) {
    const v = entries[k][id];
    if (typeof v !== 'boolean') continue;
    answered++;
    if (v) yes++;
  }
  return answered ? yes / answered : null;
}

/** The same share, month by month: 12 values, null for months with no answers. */
export function monthlyRates(entries, year, id) {
  const yes = Array(12).fill(0);
  const answered = Array(12).fill(0);
  for (const k of inYear(entries, year)) {
    const v = entries[k][id];
    if (typeof v !== 'boolean') continue;
    const m = Number(k.slice(5, 7)) - 1;
    answered[m]++;
    if (v) yes[m]++;
  }
  return answered.map((n, m) => (n ? yes[m] / n : null));
}

/**
 * Habits whose yes-days had a clearly better mood than their no-days.
 * Needs `minDays` of each to say anything; returns the biggest gaps first.
 */
export function moodPatterns(entries, year, ids, { minDays = 10, minGap = 0.25, max = 2 } = {}) {
  const avg = (xs) => xs.reduce((s, x) => s + x, 0) / xs.length;
  const found = [];
  for (const id of ids) {
    const on = [];
    const off = [];
    for (const k of inYear(entries, year)) {
      const a = entries[k];
      if (!Number.isInteger(a.mood) || typeof a[id] !== 'boolean') continue;
      (a[id] ? on : off).push(a.mood);
    }
    if (on.length < minDays || off.length < minDays) continue;
    const gap = avg(on) - avg(off);
    if (gap >= minGap) found.push({ id, on: avg(on), off: avg(off), gap });
  }
  return found.sort((a, b) => b.gap - a.gap).slice(0, max);
}
