import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toKey, dateToKey, parseKey, addDays, daysInMonth } from '../js/dates.js';

test('toKey pads month and day, and month is 0-based', () => {
  assert.equal(toKey(2026, 0, 5), '2026-01-05');
  assert.equal(toKey(2026, 11, 31), '2026-12-31');
});

test('parseKey and dateToKey round-trip as local dates', () => {
  for (const key of ['2026-01-01', '2026-03-08', '2026-11-01', '2024-02-29']) {
    assert.equal(dateToKey(parseKey(key)), key);
  }
});

test('dateToKey uses the local day, not UTC', () => {
  // 11:30pm in New York (TZ set by `npm test`) is already the next day in UTC.
  assert.equal(dateToKey(new Date(2026, 11, 26, 23, 30)), '2026-12-26');
});

test('addDays crosses month, year and leap-day boundaries', () => {
  assert.equal(addDays('2026-01-31', 1), '2026-02-01');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2027-01-01', -1), '2026-12-31');
  assert.equal(addDays('2024-02-28', 1), '2024-02-29');
  assert.equal(addDays('2026-02-28', 1), '2026-03-01');
});

test('addDays is not thrown off by daylight-saving changes', () => {
  assert.equal(addDays('2026-03-08', 1), '2026-03-09'); // clocks spring forward
  assert.equal(addDays('2026-03-09', -1), '2026-03-08');
  assert.equal(addDays('2026-11-01', 1), '2026-11-02'); // clocks fall back
  assert.equal(addDays('2026-11-02', -1), '2026-11-01');
});

test('daysInMonth handles February in leap and common years', () => {
  assert.equal(daysInMonth(2026, 1), 28);
  assert.equal(daysInMonth(2024, 1), 29);
  assert.equal(daysInMonth(1900, 1), 28);
  assert.equal(daysInMonth(2000, 1), 29);
  assert.equal(daysInMonth(2026, 3), 30);
  assert.equal(daysInMonth(2026, 11), 31);
});
