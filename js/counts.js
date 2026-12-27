// Anonymous counts for the live site, through GoatCounter (goatcounter.com): how many
// people visit, and how many reach a few moments (a first check-in, the home screen).
// No cookies, nothing stored, and never your answers, dates or notes: only a page
// name, or one of the event names below. Off on the dev server, and off for anyone
// whose browser asks not to be tracked (Global Privacy Control or Do Not Track).

/** The only things ever sent, besides "a visit". */
export const EVENTS = {
  firstCheckin: 'first-check-in',
  checkin: 'check-in', // a new day, not an edit
  installed: 'added-to-home-screen',
  reminder: 'daily-reminder',
  copySaved: 'copy-saved',
  daysMoved: 'days-moved-to-home-screen',
};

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
