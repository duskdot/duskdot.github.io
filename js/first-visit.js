// The first visit (see design/empty-state.html): on the very first open an
// example year plays once, then the page settles on "check in first" with a
// peek at the example. Until there are a few check-ins, a headline sits above
// the grid and the stats wait.

import { addDays } from './dates.js';

export const STATS_AFTER = 7; // check-ins before the stats section has something to say

/** The intro plays once: first open, nothing logged yet, and motion is welcome. */
export function shouldPlayIntro({ count, introSeen, reducedMotion }) {
  return count === 0 && !introSeen && !reducedMotion;
}

/** Earliest day with a check-in, or null. Days before it are "before you started". */
export function firstEntryKey(entries) {
  let first = null;
  for (const key of Object.keys(entries)) if (first === null || key < first) first = key;
  return first;
}

/**
 * What the headline says. null once there's enough history to stand on its own.
 * main: show the "check in for today" button; peek: label for the example peek.
 */
export function helloWords({ count, todayDone, intro = false }) {
  if (intro) {
    return {
      headline: 'a year of check-ins looks like this.',
      sub: 'every dot is one day, colored by how it went. this one is made up.',
      skip: true,
    };
  }
  if (count === 0) {
    return {
      headline: 'your year, one dot a day.',
      accent: 'one dot',
      sub: 'answer a few quick questions and today gets a color. about a minute. it all stays in this browser.',
      main: true,
      peek: 'hold to peek at a full year',
    };
  }
  if (count >= STATS_AFTER) return null;
  const peek = 'peek at a full year';
  if (!todayDone) {
    return {
      headline: `${count} ${count === 1 ? 'dot' : 'dots'} so far.`,
      sub: "today's still open. about a minute.",
      main: true,
      peek,
    };
  }
  if (count === 1) return { headline: 'one dot down. see you tomorrow.', sub: 'come back each day and the year fills in.', peek };
  return { headline: `${count} dots so far.`, sub: 'come back tomorrow and add another.', peek };
}

/**
 * A made-up year that looks lived-in: moods drift with a grey february, a week
 * away in july, the odd missed day, and habits that come and go. Covers every
 * question so any lens has something to show. Same result every time.
 */
export function exampleYear(year, today) {
  let seed = 11;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const chance = (p) => rand() < p;
  const clamp = (v) => Math.min(5, Math.max(1, v));
  const habits = { wokeOnTime: 0.55, water: 0.75, exercise: 0.35, meals: 0.65, screen: 0.4, connect: 0.55 };
  const out = {};
  let mood = 3;
  const end = `${year}-12-31` < today ? `${year}-12-31` : addDays(today, -1);
  for (let key = `${year}-01-01`; key <= end; key = addDays(key, 1)) {
    const md = key.slice(5);
    if (md >= '07-14' && md <= '07-20') continue; // a trip: no check-ins
    if (md !== '01-01' && chance(0.06)) continue;
    const pull = md >= '02-03' && md <= '02-24' ? 2.1 : 3.5; // a grey february
    if (chance(0.35)) mood = clamp(mood + (chance(0.5 + (pull - mood) * 0.2) ? 1 : -1));
    const day = {
      mood,
      energy: clamp(mood + (chance(0.5) ? 0 : chance(0.5) ? 1 : -1)),
      sleepHours: Math.round((5.5 + mood * 0.5 + rand() * 1.5) * 2) / 2,
    };
    // better days lean toward more habits done
    for (const [id, p] of Object.entries(habits)) day[id] = chance(p + (mood - 3) * 0.08);
    out[key] = day;
  }
  return out;
}
