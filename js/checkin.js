// The daily check-in: one question at a time, inside the #checkin <dialog>.
//
// Personality comes from voice, light and motion:
//  - after each answer, the next screen opens with a short reply line
//  - a soft glow at the top takes the color of your answers (mood is the base)
//  - questions type themselves out (instantly with reduced motion)
//  - "today's ribbon" fills with each answer's color; tap a segment to jump
// Habits are a swipeable card deck (right = yes, left = no) with buttons below.
// Editing a day that already has answers opens on the summary.

import { QUESTIONS, HABITS } from './questions.js';
import { iconSvg, uiIcon } from './icons.js';
import {
  answerColor, answerLabel, reply, sleepWord, streakLine, clampSleep, swipeProgress, swipeResult,
} from './checkin-model.js';
import { formatLong, formatShort, todayKey } from './dates.js';
import { getPrefs, setPrefs } from './storage.js';

const N = QUESTIONS.length;
const ADVANCE_MS = 280;
const SLEEP = { min: 3, max: 12, start: 7, presets: [6, 7, 8, 9] };

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(className, text, onClick) {
  const b = el('button', className, text);
  b.type = 'button';
  if (onClick) b.addEventListener('click', onClick);
  return b;
}

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const pad2 = (n) => String(n).padStart(2, '0');
const shortName = (q) => (q.habit ? q.habit.toLowerCase() : { sleepHours: 'sleep', note: 'note' }[q.id] ?? q.id);

function sameAnswers(a, b) {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) if (a[k] !== b[k]) return false;
  return true;
}

// An arrow that's for the eye only, so "yes →" is read as "yes".
function arrow(char) {
  const a = el('span', '', char);
  a.setAttribute('aria-hidden', 'true');
  return a;
}

// onClosed(date): after the dialog closes, so the app can put focus somewhere useful
export function createCheckin(dialog, { onClosed } = {}) {
  const ambient = el('div', 'ck-ambient');
  ambient.setAttribute('aria-hidden', 'true');
  const body = el('div', 'ck-body');
  dialog.replaceChildren(ambient, body);

  let s = null; // the open check-in
  let advanceTimer = null;
  let ambientTimer = null;

  /* ---------- opening & closing ---------- */

  function open({ date, answers, streaks, onSave, onClear }) {
    const start = { ...(answers ?? {}) };
    s = {
      date,
      answers: start,
      original: { ...start },
      hadEntry: Boolean(answers),
      i: answers ? N : 0, // existing day: start on the summary
      echo: null,
      streaks: streaks ?? {},
      onSave,
      onClear,
    };
    setAmbient(start.mood ? `var(--m${start.mood})` : null);
    draw();
    if (!dialog.open) dialog.showModal();
    focusHeading();
  }

  function close() {
    clearTimeout(advanceTimer);
    clearTimeout(ambientTimer);
    const date = s?.date;
    if (dialog.open) dialog.close();
    s = null;
    if (date) onClosed?.(date);
  }

  function requestClose() {
    if (!s) return;
    if (!sameAnswers(s.answers, s.original)
      && !confirm('Leave without saving? Changes to this day will be lost.')) return;
    close();
  }

  dialog.addEventListener('cancel', (e) => { e.preventDefault(); requestClose(); });
  // Chrome closes a dialog on a second quick Esc without a cancel event; tidy up anyway.
  dialog.addEventListener('close', () => { if (s) close(); });

  /* ---------- moving around ---------- */

  function go(index, echo = null) {
    clearTimeout(advanceTimer);
    s.i = Math.max(0, Math.min(N, index));
    s.echo = echo;
    draw();
    focusHeading();
  }

  function answer(q, value) {
    s.answers[q.id] = value;
    tint(answerColor(q, value));
    const r = reply(q, value);
    clearTimeout(advanceTimer);
    advanceTimer = setTimeout(() => go(s.i + 1, r), ADVANCE_MS);
  }

  function setAmbient(color) {
    ambient.style.background = color ?? 'transparent';
  }

  // Answers tint the light for a moment; the day's mood is the color it settles on.
  function tint(color) {
    clearTimeout(ambientTimer);
    setAmbient(color ?? (s.answers.mood ? `var(--m${s.answers.mood})` : null));
    if (s.answers.mood) {
      ambientTimer = setTimeout(() => setAmbient(`var(--m${s.answers.mood})`), 900);
    }
  }

  function focusHeading() {
    dialog.querySelector('.ck-q, .ck-big')?.focus({ preventScroll: true });
  }

  /* ---------- drawing ---------- */

  function draw() {
    const parts = s.i >= N ? summary() : step(QUESTIONS[s.i]);
    body.replaceChildren(topBar(), ...parts);
  }

  function topBar() {
    const top = el('div', 'ck-top');
    const row = el('div', 'ck-top-row');
    const isToday = s.date === todayKey();
    row.append(
      el('div', 'ck-date', isToday ? `today · ${formatShort(s.date).toLowerCase()}` : formatLong(s.date).toLowerCase()),
      button('icon ghost ck-close', '', requestClose),
    );
    row.lastChild.innerHTML = uiIcon('close');
    row.lastChild.setAttribute('aria-label', 'Close check-in');

    const ribbon = el('div', 'ck-ribbon');
    ribbon.setAttribute('role', 'group');
    ribbon.setAttribute('aria-label', "Today's answers");
    QUESTIONS.forEach((q, k) => {
      const v = s.answers[q.id];
      const seg = button('ck-seg', '', () => go(k));
      let state = 'not answered';
      if (v !== undefined) {
        const c = answerColor(q, v);
        seg.classList.add(c ? 'fill' : 'ring');
        if (c) seg.style.setProperty('--c', c);
        state = answerLabel(q, v);
      }
      if (k === s.i) {
        seg.classList.add('cur');
        seg.setAttribute('aria-current', 'step');
      }
      seg.setAttribute('aria-label', `Question ${k + 1}, ${shortName(q)}: ${state}`);
      ribbon.append(seg);
    });
    top.append(row, ribbon);
    return top;
  }

  function step(q) {
    const stage = el('div', 'ck-stage');

    const echo = el('p', 'ck-echo');
    if (s.echo) {
      echo.style.setProperty('--c', s.echo.color);
      echo.append('↳ ', el('b', '', s.echo.label), ` · ${s.echo.text}`);
      setTimeout(() => echo.classList.add('show'), 20);
    }

    const head = el('div', 'ck-head ck-enter');
    const title = el('h2', 'ck-q');
    title.id = 'ck-q';
    title.tabIndex = -1;
    head.append(el('div', 'ck-num', `${pad2(s.i + 1)} / ${N}`), title);
    typeOut(title, q.text.toLowerCase());

    let widget;
    if (q.type === 'scale') widget = scaleWidget(q);
    else if (q.type === 'yesno') widget = habitCard(q);
    else if (q.type === 'number') widget = sleepWidget();
    else widget = noteWidget(q);
    widget.classList.add('ck-enter');

    stage.append(echo, head, widget);
    return [stage, stepFoot(q)];
  }

  function stepFoot(q) {
    const foot = el('div', 'ck-foot');
    foot.append(s.i > 0 ? button('ghost', '← back', () => go(s.i - 1)) : el('span'));
    const answered = s.answers[q.id] !== undefined;
    if (q.type === 'number') {
      const right = el('div', 'ck-foot-right');
      right.append(
        button('ghost', 'skip', () => { delete s.answers.sleepHours; go(s.i + 1); }),
        button('primary', 'next →', nextFromSleep),
      );
      foot.append(right);
    } else if (q.type === 'text') {
      foot.append(button('primary', 'review →', () => go(N)));
    } else {
      foot.append(button('ghost', answered ? 'next →' : 'skip →', () => go(s.i + 1)));
    }
    return foot;
  }

  function nextFromSleep() {
    const q = QUESTIONS[s.i];
    if (s.answers.sleepHours === undefined) s.answers.sleepHours = SLEEP.start; // "keep 7h"
    go(s.i + 1, reply(q, s.answers.sleepHours));
  }

  // Questions type themselves out, like a terminal saying hi. Tap to finish.
  function typeOut(node, text) {
    node.setAttribute('aria-label', text);
    if (reducedMotion()) { node.textContent = text; return; }
    let k = 0;
    const caret = el('span', 'ck-caret');
    caret.setAttribute('aria-hidden', 'true');
    const tick = () => {
      if (!node.isConnected && k > 0) return; // a newer screen replaced this one
      node.textContent = text.slice(0, k);
      if (k < text.length) {
        node.append(caret);
        k++;
        setTimeout(tick, 16);
      }
    };
    node.addEventListener('click', () => { k = text.length; });
    setTimeout(tick, 0);
  }

  /* ---------- answer widgets ---------- */

  function scaleWidget(q) {
    // Plain buttons, not radios: picking one moves on to the next question,
    // and the number keys pick directly.
    const box = el('div', 'ck-scale');
    box.setAttribute('role', 'group');
    box.setAttribute('aria-labelledby', 'ck-q');
    for (const o of [...q.options].reverse()) { // best answer on top
      const opt = button('ck-opt', '', () => {
        box.querySelectorAll('.ck-opt').forEach((x) => x.setAttribute('aria-pressed', String(x === opt)));
        answer(q, o.value);
      });
      opt.setAttribute('aria-pressed', String(s.answers[q.id] === o.value));
      opt.dataset.value = o.value;
      opt.style.setProperty('--c', answerColor(q, o.value));
      if (q.id === 'energy') {
        const battery = el('span', 'ck-battery');
        for (let n = 1; n <= 5; n++) battery.append(el('i', n <= o.value ? 'f' : ''));
        opt.append(battery);
      } else {
        opt.append(el('span', 'ck-sw'));
      }
      opt.append(el('span', 'ck-opt-name', o.label));
      if (o.hint) opt.append(el('span', 'ck-opt-hint', o.hint));
      box.append(opt);
    }
    return box;
  }

  function habitCard(q) {
    const n = HABITS.indexOf(q);
    const waiting = HABITS.length - n - 1;
    const wrap = el('div', 'ck-habit');
    wrap.style.setProperty('--c', `var(--h-${q.id})`);

    const deck = el('div', 'ck-deck');
    if (waiting >= 2) deck.append(el('div', 'ck-behind b2'));
    if (waiting >= 1) deck.append(el('div', 'ck-behind b1'));

    const card = el('div', 'ck-card');
    if (n === 0 && !getPrefs().swipeSeen && !reducedMotion()) card.classList.add('nudge');
    card.setAttribute('aria-hidden', 'true'); // the buttons below are the accessible controls

    const meta = el('div', 'ck-card-meta');
    const count = el('span');
    count.append('habit ', el('b', '', String(n + 1)), ` / ${HABITS.length}`);
    meta.append(count, el('span', '', 'swipe'));

    const mid = el('div', 'ck-card-mid');
    const orb = el('div', 'ck-orb');
    orb.innerHTML = iconSvg(q.id);
    const { days = 0, last = 0 } = s.streaks[q.id] ?? {};
    const streak = el('span', 'ck-streak');
    streak.id = 'ck-streak';
    const lead = days ? `${days}-day` : last >= 3 ? `${last} days` : '';
    const words = streakLine(days, last);
    if (lead) streak.append(el('i'), el('b', '', lead), words.slice(lead.length));
    else streak.textContent = words;
    mid.append(orb, el('div', 'ck-card-name', shortName(q)), streak);

    const hints = el('div', 'ck-card-hints');
    hints.append(el('span', '', '← no'), el('span', 'y', 'yes →'));
    const stampYes = el('div', 'ck-stamp yes', 'YES');
    const stampNo = el('div', 'ck-stamp no', 'NO');
    card.append(meta, mid, hints, stampYes, stampNo);
    deck.append(card);

    let x0 = null;
    let dx = 0;
    let trail = []; // recent pointer positions, to tell a flick from a slow drag
    let done = false; // answered: ignore input while the next screen comes in
    const paint = () => {
      const t = swipeProgress(dx);
      card.style.transform = `translateX(${dx}px) rotate(${dx / 20}deg)`;
      stampYes.style.opacity = String(Math.max(0, t));
      stampNo.style.opacity = String(Math.max(0, -t));
      meta.style.opacity = String(1 - Math.min(1, Math.abs(t) * 1.5));
      // Lit only once letting go would count, so what you see is what happens.
      card.classList.toggle('going-yes', t >= 1);
      card.classList.toggle('going-no', t <= -1);
    };
    const fling = (yes) => {
      if (done) return;
      done = true;
      x0 = null;
      card.classList.remove('nudge');
      card.style.transition = 'transform .32s ease, opacity .32s';
      dx = yes ? 420 : -420;
      paint();
      card.style.opacity = '0';
      answer(q, yes);
    };
    const springBack = () => {
      x0 = null;
      card.style.transition = 'transform .3s cubic-bezier(.3,1.6,.5,1)';
      dx = 0;
      paint();
    };
    card.addEventListener('dragstart', (e) => e.preventDefault());
    card.addEventListener('pointerdown', (e) => {
      if (done || e.button !== 0) return;
      card.classList.remove('nudge');
      x0 = e.clientX;
      dx = 0;
      trail = [{ x: e.clientX, t: e.timeStamp }];
      card.setPointerCapture(e.pointerId);
      card.style.transition = 'none';
      window.addEventListener('blur', end); // e.g. let go over another app
    });
    const track = (e) => {
      dx = e.clientX - x0;
      trail.push({ x: e.clientX, t: e.timeStamp });
      while (trail.length > 2 && e.timeStamp - trail[0].t > 100) trail.shift();
    };
    // Every way a drag can end lands here: letting go, the browser cancelling it,
    // or letting go outside the window (where the page may never hear about it).
    // The card's look already says what will happen, so honor it.
    const end = () => {
      window.removeEventListener('blur', end);
      if (x0 === null) return;
      const first = trail[0];
      const last = trail[trail.length - 1];
      const vx = last.t > first.t ? (last.x - first.x) / (last.t - first.t) : 0;
      const result = swipeResult(dx, vx);
      if (result === null) springBack();
      else {
        setPrefs({ swipeSeen: true });
        fling(result);
      }
    };
    card.addEventListener('pointermove', (e) => {
      if (x0 === null) return;
      if (e.pointerType === 'mouse' && e.buttons === 0) { end(); return; } // missed the release
      track(e);
      paint();
    });
    card.addEventListener('pointerup', (e) => {
      if (x0 === null) return;
      track(e);
      end();
    });
    card.addEventListener('pointercancel', end);
    card.addEventListener('lostpointercapture', end);
    card.addEventListener('contextmenu', (e) => e.preventDefault()); // long-press on touch screens

    const btns = el('div', 'ck-yn');
    const no = button('ck-no', '', () => fling(false));
    const yes = button('ck-yes', '', () => fling(true));
    no.append(arrow('←'), 'no');
    yes.append('yes', arrow('→'));
    for (const b of [no, yes]) b.setAttribute('aria-describedby', 'ck-streak');
    no.setAttribute('aria-pressed', String(s.answers[q.id] === false));
    yes.setAttribute('aria-pressed', String(s.answers[q.id] === true));
    btns.append(no, yes);
    wrap.fling = fling;
    wrap.append(deck, btns);
    return wrap;
  }

  function sleepWidget() {
    const untouched = s.answers.sleepHours === undefined;
    const start = clampSleep(s.answers.sleepHours ?? SLEEP.start, SLEEP.min, SLEEP.max);
    const q = QUESTIONS[s.i];
    const box = el('div', 'ck-sleep');
    const read = el('div', `ck-sleep-read${untouched ? ' untouched' : ''}`);
    const out = el('output', '', `${start}h`);
    const word = el('span', '', untouched ? `drag, or keep ${SLEEP.start}h` : sleepWord(start));
    read.append(out, word);

    const wrap = el('div', 'ck-range');
    const range = el('input');
    Object.assign(range, { type: 'range', min: SLEEP.min, max: SLEEP.max, step: 0.5, value: start });
    range.setAttribute('aria-label', 'Hours of sleep');
    range.setAttribute('aria-valuetext', `${start} hours`);
    const ticks = el('div', 'ck-ticks');
    ticks.setAttribute('aria-hidden', 'true');
    for (let h = SLEEP.min; h <= SLEEP.max; h++) {
      const t = el('span', '', String(h));
      t.style.left = `${((h - SLEEP.min) / (SLEEP.max - SLEEP.min)) * 100}%`;
      ticks.append(t);
    }
    wrap.append(range, ticks);

    const set = (v) => {
      s.answers.sleepHours = v;
      box.style.setProperty('--c', answerColor(q, v));
      read.classList.remove('untouched');
      out.textContent = `${v}h`;
      range.setAttribute('aria-valuetext', `${v} hours, ${sleepWord(v)}`);
      word.textContent = sleepWord(v);
      tint(answerColor(q, v));
    };
    box.style.setProperty('--c', answerColor(q, start));
    range.addEventListener('input', () => set(Number(range.value)));

    const presets = el('div', 'ck-presets');
    for (const h of SLEEP.presets) {
      presets.append(button('', `${h}h`, () => { range.value = h; set(h); }));
    }
    box.append(read, wrap, presets);
    return box;
  }

  function noteWidget(q) {
    const input = el('input', 'ck-note');
    Object.assign(input, { type: 'text', maxLength: q.maxLength ?? 140, placeholder: 'one line about today…', value: s.answers.note ?? '' });
    input.setAttribute('aria-labelledby', 'ck-q');
    input.addEventListener('input', () => {
      const v = input.value.trim();
      if (v) s.answers.note = v;
      else delete s.answers.note;
    });
    return input;
  }

  /* ---------- summary ---------- */

  function summary() {
    const wrap = el('div', 'ck-summary ck-enter');
    const mood = QUESTIONS[0].options.find((o) => o.value === s.answers.mood);
    const count = Object.keys(s.answers).length;
    wrap.append(el('div', 'ck-num', s.date === todayKey() ? 'today, in short' : 'this day, in short'));

    const big = el('h2', 'ck-big');
    big.tabIndex = -1;
    if (mood) {
      const word = el('span', '', mood.label);
      word.style.color = `var(--m${mood.value})`;
      big.append('a ', word, ' day.');
    } else {
      big.textContent = count ? 'day noted.' : 'nothing answered yet.';
    }
    wrap.append(big);

    const lines = el('div', 'ck-lines');
    QUESTIONS.forEach((q, k) => {
      const v = s.answers[q.id];
      const line = button('ck-line', '', () => go(k));
      const dot = el('i');
      if (v === undefined) dot.className = 'none';
      else if (answerColor(q, v)) dot.style.setProperty('--c', answerColor(q, v));
      else dot.className = 'ring';
      const text = q.type === 'text'
        ? (v ? `“${v}”` : 'add a note')
        : `${shortName(q)} · ${v === undefined ? 'not answered' : answerLabel(q, v)}`;
      line.append(dot, el('span', v === undefined ? 'muted' : '', text), el('span', 'ck-edit', 'edit'));
      lines.append(line);
    });
    wrap.append(lines);

    const foot = el('div', 'ck-foot');
    foot.append(s.hadEntry
      ? button('ghost danger', 'clear day', clearDay)
      : button('ghost', '← back', () => go(N - 1)));
    const save = button('primary', count ? 'save →' : 'answer something first', saveDay);
    save.disabled = !count;
    foot.append(save);
    return [wrap, foot];
  }

  // onSave / onClear return true, or an error message to show here.
  async function saveDay(e) {
    const btn = e.currentTarget;
    btn.disabled = true;
    const result = await s.onSave({ ...s.answers });
    if (result === true) close();
    else {
      btn.disabled = false;
      showError(result);
    }
  }

  // No "are you sure?" here: clearing can be undone from the toast.
  async function clearDay() {
    const result = await s.onClear();
    if (result === true) close();
    else showError(result);
  }

  function showError(message) {
    const foot = dialog.querySelector('.ck-foot');
    if (!foot) return;
    dialog.querySelector('.ck-error')?.remove();
    const p = el('p', 'ck-error', message || 'Something went wrong. Try again.');
    p.setAttribute('role', 'alert');
    foot.before(p);
  }

  /* ---------- keyboard ---------- */

  dialog.addEventListener('keydown', (e) => {
    if (!s || s.i >= N || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target !== dialog && !e.target.closest?.('.ck-stage')) return; // e.g. on Close or Back
    const q = QUESTIONS[s.i];
    if (e.target.matches?.('input[type="text"]')) {
      if (e.key === 'Enter') { e.preventDefault(); go(N); }
      return;
    }
    if (q.type === 'scale' && /^[1-9]$/.test(e.key)) {
      const opt = dialog.querySelector(`.ck-opt[data-value="${e.key}"]`);
      if (opt) { e.preventDefault(); opt.click(); }
    } else if (q.type === 'yesno') {
      const yes = e.key === 'ArrowRight' || e.key === 'y';
      const no = e.key === 'ArrowLeft' || e.key === 'n';
      if (yes || no) { e.preventDefault(); dialog.querySelector('.ck-habit').fling(yes); }
    } else if (q.type === 'number' && e.key === 'Enter') {
      e.preventDefault();
      nextFromSleep();
    }
  });

  return { open, close, get isOpen() { return Boolean(s); } };
}
