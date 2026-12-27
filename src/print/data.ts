import type { Entry, Photo } from '@/lib/types';

export type PrintOptions = {
  title: string;
  subtitle: string;
  from: number;           // first year included
  to: number;             // last year included
  /** Only these years (e.g. 2019 and 2022). Left out = every year from `from` to `to`. */
  years?: number[];
  photos: boolean;
  notes: boolean;
  includePrivate: boolean;
  golfInYearbook: boolean;
  posterSize: 'large' | 'medium';
  /** Only entries with any of these people in them (e.g. "Rounds with Grandpa"). Empty = everything. */
  people?: string[];
  /** Extra paper past the edge for a print shop, in millimetres (posters only). 0 for a normal PDF. */
  bleedMm?: number;
  /** The Original: a "Rounds with ___" panel for this person (left out = no panel). */
  feature?: string;
  /** The Original book: a note on the first page (first line = heading, last line = signature). */
  dedication?: string;
  /** Poster: a map of the courses that have a map position. */
  map?: boolean;
};

/** Fetches the bytes of one photo (full size or thumbnail); null if it can't be had. */
export type PhotoSource = (p: Photo, size: 'full' | 'thumb') => Promise<ArrayBuffer | null>;

export type PrintInput = {
  entries: Entry[];
  photosOf: (entryId: string) => Photo[];
  getPhoto: PhotoSource;
  progress?: (text: string) => void;
  /** The golfer's own summary of each season (year → text), written at the end of the year. */
  seasons?: Record<number, string>;
};

export const yearOf = (e: Entry) => Number(e.date.slice(0, 4));

const inYears = (e: Entry, o: PrintOptions) => (o.years?.length ? o.years.includes(yearOf(e)) : yearOf(e) >= o.from && yearOf(e) <= o.to);

export function pick(entries: Entry[], o: PrintOptions, kind?: Entry['kind']) {
  const want = new Set((o.people || []).map((n) => n.trim().toLowerCase()).filter(Boolean));
  const withThem = (e: Entry) => !want.size || (e.played_with || []).some((n) => want.has(n.trim().toLowerCase()));
  return entries
    .filter((e) => (!kind || e.kind === kind) && inYears(e, o) && (o.includePrivate || !e.private) && withThem(e))
    .sort((a, b) => a.date.localeCompare(b.date) || (a.created_at || '').localeCompare(b.created_at || ''));
}

/** Nine-hole rounds would make the average and best look silly, so those use full rounds only. */
export const isFull = (r: Entry) => r.total != null && !((r.front != null) !== (r.back != null)) && r.total >= 50;

const key = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

export type CourseLine = { name: string; where: string; rounds: number; best: number | null; first: string; lat: number | null; lon: number | null };

export function golfSummary(rounds: Entry[]) {
  const full = rounds.filter(isFull);
  const scores = full.map((r) => r.total as number);

  const courses = new Map<string, CourseLine>();
  for (const r of rounds) {
    const name = (r.course || '').trim();
    if (!name) continue;
    const k = key(name);
    const c = courses.get(k) || { name, where: '', rounds: 0, best: null, first: r.date, lat: null, lon: null };
    if (c.lat == null && r.lat != null && r.lon != null) { c.lat = r.lat; c.lon = r.lon; }
    c.rounds += 1;
    c.where = [r.city, r.state].filter(Boolean).join(', ') || c.where;
    if (isFull(r) && (c.best == null || (r.total as number) < c.best)) c.best = r.total;
    courses.set(k, c);
  }
  const courseList = [...courses.values()].sort((a, b) => b.rounds - a.rounds || a.name.localeCompare(b.name));

  const years = new Map<number, Entry[]>();
  for (const r of rounds) years.set(yearOf(r), [...(years.get(yearOf(r)) || []), r]);
  const yearList = [...years.entries()].sort((a, b) => a[0] - b[0]).map(([year, rs]) => {
    const sc = rs.filter(isFull).map((r) => r.total as number);
    return { year, rounds: rs.length, avg: sc.length ? sc.reduce((x, y) => x + y, 0) / sc.length : null, best: sc.length ? Math.min(...sc) : null };
  });

  const best = [...full].sort((a, b) => (a.total as number) - (b.total as number) || a.date.localeCompare(b.date)).slice(0, 5);

  // Everyone you played with, alphabetically. No counts next to names, on purpose.
  const people = new Map<string, string>();
  for (const r of rounds) for (const n of r.played_with || []) if (n.trim() && !people.has(key(n))) people.set(key(n), n.trim());
  const playedWith = [...people.values()].sort((a, b) => a.localeCompare(b));

  const busiest = [...yearList].sort((a, b) => b.rounds - a.rounds)[0];
  return {
    rounds: rounds.length,
    fullRounds: full.length,
    avg: scores.length ? scores.reduce((x, y) => x + y, 0) / scores.length : null,
    best: scores.length ? Math.min(...scores) : null,
    courses: courseList,
    years: yearList,
    bestRounds: best,
    playedWith,
    first: rounds[0],
    last: rounds[rounds.length - 1],
    busiest,
  };
}

export const fmt1 = (n: number | null) => (n == null ? '–' : n.toFixed(1));

export function yearSpan(list: Entry[]) {
  if (!list.length) return '';
  const a = yearOf(list[0]), b = yearOf(list[list.length - 1]);
  return a === b ? String(a) : `${a} – ${b}`;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const SHORT = MONTHS.map((m) => m.slice(0, 3));

/** Dates written by hand, so a PDF reads the same on every phone. */
export function longDate(s: string) {
  const [y, m, d] = s.split('-').map(Number);
  return `${MONTHS[m - 1]} ${d}, ${y}`;
}
export function shortDate(s: string) {
  const [y, m, d] = s.split('-').map(Number);
  return `${SHORT[m - 1]} ${d}, ${y}`;
}
export function monthDay(s: string) {
  const [, m, d] = s.split('-').map(Number);
  return `${SHORT[m - 1]} ${d}`;
}

export function plural(n: number, one: string, many = one + 's') {
  return `${n} ${n === 1 ? one : many}`;
}

/** "Tom, Sam and Ana" */
export function names(list: string[]) {
  const l = list.filter(Boolean);
  return l.length <= 1 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`;
}
