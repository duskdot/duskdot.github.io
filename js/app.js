import { QUESTIONS, HABITS } from './questions.js';
import { LENSES, lensById, countLooks, legendRows } from './lenses.js';
import * as store from './storage.js';
import {
  streak, lastRun, habitTest, checkinTest, daysLogged, moodMix, yesRate, monthlyRates, moodPatterns,
} from './stats.js';
import { saveWords, dayDots, missedDay, monthEcho } from './feedback.js';
import {
  copyName, pageCopy, toCsv, readCopy, compareCopy, sinceCopy, copyStatus, nudgeDue, nudgeWords,
} from './backup.js';
import {
  TIMES, MOMENTS, niceTime, offerAt, offerHeadline, shouldAskMove, isIos, installWay, iosSteps, isAndroid, reminderIcs, googleCalendarUrl,
} from './coming-back.js';
import {
  EVENTS, visitPath, countUrl, shouldCount, sheetShown, STREAK_MARKS, DAY_MARKS, markEvent, newMarks,
} from './counts.js';
import { ribbonSegments } from './ribbons.js';
import { createCheckin } from './checkin.js';
import { createDayView } from './day-view.js';
import { gridArea, dayLabel, gridStep } from './grid-layout.js';
import { iconSvg, uiIcon } from './icons.js';
import { waveDelay, gridMotion, countUp } from './motion.js';
import {
  STATS_AFTER, shouldPlayIntro, firstEntryKey, helloWords, exampleYear,
} from './first-visit.js';
import {
  MONTH_NAMES, toKey, todayKey, addDays, daysInMonth, formatShort,
} from './dates.js';

const $ = (sel) => document.querySelector(sel);

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const state = {
  entries: {},
  year: new Date().getFullYear(),
  lens: lensById(store.getPrefs().lens),
  example: false, // showing the made-up example year instead of yours
  intro: false, // the one-time example intro on first open is playing
  echo: null, // this visit's look back at last month (see monthEcho), or null
  nudge: false, // this visit asks for a copy (see nudgeDue)
};

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const checkinCount = () => Object.keys(state.entries).length;

// Anonymous counts on the live site (see js/counts.js): a visit, and a few moments by name.
const counter = {
  endpoint: document.querySelector('meta[name="nano-counter"]')?.content ?? '',
  get on() {
    return shouldCount({
      live: document.documentElement.dataset.live === 'on',
      endpoint: this.endpoint,
      gpc: navigator.globalPrivacyControl === true,
      dnt: navigator.doNotTrack,
    });
  },
};
function count(path, event = false) {
  if (!counter.on) return;
  const pixel = new Image();
  pixel.src = countUrl(counter.endpoint, { path, event });
}

// Milestones, once per person: streak lengths and total check-ins (see js/counts.js).
function countMarks() {
  if (!counter.on) return;
  const prefs = store.getPrefs();
  const streakNow = streak(state.entries, checkinTest, todayKey()).current;
  const streaks = newMarks(streakNow, STREAK_MARKS, prefs.streakMarks);
  const days = newMarks(checkinCount(), DAY_MARKS, prefs.dayMarks);
  for (const m of streaks) count(markEvent('streak', m), true);
  for (const m of days) count(markEvent('days', m), true);
  if (streaks.length || days.length) {
    store.setPrefs({ streakMarks: [...(prefs.streakMarks ?? []), ...streaks], dayMarks: [...(prefs.dayMarks ?? []), ...days] });
  }
}

// The grid shows your entries, or the example year while it's on.
let exampleCache = null;
function shownEntries() {
  if (!state.example) return state.entries;
  const today = todayKey();
  if (exampleCache?.today !== today) exampleCache = { today, data: exampleYear(Number(today.slice(0, 4)), today) };
  return exampleCache.data;
}

/* ---------------- grid ---------------- */

// Wider screens show the year sideways (months as rows); phones keep it vertical.
const sidewaysQuery = matchMedia('(min-width: 721px)');

function place(node, month, day, span = 1) {
  Object.assign(node.style, gridArea(month, day, span, sidewaysQuery.matches));
  return node;
}

/** What one day looks like under the current lens. */
function dayLook(key, today, entries = state.entries, first = firstEntryKey(entries)) {
  if (key > today) return { kind: 'future' };
  if (!first || key < first) return { kind: 'before' }; // not "missed": you hadn't started
  const answers = entries[key];
  if (!answers) return { kind: 'empty' };
  return state.lens.look(answers) ?? { kind: 'logged' };
}

// Motion: the year arrives as a wave on first draw, ripples when the lens or
// year changes, and today's dot pops when it gets its first answers.
const gridState = { drawn: false, todayKind: null, timer: 0, focusKey: null };
// [spread, duration]; the pop waits for the check-in dialog to fade first (see .ribbon.pop)
const MOTION_MS = { reveal: [520, 380], wave: [160, 240], pop: [250, 600] };

// After a check-in, the day's dot should pop where you can see it: if it's off
// screen (phones, late in the year), scroll to it first and pop a beat later.
// Returns the extra wait in ms.
function bringIntoView(grid, key) {
  const cell = grid.querySelector(`.cell[data-date="${key}"]`);
  if (!cell) return 0;
  const box = cell.getBoundingClientRect();
  const inView = box.top >= 60 && box.bottom <= innerHeight - 20;
  const extra = inView || reducedMotion.matches ? 0 : 450;
  if (!inView) cell.scrollIntoView({ block: 'center', behavior: reducedMotion.matches ? 'auto' : 'smooth' });
  grid.style.setProperty('--pop-delay', `${250 + extra}ms`);
  return extra;
}

// The grid has two layers in the same cells: colored ribbons underneath
// (decoration), and one transparent button per day on top (taps, keyboard,
// screen readers).
// fx, for the moments after a save or clear (see js/feedback.js):
//   pop: a day whose dot pops (today pops on its own when it gets its first answers)
//   ring: the color of a milestone's double ring around the popped dot
//   cleared: a day just cleared, outlined while undo is on offer
function renderGrid(requested = 'none', fx = {}) {
  const grid = $('#grid');
  const today = todayKey();
  const { year, lens, example } = state;
  const entries = shownEntries();
  const first = firstEntryKey(entries);
  const frag = document.createDocumentFragment();

  const showsToday = year === Number(today.slice(0, 4)) && !example;
  const todayKind = showsToday ? dayLook(today, today, entries, first).kind : null;
  const auto = gridMotion({
    first: !gridState.drawn, todayBefore: gridState.todayKind, todayAfter: todayKind, requested,
  });
  const popKey = fx.pop && !example && fx.pop.startsWith(`${year}-`) ? fx.pop : auto === 'pop' ? today : null;
  const motion = popKey && auto !== 'reveal' ? 'pop' : auto === 'pop' ? 'none' : auto;
  // yesterday's ring goes with the line that offers it (see headlineWords)
  const nudgeKey = example || state.echo || state.intro ? null : missedDay(state.entries, today, store.getPrefs().skipped);
  gridState.drawn = true;
  gridState.todayKind = todayKind;

  const sideways = sidewaysQuery.matches;
  const thisMonth = year === Number(today.slice(0, 4)) ? Number(today.slice(5, 7)) - 1 : -1;
  grid.classList.toggle('sideways', sideways);

  MONTH_NAMES.forEach((name, i) => {
    const short = name.slice(0, 3).toLowerCase();
    const head = place(el('div', `month${i === thisMonth ? ' now' : ''}`, sideways ? short : short[0]), i, 0);
    head.title = name;
    frag.append(head);
  });
  for (let day = 1; day <= 31; day++) {
    frag.append(place(el('div', 'daynum', dayLabel(day)), -1, day));
  }

  // One tab stop for the whole grid (arrow keys move within it): the day you
  // were last on, else the open day, else today, else the year's last day.
  const inYear = (k) => k && k.startsWith(`${year}-`) && k <= today;
  const home = [gridState.focusKey, dayView?.current, today, `${year}-12-31`].find(inYear);

  const allLooks = [];
  for (let month = 0; month < 12; month++) {
    const keys = [];
    for (let day = 1; day <= daysInMonth(year, month); day++) keys.push(toKey(year, month, day));
    const looks = keys.map((k) => dayLook(k, today, entries, first));
    allLooks.push(...looks);

    const popIndex = motion === 'pop' ? keys.indexOf(popKey) : -1;
    for (const seg of ribbonSegments(looks)) {
      const shape = place(el('div', `ribbon ${seg.kind}`), month, seg.start + 1, seg.length);
      shape.setAttribute('aria-hidden', 'true');
      shape.dataset.month = month;
      shape.style.setProperty('--i', seg.start);
      if (seg.color) shape.style.setProperty('--c', seg.color);
      if (motion === 'reveal' || motion === 'wave') {
        shape.style.setProperty('--d', `${waveDelay(month, seg.start + 1, sideways, MOTION_MS[motion][0])}ms`);
      }
      if (popIndex >= seg.start && popIndex < seg.start + seg.length) shape.classList.add('pop');
      frag.append(shape);
    }

    keys.forEach((key, i) => {
      const answers = entries[key];
      const cell = place(el('button', 'cell'), month, i + 1);
      cell.type = 'button';
      cell.dataset.date = key;
      let label = formatShort(key);
      if (key > today || example) cell.disabled = true;
      else label += answers ? ` · ${lens.describe(answers)}` : ' · no check-in';
      cell.tabIndex = key === home ? 0 : -1;
      if (key === today && !example) {
        cell.classList.add('today');
        cell.setAttribute('aria-current', 'date');
      }
      cell.setAttribute('aria-controls', 'day');
      cell.setAttribute('aria-expanded', 'false'); // true while its day view is open (markSelected)
      if (key === popKey && motion === 'pop') {
        cell.classList.add('burst');
        if (fx.ring) {
          cell.classList.add('big');
          cell.style.setProperty('--ring', fx.ring);
        }
      }
      if (key === fx.cleared) cell.classList.add('cleared');
      if (key === nudgeKey) cell.classList.add('nudge');
      cell.title = label;
      cell.setAttribute('aria-label', label);
      frag.append(cell);
    });
  }
  // Motion classes only live for one animation, so later redraws stay still.
  clearTimeout(gridState.timer);
  grid.classList.remove('reveal', 'wave', 'drain', 'echoing', 'settling');
  grid.classList.toggle('example', example);
  grid.setAttribute('aria-label', example ? 'Example year, made-up data' : 'Your year, one dot per day');
  if (motion === 'reveal' || motion === 'wave') grid.classList.add(motion);
  grid.replaceChildren(frag);
  let popWait = 0;
  if (motion === 'pop') popWait = bringIntoView(grid, popKey);
  if (motion !== 'none') {
    const [spread, duration] = MOTION_MS[motion];
    gridState.timer = setTimeout(() => {
      grid.classList.remove('reveal', 'wave');
      grid.querySelectorAll('.pop, .burst').forEach((n) => n.classList.remove('pop', 'burst', 'big'));
    }, spread + popWait + duration + (fx.ring ? 400 : 50));
  }
  if (dayView?.current) markSelected(dayView.current);

  // The example's key explains the colors but has no counts: they aren't yours.
  const legend = $('#legend');
  let rows = legendRows(lens, countLooks(allLooks));
  if (example) rows = rows.filter((r) => r.kind === 'fill' || r.kind === 'ring').map((r) => ({ ...r, count: undefined }));
  legend.hidden = !first;
  legend.replaceChildren(...rows.map(legendItem));
  const tag = el('span', 'ex-tag');
  tag.append(el('i'), 'example year · made up');
  $('#ex-slot').replaceChildren(...(example ? [tag] : []));

  // a live region: only touch it when the year really changes, or it's read out on every redraw
  if ($('#year-label').textContent !== String(year)) $('#year-label').textContent = year;
  $('#next-year').disabled = year >= new Date().getFullYear();
  $('#prev-year').disabled = year <= 2000;
}

// One legend entry: a swatch, its label, and how many days this year look like it.
function legendItem({ kind, color, label, count }) {
  const item = el('span');
  const swatch = el('i', kind === 'ring' || kind === 'future' || kind === 'before' ? kind : '');
  if (color) swatch.style.background = color;
  item.append(swatch, label);
  if (count !== undefined) {
    item.append(el('b', '', String(count)));
    item.setAttribute('aria-label', `${label || 'unlabeled'}: ${count} day${count === 1 ? '' : 's'}`);
  }
  return item;
}

/* ---------------- stats (see design/stats.html) ---------------- */

const pct = (r) => (r === null ? '–' : `${Math.round(r * 100)}%`);
const dayWord = (n) => (n === 1 ? 'day' : 'days');

function statBox(label, value, sub, className = '') {
  const box = el('div', `st-box ${className}`.trim());
  box.append(el('div', 'st-label', label));
  if (value) box.append(value);
  if (sub) box.append(el('div', 'st-sub', sub));
  return box;
}

function bigNumber(n, small) {
  const v = el('div', 'st-value', String(n));
  v.append(el('small', '', small));
  return v;
}

function moodMixBox(year) {
  const moodQ = QUESTIONS.find((q) => q.id === 'mood');
  const { counts, top } = moodMix(state.entries, year, moodQ.options.length);
  const box = el('div', 'st-box st-mix');
  const head = el('div', 'st-mix-head');
  head.append(el('span', 'st-label', `mood in ${year}`));
  if (top !== null) {
    const word = el('b', '', `mostly ${moodQ.options[top].label}`);
    word.style.setProperty('--c', `var(--m${top + 1})`);
    head.append(word);
  }
  const bar = el('div', 'st-mix-bar');
  bar.setAttribute('role', 'img');
  bar.setAttribute(
    'aria-label',
    top === null ? 'no mood answers yet' : moodQ.options.map((o, i) => `${o.label}: ${counts[i]} days`).join(', '),
  );
  const key = el('div', 'st-mix-key');
  moodQ.options.forEach((o, i) => {
    if (counts[i]) {
      const seg = el('i');
      seg.style.setProperty('--c', `var(--m${i + 1})`);
      seg.style.flex = String(counts[i]);
      bar.append(seg);
    }
    const item = el('span');
    const dot = el('i');
    dot.style.setProperty('--c', `var(--m${i + 1})`);
    item.append(dot, o.label, el('b', '', String(counts[i])));
    key.append(item);
  });
  box.append(head, bar, key);
  return box;
}

function patternsBox(year) {
  const moodQ = QUESTIONS.find((q) => q.id === 'mood');
  const box = statBox('patterns', null, null, 'st-patterns');
  const found = moodPatterns(state.entries, year, HABITS.map((q) => q.id));
  if (!found.length) {
    box.append(el('p', '', 'not enough check-ins yet to spot any.'));
    return box;
  }
  for (const f of found) {
    const q = HABITS.find((h) => h.id === f.id);
    const on = moodQ.options[Math.round(f.on) - 1].label;
    const off = moodQ.options[Math.round(f.off) - 1].label;
    const habit = el('b', '', q.did);
    habit.style.color = `var(--h-${q.id})`;
    const p = el('p');
    if (on === off) p.append('when you ', habit, ', your mood was a bit better on average.');
    else p.append('when you ', habit, `, your mood was usually ${on}. when you didn't, usually ${off}.`);
    box.append(p);
  }
  return box;
}

function monthBars(rates, nowMonth) {
  const bars = el('div', 'st-months');
  bars.setAttribute('aria-hidden', 'true');
  rates.forEach((r, m) => {
    const bar = el('i', r === null ? 'none' : m === nowMonth ? 'now' : '');
    if (r !== null) bar.style.height = `${Math.max(8, r * 100)}%`;
    bar.title = `${MONTH_NAMES[m]}: ${r === null ? 'no answers' : `${pct(r)} yes`}`;
    bars.append(bar);
  });
  return bars;
}

function habitOrb(id) {
  const orb = el('span', 'st-orb');
  orb.setAttribute('aria-hidden', 'true');
  orb.innerHTML = iconSvg(id);
  return orb;
}

function habitButton(h, className) {
  const btn = el('button', `st-habit ${className}`);
  btn.type = 'button';
  btn.dataset.lens = `habit:${h.q.id}`;
  btn.style.setProperty('--c', `var(--h-${h.q.id})`);
  const streakText = h.current ? `${h.current}-day streak` : 'no streak';
  btn.setAttribute(
    'aria-label',
    `${h.q.habit}: ${h.rate === null ? 'not answered yet' : `${pct(h.rate)} yes`} in ${state.year}, ${streakText}, best ${h.best} ${dayWord(h.best)}. Show on the grid.`,
  );
  return btn;
}

function habitRows(stats, nowMonth) {
  const wrap = el('div', 'st-rows');
  const head = el('div', 'st-rows-head');
  head.setAttribute('aria-hidden', 'true');
  head.append(el('span'), el('span', '', 'habit'), el('span', '', 'by month'), el('span', '', 'streak'), el('span', '', 'this year'));
  wrap.append(head);
  for (const h of stats) {
    const row = habitButton(h, 'st-row');
    const streakNow = el('span', 'st-streak');
    streakNow.append(h.current ? el('b', '', `${h.current}d`) : '0d', ` · best ${h.best}d`);
    row.append(
      habitOrb(h.q.id),
      el('span', 'st-name', h.q.habit.toLowerCase()),
      monthBars(h.months, nowMonth),
      streakNow,
      el('span', 'st-rate', pct(h.rate)),
    );
    wrap.append(row);
  }
  return wrap;
}

function habitCards(stats, nowMonth) {
  const wrap = el('div', 'st-cards');
  for (const h of stats) {
    const card = habitButton(h, 'st-card');
    const head = el('div', 'st-card-head');
    head.append(habitOrb(h.q.id), el('span', 'st-name', h.q.habit.toLowerCase()), el('span', 'st-rate', pct(h.rate)));
    const labels = el('div', 'st-mlabels');
    labels.setAttribute('aria-hidden', 'true');
    MONTH_NAMES.forEach((m) => labels.append(el('span', '', m[0].toLowerCase())));
    const chart = el('div');
    chart.append(monthBars(h.months, nowMonth), labels);
    const meta = el('div', 'st-meta');
    const streakNow = el('span', 'st-streak');
    streakNow.append(h.current ? el('b', '', `${h.current}-day streak`) : 'no streak');
    meta.append(streakNow, el('span', '', `best ${h.best}d`));
    card.append(head, chart, meta);
    wrap.append(card);
  }
  return wrap;
}

// Both habit layouts are built; CSS shows rows on laptops and cards on phones.
// Fewer than a week of check-ins: a small counter instead of a page of zeros.
function renderWarmup(box, count) {
  const row = el('div', 'warmup');
  const left = STATS_AFTER - count;
  row.append(el('span', '', count ? `stats start after ${STATS_AFTER} check-ins. ${left} to go.` : `stats start after ${STATS_AFTER} check-ins.`));
  const dots = el('div', 'warmup-dots');
  dots.setAttribute('role', 'img');
  dots.setAttribute('aria-label', `${count} of ${STATS_AFTER} check-ins`);
  for (let i = 0; i < STATS_AFTER; i++) dots.append(el('i', i < count ? 'on' : ''));
  row.append(dots);
  box.replaceChildren(row);
}

function renderStats() {
  const { entries, year } = state;
  const today = todayKey();
  if (checkinCount() < STATS_AFTER) {
    renderWarmup($('#stats'), checkinCount());
    return;
  }
  const nowMonth = year === Number(today.slice(0, 4)) ? Number(today.slice(5, 7)) - 1 : -1;

  const days = daysLogged(entries, year, today);
  const isPast = year < Number(today.slice(0, 4));
  const checkins = streak(entries, checkinTest, today);

  const stats = HABITS.map((q) => ({
    q,
    ...streak(entries, habitTest(q.id), today),
    rate: yesRate(entries, year, q.id),
    months: monthlyRates(entries, year, q.id),
  }));

  const top = el('div', 'st-top');
  top.append(
    statBox(
      'days logged',
      bigNumber(days.logged, ` / ${days.total}`),
      days.share === null ? 'this year hasn\'t started' : `${pct(days.share)} of ${isPast ? 'the year' : 'days so far'}`,
    ),
    statBox(
      'check-in streak',
      bigNumber(checkins.current, ` ${dayWord(checkins.current)}`),
      `best: ${checkins.best} ${dayWord(checkins.best)}`,
    ),
    moodMixBox(year),
  );

  const box = $('#stats');
  box.replaceChildren(
    top,
    patternsBox(year),
    el('h2', '', 'habits'),
    habitRows(stats, nowMonth),
    habitCards(stats, nowMonth),
  );
  if (!statsCounted) animateStatsIn(box);
}

// First draw only: the section rises in after the grid, and its numbers count up.
let statsCounted = false;
function animateStatsIn(box) {
  statsCounted = true;
  box.classList.add('enter');
  setTimeout(() => box.classList.remove('enter'), 800);
  box.querySelectorAll('.st-value').forEach((v) => {
    const n = v.firstChild;
    if (n?.nodeType === Node.TEXT_NODE && /^\d+$/.test(n.textContent)) countUp(n, Number(n.textContent));
  });
  box.querySelectorAll('.st-rate').forEach((r) => {
    const m = r.textContent.match(/^(\d+)%$/);
    if (m) countUp(r, Number(m[1]), '%', 900);
  });
}

function renderCheckinButton() {
  $('#checkin-btn').textContent = state.entries[todayKey()] ? 'edit today' : 'check in today';
}

/* ---------------- first visit (see js/first-visit.js) ---------------- */

// Until there are a few check-ins: a headline with one main action above the
// grid, a peek at an example year, chips that wait for a first check-in, and a
// main button at the bottom on phones.
let lastCount = null;
function renderFirstVisit() {
  const count = checkinCount();
  const today = todayKey();
  const todayDone = Boolean(state.entries[today]);
  const words = headlineWords(count, today, todayDone);

  const hello = $('#hello');
  hello.hidden = !words;
  if (words) {
    const h = el('h2');
    h.id = 'hello-h';
    if (words.accent) {
      const [before, after] = words.headline.split(words.accent);
      h.append(before, el('em', '', words.accent), after);
    } else h.textContent = words.headline;
    const actions = el('div', 'hello-actions');
    if (words.main) {
      const start = el('button', 'primary hello-main', 'check in for today');
      start.type = 'button';
      start.addEventListener('click', checkInToday);
      actions.append(start);
    }
    if (words.peek) actions.append(peekButton(words.peek));
    if (words.fill) {
      actions.append(
        textButton('ghost', 'fill in yesterday', () => openCheckin(words.fill)),
        textButton('ghost quiet', 'skip it', () => { store.setPrefs({ skipped: words.fill }); render(); }),
      );
    }
    if (words.copy) {
      actions.append(textButton('primary', 'save a copy', saveCopy));
      if (words.stop) {
        actions.append(textButton('ghost quiet', 'stop asking', () => {
          store.setPrefs({ nudgeOff: true });
          state.nudge = false;
          render();
          toast('ok, no more asking. the data section still says when you last saved a copy.');
        }));
      }
      actions.append(textButton('ghost quiet', 'not now', () => {
        const p = store.getPrefs();
        store.setPrefs({ nudgedAt: Date.now(), nudgeSnoozes: (p.nudgeSnoozes ?? 0) + 1 });
        state.nudge = false;
        render();
      }));
    }
    if (words.echo) actions.append(textButton('ghost peek', words.echo.year === state.year ? 'see it again' : 'see it', () => echoMonth(words.echo)));
    if (words.skip) {
      const skip = el('button', 'ghost', 'skip to mine');
      skip.type = 'button';
      skip.addEventListener('click', () => endIntro());
      actions.append(skip);
    }
    hello.replaceChildren(h, el('p', '', words.sub), actions);
  }

  // chips wait for something to color; after the first check-in they arrive with one hint
  const lenses = $('.lenses');
  lenses.hidden = count === 0;
  lenses.classList.toggle('fresh', lastCount === 0 && count > 0);
  $('#lens-hint').hidden = count !== 1;
  lastCount = count;

  const dock = $('#dock');
  dock.hidden = !words?.main;
  document.body.classList.toggle('docked', !dock.hidden);
}

// What the line above the grid says, most important first: the first visit,
// last month's look back (once a month), a missed yesterday, then the first
// few check-ins. null: nothing to say.
function headlineWords(count, today, todayDone) {
  if (state.intro || count === 0) return helloWords({ count, todayDone, intro: state.intro });
  if (state.echo) return { ...state.echo, echo: state.echo, main: !todayDone };
  const missed = missedDay(state.entries, today, store.getPrefs().skipped);
  if (missed && state.year === Number(missed.slice(0, 4))) {
    return {
      headline: "yesterday's still open.",
      sub: todayDone ? 'add it while you remember.' : 'add it while you remember, or just do today.',
      main: !todayDone,
      fill: missed,
    };
  }
  if (state.nudge) return { ...nudgeWords(copyInfo()), copy: true, stop: (store.getPrefs().nudgeSnoozes ?? 0) >= 2 };
  return helloWords({ count, todayDone });
}

function textButton(className, text, onClick) {
  const b = el('button', className, text);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

// Last month lights up once while the rest of the year steps back. In January
// that's last year's December, so it switches the year first.
const echoState = { timer: 0 };
async function echoMonth({ year, month }) {
  clearTimeout(echoState.timer);
  if (state.year !== year) {
    dayView?.close();
    state.example = false;
    state.year = year;
    render('wave');
    await wait(reducedMotion.matches ? 0 : 450);
  }
  const grid = $('#grid');
  // its first day: on phones months are columns, so this keeps the line above in view too
  const start = grid.querySelector(`.cell[data-date="${toKey(year, month, 1)}"]`);
  const box = start?.getBoundingClientRect();
  if (box && (box.top < 60 || box.bottom > innerHeight - 20)) {
    start.scrollIntoView({ block: 'center', behavior: reducedMotion.matches ? 'auto' : 'smooth' });
    await wait(reducedMotion.matches ? 0 : 450);
  }
  grid.querySelectorAll('.ribbon.echo').forEach((r) => r.classList.remove('echo'));
  grid.classList.remove('settling');
  void grid.offsetWidth; // let it play again
  grid.querySelectorAll(`.ribbon[data-month="${month}"]`).forEach((r) => r.classList.add('echo'));
  grid.classList.add('echoing');
  echoState.timer = setTimeout(() => {
    grid.classList.replace('echoing', 'settling');
    echoState.timer = setTimeout(() => {
      grid.classList.remove('settling');
      grid.querySelectorAll('.ribbon.echo').forEach((r) => r.classList.remove('echo'));
    }, 700);
  }, 2600);
}

// Hold to peek at the example year; a quick tap (or the keyboard) toggles it.
function peekButton(label) {
  const b = el('button', 'ghost peek');
  b.type = 'button';
  const dots = el('span', 'peek-dots');
  for (let i = 1; i <= 5; i++) {
    const d = el('i');
    d.style.background = `var(--m${i})`;
    dots.append(d);
  }
  b.append(dots, label);
  b.setAttribute('aria-pressed', String(state.example));
  let downAt = 0;
  b.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    if (state.example) { downAt = -1; return; } // showing already: this tap turns it off
    downAt = performance.now();
    showExample(true);
  });
  const release = () => {
    if (!downAt) return;
    if (downAt === -1 || performance.now() - downAt > 350) showExample(false);
    downAt = 0;
  };
  b.addEventListener('pointerup', release);
  b.addEventListener('pointercancel', release);
  b.addEventListener('pointerleave', release);
  b.addEventListener('click', (e) => { if (e.detail === 0) showExample(!state.example); }); // keyboard
  return b;
}

// Swap between the example and your year: the old dots drain away, the new ones arrive.
let swapping = Promise.resolve();
function showExample(on) {
  swapping = swapping.then(async () => {
    if (state.example === on) return;
    if (on) dayView?.close();
    // Quick on purpose (~0.7s end to end): a fast drain, then the lighter wave, not the full load reveal.
    if (!reducedMotion.matches) {
      $('#grid').classList.add('drain');
      await wait(on ? 160 : 260);
    }
    state.example = on;
    if (on) state.year = new Date().getFullYear();
    renderGrid(reducedMotion.matches ? 'none' : 'wave');
    document.querySelectorAll('.peek').forEach((p) => p.setAttribute('aria-pressed', String(on)));
  });
  return swapping;
}

// First open only: the example year plays for a few seconds, then hands over to yours.
const intro = { timer: 0 };
function startIntro() {
  store.setPrefs({ introSeen: true });
  state.intro = true;
  state.example = true;
  intro.timer = setTimeout(() => endIntro(), 3200);
}
function endIntro({ animate = true } = {}) {
  clearTimeout(intro.timer);
  if (!state.intro) return Promise.resolve();
  state.intro = false;
  if (!animate) {
    state.example = false;
    render();
    return Promise.resolve();
  }
  return showExample(false).then(renderFirstVisit);
}

function checkInToday() {
  endIntro({ animate: false });
  if (state.example) showExample(false);
  if (state.year !== new Date().getFullYear()) {
    state.year = new Date().getFullYear();
    render();
  }
  openCheckin(todayKey());
}

function render(gridMotionWanted, fx) {
  renderFirstVisit();
  renderGrid(gridMotionWanted, fx);
  renderStats();
  renderCheckinButton();
  renderData();
}

async function reload() {
  state.entries = await store.getAll();
  render();
}

/* ---------------- day view ---------------- */

let dayView;

function markSelected(key) {
  document.querySelectorAll('.cell.selected').forEach((c) => {
    c.classList.remove('selected');
    c.setAttribute('aria-expanded', 'false');
  });
  if (!key) return;
  const cell = document.querySelector(`.cell[data-date="${key}"]`);
  cell?.classList.add('selected');
  cell?.setAttribute('aria-expanded', 'true');
  if (cell && !cell.disabled) makeTabStop(cell);
}

/* The grid is one tab stop; this moves it (and focus, if asked) to a day. */
function makeTabStop(cell) {
  document.querySelectorAll('#grid .cell[tabindex="0"]').forEach((c) => { c.tabIndex = -1; });
  cell.tabIndex = 0;
  gridState.focusKey = cell.dataset.date;
}
function focusDay(key) {
  const cell = document.querySelector(`#grid .cell[data-date="${key}"]`);
  if (!cell || cell.disabled) return false;
  makeTabStop(cell);
  cell.focus();
  return true;
}

// Arrow keys, Home/End and Page Up/Down move between days; if a day is open,
// it follows along.
function gridKeys(e) {
  const cell = e.target.closest('.cell[data-date]');
  if (!cell || e.metaKey || e.ctrlKey || e.altKey) return;
  const next = gridStep(cell.dataset.date, e.key, sidewaysQuery.matches, todayKey());
  if (!next && !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'].includes(e.key)) return;
  e.preventDefault(); // also keeps the page from scrolling, and the day view's own arrows out of it
  if (next && focusDay(next) && dayView.current) dayView.open(next, { focus: false });
}

/* ---------------- check-in ---------------- */

let checkin;

// Each habit card shows the streak leading into that day, or, if it has
// ended, the last run you had.
function streaksBefore(date) {
  const dayBefore = addDays(date, -1);
  return Object.fromEntries(HABITS.map((q) => {
    const test = habitTest(q.id);
    const days = streak(state.entries, test, dayBefore).current;
    return [q.id, { days, last: days ? 0 : lastRun(state.entries, test, dayBefore) }];
  }));
}

const shortDate = (key) => formatShort(key).toLowerCase();

function openCheckin(date) {
  closeKeep({ restore: false });
  checkin.open({
    date,
    answers: state.entries[date],
    streaks: streaksBefore(date),
    async onSave(answers) {
      const before = state.entries;
      try {
        await store.saveEntry(date, answers);
      } catch (err) {
        return err.message; // shown inside the check-in, which is still open
      }
      state.entries = await store.getAll();
      const words = saveWords({
        before, after: state.entries, date, today: todayKey(), shortDate: shortDate(date),
      });
      // a new day pops; an edit only pops if it earned a milestone
      render('none', { pop: !before[date] || words.ring ? date : null, ring: words.ring });
      // Android only: one short tick. Chrome refuses (and logs) without a tap first.
      if (!reducedMotion.matches && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(12);
      if (!before[date]) {
        count(EVENTS.checkin, true);
        if (!Object.keys(before).length) count(EVENTS.firstCheckin, true);
        countMarks();
      }
      // On the 1st, 3rd and 10th check-in: after the new dot arrives, the sheet about coming back.
      const covered = keepMoment(Object.keys(before).length);
      if (covered) {
        store.setPrefs({ keepShown: covered });
        const n = checkinCount();
        count(sheetShown(n, MOMENTS), true);
        setTimeout(() => openKeep({ count: n }), 700);
      } else toast(words.text, { dots: words.dots });
      return true;
    },
    // No "are you sure?": the day empties, and undo waits in the toast.
    async onClear() {
      const kept = state.entries[date];
      try {
        await store.deleteEntry(date);
      } catch (err) {
        return err.message;
      }
      state.entries = await store.getAll();
      render('none', { cleared: date });
      // Undo gets focus, so it's one key away; when the toast goes, focus goes to the day.
      focusAfterCheckin = toast(`cleared ${shortDate(date)}.`, {
        undo: () => undoClear(date, kept),
        onEnd: (hadFocus) => {
          document.querySelector(`.cell[data-date="${date}"]`)?.classList.remove('cleared');
          if (hadFocus) focusDay(date);
        },
      });
      return true;
    },
  });
}

async function undoClear(date, answers) {
  try {
    await store.saveEntry(date, answers);
  } catch (err) {
    toast(err.message);
    return;
  }
  state.entries = await store.getAll();
  render('none', { pop: date });
  focusDay(date);
  toast(`${shortDate(date)} is back.`, { dots: dayDots(answers) });
}

// After the check-in closes, focus goes back to where you were, if that's
// still on the page; otherwise to the day you checked in, or the main button.
let focusAfterCheckin = null;
function restoreFocus(date) {
  const wanted = focusAfterCheckin;
  focusAfterCheckin = null;
  if (wanted?.isConnected) {
    wanted.focus({ preventScroll: true });
    return;
  }
  const now = document.activeElement;
  if (now && now !== document.body && now.isConnected && now.getClientRects().length) return;
  if (!focusDay(date)) $('#checkin-btn').focus({ preventScroll: true });
}

/* ---------------- backup (see js/backup.js, design/backup.html) ---------------- */

const copyInfo = () => sinceCopy(store.rawEntriesNow(), store.getPrefs().lastCopyAt, Date.now());

// The data section: when you last saved a copy, and on iPhone Safari, the home screen.
function renderData() {
  const status = copyStatus(copyInfo());
  const dot = el('i');
  dot.style.setProperty('--c', { none: 'var(--m2)', ok: 'var(--m4)', due: 'var(--m5)' }[status.tone]);
  dot.setAttribute('aria-hidden', 'true');
  $('#copy-state').replaceChildren(dot, el('span', '', status.text), ...(status.sub ? [el('small', '', status.sub)] : []));

  renderKeepRow();

  const safe = $('#keep-safe');
  if (forgetfulSafari() && checkinCount() > 0) {
    const box = el('p', 'keep-safe');
    box.innerHTML = uiIcon('shield');
    box.append(el('span', '', "on iphone, safari forgets a site's data after about a week away. add nano habits to your home screen (share, then add to home screen) and it stays."));
    safe.replaceChildren(box);
  } else safe.replaceChildren();
}

// Safari on iPhone/iPad, in a tab (not opened from the home screen): it clears
// a site's storage after about seven days of browsing without a visit.
function forgetfulSafari() {
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return ios && !navigator.standalone && !matchMedia('(display-mode: standalone)').matches;
}

// Ask the browser to keep this site's data (no prompt in Chrome or Safari; a
// quiet yes or no). Worth asking once there's something to keep.
function askToKeep() {
  navigator.storage?.persisted?.().then((kept) => { if (!kept) navigator.storage.persist?.(); }).catch(() => {});
}

/* ---------------- coming back (see js/coming-back.js, design/reminder.html) ---------------- */

// The browser's own install prompt (Chrome, Edge, Android), kept for when you ask.
const install = { prompt: null, done: false };
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault(); // no browser bar of its own: nano habits asks at a better moment
  install.prompt = e;
  if (document.documentElement.dataset.ready === 'yes') renderKeepRow();
});
addEventListener('appinstalled', () => {
  count(EVENTS.installed, true);
  install.prompt = null;
  install.done = true;
  if (document.documentElement.dataset.ready === 'yes') renderKeepRow();
});

const touchMac = () => navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
const homeWay = () => (install.done ? 'installed' : installWay({
  standalone: matchMedia('(display-mode: standalone)').matches || navigator.standalone === true,
  canPrompt: Boolean(install.prompt),
  ua: navigator.userAgent,
  touchMac: touchMac(),
}));

function iconButton(className, icon, text, onClick) {
  const b = textButton(className, '', onClick);
  b.innerHTML = uiIcon(icon);
  b.append(text);
  return b;
}

async function promptInstall() {
  const ask = install.prompt;
  if (!ask) return false;
  install.prompt = null;
  ask.prompt();
  const { outcome } = await ask.userChoice;
  if (outcome === 'accepted') install.done = true;
  else count(EVENTS.installDismissed, true);
  renderKeepRow();
  return outcome === 'accepted';
}

// In the data section, for later: the same two ways to come back.
function renderKeepRow() {
  const way = homeWay();
  const row = $('#keep-row');
  const items = [];
  if (way === 'prompt') items.push(iconButton('ghost', 'home', 'add to home screen', () => { count(EVENTS.homeScreenTapped, true); promptInstall(); }));
  if (way === 'ios') items.push(iconButton('ghost', 'home', 'add to home screen', () => { count(EVENTS.sheetFromData, true); count(EVENTS.homeScreenTapped, true); openKeep({ show: 'ios' }); }));
  items.push(iconButton('ghost', 'bell', 'daily reminder', () => { count(EVENTS.sheetFromData, true); count(EVENTS.reminderTapped, true); openKeep({ show: 'time' }); }));
  row.replaceChildren(...items);
}

// Is this new day one of the moments for the sheet (see offerAt)? Nothing to offer
// once it's on the home screen (or can't be) and a reminder is set.
function keepMoment(beforeCount) {
  const prefs = store.getPrefs();
  const way = homeWay();
  return offerAt({
    beforeCount,
    afterCount: checkinCount(),
    shown: prefs.keepShown ?? (prefs.keepOffered ? [1] : []),
    nothingToOffer: (way === 'installed' || way === null) && Boolean(prefs.reminderAt),
  });
}

// A small sheet: after the 1st, 3rd and 10th check-in, from the data section, and
// (on iPhone) the first time the home screen app opens empty.
const keep = { count: 0, show: null, mode: null, time: '20:00', done: null, back: null, timer: 0, copied: null, error: null };

function openKeep({ count = 0, show = null, mode = null } = {}) {
  const sheet = $('#keep');
  clearTimeout(keep.timer);
  Object.assign(keep, { count, show, mode, done: null, copied: null, error: null, time: store.getPrefs().reminderAt ?? keep.time });
  if (sheet.hidden) keep.back = document.activeElement;
  drawKeep();
  sheet.hidden = false;
  void sheet.offsetWidth; // start the slide from below
  sheet.classList.add('show');
  sheet.querySelector('.primary, button:not(.keep-x)')?.focus({ preventScroll: true });
}

function closeKeep({ restore = true } = {}) {
  const sheet = $('#keep');
  clearTimeout(keep.timer);
  if (sheet.hidden) return;
  const hadFocus = sheet.contains(document.activeElement);
  sheet.classList.remove('show');
  setTimeout(() => { if (!sheet.classList.contains('show')) { sheet.hidden = true; sheet.replaceChildren(); } }, reducedMotion.matches ? 0 : 320);
  if (hadFocus && restore && keep.back?.isConnected && keep.back !== document.body) keep.back.focus({ preventScroll: true });
}

function keepDone(headline, sub) {
  keep.done = { headline, sub };
  drawKeep();
  $('#keep .keep-x').focus({ preventScroll: true });
  keep.timer = setTimeout(() => closeKeep(), 4000);
}

function drawKeep() {
  const sheet = $('#keep');
  const way = homeWay();
  const close = iconButton('icon keep-x', 'close', '', () => { if (!keep.done) count(keep.mode === 'move' ? EVENTS.startFresh : EVENTS.notNow, true); closeKeep(); });
  close.setAttribute('aria-label', keep.done ? 'Close' : 'Not now');
  close.title = close.getAttribute('aria-label');
  const h = el('h3', '', keep.done?.headline ?? (keep.mode === 'move' ? 'bring your days over?' : keep.count ? offerHeadline(keep.count) : 'keep it close'));
  h.id = 'keep-h';
  if (keep.done) {
    sheet.replaceChildren(close, h, el('p', '', keep.done.sub));
    return;
  }
  if (keep.mode === 'move') {
    close.setAttribute('aria-label', 'Start fresh');
    const row = el('div', 'row');
    row.append(
      iconButton('primary', 'paste', 'paste my days', pasteDays),
      textButton('ghost', 'pick a saved copy', () => { closeKeep({ restore: false }); $('#import-input').click(); }),
      textButton('ghost quiet', 'start fresh', () => { count(EVENTS.startFresh, true); closeKeep(); }),
    );
    sheet.replaceChildren(close, h, el('p', '', 'on iphone, the home screen app starts empty. if you tapped "copy my days" in safari, paste them here.'), row);
    if (keep.error) {
      const err = el('p', 'keep-err', keep.error);
      err.setAttribute('role', 'alert');
      sheet.append(err);
    }
    return;
  }
  const canInstall = way === 'prompt' || way === 'ios';
  const sub = canInstall
    ? "keep nano habits on your home screen and tomorrow's one tap away."
    : 'want a nudge each day? it goes in your own calendar.';
  const toggle = (what) => () => {
    keep.show = keep.show === what ? null : what;
    if (keep.show) count(what === 'time' ? EVENTS.reminderTapped : EVENTS.homeScreenTapped, true);
    drawKeep();
  };

  const row = el('div', 'row');
  if (way === 'prompt') {
    row.append(iconButton('primary', 'home', 'add to home screen', async () => {
      count(EVENTS.homeScreenTapped, true);
      if (await promptInstall()) keepDone('on your home screen.', 'see you tomorrow.');
      else drawKeep();
    }));
  }
  if (way === 'ios') row.append(iconButton('primary', 'home', 'add to home screen', toggle('ios')));
  row.append(iconButton(canInstall ? 'ghost' : 'primary', 'bell', canInstall ? 'or a daily reminder' : 'remind me daily', toggle('time')));
  sheet.replaceChildren(close, h, el('p', '', sub), row);

  if (keep.show === 'ios' && way === 'ios') {
    const { steps, at } = iosSteps(navigator.userAgent, touchMac());
    const list = el('ol', 'steps');
    const add = (...content) => {
      const li = el('li');
      li.append(el('span', 'n', String(list.children.length + 1)), ...content);
      list.append(li);
    };
    // The home screen app starts with nothing in it, so your days go across by copy and paste.
    const days = checkinCount();
    if (days) {
      const failed = keep.copied === false;
      const text = el('span', '', failed
        ? "couldn't copy. save a copy instead, then bring it in there."
        : keep.copied ?? 'copy your days first. the home screen app starts empty.');
      const copy = failed
        ? iconButton('copy-days', 'download', 'save a copy', saveCopy)
        : iconButton('copy-days', keep.copied ? 'check' : 'copy', keep.copied ? 'copied' : 'copy my days', copyDays);
      const wrap = el('span', 'step-copy');
      wrap.append(text, copy);
      add(wrap);
    }
    steps.forEach((text) => add(el('span', '', text)));
    if (days) add(el('span', '', 'open it from your home screen and tap paste my days.'));
    sheet.append(list);
    if (at) {
      const arrow = el('div', `keep-arrow at-${at}`);
      arrow.innerHTML = uiIcon('arrowDown');
      arrow.setAttribute('aria-hidden', 'true');
      sheet.append(arrow);
    }
  }

  if (keep.show === 'time') {
    const times = el('div', 'times');
    times.setAttribute('role', 'group');
    times.setAttribute('aria-label', 'When');
    for (const [label, value] of TIMES) {
      const b = textButton('', `${label} · ${niceTime(value)}`, () => { keep.time = value; drawKeep(); $(`#keep .times button[data-t="${value}"]`)?.focus(); });
      b.dataset.t = value;
      b.setAttribute('aria-pressed', String(keep.time === value));
      times.append(b);
    }
    const other = el('input');
    other.type = 'time';
    other.value = keep.time;
    other.setAttribute('aria-label', 'Another time');
    other.addEventListener('change', () => { if (other.value) { keep.time = other.value; drawKeep(); $('#keep input[type="time"]')?.focus(); } });
    times.append(other);

    const android = isAndroid(navigator.userAgent);
    const go = el('div', 'row');
    go.append(textButton('primary', 'add to my calendar', () => addReminder(android)));
    if (!android) go.append(textButton('ghost quiet', 'google calendar instead', () => addReminder(true)));
    sheet.append(times, go, el('p', 'fine', 'a repeating event in your own calendar app. nano habits never sees it.'));
  }
}

// Safari side of the move: everything onto the clipboard, inside the tap (Safari insists).
function copyDays() {
  const n = checkinCount();
  const text = JSON.stringify(store.exportNow());
  const done = (ok) => {
    keep.copied = ok ? `copied ${n} day${n === 1 ? '' : 's'}. now add it to your home screen.` : false;
    drawKeep();
    $('#keep .copy-days')?.focus({ preventScroll: true });
  };
  try {
    navigator.clipboard.writeText(text).then(() => { count(EVENTS.daysCopied, true); done(true); }, () => done(false));
  } catch {
    done(false);
  }
}

// Home screen side: read the clipboard (iOS shows its Paste button) and bring them in.
async function pasteDays() {
  let data;
  try {
    data = readCopy(await navigator.clipboard.readText());
  } catch (err) {
    keep.error = err.name === 'NotAllowedError'
      ? "couldn't read the clipboard. try again, or pick a saved copy."
      : 'nothing to paste yet. in safari, tap "copy my days" first, then come back.';
    drawKeep();
    $('#keep .primary')?.focus({ preventScroll: true });
    return;
  }
  const { take } = compareCopy(store.rawEntriesNow(), data.entries);
  closeKeep({ restore: false });
  endIntro({ animate: false });
  await applyCopy(() => store.importData(data), `brought over ${take} day${take === 1 ? '' : 's'}.`);
  count(EVENTS.daysPasted, true);
}

function addReminder(google) {
  const url = location.origin + location.pathname;
  const { time } = keep;
  store.setPrefs({ reminderAt: time });
  count(google ? EVENTS.reminderGoogle : EVENTS.reminderFile, true);
  if (google) {
    window.open(googleCalendarUrl({ time, url, today: todayKey() }), '_blank', 'noopener');
    keepDone('almost there.', `check it says ${niceTime(time)} every day, then save it in google calendar.`);
    return;
  }
  const uid = crypto.randomUUID?.() ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
  download(new Blob([reminderIcs({ time, url, today: todayKey(), now: new Date(), uid })], { type: 'text/calendar' }), 'nano-habits-reminder.ics');
  keepDone('calendar file saved.', `open it to add ${niceTime(time)}, every day.`);
}

function download(blob, name) {
  const a = el('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function pageColors() {
  const css = getComputedStyle(document.documentElement);
  const v = (name) => css.getPropertyValue(name).trim();
  return { bg: v('--bg'), ink: v('--ink'), muted: v('--muted'), empty: v('--empty'), moods: [1, 2, 3, 4, 5].map((i) => v(`--m${i}`)) };
}

// One page of your year, data inside. Phones: the share sheet (files, drive,
// mail); elsewhere, a download.
async function saveCopy() {
  const today = todayKey();
  const data = await store.exportData();
  const name = copyName(today);
  const file = new File([pageCopy(data, pageColors(), today)], name, { type: 'text/html' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name });
    } catch (err) {
      if (err.name === 'AbortError') return; // closed the share sheet: nothing saved
      download(file, name);
    }
  } else download(file, name);
  store.setPrefs({ lastCopyAt: Date.now(), nudgedAt: null, nudgeSnoozes: 0 });
  state.nudge = false;
  render();
  const n = checkinCount();
  toast(`copy saved. ${n} day${n === 1 ? '' : 's'} in it.`);
  count(EVENTS.copySaved, true);
}

function saveCsv() {
  download(new Blob([toCsv(state.entries)], { type: 'text/csv' }), copyName(todayKey(), 'csv'));
  toast('spreadsheet saved.');
}

// Bringing a copy in: read it, show what it holds, and change nothing until you say.
async function openCopy(file) {
  if (!file) return;
  let data;
  try {
    data = readCopy(await file.text());
  } catch (err) {
    showCopy({ name: file.name, error: err.message });
    return;
  }
  showCopy({ name: file.name, data, diff: compareCopy(store.rawEntriesNow(), data.entries) });
}

function showCopy({ name, error, data, diff }) {
  const slot = $('#copy-preview');
  const box = el('div', `copy-preview${error ? ' err' : ''}`);
  box.setAttribute('role', 'region');
  box.setAttribute('aria-label', 'The copy you picked');
  const close = () => { slot.replaceChildren(); $('#import-input').focus({ preventScroll: true }); };
  box.append(el('div', 'file', name));

  if (error) {
    box.append(el('h3', '', error), el('p', '', 'nothing changed.'));
    const row = el('div', 'row');
    row.append(textButton('', 'ok', close));
    box.append(row);
  } else {
    const range = diff.days ? `${diff.days} day${diff.days === 1 ? '' : 's'}, ${shortDate(diff.first)} – ${shortDate(diff.last)}.` : 'no days in it.';
    const from = data.exportedAt ? `a copy from ${shortDate(data.exportedAt.slice(0, 10))}: ` : '';
    box.append(el('h3', '', from + range));

    const mix = el('div', 'mix');
    mix.setAttribute('aria-hidden', 'true');
    const key = el('div', 'mix-key');
    const parts = [
      [diff.fresh, 'only in the copy', 'var(--m5)'],
      [diff.newer, 'edited later in the copy', 'var(--m4)'],
      [diff.same, 'same as here', 'color-mix(in srgb, var(--muted) 45%, transparent)'],
      [diff.older, 'newer here, kept', 'var(--m2)'],
    ];
    for (const [n, label, color] of parts) {
      if (!n) continue;
      const seg = el('i');
      seg.style.setProperty('--c', color);
      seg.style.flex = String(n);
      mix.append(seg);
      const item = el('span');
      item.style.setProperty('--c', color);
      item.append(el('b', '', String(n)), ` ${label}`);
      key.append(item);
    }

    const row = el('div', 'row');
    const take = textButton('primary', diff.take ? `bring in ${diff.take} day${diff.take === 1 ? '' : 's'}` : 'nothing new to bring in', async () => {
      await applyCopy(() => store.importData(data), `brought in ${diff.take} day${diff.take === 1 ? '' : 's'}.`);
    });
    take.disabled = !diff.take;
    row.append(take, textButton('ghost', 'cancel', close));

    // Replacing is the bigger step: it asks once more, in place.
    const here = checkinCount();
    const replace = textButton('ghost replace', 'replace everything here with this copy instead', async () => {
      if (!replace.classList.contains('sure')) {
        replace.classList.add('sure');
        replace.textContent = `yes, replace all ${here} days here with the ${diff.days} in the copy`;
        return;
      }
      await applyCopy(() => store.replaceAll(data), `replaced. ${diff.days} day${diff.days === 1 ? '' : 's'} from the copy.`);
    });
    box.append(mix, key, row, ...(here ? [replace] : []));
  }
  slot.replaceChildren(box);
  (box.querySelector('.primary:not(:disabled)') ?? box.querySelector('button:not(:disabled)'))?.focus({ preventScroll: true });
  box.scrollIntoView({ block: 'nearest', behavior: reducedMotion.matches ? 'auto' : 'smooth' });
}

// Bring a copy in (merge or replace), with undo for a few seconds after.
async function applyCopy(change, words) {
  const before = await store.snapshot();
  try {
    await change();
  } catch (err) {
    showCopy({ name: 'that copy', error: err.message });
    return;
  }
  $('#copy-preview').replaceChildren();
  await reload();
  askToKeep();
  const undo = toast(words, {
    undo: async () => {
      await store.restore(before);
      await reload();
      toast('undone. back to how it was.');
    },
  });
  undo?.focus({ preventScroll: true });
}

// Laptops: drop a copy anywhere on the page.
function setupDrop() {
  const shade = $('#drop');
  let depth = 0;
  const hasFile = (e) => e.dataTransfer?.types?.includes('Files') && !document.querySelector('dialog[open]');
  addEventListener('dragenter', (e) => {
    if (!hasFile(e)) return;
    depth++;
    shade.classList.add('on');
  });
  addEventListener('dragleave', () => {
    if (--depth > 0) return;
    depth = 0;
    shade.classList.remove('on');
  });
  addEventListener('dragover', (e) => { if (hasFile(e)) e.preventDefault(); });
  addEventListener('drop', (e) => {
    if (!hasFile(e)) return;
    e.preventDefault();
    depth = 0;
    shade.classList.remove('on');
    openCopy(e.dataTransfer.files[0]);
    $('#data').scrollIntoView({ block: 'start', behavior: reducedMotion.matches ? 'auto' : 'smooth' });
  });
}

/* ---------------- toast ---------------- */

// One line at the bottom. Optional: dots, the day's colors (null = a "no"
// ring); undo, an action the toast offers for 8 seconds, which stop while
// you hover or focus it; onEnd, called when that toast goes away.
const toastState = { timer: 0, onEnd: null, listeners: null };
function toast(message, { dots, undo, onEnd } = {}) {
  const t = $('#toast');
  clearTimeout(toastState.timer);
  toastState.listeners?.abort();
  toastState.listeners = null;
  toastState.onEnd?.();
  toastState.onEnd = onEnd ?? null;
  t.classList.remove('show', 'has-action');
  t.inert = false;

  const parts = [];
  if (dots?.length) {
    const row = el('span', 't-dots');
    row.setAttribute('aria-hidden', 'true');
    dots.forEach((color, i) => {
      const dot = el('i', color ? '' : 'ring');
      if (color) dot.style.setProperty('--c', color);
      dot.style.setProperty('--i', i);
      row.append(dot);
    });
    parts.push(row);
  }
  parts.push(el('span', '', message));

  const hide = () => {
    clearTimeout(toastState.timer);
    t.classList.remove('show', 'has-action');
    toastState.listeners?.abort();
    toastState.listeners = null;
    const hadFocus = t.contains(document.activeElement);
    if (hadFocus) document.activeElement.blur();
    t.inert = true; // a hidden toast's undo can't be reached or pressed
    const end = toastState.onEnd;
    toastState.onEnd = null;
    end?.(hadFocus);
  };
  let left = undo ? 8000 : 2600;
  let undoButton = null;
  if (undo) {
    const b = el('button', 't-undo', 'undo');
    undoButton = b;
    b.type = 'button';
    b.addEventListener('click', () => { hide(); undo(); });
    const time = el('i', 't-time');
    time.setAttribute('aria-hidden', 'true');
    time.style.setProperty('--undo-ms', `${left}ms`);
    parts.push(b, time);
    t.classList.add('has-action');
  }
  t.replaceChildren(...parts);
  void t.offsetWidth; // restart the dot animation
  t.classList.add('show');

  let started = performance.now();
  const arm = () => { started = performance.now(); toastState.timer = setTimeout(hide, left); };
  arm();
  if (undo) {
    let paused = false;
    const pause = () => {
      if (paused) return;
      paused = true;
      clearTimeout(toastState.timer);
      left -= performance.now() - started;
    };
    const resume = () => {
      if (!paused || t.matches(':hover, :focus-within')) return;
      paused = false;
      left = Math.max(left, 1500);
      arm();
    };
    const listeners = new AbortController();
    const { signal } = listeners;
    t.addEventListener('pointerenter', pause, { signal });
    t.addEventListener('focusin', pause, { signal });
    t.addEventListener('pointerleave', resume, { signal });
    t.addEventListener('focusout', () => setTimeout(resume), { signal });
    toastState.listeners = listeners;
  }
  return undoButton;
}

/* ---------------- wiring ---------------- */

/* Lens chips: two rows (day-wide lenses, then habits). Together they act as
   one set of radio buttons: arrow keys move and pick, Tab stops once per row. */
function lensChip(lens) {
  const chip = el('button', 'chip');
  chip.type = 'button';
  chip.setAttribute('role', 'radio');
  chip.dataset.lens = lens.id;
  chip.style.setProperty('--c', lens.dot);
  if (lens.habitId) {
    const ico = el('span', 'ico');
    ico.innerHTML = iconSvg(lens.habitId);
    chip.append(ico);
  } else {
    const ramp = el('span', 'ramp');
    ramp.setAttribute('aria-hidden', 'true');
    for (const { color } of lens.legend) {
      const i = el('i');
      i.style.background = color;
      ramp.append(i);
    }
    chip.append(ramp);
  }
  chip.append(lens.label.toLowerCase());
  return chip;
}

function showLens() {
  document.querySelectorAll('.lenses [role="radiogroup"]').forEach((group) => {
    const chips = [...group.querySelectorAll('.chip')];
    chips.forEach((c) => {
      const on = c.dataset.lens === state.lens.id;
      c.setAttribute('aria-checked', String(on));
      c.tabIndex = on ? 0 : -1;
    });
    if (!chips.some((c) => c.tabIndex === 0)) chips[0].tabIndex = 0;
  });
}

function pickLens(id) {
  state.lens = lensById(id);
  store.setPrefs({ lens: state.lens.id });
  showLens();
  renderGrid('wave');
}

function setupLensChips() {
  for (const lens of LENSES) $(lens.habitId ? '#lens-habits' : '#lens-day').append(lensChip(lens));
  const box = $('.lenses');
  box.addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (chip) pickLens(chip.dataset.lens);
  });
  box.addEventListener('keydown', (e) => {
    const chip = e.target.closest('.chip');
    const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
    if (!chip || !step) return;
    e.preventDefault();
    const row = [...chip.parentElement.querySelectorAll('.chip')];
    const next = row[(row.indexOf(chip) + step + row.length) % row.length];
    pickLens(next.dataset.lens);
    next.focus();
  });
  showLens();
}

// Tapping a habit in the stats shows it on the grid: pick its lens, then bring
// the lens chips and grid into view with focus on the chosen chip.
function setupHabitLinks() {
  $('#stats').addEventListener('click', (e) => {
    const habit = e.target.closest('.st-habit');
    if (!habit) return;
    pickLens(habit.dataset.lens);
    const chip = document.querySelector(`.lenses .chip[data-lens="${habit.dataset.lens}"]`);
    chip?.focus({ preventScroll: true });
    const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    $('.lenses').scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' });
  });
}

// The name in the header: back to the top. The header blurs what's under it once you scroll.
function setupHeader() {
  const brand = $('.brand');
  brand.addEventListener('click', (e) => {
    e.preventDefault();
    scrollTo({ top: 0, behavior: reducedMotion.matches ? 'auto' : 'smooth' });
    if (!reducedMotion.matches) {
      brand.classList.remove('play');
      void brand.offsetWidth; // restart the animation
      brand.classList.add('play');
    }
  });
  const mark = () => document.documentElement.classList.toggle('scrolled', scrollY > 4);
  addEventListener('scroll', mark, { passive: true });
  mark();
}

function setupThemeToggle() {
  const btn = $('#theme-btn');
  const show = () => {
    const light = document.documentElement.dataset.theme === 'light';
    btn.innerHTML = uiIcon(light ? 'moon' : 'sun');
    btn.setAttribute('aria-label', light ? 'Switch to dark mode' : 'Switch to light mode');
    btn.title = btn.getAttribute('aria-label');
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', light ? '#f5f4fb' : '#0e0f1a');
  };
  btn.addEventListener('click', () => {
    const light = document.documentElement.dataset.theme !== 'light';
    if (light) document.documentElement.dataset.theme = 'light';
    else delete document.documentElement.dataset.theme;
    store.setPrefs({ theme: light ? 'light' : 'dark' });
    show();
  });
  show();
}

async function init() {
  checkin = createCheckin($('#checkin'), { onClosed: (date) => setTimeout(() => restoreFocus(date)) });
  setupLensChips();
  setupThemeToggle();
  setupHeader();
  setupHabitLinks();
  dayView = createDayView($('#day'), {
    getEntries: () => state.entries,
    isWide: sidewaysQuery,
    onSelect: markSelected,
    onAction: openCheckin,
  });
  sidewaysQuery.addEventListener('change', () => { renderGrid(); dayView.refresh(); });

  // Tapping a day shows it; tapping it again closes it.
  $('#grid').addEventListener('click', (e) => {
    const cell = e.target.closest('.cell[data-date]');
    if (!cell || cell.disabled) return;
    closeKeep({ restore: false });
    if (dayView.current === cell.dataset.date) dayView.close();
    else dayView.open(cell.dataset.date); // focus moves into it; Esc brings it back here
  });
  $('#grid').addEventListener('keydown', gridKeys);
  $('#grid').addEventListener('focusin', (e) => {
    const cell = e.target.closest('.cell[data-date]');
    if (cell) makeTabStop(cell);
  });
  $('#checkin-btn').addEventListener('click', checkInToday);
  const changeYear = (step) => {
    endIntro({ animate: false });
    state.example = false;
    state.echo = null;
    state.year += step;
    render('wave');
  };
  $('#prev-year').addEventListener('click', () => changeYear(-1));
  $('#next-year').addEventListener('click', () => changeYear(1));
  $('#dock-btn').addEventListener('click', checkInToday);
  $('#save-copy').addEventListener('click', saveCopy);
  $('#csv-btn').addEventListener('click', saveCsv);
  $('#import-input').addEventListener('change', (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    openCopy(file);
  });
  setupDrop();
  $('#keep').addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    if (!keep.done) count(keep.mode === 'move' ? EVENTS.startFresh : EVENTS.notNow, true);
    closeKeep();
  });
  count(visitPath(homeWay() === 'installed'));
  $('#counts-note').hidden = !counter.on;
  // Offline: only the built site (GitHub Pages) has a service worker; the dev server never caches.
  if (document.documentElement.dataset.live === 'on' && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  state.entries = await store.getAll();
  const today = todayKey();
  // iPhone home screen app, opened empty: first ask about bringing Safari's days over.
  const moving = shouldAskMove({
    ios: isIos(navigator.userAgent, touchMac()),
    standalone: homeWay() === 'installed',
    count: checkinCount(),
    asked: store.getPrefs().moveAsked,
  });
  if (moving) {
    store.setPrefs({ moveAsked: true, introSeen: true });
    setTimeout(() => openKeep({ mode: 'move' }), 600);
  }
  if (!moving && shouldPlayIntro({
    count: checkinCount(), introSeen: store.getPrefs().introSeen, reducedMotion: reducedMotion.matches,
  })) startIntro();
  // first open of a new month: a look back at the last one, once
  state.echo = monthEcho(state.entries, today, store.getPrefs().echoed);
  if (state.echo) store.setPrefs({ echoed: state.echo.key });
  // Asking for a copy: only when nothing else is in the line above the grid, and
  // a showing counts as this week's, whether or not you answer it.
  const prefs = store.getPrefs();
  if (!state.echo && !state.intro && !missedDay(state.entries, today, prefs.skipped)
    && nudgeDue({ count: checkinCount(), ...copyInfo(), nudgedAt: prefs.nudgedAt, now: Date.now(), off: prefs.nudgeOff })) {
    state.nudge = true;
    store.setPrefs({ nudgedAt: Date.now() });
  }
  if (checkinCount() > 0) askToKeep();
  render();
  document.documentElement.dataset.ready = 'yes'; // see #boot-fail in index.html
  if (state.echo?.year === state.year) setTimeout(() => echoMonth(state.echo), 1000); // after the grid arrives

  // Opening the app is the reminder: ask today's questions once per visit.
  // Not on a first visit, though: the headline's button is the invitation there.
  // Nor while last month is lighting up; the line above the grid has the button.
  const promptedKey = `nano-habits:prompted:${today}`;
  if (checkinCount() > 0 && !state.entries[today] && !state.echo && !sessionStorage.getItem(promptedKey)) {
    sessionStorage.setItem(promptedKey, '1');
    openCheckin(today);
  }
}

init();
