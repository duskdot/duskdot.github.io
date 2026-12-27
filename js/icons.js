// Line icons for each habit (24×24, drawn with the current text color).
// Used on the check-in cards instead of emoji.

export const HABIT_ICONS = {
  wokeOnTime: '<path d="M3 18h18"/><path d="M7 18a5 5 0 0 1 10 0"/><path d="M12 6v3M5.6 9.6l1.8 1.8M18.4 9.6l-1.8 1.8M2.5 14.5h2.5M19 14.5h2.5"/>',
  water: '<path d="M12 3c3.6 4.3 6 7.5 6 10.6a6 6 0 0 1-12 0C6 10.5 8.4 7.3 12 3z"/><path d="M9.3 14.2a2.8 2.8 0 0 0 2.7 2.8"/>',
  exercise: '<path d="M2.5 12h4l2.2-5.5 4.3 11 2.3-5.5h6.2"/>',
  meals: '<path d="M5 19.5C4.6 11 9.5 5.6 19.5 4.5 20 13.6 14.8 19 6.2 19.4"/><path d="M5 19.5 13 11.5"/>',
  screen: '<rect x="7" y="2.5" width="10" height="19" rx="2.6"/><path d="M14.2 9.8a2.7 2.7 0 1 1-3-3.3 2.1 2.1 0 0 0 3 3.3z"/><path d="M10.5 18.5h3"/>',
  connect: '<path d="M4 5.5h9.5a2 2 0 0 1 2 2V12a2 2 0 0 1-2 2H9l-3.2 2.8V14H4a2 2 0 0 1-2-2V7.5a2 2 0 0 1 2-2z"/><path d="M15.5 9H20a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-1.3v2.6L15.8 17H12"/>',
};

export function iconSvg(id) {
  return `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${HABIT_ICONS[id] ?? ''}</svg>`;
}
