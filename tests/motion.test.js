import { test } from 'node:test';
import assert from 'node:assert/strict';
import { waveDelay, gridMotion, countUpValue } from '../js/motion.js';

test('the wave starts at the top-left and ends at the bottom-right', () => {
  for (const sideways of [true, false]) {
    assert.equal(waveDelay(0, 1, sideways, 500), 0);
    assert.equal(waveDelay(11, 31, sideways, 500), 500);
  }
});

test('the wave moves down faster than across, in both layouts', () => {
  // laptops: months are rows (down); phones: days are rows (down)
  assert.ok(waveDelay(11, 1, true, 500) > waveDelay(0, 31, true, 500));
  assert.ok(waveDelay(0, 31, false, 500) > waveDelay(11, 1, false, 500));
});

test('the wave never goes backwards along a month', () => {
  let last = -1;
  for (let day = 1; day <= 31; day++) {
    const d = waveDelay(5, day, true, 520);
    assert.ok(d >= last);
    last = d;
  }
});

test('first draw reveals; a newly filled today pops; otherwise as asked', () => {
  assert.equal(gridMotion({ first: true, todayBefore: null, todayAfter: 'fill' }), 'reveal');
  assert.equal(gridMotion({ first: false, todayBefore: 'empty', todayAfter: 'fill', requested: 'wave' }), 'pop');
  assert.equal(gridMotion({ first: false, todayBefore: 'empty', todayAfter: 'logged' }), 'pop');
  // the very first check-in: today was "before you started"
  assert.equal(gridMotion({ first: false, todayBefore: 'before', todayAfter: 'fill' }), 'pop');
  assert.equal(gridMotion({ first: false, todayBefore: 'before', todayAfter: 'before', requested: 'wave' }), 'wave');
  assert.equal(gridMotion({ first: false, todayBefore: 'fill', todayAfter: 'fill' }), 'none');
  assert.equal(gridMotion({ first: false, todayBefore: 'empty', todayAfter: 'empty', requested: 'wave' }), 'wave');
  // looking at another year: no today on the grid
  assert.equal(gridMotion({ first: false, todayBefore: 'empty', todayAfter: null, requested: 'wave' }), 'wave');
});

test('count-ups start at 0, land exactly, and stay in range', () => {
  assert.equal(countUpValue(336, 0), 0);
  assert.equal(countUpValue(336, 1), 336);
  assert.equal(countUpValue(336, 2), 336);
  assert.equal(countUpValue(336, -1), 0);
  assert.ok(countUpValue(100, 0.5) > 50); // eases out: most of the way by halfway
});
