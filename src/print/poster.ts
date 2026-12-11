import { fmt1, golfSummary, longDate, pick, plural, shortDate, yearSpan, type PrintInput, type PrintOptions } from './data';
import { IN, Pdf } from './kit';
import { drawCourseMap, onUsMap } from './map';
import type { Template } from './templates';

export const POSTER_SIZES = {
  large: { w: 24, h: 18, label: '24 × 18 in' },
  medium: { w: 16, h: 12, label: '16 × 12 in' },
};

/** The golf poster: the whole career on one sheet, landscape. Designed at 24×18 and scaled. */
export async function makePoster(t: Template, o: PrintOptions, input: PrintInput) {
  const rounds = pick(input.entries, o, 'golf');
  if (!rounds.length) throw new Error('There are no golf rounds in those years yet.');
  const g = golfSummary(rounds);
  const size = POSTER_SIZES[o.posterSize];
  const p = await Pdf.create(t, size.w * IN, size.h * IN, o.title, ((o.bleedMm || 0) / 25.4) * IN);
  const s = p.W / (24 * IN); // scale from the 24-inch design
  const u = (n: number) => n * s;
  p.newPage();
  p.frame();

  const M = u(110);
  const CW = p.W - 2 * M;
  const head = (txt: string) => (t.upperTitles ? txt.toUpperCase() : txt);

  // Header
  p.flag(M, u(98), u(92), t.soft, t.accent);
  p.flag(p.W - M - u(56), u(98), u(92), t.soft, t.accent);
  const tsz = p.fitSize(head(o.title), p.f.title, u(92), CW - u(260), u(40));
  p.text(head(o.title), M, u(92), { font: p.f.title, size: tsz, maxW: CW, align: 'center' });
  const sub = o.subtitle || `${yearSpan(rounds)} · ${plural(g.rounds, 'round')} of golf`;
  p.text(sub, M, u(212), { font: p.f.italic, size: u(30), color: t.soft, maxW: CW, align: 'center' });
  p.line(M, u(278), p.W - M, u(278), t.rule, u(2.5));
  p.line(M, u(286), p.W - M, u(286), t.rule, u(0.8));

  // Stat tiles
  const tiles = [
    { k: 'rounds', n: String(g.rounds), l: 'rounds' },
    { k: 'courses', n: String(g.courses.length), l: g.courses.length === 1 ? 'course' : 'courses' },
    { k: 'average', n: fmt1(g.avg), l: 'average' },
    { k: 'best', n: g.best == null ? '–' : String(g.best), l: 'best round' },
    { k: 'seasons', n: String(g.years.length), l: g.years.length === 1 ? 'season' : 'seasons' },
  ];
  // A look can feature one number: its tile is twice as wide and filled with the accent colour.
  const hero = t.hero !== 'none' ? tiles.findIndex((x) => x.k === t.hero) : -1;
  const tg = u(24), units = tiles.length + (hero >= 0 ? 1 : 0), tw = (CW - tg * (tiles.length - 1)) / units, ty = u(318), th = u(128);
  let tx = M;
  tiles.forEach((tile, i) => {
    const big = i === hero, w = big ? tw * 2 : tw;
    p.rect(tx, ty, w, th, big ? t.accent : t.tile, t.border === 'none' || big ? undefined : t.rule, u(1));
    p.text(tile.n, tx, ty + (big ? u(4) : u(16)), { font: p.f.title, size: big ? u(76) : u(58), color: big ? t.paper : t.accent, maxW: w, align: 'center' });
    p.text(tile.l.toUpperCase(), tx, ty + u(88), { font: p.f.bold, size: u(17), color: big ? t.paper : t.soft, maxW: w, align: 'center' });
    tx += w + tg;
  });

  // Three columns
  const top = u(500), bottom = p.H - u(150), gap = u(56);
  const w1 = CW * 0.42, w2 = CW * 0.27, w3 = CW - w1 - w2 - 2 * gap;
  const x1 = M, x2 = M + w1 + gap, x3 = x2 + w2 + gap;
  const section = (title: string, x: number, y: number, w: number) => {
    p.text(head(title), x, y, { font: p.f.title, size: u(32), color: t.accent });
    p.line(x, y + u(46), x + w, y + u(46), t.rule, u(1.5));
    return y + u(62);
  };

  // 1. The course register (counts per course are fine; never per person)
  {
    let y = section('The courses', x1, top, w1);
    const cols = [w1 * 0.47, w1 * 0.29, w1 * 0.12, w1 * 0.12];
    const avail = bottom - y - u(34);
    let fs = Math.min(u(21), Math.max(u(13), avail / (g.courses.length * 1.6)));
    let rowH = fs * 1.6;
    const fit = Math.floor(avail / rowH);
    const list = g.courses.length > fit ? g.courses.slice(0, fit - 1) : g.courses;
    if (g.courses.length > fit) { fs = u(13); rowH = fs * 1.6; }
    const hdr = ['Course', 'Where', 'Rounds', 'Best'];
    let cx = x1;
    hdr.forEach((h, i) => {
      p.text(h.toUpperCase(), cx + (i > 1 ? 0 : u(8)), y, { font: p.f.bold, size: u(14), color: t.soft, maxW: cols[i] - u(8), align: i > 1 ? 'right' : 'left' });
      cx += cols[i];
    });
    y += u(30);
    list.forEach((c, r) => {
      if (r % 2 === 0) p.rect(x1, y - fs * 0.25, w1, rowH, t.tile);
      const cells = [c.name, c.where, String(c.rounds), c.best == null ? '–' : String(c.best)];
      let x = x1;
      cells.forEach((v, i) => {
        p.text(v, x + (i > 1 ? 0 : u(8)), y, {
          font: i === 0 ? p.f.bold : p.f.body, size: fs, color: i === 1 ? t.soft : t.ink,
          maxW: cols[i] - u(16), maxLines: 1, align: i > 1 ? 'right' : 'left',
        });
        x += cols[i];
      });
      y += rowH;
    });
    if (list.length < g.courses.length) {
      p.text(`…and ${plural(g.courses.length - list.length, 'more course')}`, x1 + u(8), y + u(4), { font: p.f.italic, size: u(15), color: t.soft });
    }
  }

  // 2. Year by year, then the best rounds
  {
    let y = section('Year by year', x2, top, w2);
    const cols = [w2 * 0.28, w2 * 0.24, w2 * 0.24, w2 * 0.24];
    const years = g.years.slice(-12);
    const fs = years.length > 8 ? u(17) : u(20);
    ['Year', 'Rounds', 'Avg', 'Best'].forEach((h, i) => {
      p.text(h.toUpperCase(), x2 + cols.slice(0, i).reduce((a, b) => a + b, 0), y, { font: p.f.bold, size: u(14), color: t.soft, maxW: cols[i] - u(8), align: i ? 'right' : 'left' });
    });
    y += u(30);
    for (const yr of years) {
      const cells = [String(yr.year), String(yr.rounds), fmt1(yr.avg), yr.best == null ? '–' : String(yr.best)];
      let x = x2;
      cells.forEach((v, i) => {
        p.text(v, x, y, { font: i ? p.f.body : p.f.bold, size: fs, maxW: cols[i] - u(8), align: i ? 'right' : 'left' });
        x += cols[i];
      });
      y += fs * 1.6;
      p.line(x2, y - fs * 0.35, x2 + w2, y - fs * 0.35, t.rule, u(0.6));
    }

    y = section('Best rounds', x2, y + u(40), w2);
    for (const r of g.bestRounds) {
      if (y + u(70) > bottom) break;
      p.text(String(r.total), x2, y, { font: p.f.title, size: u(40), color: t.accent });
      const tx = x2 + u(92);
      p.text(r.course || '', tx, y + u(2), { font: p.f.bold, size: u(18), maxW: w2 - u(92), maxLines: 1 });
      p.text(shortDate(r.date), tx, y + u(28), { font: p.f.body, size: u(15), color: t.soft });
      y += u(66);
    }
  }

  // 3. Everyone you played with (alphabetical, no counts), a map of the courses, then highlights
  {
    const pins = o.map === false ? [] : g.courses.filter(onUsMap).map((c) => ({ lat: c.lat as number, lon: c.lon as number, name: c.name, rounds: c.rounds }));
    let y = section('Played with', x3, top, w3);
    if (g.playedWith.length) {
      const txt = g.playedWith.join('  ·  ');
      const room = (bottom - y) * (pins.length ? 0.28 : 0.55);
      let fs = u(21);
      while (fs > u(12) && p.measure(txt, w3, { size: fs, lineGap: 0.25 }) > room) fs -= u(0.5);
      y += p.text(txt, x3, y, { size: fs, maxW: w3, lineGap: 0.25, maxLines: Math.max(1, Math.floor(room / (fs * 1.47))) });
    } else {
      y += p.text('Mostly on your own.', x3, y, { font: p.f.italic, size: u(19), color: t.soft });
    }

    if (pins.length) {
      y = section('Where you’ve played', x3, y + u(40), w3);
      // Leave room for at least a couple of highlights under the map.
      const mh = Math.max(u(160), Math.min(w3 * 0.72, bottom - y - u(250)));
      drawCourseMap(p, pins, x3, y, w3, mh, s);
      y += mh;
    }

    const lines: [string, string][] = [];
    if (g.first) lines.push(['First round in here', `${longDate(g.first.date)}${g.first.course ? `, ${g.first.course}` : ''}`]);
    if (g.last && g.last !== g.first) lines.push(['Latest round', `${longDate(g.last.date)}${g.last.course ? `, ${g.last.course}` : ''}`]);
    if (g.courses[0] && g.courses[0].rounds > 1) lines.push(['Most played course', `${g.courses[0].name}, ${plural(g.courses[0].rounds, 'round')}`]);
    if (g.busiest && g.years.length > 1) lines.push(['Busiest season', `${g.busiest.year}, ${plural(g.busiest.rounds, 'round')}`]);
    const firstH = lines.length ? u(26) + p.measure(lines[0][1], w3, { size: u(18) }) : 0;
    if (lines.length && y + u(40) + u(62) + firstH <= bottom) y = section('Highlights', x3, y + u(40), w3);
    else lines.length = 0; // no room: leave the heading out too
    for (const [k, v] of lines) {
      const h = u(26) + p.measure(v, w3, { size: u(18) });
      if (y + h > bottom) break;
      p.text(k.toUpperCase(), x3, y, { font: p.f.bold, size: u(13), color: t.soft });
      y += u(22) + p.text(v, x3, y + u(22), { size: u(18), maxW: w3 }) + u(14);
    }
  }

  // Footer
  p.line(M, p.H - u(124), p.W - M, p.H - u(124), t.rule, u(0.8));
  p.text(`Kept round by round in Fairway Folio`, M, p.H - u(106), { font: p.f.italic, size: u(17), color: t.soft, maxW: CW, align: 'center' });

  input.progress?.('Finishing the PDF…');
  return p.save();
}
