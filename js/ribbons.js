// Ribbons: in each month column, consecutive days painted the same color
// join into one capsule, so streaks and good (or rough) stretches flow
// together. Every other day stays its own dot.
//
// `days` is one month, in order: [{ kind, color? }, ...] where kind is
// 'fill' | 'ring' | 'logged' | 'empty' | 'future'.
// Returns segments: [{ start, length, kind, color }] with `start` 0-based.

export function ribbonSegments(days) {
  const segments = [];
  days.forEach((day, i) => {
    const last = segments[segments.length - 1];
    if (day.kind === 'fill' && last?.kind === 'fill' && last.color === day.color) {
      last.length++;
    } else {
      segments.push({ start: i, length: 1, kind: day.kind, color: day.color });
    }
  });
  return segments;
}
