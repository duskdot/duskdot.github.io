import { test } from 'node:test';
import assert from 'node:assert/strict';
import { QUESTIONS, HABITS } from '../js/questions.js';
import { lensById } from '../js/lenses.js';
import { HABIT_ICONS } from '../js/icons.js';
import {
  sleepWord, answerColor, answerLabel, reply, streakLine, clampSleep,
  SWIPE, swipeProgress, swipeResult,
} from '../js/checkin-model.js';

const q = (id) => QUESTIONS.find((x) => x.id === id);

test('every possible scale and yes/no answer has a reply line', () => {
  for (const question of QUESTIONS) {
    const values = question.type === 'scale' ? question.options.map((o) => o.value)
      : question.type === 'yesno' ? [true, false] : [];
    for (const v of values) {
      const r = reply(question, v);
      assert.ok(r && r.text.length > 0, `${question.id}=${v} has no reply`);
    }
  }
});

test('every habit has a line icon', () => {
  for (const h of HABITS) assert.ok(HABIT_ICONS[h.id], `${h.id} has no icon`);
});

test('replies carry the answer label and the color it paints', () => {
  assert.deepEqual(reply(q('mood'), 5), { label: 'sunny', text: 'a bright one. keep it.', color: 'var(--m5)' });
  assert.deepEqual(reply(q('water'), true), { label: 'yes', text: 'hydrated.', color: 'var(--h-water)' });
  assert.equal(reply(q('water'), false).color, 'var(--muted)', 'a "no" has no habit color');
  assert.equal(reply(q('note'), 'hi'), null, 'notes get no reply');
  assert.equal(reply(q('mood'), undefined), null);
});

test('sleep words change at the same hours as the sleep lens colors', () => {
  const sleep = lensById('sleep');
  const pairs = [[4.5, 'barely slept'], [5, 'short night'], [6, 'almost there'], [7, 'solid sleep'], [9, 'solid sleep'], [9.5, 'long rest']];
  for (const [h, word] of pairs) {
    assert.equal(sleepWord(h), word, `${h}h`);
    assert.equal(answerColor(q('sleepHours'), h), sleep.look({ sleepHours: h }).color, `${h}h color`);
  }
  assert.deepEqual(reply(q('sleepHours'), 7.5), { label: '7.5h', text: 'solid sleep.', color: 'var(--z4)' });
});

test('answer colors: energy has its own ramp, "no" has none', () => {
  assert.equal(answerColor(q('energy'), 2), 'var(--e2)');
  assert.equal(answerColor(q('mood'), 2), 'var(--m2)');
  assert.equal(answerColor(q('exercise'), true), 'var(--h-exercise)');
  assert.equal(answerColor(q('exercise'), false), null);
  assert.equal(answerLabel(q('energy'), 5), 'charged');
});

test('streak line', () => {
  assert.equal(streakLine(0), 'start a new streak');
  assert.equal(streakLine(1), '1-day streak');
  assert.equal(streakLine(5), '5-day streak · keep it going');
  // after a streak ends: the run you had, if it was worth naming
  assert.equal(streakLine(0, 12), '12 days last run · go again');
  assert.equal(streakLine(0, 2), 'start a new streak');
  assert.equal(streakLine(4, 12), '4-day streak · keep it going');
});

test('clampSleep keeps old or odd values on the slider', () => {
  assert.equal(clampSleep(2), 3);
  assert.equal(clampSleep(14), 12);
  assert.equal(clampSleep(7.3), 7.5);
  assert.equal(clampSleep(7.2), 7);
});

test('a swipe counts once the card says it does', () => {
  // The card shows "yes"/"no" fully at progress ±1; letting go there must count.
  assert.equal(swipeProgress(SWIPE.distance), 1);
  assert.equal(swipeProgress(-SWIPE.distance), -1);
  assert.equal(swipeResult(SWIPE.distance), true);
  assert.equal(swipeResult(-SWIPE.distance), false);
  assert.equal(swipeResult(400), true);
  // Short, slow drags spring back.
  assert.equal(swipeResult(SWIPE.distance - 1), null);
  assert.equal(swipeResult(10, 2), null);
  assert.equal(swipeProgress(SWIPE.distance / 2), 0.5);
});

test('a quick flick counts before the full distance', () => {
  assert.equal(swipeResult(SWIPE.flickMin, SWIPE.flickSpeed), true);
  assert.equal(swipeResult(-SWIPE.flickMin, -SWIPE.flickSpeed), false);
  // too slow, or flicked back the other way: spring back
  assert.equal(swipeResult(50, SWIPE.flickSpeed / 2), null);
  assert.equal(swipeResult(50, -1), null);
});
