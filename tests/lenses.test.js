import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LENSES, lensById } from '../js/lenses.js';
import { HABITS } from '../js/questions.js';

const fill = (color) => ({ kind: 'fill', color });

test('lens ids are unique and there is one lens per habit', () => {
  const ids = LENSES.map((l) => l.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const h of HABITS) assert.ok(ids.includes(`habit:${h.id}`));
});

test('every lens has a chip color and a legend', () => {
  for (const lens of LENSES) {
    assert.ok(lens.dot, lens.id);
    assert.ok(lens.legend.length >= 2, lens.id);
  }
});

test('lensById falls back to the first lens for unknown ids', () => {
  assert.equal(lensById('nope'), LENSES[0]);
  assert.equal(lensById(undefined), LENSES[0]);
  assert.equal(lensById('sleep').id, 'sleep');
});

test('every lens looks like nothing for a day that did not answer it', () => {
  for (const lens of LENSES) {
    assert.equal(lens.look({}), null, lens.id);
    assert.equal(typeof lens.describe({}), 'string', lens.id);
  }
});

test('mood lens maps 1..5 to the inner-weather colors', () => {
  const mood = lensById('mood');
  assert.deepEqual(
    [1, 2, 3, 4, 5].map((v) => mood.look({ mood: v })),
    [1, 2, 3, 4, 5].map((i) => fill(`var(--m${i})`)),
  );
  assert.equal(mood.describe({ mood: 4 }), 'Mood: blooming');
  assert.equal(mood.look({ mood: 9 }), null, 'out-of-range values are ignored');
});

test('energy lens uses its own battery colors, not the mood colors', () => {
  assert.deepEqual(lensById('energy').look({ energy: 5 }), fill('var(--e5)'));
});

test('day score lens puts a perfect day and a terrible day at opposite ends', () => {
  const score = lensById('score');
  assert.deepEqual(score.look({ mood: 5, water: true }), fill('var(--m5)'));
  assert.deepEqual(score.look({ mood: 1, water: false }), fill('var(--m1)'));
});

test('sleep lens buckets hours at the edges', () => {
  const sleep = lensById('sleep');
  const color = (h) => sleep.look({ sleepHours: h }).color;
  assert.equal(color(4.5), 'var(--z1)');
  assert.equal(color(5), 'var(--z2)');
  assert.equal(color(6), 'var(--z3)');
  assert.equal(color(7), 'var(--z4)');
  assert.equal(color(9), 'var(--z4)');
  assert.equal(color(9.5), 'var(--z5)');
});

test('each habit lens uses that habit’s own color; no is a ring', () => {
  const water = lensById('habit:water');
  assert.deepEqual(water.look({ water: true }), fill('var(--h-water)'));
  assert.deepEqual(water.look({ water: false }), { kind: 'ring' });
  assert.equal(water.look({ mood: 3 }), null);
  assert.deepEqual(lensById('habit:exercise').look({ exercise: true }), fill('var(--h-exercise)'));
});
