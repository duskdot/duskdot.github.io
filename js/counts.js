// Anonymous counts for the live site, through GoatCounter (goatcounter.com): how many
// people visit, and how many reach a few moments (a first check-in, a 7-day streak,
// the home screen, a daily reminder). No cookies, and never your answers, dates or
// notes: only a page name, or one of the event names below. Off on the dev server,
// and off for anyone whose browser asks not to be tracked (Global Privacy Control or
// Do Not Track). The dashboard: https://nanohabits.goatcounter.com

/** The only things ever sent, besides "a visit". Grouped by what they're about. */
export const EVENTS = {
  firstCheckin: 'check-in/first',
  checkin: 'check-in/new-day', // not an edit
  sheetFromData: 'sheet/opened-from-data', // (sheet/shown-1, -3, -10, -later: see sheetShown)
  homeScreenTapped: 'sheet/home-screen-tapped',
  reminderTapped: 'sheet/reminder-tapped',
  notNow: 'sheet/not-now',
  installed: 'install/added',
  installDismissed: 'install/prompt-dismissed',
  reminderFile: 'reminder/calendar-file',
  reminderGoogle: 'reminder/google-calendar',
  daysCopied: 'move/days-copied',
  daysPasted: 'move/days-pasted',
  startFresh: 'move/start-fresh',
  copySaved: 'copy/saved',
  // (streak/3 … streak/365 and days/7 … days/365: see marks)
};

/** Which check-in brought the sheet up: 1, 3, 10, or "later" for people already past those. */
export const sheetShown = (count, moments) => `sheet/shown-${moments.includes(count) ? count : 'later'}`;

/**
 * Milestones, counted once per person: "how many people have reached a 7-day streak",
 * "how many have 30 days". Check-in streak lengths and total check-ins.
 */
export const STREAK_MARKS = [3, 7, 14, 30, 100, 365];
export const DAY_MARKS = [7, 30, 100, 365];
export const markEvent = (kind, n) => `${kind}/${n}`;

/** Marks this value has reached that haven't been counted yet. */
export function newMarks(value, marks, counted = []) {
  return marks.filter((m) => value >= m && !counted.includes(m));
}

/** Where a visit counts: the browser tab or the home screen app (nothing else about you). */
export const visitPath = (standalone) => (standalone ? '/home-screen' : '/');

/** GoatCounter's pixel URL for a visit or an event. endpoint: "https://CODE.goatcounter.com/count" */
export function countUrl(endpoint, { path, event = false, title = 'nano habits', rnd = Math.random().toString(36).slice(2, 8) }) {
  const q = new URLSearchParams({ p: path, t: title });
  if (event) q.set('e', 'true');
  q.set('rnd', rnd); // no cached repeats
  return `${endpoint}?${q}`;
}

/** Count only on the live site, with a site code set, for people who haven't opted out. */
export function shouldCount({ live, endpoint, gpc, dnt }) {
  return Boolean(live && endpoint && /^https:\/\/[a-z0-9-]+\.goatcounter\.com\/count$/.test(endpoint) && !gpc && dnt !== '1');
}
