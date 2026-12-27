// Where things go in the year grid.
// Vertical (phones): one column per month, days run down.
// Sideways (wider screens): one row per month, days run left to right.
// Grid line 1 holds the labels, so month m is line m + 2 and day d is line d + 1.

/** Days that get a number beside the grid; the rest stay quiet. */
export const LABELED_DAYS = [1, 5, 10, 15, 20, 25, 31];

export const dayLabel = (day) => (LABELED_DAYS.includes(day) ? String(day) : '');

/**
 * Grid placement for something `span` days long starting on `day` (1-based) of
 * `month` (0-based). Month -1 is the day-label lane; day 0 is the month-label lane.
 */
export function gridArea(month, day, span = 1, sideways = false) {
  const across = String(month + 2);
  const along = `${day + 1} / span ${span}`;
  return sideways ? { gridRow: across, gridColumn: along } : { gridColumn: across, gridRow: along };
}

/**
 * Keyboard moves in the grid: where `keyName` goes from day `key`, or null to
 * stay put. Arrows follow the layout (along a month and across months), Home
 * and End go to the month's first and last day, Page Up/Down change month.
 * Moves stay in the same year and never go past today.
 */
export function gridStep(key, keyName, sideways, today) {
  const year = Number(key.slice(0, 4));
  const month = Number(key.slice(5, 7)) - 1;
  const day = Number(key.slice(8));
  const pad = (n) => String(n).padStart(2, '0');
  const keyOf = (m, d) => `${year}-${pad(m + 1)}-${pad(d)}`;
  const length = (m) => new Date(year, m + 1, 0).getDate();
  const alongBy = (n) => {
    const m = month + Math.sign(n) * (day + n > length(month) || day + n < 1 ? 1 : 0);
    if (m < 0 || m > 11) return null;
    if (m === month) return keyOf(month, day + n);
    return n > 0 ? keyOf(m, 1) : keyOf(m, length(m));
  };
  const acrossBy = (n) => {
    const m = month + n;
    return m < 0 || m > 11 ? null : keyOf(m, Math.min(day, length(m)));
  };
  const moves = {
    ArrowRight: sideways ? () => alongBy(1) : () => acrossBy(1),
    ArrowLeft: sideways ? () => alongBy(-1) : () => acrossBy(-1),
    ArrowDown: sideways ? () => acrossBy(1) : () => alongBy(1),
    ArrowUp: sideways ? () => acrossBy(-1) : () => alongBy(-1),
    Home: () => keyOf(month, 1),
    End: () => keyOf(month, length(month)),
    PageUp: () => acrossBy(-1),
    PageDown: () => acrossBy(1),
  };
  let next = moves[keyName]?.() ?? null;
  if (next && next > today) next = today.startsWith(`${year}-`) ? today : null;
  return next === key ? null : next;
}
