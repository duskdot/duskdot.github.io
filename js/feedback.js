// The small moments around saving and coming back (see design/delight.html):
// what the toast says after a save, which saves are worth marking, when to
// offer a missed yesterday, and the one-time look back at last month.
// Kept free of the DOM so it can be tested.

import { QUESTIONS, HABITS } from './questions.js';
import { answerColor, answerLabel } from './checkin-model.js';
import { habitTest } from './stats.js';
import { MONTH_NAMES, addDays, daysInMonth, toKey } from './dates.js';

const MOOD = QUESTIONS.find((q) => q.id === 'mood');

/** The day's colors in check-in order: mood, energy, sleep, then habits. null = a "no" ring. */
export function dayDots(answers) {
  return QUESTIONS
    .filter((q) => q.type !== 'text' && answers?.[q.id] !== undefined && answers[q.id] !== null)
    .map((q) => answerColor(q, answers[q.id]));
}

/** One plain line about the day: "sunny, 7.5h of sleep, 5 of 6 habits". Skips what wasn't answered. */
export function dayLine(answers) {
  const bits = [];
  if (answers.mood) bits.push(answerLabel(MOOD, answers.mood));
  if (answers.sleepHours) bits.push(`${answers.sleepHours}h of sleep`);
  const answered = HABITS.filter((q) => typeof answers[q.id] === 'boolean');
  if (answered.length) bits.push(`${answered.filter((q) => answers[q.id]).length} of ${HABITS.length} habits`);
  return bits.join(', ');
}

// Total check-ins worth a word. 7 is also when the stats open.
export const COUNT_WORDS = {
  7: 'seven check-ins. your stats are open.',
  30: "thirty check-ins. that's a month of dots.",
  100: 'a hundred check-ins.',
  365: 'a whole year of dots.',
};
export const BEST_FROM = 5; // a habit streak shorter than this isn't a "best" worth saying

// Runs of days in a row where `test` is true: [{ start, end, length }], oldest first.
function runs(entries, test) {
  const out = [];
  let run = null;
  for (const key of Object.keys(entries).sort()) {
    if (test(entries[key]) !== true) { run = null; continue; }
    if (run && addDays(run.end, 1) === key) {
      run.end = key;
      run.length++;
    } else out.push(run = { start: key, end: key, length: 1 });
  }
  return out;
}

/**
 * A habit's new best, said once: when the run through `date` first passes every
 * other run (and is at least BEST_FROM days). Extending a run that already held
 * the record, day after day, isn't news. Returns the run's length or 0.
 */
export function newBest(before, after, date, test) {
  const all = runs(after, test);
  const run = all.find((r) => r.start <= date && date <= r.end);
  if (!run || run.length < BEST_FROM) return 0;
  const others = Math.max(0, ...all.filter((r) => r !== run).map((r) => r.length));
  if (run.length <= others) return 0;
  // the pieces of this run that were already there before the save
  const piece = Math.max(0, ...runs(before, test)
    .filter((r) => r.end >= run.start && r.start <= run.end).map((r) => r.length));
  return piece <= others || piece < BEST_FROM ? run.length : 0;
}

/**
 * Whether saving `date` is worth marking: a round number of check-ins, or a
 * habit's longest run yet. Returns { text, color } or null. Only one per save:
 * the check-in count wins, then the longest new best.
 */
export function milestone(before, after, date) {
  const n = Object.keys(after).length;
  if (COUNT_WORDS[n] && n > Object.keys(before).length) return { text: COUNT_WORDS[n], color: 'var(--accent)' };
  let top = null;
  for (const q of HABITS) {
    const days = newBest(before, after, date, habitTest(q.id));
    if (days && (!top || days > top.days)) top = { q, days };
  }
  if (!top) return null;
  return { text: `${top.q.habit.toLowerCase()}, ${top.days} days in a row. your longest yet.`, color: `var(--h-${top.q.id})` };
}

/**
 * The toast after saving `date`: { text, dots, ring }. ring is the color of the
 * milestone ring around the dot, or undefined for a plain save.
 * shortDate: how the date reads in a sentence, e.g. "dec 26".
 */
export function saveWords({ before, after, date, today, shortDate }) {
  const mark = milestone(before, after, date);
  if (mark) return { text: mark.text, dots: [mark.color], ring: mark.color };
  const line = dayLine(after[date]);
  if (date !== today) return { text: `saved ${shortDate}.`, dots: dayDots(after[date]) };
  return { text: line ? `saved. ${line}.` : 'saved. see you tomorrow.', dots: dayDots(after[date]) };
}

/**
 * Yesterday's key if it's worth offering: it has no check-in, you'd started
 * before it, and you haven't said to skip it. Otherwise null.
 */
export function missedDay(entries, today, skipped) {
  const yesterday = addDays(today, -1);
  if (entries[yesterday] || skipped === yesterday) return null;
  return Object.keys(entries).some((k) => k < yesterday) ? yesterday : null;
}

/**
 * The once-a-month look back: on the first open of a new month, last month in
 * a line. null if it was already shown this month (`echoed` is "YYYY-MM") or
 * last month had too few check-ins to say anything.
 * Returns { key, year, month, headline, accent, sub }.
 */
export function monthEcho(entries, today, echoed, minDays = 5) {
  const key = today.slice(0, 7);
  if (echoed === key) return null;
  const last = addDays(`${key}-01`, -1);
  const year = Number(last.slice(0, 4));
  const month = Number(last.slice(5, 7)) - 1;
  const days = daysInMonth(year, month);
  const keys = Array.from({ length: days }, (_, i) => toKey(year, month, i + 1)).filter((k) => entries[k]);
  if (keys.length < minDays) return null;

  const counts = Array(MOOD.options.length).fill(0);
  for (const k of keys) if (entries[k].mood) counts[entries[k].mood - 1]++;
  const most = Math.max(...counts);
  const name = MONTH_NAMES[month].toLowerCase();
  const mood = most ? `mostly ${MOOD.options[counts.indexOf(most)].label} days. ` : '';
  return {
    key, year, month,
    headline: `${name}, in dots.`,
    accent: 'in dots',
    sub: `${mood}${keys.length} of ${days} checked in.`,
  };
}
