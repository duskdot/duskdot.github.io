import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LENSES, lensById } from '../js/lenses.js';
import { HABITS } from '../js/questions.js';

test('lens ids are unique and there is one lens per habit', () => {
  const ids = LENSES.map((l) => l.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const h of HABITS) assert.ok(ids.includes(`habit:${h.id}`));
});

test('lensById falls back to the first lens for unknown ids', () => {
  assert.equal(lensById('nope'), LENSES[0]);
  assert.equal(lensById(undefined), LENSES[0]);
  assert.equal(lensById('sleep').id, 'sleep');
});

test('every lens returns null color for a day that did not answer it', () => {
  for (const lens of LENSES) {
    assert.equal(lens.color({}), null, lens.id);
    assert.equal(typeof lens.describe({}), 'string', lens.id);
  }
});

test('mood lens maps 1..5 to the five scale colors', () => {
  const mood = lensById('mood');
  assert.deepEqual(
    [1, 2, 3, 4, 5].map((v) => mood.color({ mood: v })),
    ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)', 'var(--s5)'],
  );
  assert.equal(mood.describe({ mood: 4 }), 'Mood: Good');
});

test('day score lens puts a perfect day and a terrible day at opposite ends', () => {
  const score = lensById('score');
  assert.equal(score.color({ mood: 5, water: true }), 'var(--s5)');
  assert.equal(score.color({ mood: 1, water: false }), 'var(--s1)');
});

test('sleep lens buckets hours at the edges', () => {
  const sleep = lensById('sleep');
  const color = (h) => sleep.color({ sleepHours: h });
  assert.equal(color(4.5), 'var(--s1)');
  assert.equal(color(5), 'var(--s2)');
  assert.equal(color(6), 'var(--s3)');
  assert.equal(color(7), 'var(--s5)');
  assert.equal(color(9), 'var(--s5)');
  assert.equal(color(9.5), 'var(--over)');
});

test('habit lens shows yes, no and not answered differently', () => {
  const water = lensById('habit:water');
  assert.equal(water.color({ water: true }), 'var(--yes)');
  assert.equal(water.color({ water: false }), 'var(--no)');
  assert.equal(water.color({ mood: 3 }), null);
});
