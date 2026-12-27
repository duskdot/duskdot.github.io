import test from 'node:test';
import assert from 'node:assert/strict';
import {
  niceTime, offerAt, offerHeadline, shouldAskMove, installWay, iosSteps, reminderIcs, googleCalendarUrl, isAndroid,
} from '../js/coming-back.js';

const IPHONE_18 = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const IPHONE_26 = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1';
const IPHONE_CHROME = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/142.0 Mobile/15E148 Safari/604.1';
const IPAD_DESKTOP = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15';
const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0 Mobile Safari/537.36';
const FIREFOX_MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 15.2; rv:146.0) Gecko/20100101 Firefox/146.0';

test('times read the way people say them', () => {
  assert.equal(niceTime('08:00'), '8am');
  assert.equal(niceTime('12:30'), '12:30pm');
  assert.equal(niceTime('20:00'), '8pm');
  assert.equal(niceTime('00:15'), '12:15am');
});

test('the sheet comes up on the 1st, 3rd and 10th check-in', () => {
  let shown = [];
  const seen = [];
  for (let n = 1; n <= 12; n++) {
    const got = offerAt({ beforeCount: n - 1, afterCount: n, shown });
    if (got) { seen.push(n); shown = got; }
  }
  assert.deepEqual(seen, [1, 3, 10]);
  assert.deepEqual(shown, [1, 3, 10]);
});

test('already past those moments: once on the next new day, then only what is left', () => {
  assert.deepEqual(offerAt({ beforeCount: 20, afterCount: 21, shown: [] }), [1, 3, 10]);
  assert.equal(offerAt({ beforeCount: 21, afterCount: 22, shown: [1, 3, 10] }), null);
  assert.deepEqual(offerAt({ beforeCount: 5, afterCount: 6, shown: [] }), [1, 3]);
  assert.deepEqual(offerAt({ beforeCount: 9, afterCount: 10, shown: [1, 3] }), [1, 3, 10]);
});

test('no sheet for an edit, or when there is nothing left to offer', () => {
  assert.equal(offerAt({ beforeCount: 3, afterCount: 3, shown: [1] }), null); // editing a day
  assert.equal(offerAt({ beforeCount: 0, afterCount: 1, shown: [], nothingToOffer: true }), null);
});

test('the sheet says how far along you are', () => {
  assert.equal(offerHeadline(1), 'first dot. see you tomorrow?');
  assert.equal(offerHeadline(3), '3 dots so far. see you tomorrow?');
});

test('the home screen app on iphone asks once to bring days over, only when empty', () => {
  assert.equal(shouldAskMove({ ios: true, standalone: true, count: 0, asked: false }), true);
  assert.equal(shouldAskMove({ ios: true, standalone: true, count: 0, asked: true }), false);
  assert.equal(shouldAskMove({ ios: true, standalone: true, count: 4, asked: false }), false);
  assert.equal(shouldAskMove({ ios: true, standalone: false, count: 0, asked: false }), false); // safari tab
  assert.equal(shouldAskMove({ ios: false, standalone: true, count: 0, asked: false }), false); // android shares storage
});

test('how each browser gets to the home screen', () => {
  assert.equal(installWay({ standalone: true, canPrompt: true, ua: ANDROID }), 'installed');
  assert.equal(installWay({ standalone: false, canPrompt: true, ua: ANDROID }), 'prompt');
  assert.equal(installWay({ standalone: false, canPrompt: false, ua: IPHONE_26 }), 'ios');
  assert.equal(installWay({ standalone: false, canPrompt: false, ua: IPAD_DESKTOP, touchMac: true }), 'ios');
  assert.equal(installWay({ standalone: false, canPrompt: false, ua: FIREFOX_MAC }), null);
  assert.ok(isAndroid(ANDROID) && !isAndroid(IPHONE_26));
});

test('the iphone steps point at share where it actually is', () => {
  assert.deepEqual(iosSteps(IPHONE_18).at, 'center');
  assert.match(iosSteps(IPHONE_18).steps[0], /share at the bottom/);
  assert.deepEqual(iosSteps(IPHONE_26).at, 'right');
  assert.deepEqual(iosSteps(IPHONE_26, true).at, 'right'); // a touch hint never turns an iphone into an ipad
  assert.match(iosSteps(IPHONE_26).steps[0], /⋯ at the bottom right/);
  assert.match(iosSteps(IPAD_DESKTOP, true).steps[0], /top of safari/);
  assert.equal(iosSteps(IPHONE_CHROME).at, null);
  assert.match(iosSteps(IPHONE_CHROME).steps[0], /browser's menu/);
  assert.equal(iosSteps(IPHONE_26).steps.length, 3);
});

test('the calendar file: one event, every day, local time, an alert', () => {
  const ics = reminderIcs({
    time: '20:00', url: 'https://sandeshjit.github.io/nano-habit/', today: '2026-12-27',
    now: new Date('2026-12-27T15:04:05.678Z'), uid: 'abc',
  });
  const lines = ics.split('\r\n');
  assert.ok(ics.endsWith('\r\n'));
  assert.ok(!/[^\r]\n/.test(ics), 'CRLF line endings only');
  for (const want of ['BEGIN:VCALENDAR', 'UID:abc@nano-habits', 'DTSTAMP:20261227T150405Z', 'DTSTART:20261227T200000', 'RRULE:FREQ=DAILY', 'TRIGGER:PT0M', 'END:VCALENDAR']) {
    assert.ok(lines.includes(want), want);
  }
  assert.ok(lines.includes("SUMMARY:nano habits · today's dot"));
  assert.ok(lines.some((l) => l.startsWith('DESCRIPTION:about a minute.')));
  for (const l of lines) assert.ok(new TextEncoder().encode(l).length <= 75, `too long: ${l}`);
  // folded lines unfold back to the URL
  assert.ok(ics.replace(/\r\n /g, '').includes('DESCRIPTION:about a minute. https://sandeshjit.github.io/nano-habit/'));
});

test('the google calendar link repeats daily for five minutes', () => {
  const u = new URL(googleCalendarUrl({ time: '23:58', url: 'https://x.test/', today: '2026-12-27' }));
  assert.equal(u.hostname, 'calendar.google.com');
  assert.equal(u.searchParams.get('action'), 'TEMPLATE');
  assert.equal(u.searchParams.get('dates'), '20261227T235800/20261227T000300');
  assert.equal(u.searchParams.get('recur'), 'RRULE:FREQ=DAILY');
});
