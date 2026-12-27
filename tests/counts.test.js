import test from 'node:test';
import assert from 'node:assert/strict';
import { EVENTS, visitPath, countUrl, shouldCount } from '../js/counts.js';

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
  assert.equal(u.searchParams.get('p'), 'first-check-in');
  assert.equal(u.searchParams.get('e'), 'true');
  // the whole list, so a new one is a deliberate change
  assert.deepEqual(Object.values(EVENTS), ['first-check-in', 'check-in', 'added-to-home-screen', 'daily-reminder', 'copy-saved', 'days-moved-to-home-screen']);
});

test('counting is off unless live, set up, and not opted out', () => {
  assert.equal(shouldCount({ live: true, endpoint: END }), true);
  assert.equal(shouldCount({ live: false, endpoint: END }), false); // dev server
  assert.equal(shouldCount({ live: true, endpoint: '' }), false); // no site code yet
  assert.equal(shouldCount({ live: true, endpoint: 'https://evil.example/count' }), false);
  assert.equal(shouldCount({ live: true, endpoint: END, gpc: true }), false);
  assert.equal(shouldCount({ live: true, endpoint: END, dnt: '1' }), false);
});
