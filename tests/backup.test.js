import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  FORMAT, copyName, pageCopy, toCsv, readCopy, compareCopy, sinceCopy, copyStatus, nudgeDue, nudgeWords,
} from '../js/backup.js';

const COLORS = { bg: '#000', ink: '#fff', muted: '#888', empty: '#222', moods: ['#1', '#2', '#3', '#4', '#5'] };
const DAY = 864e5;
const data = (entries) => ({ app: 'nano-habits', version: 1, exportedAt: '2026-12-27T10:00:00.000Z', entries });

test('a page copy shows each year and carries the data back out', () => {
  const entries = {
    '2026-03-01': { answers: { mood: 4, note: 'a </script> in a note <b>' }, updatedAt: 5 },
    '2025-12-31': { answers: { water: true }, updatedAt: 3 },
    '2026-03-02': { deleted: true, updatedAt: 9 },
  };
  const html = pageCopy(data(entries), COLORS, '2026-12-27');
  assert.match(html, /^<!DOCTYPE html>/);
  assert.ok(html.indexOf('<h2>2026</h2>') < html.indexOf('<h2>2025</h2>')); // newest year first
  assert.match(html, /2 check-ins/); // the deleted day isn't counted
  assert.match(html, /background:#4/); // mood 4's color
  assert.equal(html.match(/<\/script>/g).length, 1); // the note can't end the data block early
  assert.deepEqual(readCopy(html), data(entries)); // and it all comes back
  assert.equal(copyName('2026-12-27'), 'nano-habits-2026-12-27.html');
});

test('plain JSON copies are read too; wrong and newer files get plain words', () => {
  const json = JSON.stringify(data({}));
  assert.deepEqual(readCopy(`  ${json}\n`), data({}));
  assert.throws(() => readCopy('{"hello": 1}'), /not a nano habits copy/);
  assert.throws(() => readCopy('not json at all'), /not a nano habits copy/);
  assert.throws(() => readCopy('<html><body>hi</body></html>'), /not a nano habits copy/);
  assert.throws(() => readCopy('{"app":"nano-habits","entries":null}'), /not a nano habits copy/);
  assert.throws(() => readCopy(JSON.stringify({ ...data({}), version: FORMAT + 1 })), /newer nano habits/);
});

test('csv: one row per day in order, yes/no, notes quoted', () => {
  const csv = toCsv({
    '2026-01-02': { mood: 3, water: false, note: 'said "hi", left' },
    '2026-01-01': { mood: 5, sleepHours: 7.5, water: true },
  });
  const [head, first, second] = csv.trim().split('\n');
  assert.ok(head.startsWith('date,mood,energy,'));
  assert.ok(first.startsWith('2026-01-01,5,'));
  assert.match(first, /,7\.5,yes,/);
  assert.match(second, /,no,/);
  assert.ok(second.endsWith(',"said ""hi"", left"'));
});

test('comparing a copy: new days, newer edits, the same, and older ones kept', () => {
  const mine = {
    '2026-01-01': { answers: { mood: 3 }, updatedAt: 10 },
    '2026-01-02': { answers: { mood: 3 }, updatedAt: 10 },
    '2026-01-03': { answers: { mood: 3 }, updatedAt: 30 },
    '2026-01-04': { answers: { mood: 3 }, updatedAt: 10 },
  };
  const theirs = {
    '2026-01-01': { answers: { mood: 3 }, updatedAt: 10 }, // same
    '2026-01-02': { answers: { mood: 5 }, updatedAt: 20 }, // edited later there
    '2026-01-03': { answers: { mood: 1 }, updatedAt: 20 }, // yours is newer: kept
    '2026-01-04': { deleted: true, updatedAt: 20 }, // cleared later there
    '2026-02-10': { answers: { mood: 4 }, updatedAt: 5 }, // only in the copy
    '2026-02-11': { deleted: true, updatedAt: 5 }, // a cleared day you never had: nothing
  };
  assert.deepEqual(compareCopy(mine, theirs), {
    days: 4, first: '2026-01-01', last: '2026-02-10', fresh: 1, newer: 2, same: 1, older: 1, take: 3,
  });
});

test('since the last copy, and how the data section says it', () => {
  const now = 100 * DAY;
  const entries = {
    a: { answers: {}, updatedAt: 60 * DAY },
    b: { answers: {}, updatedAt: 90 * DAY },
    c: { deleted: true, updatedAt: 95 * DAY },
  };
  assert.deepEqual(sinceCopy(entries, null, now), { days: null, newSince: 2 });
  assert.deepEqual(sinceCopy(entries, 77 * DAY, now), { days: 23, newSince: 1 });

  assert.deepEqual(copyStatus({ days: null, newSince: 2 }), { tone: 'none', text: 'no copy saved yet.', sub: '2 check-ins only in this browser' });
  assert.equal(copyStatus({ days: 3, newSince: 1 }).text, 'copy saved 3 days ago.');
  assert.equal(copyStatus({ days: 0, newSince: 0 }).sub, 'nothing new since');
  assert.equal(copyStatus({ days: 30, newSince: 0 }).tone, 'ok'); // nothing new: nothing to worry about
  assert.deepEqual(copyStatus({ days: 23, newSince: 20 }), { tone: 'due', text: 'last copy 3 weeks ago.', sub: '20 check-ins since' });
});

test('the nudge: a week and something new, at most weekly, never after stop', () => {
  const now = 100 * DAY;
  const base = { count: 30, days: 10, newSince: 4, nudgedAt: null, now, off: false };
  assert.equal(nudgeDue(base), true);
  assert.equal(nudgeDue({ ...base, days: 6 }), false);
  assert.equal(nudgeDue({ ...base, newSince: 0 }), false);
  assert.equal(nudgeDue({ ...base, nudgedAt: now - 3 * DAY }), false);
  assert.equal(nudgeDue({ ...base, nudgedAt: now - 7 * DAY }), true);
  assert.equal(nudgeDue({ ...base, off: true }), false);
  assert.equal(nudgeDue({ ...base, days: null, count: 6, newSince: 6 }), false); // first week: let them settle in
  assert.equal(nudgeDue({ ...base, days: null, count: 7, newSince: 7 }), true);

  const never = nudgeWords({ days: null, newSince: 9 });
  assert.ok(never.headline.includes(never.accent));
  assert.equal(nudgeWords({ days: 23, newSince: 20 }).headline, '3 weeks since your last copy.');
  assert.equal(nudgeWords({ days: 9, newSince: 1 }).sub, '1 check-in since then. one file keeps them safe.');
});
