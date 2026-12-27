import type { PDFImage } from 'pdf-lib';
import type { Entry, Photo } from '@/lib/types';
import {
  fmt1, golfSummary, longDate, monthDay, names, pick, plural, shortDate, yearOf, yearSpan,
  type PrintInput, type PrintOptions,
} from './data';
import { IN, Pdf } from './kit';
import type { Template } from './templates';

const PAGE_W = 8.5 * IN, PAGE_H = 11 * IN;
const L = 0.75 * IN, R = PAGE_W - 0.75 * IN, CW = R - L;
const TOP = 0.95 * IN, BOTTOM = PAGE_H - 0.85 * IN;

/** Lays content down the page and starts a new page when it runs out of room. */
class Flow {
  y = TOP;
  n = 0;
  running = '';
  constructor(public p: Pdf) {}

  page(opts: { numbered?: boolean } = {}) {
    const p = this.p, t = p.t;
    p.newPage();
    this.n += 1;
    this.y = TOP;
    if (opts.numbered !== false) {
      if (this.running) p.text(this.running.toUpperCase(), L, 0.5 * IN, { font: p.f.bold, size: 8, color: t.soft });
      p.text(String(this.n), L, PAGE_H - 0.55 * IN, { font: p.f.body, size: 9, color: t.soft, maxW: CW, align: 'center' });
      p.line(L, 0.5 * IN + 14, R, 0.5 * IN + 14, t.rule, 0.6);
    }
  }

  need(h: number) {
    if (this.y + h > BOTTOM) this.page();
  }
}

/** Loads and embeds photos once each, skipping any that can't be read. */
export async function photoLoader(p: Pdf, input: PrintInput, total: number) {
  const cache = new Map<string, PDFImage | null>();
  let done = 0;
  return async (ph: Photo, size: 'full' | 'thumb' = 'full') => {
    const k = ph.id + size;
    if (cache.has(k)) return cache.get(k) ?? null;
    done += 1;
    input.progress?.(`Adding photos (${Math.min(done, total)} of ${total})…`);
    let img: PDFImage | null = null;
    try {
      const b = await input.getPhoto(ph, size);
      if (b) {
        const u8 = new Uint8Array(b);
        img = u8[0] === 0x89 ? await p.doc.embedPng(u8) : await p.doc.embedJpg(u8);
      }
    } catch { img = null; }
    cache.set(k, img);
    return img;
  };
}

function cover(p: Pdf, title: string, sub: string, line: string, coverImg: PDFImage | null) {
  const t = p.t;
  p.newPage();
  p.frame();
  const head = t.upperTitles ? title.toUpperCase() : title;
  let y = 2.1 * IN;
  if (coverImg) {
    p.photo(coverImg, L + 0.25 * IN, 1.15 * IN, CW - 0.5 * IN, 4.1 * IN, t.rule);
    y = 5.75 * IN;
  } else {
    p.flag(PAGE_W / 2 - 0.3 * IN, 1.5 * IN, 1.1 * IN, t.soft, t.accent);
    y = 3.1 * IN;
  }
  const sz = p.fitSize(head, p.f.title, 40, CW - 0.4 * IN, 20);
  y += p.text(head, L, y, { font: p.f.title, size: sz, maxW: CW, align: 'center', maxLines: 3 }) + 10;
  p.line(PAGE_W / 2 - 60, y + 6, PAGE_W / 2 + 60, y + 6, t.accent, 1.5);
  y += 24;
  if (sub) y += p.text(sub, L + 0.4 * IN, y, { font: p.f.italic, size: 15, color: t.soft, maxW: CW - 0.8 * IN, align: 'center', maxLines: 3 }) + 6;
  p.text(line.toUpperCase(), L, PAGE_H - 1.45 * IN, { font: p.f.bold, size: 10, color: t.soft, maxW: CW, align: 'center' });
}

function chapter(f: Flow, year: number, line: string) {
  const p = f.p, t = p.t;
  f.running = String(year);
  f.page();
  p.text(String(year), L, f.y, { font: p.f.title, size: 64, color: t.accent });
  f.y += 82;
  f.y += p.text(line, L, f.y, { font: p.f.italic, size: 13, color: t.soft, maxW: CW });
  f.y += 10;
  p.line(L, f.y, R, f.y, t.rule, 1.5);
  f.y += 22;
}

function sectionTitle(f: Flow, title: string) {
  const p = f.p, t = p.t;
  f.need(60);
  p.text(t.upperTitles ? title.toUpperCase() : title, L, f.y, { font: p.f.title, size: 17, color: t.accent });
  f.y += 26;
  p.line(L, f.y, R, f.y, t.rule, 0.8);
  f.y += 12;
}

function photoRow(p: Pdf, imgs: PDFImage[], x: number, y: number, w: number, h: number) {
  const g = 8, n = imgs.length;
  const each = (w - g * (n - 1)) / n;
  imgs.forEach((im, i) => p.photo(im, x + i * (each + g), y, each, h, p.t.rule));
}

/* ------------------------------------------------------------------ golf book */

export async function makeGolfBook(t: Template, o: PrintOptions, input: PrintInput) {
  const rounds = pick(input.entries, o, 'golf');
  if (!rounds.length) throw new Error('There are no golf rounds in those years yet.');
  const g = golfSummary(rounds);
  const p = await Pdf.create(t, PAGE_W, PAGE_H, o.title);
  const f = new Flow(p);
  const wanted = o.photos ? rounds.reduce((a, r) => a + Math.min(3, input.photosOf(r.id).length), 0) : 0;
  const img = await photoLoader(p, input, wanted);

  cover(p, o.title, o.subtitle, `${yearSpan(rounds)}  ·  ${plural(g.rounds, 'round')}  ·  ${plural(g.courses.length, 'course')}`, null);
  f.n = 1;

  // At a glance
  f.running = 'At a glance';
  f.page();
  p.text(t.upperTitles ? 'AT A GLANCE' : 'At a glance', L, f.y, { font: p.f.title, size: 30, color: t.accent });
  f.y += 50;
  const tiles = [
    [String(g.rounds), 'rounds'], [String(g.courses.length), 'courses'], [fmt1(g.avg), 'average'], [g.best == null ? '–' : String(g.best), 'best'],
  ];
  const tw = (CW - 30) / 4;
  tiles.forEach(([n, l], i) => {
    const x = L + i * (tw + 10);
    p.rect(x, f.y, tw, 64, t.tile);
    p.text(n, x, f.y + 8, { font: p.f.title, size: 26, color: t.accent, maxW: tw, align: 'center' });
    p.text(l.toUpperCase(), x, f.y + 44, { font: p.f.bold, size: 8.5, color: t.soft, maxW: tw, align: 'center' });
  });
  f.y += 88;

  sectionTitle(f, 'Year by year');
  const yc = [CW * 0.25, CW * 0.25, CW * 0.25, CW * 0.25];
  const row = (cells: string[], bold = false, color?: string) => {
    f.need(18);
    let x = L;
    cells.forEach((v, i) => {
      p.text(v, x, f.y, { font: bold ? p.f.bold : p.f.body, size: bold ? 8.5 : 10.5, color, maxW: yc[i] - 6, align: i ? 'right' : 'left' });
      x += yc[i];
    });
    f.y += bold ? 15 : 17;
  };
  row(['YEAR', 'ROUNDS', 'AVERAGE', 'BEST'], true, t.soft);
  for (const yr of g.years) row([String(yr.year), String(yr.rounds), fmt1(yr.avg), yr.best == null ? '–' : String(yr.best)]);
  f.y += 16;

  if (g.bestRounds.length) {
    sectionTitle(f, 'Best rounds');
    for (const r of g.bestRounds) {
      f.need(22);
      p.text(String(r.total), L, f.y - 2, { font: p.f.title, size: 15, color: t.accent });
      p.text(`${r.course || ''}`, L + 44, f.y, { font: p.f.bold, size: 10.5, maxW: CW * 0.6, maxLines: 1 });
      p.text(shortDate(r.date), L, f.y, { size: 10.5, color: t.soft, maxW: CW, align: 'right' });
      f.y += 20;
    }
    f.y += 16;
  }

  sectionTitle(f, 'Courses');
  const cc = [CW * 0.5, CW * 0.3, CW * 0.1, CW * 0.1];
  const crow = (cells: string[], head = false) => {
    f.need(18);
    let x = L;
    cells.forEach((v, i) => {
      p.text(v, x, f.y, {
        font: head || i === 0 ? p.f.bold : p.f.body, size: head ? 8.5 : 10.5, color: head || i === 1 ? t.soft : t.ink,
        maxW: cc[i] - 6, maxLines: 1, align: i > 1 ? 'right' : 'left',
      });
      x += cc[i];
    });
    f.y += head ? 15 : 17;
  };
  crow(['COURSE', 'WHERE', 'ROUNDS', 'BEST'], true);
  for (const c of g.courses) crow([c.name, c.where, String(c.rounds), c.best == null ? '–' : String(c.best)]);

  // A chapter per season, every round in it
  const years = [...new Set(rounds.map(yearOf))];
  for (const year of years) {
    const rs = rounds.filter((r) => yearOf(r) === year);
    const ys = golfSummary(rs);
    const bits = [plural(rs.length, 'round')];
    if (ys.avg != null) bits.push(`average ${fmt1(ys.avg)}`);
    if (ys.best != null) bits.push(`best ${ys.best}`);
    chapter(f, year, `${bits.join('  ·  ')}\n${ys.courses.map((c) => c.name).join(', ')}`);
    // their own summary of the season, if they wrote one
    const summary = o.notes ? (input.seasons?.[year] || '').trim() : '';
    if (summary) {
      const lines = p.wrap(`“${summary}”`, p.f.italic, 12, CW - 20);
      for (const ln of lines) {
        f.need(17);
        p.rect(L, f.y, 2.5, 16.6, t.accent); // a bar down the side, a piece per line so it follows onto a new page
        f.y += p.text(ln, L + 14, f.y + 1, { font: p.f.italic, size: 12, lineGap: 0.15 }) + 2;
      }
      f.y += 20;
    }

    for (const r of rs) {
      const pics = o.photos ? input.photosOf(r.id).slice(0, 3) : [];
      const textW = CW - 70;
      const withTxt = r.played_with?.length ? `With ${names(r.played_with)}` : '';
      const note = o.notes ? (r.note || '').trim() : '';
      let h = 14 + 22 + (r.city || r.state ? 15 : 0);
      if (withTxt) h += p.measure(withTxt, textW, { size: 10.5 }) + 2;
      if (note) h += p.measure(note, textW, { font: p.f.italic, size: 10.5, lineGap: 0.15 }) + 4;
      const ph = pics.length ? (pics.length === 1 ? 2.6 * IN : 1.75 * IN) : 0;
      // A long note can run onto the next page; the heading and photos stay together.
      f.need(Math.min(h, BOTTOM - TOP - ph - 30) + (ph ? ph + 10 : 0) + 18);

      p.text(shortDate(r.date).toUpperCase(), L, f.y, { font: p.f.bold, size: 8.5, color: t.soft });
      if (r.total != null) {
        p.text(String(r.total), L, f.y - 3, { font: p.f.title, size: 24, color: t.accent, maxW: CW, align: 'right' });
        if (r.front != null && r.back != null) p.text(`${r.front} · ${r.back}`, L, f.y + 27, { size: 9, color: t.soft, maxW: CW, align: 'right' });
      }
      f.y += 14;
      f.y += p.text(r.course || 'Golf', L, f.y, { font: p.f.title, size: 16, maxW: textW, maxLines: 2 }) + 2;
      if (r.city || r.state) f.y += p.text([r.city, r.state].filter(Boolean).join(', '), L, f.y, { font: p.f.italic, size: 10.5, color: t.soft });
      if (withTxt) f.y += p.text(withTxt, L, f.y + 2, { size: 10.5, maxW: textW }) + 2;
      if (note) {
        const lines = p.wrap(note, p.f.italic, 10.5, textW);
        for (const ln of lines) {
          f.need(15);
          f.y += p.text(ln, L, f.y + 3, { font: p.f.italic, size: 10.5, lineGap: 0.15 });
        }
        f.y += 4;
      }
      if (pics.length) {
        const loaded = (await Promise.all(pics.map((x) => img(x)))).filter((x): x is PDFImage => !!x);
        if (loaded.length) {
          f.need(ph + 10);
          photoRow(p, loaded, L, f.y + 8, CW, ph);
          f.y += ph + 10;
        }
      }
      f.y += 10;
      p.line(L, f.y, R, f.y, t.rule, 0.6);
      f.y += 16;
    }
  }

  // Everyone, alphabetically, no counts
  if (g.playedWith.length) {
    f.running = 'Played with';
    f.page();
    p.text(t.upperTitles ? 'PLAYED WITH' : 'Played with', L, f.y, { font: p.f.title, size: 30, color: t.accent });
    f.y += 46;
    p.text('Everyone who teed it up with you in these pages.', L, f.y, { font: p.f.italic, size: 11.5, color: t.soft });
    f.y += 30;
    const colW = CW / 2 - 10, per = Math.floor((BOTTOM - f.y) / 18);
    g.playedWith.forEach((nm, i) => {
      if (i > 0 && i % (per * 2) === 0) { f.page(); f.y += 10; }
      const k = i % (per * 2);
      p.text(nm, L + (k >= per ? colW + 20 : 0), f.y + (k % per) * 18, { size: 11, maxW: colW, maxLines: 1 });
    });
  }

  input.progress?.('Finishing the PDF…');
  return p.save();
}

/* ------------------------------------------------------------------ yearbook */

export async function makeYearbook(t: Template, o: PrintOptions, input: PrintInput) {
  const events = pick(input.entries, o, 'life');
  const golf = o.golfInYearbook ? pick(input.entries, o, 'golf') : [];
  if (!events.length && !golf.length) throw new Error('There are no life events in those years yet.');
  const p = await Pdf.create(t, PAGE_W, PAGE_H, o.title);
  const f = new Flow(p);
  const wanted = o.photos ? events.reduce((a, e) => a + Math.min(3, input.photosOf(e.id).length), 0) + 1 : 0;
  const img = await photoLoader(p, input, wanted);

  // Cover: the most recent event that has a photo
  let coverImg: PDFImage | null = null;
  if (o.photos) {
    for (const e of [...events].reverse()) {
      const ph = input.photosOf(e.id)[0];
      if (ph && (coverImg = await img(ph))) break;
    }
  }
  const all = [...events, ...golf].sort((a, b) => a.date.localeCompare(b.date));
  const span = yearSpan(all);
  const coverLine = [span, events.length ? plural(events.length, 'life event') : '', golf.length ? plural(golf.length, 'round') + ' of golf' : '']
    .filter(Boolean).join('  ·  ');
  cover(p, o.title, o.subtitle, coverLine, coverImg);
  f.n = 1;

  const years = [...new Set(all.map(yearOf))];
  for (const year of years) {
    const ev = events.filter((e) => yearOf(e) === year);
    const rs = golf.filter((r) => yearOf(r) === year);
    const bits = [];
    if (ev.length) bits.push(plural(ev.length, 'life event'));
    if (rs.length) bits.push(`${plural(rs.length, 'round')} of golf`);
    chapter(f, year, bits.join('  ·  '));

    for (const e of ev) await eventBlock(f, e, o, o.photos ? input.photosOf(e.id).slice(0, 3) : [], img);

    if (rs.length) golfBox(f, year, rs);
  }

  input.progress?.('Finishing the PDF…');
  return p.save();
}

async function eventBlock(f: Flow, e: Entry, o: PrintOptions, pics: Photo[], img: (p: Photo) => Promise<PDFImage | null>) {
  const p = f.p, t = p.t;
  const loaded = (await Promise.all(pics.map((x) => img(x)))).filter((x): x is PDFImage => !!x);
  const sub = [e.place, e.played_with?.length ? `with ${names(e.played_with)}` : ''].filter(Boolean).join('  ·  ');
  const note = o.notes ? (e.note || '').trim() : '';

  if (loaded.length) {
    // Photo-led: the picture first, then the words under it.
    const ph = loaded.length === 1 ? 3.9 * IN : 3.1 * IN;
    const textH = 40 + (sub ? p.measure(sub, CW, { font: p.f.italic, size: 11 }) : 0)
      + Math.min(note ? p.measure(note, CW, { size: 11, lineGap: 0.2 }) : 0, 90);
    f.need(ph + 14 + textH);
    const y = f.y;
    if (loaded.length === 1) p.photo(loaded[0], L, y, CW, ph, t.rule);
    else if (loaded.length === 2) photoRow(p, loaded, L, y, CW, ph);
    else {
      const big = CW * 0.64, small = CW - big - 8, sh = (ph - 8) / 2;
      p.photo(loaded[0], L, y, big, ph, t.rule);
      p.photo(loaded[1], L + big + 8, y, small, sh, t.rule);
      p.photo(loaded[2], L + big + 8, y + sh + 8, small, sh, t.rule);
    }
    f.y += ph + 14;
    p.text(longDate(e.date).toUpperCase(), L, f.y, { font: p.f.bold, size: 8.5, color: t.accent });
    f.y += 14;
    f.y += p.text(e.title || '', L, f.y, { font: p.f.title, size: 20, maxW: CW, maxLines: 2 }) + 2;
  } else {
    // No photo: a compact entry with the date in the margin.
    const dateW = 64, tw = CW - dateW;
    const h = 24 + (sub ? p.measure(sub, tw, { font: p.f.italic, size: 11 }) : 0) + Math.min(note ? p.measure(note, tw, { size: 11 }) : 0, 60);
    f.need(h + 10);
    p.rect(L, f.y + 1, 2.5, h - 4, t.accent);
    p.text(monthDay(e.date).toUpperCase(), L + 10, f.y + 3, { font: p.f.bold, size: 9, color: t.accent });
    f.y += p.text(e.title || '', L + dateW, f.y, { font: p.f.title, size: 15, maxW: tw, maxLines: 2 }) + 2;
    if (sub) f.y += p.text(sub, L + dateW, f.y, { font: p.f.italic, size: 11, color: t.soft, maxW: tw });
    if (note) for (const ln of p.wrap(note, p.f.body, 11, tw)) { f.need(16); f.y += p.text(ln, L + dateW, f.y + 2, { size: 11, lineGap: 0.2 }); }
    f.y += 22;
    return;
  }
  if (sub) f.y += p.text(sub, L, f.y, { font: p.f.italic, size: 11, color: t.soft, maxW: CW });
  if (note) for (const ln of p.wrap(note, p.f.body, 11, CW)) { f.need(16); f.y += p.text(ln, L, f.y + 3, { size: 11, lineGap: 0.2 }); }
  f.y += 30;
}

function golfBox(f: Flow, year: number, rs: Entry[]) {
  const p = f.p, t = p.t;
  const g = golfSummary(rs);
  const lines = [
    [plural(g.rounds, 'round'), g.best != null ? `best ${g.best}` : '', g.avg != null ? `average ${fmt1(g.avg)}` : ''].filter(Boolean).join('  ·  '),
    g.courses.length ? `Courses: ${g.courses.map((c) => c.name).join(', ')}` : '',
    g.playedWith.length ? `Played with ${names(g.playedWith)}` : '',
  ].filter(Boolean);
  const inner = CW - 32;
  const h = 44 + lines.reduce((a, l) => a + p.measure(l, inner, { size: 10.5 }) + 3, 0);
  f.need(Math.min(h, BOTTOM - TOP) + 10);
  p.rect(L, f.y, CW, h, t.tile, t.border === 'none' ? undefined : t.rule, 0.8);
  p.flag(L + 16, f.y + 15, 18, t.soft, t.accent);
  p.text(t.upperTitles ? `GOLF IN ${year}` : `Golf in ${year}`, L + 40, f.y + 14, { font: p.f.title, size: 14, color: t.accent });
  let y = f.y + 40;
  for (const l of lines) y += p.text(l, L + 16, y, { size: 10.5, maxW: inner }) + 3;
  f.y += h + 24;
}
