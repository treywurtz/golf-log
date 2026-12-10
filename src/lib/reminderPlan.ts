// What a reminder is, and the words it says. Shared by the phone and the website (which can't send them).
export type Every = 'off' | 'daily' | 'weekly' | 'monthly';
export type Reminder = { every: Every; weekday: number; day: number; hour: number; minute: number }; // weekday 1 = Sunday
export type Reminders = { golf: Reminder; life: Reminder };

export const REMINDER_DEFAULTS: Reminders = {
  golf: { every: 'off', weekday: 1, day: 1, hour: 19, minute: 0 },
  life: { every: 'off', weekday: 1, day: 1, hour: 19, minute: 0 },
};

export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const TIMES = [{ h: 8, l: '8 am' }, { h: 12, l: 'Noon' }, { h: 18, l: '6 pm' }, { h: 20, l: '8 pm' }];
export const DAYS = [1, 15, 28];

export function message(kind: 'golf' | 'life', every: Every) {
  if (kind === 'golf') {
    return {
      title: 'Played a round?',
      body: every === 'daily' ? 'Log it while you still remember the score.' : every === 'weekly' ? 'Any rounds this week? Log them while you remember the scores.' : 'Any rounds this month? Add them to your log.',
      url: '/round',
    };
  }
  return {
    title: every === 'daily' ? 'Anything worth remembering today?' : every === 'weekly' ? 'Anything worth remembering this week?' : 'Anything worth remembering this month?',
    body: 'Add it to your log, with a photo if you have one.',
    url: '/event',
  };
}

const ord = (d: number) => `${d}${d === 1 ? 'st' : d === 2 ? 'nd' : d === 3 ? 'rd' : 'th'}`;
const clock = (h: number, m: number) => `${h % 12 || 12}${m ? ':' + String(m).padStart(2, '0') : ''} ${h < 12 ? 'am' : 'pm'}`;

/** "Every Sunday at 7 pm" */
export function describe(r: Reminder) {
  if (r.every === 'off') return 'Off';
  const at = `at ${clock(r.hour, r.minute)}`;
  if (r.every === 'daily') return `Every day ${at}`;
  if (r.every === 'weekly') return `Every ${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][r.weekday - 1]} ${at}`;
  return `The ${ord(r.day)} of every month ${at}`;
}

/** Fill in anything missing or out of range, e.g. from an older saved copy. */
export function cleanReminders(raw: unknown): Reminders {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<'golf' | 'life', Partial<Reminder>>>;
  const one = (k: 'golf' | 'life'): Reminder => {
    const d = REMINDER_DEFAULTS[k], r = src[k] || {};
    const n = (v: unknown, lo: number, hi: number, dflt: number) => (typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi ? v : dflt);
    return {
      every: (['off', 'daily', 'weekly', 'monthly'] as const).includes(r.every as Every) ? (r.every as Every) : d.every,
      weekday: n(r.weekday, 1, 7, d.weekday), day: n(r.day, 1, 28, d.day), hour: n(r.hour, 0, 23, d.hour), minute: n(r.minute, 0, 59, d.minute),
    };
  };
  return { golf: one('golf'), life: one('life') };
}
