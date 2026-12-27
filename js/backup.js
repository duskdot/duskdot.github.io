// Saving a copy of your year and bringing one back (see design/backup.html).
//
// A copy is one .html file: a page that shows your year as dots when you open
// it anywhere, with the data itself inside it, so "bring in a copy" can read it
// back. Plain .json copies (older exports) are read too.
// Kept free of the DOM so it can be tested.

import { QUESTIONS } from './questions.js';
import { MONTH_NAMES, toKey, daysInMonth, formatShort } from './dates.js';

export const FORMAT = 1; // the backup format this version writes and understands
const DATA_ID = 'nano-habits-data';
const DAY_MS = 864e5;

const MOOD = QUESTIONS.find((q) => q.id === 'mood');
const short = (key) => formatShort(key).toLowerCase();

/** The file name for a copy saved on `today` ("YYYY-MM-DD"). */
export const copyName = (today, ext = 'html') => `nano-habits-${today}.${ext}`;

/* ---------- writing a copy ---------- */

/**
 * The page: every year with check-ins as rows of dots colored by mood, newest
 * year first, then the data in a <script type="application/json"> block.
 * data: the store's export ({ app, version, exportedAt, entries }).
 * colors: { bg, ink, muted, empty, moods: [5 colors] } so it looks like the app did.
 */
export function pageCopy(data, colors, today) {
  const days = Object.entries(data.entries).filter(([, e]) => !e.deleted);
  const years = [...new Set(days.map(([k]) => Number(k.slice(0, 4))))].sort((a, b) => b - a);
  const answers = Object.fromEntries(days.map(([k, e]) => [k, e.answers]));
  const dot = (a) => (a?.mood ? `<i style="background:${colors.moods[a.mood - 1]}"></i>` : a ? '<i class="l"></i>' : '<i></i>');

  const grids = years.map((year) => {
    const rows = MONTH_NAMES.map((name, m) => {
      let cells = '';
      for (let d = 1; d <= daysInMonth(year, m); d++) cells += dot(answers[toKey(year, m, d)]);
      return `<div class="m"><b>${name.slice(0, 3).toLowerCase()}</b>${cells}</div>`;
    }).join('');
    return `<h2>${year}</h2>${rows}`;
  }).join('');

  const key = MOOD.options.map((o, i) => `<span><i style="background:${colors.moods[i]}"></i>${o.label}</span>`).join('')
    + '<span><i class="l"></i>no mood</span>';
  // "<" can't appear raw inside the script block, or "</script>" in a note would end it
  const json = JSON.stringify(data).replace(/</g, '\\u003c');
  const n = days.length;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>nano habits · a copy from ${short(today)}</title>
<style>
body{margin:0;padding:24px;font:14px/1.5 ui-monospace,Menlo,Consolas,monospace;background:${colors.bg};color:${colors.ink}}
h1{font-size:20px;margin:0 0 4px}h2{font-size:14px;margin:22px 0 8px}p{color:${colors.muted};margin:0;max-width:60ch}
.m{display:flex;gap:3px;align-items:center;margin-bottom:3px}.m b{width:34px;flex:none;font-weight:400;color:${colors.muted};font-size:11px}
i{width:10px;height:10px;border-radius:50%;background:${colors.empty};flex:none;display:inline-block}i.l{background:${colors.muted}}
.k{display:flex;gap:14px;flex-wrap:wrap;margin-top:18px;color:${colors.muted};font-size:12px}.k span{display:flex;gap:6px;align-items:center}
</style>
</head>
<body>
<h1>one dot a day</h1>
<p>a copy of your nano habits from ${short(today)}: ${n} check-in${n === 1 ? '' : 's'}, colored by mood. to bring it back, open nano habits and choose "bring in a copy", then pick this file.</p>
${grids}
<div class="k">${key}</div>
<script type="application/json" id="${DATA_ID}">${json}</script>
</body>
</html>
`;
}

/** One row per day, for spreadsheets: date, then every question. */
export function toCsv(entries) {
  const cell = (v) => {
    if (v === undefined || v === null) return '';
    if (typeof v === 'boolean') return v ? 'yes' : 'no';
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const head = ['date', ...QUESTIONS.map((q) => q.id)].join(',');
  const rows = Object.keys(entries).sort().map((k) => [k, ...QUESTIONS.map((q) => cell(entries[k][q.id]))].join(','));
  return `${[head, ...rows].join('\n')}\n`;
}

/* ---------- reading a copy ---------- */

/**
 * The backup inside a file's text: a page copy or plain JSON. Throws an Error
 * with a message fit to show when it isn't a copy, or is from a newer version.
 */
export function readCopy(text) {
  let raw = text.trim();
  if (!raw.startsWith('{')) {
    const found = raw.match(new RegExp(`<script[^>]*id="${DATA_ID}"[^>]*>([\\s\\S]*?)</script>`));
    if (!found) throw new Error("that's not a nano habits copy.");
    raw = found[1];
  }
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new Error("that's not a nano habits copy.");
  }
  if (!data || data.app !== 'nano-habits' || typeof data.entries !== 'object' || data.entries === null) {
    throw new Error("that's not a nano habits copy.");
  }
  if (Number(data.version) > FORMAT) throw new Error('this copy is from a newer nano habits. reload the page to update, then try again.');
  return data;
}

/**
 * What bringing a copy in would do, day by day (the same rule as the merge:
 * the newer edit wins). mine and theirs are the store's raw entries.
 * Returns { days, first, last, fresh, newer, same, older, take }.
 */
export function compareCopy(mine, theirs) {
  const out = { days: 0, first: null, last: null, fresh: 0, newer: 0, same: 0, older: 0 };
  for (const [k, e] of Object.entries(theirs)) {
    if (!e || typeof e !== 'object') continue;
    const here = mine[k];
    if (!e.deleted) {
      out.days++;
      if (!out.first || k < out.first) out.first = k;
      if (!out.last || k > out.last) out.last = k;
    }
    const at = Number(e.updatedAt) || 0;
    if (!here) {
      if (!e.deleted) out.fresh++;
    } else if (at > here.updatedAt) out.newer++;
    else if (at < here.updatedAt) out.older++;
    else if (!e.deleted) out.same++;
  }
  out.take = out.fresh + out.newer;
  return out;
}

/* ---------- when to mention it ---------- */

/** Days since the last copy (null if never) and check-ins saved or edited since. */
export function sinceCopy(entries, lastCopyAt, now) {
  const live = Object.values(entries).filter((e) => !e.deleted);
  if (!lastCopyAt) return { days: null, newSince: live.length };
  return {
    days: Math.max(0, Math.floor((now - lastCopyAt) / DAY_MS)),
    newSince: live.filter((e) => e.updatedAt > lastCopyAt).length,
  };
}

const span = (days) => (days < 14 ? `${days} days` : `${Math.round(days / 7)} weeks`);
const ago = (days) => (days === 0 ? 'today' : days === 1 ? 'yesterday' : `${span(days)} ago`);

/** The line in the data section: { tone: 'none' | 'ok' | 'due', text, sub }. */
export function copyStatus({ days, newSince }) {
  const since = `${newSince} check-in${newSince === 1 ? '' : 's'}`;
  if (days === null) return { tone: 'none', text: 'no copy saved yet.', sub: newSince ? `${since} only in this browser` : '' };
  if (days < 7 || newSince === 0) return { tone: 'ok', text: `copy saved ${ago(days)}.`, sub: newSince ? `${since} since` : 'nothing new since' };
  return { tone: 'due', text: `last copy ${ago(days)}.`, sub: `${since} since` };
}

export const NUDGE_EVERY = 7; // days: at most once a week, and only with something new

/**
 * Whether the gentle line above the grid asks for a copy: after a week of
 * check-ins with no copy, or a week since the last one with new check-ins
 * since; at most once a week; never once you've said to stop.
 */
export function nudgeDue({ count, days, newSince, nudgedAt, now, off }) {
  if (off || newSince === 0 || count < NUDGE_EVERY) return false;
  if (days !== null && days < NUDGE_EVERY) return false;
  return !nudgedAt || now - nudgedAt >= NUDGE_EVERY * DAY_MS;
}

/** The nudge's words, in the headline's shape. */
export function nudgeWords({ days, newSince }) {
  if (days === null) {
    return {
      headline: 'your year lives only here.',
      accent: 'only here',
      sub: `${newSince} check-ins and no copy yet. one file keeps them safe if this browser forgets.`,
    };
  }
  return {
    headline: `${span(days)} since your last copy.`,
    accent: 'your last copy',
    sub: `${newSince} check-in${newSince === 1 ? '' : 's'} since then. one file keeps them safe.`,
  };
}
