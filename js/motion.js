// Motion helpers. Timing follows Material 3 / NN/g guidance: small feedback
// ~100 ms, things arriving 250–400 ms, and the whole year's entrance under
// a second so it never feels slow on a daily visit. Reduced motion is handled
// in CSS (animations off); countUp checks it too.

/**
 * How long a ribbon waits before animating, so the year arrives as one
 * diagonal wave from the top-left. month is 0-based, day is the 1-based
 * first day of the ribbon. On laptops months are rows; on phones they're columns.
 */
export function waveDelay(month, day, sideways, total) {
  const m = month / 11;
  const d = (day - 1) / 30;
  const down = sideways ? m : d;
  const across = sideways ? d : m;
  return Math.round((down * 0.55 + across * 0.45) * total);
}

/**
 * Which motion a grid redraw gets:
 *  - 'reveal' the first time the grid is drawn
 *  - 'pop' when today just got its first answers (today's dot was empty, or
 *    "before you started" on the very first check-in)
 *  - otherwise whatever the caller asked for ('wave' for a lens or year switch), or 'none'
 */
export function gridMotion({ first, todayBefore, todayAfter, requested = 'none' }) {
  if (first) return 'reveal';
  const wasBlank = todayBefore === 'empty' || todayBefore === 'before'; // 'before': your very first check-in
  const isBlank = !todayAfter || ['empty', 'before', 'future'].includes(todayAfter);
  if (wasBlank && !isBlank) return 'pop';
  return requested;
}

/** The value shown at progress p (0..1) of a count-up: fast start, gentle landing. */
export function countUpValue(to, p) {
  const t = Math.min(1, Math.max(0, p));
  return Math.round(to * (1 - (1 - t) ** 3));
}

/** Count a text node up from 0 to `to`. Always lands on the real number, even if frames pause. */
export function countUp(node, to, suffix = '', ms = 750) {
  if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const start = performance.now();
  const step = (now) => {
    const p = (now - start) / ms;
    node.textContent = `${countUpValue(to, p)}${suffix}`;
    if (p < 1) requestAnimationFrame(step);
  };
  node.textContent = `0${suffix}`;
  requestAnimationFrame(step);
  setTimeout(() => { node.textContent = `${to}${suffix}`; }, ms + 100); // background tabs pause frames
}
