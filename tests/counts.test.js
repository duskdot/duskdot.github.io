import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EVENTS, visitPath, countUrl, shouldCount, sheetShown, STREAK_MARKS, DAY_MARKS, markEvent, newMarks,
} from '../js/counts.js';

const END = 'https://nanohabits.goatcounter.com/count';

test('a visit sends a page name and nothing else about you', () => {
  const u = new URL(countUrl(END, { path: visitPath(false), rnd: 'x' }));
  assert.equal(u.origin + u.pathname, END);
  assert.deepEqual([...u.searchParams.keys()].sort(), ['p', 'rnd', 't']);
  assert.equal(u.searchParams.get('p'), '/');
  assert.equal(visitPath(true), '/home-screen');
});

test('an event is just its name', () => {
  const u = new URL(countUrl(END, { path: EVENTS.firstCheckin, event: true, rnd: 'x' }));
  assert.equal(u.searchParams.get('p'), 'check-in/first');
  assert.equal(u.searchParams.get('e'), 'true');
  // the whole list, so a new one is a deliberate change
  assert.deepEqual(Object.values(EVENTS), [
    'check-in/first', 'check-in/new-day',
    'sheet/opened-from-data', 'sheet/home-screen-tapped', 'sheet/reminder-tapped', 'sheet/not-now',
    'install/added', 'install/prompt-dismissed',
    'reminder/calendar-file', 'reminder/google-calendar',
    'move/days-copied', 'move/days-pasted', 'move/start-fresh',
    'copy/saved',
  ]);
  for (const name of Object.values(EVENTS)) assert.match(name, /^[a-z-]+\/[a-z0-9-]+$/);
});

test('counting is off unless live, set up, and not opted out', () => {
  assert.equal(shouldCount({ live: true, endpoint: END }), true);
  assert.equal(shouldCount({ live: false, endpoint: END }), false); // dev server
  assert.equal(shouldCount({ live: true, endpoint: '' }), false); // no site code yet
  assert.equal(shouldCount({ live: true, endpoint: 'https://evil.example/count' }), false);
  assert.equal(shouldCount({ live: true, endpoint: END, gpc: true }), false);
  assert.equal(shouldCount({ live: true, endpoint: END, dnt: '1' }), false);
});

test('the sheet event says which check-in brought it up', () => {
  assert.equal(sheetShown(1, [1, 3, 10]), 'sheet/shown-1');
  assert.equal(sheetShown(10, [1, 3, 10]), 'sheet/shown-10');
  assert.equal(sheetShown(21, [1, 3, 10]), 'sheet/shown-later');
});

test('milestones count once per person, all the ones reached at once', () => {
  assert.deepEqual(newMarks(2, STREAK_MARKS), []);
  assert.deepEqual(newMarks(7, STREAK_MARKS), [3, 7]);
  assert.deepEqual(newMarks(8, STREAK_MARKS, [3, 7]), []);
  assert.deepEqual(newMarks(14, STREAK_MARKS, [3, 7]), [14]);
  assert.deepEqual(newMarks(120, DAY_MARKS, [7]), [30, 100]); // someone with a long history, the first time
  assert.equal(markEvent('streak', 7), 'streak/7');
  assert.equal(markEvent('days', 30), 'days/30');
});
