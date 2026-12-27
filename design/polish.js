// Prototype only: switches between the current look and the polished one, and adds
// the motion from the outside (watching the real app redraw), so app code is untouched.
// In the real build this would live inside renderGrid/renderStats instead.
const root = document.documentElement;
const polished = root.classList.contains('polish');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const $ = (s) => document.querySelector(s);

document.querySelectorAll('[data-look]').forEach((a) =>
  a.setAttribute('aria-current', String(a.dataset.look === (polished ? 'polish' : 'now'))));
addEventListener('hashchange', () => location.reload());
$('#replay').addEventListener('click', () => location.reload());

// Font candidates: remembered across reloads (prototype only).
function showFont() {
  document.querySelectorAll('[data-font]').forEach((b) => {
    if (b !== root) b.setAttribute('aria-current', String(b.dataset.font === root.dataset.font));
  });
}
document.querySelectorAll('button[data-font]').forEach((b) => b.addEventListener('click', () => {
  root.dataset.font = b.dataset.font;
  localStorage.setItem('proto-font', b.dataset.font);
  showFont();
}));
showFont();

/* ---------- icons for the text-glyph buttons ---------- */

const ICONS = {
  '‹': '<path d="m15 18-6-6 6-6"/>',
  '›': '<path d="m9 18 6-6-6-6"/>',
  '×': '<path d="M18 6 6 18M6 6l12 12"/>',
  '☀': '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  '☾': '<path d="M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a6.6 6.6 0 0 0 11 11z"/>',
};
const svg = (paths) => `<svg class="ui-ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${paths}</svg>`;
const BACKUP = {
  'export backup': '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  'import backup': '<path d="M12 15V4M7 9l5-5 5 5M5 20h14"/>',
};

function swapIcons(scope = document) {
  scope.querySelectorAll('button:not(.cell), .button').forEach((b) => {
    const t = b.textContent.trim();
    if (ICONS[t]) {
      if (!b.getAttribute('aria-label')) b.setAttribute('aria-label', b.title || t);
      b.innerHTML = svg(ICONS[t]);
    } else if (BACKUP[t] && !b.querySelector('svg')) {
      b.insertAdjacentHTML('afterbegin', svg(BACKUP[t]));
    }
  });
}

/* ---------- the year: reveal on load, a wave on lens switch, a pop after check-in ---------- */

const grid = $('#grid');
const wrap = $('.grid-wrap');
let firstDraw = true;
let todayBefore = null;

// Delay each ribbon by where it sits: a diagonal wave, top-left first.
function setDelays(total) {
  const g = grid.getBoundingClientRect();
  grid.querySelectorAll('.ribbon').forEach((r) => {
    const b = r.getBoundingClientRect();
    const across = (b.left - g.left) / g.width;
    const down = (b.top - g.top) / g.height;
    r.style.setProperty('--d', `${Math.round((down * 0.55 + across * 0.45) * total)}ms`);
  });
}

function todayRibbon() {
  const cell = grid.querySelector('.cell.today');
  if (!cell) return null;
  const c = cell.getBoundingClientRect();
  const x = c.left + c.width / 2;
  const y = c.top + c.height / 2;
  return [...grid.querySelectorAll('.ribbon')].find((r) => {
    const b = r.getBoundingClientRect();
    return x >= b.left && x <= b.right && y >= b.top && y <= b.bottom;
  }) ?? null;
}
const kindOf = (r) => (r ? [...r.classList].find((k) => k !== 'ribbon') : null);

function play(cls, total, ms) {
  grid.classList.remove('reveal', 'swap');
  if (reduced.matches) return;
  setDelays(total);
  void grid.offsetWidth; // restart the animation
  grid.classList.add(cls);
  setTimeout(() => grid.classList.remove(cls), total + ms + 50);
}

function pop(ribbon) {
  if (!ribbon || reduced.matches) return;
  ribbon.classList.remove('pop');
  void ribbon.offsetWidth;
  ribbon.classList.add('pop');
  const w = wrap.getBoundingClientRect();
  const b = ribbon.getBoundingClientRect();
  const size = Math.min(b.width, b.height);
  const ring = document.createElement('span');
  ring.className = 'ring-burst';
  ring.style.cssText = `left:${b.left - w.left + (b.width - size) / 2}px;top:${b.top - w.top + (b.height - size) / 2}px;width:${size}px;height:${size}px`;
  ring.style.setProperty('--c', getComputedStyle(ribbon).getPropertyValue('--c') || 'var(--accent)');
  wrap.append(ring);
  setTimeout(() => ring.remove(), 700);
}

function onGridDrawn() {
  swapIcons();
  const now = todayRibbon();
  if (firstDraw) {
    firstDraw = false;
    grid.classList.add('shown');
    play('reveal', 520, 380);
  } else if (todayBefore === 'empty' && kindOf(now) !== 'empty') {
    pop(now); // today just got its first answers
  } else {
    play('swap', 160, 240);
  }
  todayBefore = kindOf(now);
}

/* ---------- stats: numbers count up once ---------- */

let counted = false;
function countUp(node, to, suffix, ms = 750) {
  const start = performance.now();
  const step = (t) => {
    const p = Math.min(1, (t - start) / ms);
    const eased = 1 - (1 - p) ** 3;
    node.textContent = `${Math.round(to * eased)}${suffix}`;
    if (p < 1) requestAnimationFrame(step);
  };
  node.textContent = `0${suffix}`;
  requestAnimationFrame(step);
  // frames pause in background tabs: make sure the real number always lands
  setTimeout(() => { node.textContent = `${to}${suffix}`; }, ms + 100);
}

function onStatsDrawn() {
  const stats = $('#stats');
  stats.classList.add('shown');
  swapIcons();
  if (counted || reduced.matches) return;
  counted = true;
  // the big numbers' first text node, and the % rates
  stats.querySelectorAll('.st-value').forEach((v) => {
    const t = v.firstChild;
    if (t?.nodeType === 3 && /^\d+$/.test(t.textContent)) countUp(t, Number(t.textContent), '');
  });
  stats.querySelectorAll('.st-rate').forEach((r) => {
    const m = r.textContent.match(/^(\d+)%$/);
    if (m) countUp(r, Number(m[1]), '%', 900);
  });
}

/* ---------- watch the real app ---------- */

if (polished) {
  new MutationObserver(onGridDrawn).observe(grid, { childList: true });
  new MutationObserver(onStatsDrawn).observe($('#stats'), { childList: true });
  new MutationObserver(() => swapIcons()).observe(document.body, { childList: true, subtree: true, characterData: true });
  // The app may already have drawn before this script ran.
  if (grid.children.length) onGridDrawn();
  if ($('#stats').children.length) onStatsDrawn();
  swapIcons();

  // Prototype button: show the check-in pop on today's dot.
  $('#try-pop').addEventListener('click', () => pop(todayRibbon()));
}
