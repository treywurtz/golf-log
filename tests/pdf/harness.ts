import fs from 'fs';
import { makePrint, TEMPLATES, type PrintOptions, type Product, type TemplateId } from '@/print';
import { normalizeRecipe } from '/home/claude/golf-log-native/supabase/functions/_shared/recipe';
import type { Entry, Photo } from '@/lib/types';

const IMG = '/home/claude/test/';
const imgs = ['golf1.jpg', 'golf2.jpg', 'event1.jpg', 'event2.jpg', 'seed.jpg'].map((f) => IMG + f).filter((f) => fs.existsSync(f));
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pickOne = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];

const POS: Record<string, [number, number]> = {
  'Cherry Hills Village': [39.64, -104.96], Denver: [39.70, -104.95], Littleton: [39.58, -105.04], Golden: [39.74, -105.21], Brighton: [39.97, -104.80],
  Aurora: [39.68, -104.80], Pinehurst: [35.19, -79.47], Bandon: [43.19, -124.39], 'Colorado Springs': [38.79, -104.85], Lafayette: [39.99, -105.10],
};
const courses = [
  ['Cherry Hills Country Club', 'Cherry Hills Village', 'CO'], ['Wellshire Golf Course', 'Denver', 'CO'], ['City Park Golf Course', 'Denver', 'CO'],
  ['Arrowhead Golf Club', 'Littleton', 'CO'], ['Fossil Trace Golf Club', 'Golden', 'CO'], ['Riverdale Dunes', 'Brighton', 'CO'],
  ['Kennedy Golf Course', 'Aurora', 'CO'], ['Pinehurst No. 2', 'Pinehurst', 'NC'], ['Bandon Dunes', 'Bandon', 'OR'],
  ['The Broadmoor East Course', 'Colorado Springs', 'CO'], ['Applewood Golf Course', 'Golden', 'CO'], ['Harvard Gulch', 'Denver', 'CO'],
  ['Saddle Rock Golf Course', 'Aurora', 'CO'], ['Indian Peaks Golf Course', 'Lafayette', 'CO'],
];
const people = ['Tom', 'Sam Ortiz', 'Dad', 'Grandpa', 'Mike', 'Ana', 'Chris', 'Jake', 'Uncle Rob', 'Ben', 'Luke', 'Matt Hall'];
const notesG = ['Birdie on 7. Lost two balls in the creek on 12.', 'Windy all day. Putted well for once.', '', 'Played with the range finder Dad gave me. Shot my best back nine ever, 39, and could have broken 80 if not for a triple on 16.', '', 'Rained the last four holes.', 'First round of the year. Rusty.'];
const entries: Entry[] = [];
const photos: Photo[] = [];
let id = 0;
const base = { title: null, place: null, private: false } as const;
for (const year of [2024, 2025, 2026]) {
  const n = year === 2024 ? 11 : year === 2025 ? 19 : 15;
  for (let i = 0; i < n; i++) {
    const m = 3 + Math.floor((i / n) * 8), d = 1 + Math.floor(rnd() * 27);
    const c = rnd() < 0.4 ? courses[1] : pickOne(courses);
    const front = 38 + Math.floor(rnd() * 9), back = 38 + Math.floor(rnd() * 10);
    const nine = rnd() < 0.08;
    const e: Entry = {
      ...base, id: String(++id), kind: 'golf', date: `${year}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
      course: c[0], city: c[1], state: c[2], lat: (POS[c[1]] || [null])[0] as any, lon: (POS[c[1]] || [null, null])[1] as any, front, back: nine ? null : back, total: nine ? front : front + back,
      played_with: [...new Set([pickOne(people), ...(rnd() < 0.5 ? [pickOne(people)] : [])])], note: pickOne(notesG), private: rnd() < 0.1,
    };
    entries.push(e);
    const np = rnd() < 0.25 ? 1 + Math.floor(rnd() * 3) : 0;
    for (let k = 0; k < np && imgs.length; k++) photos.push({ id: 'p' + id + k, entry_id: e.id, path: pickOne(imgs), thumb_path: '', width: null, height: null, position: k, local: null });
  }
}
const life: [string, string, string, string[], string, number][] = [
  ['2025-01-04', 'Moved into the new apartment', 'Capitol Hill, Denver', ['Ana', 'Dad'], 'Four flights of stairs and a couch that did not want to fit.', 2],
  ['2025-02-14', 'Started the new job', 'Downtown', [], '', 0],
  ['2025-04-20', 'Easter at Grandma’s', 'Pueblo, CO', ['Grandpa', 'Grandma', 'Uncle Rob'], 'Grandpa told the story about the hole in one at Pueblo West again. Still a good story.', 1],
  ['2025-06-07', 'Ana’s graduation', 'CU Boulder', ['Ana', 'Mom', 'Dad'], '', 3],
  ['2025-07-04', 'Fourth of July at the lake', 'Grand Lake', ['Tom', 'Mike', 'Jake'], 'Fireworks over the water. Jake fell off the dock.', 1],
  ['2025-09-13', 'Ran my first 10K', 'Wash Park', [], '54:10. Not fast, but I finished.', 0],
  ['2025-11-27', 'Thanksgiving', 'Home', ['Mom', 'Dad', 'Ana', 'Grandpa'], '', 1],
  ['2025-12-24', 'Christmas Eve', 'Home', ['Family'], 'Gave Grandpa the golf poster. He read every line.', 2],
  ['2026-02-02', 'Got a dog', 'Denver Dumb Friends League', ['Ana'], 'Named him Bogey.', 2],
  ['2026-05-16', 'Tom’s wedding', 'Estes Park', ['Tom', 'Sam Ortiz', 'Mike'], 'Best man speech went fine. Nobody cried except Tom.', 3],
  ['2026-08-09', 'Hiked Grays Peak', 'Front Range', ['Chris'], '14,278 feet. Headache by the top.', 1],
  ['2026-10-01', 'Bought a car', '', [], '', 0],
];
for (const [date, title, place, pw, note, np] of life) {
  const e: Entry = { ...base, lat: null, lon: null, id: String(++id), kind: 'life', date, course: null, city: null, state: null, front: null, back: null, total: null, title, place, played_with: pw, note, private: date === '2025-09-13' };
  entries.push(e);
  for (let k = 0; k < np && imgs.length; k++) photos.push({ id: 'p' + id + k, entry_id: e.id, path: imgs[(id + k) % imgs.length], thumb_path: '', width: null, height: null, position: k, local: null });
}

const input = {
  entries, photosOf: (eid: string) => photos.filter((p) => p.entry_id === eid),
  getPhoto: async (p: Photo) => { const b = fs.readFileSync(p.path); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer; },
};

(async () => {
  const which = process.argv.slice(2);
  for (const product of ['poster', 'golfbook', 'yearbook'] as Product[]) {
    for (const template of (process.env.LOOKS ? process.env.LOOKS.split(',') : ['vintage', 'clubhouse', 'modern']) as TemplateId[]) {
      const tag = `${product}-${template}`;
      if (which.length && !which.some((w) => tag.includes(w))) continue;
      const o: PrintOptions = {
        title: product === 'poster' ? 'Trey’s Golf Log' : product === 'golfbook' ? 'Trey’s Golf Book' : 'Trey’s Yearbook',
        subtitle: '', from: 2024, to: 2026, photos: true, notes: true, includePrivate: true, golfInYearbook: true, posterSize: 'large',
      };
      const t0 = Date.now();
      const pdf = await makePrint(product, TEMPLATES[template], o, input);
      fs.writeFileSync(`out/${tag}.pdf`, pdf);
      console.log(tag, (pdf.length / 1024).toFixed(0) + ' KB', Date.now() - t0 + ' ms');
    }
  }
  const ai = { ...normalizeRecipe({ name: 'Masters Green', paper: '#FBF8EE', ink: '#123D24', soft: '#5B6B5E', accent: '#0B6B3A', accent2: '#F2C230', rule: '#D9D3BC', tile: '#F1EDDC', titleFace: 'display', border: 'single', hero: 'best' }), id: 'look:1' };
  for (const pr of ['poster', 'yearbook'] as Product[]) {
    fs.writeFileSync(`out/ai-${pr}.pdf`, await makePrint(pr, ai, { title: pr === 'poster' ? 'Trey’s Golf Log' : 'Trey’s Yearbook', subtitle: 'Every round since 2024', from: 2024, to: 2026, photos: true, notes: true, includePrivate: true, golfInYearbook: true, posterSize: 'large' }, input));
  }
  console.log('ai looks ok');
  fs.writeFileSync('out/poster-colorado.pdf', await makePrint('poster', TEMPLATES.vintage, { title: 'Rounds with Dad', subtitle: '', from: 2024, to: 2026, photos: true, notes: true, includePrivate: true, golfInYearbook: true, posterSize: 'large', people: ['Dad'] }, { ...input, entries: input.entries.filter((e) => e.state !== 'NC' && e.state !== 'OR') }));
  fs.writeFileSync('out/poster-bleed.pdf', await makePrint('poster', TEMPLATES.clubhouse, { title: 'Trey’s Golf Log', subtitle: '', from: 2024, to: 2026, photos: true, notes: true, includePrivate: true, golfInYearbook: true, posterSize: 'large', bleedMm: 4 }, input));
  fs.writeFileSync('out/book-after-bleed-change.pdf', await makePrint('yearbook', TEMPLATES.vintage, { title: 'Trey’s Yearbook', subtitle: '', from: 2024, to: 2026, photos: true, notes: true, includePrivate: true, golfInYearbook: true, posterSize: 'large' }, input));
  // edge cases
  const empty = { ...input, entries: [] };
  try { await makePrint('poster', TEMPLATES.vintage, { title: 'x', subtitle: '', from: 2024, to: 2026, photos: true, notes: true, includePrivate: true, golfInYearbook: true, posterSize: 'large' }, empty); console.log('EMPTY: no error?!'); }
  catch (e) { console.log('empty poster ->', (e as Error).message); }
  const med = await makePrint('poster', TEMPLATES.modern, { title: 'An Extremely Long Title For A Golf Poster That Goes On', subtitle: 'Emoji test ⛳️🏌️ and “quotes”', from: 2026, to: 2026, photos: false, notes: false, includePrivate: false, golfInYearbook: false, posterSize: 'medium' }, input);
  fs.writeFileSync('out/poster-medium-edge.pdf', med); console.log('medium edge ok');
})().catch((e) => { console.error(e); process.exit(1); });
