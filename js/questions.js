// The daily check-in. Answers are stored by question `id`, so ids must never
// change once people have data; text and order can change freely.
//
// Types:
//   scale  - pick one of `options` (value 1..n, higher is better)
//   yesno  - true / false; `habit` is the short name used in lenses and streaks,
//            `did` finishes "when you ..." in the stats patterns
//   number - free number; `score(value)` maps it to 0..1 for the day score
//   text   - short note, not scored

export const QUESTIONS = [
  {
    id: 'mood',
    text: 'How was your mood today?',
    type: 'scale',
    // Mood is "inner weather": stormy days are cool and dark, sunny days warm and bright.
    options: [
      { value: 1, emoji: '⛈️', label: 'stormy', hint: 'awful' },
      { value: 2, emoji: '🌧️', label: 'rainy', hint: 'low' },
      { value: 3, emoji: '🌫️', label: 'misty', hint: 'okay' },
      { value: 4, emoji: '🌱', label: 'blooming', hint: 'good' },
      { value: 5, emoji: '☀️', label: 'sunny', hint: 'great' },
    ],
  },
  {
    id: 'energy',
    text: 'How was your energy?',
    type: 'scale',
    options: [
      { value: 1, emoji: '1', label: 'drained' },
      { value: 2, emoji: '2', label: 'low' },
      { value: 3, emoji: '3', label: 'okay' },
      { value: 4, emoji: '4', label: 'good' },
      { value: 5, emoji: '5', label: 'charged' },
    ],
  },
  { id: 'wokeOnTime', text: 'Did you wake up on time?', type: 'yesno', habit: 'Woke on time', did: 'woke up on time' },
  {
    id: 'sleepHours',
    text: 'How many hours did you sleep?',
    type: 'number',
    min: 0,
    max: 16,
    step: 0.5,
    placeholder: 'e.g. 7.5',
    score: (h) => (h >= 7 && h <= 9 ? 1 : h >= 6 && h <= 10 ? 0.5 : 0),
  },
  { id: 'water', text: 'Did you drink enough water?', type: 'yesno', habit: 'Water', did: 'drank enough water' },
  { id: 'exercise', text: 'Did you move or exercise for 30+ minutes?', type: 'yesno', habit: 'Exercise', did: 'moved or exercised' },
  { id: 'meals', text: 'Did you eat proper meals?', type: 'yesno', habit: 'Proper meals', did: 'ate proper meals' },
  { id: 'screen', text: 'Did you keep screen time in check?', type: 'yesno', habit: 'Screen time', did: 'kept screen time in check' },
  { id: 'connect', text: 'Did you talk to someone you care about?', type: 'yesno', habit: 'Connected', did: 'talked to someone you care about' },
  { id: 'note', text: 'One line about today', type: 'text', maxLength: 140, placeholder: 'Optional' },
];

export const HABITS = QUESTIONS.filter((q) => q.type === 'yesno');

const has = (v) => v !== undefined && v !== null && v !== '';

/** Average of every scored answer, 0..1; null if nothing scorable was answered. */
export function scoreDay(answers) {
  const parts = [];
  for (const q of QUESTIONS) {
    const v = answers[q.id];
    if (!has(v)) continue;
    if (q.type === 'scale') parts.push((v - 1) / (q.options.length - 1));
    else if (q.type === 'yesno') parts.push(v ? 1 : 0);
    else if (q.type === 'number' && q.score) parts.push(q.score(v));
  }
  if (!parts.length) return null;
  return parts.reduce((s, x) => s + x, 0) / parts.length;
}
