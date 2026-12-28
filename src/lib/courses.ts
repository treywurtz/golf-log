import * as Location from 'expo-location';
import { loadCourseData, type CourseRow, type TownRow } from './courseData';
import type { Course, Round } from './types';

// Every US course with a known location (OpenStreetMap), built into the app, so every round gets a spot
// on the map. A course that isn't listed is placed at the town it's in instead.

export type Point = { lat: number; lon: number };
export type Town = { name: string; state: string; lat: number; lon: number };

export function miles(a: Point, b: Point): number {
  const R = 3958.8, r = (x: number) => (x * Math.PI) / 180;
  const dLat = r(b.lat - a.lat), dLon = r(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function fmtMiles(m: number): string {
  return m < 0.1 ? 'here' : m < 10 ? `${m.toFixed(1)} mi` : `${Math.round(m)} mi`;
}

/** Ask for location (once), then where the phone is now. Throws 'denied' if the user said no. */
export async function locate(): Promise<Point> {
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== 'granted') throw new Error('denied');
  const p = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
  return { lat: p.coords.latitude, lon: p.coords.longitude };
}

/* ------------------------------------------------------------------ searching */

/** Lower case, no punctuation, "&" as "and", so "St. Andrew's" finds "st andrews". */
export function norm(s: string) {
  return s.toLowerCase().replace(/&/g, ' and ').replace(/['’`]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
    .replace(/\b([a-z])\b(?: ([a-z])\b)+/g, (m) => m.replace(/ /g, '')); // "a j jolly" (from A. J. or A.J.) → "aj jolly"
}

/** Words people type for a course besides its name: "cc" for country club, "gc" for golf club/course. */
function extras(name: string) {
  const n = norm(name);
  const out: string[] = [];
  if (n.includes('country club')) out.push('cc');
  if (n.includes('golf club') || n.includes('golf course')) out.push('gc');
  if (n.includes('saint ')) out.push('st');
  if (/\bst\b/.test(n)) out.push('saint');
  return out.join(' ');
}

type Indexed<T> = { item: T; hay: string; name: string };
type Lists = { courses: Indexed<Course>[]; towns: Indexed<Town>[] };
let lists: Lists | null = null;
let loading: Promise<Lists> | null = null;

/** Loads the lists once (they're big), then they're kept for the rest of the visit. */
export function loadLists(): Promise<Lists> {
  if (lists) return Promise.resolve(lists);
  loading ??= loadCourseData().then(({ courses, towns }) => {
    const built: Lists = {
      courses: courses.map(([name, city, state, lat, lon]: CourseRow) => ({
        item: { name, city, state, lat, lon, mine: 0, dist: null },
        hay: ` ${norm(name)} ${norm(city)} ${state.toLowerCase()} ${extras(name)} `, name: norm(name),
      })),
      towns: towns.map(([name, state, lat, lon]: TownRow) => ({ item: { name, state, lat, lon }, hay: ` ${norm(name)} ${state.toLowerCase()} `, name: norm(name) })),
    };
    lists = built;
    return built;
  }).catch((e) => { loading = null; throw e; });
  return loading;
}

const matches = (hay: string, words: string[]) => words.every((w) => hay.includes(' ' + w));

/** Best matches for what's typed: name starting with it first, then closest to `near`. */
function best<T extends Point>(rows: Indexed<T>[], text: string, near: Point | null, limit: number) {
  const q = norm(text), words = q.split(' ').filter(Boolean);
  if (!words.length) return [];
  const hits: { x: Indexed<T>; score: number; order: number }[] = [];
  for (let i = 0; i < rows.length; i++) {
    const x = rows[i];
    if (!matches(x.hay, words)) continue;
    let score = 0;
    if (x.name === q) score -= 3000;
    else if (x.name.startsWith(q)) score -= 2000;
    else if ((' ' + x.name).includes(' ' + words[0])) score -= 1000;
    if (near) score += Math.min(miles(near, x.item), 2500) / 2.5; // nearer first
    hits.push({ x, score, order: i });
  }
  hits.sort((a, b) => a.score - b.score || a.order - b.order);
  return hits.slice(0, limit).map((h) => h.x.item);
}

/** Courses you've played that have a spot on the map, most played first. */
export function myCourses(mine: Round[]): Course[] {
  const map = new Map<string, Course>();
  for (const r of mine) {
    if (r.kind !== 'golf' || !r.course?.trim() || r.lat == null || r.lon == null) continue;
    const k = norm(r.course) + '|' + (r.state || '');
    const c = map.get(k) || { name: r.course.trim(), city: r.city || '', state: r.state || '', lat: r.lat, lon: r.lon, mine: 0, dist: null };
    c.mine++;
    map.set(k, c);
  }
  return [...map.values()].sort((a, b) => b.mine - a.mine || a.name.localeCompare(b.name));
}

/** Where you usually play: your most-played course with a spot, so searches without GPS still put nearby courses first. */
export function homeBase(mine: Round[]): Point | null {
  const top = myCourses(mine)[0];
  return top && top.lat != null && top.lon != null ? { lat: top.lat, lon: top.lon } : null;
}

const sameCourse = (a: Course, b: Course) => norm(a.name) === norm(b.name) && (a.state || '') === (b.state || '');
const withDist = (c: Course, from: Point | null): Course => ({ ...c, dist: from && c.lat != null && c.lon != null ? miles(from, { lat: c.lat, lon: c.lon }) : null });

/**
 * Suggestions for the course box. With nothing typed: courses you've played, then the closest ones.
 * Typed: your courses that match, then the rest of the country, nearest first.
 */
export async function suggestCourses(text: string, mine: Round[], here: Point | null, limit = 8): Promise<Course[]> {
  const l = await loadLists();
  const near = here || homeBase(mine);
  const own = myCourses(mine);
  const q = norm(text), words = q.split(' ').filter(Boolean);
  let out: Course[];
  if (!words.length) {
    const close = here ? coursesNear(here, 25).slice(0, limit) : [];
    out = [...own.slice(0, limit), ...close];
  } else {
    const ownHits = own.filter((c) => matches(` ${norm(c.name)} ${norm(c.city)} ${(c.state || '').toLowerCase()} ${extras(c.name)} `, words));
    out = [...ownHits, ...best(l.courses as Indexed<Course & Point>[], text, near, limit * 2)];
  }
  const seen: Course[] = [];
  for (const c of out) {
    const hit = seen.find((s) => sameCourse(s, c));
    if (hit) { hit.mine = Math.max(hit.mine, c.mine); continue; }
    seen.push(withDist(c, here));
    if (seen.length >= limit) break;
  }
  return seen;
}

/** Courses within `radius` miles, closest first (lists must be loaded). */
export function coursesNear(p: Point, radius: number): Course[] {
  if (!lists) return [];
  const dLat = radius / 69, dLon = radius / (69 * Math.cos((p.lat * Math.PI) / 180));
  return lists.courses
    .filter(({ item: c }) => Math.abs((c.lat as number) - p.lat) <= dLat && Math.abs((c.lon as number) - p.lon) <= dLon)
    .map(({ item }) => withDist(item, p))
    .filter((c) => (c.dist as number) <= radius)
    .sort((a, b) => (a.dist as number) - (b.dist as number));
}

export async function nearMe(p: Point, radius = 25) {
  await loadLists();
  return coursesNear(p, radius);
}

/** Towns for "my course isn't listed": biggest first, then nearest. */
export async function suggestTowns(text: string, near: Point | null, limit = 6): Promise<Town[]> {
  const l = await loadLists();
  return best(l.towns, text, near, limit);
}

/** The listed course with exactly this name (and state, if given), for matching old rounds. */
export async function findCourse(name: string, state?: string | null): Promise<Course | null> {
  const l = await loadLists();
  const n = norm(name);
  const hits = l.courses.filter((x) => x.name === n && (!state || x.item.state === state.toUpperCase()));
  return hits.length === 1 ? hits[0].item : null;
}

export type NoSpotGroup = { key: string; name: string; state: string; rounds: Round[]; first: string; last: string };

/** Rounds logged before every course had a spot on the map: match each course to the list (or its town) once. */
export function noSpotGroups(mine: Round[]): NoSpotGroup[] {
  const map = new Map<string, NoSpotGroup>();
  for (const r of mine) {
    if (r.kind !== 'golf' || !r.course?.trim() || (r.lat != null && r.lon != null)) continue;
    const key = norm(r.course) + '|' + (r.state || '');
    const g = map.get(key) || { key, name: r.course.trim(), state: r.state || '', rounds: [], first: r.date, last: r.date };
    g.rounds.push(r);
    if (r.date < g.first) g.first = r.date;
    if (r.date > g.last) g.last = r.date;
    map.set(key, g);
  }
  return [...map.values()].sort((a, b) => b.rounds.length - a.rounds.length || a.name.localeCompare(b.name));
}


/** The nearest town to a spot (for a pin dropped on the map), or null if none within 30 miles. */
export async function nearestTown(p: Point): Promise<Town | null> {
  const l = await loadLists();
  let best: Town | null = null, bd = 30;
  for (const { item: t } of l.towns) {
    if (Math.abs(t.lat - p.lat) > 0.5 || Math.abs(t.lon - p.lon) > 0.7) continue;
    const d = miles(p, t);
    if (d < bd) { bd = d; best = t; }
  }
  return best;
}
