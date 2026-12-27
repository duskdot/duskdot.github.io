// All reading and writing of check-ins goes through this module.
//
// v1 keeps everything in localStorage. The API is async and each day is its
// own record with an `updatedAt` time, so a later version can sync these same
// records to a server (newest edit wins) without changing the rest of the app.
// Deleting a day leaves a small "deleted" marker for the same reason.

const KEY = 'nano-habits:v1';
const PREFS_KEY = 'nano-habits:prefs';
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

let db = null;

const fresh = () => ({ version: 1, entries: {} });

function sanitizeAnswers(answers) {
  const out = {};
  if (!answers || typeof answers !== 'object') return out;
  for (const [k, v] of Object.entries(answers)) {
    if (typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v))) out[k] = v;
    else if (typeof v === 'string' && v.trim()) out[k] = v.slice(0, 500);
  }
  return out;
}

function normalize(obj) {
  const out = fresh();
  const src = obj && obj.entries && typeof obj.entries === 'object' ? obj.entries : {};
  for (const [date, e] of Object.entries(src)) {
    if (!DATE_RE.test(date) || !e || typeof e !== 'object') continue;
    const updatedAt = Number.isFinite(e.updatedAt) ? e.updatedAt : 0;
    out.entries[date] = e.deleted
      ? { deleted: true, updatedAt }
      : { answers: sanitizeAnswers(e.answers), updatedAt };
  }
  return out;
}

function load() {
  if (db) return db;
  try {
    const raw = localStorage.getItem(KEY);
    db = raw ? normalize(JSON.parse(raw)) : fresh();
  } catch {
    db = fresh();
  }
  return db;
}

/** Applies `change` to the data and saves it; undoes the change if saving fails. */
function commit(change) {
  load();
  const before = JSON.stringify(db);
  change(db);
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
  } catch (err) {
    db = JSON.parse(before);
    throw new Error('Could not save: this browser is blocking storage or is out of space.');
  }
}

/** { 'YYYY-MM-DD': answers } for every day that has a check-in. */
export async function getAll() {
  const out = {};
  for (const [date, e] of Object.entries(load().entries)) {
    if (!e.deleted) out[date] = e.answers;
  }
  return out;
}

export async function saveEntry(date, answers) {
  commit((d) => {
    d.entries[date] = { answers: sanitizeAnswers(answers), updatedAt: Date.now() };
  });
}

export async function deleteEntry(date) {
  commit((d) => {
    d.entries[date] = { deleted: true, updatedAt: Date.now() };
  });
}

export async function exportData() {
  return {
    app: 'nano-habits',
    version: 1,
    exportedAt: new Date().toISOString(),
    entries: load().entries,
  };
}

/** Merges a backup into this browser; for each day the newer edit wins. Returns days changed. */
export async function importData(obj) {
  if (!obj || obj.app !== 'nano-habits' || typeof obj.entries !== 'object') {
    throw new Error("That file isn't a Nano Habits backup.");
  }
  const incoming = normalize(obj).entries;
  let changed = 0;
  commit((d) => {
    for (const [date, e] of Object.entries(incoming)) {
      const current = d.entries[date];
      if (!current || e.updatedAt > current.updatedAt) {
        d.entries[date] = e;
        changed++;
      }
    }
  });
  return changed;
}

export function getPrefs() {
  try {
    return JSON.parse(localStorage.getItem(PREFS_KEY)) || {};
  } catch {
    return {};
  }
}

export function setPrefs(prefs) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify({ ...getPrefs(), ...prefs }));
  } catch {
    /* preferences are optional */
  }
}
