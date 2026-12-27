import { test } from 'node:test';
import assert from 'node:assert/strict';
import { moodRun, ordinal, habitShortName, dayWords } from '../js/day-model.js';
import { HABITS } from '../js/questions.js';

test('moodRun counts same-mood days in a row, ending on the day', () => {
  const entries = {
    '2026-03-01': { mood: 4 },
    '2026-03-02': { mood: 5 },
    '2026-03-03': { mood: 5 },
    '2026-03-04': { mood: 5 },
    '2026-03-05': { mood: 2 },
  };
  assert.equal(moodRun(entries, '2026-03-04'), 3);
  assert.equal(moodRun(entries, '2026-03-02'), 1);
  assert.equal(moodRun(entries, '2026-03-05'), 1);
});

test('moodRun stops at a gap or a day without mood, and crosses months', () => {
  const entries = {
    '2026-01-30': { mood: 3 },
    '2026-01-31': { mood: 3 },
    '2026-02-01': { mood: 3 },
    '2026-02-03': { mood: 3 },
    '2026-02-04': { water: true },
  };
  assert.equal(moodRun(entries, '2026-02-01'), 3);
  assert.equal(moodRun(entries, '2026-02-03'), 1); // 2026-02-02 missing
  assert.equal(moodRun(entries, '2026-02-04'), 0);
  assert.equal(moodRun(entries, '2026-02-10'), 0);
});

test('ordinal suffixes', () => {
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 111].map(ordinal),
    ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd', '101st', '111th']);
});

test('every habit has a short name that fits under its icon', () => {
  for (const q of HABITS) {
    const name = habitShortName(q);
    assert.ok(name.length > 0 && name.length <= 11, `${q.id}: "${name}"`);
  }
});

test('day words: saved, today, missed', () => {
  assert.equal(dayWords({ hasEntry: true, isToday: false }).action, 'edit this day');
  assert.equal(dayWords({ hasEntry: true, isToday: false }).headline, undefined);
  assert.equal(dayWords({ hasEntry: false, isToday: true }).action, 'check in →');
  assert.equal(dayWords({ hasEntry: false, isToday: false }).headline, 'no check-in.');
});
