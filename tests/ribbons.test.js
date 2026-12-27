import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ribbonSegments } from '../js/ribbons.js';

const fill = (color) => ({ kind: 'fill', color });
const ring = { kind: 'ring' };
const empty = { kind: 'empty' };

test('an empty month has no segments', () => {
  assert.deepEqual(ribbonSegments([]), []);
});

test('same-color days in a row join into one ribbon', () => {
  const segs = ribbonSegments([fill('a'), fill('a'), fill('a')]);
  assert.deepEqual(segs, [{ start: 0, length: 3, kind: 'fill', color: 'a' }]);
});

test('a color change starts a new ribbon', () => {
  const segs = ribbonSegments([fill('a'), fill('a'), fill('b'), fill('a')]);
  assert.deepEqual(segs.map((s) => [s.start, s.length, s.color]), [[0, 2, 'a'], [2, 1, 'b'], [3, 1, 'a']]);
});

test('a gap day breaks the ribbon even if the colors match on both sides', () => {
  const segs = ribbonSegments([fill('a'), empty, fill('a')]);
  assert.deepEqual(segs.map((s) => [s.start, s.length, s.kind]), [[0, 1, 'fill'], [1, 1, 'empty'], [2, 1, 'fill']]);
});

test('rings, empty and future days never merge, even with each other', () => {
  const segs = ribbonSegments([ring, ring, empty, empty, { kind: 'future' }, { kind: 'future' }]);
  assert.equal(segs.length, 6);
  assert.ok(segs.every((s) => s.length === 1));
});

test('segments cover every day exactly once', () => {
  const days = [fill('a'), fill('a'), ring, fill('b'), fill('b'), fill('b'), empty];
  const segs = ribbonSegments(days);
  assert.equal(segs.reduce((n, s) => n + s.length, 0), days.length);
  segs.forEach((s, i) => {
    if (i > 0) assert.equal(s.start, segs[i - 1].start + segs[i - 1].length);
  });
});
