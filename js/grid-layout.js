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
