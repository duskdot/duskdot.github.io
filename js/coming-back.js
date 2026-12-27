// Coming back tomorrow: keeping nano habits on the home screen, and a daily
// reminder that lives in your own calendar (nano habits never sees it).
// See design/reminder.html.

export const TIMES = [
  ['morning', '08:00'],
  ['lunch', '12:30'],
  ['evening', '20:00'],
  ['before bed', '22:00'],
];

/** "20:00" → "8pm", "12:30" → "12:30pm" */
export function niceTime(time) {
  const [h, m] = time.split(':').map(Number);
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''}${h < 12 ? 'am' : 'pm'}`;
}

/** Asked once, right after the very first check-in. */
export function shouldOffer({ beforeCount, afterCount, offered }) {
  return beforeCount === 0 && afterCount > 0 && !offered;
}

const isIos = (ua, touchMac) => /iP(hone|ad|od)/.test(ua) || touchMac;

/**
 * How this browser can put nano habits on the home screen:
 * 'installed' (it's open from there), 'prompt' (the browser's own install prompt),
 * 'ios' (share, then add to home screen), or null (no way: firefox on a laptop, say).
 */
export function installWay({ standalone, canPrompt, ua, touchMac = false }) {
  if (standalone) return 'installed';
  if (canPrompt) return 'prompt';
  if (isIos(ua, touchMac)) return 'ios';
  return null;
}

/** Android: Google Calendar's own page beats a downloaded file. */
export const isAndroid = (ua) => /Android/.test(ua);

/** The three steps on iPhone and iPad; where "share" is depends on the browser and iOS version. */
export function iosSteps(ua, touchMac = false) {
  const ipad = /iPad/.test(ua) || (touchMac && !/iPhone/.test(ua));
  const safari = !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
  const version = Number(ua.match(/OS (\d+)_/)?.[1] ?? ua.match(/Version\/(\d+)/)?.[1] ?? 0);
  let share;
  if (!safari) share = { text: "tap share in your browser's menu", at: null };
  else if (ipad) share = { text: 'tap share at the top of safari', at: null };
  else if (version >= 26) share = { text: 'tap ⋯ at the bottom right, then share', at: 'right' };
  else share = { text: 'tap share at the bottom of safari', at: 'center' };
  return {
    at: share.at, // where the arrow points, on iPhone safari
    steps: [
      share.text,
      "tap add to home screen (scroll down if it's not there)",
      "tap add. it opens like an app, and safari won't clear your days.",
    ],
  };
}

const TITLE = "nano habits · today's dot";
const compact = (today, time) => `${today.replaceAll('-', '')}T${time.replace(':', '')}00`;
const plusMinutes = (time, n) => {
  const [h, m] = time.split(':').map(Number);
  const t = (h * 60 + m + n) % (24 * 60);
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
};

// RFC 5545: escape text; fold lines longer than 75 bytes
const escapeText = (s) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
function fold(line) {
  const enc = new TextEncoder();
  const out = [];
  let cur = '';
  let bytes = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (bytes + n > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = '';
      bytes = 0;
    }
    cur += ch;
    bytes += n;
  }
  out.push(cur);
  return out.join('\r\n ');
}

/**
 * A calendar file with one event that repeats every day at `time` (local, wherever
 * you are), with an alert when it starts. today: "YYYY-MM-DD"; now: Date (for DTSTAMP).
 */
export function reminderIcs({ time, url, today, now, uid }) {
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const about = `about a minute. ${url}`;
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//nano habits//daily reminder//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}@nano-habits`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${compact(today, time)}`,
    'DURATION:PT5M',
    'RRULE:FREQ=DAILY',
    `SUMMARY:${escapeText(TITLE)}`,
    `DESCRIPTION:${escapeText(about)}`,
    `URL:${url}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeText(TITLE)}`,
    'TRIGGER:PT0M',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].map(fold).join('\r\n') + '\r\n';
}

/** The same event as a Google Calendar link (no file, opens the app on Android). */
export function googleCalendarUrl({ time, url, today }) {
  const q = new URLSearchParams({
    action: 'TEMPLATE',
    text: TITLE,
    details: `about a minute. ${url}`,
    dates: `${compact(today, time)}/${compact(today, plusMinutes(time, 5))}`,
    recur: 'RRULE:FREQ=DAILY',
  });
  return `https://calendar.google.com/calendar/render?${q}`;
}
