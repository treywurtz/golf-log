// Season summaries: a few lines about each golf year, written by the golfer at the end of it
// (like the note Grandpa wrote at the end of every season). Only the writer sees them.
// Kept on the phone too, so they show and can be written with no signal; they upload when back online.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { todayStr } from './format';
import { cleanSeasonState, seasonDue, seasonSkip, seasonSnooze, type SeasonAskState } from './seasonPlan';
import { useStore } from './store';
import { isOffline, supabase } from './supabase';

export const SUMMARY_MAX = 3000;

/** One year's summary. `dirty` = changed on this phone and not uploaded yet ('' + dirty = delete it). */
type Saved = { summary: string; updated_at: string; dirty?: boolean };
type Book = Record<string, Saved>;

type Seasons = {
  /** Year → summary, for the years that have one. */
  summaries: Record<number, string>;
  /**
   * Save (or, with empty text, remove) a year's summary. It's kept on this phone either way;
   * 'later' = it'll upload once back online, 'error' = the server turned it down (it'll try again next time).
   */
  saveSummary: (year: number, text: string) => Promise<'saved' | 'later' | 'error'>;
  /** The year to ask about on the home screen right now, if any. */
  askYear: number | null;
  notNow: () => void;
  skipYear: (year: number) => void;
};

const Ctx = createContext<Seasons | null>(null);
export const useSeasons = () => {
  const s = useContext(Ctx);
  if (!s) throw new Error('useSeasons outside SeasonsProvider');
  return s;
};

export function SeasonsProvider({ children }: { children: ReactNode }) {
  const { session, mine } = useStore();
  const uid = session?.user.id ?? null;
  const [book, setBookState] = useState<Book>({});
  const [ask, setAsk] = useState<SeasonAskState>(cleanSeasonState(null));
  const bookRef = useRef<Book>({});
  const keys = useMemo(() => (uid ? { book: `golflog.seasons.${uid}`, ask: `golflog.seasonAsk.${uid}` } : null), [uid]);

  const setBook = useCallback((b: Book) => {
    bookRef.current = b; setBookState(b);
    if (keys) AsyncStorage.setItem(keys.book, JSON.stringify(b)).catch(() => {});
  }, [keys]);
  const setAskBoth = useCallback((s: SeasonAskState) => {
    setAsk(s);
    if (keys) AsyncStorage.setItem(keys.ask, JSON.stringify(s)).catch(() => {});
  }, [keys]);

  /** Upload anything changed on this phone. */
  const push = useCallback(async (): Promise<'ok' | 'offline' | 'error'> => {
    if (!uid) return 'offline';
    let result: 'ok' | 'error' = 'ok';
    for (const [y, v] of Object.entries(bookRef.current)) {
      if (!v.dirty) continue;
      const year = Number(y);
      const { error } = v.summary
        ? await supabase.from('season_summaries').upsert({ user_id: uid, year, summary: v.summary, updated_at: v.updated_at }, { onConflict: 'user_id,year' })
        : await supabase.from('season_summaries').delete().eq('year', year);
      if (error && isOffline(error)) return 'offline'; // try again later
      if (error) { result = 'error'; continue; } // kept on the phone; tried again next time
      const now = { ...bookRef.current };
      if (now[y]?.updated_at === v.updated_at) { // not changed again meanwhile
        if (v.summary) now[y] = { summary: v.summary, updated_at: v.updated_at }; else delete now[y];
        setBook(now);
      }
    }
    return result;
  }, [uid, setBook]);

  /** Phone copy first, then the server's, keeping changes that haven't uploaded yet. */
  const load = useCallback(async () => {
    if (!keys) return;
    bookRef.current = {}; // a different person may have signed in
    try {
      const local = JSON.parse((await AsyncStorage.getItem(keys.book)) || '{}') as Book;
      bookRef.current = local; setBookState(local);
      setAsk(cleanSeasonState(JSON.parse((await AsyncStorage.getItem(keys.ask)) || 'null')));
    } catch { setBookState({}); setAsk(cleanSeasonState(null)); }
    const { data, error } = await supabase.from('season_summaries').select('year, summary, updated_at');
    if (error || !data) return;
    const merged: Book = {};
    for (const r of data as { year: number; summary: string; updated_at: string }[]) merged[String(r.year)] = { summary: r.summary, updated_at: r.updated_at };
    for (const [y, v] of Object.entries(bookRef.current)) if (v.dirty) merged[y] = v;
    setBook(merged);
    await push();
  }, [keys, setBook, push]);

  useEffect(() => {
    if (!uid) return;
    (async () => { await load(); })().catch(() => {});
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') push().catch(() => {}); });
    return () => sub.remove();
  }, [uid, load, push]);

  const saveSummary = useCallback(async (year: number, text: string) => {
    const summary = text.trim().slice(0, SUMMARY_MAX);
    setBook({ ...bookRef.current, [String(year)]: { summary, updated_at: new Date().toISOString(), dirty: true } });
    const r = await push().catch(() => 'offline' as const);
    return r === 'ok' ? 'saved' as const : r === 'offline' ? 'later' as const : 'error' as const;
  }, [setBook, push]);

  const summaries = useMemo(() => {
    const out: Record<number, string> = {};
    for (const [y, v] of Object.entries(book)) if (v.summary) out[Number(y)] = v.summary;
    return out;
  }, [book]);

  const golfYears = useMemo(() => new Set(mine.filter((r) => r.kind === 'golf').map((r) => Number(r.date.slice(0, 4)))), [mine]);
  const written = useMemo(() => new Set(Object.keys(summaries).map(Number)), [summaries]);
  const askYear = uid ? seasonDue(ask, todayStr(), golfYears, written) : null;

  const value = useMemo<Seasons>(() => ({
    summaries, saveSummary, askYear,
    notNow: () => setAskBoth(seasonSnooze(ask, todayStr())),
    skipYear: (year) => setAskBoth(seasonSkip(ask, year)),
  }), [summaries, saveSummary, askYear, ask, setAskBoth]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
