import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import type { Course, Round } from './types';

// Course lookup from OpenStreetMap: free, nationwide, no account needed.
const NEAR_KEY = 'golflog.nearby.v1';
const RADIUS_M = 40000; // about 25 miles
const UA = { 'User-Agent': 'GolfLog/1.0 (iOS app)' };

export type Point = { lat: number; lon: number };
type NearbyCache = Point & { at: number; courses: Omit<Course, 'mine' | 'dist'>[] };

export function miles(a: Point, b: Point): number {
  const R = 3958.8, r = (x: number) => (x * Math.PI) / 180;
  const dLat = r(b.lat - a.lat), dLon = r(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function fmtMiles(m: number): string {
  return m < 0.1 ? 'here' : m < 10 ? `${m.toFixed(1)} mi` : `${Math.round(m)} mi`;
}

export async function loadNearby(): Promise<NearbyCache | null> {
  try { return JSON.parse((await AsyncStorage.getItem(NEAR_KEY)) || 'null'); } catch { return null; }
}

/** Ask for location (once), then where the phone is now. Throws 'denied' if the user said no. */
export async function locate(): Promise<Point> {
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== 'granted') throw new Error('denied');
  const p = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
  return { lat: p.coords.latitude, lon: p.coords.longitude };
}

async function fetchCourses(pos: Point) {
  const a = `(around:${RADIUS_M},${pos.lat},${pos.lon})`;
  const q = `[out:json][timeout:25];(way["leisure"="golf_course"]${a};relation["leisure"="golf_course"]${a};node["leisure"="golf_course"]${a};);out center tags;`;
  let lastErr: unknown;
  for (const host of ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']) {
    try {
      const r = await fetch(host, {
        method: 'POST',
        body: 'data=' + encodeURIComponent(q),
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', ...UA },
      });
      if (!r.ok) throw new Error('http ' + r.status);
      const j = await r.json();
      const seen = new Map<string, Omit<Course, 'mine' | 'dist'>>();
      for (const e of j.elements || []) {
        const t = e.tags || {};
        const name = String(t.name || '').trim();
        const lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon;
        if (!name || lat == null || seen.has(name.toLowerCase())) continue;
        seen.set(name.toLowerCase(), {
          name,
          city: t['addr:city'] || '',
          state: String(t['addr:state'] || '').toUpperCase().slice(0, 2),
          lat, lon,
        });
      }
      return [...seen.values()];
    } catch (e) { lastErr = e; }
  }
  throw lastErr;
}

/** Courses within 25 miles of here. Reuses last week's list if we're still nearby. */
export async function nearbyCourses(here: Point): Promise<NearbyCache> {
  const cached = await loadNearby();
  if (cached && Date.now() - cached.at < 7 * 864e5 && miles(cached, here) < 5) return cached;
  const fresh: NearbyCache = { lat: here.lat, lon: here.lon, at: Date.now(), courses: await fetchCourses(here) };
  AsyncStorage.setItem(NEAR_KEY, JSON.stringify(fresh)).catch(() => {});
  return fresh;
}

/** Town and state for a spot on the map, for courses OpenStreetMap has no address for. */
export async function townFor(p: Point): Promise<{ city: string; state: string }> {
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=14&lat=${p.lat}&lon=${p.lon}`, {
      headers: { 'Accept-Language': 'en', ...UA },
    });
    const a = (await r.json()).address || {};
    const iso: string = a['ISO3166-2-lvl4'] || '';
    return {
      city: a.city || a.town || a.village || a.hamlet || a.suburb || a.county || '',
      state: iso.startsWith('US-') ? iso.slice(3) : '',
    };
  } catch {
    return { city: '', state: '' };
  }
}

/** Your own courses first (with the town you saved), merged with nearby courses from the map. */
export function allCourses(mine: Round[], nearby: NearbyCache | null, here: Point | null): Course[] {
  const map = new Map<string, Course>();
  for (const r of mine) {
    const k = (r.course || '').toLowerCase();
    if (!k) continue;
    const c = map.get(k) || { name: r.course || '', city: r.city || '', state: r.state || '', lat: r.lat, lon: r.lon, mine: 0, dist: null };
    c.mine++;
    if (!c.city && r.city) c.city = r.city;
    if (!c.state && r.state) c.state = r.state;
    if (c.lat == null && r.lat != null) { c.lat = r.lat; c.lon = r.lon; }
    map.set(k, c);
  }
  for (const n of nearby?.courses || []) {
    const k = n.name.toLowerCase(), c = map.get(k);
    if (c) {
      if (!c.city) c.city = n.city;
      if (!c.state) c.state = n.state;
      if (c.lat == null) { c.lat = n.lat; c.lon = n.lon; }
    } else map.set(k, { ...n, mine: 0, dist: null });
  }
  const from = here || nearby;
  return [...map.values()]
    .map((c) => ({ ...c, dist: from && c.lat != null && c.lon != null ? miles(from, { lat: c.lat, lon: c.lon }) : null }))
    .sort((a, b) => (a.dist ?? 1e9) - (b.dist ?? 1e9) || b.mine - a.mine || a.name.localeCompare(b.name));
}

export function searchCourses(list: Course[], text: string): Course[] {
  const q = text.trim().toLowerCase();
  const words = q.split(/\s+/).filter(Boolean);
  if (!words.length) return list.filter((c) => c.mine || (c.dist != null && c.dist <= 25)).slice(0, 8);
  return list
    .filter((c) => words.every((w) => (c.name + ' ' + c.city).toLowerCase().includes(w)))
    .sort((a, b) => Number(b.name.toLowerCase().startsWith(q)) - Number(a.name.toLowerCase().startsWith(q)) || (a.dist ?? 1e9) - (b.dist ?? 1e9))
    .slice(0, 8);
}
