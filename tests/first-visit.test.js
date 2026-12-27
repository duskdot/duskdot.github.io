import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  STATS_AFTER, shouldPlayIntro, firstEntryKey, helloWords, exampleYear,
} from '../js/first-visit.js';
import { HABITS } from '../js/questions.js';

test('the intro plays only on a first open with nothing logged and motion allowed', () => {
  assert.equal(shouldPlayIntro({ count: 0, introSeen: false, reducedMotion: false }), true);
  assert.equal(shouldPlayIntro({ count: 0, introSeen: true, reducedMotion: false }), false);
  assert.equal(shouldPlayIntro({ count: 3, introSeen: false, reducedMotion: false }), false); // e.g. imported a backup
  assert.equal(shouldPlayIntro({ count: 0, introSeen: false, reducedMotion: true }), false);
});

test('first entry is the earliest day, whatever the key order', () => {
  assert.equal(firstEntryKey({}), null);
  assert.equal(firstEntryKey({ '2026-05-02': {}, '2025-12-30': {}, '2026-01-01': {} }), '2025-12-30');
});

test('headline: the intro, then a start, then a few days, then nothing', () => {
  const intro = helloWords({ count: 0, todayDone: false, intro: true });
  assert.ok(intro.skip && !intro.main);
  assert.match(intro.sub, /made up/);

  const start = helloWords({ count: 0, todayDone: false });
  assert.ok(start.main && start.peek);
  assert.ok(start.headline.includes(start.accent));

  assert.equal(helloWords({ count: 1, todayDone: true }).headline, 'one dot down. see you tomorrow.');
  assert.equal(helloWords({ count: 1, todayDone: true }).main, undefined);
  assert.equal(helloWords({ count: 1, todayDone: false }).headline, '1 dot so far.');
  assert.ok(helloWords({ count: 3, todayDone: false }).main);
  assert.equal(helloWords({ count: 4, todayDone: true }).headline, '4 dots so far.');
  assert.equal(helloWords({ count: STATS_AFTER, todayDone: false }), null);
});

test('the example year covers past days only, with gaps, and every question', () => {
  const today = '2026-12-27';
  const ex = exampleYear(2026, today);
  const keys = Object.keys(ex).sort();
  assert.equal(keys[0], '2026-01-01');
  assert.ok(keys.at(-1) < today);
  assert.ok(keys.length > 300 && keys.length < 360);
  for (let d = 14; d <= 20; d++) assert.equal(ex[`2026-07-${d}`], undefined); // the july trip

  for (const day of Object.values(ex)) {
    assert.ok(day.mood >= 1 && day.mood <= 5);
    assert.ok(day.energy >= 1 && day.energy <= 5);
    assert.ok(day.sleepHours >= 5 && day.sleepHours <= 10);
    for (const h of HABITS) assert.equal(typeof day[h.id], 'boolean');
  }
  // every mood shows up, and february is greyer than the rest
  const moods = new Set(Object.values(ex).map((d) => d.mood));
  assert.equal(moods.size, 5);
  const avg = (ks) => ks.reduce((s, k) => s + ex[k].mood, 0) / ks.length;
  assert.ok(avg(keys.filter((k) => k.startsWith('2026-02'))) < avg(keys.filter((k) => !k.startsWith('2026-02'))));
});

test('the example year is the same every time, and a past year is complete', () => {
  assert.deepEqual(exampleYear(2026, '2026-12-27'), exampleYear(2026, '2026-12-27'));
  const past = exampleYear(2025, '2026-12-27');
  assert.ok(Object.keys(past).sort().at(-1) <= '2025-12-31');
});
