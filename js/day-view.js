// The day view: what you see when you tap a day on the grid.
// Laptops: a small card that pops up next to the day. Phones: a bottom sheet.
// ← / → (or ‹ ›, or a sideways swipe on phones) walk through days, Esc or a tap
// elsewhere closes it, and the main button opens the check-in for that day.

import { QUESTIONS, HABITS } from './questions.js';
import { lensById } from './lenses.js';
import { iconSvg, uiIcon, UI_ICONS } from './icons.js';
import { sleepWord } from './checkin-model.js';
import { moodRun, ordinal, habitShortName, dayWords } from './day-model.js';
import { addDays, formatLong, formatShort, todayKey } from './dates.js';

const byId = Object.fromEntries(QUESTIONS.map((q) => [q.id, q]));
const SWIPE = 60; // px

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(className, text, onClick, label) {
  const b = el('button', className, text);
  b.type = 'button';
  if (UI_ICONS[text]) b.innerHTML = uiIcon(text); // an icon name instead of text
  b.addEventListener('click', onClick);
  if (label) b.setAttribute('aria-label', label);
  return b;
}

/**
 * @param box       the empty <section class="dv"> to draw into
 * @param options   { getEntries(): {date: answers}, isWide: MediaQueryList,
 *                    onSelect(date | null), onAction(date) }
 */
export function createDayView(box, { getEntries, isWide, onSelect, onAction }) {
  let current = null;

  /* ---------- drawing ---------- */

  function draw(key) {
    const entries = getEntries();
    const a = entries[key];
    const today = todayKey();
    const mood = a?.mood ? byId.mood.options.find((o) => o.value === a.mood) : null;
    box.style.setProperty('--c', mood ? `var(--m${mood.value})` : 'var(--muted)');
    const words = dayWords({ hasEntry: Boolean(a), isToday: key === today });

    const top = el('div', 'dv-top');
    const weekday = formatLong(key).split(',')[0].toLowerCase();
    const next = button('ghost', 'next', () => step(1), 'Next day');
    next.disabled = addDays(key, 1) > today;
    top.append(
      el('div', 'dv-date', `${weekday} · ${formatShort(key).toLowerCase()}`),
      button('ghost', 'prev', () => step(-1), 'Previous day'),
      next,
      button('ghost', 'close', close, 'Close'),
    );

    const big = el('h2', 'dv-big');
    big.id = 'dv-big';
    big.tabIndex = -1; // focus lands here on open, so the day is read out
    const parts = [el('div', 'dv-grab'), top, big];

    if (!a) {
      big.textContent = words.headline;
      parts.push(el('p', 'dv-empty', words.body));
    } else {
      if (mood) big.append('a ', el('span', '', mood.label), ' day.');
      else big.textContent = 'day noted.';
      const run = moodRun(entries, key);
      if (run >= 2) {
        const p = el('p', 'dv-run');
        p.append(el('b', '', `${ordinal(run)} ${mood.label} day`), ' in a row');
        parts.push(p);
      }
      parts.push(facts(a), habits(a));
      if (a.note) parts.push(el('p', 'dv-note', a.note));
    }

    const actions = el('div', 'dv-actions');
    actions.append(
      el('small', '', '← → days · esc'),
      button('primary', words.action, () => { const k = current; close({ refocus: false }); onAction(k); }),
    );
    parts.push(actions);

    // Redrawing replaces the buttons: keep focus on the same one (or the heading).
    const focused = box.contains(document.activeElement) ? document.activeElement : null;
    const sameLabel = focused?.getAttribute('aria-label');
    box.replaceChildren(...parts);
    if (focused) {
      const again = (sameLabel && box.querySelector(`button[aria-label="${sameLabel}"]:not(:disabled)`)) || big;
      again.focus({ preventScroll: true });
    }
  }

  function facts(a) {
    const wrap = el('div', 'dv-facts');

    const energy = el('div', 'dv-fact');
    const eRow = el('span');
    if (a.energy) {
      const bat = el('span', 'dv-battery');
      bat.style.setProperty('--e', `var(--e${a.energy})`);
      for (let i = 1; i <= 5; i++) bat.append(el('i', i <= a.energy ? 'f' : ''));
      bat.setAttribute('aria-hidden', 'true');
      eRow.append(bat, byId.energy.options.find((o) => o.value === a.energy).label);
    } else eRow.append(el('span', 'muted', 'not answered'));
    energy.append(el('small', '', 'energy'), eRow);

    const sleep = el('div', 'dv-fact');
    const sRow = el('span');
    if (typeof a.sleepHours === 'number') {
      const moon = el('i', 'dv-moon');
      moon.style.setProperty('--z', lensById('sleep').look(a).color);
      sRow.append(moon, `${a.sleepHours}h`, el('span', 'muted', sleepWord(a.sleepHours)));
    } else sRow.append(el('span', 'muted', 'not answered'));
    sleep.append(el('small', '', 'sleep'), sRow);

    wrap.append(energy, sleep);
    return wrap;
  }

  function habits(a) {
    const wrap = el('ul', 'dv-habits');
    wrap.setAttribute('aria-label', 'Habits');
    for (const q of HABITS) {
      const v = a[q.id];
      const item = el('li', `dv-hb ${v === true ? 'yes' : v === false ? 'no' : ''}`);
      item.style.setProperty('--h', `var(--h-${q.id})`);
      const orb = el('span', 'dv-orb');
      orb.innerHTML = iconSvg(q.id);
      item.append(orb, el('span', '', habitShortName(q)));
      item.setAttribute('aria-label', `${q.habit}: ${v === true ? 'yes' : v === false ? 'no' : 'not answered'}`);
      wrap.append(item);
    }
    return wrap;
  }

  /* ---------- placing ---------- */

  const cellFor = (key) => document.querySelector(`.cell[data-date="${key}"]`);

  // Laptops: next to the day (below it, or above if there's no room).
  // Phones: a sheet; scroll so the day stays visible above it.
  function place() {
    box.style.left = '';
    box.style.top = '';
    const cell = cellFor(current)?.getBoundingClientRect();
    if (!cell) return;
    if (isWide.matches) {
      const gap = 12;
      const { width, height } = box.getBoundingClientRect();
      let top = cell.bottom + gap;
      if (top + height > innerHeight - 8) top = Math.max(8, cell.top - gap - height);
      const left = Math.min(Math.max(8, cell.left + cell.width / 2 - width / 2), innerWidth - width - 8);
      box.style.top = `${top}px`;
      box.style.left = `${left}px`;
    } else {
      const sheetTop = innerHeight - box.offsetHeight; // where it ends up, not mid-slide
      const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
      if (cell.bottom > sheetTop - 12) scrollBy({ top: cell.bottom - sheetTop + 40, behavior });
      else if (cell.top < 70) scrollBy({ top: cell.top - 90, behavior });
    }
  }

  /* ---------- opening, walking, closing ---------- */

  // focus: move focus into the day (its heading). Off when walking the grid by keyboard.
  function open(key, { focus = true } = {}) {
    const wasOpen = Boolean(current);
    current = key;
    draw(key);
    box.hidden = false;
    box.classList.toggle('stay', wasOpen); // no entrance animation when walking day to day
    document.body.classList.add('dv-open');
    onSelect(key);
    place();
    if (focus && !box.contains(document.activeElement)) box.querySelector('#dv-big')?.focus({ preventScroll: true });
  }

  function step(dir) {
    if (!current) return;
    const next = addDays(current, dir);
    if (next > todayKey() || next.slice(0, 4) !== current.slice(0, 4)) return;
    open(next);
  }

  function close({ refocus = true } = {}) {
    if (!current) return;
    const was = current;
    current = null;
    box.hidden = true;
    document.body.classList.remove('dv-open');
    onSelect(null);
    if (refocus) cellFor(was)?.focus({ preventScroll: true });
  }

  /** Redraw after the data changes (e.g. a save), keeping the same day open. */
  function refresh() {
    if (current) {
      draw(current);
      onSelect(current);
      place();
    }
  }

  /* ---------- input ---------- */

  document.addEventListener('keydown', (e) => {
    if (!current || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    if (document.querySelector('dialog[open]') || e.target.closest?.('.lenses, input, select, textarea')) return;
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
  });

  // A tap or click anywhere else closes it (tapping another day switches instead).
  document.addEventListener('pointerdown', (e) => {
    if (!current || box.contains(e.target) || e.target.closest('.cell')) return;
    if (e.target.closest('dialog')) return;
    close({ refocus: false });
  });

  // Phones: swipe the sheet sideways to change day.
  let swipeX = null;
  box.addEventListener('pointerdown', (e) => { if (!isWide.matches) swipeX = e.clientX; });
  box.addEventListener('pointerup', (e) => {
    if (swipeX === null) return;
    const dx = e.clientX - swipeX;
    swipeX = null;
    if (Math.abs(dx) > SWIPE) step(dx < 0 ? 1 : -1);
  });
  box.addEventListener('pointercancel', () => { swipeX = null; });

  addEventListener('resize', () => current && place());
  addEventListener('scroll', () => current && isWide.matches && place(), { passive: true });

  return {
    open,
    close,
    refresh,
    get current() { return current; },
  };
}
