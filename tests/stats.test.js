import { test } from 'node:test';
import assert from 'node:assert/strict';
import { streak, habitTest, checkinTest } from '../js/stats.js';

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
