// When to ask "Would you use Fairway Folio for more than golf?". No storage or network here, so it's easy to test.
import { POLL_FIRST_AFTER_DAYS, POLL_REASK_DAYS, POLL_SNOOZE_DAYS } from './config';

export type PollState = { days: number; lastDay: string | null; snoozedUntil: string | null; answeredOn: string | null };
export const NEW_POLL: PollState = { days: 0, lastDay: null, snoozedUntil: null, answeredOn: null };

export const SPORTS = ['Disc golf', 'Pickleball', 'Tennis', 'Bowling', 'Fishing', 'Hunting', 'Running', 'Cycling', 'Skiing', 'Hiking'];

const addDays = (day: string, n: number) => {
  const d = new Date(day + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** Counts a day the app was opened (once per calendar day). */
export function visit(s: PollState, today: string): PollState {
  return s.lastDay === today ? s : { ...s, days: s.days + 1, lastDay: today };
}

/** Should the card show today? `answeredOn` may come from the server (answered on another device). */
export function due(s: PollState, today: string, serverAnsweredOn?: string | null) {
  const answered = [s.answeredOn, serverAnsweredOn].filter(Boolean).sort().pop();
  if (answered && today < addDays(answered, POLL_REASK_DAYS)) return false;
  if (s.snoozedUntil && today < s.snoozedUntil) return false;
  return s.days >= POLL_FIRST_AFTER_DAYS;
}

export const snooze = (s: PollState, today: string): PollState => ({ ...s, snoozedUntil: addDays(today, POLL_SNOOZE_DAYS) });
export const answered = (s: PollState, today: string): PollState => ({ ...s, answeredOn: today, snoozedUntil: null });

export function clean(raw: unknown): PollState {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<PollState>;
  const day = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  return { days: Number.isInteger(r.days) && (r.days as number) >= 0 ? (r.days as number) : 0, lastDay: day(r.lastDay), snoozedUntil: day(r.snoozedUntil), answeredOn: day(r.answeredOn) };
}
