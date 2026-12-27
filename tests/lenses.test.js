import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LENSES, lensById, countLooks, legendRows } from '../js/lenses.js';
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

test('countLooks tallies days by color and by kind', () => {
  const counts = countLooks([fill('var(--m1)'), fill('var(--m1)'), fill('var(--m5)'), { kind: 'ring' }, { kind: 'empty' }]);
  assert.equal(counts.get('var(--m1)'), 2);
  assert.equal(counts.get('var(--m5)'), 1);
  assert.equal(counts.get('ring'), 1);
  assert.equal(counts.get('empty'), 1);
  assert.equal(counts.get('logged'), undefined);
});

test('legend rows carry day counts that match the grid', () => {
  const water = lensById('habit:water');
  const looks = [
    ...Array(5).fill(fill('var(--h-water)')),
    ...Array(3).fill({ kind: 'ring' }),
    ...Array(2).fill({ kind: 'empty' }),
    ...Array(4).fill({ kind: 'future' }),
  ];
  const rows = legendRows(water, countLooks(looks));
  assert.deepEqual(rows.map((r) => [r.label, r.count]), [
    ['yes', 5], ['no', 3], ['no check-in', 2], ['not yet', undefined],
  ]);
  // every past day is counted exactly once
  const past = rows.filter((r) => r.count !== undefined).reduce((n, r) => n + r.count, 0);
  assert.equal(past, 10);
});

test('"not answered" shows only when some days are', () => {
  const mood = lensById('mood');
  const without = legendRows(mood, countLooks([fill('var(--m3)')]));
  assert.ok(!without.some((r) => r.kind === 'logged'));
  const withIt = legendRows(mood, countLooks([fill('var(--m3)'), { kind: 'logged' }]));
  assert.equal(withIt.find((r) => r.kind === 'logged').count, 1);
  // a mood color nobody used still shows, with 0
  assert.equal(withIt.find((r) => r.color === 'var(--m1)').count, 0);
});

test('legend: days before the first check-in get their own row, not "no check-in"', () => {
  const mood = lensById('mood');
  const counts = countLooks([
    { kind: 'before' }, { kind: 'before' }, { kind: 'fill', color: 'var(--m4)' }, { kind: 'future' },
  ]);
  const rows = legendRows(mood, counts);
  const kinds = rows.map((r) => r.kind);
  assert.ok(!kinds.includes('empty'));
  assert.deepEqual(rows.find((r) => r.kind === 'before'), { kind: 'before', label: 'before you started', count: 2 });
  assert.equal(kinds.at(-1), 'future');

  const missed = legendRows(mood, countLooks([{ kind: 'before' }, { kind: 'empty' }]));
  assert.deepEqual(missed.filter((r) => r.kind !== 'fill' && r.kind !== 'ring').map((r) => r.kind), ['empty', 'before']);
});
