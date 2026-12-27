// When to ask "How was your golf season?" — kept separate so it can be tested on its own.

/** How long "Not now" hides the question. */
export const SEASON_SNOOZE_DAYS = 14;

export type SeasonAskState = {
  /** Don't ask again before this day (YYYY-MM-DD). */
  snoozedUntil: string | null;
  /** Years they said not to ask about. */
  skipped: number[];
};

export function cleanSeasonState(x: unknown): SeasonAskState {
  const o = (x && typeof x === 'object' ? x : {}) as Partial<SeasonAskState>;
  return {
    snoozedUntil: typeof o.snoozedUntil === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.snoozedUntil) ? o.snoozedUntil : null,
    skipped: Array.isArray(o.skipped) ? o.skipped.filter((y) => Number.isInteger(y)).slice(-30) : [],
  };
}

/**
 * The season the question is about on this day: from November 1 through the end of February,
 * it's the year that's ending or just ended. The rest of the year, nothing is asked.
 */
export function seasonToAsk(today: string): number | null {
  const [y, m] = today.split('-').map(Number);
  if (m >= 11) return y;
  if (m <= 2) return y - 1;
  return null;
}

function addDays(day: string, n: number) {
  const [y, m, d] = day.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return t.toISOString().slice(0, 10);
}

/** Which year to ask about today, or null. Only years they golfed and haven't summed up yet. */
export function seasonDue(s: SeasonAskState, today: string, golfYears: Set<number>, written: Set<number>): number | null {
  const year = seasonToAsk(today);
  if (year == null || !golfYears.has(year) || written.has(year) || s.skipped.includes(year)) return null;
  if (s.snoozedUntil && today < s.snoozedUntil) return null;
  return year;
}

export const seasonSnooze = (s: SeasonAskState, today: string): SeasonAskState => ({ ...s, snoozedUntil: addDays(today, SEASON_SNOOZE_DAYS) });
export const seasonSkip = (s: SeasonAskState, year: number): SeasonAskState => ({ ...s, skipped: [...new Set([...s.skipped, year])] });
