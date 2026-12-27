import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  dayDots, dayLine, milestone, saveWords, missedDay, monthEcho, BEST_FROM,
} from '../js/feedback.js';
import { addDays } from '../js/dates.js';

const TODAY = '2026-12-27';
const FULL = { mood: 5, energy: 4, wokeOnTime: true, sleepHours: 7.5, water: true, exercise: true, meals: true, screen: false, connect: true, note: 'hi' };

// n days of check-ins ending at `end`, each with `answers`
function days(n, end, answers = { mood: 4 }) {
  const out = {};
  for (let i = 0; i < n; i++) out[addDays(end, -i)] = { ...answers };
  return out;
}

test('day dots follow the check-in order, with rings for "no", and skip the note', () => {
  const dots = dayDots(FULL);
  assert.equal(dots.length, 9);
  assert.equal(dots[0], 'var(--m5)'); // mood first
  assert.equal(dots.filter((d) => d === null).length, 1); // screen: no
  assert.deepEqual(dayDots({ mood: 2 }), ['var(--m2)']);
  assert.deepEqual(dayDots({}), []);
});

test('the day line says only what was answered', () => {
  assert.equal(dayLine(FULL), 'sunny, 7.5h of sleep, 5 of 6 habits');
  assert.equal(dayLine({ mood: 1 }), 'stormy');
  assert.equal(dayLine({ water: false }), '0 of 6 habits');
  assert.equal(dayLine({}), '');
});

test('the 7th check-in is a milestone, but editing it again is not', () => {
  const before = days(6, addDays(TODAY, -1));
  const after = { ...before, [TODAY]: { mood: 4 } };
  assert.match(milestone(before, after, TODAY).text, /^seven check-ins/);
  assert.equal(milestone(after, { ...after, [TODAY]: { mood: 5 } }, TODAY), null);
  assert.equal(milestone(days(7, addDays(TODAY, -1)), days(8, TODAY), TODAY), null);
});

test('a new habit best is said once, when it passes the old record', () => {
  const water = { water: true };
  // an old run of 6, then 6 days running up to yesterday: today makes 7, a new best
  const old = days(6, '2026-11-10', water);
  const recent = days(6, addDays(TODAY, -1), water);
  const before = { ...old, ...recent, ...days(20, '2026-10-01') };
  const after = { ...before, [TODAY]: water };
  const mark = milestone(before, after, TODAY);
  assert.equal(mark.text, 'water, 7 days in a row. your longest yet.');
  assert.equal(mark.color, 'var(--h-water)');
  // matching the old best isn't a new best
  assert.equal(milestone({ ...old, ...days(5, addDays(TODAY, -1), water) }, before, TODAY), null);
  // the day after, the run is longer still, but that's not news
  const tomorrow = addDays(TODAY, 1);
  assert.equal(milestone(after, { ...after, [tomorrow]: water }, tomorrow), null);
  // a first run says it once, at BEST_FROM days
  const first = days(BEST_FROM - 1, addDays(TODAY, -1), water);
  assert.equal(milestone(first, { ...first, [TODAY]: water }, TODAY).text, `water, ${BEST_FROM} days in a row. your longest yet.`);
  const longer = days(BEST_FROM, addDays(TODAY, -1), water);
  assert.equal(milestone(longer, { ...longer, [TODAY]: water }, TODAY), null);
  // filling a missed day that joins two runs into a new best counts
  const split = { ...days(4, '2026-12-10', water), ...days(4, '2026-12-15', water), ...days(6, '2026-11-10', water) };
  assert.equal(milestone(split, { ...split, '2026-12-11': water }, '2026-12-11').text, 'water, 9 days in a row. your longest yet.');
});

test('save words: the day for today, the date for other days, the milestone when there is one', () => {
  const before = days(20, addDays(TODAY, -1), { mood: 3 });
  const today = saveWords({ before, after: { ...before, [TODAY]: FULL }, date: TODAY, today: TODAY, shortDate: 'dec 27' });
  assert.equal(today.text, 'saved. sunny, 7.5h of sleep, 5 of 6 habits.');
  assert.equal(today.dots.length, 9);
  assert.equal(today.ring, undefined);

  const gap = { ...before };
  delete gap['2026-12-20'];
  const past = saveWords({ before: gap, after: before, date: '2026-12-20', today: TODAY, shortDate: 'dec 20' });
  assert.equal(past.text, 'saved dec 20.');

  const sixth = days(6, addDays(TODAY, -1));
  const seventh = saveWords({ before: sixth, after: { ...sixth, [TODAY]: { mood: 4 } }, date: TODAY, today: TODAY, shortDate: 'dec 27' });
  assert.match(seventh.text, /^seven/);
  assert.equal(seventh.ring, 'var(--accent)');

  const noAnswers = saveWords({ before, after: { ...before, [TODAY]: { note: 'x' } }, date: TODAY, today: TODAY, shortDate: 'dec 27' });
  assert.equal(noAnswers.text, 'saved. see you tomorrow.');
});

test('yesterday is offered only if it is empty, you had started, and you did not skip it', () => {
  const yesterday = addDays(TODAY, -1);
  assert.equal(missedDay(days(3, addDays(TODAY, -2)), TODAY), yesterday);
  assert.equal(missedDay(days(3, yesterday), TODAY), null); // filled
  assert.equal(missedDay({ [TODAY]: { mood: 3 } }, TODAY), null); // started today
  assert.equal(missedDay({}, TODAY), null);
  assert.equal(missedDay(days(3, addDays(TODAY, -2)), TODAY, yesterday), null); // skipped
  assert.equal(missedDay(days(3, addDays(TODAY, -2)), TODAY, addDays(TODAY, -2)), yesterday); // an older skip
});

test('the month look-back: once per month, only with enough to say', () => {
  const nov = {};
  for (let d = 1; d <= 30; d++) nov[`2026-11-${String(d).padStart(2, '0')}`] = { mood: d <= 18 ? 4 : 2 };
  const echo = monthEcho(nov, '2026-12-01', undefined);
  assert.equal(echo.headline, 'november, in dots.');
  assert.ok(echo.headline.includes(echo.accent));
  assert.equal(echo.sub, 'mostly blooming days. 30 of 30 checked in.');
  assert.deepEqual([echo.key, echo.year, echo.month], ['2026-12', 2026, 10]);
  assert.equal(monthEcho(nov, '2026-12-01', '2026-12'), null); // already shown
  assert.equal(monthEcho(days(4, '2026-11-30'), '2026-12-05'), null); // too few
  // january looks back at last year's december; no mood answers, no mood words
  const dec = days(10, '2026-12-31', { water: true });
  const jan = monthEcho(dec, '2027-01-02', '2026-12');
  assert.deepEqual([jan.year, jan.month, jan.sub], [2026, 11, '10 of 31 checked in.']);
});
