import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gridArea, dayLabel, LABELED_DAYS, gridStep } from '../js/grid-layout.js';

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

test('grid keys: arrows follow the layout, Home/End the month, never past today', () => {
  const T = '2026-12-27';
  // sideways: months are rows, days run left to right
  assert.equal(gridStep('2026-03-10', 'ArrowRight', true, T), '2026-03-11');
  assert.equal(gridStep('2026-03-31', 'ArrowRight', true, T), '2026-04-01');
  assert.equal(gridStep('2026-03-01', 'ArrowLeft', true, T), '2026-02-28');
  assert.equal(gridStep('2026-03-31', 'ArrowDown', true, T), '2026-04-30'); // april is shorter
  assert.equal(gridStep('2026-03-10', 'ArrowUp', true, T), '2026-02-10');
  // vertical (phones): months are columns, days run down
  assert.equal(gridStep('2026-03-10', 'ArrowDown', false, T), '2026-03-11');
  assert.equal(gridStep('2026-03-10', 'ArrowRight', false, T), '2026-04-10');
  assert.equal(gridStep('2026-01-31', 'ArrowRight', false, T), '2026-02-28');
  // month ends, year edges
  assert.equal(gridStep('2026-03-10', 'Home', true, T), '2026-03-01');
  assert.equal(gridStep('2026-03-10', 'End', true, T), '2026-03-31');
  assert.equal(gridStep('2026-01-01', 'ArrowLeft', true, T), null);
  assert.equal(gridStep('2026-01-05', 'PageUp', true, T), null);
  assert.equal(gridStep('2025-12-31', 'ArrowRight', true, T), null); // stays in its year
  // the future is off limits: stop at today
  assert.equal(gridStep('2026-12-20', 'End', true, T), T);
  assert.equal(gridStep(T, 'ArrowRight', true, T), null);
  assert.equal(gridStep('2026-11-29', 'PageDown', true, T), T);
  // other keys do nothing
  assert.equal(gridStep('2026-03-10', 'Enter', true, T), null);
});
