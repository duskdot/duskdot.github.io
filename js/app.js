import { QUESTIONS, HABITS } from './questions.js';
import { LENSES, lensById } from './lenses.js';
import * as store from './storage.js';
import { streak, habitTest, checkinTest } from './stats.js';
import { ribbonSegments } from './ribbons.js';
import {
  MONTH_INITIALS, MONTH_NAMES, toKey, todayKey, daysInMonth, formatLong, formatShort,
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
  editing: null,
};

/* ---------------- grid ---------------- */

/** Places a grid child at a month column and day row (both 1-based day, 0-based month). */
function place(node, month, day, span = 1) {
  node.style.gridColumn = month + 2;
  node.style.gridRow = `${day + 1} / span ${span}`;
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

  MONTH_INITIALS.forEach((m, i) => {
    const head = el('div', 'month', m);
    head.title = MONTH_NAMES[i];
    head.style.gridColumn = i + 2;
    head.style.gridRow = 1;
    frag.append(head);
  });
  for (let day = 1; day <= 31; day++) {
    frag.append(place(el('div', 'daynum', String(day)), -1, day));
  }

  for (let month = 0; month < 12; month++) {
    const keys = [];
    for (let day = 1; day <= daysInMonth(year, month); day++) keys.push(toKey(year, month, day));

    for (const seg of ribbonSegments(keys.map((k) => dayLook(k, today)))) {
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

  const legend = $('#legend');
  legend.replaceChildren(
    ...lens.legend.map(({ color, label, ring }) => legendItem(color, label, ring)),
    legendItem('var(--logged)', 'not answered'),
    legendItem('var(--empty)', 'no check-in'),
  );

  $('#year-label').textContent = year;
  $('#next-year').disabled = year >= new Date().getFullYear();
  $('#prev-year').disabled = year <= 2000;
}

function legendItem(color, label, ring = false) {
  const item = el('span');
  const swatch = el('i', ring ? 'ring' : '');
  if (!ring) swatch.style.background = color;
  item.append(swatch, label);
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

/* ---------------- check-in form ---------------- */

function buildQuestions() {
  const wrap = $('#questions');
  QUESTIONS.forEach((q, i) => {
    const fs = el('fieldset', 'q');
    fs.dataset.id = q.id;
    const legend = el('legend');
    legend.append(el('span', 'num', `${String(i + 1).padStart(2, '0')} /`), q.text);
    fs.append(legend);

    if (q.type === 'scale' || q.type === 'yesno') {
      // Each answer lights up in the color it will paint the grid with.
      const ramp = q.id === 'energy' ? 'e' : 'm';
      const options = q.type === 'yesno'
        ? [
          { value: true, label: 'yes', className: 'yes', color: `var(--h-${q.id})` },
          { value: false, label: 'no', className: 'no', color: 'var(--no-ring)' },
        ]
        : q.options.map((o) => ({ ...o, color: `var(--${ramp}${o.value})` }));
      const row = el('div', `choices ${q.type} ${q.id}`);
      for (const o of options) {
        const label = el('label', `choice ${o.className ?? ''}`);
        label.style.setProperty('--c', o.color);
        const input = el('input');
        input.type = 'radio';
        input.name = q.id;
        input.value = String(o.value);
        const face = el('span');
        if (o.emoji) face.append(el('b', '', o.emoji), el('small', '', o.label));
        else face.textContent = o.label;
        if (o.emoji && o.emoji !== o.label) {
          input.setAttribute('aria-label', o.hint ? `${o.label} (${o.hint})` : o.label);
          if (o.hint) label.title = o.hint;
        }
        label.append(input, face);
        row.append(label);
      }
      fs.append(row);
    } else if (q.type === 'number') {
      const row = el('div', 'number-row');
      const input = el('input');
      input.type = 'number';
      input.name = q.id;
      input.inputMode = 'decimal';
      Object.assign(input, { min: q.min, max: q.max, step: q.step, placeholder: q.placeholder ?? '' });
      input.setAttribute('aria-label', q.text);
      row.append(input, el('span', 'unit', 'hours'));
      fs.append(row);
    } else {
      const input = el('input');
      input.type = 'text';
      input.name = q.id;
      input.maxLength = q.maxLength ?? 140;
      input.placeholder = q.placeholder ?? '';
      input.setAttribute('aria-label', q.text);
      fs.append(input);
    }
    wrap.append(fs);
  });

  // Let a second tap on a selected choice clear it, so any answer can be undone.
  let lastChecked = {};
  wrap.addEventListener('pointerdown', (e) => {
    const input = e.target.closest('.choice')?.querySelector('input');
    if (input) lastChecked = { name: input.name, value: input.value, was: input.checked };
  });
  wrap.addEventListener('click', (e) => {
    const input = e.target.closest('.choice input');
    if (input && lastChecked.was && lastChecked.name === input.name && lastChecked.value === input.value) {
      input.checked = false;
      lastChecked = {};
    }
  });
}

function fillForm(answers = {}) {
  const form = $('#checkin-form');
  for (const q of QUESTIONS) {
    const v = answers[q.id];
    if (q.type === 'scale' || q.type === 'yesno') {
      form.querySelectorAll(`input[name="${q.id}"]`).forEach((input) => {
        input.checked = v !== undefined && input.value === String(v);
      });
    } else {
      form.elements[q.id].value = v ?? '';
    }
  }
}

function readForm() {
  const form = $('#checkin-form');
  const answers = {};
  for (const q of QUESTIONS) {
    if (q.type === 'scale' || q.type === 'yesno') {
      const checked = form.querySelector(`input[name="${q.id}"]:checked`);
      if (checked) answers[q.id] = q.type === 'yesno' ? checked.value === 'true' : Number(checked.value);
    } else if (q.type === 'number') {
      const raw = form.elements[q.id].value;
      const n = parseFloat(raw);
      if (raw !== '' && Number.isFinite(n)) answers[q.id] = Math.min(q.max, Math.max(q.min, n));
    } else {
      const text = form.elements[q.id].value.trim();
      if (text) answers[q.id] = text;
    }
  }
  return answers;
}

function openCheckin(date) {
  state.editing = date;
  const isToday = date === todayKey();
  $('#checkin-eyebrow').textContent = isToday ? "today's check-in" : 'check-in';
  $('#checkin-date').textContent = formatLong(date);
  $('#delete-btn').hidden = !state.entries[date];
  fillForm(state.entries[date]);
  $('#questions').scrollTop = 0;
  $('#checkin').showModal();
}

async function saveCheckin(e) {
  e.preventDefault();
  const answers = readForm();
  if (!Object.keys(answers).length) {
    toast('Answer at least one question to save the day.');
    return;
  }
  try {
    await store.saveEntry(state.editing, answers);
  } catch (err) {
    toast(err.message);
    return;
  }
  $('#checkin').close();
  await reload();
  toast(state.editing === todayKey() ? 'Saved. See you tomorrow!' : `Saved ${formatShort(state.editing)}.`);
}

async function clearDay() {
  const date = state.editing;
  if (!confirm(`Clear all answers for ${formatLong(date)}?`)) return;
  try {
    await store.deleteEntry(date);
  } catch (err) {
    toast(err.message);
    return;
  }
  $('#checkin').close();
  await reload();
  toast(`Cleared ${formatShort(date)}.`);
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

function setupLensSelect() {
  const select = $('#lens-select');
  const habits = el('optgroup');
  habits.label = 'Habits';
  for (const lens of LENSES) {
    const opt = el('option', '', lens.label);
    opt.value = lens.id;
    (lens.group === 'Habits' ? habits : select).append(opt);
  }
  select.append(habits);
  select.value = state.lens.id;
  select.addEventListener('change', () => {
    state.lens = lensById(select.value);
    store.setPrefs({ lens: state.lens.id });
    renderGrid();
  });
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
  buildQuestions();
  setupLensSelect();
  setupThemeToggle();

  $('#grid').addEventListener('click', (e) => {
    const cell = e.target.closest('.cell[data-date]');
    if (cell && !cell.disabled) openCheckin(cell.dataset.date);
  });
  $('#checkin-btn').addEventListener('click', () => {
    state.year = new Date().getFullYear();
    render();
    openCheckin(todayKey());
  });
  $('#prev-year').addEventListener('click', () => { state.year--; render(); });
  $('#next-year').addEventListener('click', () => { state.year++; render(); });
  $('#checkin-form').addEventListener('submit', saveCheckin);
  $('#cancel-btn').addEventListener('click', () => $('#checkin').close());
  $('#delete-btn').addEventListener('click', clearDay);
  $('#export-btn').addEventListener('click', exportBackup);
  $('#import-input').addEventListener('change', importBackup);

  await reload();

  // Opening the app is the reminder: ask today's questions once per visit.
  const today = todayKey();
  const promptedKey = `nano-habits:prompted:${today}`;
  if (!state.entries[today] && !sessionStorage.getItem(promptedKey)) {
    sessionStorage.setItem(promptedKey, '1');
    openCheckin(today);
  }
}

init();
