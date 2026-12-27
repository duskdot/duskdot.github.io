import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  streak, habitTest, checkinTest, daysSoFar, daysLogged, moodMix, yesRate, monthlyRates, moodPatterns, lastRun,
} from '../js/stats.js';

const water = habitTest('water');
const TODAY = '2026-12-26';

test('no entries means no streak', () => {
  assert.deepEqual(streak({}, water, TODAY), { current: 0, best: 0 });
});

test('counts consecutive yes days ending today', () => {
  const entries = {
    '2026-12-24': { water: true },
    '2026-12-25': { water: true },
    '2026-12-26': { water: true },
  };
  assert.deepEqual(streak(entries, water, TODAY), { current: 3, best: 3 });
});

test('today not checked in yet does not break the streak', () => {
  const entries = { '2026-12-24': { water: true }, '2026-12-25': { water: true } };
  assert.equal(streak(entries, water, TODAY).current, 2);
});

test('today checked in but habit unanswered does not break the streak', () => {
  const entries = {
    '2026-12-25': { water: true },
    '2026-12-26': { mood: 4 },
  };
  assert.equal(streak(entries, water, TODAY).current, 1);
});

test('answering no today resets the current streak', () => {
  const entries = {
    '2026-12-25': { water: true },
    '2026-12-26': { water: false },
  };
  assert.deepEqual(streak(entries, water, TODAY), { current: 0, best: 1 });
});

test('a missing day breaks the streak', () => {
  const entries = {
    '2026-12-23': { water: true },
    '2026-12-25': { water: true },
    '2026-12-26': { water: true },
  };
  assert.deepEqual(streak(entries, water, TODAY), { current: 2, best: 2 });
});

test('best streak is found anywhere in history, across month boundaries', () => {
  const entries = {
    '2026-11-29': { water: true },
    '2026-11-30': { water: true },
    '2026-12-01': { water: true },
    '2026-12-02': { water: true },
    '2026-12-03': { water: false },
    '2026-12-26': { water: true },
  };
  assert.deepEqual(streak(entries, water, TODAY), { current: 1, best: 4 });
});

test('check-in streak counts any logged day', () => {
  const entries = {
    '2026-12-24': { note: 'hi' },
    '2026-12-25': { mood: 2 },
    '2026-12-26': { water: false },
  };
  assert.deepEqual(streak(entries, checkinTest, TODAY), { current: 3, best: 3 });
});

/* ---------- year numbers ---------- */

test('days so far counts today, the whole of past years, and none of future ones', () => {
  assert.equal(daysSoFar(2026, '2026-01-01'), 1);
  assert.equal(daysSoFar(2026, '2026-12-26'), 360);
  assert.equal(daysSoFar(2024, '2026-12-26'), 366);
  assert.equal(daysSoFar(2027, '2026-12-26'), 0);
});

test('days logged only counts this year, up to today', () => {
  const entries = {
    '2025-12-31': { mood: 3 },
    '2026-01-01': { mood: 3 },
    '2026-01-02': { note: 'x' },
    '2026-12-30': { mood: 3 }, // somehow in the future: ignored
  };
  assert.deepEqual(daysLogged(entries, 2026, '2026-01-04'), { logged: 2, total: 4, share: 0.5 });
  assert.equal(daysLogged({}, 2027, '2026-12-26').share, null);
});

test('mood mix counts each mood and finds the most common one', () => {
  const entries = {
    '2026-03-01': { mood: 2 },
    '2026-03-02': { mood: 4 },
    '2026-03-03': { mood: 4 },
    '2026-03-04': { water: true },
    '2025-03-04': { mood: 1 },
  };
  assert.deepEqual(moodMix(entries, 2026), { counts: [0, 1, 0, 2, 0], top: 3 });
  assert.deepEqual(moodMix({}, 2026), { counts: [0, 0, 0, 0, 0], top: null });
});

test('yes rate ignores days the habit was not answered', () => {
  const entries = {
    '2026-05-01': { water: true },
    '2026-05-02': { water: false },
    '2026-05-03': { water: true },
    '2026-05-04': { mood: 3 },
  };
  assert.equal(yesRate(entries, 2026, 'water'), 2 / 3);
  assert.equal(yesRate(entries, 2026, 'exercise'), null);
});

test('monthly rates give one value per month, null where nothing was answered', () => {
  const entries = {
    '2026-01-10': { water: true },
    '2026-01-11': { water: false },
    '2026-12-01': { water: true },
  };
  const rates = monthlyRates(entries, 2026, 'water');
  assert.equal(rates.length, 12);
  assert.equal(rates[0], 0.5);
  assert.equal(rates[1], null);
  assert.equal(rates[11], 1);
});

test('mood patterns need enough days on both sides and a clear gap', () => {
  const entries = {};
  let day = 1;
  const add = (answers) => {
    const d = new Date(2026, 0, day++);
    entries[`2026-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`] = answers;
  };
  for (let i = 0; i < 10; i++) add({ mood: 4, water: true, exercise: true });
  for (let i = 0; i < 10; i++) add({ mood: 2, water: false, exercise: true });
  for (let i = 0; i < 9; i++) add({ mood: 3, exercise: false });

  const found = moodPatterns(entries, 2026, ['water', 'exercise', 'meals']);
  assert.equal(found.length, 1); // exercise has only 9 "no" days; meals never answered
  assert.deepEqual(found[0], { id: 'water', on: 4, off: 2, gap: 2 });
  assert.deepEqual(moodPatterns(entries, 2026, ['water'], { minDays: 11 }), []);
});

test('last run: the most recent run before a day, within the lookback', () => {
  const water = habitTest('water');
  const e = {
    '2026-12-01': { water: true }, '2026-12-02': { water: true }, '2026-12-03': { water: true },
    '2026-12-04': { water: false },
    '2026-12-10': { water: true }, '2026-12-11': { water: true },
  };
  assert.equal(lastRun(e, water, '2026-12-11'), 2);
  assert.equal(lastRun(e, water, '2026-12-09'), 3); // skips the gap back to the 3-day run
  assert.equal(lastRun(e, water, '2026-12-20', 5), 0); // too far back
  assert.equal(lastRun({}, water, '2026-12-20'), 0);
});
