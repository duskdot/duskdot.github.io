import { QUESTIONS, HABITS } from './questions.js';
import { LENSES, lensById, countLooks, legendRows } from './lenses.js';
import * as store from './storage.js';
import {
  streak, habitTest, checkinTest, daysLogged, moodMix, yesRate, monthlyRates, moodPatterns,
} from './stats.js';
import { ribbonSegments } from './ribbons.js';
import { createCheckin } from './checkin.js';
import { createDayView } from './day-view.js';
import { gridArea, dayLabel } from './grid-layout.js';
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
};

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const checkinCount = () => Object.keys(state.entries).length;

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
const gridState = { drawn: false, todayKind: null, timer: 0 };
// [spread, duration]; the pop waits for the check-in dialog to fade first (see .ribbon.pop)
const MOTION_MS = { reveal: [520, 380], wave: [160, 240], pop: [250, 600] };

// After a check-in, today's dot should pop where you can see it: if it's off
// screen (phones, late in the year), scroll to it first and pop a beat later.
// Returns the extra wait in ms.
function bringTodayIntoView(grid) {
  const cell = grid.querySelector('.cell.today');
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
function renderGrid(requested = 'none') {
  const grid = $('#grid');
  const today = todayKey();
  const { year, lens, example } = state;
  const entries = shownEntries();
  const first = firstEntryKey(entries);
  const frag = document.createDocumentFragment();

  const showsToday = year === Number(today.slice(0, 4)) && !example;
  const todayKind = showsToday ? dayLook(today, today, entries, first).kind : null;
  const motion = gridMotion({
    first: !gridState.drawn, todayBefore: gridState.todayKind, todayAfter: todayKind, requested,
  });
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

  const allLooks = [];
  for (let month = 0; month < 12; month++) {
    const keys = [];
    for (let day = 1; day <= daysInMonth(year, month); day++) keys.push(toKey(year, month, day));
    const looks = keys.map((k) => dayLook(k, today, entries, first));
    allLooks.push(...looks);

    const todayIndex = showsToday && month === Number(today.slice(5, 7)) - 1 ? Number(today.slice(8)) - 1 : -1;
    for (const seg of ribbonSegments(looks)) {
      const shape = place(el('div', `ribbon ${seg.kind}`), month, seg.start + 1, seg.length);
      shape.setAttribute('aria-hidden', 'true');
      if (seg.color) shape.style.setProperty('--c', seg.color);
      if (motion === 'reveal' || motion === 'wave') {
        shape.style.setProperty('--d', `${waveDelay(month, seg.start + 1, sideways, MOTION_MS[motion][0])}ms`);
      }
      if (motion === 'pop' && todayIndex >= seg.start && todayIndex < seg.start + seg.length) shape.classList.add('pop');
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
      if (key === today && !example) cell.classList.add('today');
      if (key === today && motion === 'pop') cell.classList.add('burst');
      cell.title = label;
      cell.setAttribute('aria-label', label);
      frag.append(cell);
    });
  }
  // Motion classes only live for one animation, so later redraws stay still.
  clearTimeout(gridState.timer);
  grid.classList.remove('reveal', 'wave', 'drain');
  grid.classList.toggle('example', example);
  grid.setAttribute('aria-label', example ? 'Example year, made-up data' : 'Your year, one dot per day');
  if (motion === 'reveal' || motion === 'wave') grid.classList.add(motion);
  grid.replaceChildren(frag);
  let popWait = 0;
  if (motion === 'pop') popWait = bringTodayIntoView(grid);
  if (motion !== 'none') {
    const [spread, duration] = MOTION_MS[motion];
    gridState.timer = setTimeout(() => {
      grid.classList.remove('reveal', 'wave');
      grid.querySelectorAll('.pop, .burst').forEach((n) => n.classList.remove('pop', 'burst'));
    }, spread + popWait + duration + 50);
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

  $('#year-label').textContent = year;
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
  const todayDone = Boolean(state.entries[todayKey()]);
  const words = helloWords({ count, todayDone, intro: state.intro });

  const hello = $('#hello');
  hello.hidden = !words;
  if (words) {
    const h = el('h2');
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

function render(gridMotionWanted) {
  renderFirstVisit();
  renderGrid(gridMotionWanted);
  renderStats();
  renderCheckinButton();
}

async function reload() {
  state.entries = await store.getAll();
  render();
}

/* ---------------- day view ---------------- */

let dayView;

function markSelected(key) {
  document.querySelectorAll('.cell.selected').forEach((c) => c.classList.remove('selected'));
  if (key) document.querySelector(`.cell[data-date="${key}"]`)?.classList.add('selected');
}

/* ---------------- check-in ---------------- */

let checkin;

// Each habit card shows the streak leading into that day.
function streaksBefore(date) {
  const dayBefore = addDays(date, -1);
  return Object.fromEntries(
    HABITS.map((q) => [q.id, streak(state.entries, habitTest(q.id), dayBefore).current]),
  );
}

function openCheckin(date) {
  checkin.open({
    date,
    answers: state.entries[date],
    streaks: streaksBefore(date),
    async onSave(answers) {
      try {
        await store.saveEntry(date, answers);
      } catch (err) {
        toast(err.message);
        return false;
      }
      await reload();
      toast(date === todayKey() ? 'saved. see you tomorrow.' : `saved ${formatShort(date).toLowerCase()}.`);
      return true;
    },
    async onClear() {
      try {
        await store.deleteEntry(date);
      } catch (err) {
        toast(err.message);
        return false;
      }
      await reload();
      toast(`cleared ${formatShort(date).toLowerCase()}.`);
      return true;
    },
  });
}

/* ---------------- backup ---------------- */

async function exportBackup() {
  const data = await store.exportData();
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = el('a');
  a.href = URL.createObjectURL(blob);
  a.download = `nano-habits-backup-${todayKey()}.json`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast('Backup downloaded.');
}

async function importBackup(e) {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  let data;
  try {
    data = JSON.parse(await file.text());
  } catch {
    toast("That file isn't valid JSON.");
    return;
  }
  if (!confirm('Merge this backup into this browser? For each day, the most recent edit is kept.')) return;
  try {
    const changed = await store.importData(data);
    await reload();
    toast(changed ? `Imported ${changed} day${changed === 1 ? '' : 's'}.` : 'Nothing new in that backup.');
  } catch (err) {
    toast(err.message);
  }
}

/* ---------------- toast ---------------- */

let toastTimer;
function toast(message) {
  const t = $('#toast');
  t.textContent = message;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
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

function setupThemeToggle() {
  const btn = $('#theme-btn');
  const show = () => {
    const light = document.documentElement.dataset.theme === 'light';
    btn.innerHTML = uiIcon(light ? 'moon' : 'sun');
    btn.setAttribute('aria-label', light ? 'Switch to dark mode' : 'Switch to light mode');
    btn.title = btn.getAttribute('aria-label');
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
  checkin = createCheckin($('#checkin'));
  setupLensChips();
  setupThemeToggle();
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
    if (dayView.current === cell.dataset.date) dayView.close();
    else dayView.open(cell.dataset.date);
  });
  $('#checkin-btn').addEventListener('click', checkInToday);
  const changeYear = (step) => {
    endIntro({ animate: false });
    state.example = false;
    state.year += step;
    render('wave');
  };
  $('#prev-year').addEventListener('click', () => changeYear(-1));
  $('#next-year').addEventListener('click', () => changeYear(1));
  $('#dock-btn').addEventListener('click', checkInToday);
  $('#export-btn').addEventListener('click', exportBackup);
  $('#import-input').addEventListener('change', importBackup);

  state.entries = await store.getAll();
  if (shouldPlayIntro({
    count: checkinCount(), introSeen: store.getPrefs().introSeen, reducedMotion: reducedMotion.matches,
  })) startIntro();
  render();
  document.documentElement.dataset.ready = 'yes'; // see #boot-fail in index.html

  // Opening the app is the reminder: ask today's questions once per visit.
  // Not on a first visit, though: the headline's button is the invitation there.
  const today = todayKey();
  const promptedKey = `nano-habits:prompted:${today}`;
  if (checkinCount() > 0 && !state.entries[today] && !sessionStorage.getItem(promptedKey)) {
    sessionStorage.setItem(promptedKey, '1');
    openCheckin(today);
  }
}

init();
