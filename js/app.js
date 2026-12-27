import { QUESTIONS, HABITS } from './questions.js';
import { LENSES, lensById } from './lenses.js';
import * as store from './storage.js';
import { streak, habitTest, checkinTest } from './stats.js';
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

function renderGrid() {
  const grid = $('#grid');
  const today = todayKey();
  const { year, lens, entries } = state;
  const frag = document.createDocumentFragment();

  frag.append(el('div'));
  MONTH_INITIALS.forEach((m, i) => {
    const head = el('div', 'month', m);
    head.title = MONTH_NAMES[i];
    frag.append(head);
  });

  for (let day = 1; day <= 31; day++) {
    frag.append(el('div', 'daynum', String(day)));
    for (let month = 0; month < 12; month++) {
      if (day > daysInMonth(year, month)) {
        frag.append(el('div', 'cell none'));
        continue;
      }
      const key = toKey(year, month, day);
      const answers = entries[key];
      const cell = el('button', 'cell');
      cell.type = 'button';
      cell.dataset.date = key;

      let label = formatShort(key);
      if (key > today) {
        cell.classList.add('future');
        cell.disabled = true;
      } else if (answers) {
        const color = lens.color(answers);
        if (color) cell.style.background = color;
        else cell.classList.add('logged');
        label += ` · ${lens.describe(answers)}`;
      } else {
        label += ' · no check-in';
      }
      if (key === today) cell.classList.add('today');
      cell.title = label;
      cell.setAttribute('aria-label', label);
      frag.append(cell);
    }
  }
  grid.replaceChildren(frag);

  const legend = $('#legend');
  legend.replaceChildren(
    ...lens.legend.map(({ color, label }) => {
      const item = el('span');
      const swatch = el('i');
      swatch.style.background = color;
      item.append(swatch, label);
      return item;
    }),
    legendItem('var(--logged)', 'Not answered'),
    legendItem('var(--empty)', 'No check-in'),
  );

  $('#year-label').textContent = year;
  $('#next-year').disabled = year >= new Date().getFullYear();
  $('#prev-year').disabled = year <= 2000;
}

function legendItem(color, label) {
  const item = el('span');
  const swatch = el('i');
  swatch.style.background = color;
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
  habits.append(el('h2', '', 'Habits'));
  const table = el('table');
  const head = el('tr');
  ['Habit', 'Streak', 'Best', `Yes in ${year}`].forEach((h) => head.append(el('th', '', h)));
  table.append(head);
  for (const q of HABITS) {
    const test = habitTest(q.id);
    const { current, best } = streak(entries, test, today);
    const answered = yearKeys.filter((k) => test(entries[k]) !== null);
    const yes = answered.filter((k) => test(entries[k]) === true).length;
    const row = el('tr');
    const streakCell = el('td');
    if (current >= 3) streakCell.append(el('span', 'fire', '🔥 '));
    streakCell.append(`${current}d`);
    row.append(
      el('td', '', q.habit),
      streakCell,
      el('td', '', `${best}d`),
      el('td', '', answered.length ? `${Math.round((yes / answered.length) * 100)}%` : '–'),
    );
    table.append(row);
  }
  habits.append(table);

  $('#stats').replaceChildren(
    stat(`Days logged in ${year}`, String(logged)),
    stat('Check-in streak', `${checkins.current}d`, `Best: ${checkins.best}d`),
    stat(
      `Average mood in ${year}`,
      avgMood === null ? '–' : `${moodOpt.emoji} ${avgMood.toFixed(1)}`,
      moodOpt ? moodOpt.label : 'No mood answers yet',
    ),
    habits,
  );
}

function renderCheckinButton() {
  $('#checkin-btn').textContent = state.entries[todayKey()] ? 'Edit today' : 'Check in today';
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
    fs.append(el('legend', '', `${i + 1}. ${q.text}`));

    if (q.type === 'scale' || q.type === 'yesno') {
      const options = q.type === 'yesno'
        ? [{ value: true, label: 'Yes' }, { value: false, label: 'No' }]
        : q.options;
      const row = el('div', `choices ${q.type}`);
      for (const o of options) {
        const label = el('label', 'choice');
        const input = el('input');
        input.type = 'radio';
        input.name = q.id;
        input.value = String(o.value);
        const face = el('span');
        if (o.emoji) face.append(el('b', '', o.emoji), el('small', '', o.label));
        else face.textContent = o.label;
        if (o.emoji && o.emoji !== o.label) input.setAttribute('aria-label', o.label);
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
  $('#checkin-eyebrow').textContent = isToday ? "Today's check-in" : 'Check-in';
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

async function init() {
  buildQuestions();
  setupLensSelect();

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
