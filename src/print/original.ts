// "The Original": the poster Trey made for his grandpa, rebuilt so anyone can make one from their own log.
// Landscape, 28 × 22 in (or 14 × 11). Laid out on a 2016 × 1584 pt grid and scaled.
//   Header:  1999 · NAME'S FAIRWAY FOLIO · 2026, "856 Rounds", and a row of totals
//   Left:    Register of Courses (numbered by rounds played; the map's flags carry these numbers)
//   Middle:  a vintage map of home courses, with the far-away ones in "Further afield" boxes
//   Right:   career-best banner, holes-in-one, round cards with the player's own notes,
//            and (if chosen) "Rounds with ___"
//   Bottom:  the Career Scorecard, season by season
import { geoConicConformal, geoContains, geoPath } from 'd3-geo';
import type { Feature, FeatureCollection } from 'geojson';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import statesTopo from 'us-atlas/states-10m.json';
import type { Entry } from '@/lib/types';
import { isFull, monthDay, names, pick, plural, yearOf, type PrintInput, type PrintOptions } from './data';
import { IN, Pdf } from './kit';
import riversData from './mapdata/us-rivers.json';
import townsData from './mapdata/us-towns.json';
import type { Template } from './templates';

export const ORIGINAL_SIZES = {
  large: { w: 28, h: 22, label: '28 × 22 in' },
  medium: { w: 14, h: 11, label: '14 × 11 in' },
};

// The colours of Grandpa's poster
const C = {
  paper: '#E9DEC5', panel: '#F4ECD9', ink: '#3A2A1C', soft: '#7A6650', red: '#9B2F22', rule: '#BFA98A',
  dark: '#382C21', gold: '#D9A84E', green: '#2F5D3A', flagBase: '#7E9B6B', water: '#6C9AB4', waterHalo: '#B9CED6',
  map: '#E3D5B6', stateLine: '#A88A68', town: '#5B4A39',
};

type Course = { n: number; name: string; state: string; city: string; rounds: number; best: number | null; bestNine: number | null;
  lat: number | null; lon: number | null; first: string; last: string; onMap: boolean };

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const capsDate = (d: string) => { const [y, m, dd] = d.split('-').map(Number); return `${MONTHS[m - 1]} ${dd}, ${y}`; };
const key = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
const nine = (r: Entry) => r.total != null && !isFull(r) && r.total < 60;
const miles = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => {
  const R = 3959, t = Math.PI / 180;
  const dLat = (b.lat - a.lat) * t, dLon = (b.lon - a.lon) * t;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * t) * Math.cos(b.lat * t) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

export async function makeOriginal(t: Template, o: PrintOptions, input: PrintInput) {
  const rounds = pick(input.entries, o, 'golf');
  if (!rounds.length) throw new Error('There are no golf rounds in those years yet.');
  const size = ORIGINAL_SIZES[o.posterSize];
  const p = await Pdf.create({ ...t, paper: C.paper, ink: C.ink, soft: C.soft, accent: C.red, rule: C.rule, tile: C.panel },
    size.w * IN, size.h * IN, o.title, ((o.bleedMm || 0) / 25.4) * IN);
  const s = p.W / 2016;
  const u = (n: number) => n * s;
  p.newPage();

  // ---------- the numbers ----------
  const full = rounds.filter(isFull);
  const scores = full.map((r) => r.total as number);
  const best = scores.length ? Math.min(...scores) : null;
  const bestTimes = best == null ? 0 : scores.filter((x) => x === best).length;
  const avg = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null;
  const under = best != null && best < 80 ? 80 : 90;
  const underCount = scores.filter((x) => x < under).length;
  const aces = rounds.filter((r) => r.ace);
  const years = [...new Set(rounds.map(yearOf))].sort((a, b) => a - b);

  const byCourse = new Map<string, Course>();
  for (const r of rounds) {
    const name = (r.course || '').trim();
    if (!name) continue;
    const k = key(name);
    const c = byCourse.get(k) || { n: 0, name, state: '', city: '', rounds: 0, best: null, bestNine: null, lat: null, lon: null, first: r.date, last: r.date, onMap: false };
    c.rounds += 1;
    c.state = (r.state || c.state || '').toUpperCase();
    c.city = r.city || c.city;
    if (c.lat == null && r.lat != null && r.lon != null) { c.lat = r.lat; c.lon = r.lon; }
    if (isFull(r) && (c.best == null || (r.total as number) < c.best)) c.best = r.total;
    if (nine(r) && (c.bestNine == null || (r.total as number) < c.bestNine)) c.bestNine = r.total;
    c.last = r.date > c.last ? r.date : c.last;
    byCourse.set(k, c);
  }
  const courses = [...byCourse.values()].sort((a, b) => b.rounds - a.rounds || a.name.localeCompare(b.name));
  courses.forEach((c, i) => { c.n = i + 1; });
  const states = new Set(courses.map((c) => c.state).filter(Boolean));

  // ---------- frame ----------
  p.rect(u(26), u(26), p.W - u(52), p.H - u(52), undefined, C.ink, u(3.2));
  p.rect(u(36), u(36), p.W - u(72), p.H - u(72), undefined, C.ink, u(0.9));
  const L = u(68), R = p.W - u(68), W = R - L;

  // ---------- header ----------
  // "1999 · NAME'S FAIRWAY FOLIO · 2026", or the years themselves when only some were picked
  const name = o.title || 'Fairway Folio';
  const gaps = years.length > 1 && years[years.length - 1] - years[0] + 1 !== years.length;
  const kicker = years.length === 1 ? `${name}  ·  ${years[0]}`
    : gaps && years.length <= 4 ? `${name}  ·  ${years.slice(0, -1).join(', ')} & ${years[years.length - 1]}`
      : `${years[0]}  ·  ${name}  ·  ${years[years.length - 1]}`;
  p.spaced(kicker, L, u(60), { size: u(13), color: C.red, track: u(4.2) });
  p.text(`${rounds.length.toLocaleString('en-US')} ${rounds.length === 1 ? 'Round' : 'Rounds'}`, L - u(3), u(80), { font: p.f.serifBold, size: u(84) });

  const stats: [string, string][] = [];
  if (aces.length) stats.push([String(aces.length), aces.length === 1 ? 'hole-in-one' : 'holes-in-one']);
  stats.push([String(courses.length), courses.length === 1 ? 'course' : 'courses']);
  stats.push([String(states.size), states.size === 1 ? 'state' : 'states']);
  if (best != null) stats.push([String(best), bestTimes > 1 ? `career best · ${bestTimes}×` : 'career best']);
  if (underCount) stats.push([String(underCount), `rounds under ${under}`]);
  if (avg != null) stats.push([avg.toFixed(1), 'career average']);
  {
    let x = R;
    const cells = stats.map(([n, l]) => ({ n, l, w: Math.max(p.width(n, p.f.serifBold, u(48)), p.spacedWidth(l, u(10.5), u(2.2))) + u(34) }));
    for (let i = cells.length - 1; i >= 0; i--) {
      const c = cells[i], cx = x - c.w / 2;
      p.text(c.n, cx, u(76), { font: p.f.serifBold, size: u(48), maxW: 0, align: 'center' });
      p.spaced(c.l, cx, u(136), { font: p.f.body, size: u(10.5), color: C.soft, track: u(2.2), align: 'center' });
      x -= c.w;
      if (i > 0) p.line(x, u(78), x, u(150), C.rule, u(0.8));
    }
  }
  p.line(L, u(170), R, u(170), C.soft, u(1.6));

  // ---------- columns ----------
  const top = u(186), colBottom = u(1238);
  const leftW = u(300), rightW = u(724), gap = u(18);
  const mapX = L + leftW + gap, mapW = W - leftW - rightW - 2 * gap, rightX = R - rightW;

  // ===== map: which courses are "home" (on the map) and which are "further afield" =====
  const placed = courses.filter((c) => c.lat != null && c.lon != null) as (Course & { lat: number; lon: number })[];
  let region = placed;
  if (placed.length) {
    const homeC = placed[0];
    const total = placed.reduce((a, c) => a + c.rounds, 0);
    // the smallest circle around the most-played course (35 miles at least) that holds 85% of rounds
    for (const r of [35, 50, 75, 110, 160, 250, 400, 3000]) {
      const inside = placed.filter((c) => miles(homeC, c) <= r);
      if (inside.reduce((a, c) => a + c.rounds, 0) >= total * 0.85 || r === 3000) { region = inside; break; }
    }
  }
  region.forEach((c) => { c.onMap = true; });
  const afield = courses.filter((c) => !c.onMap).slice(0, 5);
  const mapTop = top, afieldH = afield.length ? u(112) : 0;
  const mapH = colBottom - mapTop - afieldH;
  drawMap(p, region, mapX, mapTop, mapW, mapH, u);

  if (afield.length) {
    const y = mapTop + mapH + u(8);
    p.line(mapX, y + u(9), mapX + mapW / 2 - u(70), y + u(9), C.rule, u(0.8));
    p.line(mapX + mapW / 2 + u(70), y + u(9), mapX + mapW, y + u(9), C.rule, u(0.8));
    p.spaced('Further afield', mapX + mapW / 2, y + u(3), { size: u(10), color: C.soft, track: u(2.6), align: 'center' });
    const bw = (mapW - u(8) * (afield.length - 1)) / afield.length, by = y + u(24), bh = u(78);
    afield.forEach((c, i) => {
      const bx = mapX + i * (bw + u(8));
      p.rect(bx, by, bw, bh, C.panel, C.ink, u(0.9));
      p.rect(bx + u(3), by + u(3), bw - u(6), bh - u(6), undefined, C.rule, u(0.6));
      const nm = p.fitSize(c.name, p.f.serifBold, u(15), bw - u(16), u(10));
      p.text(c.name, bx, by + u(10), { font: p.f.serifBold, size: nm, color: C.red, maxW: bw, align: 'center', maxLines: 1 });
      p.text([c.city, c.state].filter(Boolean).join(', ') || ' ', bx, by + u(30), { font: p.f.serif, size: u(10.5), maxW: bw, align: 'center', maxLines: 1 });
      p.text(`${plural(c.rounds, 'round')}${c.best != null ? ` · best ${c.best}` : ''}`, bx, by + u(45), { font: p.f.italic, size: u(10), color: C.soft, maxW: bw, align: 'center' });
      const when = c.first === c.last ? capsDate(c.first) : `${yearOf({ date: c.first } as Entry)} – ${yearOf({ date: c.last } as Entry)}`;
      p.text(when.replace(/^([A-Z]{3}) /, (m0) => m0.charAt(0) + m0.slice(1).toLowerCase()), bx, by + u(59), { font: p.f.italic, size: u(10), color: C.soft, maxW: bw, align: 'center' });
    });
  }

  // ===== left: Register of Courses =====
  {
    const x = L, y = top, w = leftW, h = colBottom - top;
    p.rect(x, y, w, h, C.panel, C.ink, u(1.2));
    p.rect(x + u(4), y + u(4), w - u(8), h - u(8), undefined, C.ink, u(0.5));
    p.spaced('Register of Courses', x + w / 2, y + u(16), { font: p.f.serifBold, size: u(15), track: u(2.6), align: 'center' });
    p.text('numbered by rounds played · flags on the map carry these numbers', x + u(10), y + u(38), { font: p.f.italic, size: u(8.6), color: C.soft, maxW: w - u(20), align: 'center', maxLines: 1 });
    const cx = { n: x + u(12), name: x + u(34), st: x + w - u(112), rounds: x + w - u(52), best: x + w - u(14) };
    let ry = y + u(58);
    p.text('№', cx.n, ry, { font: p.f.italic, size: u(8.5), color: C.soft });
    p.text('Course', cx.name, ry, { font: p.f.italic, size: u(8.5), color: C.soft });
    p.text('St.', cx.st, ry, { font: p.f.italic, size: u(8.5), color: C.soft });
    p.text('Rounds', cx.rounds, ry, { font: p.f.italic, size: u(8.5), color: C.soft, maxW: 0, align: 'right' });
    p.text('Best', cx.best, ry, { font: p.f.serifBold, size: u(8.5), color: C.red, maxW: 0, align: 'right' });
    ry += u(14);
    p.line(x + u(10), ry, x + w - u(10), ry, C.soft, u(0.8));
    const avail = y + h - u(14) - ry;
    let rowH = Math.min(courses.length < 12 ? u(44) : u(30), avail / Math.max(1, courses.length));
    let list = courses;
    if (rowH < u(15)) { rowH = u(15); const fit = Math.floor(avail / rowH); list = courses.slice(0, fit - 1); }
    const fs = Math.min(courses.length < 12 ? u(17) : u(13.5), rowH * 0.52);
    for (const c of list) {
      const ty = ry + (rowH - fs) / 2 - u(1);
      p.text(String(c.n), cx.n, ty, { font: p.f.serifBold, size: fs, color: C.red });
      const tag = !c.onMap && c.lat != null ? 'off map' : c.lat == null ? 'not mapped' : '';
      const nameW = cx.st - cx.name - u(8) - (tag ? p.width(tag.toUpperCase(), p.f.body, fs * 0.5) + u(4) : 0);
      p.text(c.name, cx.name, ty, { font: p.f.serif, size: fs, maxW: nameW, maxLines: 1 });
      if (tag) p.text(tag.toUpperCase(), cx.name + Math.min(nameW, p.width(c.name, p.f.serif, fs)) + u(5), ty + fs * 0.42, { font: p.f.body, size: fs * 0.5, color: C.soft });
      p.text(c.state || '–', cx.st, ty + fs * 0.12, { font: p.f.body, size: fs * 0.72, color: C.soft });
      p.text(String(c.rounds), cx.rounds, ty, { font: p.f.serif, size: fs, maxW: 0, align: 'right' });
      const b = c.best != null ? String(c.best) : c.bestNine != null ? `${c.bestNine}/9` : '–';
      p.text(b, cx.best, ty, { font: p.f.serifBold, size: fs, color: C.red, maxW: 0, align: 'right' });
      p.line(cx.st - u(8), ry, cx.st - u(8), ry + rowH, C.rule, u(0.5));
      ry += rowH;
      p.line(x + u(10), ry, x + w - u(10), ry, C.rule, u(0.4));
    }
    if (list.length < courses.length) p.text(`…and ${plural(courses.length - list.length, 'more course')}`, cx.name, ry + u(4), { font: p.f.italic, size: u(10), color: C.soft });
  }

  // ===== right: career best, holes-in-one, round cards, rounds with someone =====
  let ry = top;
  const used = new Set<string>();
  if (best != null) {
    const bestRounds = full.filter((r) => r.total === best);
    const b = [...bestRounds].reverse().find((r) => r.note) || bestRounds[bestRounds.length - 1];
    used.add(b.id);
    const h = u(150);
    p.rect(rightX, ry, rightW, h, C.dark);
    p.rect(rightX + u(5), ry + u(5), rightW - u(10), h - u(10), undefined, '#6B5A45', u(0.8));
    const numW = p.width(String(best), p.f.serifBold, u(104));
    p.text(String(best), rightX + u(26), ry + u(18), { font: p.f.serifBold, size: u(104), color: C.gold });
    const tx = rightX + u(46) + numW, tw = rightW - (tx - rightX) - u(22);
    const meta = [capsDate(b.date), b.course, b.played_with?.length ? `with ${names(b.played_with)}` : ''].filter(Boolean).join(' · ');
    p.spaced(meta.length > 60 ? meta.slice(0, 58) + '…' : meta, tx, ry + u(22), { font: p.f.bold, size: u(9.5), color: C.gold, track: u(1.3) });
    p.text(bestTimes > 1 ? `Career best, ${bestTimes} times.` : 'Career best.', tx, ry + u(40), { font: p.f.serifBold, size: u(36), color: '#F6EEDC', maxW: tw, maxLines: 1 });
    if (b.note && o.notes !== false) p.text(`“${b.note.trim()}”`, tx, ry + u(90), { font: p.f.italic, size: u(15), color: '#EADFC8', maxW: tw, maxLines: 2 });
    ry += h + u(12);
  }

  if (aces.length) {
    const show = aces.slice(0, 3), h = u(118);
    p.rect(rightX, ry, u(24), h, C.red);
    p.upright(aces.length === 1 ? 'HOLE-IN-ONE' : 'HOLES-IN-ONE', rightX + u(12), ry + h / 2, { size: u(9), color: '#F6EEDC', track: u(2.2) });
    const bw = (rightW - u(30) - u(8) * (show.length - 1)) / show.length;
    show.forEach((a, i) => {
      used.add(a.id);
      const bx = rightX + u(30) + i * (bw + u(8));
      p.rect(bx, ry, bw, h, C.panel, C.ink, u(1));
      p.rect(bx + u(3), ry + u(3), bw - u(6), h - u(6), undefined, C.ink, u(0.5));
      p.dot(bx + u(34), ry + h / 2, u(17), C.panel, C.red, u(1.6));
      p.text(String(i + 1), bx + u(17), ry + h / 2 - u(13), { font: p.f.serif, size: u(22), color: C.red, maxW: u(34), align: 'center' });
      const tx = bx + u(62), tw = bw - u(72);
      p.spaced(`${capsDate(a.date)} · ${a.course || ''}`.slice(0, 44), tx, ry + u(14), { font: p.f.bold, size: u(8.5), track: u(1.2) });
      const q = a.note && o.notes !== false ? `“${a.note.trim()}”` : 'Hole-in-one!';
      const qh = p.text(q, tx, ry + u(30), { font: p.f.serifBold, size: u(13.5), maxW: tw, maxLines: 3 });
      if (a.played_with?.length) p.text(`with ${names(a.played_with)}`, tx, ry + u(32) + qh, { font: p.f.italic, size: u(9.5), color: C.soft, maxW: tw, maxLines: 1 });
    });
    ry += h + u(12);
  }

  // "Rounds with ___": the person picked under Who's in it (first one), if exactly one is picked
  const buddy = o.feature?.trim();
  const buddyRounds = buddy ? rounds.filter((r) => (r.played_with || []).some((n) => key(n) === key(buddy))) : [];
  const buddyH = buddyRounds.length ? u(176) : 0;

  // round cards: rounds with notes, one per season (the best-scoring one), then the best of the rest
  {
    const cardsBottom = colBottom - buddyH - (buddyH ? u(12) : 0);
    const cardH = u(132), cgap = u(9);
    const rows = Math.max(0, Math.floor((cardsBottom - ry + cgap) / (cardH + cgap)));
    const slots = rows * 2;
    const withNotes = rounds.filter((r) => r.note && r.note.trim().length > 12 && !used.has(r.id) && r.total != null);
    const pickd: Entry[] = [];
    const bySeason = new Map<number, Entry[]>();
    for (const r of withNotes) bySeason.set(yearOf(r), [...(bySeason.get(yearOf(r)) || []), r]);
    const seasons = [...bySeason.keys()].sort((a, b) => a - b);
    const step = Math.max(1, seasons.length / Math.max(1, slots));
    for (let i = 0; i < seasons.length && pickd.length < slots; i += step) {
      const list = bySeason.get(seasons[Math.floor(i)]) || [];
      const fullOnes = list.filter(isFull);
      const choice = (fullOnes.length ? fullOnes : list).sort((a, b) => (a.total as number) - (b.total as number))[0];
      if (choice && !pickd.includes(choice)) pickd.push(choice);
    }
    for (const r of [...withNotes].sort((a, b) => (b.note || '').length - (a.note || '').length)) {
      if (pickd.length >= slots) break;
      if (!pickd.includes(r)) pickd.push(r);
    }
    pickd.sort((a, b) => a.date.localeCompare(b.date));
    const cw = (rightW - cgap) / 2;
    pickd.slice(0, slots).forEach((r, i) => {
      const cx = rightX + (i % 2) * (cw + cgap), cy = ry + Math.floor(i / 2) * (cardH + cgap);
      p.rect(cx, cy, cw, cardH, C.panel, C.rule, u(0.8));
      p.rect(cx, cy, cw, u(3.5), C.red);
      const meta = [capsDate(r.date), r.played_with?.length ? `with ${names(r.played_with)}` : ''].filter(Boolean).join(' · ');
      p.spaced(meta.length > 48 ? meta.slice(0, 46) + '…' : meta, cx + u(14), cy + u(13), { font: p.f.bold, size: u(8.3), color: C.ink, track: u(0.9) });
      p.text(r.course || 'Golf', cx + u(14), cy + u(26), { font: p.f.serifBold, size: u(17), maxW: cw - u(90), maxLines: 1 });
      p.text(String(r.total), cx + cw - u(14), cy + u(12), { font: p.f.serifBold, size: u(30), color: C.red, maxW: 0, align: 'right' });
      const tag = r.ace ? 'HOLE-IN-ONE' : nine(r) ? '9 HOLES' : /\beagle\b/i.test(r.note || '') ? 'EAGLE' : '';
      if (tag) {
        const tw = p.spacedWidth(tag, u(7.5), u(1.2)) + u(10);
        p.rect(cx + cw - u(14) - tw, cy + u(48), tw, u(13), C.red);
        p.spaced(tag, cx + cw - u(14) - tw / 2, cy + u(50.5), { size: u(7.5), color: '#F6EEDC', track: u(1.2), align: 'center' });
      }
      if (o.notes !== false) p.text(`“${(r.note || '').trim()}”`, cx + u(14), cy + u(tag ? 66 : 50), { font: p.f.serif, size: u(12.5), maxW: cw - u(28), maxLines: tag ? 4 : 5, lineGap: 0.12 });
    });
  }

  if (buddyRounds.length && buddy) {
    const y = colBottom - buddyH, x = rightX, w = rightW;
    p.rect(x, y, w, buddyH, C.panel, C.ink, u(1));
    p.rect(x + u(4), y + u(4), w - u(8), buddyH - u(8), undefined, C.ink, u(0.5));
    p.spaced(`Rounds with ${buddy}`, x + w / 2, y + u(16), { font: p.f.serifBold, size: u(14), track: u(2.4), align: 'center' });
    const together = buddyRounds.length;
    const bFull = buddyRounds.filter(isFull);
    const bBest = bFull.length ? bFull.reduce((a, r) => ((r.total as number) < (a.total as number) ? r : a)) : null;
    const span = `${yearOf(buddyRounds[0])}${yearOf(buddyRounds[buddyRounds.length - 1]) !== yearOf(buddyRounds[0]) ? ` – ${yearOf(buddyRounds[buddyRounds.length - 1])}` : ''}`;
    const cx = x + w / 2;
    p.text(String(together), cx - u(150), y + u(36), { font: p.f.serifBold, size: u(40), color: C.red, maxW: 0, align: 'right' });
    p.text(together === 1 ? 'round together' : 'rounds together', cx - u(140), y + u(44), { font: p.f.italic, size: u(12) });
    p.text(span, cx - u(140), y + u(60), { font: p.f.italic, size: u(11), color: C.soft });
    if (bBest) {
      p.text(String(bBest.total), cx + u(80), y + u(36), { font: p.f.serifBold, size: u(40), color: C.red, maxW: 0, align: 'right' });
      p.text('your best together', cx + u(90), y + u(44), { font: p.f.italic, size: u(12) });
      p.text(`${monthDay(bBest.date)}, ${yearOf(bBest)} · ${bBest.course || ''}`, cx + u(90), y + u(60), { font: p.f.italic, size: u(11), color: C.soft, maxW: w / 2 - u(100), maxLines: 1 });
    }
    // two of their notes from those rounds
    const quotes = buddyRounds.filter((r) => r.note && r.note.trim().length > 12).slice(-2);
    const qw = (w - u(44)) / 2;
    quotes.forEach((r, i) => {
      const qx = x + u(18) + i * (qw + u(8));
      p.text(`“${(r.note || '').trim()}”`, qx, y + u(96), { font: p.f.serif, size: u(11), maxW: qw, maxLines: 3 });
      p.text(`${monthDay(r.date)}, ${yearOf(r)}`, qx, y + u(150), { font: p.f.italic, size: u(9), color: C.soft });
    });
  }

  // ---------- bottom: the Career Scorecard ----------
  {
    const y = colBottom + u(14);
    p.line(L, y + u(8), L + W / 2 - u(150), y + u(8), C.soft, u(0.8));
    p.line(L + W / 2 + u(150), y + u(8), R, y + u(8), C.soft, u(0.8));
    p.spaced('The Career Scorecard', L + W / 2, y + u(1), { font: p.f.serifBold, size: u(13), track: u(3.6), align: 'center' });
    const seasons = years.slice(-40);
    const per = seasons.map((yr) => {
      const rs = rounds.filter((r) => yearOf(r) === yr), sc = rs.filter(isFull).map((r) => r.total as number);
      return { yr, rounds: rs.length, avg: sc.length ? sc.reduce((a, b) => a + b, 0) / sc.length : null,
        best: sc.length ? Math.min(...sc) : null, worst: sc.length ? Math.max(...sc) : null, under: sc.filter((x) => x < under).length };
    });
    const labelW = u(96), careerW = u(70);
    const colW = (W - labelW - careerW) / Math.max(1, per.length);
    const ty = y + u(26), rowH = u(30), headH = u(26);
    p.rect(L, ty, W, headH, C.green);
    p.rect(R - careerW, ty, careerW, headH, C.red);
    p.text('SEASON', L + u(10), ty + u(7), { font: p.f.bold, size: u(11.5), color: '#F6EEDC' });
    const hs = Math.min(u(14), colW * 0.38);
    per.forEach((c, i) => p.text(`’${String(c.yr).slice(2)}`, L + labelW + i * colW, ty + (headH - hs) / 2, { font: p.f.serifBold, size: hs, color: '#F6EEDC', maxW: colW, align: 'center' }));
    p.text('CAREER', R - careerW, ty + u(7), { font: p.f.bold, size: u(11.5), color: '#F6EEDC', maxW: careerW, align: 'center' });
    const minAvg = Math.min(...per.map((c) => c.avg ?? 999)), minBest = Math.min(...per.map((c) => c.best ?? 999));
    const rowsDef: [string, (c: typeof per[0]) => string, (c: typeof per[0]) => boolean, string][] = [
      ['Rounds', (c) => String(c.rounds), () => false, String(rounds.length)],
      ['Average', (c) => (c.avg == null ? '–' : c.avg.toFixed(1)), (c) => c.avg != null && c.avg === minAvg && per.length > 1, avg == null ? '–' : avg.toFixed(1)],
      ['Best', (c) => (c.best == null ? '–' : String(c.best)), (c) => c.best != null && c.best === minBest && per.length > 1, best == null ? '–' : String(best)],
      ['Worst', (c) => (c.worst == null ? '–' : String(c.worst)), () => false, scores.length ? String(Math.max(...scores)) : '–'],
      [`Under ${under}`, (c) => (c.under ? String(c.under) : '–'), () => false, String(underCount)],
    ];
    const fs = Math.min(u(13.5), colW * 0.36);
    rowsDef.forEach(([label, val, hi, career], r) => {
      const yy = ty + headH + r * rowH;
      p.rect(L, yy, W, rowH, r % 2 ? C.paper : C.panel);
      p.text(label, L + u(10), yy + (rowH - u(12.5)) / 2, { font: p.f.bold, size: u(12.5) });
      per.forEach((c, i) => {
        const cx = L + labelW + i * colW;
        const isHi = hi(c);
        if (isHi) p.rect(cx + u(1.5), yy + u(2), colW - u(3), rowH - u(4), C.red);
        p.text(val(c), cx, yy + (rowH - fs) / 2, { font: isHi ? p.f.bold : p.f.body, size: fs, color: isHi ? '#F6EEDC' : C.ink, maxW: colW, align: 'center' });
      });
      p.rect(R - careerW, yy, careerW, rowH, '#EFE3CC');
      p.text(career, R - careerW, yy + (rowH - u(13.5)) / 2, { font: p.f.bold, size: u(13.5), maxW: careerW, align: 'center' });
      p.line(L, yy + rowH, R, yy + rowH, C.rule, u(0.4));
    });
    const tableBottom = ty + headH + rowsDef.length * rowH;
    p.rect(L, ty, W, tableBottom - ty, undefined, C.ink, u(1));
    const foot = `Average, best and worst count 18-hole rounds only${years.length > 40 ? ' · last 40 seasons shown' : ''} · map: Natural Earth, GeoNames`;
    p.text(foot, L, tableBottom + u(5), { font: p.f.italic, size: u(9), color: C.soft, maxW: W, align: 'right' });
  }

  input.progress?.('Finishing the PDF…');
  return p.save();
}

/* ------------------------------------------------------------------ the vintage map */

let STATES: FeatureCollection | null = null;
function states() {
  if (!STATES) {
    const topo = statesTopo as unknown as Topology<{ states: GeometryCollection }>;
    STATES = feature(topo, topo.objects.states) as unknown as FeatureCollection;
  }
  return STATES;
}

type Pin = Course & { lat: number; lon: number };
type Box = { x0: number; y0: number; x1: number; y1: number };
const hit = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/** Smooth a line through points (Catmull-Rom → Bézier), so coarse map data looks hand-drawn. */
function smooth(pts: [number, number][]) {
  if (pts.length < 3) return pts.map(([x, y], i) => `${i ? 'L' : 'M'} ${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C ${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d;
}

function drawMap(p: Pdf, pins: Pin[], x: number, y: number, w: number, h: number, u: (n: number) => number) {
  // frame: a checkered border, like an old survey map
  const bw = u(10);
  p.rect(x, y, w, h, C.map);
  const ix = x + bw, iy = y + bw, iw = w - 2 * bw, ih = h - 2 * bw;
  if (!pins.length) {
    p.text('Pick courses from the nearby list when you log rounds, and they show up on this map.', ix + u(40), iy + ih / 2 - u(10),
      { font: p.f.italic, size: u(16), color: C.soft, maxW: iw - u(80), align: 'center' });
  } else {
    const lons = pins.map((q) => q.lon), lats = pins.map((q) => q.lat);
    const midLat = (Math.max(...lats) + Math.min(...lats)) / 2, midLon = (Math.max(...lons) + Math.min(...lons)) / 2;
    const spanLon = Math.max(0.35, (Math.max(...lons) - Math.min(...lons)) * 1.35), spanLat = Math.max(0.25, (Math.max(...lats) - Math.min(...lats)) * 1.35);
    // a box around the courses (corners clockwise for d3), padded, then fitted to the frame
    const box: Feature = { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[
      [midLon - spanLon / 2, midLat - spanLat / 2], [midLon - spanLon / 2, midLat + spanLat / 2], [midLon + spanLon / 2, midLat + spanLat / 2],
      [midLon + spanLon / 2, midLat - spanLat / 2], [midLon - spanLon / 2, midLat - spanLat / 2]]] } };
    const proj = geoConicConformal().parallels([midLat - 2, midLat + 2]).rotate([-midLon, 0]).fitExtent([[u(30), u(40)], [iw - u(30), ih - u(40)]], box);
    let d = '';
    const ctx = { moveTo: (a: number, b: number) => { d += `M ${a.toFixed(1)} ${b.toFixed(1)} `; }, lineTo: (a: number, b: number) => { d += `L ${a.toFixed(1)} ${b.toFixed(1)} `; },
      closePath: () => { d += 'Z '; }, arc: () => {}, beginPath: () => {} };
    const path = geoPath(proj, ctx as unknown as CanvasRenderingContext2D);
    const inView = ([px, py]: [number, number]) => px > -u(200) && px < iw + u(200) && py > -u(200) && py < ih + u(200);
    const proj2 = (lon: number, lat: number) => proj([lon, lat]) as [number, number] | null;

    p.clip(ix, iy, iw, ih, () => {
      // states, with a faint dash-dot border
      for (const f of states().features) {
        d = ''; path(f);
        if (d && !/NaN/.test(d)) p.svgPath(d.trim(), ix, iy, { stroke: C.stateLine, width: u(1.1) });
      }
      // lakes, then rivers (a soft halo, then the river)
      const R = riversData as { rivers: [number, number][][]; lakes: [number, number][][] };
      for (const lake of R.lakes) {
        const pts = lake.map(([lo, la]) => proj2(lo, la)).filter((q): q is [number, number] => !!q);
        if (pts.length > 2 && pts.some(inView)) p.svgPath(pts.map(([a, b], i) => `${i ? 'L' : 'M'} ${a.toFixed(1)} ${b.toFixed(1)}`).join(' ') + ' Z', ix, iy, { fill: C.water });
      }
      for (const pass of [0, 1]) {
        for (const ln of R.rivers) {
          const pts = ln.map(([lo, la]) => proj2(lo, la)).filter((q): q is [number, number] => !!q);
          if (pts.length < 2 || !pts.some(inView)) continue;
          p.svgPath(smooth(pts), ix, iy, pass ? { stroke: C.water, width: u(4) } : { stroke: C.waterHalo, width: u(13) });
        }
      }
      // state names, spaced out in faint italic capitals, in the middle of the part of each state on the map
      const taken: Box[] = [];
      const N = 24, seen = new Map<number, { sx: number; sy: number; n: number; nm: string }>();
      for (let gy = 1; gy < N; gy++) {
        for (let gx = 1; gx < N; gx++) {
          const px = (gx / N) * iw, py = (gy / N) * ih, ll = proj.invert?.([px, py]);
          if (!ll) continue;
          states().features.forEach((f, fi) => {
            if (!geoContains(f, ll)) return;
            const e = seen.get(fi) || { sx: 0, sy: 0, n: 0, nm: String((f.properties as { name?: string })?.name || '') };
            e.sx += px; e.sy += py; e.n += 1; seen.set(fi, e);
          });
        }
      }
      for (const e of seen.values()) {
        if (!e.nm || e.n < (N * N) * 0.06) continue;
        const cxs = e.sx / e.n, cys = e.sy / e.n, size = u(26);
        const track = u(14), tw = p.spacedWidth(e.nm, size, track, p.f.italic);
        const lx = Math.min(Math.max(cxs, tw / 2 + u(30)), iw - tw / 2 - u(30));
        p.spaced(e.nm, ix + lx, iy + cys - size / 2, { font: p.f.italic, size, color: '#A3896A', track, align: 'center' });
        taken.push({ x0: lx - tw / 2, y0: cys - size / 2, x1: lx + tw / 2, y1: cys + size / 2 });
      }

      const T = townsData as [string, string, number, number, number][];
      // big cities (250,000+ people) first, in bold spaced capitals like CINCINNATI on Grandpa's poster
      const flags = pins.map((q) => ({ q, xy: proj2(q.lon, q.lat) })).filter((f): f is { q: Pin; xy: [number, number] } => !!f.xy);
      const flagBoxes = flags.map(({ xy: [fx, fy] }) => ({ x0: fx - u(4), y0: fy - u(34), x1: fx + u(26), y1: fy + u(5) }));
      for (const [nm, , lo, la, pop] of T) {
        if (pop < 2500) break;
        const xy = proj2(lo, la);
        if (!xy || xy[0] < u(80) || xy[0] > iw - u(80) || xy[1] < u(40) || xy[1] > ih - u(40)) continue;
        const size = u(20), tw = p.spacedWidth(nm, size, u(3), p.f.serifBold);
        // just above the city if there's room, else just below
        for (const dy of [-u(18), u(26), -u(40)]) {
          const b = { x0: xy[0] - tw / 2, y0: xy[1] + dy - size, x1: xy[0] + tw / 2, y1: xy[1] + dy + u(2) };
          if ([...taken, ...flagBoxes].some((o2) => hit(b, o2))) continue;
          taken.push(b);
          p.spaced(nm, ix + xy[0], iy + xy[1] + dy - size, { font: p.f.serifBold, size, color: C.ink, track: u(3), align: 'center' });
          break;
        }
      }
      flagBoxes.forEach((b) => taken.push(b));

      // course flags and labels (most-played first, so they get the best spots)
      const top5 = new Set(pins.slice(0, 5).map((q) => q.n));
      const labels: { q: Pin; fx: number; fy: number; x: number; y: number; tw: number; th: number; nameSize: number; subSize: number; nm: string; sub: string; big: boolean }[] = [];
      for (const { q, xy: [fx, fy] } of flags) {
        const big = top5.has(q.n);
        const nameSize = big ? u(17) : u(12.5), subSize = u(9.5);
        const nm = q.name, sub = `${plural(q.rounds, 'round')}${q.best != null ? ` · best ${q.best}` : ''}`;
        const tw = Math.max(p.width(nm, p.f.serifBold, nameSize), p.width(sub, p.f.italic, subSize));
        const th = nameSize + subSize + u(4);
        const fits = (bx: number, by: number) => {
          const b = { x0: bx - u(2), y0: by - u(2), x1: bx + tw + u(2), y1: by + th + u(2) };
          return b.x0 > u(4) && b.x1 < iw - u(4) && b.y0 > u(4) && b.y1 < ih - u(4) && !taken.some((o2) => hit(b, o2));
        };
        // next to the flag if it fits; otherwise the nearest open space, with a thin line back to the flag
        let spot: [number, number] | null = null;
        for (const [bx, by] of [[fx + u(30), fy - u(30)], [fx - u(8) - tw, fy - u(30)], [fx + u(30), fy - u(8)], [fx - tw - u(8), fy - u(8)], [fx - tw / 2, fy + u(8)], [fx - tw / 2, fy - u(40) - th]] as [number, number][]) {
          if (fits(bx, by)) { spot = [bx, by]; break; }
        }
        for (let r = u(50); !spot && r < u(320); r += u(16)) {
          for (let a = 0; a < 24 && !spot; a++) {
            const ang = (a / 24) * Math.PI * 2, bx = fx + Math.cos(ang) * r - tw / 2, by = fy - u(12) + Math.sin(ang) * r - th / 2;
            if (fits(bx, by)) spot = [bx, by];
          }
        }
        if (!spot) spot = [fx + u(30), fy - u(30)];
        taken.push({ x0: spot[0], y0: spot[1], x1: spot[0] + tw, y1: spot[1] + th });
        labels.push({ q, fx, fy, x: spot[0], y: spot[1], tw, th, nameSize, subSize, nm, sub, big });
      }
      // leader lines first, so flags and names sit on top of them
      for (const l of labels) {
        const lx = Math.min(Math.max(l.fx, l.x), l.x + l.tw), ly = Math.min(Math.max(l.fy - u(24), l.y), l.y + l.th);
        if (Math.hypot(lx - l.fx, ly - (l.fy - u(24))) > u(40)) p.line(ix + l.fx + u(2), iy + l.fy - u(24), ix + lx, iy + ly, C.soft, u(0.7));
      }
      for (const l of labels) {
        const { fx, fy } = l;
        // flag: green oval base, pole, red pennant with the number
        p.svgPath(`M ${(fx - u(10)).toFixed(1)} ${fy.toFixed(1)} a ${u(10)} ${u(4)} 0 1 0 ${u(20)} 0 a ${u(10)} ${u(4)} 0 1 0 ${-u(20)} 0 Z`, ix, iy, { fill: C.flagBase, stroke: C.ink, width: u(0.7) });
        p.line(ix + fx, iy + fy, ix + fx, iy + fy - u(32), C.ink, u(1.2));
        p.svgPath(`M ${fx.toFixed(1)} ${(fy - u(32)).toFixed(1)} L ${(fx + u(24)).toFixed(1)} ${(fy - u(32)).toFixed(1)} L ${(fx + u(19)).toFixed(1)} ${(fy - u(25)).toFixed(1)} L ${(fx + u(24)).toFixed(1)} ${(fy - u(18)).toFixed(1)} L ${fx.toFixed(1)} ${(fy - u(18)).toFixed(1)} Z`, ix, iy, { fill: C.red });
        p.text(String(l.q.n), ix + fx, iy + fy - u(29.5), { font: p.f.bold, size: u(9), color: '#F6EEDC', maxW: u(19), align: 'center' });
        p.text(l.nm, ix + l.x, iy + l.y, { font: p.f.serifBold, size: l.nameSize, color: l.big ? C.red : C.ink });
        p.text(l.sub, ix + l.x, iy + l.y + l.nameSize + u(2), { font: p.f.italic, size: l.subSize, color: C.soft });
      }

      // towns: biggest first, skipping any that would crowd a label
      let shown = 0;
      for (const [nm, , lo, la, pop] of T) {
        if (shown >= 34) break;
        const xy = proj2(lo, la);
        if (!xy || xy[0] < u(20) || xy[0] > iw - u(120) || xy[1] < u(20) || xy[1] > ih - u(20)) continue;
        if (pop >= 2500) continue; // big cities were placed above
        const city = false;
        const size = city ? u(20) : u(10.5);
        const tw = city ? p.spacedWidth(nm, size, u(3), p.f.serifBold) : p.width(nm, p.f.italic, size);
        const b = city ? { x0: xy[0] - tw / 2, y0: xy[1] - size, x1: xy[0] + tw / 2, y1: xy[1] + u(4) } : { x0: xy[0] - u(5), y0: xy[1] - u(7), x1: xy[0] + u(9) + tw, y1: xy[1] + u(7) };
        if (taken.some((o2) => hit(b, o2))) continue;
        taken.push({ x0: b.x0 - u(10), y0: b.y0 - u(6), x1: b.x1 + u(10), y1: b.y1 + u(6) });
        if (city) {
          p.spaced(nm, ix + xy[0], iy + xy[1] - size, { font: p.f.serifBold, size, color: C.ink, track: u(3), align: 'center' });
        } else {
          p.dot(ix + xy[0], iy + xy[1], u(2.6), C.map, C.town, u(1));
          p.text(nm, ix + xy[0] + u(7), iy + xy[1] - size * 0.55, { font: p.f.italic, size, color: C.town });
        }
        shown++;
      }
    });
  }

  // compass rose, bottom right
  const cx = ix + iw - u(46), cy = iy + ih - u(60), r = u(26);
  p.svgPath(`M ${cx} ${cy - r} L ${cx + r * 0.22} ${cy} L ${cx} ${cy + r} L ${cx - r * 0.22} ${cy} Z`, 0, 0, { fill: C.ink });
  p.svgPath(`M ${cx - r} ${cy} L ${cx} ${cy - r * 0.22} L ${cx + r} ${cy} L ${cx} ${cy + r * 0.22} Z`, 0, 0, { stroke: C.ink, width: u(0.8) });
  p.dot(cx, cy, u(3), C.map, C.ink, u(0.8));
  p.text('N', cx, cy - r - u(16), { font: p.f.serifBold, size: u(12), maxW: 0, align: 'center' });

  // checkered frame
  const seg = u(16);
  p.rect(x, y, w, h, undefined, C.ink, u(1.2));
  p.rect(ix, iy, iw, ih, undefined, C.ink, u(0.8));
  for (let i = 0; x + i * seg < x + w; i += 2) {
    const sw = Math.min(seg, x + w - (x + i * seg));
    p.rect(x + i * seg, y, sw, bw, C.ink);
    p.rect(x + i * seg, y + h - bw, sw, bw, C.ink);
  }
  for (let i = 0; y + i * seg < y + h; i += 2) {
    const sh = Math.min(seg, y + h - (y + i * seg));
    p.rect(x, y + i * seg, bw, sh, C.ink);
    p.rect(x + w - bw, y + i * seg, bw, sh, C.ink);
  }
}
