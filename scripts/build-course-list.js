// Builds the two lists the golf form searches, so every round gets a spot on the map:
//   public/data/us-courses.json  every named US golf course in OpenStreetMap: [name, city, state, lat, lon]
//   public/data/us-towns.json    US towns (GeoNames, 1,000+ people), biggest first: [name, state, lat, lon]
//
// Run by the "Course list" GitHub Action (it has internet access), or by hand:
//   npm install --no-save all-the-cities@3 && node scripts/build-course-list.js
// "towns" as the first argument rebuilds only the towns (no internet needed).
// A list of states (e.g. "NE,KS") refreshes only those, keeping the rest of the last list.
// Course data © OpenStreetMap contributors (ODbL). Towns: GeoNames (CC BY 4.0).
const fs = require('fs');
const path = require('path');

const OUT = path.join(__dirname, '..', 'public', 'data');
const STATES = ['AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'DC', 'FL', 'GA', 'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME',
  'MD', 'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH', 'NJ', 'NM', 'NY', 'NC', 'ND', 'OH', 'OK', 'OR', 'PA', 'RI', 'SC', 'SD',
  'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI', 'WY', 'PR'];
const HOSTS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
const r5 = (n) => Math.round(n * 1e5) / 1e5;
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

function miles(a, b) {
  const R = 3958.8, r = (x) => (x * Math.PI) / 180;
  const dLat = r(b[1] - a[1]), dLon = r(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a[1])) * Math.cos(r(b[1])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/* ------------------------------------------------------------------ towns */
const cities = require('all-the-cities');
const towns = cities
  .filter((c) => c.country === 'US' && /^PPL/.test(c.featureCode || '') && c.adminCode)
  .sort((a, b) => b.population - a.population)
  .map((c) => [c.name, c.adminCode, r5(c.loc.coordinates[1]), r5(c.loc.coordinates[0])]);
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'us-towns.json'), JSON.stringify(towns));
console.log('towns:', towns.length);

/** The nearest town in the same state, for courses OpenStreetMap has no city for. */
const byState = new Map();
for (const t of towns) byState.set(t[1], [...(byState.get(t[1]) || []), t]);
function nearestTown(state, lat, lon) {
  let best = null, bd = 15; // miles
  for (const t of byState.get(state) || []) {
    if (Math.abs(t[2] - lat) > 0.3 || Math.abs(t[3] - lon) > 0.4) continue;
    const d = miles([lon, lat], [t[3], t[2]]);
    if (d < bd) { bd = d; best = t[0]; }
  }
  return best || '';
}

/* ------------------------------------------------------------------ courses */
const NOT_GOLF = /disc golf|frisbee|foot ?golf|mini(ature)? golf|putt[- ]putt|driving range only|top ?golf/i;

async function stateCourses(st) {
  const q = `[out:json][timeout:180];area["ISO3166-2"="US-${st}"]->.a;(nwr["leisure"="golf_course"](area.a););out center tags;`;
  let last;
  for (let attempt = 0; attempt < 12; attempt++) {
    const host = HOSTS[attempt % HOSTS.length];
    try {
      const res = await fetch(host, { method: 'POST', body: 'data=' + encodeURIComponent(q),
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'FairwayFolio-course-list/1.0 (github.com/treywurtz/golf-log)' } });
      if (!res.ok) throw new Error(`${host} ${res.status}`);
      const j = await res.json();
      return j.elements || [];
    } catch (e) { last = e; console.log(`  ${st}: ${e.message}, trying again`); await sleep(Math.min(60000, 5000 * (attempt + 1))); }
  }
  throw last;
}

async function main() {
  if (process.argv[2] === 'towns') return;
  // the last list, so a state the map servers won't answer for keeps its old courses
  let old = [];
  try { old = JSON.parse(fs.readFileSync(path.join(OUT, 'us-courses.json'), 'utf8')); } catch { /* first run */ }
  const only = /^[A-Z]{2}(,[A-Z]{2})*$/.test(process.argv[2] || '') ? process.argv[2].split(',') : null;
  const all = only ? old.filter((c) => !only.includes(c[2])) : [];
  const missed = [];
  for (const st of only || STATES) {
    let els;
    try { els = await stateCourses(st); } catch (e) {
      const prev = old.filter((c) => c[2] === st);
      console.log(`${st}: no answer (${e.message}); keeping ${prev.length} from the last list`);
      missed.push(st);
      all.push(...prev);
      continue;
    }
    const kept = [];
    for (const e of els) {
      const t = e.tags || {};
      const name = String(t.name || '').replace(/\s+/g, ' ').trim();
      const lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon;
      if (!name || lat == null || lon == null || NOT_GOLF.test(name) || t.sport === 'disc_golf') continue;
      // the same course drawn twice (outline + point) shows up once
      if (kept.some((k) => k[0].toLowerCase() === name.toLowerCase() && miles([k[4], k[3]], [lon, lat]) < 1.5)) continue;
      const city = String(t['addr:city'] || '').trim() || nearestTown(st, lat, lon);
      kept.push([name, city, st, r5(lat), r5(lon)]);
    }
    console.log(st, kept.length);
    all.push(...kept);
    await sleep(2500); // be polite to the free map servers
  }
  if (missed.length > 5) throw new Error(`No answer for ${missed.join(', ')}; keeping the old list.`);
  if (all.length < 8000) throw new Error(`Only ${all.length} courses came back; keeping the old list.`);
  all.sort((a, b) => a[0].localeCompare(b[0]) || a[2].localeCompare(b[2]));
  fs.writeFileSync(path.join(OUT, 'us-courses.json'), JSON.stringify(all));
  console.log('courses:', all.length);
}

main().catch((e) => { console.error(e); process.exit(1); });
