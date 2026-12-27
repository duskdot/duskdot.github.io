import { test } from 'node:test';
import assert from 'node:assert/strict';
import { QUESTIONS, HABITS, scoreDay } from '../js/questions.js';

test('question ids are unique (they are the storage keys)', () => {
  const ids = QUESTIONS.map((q) => q.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('every yes/no question has a habit name', () => {
  assert.ok(HABITS.length > 0);
  for (const q of HABITS) assert.ok(q.habit, `${q.id} needs a habit name`);
});

test('scale options run 1..n in order', () => {
  for (const q of QUESTIONS.filter((x) => x.type === 'scale')) {
    assert.deepEqual(q.options.map((o) => o.value), q.options.map((_, i) => i + 1));
  }
});

test('scoreDay is null when nothing scorable was answered', () => {
  assert.equal(scoreDay({}), null);
  assert.equal(scoreDay({ note: 'just a note' }), null);
});

test('scoreDay maps best and worst answers to 1 and 0', () => {
  assert.equal(scoreDay({ mood: 5, energy: 5, water: true, sleepHours: 8 }), 1);
  assert.equal(scoreDay({ mood: 1, energy: 1, water: false, sleepHours: 3 }), 0);
});

test('scoreDay averages only the questions that were answered', () => {
  // mood 3 -> 0.5, water yes -> 1  => 0.75
  assert.equal(scoreDay({ mood: 3, water: true }), 0.75);
});

test('sleep scores full marks for 7-9h, half for 6 or 10h, zero otherwise', () => {
  const sleep = (h) => scoreDay({ sleepHours: h });
  assert.equal(sleep(7), 1);
  assert.equal(sleep(9), 1);
  assert.equal(sleep(6), 0.5);
  assert.equal(sleep(10), 0.5);
  assert.equal(sleep(5.5), 0);
  assert.equal(sleep(11), 0);
});
