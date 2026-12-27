import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gridArea, dayLabel, LABELED_DAYS } from '../js/grid-layout.js';

test('vertical: months are columns, days run down', () => {
  assert.deepEqual(gridArea(0, 1), { gridColumn: '2', gridRow: '2 / span 1' });
  assert.deepEqual(gridArea(11, 31), { gridColumn: '13', gridRow: '32 / span 1' });
  assert.deepEqual(gridArea(2, 5, 4), { gridColumn: '4', gridRow: '6 / span 4' });
});

test('sideways: months are rows, days run left to right', () => {
  assert.deepEqual(gridArea(0, 1, 1, true), { gridRow: '2', gridColumn: '2 / span 1' });
  assert.deepEqual(gridArea(11, 31, 1, true), { gridRow: '13', gridColumn: '32 / span 1' });
  assert.deepEqual(gridArea(2, 5, 4, true), { gridRow: '4', gridColumn: '6 / span 4' });
});

test('labels sit in the first lane of each direction', () => {
  // month labels: day 0; day labels: month -1
  assert.deepEqual(gridArea(3, 0, 1, true), { gridRow: '5', gridColumn: '1 / span 1' });
  assert.deepEqual(gridArea(-1, 10, 1, true), { gridRow: '1', gridColumn: '11 / span 1' });
  assert.deepEqual(gridArea(-1, 10), { gridColumn: '1', gridRow: '11 / span 1' });
});

test('only a few day numbers are shown, always including the first and last', () => {
  assert.equal(dayLabel(1), '1');
  assert.equal(dayLabel(31), '31');
  assert.equal(dayLabel(2), '');
  assert.equal(dayLabel(15), '15');
  assert.ok(LABELED_DAYS.length < 10);
});
