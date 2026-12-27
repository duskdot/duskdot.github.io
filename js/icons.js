// Line icons (24×24, drawn with the current text color): one per habit, used
// instead of emoji, plus the few interface icons. Same round 2px strokes throughout.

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

export const UI_ICONS = {
  prev: '<path d="m15 18-6-6 6-6"/>',
  next: '<path d="m9 18 6-6-6-6"/>',
  close: '<path d="M18 6 6 18M6 6l12 12"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a6.6 6.6 0 0 0 11 11z"/>',
  download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  upload: '<path d="M12 15V4M7 9l5-5 5 5M5 20h14"/>',
  shield: '<path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"/>',
  home: '<path d="M3 11 12 4l9 7"/><path d="M5 10v9h14v-9"/>',
  bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  share: '<path d="M12 3v12"/><path d="m8 7 4-4 4 4"/><path d="M6 11H5v10h14V11h-1"/>',
  arrowDown: '<path d="M12 4v15M6 13l6 6 6-6"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  paste: '<rect x="6" y="4" width="12" height="17" rx="2"/><path d="M9 4h6v3H9z"/>',
  check: '<path d="m5 12 5 5 9-10"/>',
};

export function uiIcon(name) {
  return `<svg class="ui-ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${UI_ICONS[name] ?? ''}</svg>`;
}
