import { QUESTIONS, HABITS } from './questions.js';
import { LENSES, lensById, countLooks, legendRows } from './lenses.js';
import * as store from './storage.js';
import { streak, habitTest, checkinTest } from './stats.js';
import { ribbonSegments } from './ribbons.js';
import { createCheckin } from './checkin.js';
import { createDayView } from './day-view.js';
import { gridArea, dayLabel } from './grid-layout.js';
import { iconSvg } from './icons.js';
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
};

/* ---------------- grid ---------------- */

// Wider screens show the year sideways (months as rows); phones keep it vertical.
const sidewaysQuery = matchMedia('(min-width: 721px)');

function place(node, month, day, span = 1) {
  Object.assign(node.style, gridArea(month, day, span, sidewaysQuery.matches));
  return node;
}

/** What one day looks like under the current lens. */
function dayLook(key, today) {
  if (key > today) return { kind: 'future' };
  const answers = state.entries[key];
  if (!answers) return { kind: 'empty' };
  return state.lens.look(answers) ?? { kind: 'logged' };
}

// The grid has two layers in the same cells: colored ribbons underneath
// (decoration), and one transparent button per day on top (taps, keyboard,
// screen readers).
function renderGrid() {
  const grid = $('#grid');
  const today = todayKey();
  const { year, lens, entries } = state;
  const frag = document.createDocumentFragment();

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
    const looks = keys.map((k) => dayLook(k, today));
    allLooks.push(...looks);

    for (const seg of ribbonSegments(looks)) {
      const shape = place(el('div', `ribbon ${seg.kind}`), month, seg.start + 1, seg.length);
      shape.setAttribute('aria-hidden', 'true');
      if (seg.color) shape.style.setProperty('--c', seg.color);
      frag.append(shape);
    }

    keys.forEach((key, i) => {
      const answers = entries[key];
      const cell = place(el('button', 'cell'), month, i + 1);
      cell.type = 'button';
      cell.dataset.date = key;
      let label = formatShort(key);
      if (key > today) cell.disabled = true;
      else label += answers ? ` · ${lens.describe(answers)}` : ' · no check-in';
      if (key === today) cell.classList.add('today');
      cell.title = label;
      cell.setAttribute('aria-label', label);
      frag.append(cell);
    });
  }
  grid.replaceChildren(frag);
  if (dayView?.current) markSelected(dayView.current);

  const legend = $('#legend');
  legend.replaceChildren(...legendRows(lens, countLooks(allLooks)).map(legendItem));

  $('#year-label').textContent = year;
  $('#next-year').disabled = year >= new Date().getFullYear();
  $('#prev-year').disabled = year <= 2000;
}

// One legend entry: a swatch, its label, and how many days this year look like it.
function legendItem({ kind, color, label, count }) {
  const item = el('span');
  const swatch = el('i', kind === 'ring' || kind === 'future' ? kind : '');
  if (color) swatch.style.background = color;
  item.append(swatch, label);
  if (count !== undefined) {
    item.append(el('b', '', String(count)));
    item.setAttribute('aria-label', `${label || 'unlabeled'}: ${count} day${count === 1 ? '' : 's'}`);
  }
  return item;
}

/* ---------------- stats ---------------- */

function stat(label, value, sub) {
  const box = el('div', 'stat');
  box.append(el('div', 'label', label), el('div', 'value', value));
  if (sub) box.append(el('div', 'sub', sub));
  return box;
}

function renderStats() {
  const { entries, year } = state;
  const today = todayKey();
  const yearKeys = Object.keys(entries).filter((k) => k.startsWith(`${year}-`));

  const logged = yearKeys.length;
  const checkins = streak(entries, checkinTest, today);
  const moods = yearKeys.map((k) => entries[k].mood).filter((v) => typeof v === 'number');
  const avgMood = moods.length ? moods.reduce((s, v) => s + v, 0) / moods.length : null;
  const moodQ = QUESTIONS.find((q) => q.id === 'mood');
  const moodOpt = avgMood === null ? null : moodQ.options[Math.round(avgMood) - 1];

  const habits = el('div', 'habits');
  habits.append(el('h2', '', 'habits'));
  const table = el('table');
  const head = el('tr');
  ['habit', 'streak', 'best', `yes in ${year}`].forEach((h) => head.append(el('th', '', h)));
  table.append(head);
  for (const q of HABITS) {
    const test = habitTest(q.id);
    const { current, best } = streak(entries, test, today);
    const answered = yearKeys.filter((k) => test(entries[k]) !== null);
    const yes = answered.filter((k) => test(entries[k]) === true).length;
    const row = el('tr');
    row.style.setProperty('--c', `var(--h-${q.id})`);
    const nameCell = el('td');
    nameCell.append(el('span', 'dot'), q.habit);
    const streakCell = el('td', current > 0 ? 'streak' : '', `${current}d`);
    row.append(
      nameCell,
      streakCell,
      el('td', '', `${best}d`),
      el('td', '', answered.length ? `${Math.round((yes / answered.length) * 100)}%` : '–'),
    );
    table.append(row);
  }
  habits.append(table);

  const moodStat = stat(
    `avg mood ${year}`,
    avgMood === null ? '–' : `${moodOpt.emoji} ${avgMood.toFixed(1)}`,
    moodOpt ? `mostly ${moodOpt.label}` : 'no mood answers yet',
  );
  if (moodOpt) moodStat.querySelector('.value').style.color = `var(--m${moodOpt.value})`;

  $('#stats').replaceChildren(
    stat(`days logged ${year}`, String(logged)),
    stat('check-in streak', `${checkins.current}d`, `best ${checkins.best}d`),
    moodStat,
    habits,
  );
}

function renderCheckinButton() {
  $('#checkin-btn').textContent = state.entries[todayKey()] ? 'edit today' : 'check in today';
}

function render() {
  renderGrid();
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
  renderGrid();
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

function setupThemeToggle() {
  const btn = $('#theme-btn');
  const show = () => {
    const light = document.documentElement.dataset.theme === 'light';
    btn.textContent = light ? '☾' : '☀';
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
  $('#checkin-btn').addEventListener('click', () => {
    state.year = new Date().getFullYear();
    render();
    openCheckin(todayKey());
  });
  $('#prev-year').addEventListener('click', () => { state.year--; render(); });
  $('#next-year').addEventListener('click', () => { state.year++; render(); });
  $('#export-btn').addEventListener('click', exportBackup);
  $('#import-input').addEventListener('change', importBackup);

  await reload();
  document.documentElement.dataset.ready = 'yes'; // see #boot-fail in index.html

  // Opening the app is the reminder: ask today's questions once per visit.
  const today = todayKey();
  const promptedKey = `nano-habits:prompted:${today}`;
  if (!state.entries[today] && !sessionStorage.getItem(promptedKey)) {
    sessionStorage.setItem(promptedKey, '1');
    openCheckin(today);
  }
}

init();
