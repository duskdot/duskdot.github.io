// Date helpers. Days are keyed as local "YYYY-MM-DD" strings (never via
// toISOString, which would shift the day for anyone west/east of UTC).

export const MONTH_INITIALS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
export const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const pad = (n) => String(n).padStart(2, '0');

/** month is 0-based, like Date. */
export function toKey(year, month, day) {
  return `${year}-${pad(month + 1)}-${pad(day)}`;
}

export function dateToKey(d) {
  return toKey(d.getFullYear(), d.getMonth(), d.getDate());
}

export function todayKey() {
  return dateToKey(new Date());
}

export function parseKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(key, n) {
  const d = parseKey(key);
  d.setDate(d.getDate() + n);
  return dateToKey(d);
}

/** month is 0-based. */
export function daysInMonth(year, month) {
  return new Date(year, month + 1, 0).getDate();
}

export function formatLong(key) {
  return parseKey(key).toLocaleDateString(undefined, {
    weekday: 'long', month: 'long', day: 'numeric', year: 'numeric',
  });
}

export function formatShort(key) {
  return parseKey(key).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
