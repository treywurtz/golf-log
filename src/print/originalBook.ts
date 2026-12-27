/**
 * The Original golf book: the layout of the book made for Grandpa ("Grandpa's Fairway Folio"),
 * filled in with whoever's log it is.
 *
 * Cover with a photo, an optional note at the front, By the Numbers, photos, contents,
 * an optional "Rounds with ___" chapter, a chapter per season (stats, best round, courses,
 * who you played with, then every round), the Register of Courses and Playing Partners.
 */
import type { PDFPage } from 'pdf-lib';
import type { Entry, Photo } from '@/lib/types';
import { photoLoader } from './books';
import { isFull, pick, yearOf, type PrintInput, type PrintOptions } from './data';
import { IN, Pdf } from './kit';
import type { Template } from './templates';

const W = 8.5 * IN, H = 11 * IN;
const L = 43.5, R = W - 43.5, CW = R - L, MID = W / 2;
const TOP = 40, BOTTOM = H - 52;

// Colours measured from the printed book.
const C = {
  ink: '#3B2F22', red: '#8E2F25', brown: '#7A5C3A', dots: '#CDB991', divider: '#D6CBBB',
  boxText: '#F4ECD8', boxLabel: '#D9C38F', frame: '#6B5035', mat: '#D8D2C8',
};

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const parts = (s: string) => s.split('-').map(Number);
/** "FRI · APR 2, 1999" */
function dayLabel(s: string) {
  const [y, m, d] = parts(s);
  return `${DAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} · ${MONTHS[m - 1].slice(0, 3).toUpperCase()} ${d}, ${y}`;
}
const monthDayLong = (s: string) => { const [, m, d] = parts(s); return `${MONTHS[m - 1]} ${d}`; };
const fullDate = (s: string) => { const [y, m, d] = parts(s); return `${MONTHS[m - 1]} ${d}, ${y}`; };
/** "1999–05", or just "2012" */
const span = (a: number, b: number) => (a === b ? String(a) : `${a}–${String(b).slice(-2)}`);
/** "Tom, Jeff & Ace" */
const withList = (l: string[]) => (l.length <= 1 ? l.join('') : `${l.slice(0, -1).join(', ')} & ${l[l.length - 1]}`);
const k = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
const nine = (r: Entry) => r.total != null && !isFull(r);
const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);

/** Pages, page numbers and where the next line goes. */
class Book {
  y = TOP;
  n = 0;
  constructor(public p: Pdf) {}
  page(numbered = true) {
    const p = this.p;
    p.newPage();
    this.y = TOP;
    if (numbered) {
      this.n += 1;
      p.text(String(this.n), 0, H - 30, { font: p.f.body, size: 7, color: C.brown, maxW: W, align: 'center' });
    }
    return p.page;
  }
  room(h: number) { return this.y + h <= BOTTOM; }
  need(h: number) { if (!this.room(h)) this.page(); }
}

export async function makeOriginalBook(t: Template, o: PrintOptions, input: PrintInput) {
  const rounds = pick(input.entries, o, 'golf');
  if (!rounds.length) throw new Error('There are no golf rounds in those years yet.');
  const p = await Pdf.create({ ...t, paper: '#FFFFFF', ink: C.ink }, W, H, o.title);
  const b = new Book(p);
  const f = p.f;

  /* ---------------------------------------------------------------- the numbers */
  const full = rounds.filter(isFull), scores = full.map((r) => r.total as number);
  const best = scores.length ? Math.min(...scores) : null;
  const under = best != null && best < 80 ? 80 : best != null && best < 90 ? 90 : 100;
  const years = [...new Set(rounds.map(yearOf))];
  const courseKey = (r: Entry) => k(r.course || '');

  type CourseRow = { name: string; state: string; first: number; last: number; rounds: number; best: number | null; best9: number | null };
  const courseMap = new Map<string, CourseRow>();
  for (const r of rounds) {
    if (!r.course?.trim()) continue;
    const c = courseMap.get(courseKey(r)) || { name: r.course.trim(), state: '', first: yearOf(r), last: yearOf(r), rounds: 0, best: null, best9: null };
    c.rounds += 1;
    c.last = yearOf(r);
    if (r.state) c.state = r.state;
    if (isFull(r) && (c.best == null || (r.total as number) < c.best)) c.best = r.total;
    if (nine(r) && (c.best9 == null || (r.total as number) < c.best9)) c.best9 = r.total;
    courseMap.set(courseKey(r), c);
  }
  const courses = [...courseMap.values()].sort((a, c) => c.rounds - a.rounds || a.name.localeCompare(c.name));

  const people = new Map<string, string>();
  for (const r of rounds) for (const n of r.played_with || []) if (n.trim() && !people.has(k(n))) people.set(k(n), n.trim());
  const partners = [...people.values()].sort((a, c) => a.localeCompare(c, undefined, { sensitivity: 'base' }));

  const buddy = o.feature?.trim() || '';
  const withBuddy = (r: Entry) => !!buddy && (r.played_with || []).some((n) => k(n) === k(buddy));
  const buddyRounds = rounds.filter(withBuddy);
  const aces = rounds.filter((r) => r.ace);

  /* ---------------------------------------------------------------- photos */
  type Pic = { ph: Photo; r: Entry };
  const allPics: Pic[] = o.photos ? rounds.flatMap((r) => input.photosOf(r.id).map((ph) => ({ ph, r }))) : [];
  const coverPic = allPics[allPics.length - 1];
  let pagePics = allPics.length > 1 ? allPics.slice(0, -1) : [];
  if (pagePics.length > 8) pagePics = Array.from({ length: 8 }, (_, i) => pagePics[Math.round((i * (pagePics.length - 1)) / 7)]);
  const img = await photoLoader(p, input, (coverPic ? 1 : 0) + pagePics.length);

  /* ---------------------------------------------------------------- small pieces */
  const spacedLabel = (s: string, x: number, y: number, color = C.brown, size = 6.5, align: 'left' | 'center' | 'right' = 'left', light = false) =>
    p.spaced(s, x, y, { font: light ? f.body : f.bold, size, track: size * (light ? 0.2 : 0.24), color, align });

  const dotted = (x1: number, x2: number, y: number) => {
    for (let x = x1; x < x2; x += 2.4) p.rect(x, y, 1.1, 0.7, C.dots);
  };

  /** A row of big numbers with small labels under them, split by thin lines (By the Numbers, chapter heads). */
  const statRow = (items: [string, string][], y: number, numSize: number, gap: number) => {
    const widths = items.map(([n, l]) => Math.max(p.width(n, f.title, numSize), p.spacedWidth(l, 7, 1.4, f.body)) + gap * 2);
    let x = MID - widths.reduce((a, c) => a + c, 0) / 2;
    items.forEach(([n, l], i) => {
      const cx = x + widths[i] / 2;
      p.text(n, cx - 200, y, { font: f.title, size: numSize, color: C.ink, maxW: 400, align: 'center' });
      spacedLabel(l, cx, y + numSize * 1.12, C.brown, 7, 'center', true);
      if (i) p.line(x, y + 2, x, y + numSize * 1.12 + 10, C.divider, 0.8);
      x += widths[i];
    });
  };

  /** A quote with a red bar down its left side. Returns the height used. */
  const quote = (kicker: string, text: string, when: string, x: number, y: number, w: number) => {
    let h = 0;
    if (kicker) { spacedLabel(kicker, x + 14, y + 2, C.brown, 6.8); h += 14; }
    const body = `“${text.trim()}”`;
    const lines = p.wrap(body, f.italic, 11.2, w - 20);
    lines.forEach((ln, i) => {
      p.text(ln, x + 14, y + h + i * 14, { font: f.italic, size: 11.2, color: C.ink });
      const dw = p.width(ln, f.italic, 11.2);
      if (i === lines.length - 1 && when) {
        const wx = x + 14 + dw + 5;
        if (wx + p.width(when, f.serif, 8) <= x + w) p.text(when, wx, y + h + i * 14 + 3, { font: f.serif, size: 8, color: C.brown });
      }
    });
    h += lines.length * 14 + 2;
    p.rect(x, y - 2, 3, h + 4, C.red);
    return h + 4;
  };

  /** "Campbell County 23, California 13, …" with the counts small and red. Returns the height used. */
  const countedList = (items: [string, number][], x: number, y: number, w: number) => {
    const size = 9.8, lh = 13, sup = 6.6;
    let cx = x, cy = y;
    const place = (word: string, wdt: number, draw: (px: number, py: number) => void) => {
      if (cx > x && cx + wdt > x + w) { cx = x; cy += lh; }
      draw(cx, cy);
      cx += wdt;
    };
    items.forEach(([name, n], i) => {
      const words = name.split(/\s+/);
      words.forEach((wd, j) => {
        const last = j === words.length - 1;
        const ww = p.width(wd, f.note, size);
        const nw = last ? p.width(String(n), f.bold, sup) + 2 : 0;
        const comma = last && i < items.length - 1 ? ',' : '';
        const cw = comma ? p.width(comma, f.note, size) : 0;
        place(wd, ww + nw + cw, (px, py) => {
          p.text(wd, px, py, { font: f.note, size, color: C.ink });
          if (last) p.text(String(n), px + ww + 2, py + 0.5, { font: f.bold, size: sup, color: C.red });
          if (comma) p.text(comma, px + ww + nw, py, { font: f.note, size, color: C.ink });
        });
        cx += p.width(' ', f.note, size);
      });
    });
    return cy - y + lh;
  };

  /** Score boxes under the course name: OUT / IN / TOTAL, or one dark box. Returns the height used. */
  const scoreBoxes = (r: Entry, x: number, y: number) => {
    if (r.total == null) return 0;
    const box = (bx: number, w: number, label: string, val: string, dark: boolean) => {
      p.rect(bx, y, w, 19.5, dark ? C.ink : '#FFFFFF', dark ? undefined : C.ink, 0.6);
      p.text(label, bx, y + 1.4, { font: f.bold, size: 5, color: dark ? C.boxLabel : C.brown, maxW: w, align: 'center' });
      p.text(val, bx, y + 7.2, { font: f.bold, size: 9.4, color: dark ? C.boxText : C.ink, maxW: w, align: 'center' });
    };
    if (r.front != null && r.back != null) {
      box(x, 20.5, 'OUT', String(r.front), false);
      box(x + 21.5, 20.5, 'IN', String(r.back), false);
      box(x + 43, 22.5, 'TOTAL', String(r.total), true);
    } else {
      box(x, 26, nine(r) ? '9 HOLES' : '18 HOLES', String(r.total), true);
    }
    return 19.5;
  };

  const tag = (s: string, x: number, y: number, color = C.red) => {
    const w = p.spacedWidth(s, 5.4, 0.9, f.bold) + 10;
    p.rect(x, y, w, 10, '#FFFFFF', color, 0.6);
    p.spaced(s, x + 5, y + 2.4, { font: f.bold, size: 5.4, track: 0.9, color });
    return w;
  };

  /** One round: date, course, state and scores on the left; who with, the note and tags on the right. */
  const NOTE = 11.2, NLH = 15, RX = L + 107, RW = R - RX;
  const roundEntry = (r: Entry) => {
    const note = o.notes ? (r.note || '').trim() : '';
    const noteLines = note ? p.wrap(note, f.note, NOTE, RW) : [];
    const tags = [r.ace ? 'HOLE-IN-ONE' : '', withBuddy(r) ? `WITH ${buddy}` : ''].filter(Boolean);
    const who = r.played_with?.length ? `with ${withList(r.played_with)}` : '';
    const rightH = (who ? 13 : 0) + noteLines.length * NLH + (tags.length ? 18 : 0);
    const leftH = 9 + 12 + (r.state ? 11 : 0) + (r.total != null ? 23 : 0);
    const h = Math.max(leftH, rightH) + 14;
    // A long note may continue on the next page; a short entry stays in one piece.
    if (!b.room(h) && (h < (BOTTOM - TOP) * 0.45 || BOTTOM - b.y < 110)) b.page();

    const y0 = b.y;
    let ly = y0;
    p.spaced(dayLabel(r.date), L, ly, { font: f.bold, size: 6.4, track: 0.5, color: C.brown });
    ly += 9;
    ly += p.text(r.course?.trim() || 'Golf', L, ly, { font: f.serifBold, size: 10.6, color: C.ink, maxW: 100, maxLines: 2 });
    if (r.state) { spacedLabel(r.state, L, ly + 1, C.brown, 6, 'left', true); ly += 11; }
    ly += 3;
    ly += scoreBoxes(r, L, ly);
    const leftPage = p.page;

    let ry = y0;
    if (who) { p.text(who, RX, ry - 1, { font: f.italic, size: 9.8, color: C.brown, maxW: RW, maxLines: 1 }); ry += 13; }
    for (const ln of noteLines) {
      if (ry + NLH > BOTTOM) { b.page(); ry = b.y; }
      p.text(ln, RX, ry, { font: f.note, size: NOTE, color: C.ink });
      ry += NLH;
    }
    if (tags.length) {
      if (ry + 16 > BOTTOM) { b.page(); ry = b.y; }
      let tx = RX;
      ry += 5;
      for (const s of tags) tx += tag(s, tx, ry) + 6;
      ry += 13;
    }
    const end = (p.page === leftPage ? Math.max(ly, ry) : ry) + 3;
    dotted(L, R, end);
    b.y = end + 7;
  };

  /** A chapter's opening: "CHAPTER N", a big title and a rule. */
  const chapterHead = (num: number, title: string, size: number) => {
    b.page();
    spacedLabel(`CHAPTER ${num}`, MID, b.y - 1, C.red, 8.6, 'center');
    const z = p.fitSize(title, f.title, size, CW);
    p.text(title, L, b.y + 12, { font: f.title, size: z, color: C.ink, maxW: CW, align: 'center' });
    b.y += 12 + z * 1.2 + 6;
    p.line(MID - 160, b.y, MID + 160, b.y, C.ink, 1.6);
    b.y += 10;
  };

  const sectionRule = (label: string) => {
    b.need(60);
    spacedLabel(label, L, b.y, C.red, 7.6);
    b.y += 14;
    p.line(L, b.y, R, b.y, C.ink, 0.9);
    b.y += 8;
  };

  const pageTitle = (title: string, y: number) => p.text(title, L, y, { font: f.title, size: 27, color: C.ink, maxW: CW, align: 'center' });

  const contents: { label: string; page: number }[] = [];

  /* ---------------------------------------------------------------- cover */
  input.progress?.('Making the cover…');
  b.page(false);
  p.rect(29, 29, W - 58, H - 58, undefined, C.frame, 1.6);
  p.rect(37, 37, W - 74, H - 74, undefined, C.frame, 0.6);
  const coverImg = coverPic ? await img(coverPic.ph) : null;
  // Two even lines read better than one long and one short ("Grandpa’s / Fairway Folio").
  let titleLines = p.wrap(o.title, f.title, 48, 470);
  if (titleLines.length === 2) {
    const words = o.title.trim().split(/\s+/);
    let bestSplit = titleLines, bestW = Infinity;
    for (let i = 1; i < words.length; i++) {
      const two = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
      const w = Math.max(...two.map((x) => p.width(x, f.title, 48)));
      if (w <= 470 && w < bestW) { bestW = w; bestSplit = two; }
    }
    titleLines = bestSplit;
  }
  let cy = coverImg ? 175 : 270;
  for (const ln of titleLines.slice(0, 3)) { p.text(ln, L, cy, { font: f.title, size: 48, color: C.ink, maxW: CW, align: 'center' }); cy += 50; }
  if (o.subtitle) { cy += 4; cy += p.text(o.subtitle, L + 60, cy, { font: f.italic, size: 14, color: C.brown, maxW: CW - 120, align: 'center', maxLines: 2 }); }
  const y1 = yearOf(rounds[0]), y2 = yearOf(rounds[rounds.length - 1]);
  const yearsLine = y1 === y2 ? String(y1) : `${y1}  —  ${y2}`;
  if (coverImg) {
    const top = Math.max(cy + 26, 322), maxW = 405, maxH = Math.min(258, 600 - top);
    const s = Math.min(maxW / coverImg.width, maxH / coverImg.height);
    const iw = coverImg.width * s, ih = coverImg.height * s;
    p.rect(MID - iw / 2 - 4, top - 4, iw + 8, ih + 8, '#FFFFFF', C.mat, 0.8);
    p.photo(coverImg, MID - iw / 2, top, iw, ih);
    spacedLabel(yearsLine, MID, top + ih + 30, C.brown, 9, 'center');
  } else {
    p.line(MID - 50, cy + 16, MID + 50, cy + 16, C.red, 1.2);
    spacedLabel(yearsLine, MID, cy + 36, C.brown, 9, 'center');
  }
  b.page(false); // the inside of the cover

  /* ---------------------------------------------------------------- a note at the front */
  const ded = (o.dedication || '').replace(/\r/g, '').split('\n').map((s) => s.trim());
  while (ded.length && !ded[ded.length - 1]) ded.pop();
  while (ded.length && !ded[0]) ded.shift();
  if (ded.length) {
    b.page();
    // First line is the heading ("To Grandpa"), the last the signature, if there's more than one line.
    const head = ded.length > 1 && ded[0].length <= 40 ? ded.shift()! : '';
    const sign = ded.length > 1 && ded[ded.length - 1].length <= 60 ? ded.pop()! : '';
    let dy = 199;
    if (head) { p.text(head, L, dy, { font: f.title, size: 30, color: C.ink, maxW: CW, align: 'center' }); dy += 63; }
    for (const para of ded) {
      if (!para) { dy += 13; continue; }
      dy += p.text(para, 130, dy, { font: f.serif, size: 13, color: C.ink, maxW: W - 260, align: 'center', lineGap: 0.32 });
    }
    if (sign) p.text(sign, L, dy + 38, { font: f.italic, size: 13.5, color: C.brown, maxW: CW, align: 'center' });
  }

  /* ---------------------------------------------------------------- by the numbers */
  b.page();
  contents.push({ label: 'By the Numbers', page: b.n });
  pageTitle('By the Numbers', 306);
  const timesBest = best == null ? 0 : scores.filter((x) => x === best).length;
  const underCount = scores.filter((x) => x < under).length;
  const nums: [string, string][] = [[String(rounds.length), rounds.length === 1 ? 'round' : 'rounds'], [String(courses.length), courses.length === 1 ? 'course' : 'courses']];
  const career = avg(scores);
  if (career != null) nums.push([career.toFixed(1), 'career average']);
  if (best != null) nums.push([String(best), timesBest > 1 ? `career best · ${timesBest}×` : 'career best']);
  if (aces.length) nums.push([String(aces.length), aces.length === 1 ? 'hole-in-one' : 'holes-in-one']);
  else if (underCount) nums.push([String(underCount), `under ${under}`]);
  statRow(nums, 366, 42, 16);

  /* ---------------------------------------------------------------- photos */
  if (pagePics.length) {
    input.progress?.('Adding photos…');
    for (let i = 0; i < pagePics.length; i += 2) {
      b.page();
      if (i === 0) { contents.push({ label: 'Photos', page: b.n }); pageTitle('Photos', b.y); }
      const pair = pagePics.slice(i, i + 2);
      const slotTop = i === 0 ? 100 : 60, slotH = (BOTTOM - slotTop - 10) / 2;
      for (let j = 0; j < pair.length; j++) {
        const im = await img(pair[j].ph);
        if (!im) continue;
        const maxW = CW - 60, maxH = slotH - 44;
        const s = Math.min(maxW / im.width, maxH / im.height);
        const iw = im.width * s, ih = im.height * s;
        const top = slotTop + j * slotH + (maxH - ih) / 2;
        p.rect(MID - iw / 2 - 4, top - 4, iw + 8, ih + 8, '#FFFFFF', C.mat, 0.8);
        p.photo(im, MID - iw / 2, top, iw, ih);
        const r = pair[j].r;
        p.text(`${r.course?.trim() || 'Golf'} · ${fullDate(r.date)}`, L, top + ih + 14, { font: f.italic, size: 11, color: C.brown, maxW: CW, align: 'center', maxLines: 1 });
      }
    }
  }

  /* ---------------------------------------------------------------- contents (filled in at the end) */
  const tocRows = 1 + (pagePics.length ? 1 : 0) + (buddyRounds.length ? 1 : 0) + years.length + 2;
  const PER_TOC = 39;
  const tocPages: { page: PDFPage; n: number }[] = [];
  for (let i = 0; i < Math.ceil(tocRows / PER_TOC); i++) tocPages.push({ page: b.page(), n: b.n });

  /* ---------------------------------------------------------------- rounds with ___ */
  let chapterNo = 0;
  if (buddyRounds.length) {
    input.progress?.(`Writing the chapter with ${buddy}…`);
    chapterNo += 1;
    chapterHead(chapterNo, `Rounds with ${buddy}`, 40);
    contents.push({ label: `Chapter ${chapterNo} · Rounds with ${buddy}`, page: b.n });
    const bs = buddyRounds.filter(isFull).map((r) => r.total as number);
    const by = buddyRounds.map(yearOf);
    const items: [string, string][] = [[String(buddyRounds.length), buddyRounds.length === 1 ? 'round together' : 'rounds together'], [span(Math.min(...by), Math.max(...by)), Math.min(...by) === Math.max(...by) ? 'season' : 'seasons']];
    if (bs.length) items.push([String(Math.min(...bs)), 'best together']);
    const nc = new Set(buddyRounds.map(courseKey).filter(Boolean)).size;
    items.push([String(nc), nc === 1 ? 'course' : 'courses']);
    statRow(items, b.y + 2, 21, 14);
    b.y += 52;
    if (o.notes) {
      const qs = buddyRounds.filter((r) => (r.note || '').trim().length > 12).sort((a, c) => (c.note || '').length - (a.note || '').length).slice(0, 2)
        .sort((a, c) => a.date.localeCompare(c.date));
      qs.forEach((r, i) => {
        const txt = (r.note || '').trim();
        const short = txt.length > 220 ? txt.slice(0, txt.lastIndexOf(' ', 215)) + '…' : txt;
        b.y += quote(i === 0 ? 'FROM THE NOTES' : '', short, fullDate(r.date), L + 22, b.y, CW - 44) + 14;
      });
    }
    b.y += 6;
    sectionRule(`ROUNDS WITH ${buddy}`);
    for (const r of buddyRounds) roundEntry(r);
  }

  /* ---------------------------------------------------------------- a chapter per season */
  for (const year of years) {
    input.progress?.(`Writing ${year}…`);
    const rs = rounds.filter((r) => yearOf(r) === year);
    const fs = rs.filter(isFull), sc = fs.map((r) => r.total as number);
    chapterNo += 1;
    chapterHead(chapterNo, String(year), 62);
    contents.push({ label: `Chapter ${chapterNo} · ${year}`, page: b.n });
    const items: [string, string][] = [[String(rs.length), rs.length === 1 ? 'round' : 'rounds']];
    if (sc.length) {
      items.push([avg(sc)!.toFixed(1), '18-hole avg'], [String(Math.min(...sc)), 'best']);
      if (sc.length > 1) items.push([String(Math.max(...sc)), 'worst']);
      items.push([String(sc.filter((x) => x < under).length), `under ${under}`]);
    }
    statRow(items, b.y + 2, 21, 14);
    b.y += 56;

    // Their own summary of the season, like the note Grandpa wrote at the end of each year.
    // With no summary, the last note of the season stands in for it.
    const summary = o.notes ? (input.seasons?.[year] || '').trim() : '';
    const lastNote = o.notes && !summary ? [...rs].reverse().find((r) => (r.note || '').trim().length >= 25) : undefined;
    if (summary) {
      // a summary is printed whole; a very long one may carry on below the box
      const lines = p.wrap(`“${summary}”`, f.italic, 11.2, CW - 64);
      const fits = Math.max(3, Math.floor((BOTTOM - b.y - 200) / 14));
      const text = lines.length <= fits ? summary : lines.slice(0, fits).join(' ').replace(/^“/, '').replace(/\s*\S*$/, '') + '…';
      b.y += quote('YOUR OWN NOTE AT THE END OF THE SEASON', text, '', L + 22, b.y, CW - 44) + 18;
    } else if (lastNote) {
      const txt = (lastNote.note || '').trim();
      const short = txt.length > 300 ? txt.slice(0, txt.lastIndexOf(' ', 295)) + '…' : txt;
      b.y += quote('THE LAST NOTE OF THE SEASON', short, monthDayLong(lastNote.date), L + 22, b.y, CW - 44) + 18;
    }

    // Best round of the season
    const pickFrom = fs.length ? fs : rs.filter((r) => r.total != null);
    const top = [...pickFrom].sort((a, c) => (a.total as number) - (c.total as number) || a.date.localeCompare(c.date))[0];
    if (top) {
      const bx = L + 27, bw = CW - 54, ix = bx + 50, iw = bw - 62;
      const note = o.notes ? (top.note || '').trim() : '';
      const nl = note ? p.wrap(`“${note}”`, f.note, 10.6, bw - 24).slice(0, 6) : [];
      const who = top.played_with?.length ? `with ${withList(top.played_with)}` : '';
      const bh = 26 + 22 + (who ? 14 : 0) + 6 + nl.length * 14 + (nl.length ? 8 : 4);
      b.need(bh + 30);
      const by0 = b.y;
      p.rect(bx, by0, bw, bh, undefined, C.ink, 0.9);
      p.rect(bx + 3.5, by0 + 3.5, bw - 7, bh - 7, undefined, C.ink, 0.5);
      spacedLabel(fs.length ? 'BEST ROUND OF THE SEASON' : 'BEST NINE OF THE SEASON', bx + 12, by0 + 12, C.brown, 6.8);
      p.text(String(top.total), bx + 12, by0 + 24, { font: f.title, size: 27, color: C.red });
      p.text(`${monthDayLong(top.date)} · ${top.course?.trim() || 'Golf'}`, ix, by0 + 26, { font: f.serifBold, size: 12.4, color: C.ink, maxW: iw, maxLines: 1 });
      if (who) p.text(who, ix, by0 + 42, { font: f.italic, size: 11.2, color: C.brown, maxW: iw, maxLines: 1 });
      let ny = by0 + 26 + 22 + (who ? 14 : 0) + 6;
      nl.forEach((ln, i) => {
        let s = ln;
        if (i === 5 && p.wrap(`“${note}”`, f.note, 10.6, bw - 24).length > 6) s = s.replace(/\s*\S*$/, '') + '…”';
        p.text(s, bx + 12, ny, { font: f.note, size: 10.6, color: C.ink });
        ny += 14;
      });
      b.y = by0 + bh + 18;
    }

    // Courses and who you played with, side by side
    const yc = new Map<string, [string, number]>();
    for (const r of rs) if (r.course?.trim()) { const c = yc.get(courseKey(r)) || [r.course.trim(), 0]; c[1] += 1; yc.set(courseKey(r), c); }
    const ycl = [...yc.values()].sort((a, c) => c[1] - a[1] || a[0].localeCompare(c[0]));
    const yp = new Map<string, string>();
    for (const r of rs) for (const n of r.played_with || []) if (n.trim() && !yp.has(k(n))) yp.set(k(n), n.trim());
    const ypl = [...yp.values()].sort((a, c) => a.localeCompare(c, undefined, { sensitivity: 'base' }));
    if (ycl.length || ypl.length) {
      const colW = CW / 2 - 30, x2 = MID + 10;
      const pw = ypl.join(', ');
      const est = Math.max(ycl.length ? 14 + (Math.ceil(ycl.reduce((a, [n]) => a + p.width(n + ' 00, ', f.note, 9.8), 0) / colW) + 1) * 13 : 0,
        ypl.length ? 14 + p.measure(pw, colW, { font: f.note, size: 9.8, lineGap: 0.1 }) : 0);
      b.need(Math.min(est, 260) + 20);
      let h1 = 0, h2 = 0;
      if (ycl.length) { spacedLabel('COURSES', L + 21, b.y, C.brown, 6.8); h1 = 14 + countedList(ycl, L + 21, b.y + 14, colW); }
      if (ypl.length) { spacedLabel('PLAYED WITH', x2, b.y, C.brown, 6.8); h2 = 14 + p.text(pw, x2, b.y + 14, { font: f.note, size: 9.8, color: C.ink, maxW: colW, lineGap: 0.1 }); }
      b.y += Math.max(h1, h2) + 22;
    }

    sectionRule(`${year} · EVERY ROUND`);
    for (const r of rs) roundEntry(r);
  }

  /* ---------------------------------------------------------------- register of courses */
  input.progress?.('Writing the Register of Courses…');
  if (courses.length) {
    const cols = { no: L + 4, name: L + 60, st: L + 278, yrs: L + 336, rounds: L + 445, best: L + 503 };
    const header = () => {
      p.text('Register of Courses', L, b.y - 4, { font: f.title, size: 27, color: C.ink, maxW: CW, align: 'center' });
      p.text('numbered by rounds played', L, b.y + 34, { font: f.italic, size: 12, color: C.brown, maxW: CW, align: 'center' });
      b.y += 69;
      const hy = b.y;
      const hd = (s: string, x: number, align: 'left' | 'right' = 'left') => p.text(s, x - (align === 'right' ? 200 : 0), hy, { font: f.italic, size: 10, color: C.brown, maxW: align === 'right' ? 200 : undefined, align });
      hd('№', cols.no); hd('Course', cols.name); hd('St.', cols.st); hd('Years', cols.yrs); hd('Rounds', cols.rounds, 'right'); hd('Best', cols.best, 'right');
      b.y += 14;
      p.line(L + 4, b.y, cols.best, b.y, C.ink, 0.9);
      b.y += 3;
    };
    b.page();
    contents.push({ label: 'Register of Courses', page: b.n });
    header();
    courses.forEach((c, i) => {
      if (b.y + 16.3 > BOTTOM) { b.page(); header(); }
      const ry = b.y + 2;
      p.text(String(i + 1), cols.no, ry, { font: f.serifBold, size: 10.4, color: C.red });
      p.text(c.name, cols.name, ry, { font: f.serif, size: 10.4, color: C.ink, maxW: cols.st - cols.name - 8, maxLines: 1 });
      p.text(c.state || '–', cols.st, ry, { font: f.serif, size: 10.4, color: C.ink, maxW: 50, maxLines: 1 });
      p.text(span(c.first, c.last), cols.yrs, ry, { font: f.serif, size: 10.4, color: C.ink });
      p.text(String(c.rounds), cols.rounds - 100, ry, { font: f.serif, size: 10.4, color: C.ink, maxW: 100, align: 'right' });
      if (c.best != null) p.text(String(c.best), cols.best - 100, ry, { font: f.serifBold, size: 10.4, color: C.red, maxW: 100, align: 'right' });
      else if (c.best9 != null) {
        const nw = p.width('/9', f.serifBold, 7.8);
        p.text('/9', cols.best - nw, ry + 2.4, { font: f.serifBold, size: 7.8, color: C.red });
        p.text(String(c.best9), cols.best - nw - 100, ry, { font: f.serifBold, size: 10.4, color: C.red, maxW: 100, align: 'right' });
      } else p.text('–', cols.best - 100, ry, { font: f.serif, size: 10.4, color: C.brown, maxW: 100, align: 'right' });
      b.y += 16.3;
      dotted(L + 4, cols.best, b.y - 1);
    });
  }

  /* ---------------------------------------------------------------- playing partners (no counts) */
  if (partners.length) {
    input.progress?.('Writing Playing Partners…');
    const colX = [75.9, 200, 324, 448], colW = 112;
    const header = () => {
      p.text('Playing Partners', L, b.y - 4, { font: f.title, size: 27, color: C.ink, maxW: CW, align: 'center' });
      p.text(y1 === y2 ? String(y1) : `${y1} – ${y2}`, L, b.y + 34, { font: f.italic, size: 12, color: C.brown, maxW: CW, align: 'center' });
      b.y += 63;
    };
    const step = 15.6;
    let i = 0;
    let first = true;
    while (i < partners.length) {
      b.page();
      if (first) contents.push({ label: 'Playing Partners', page: b.n });
      first = false;
      header();
      const rows = Math.floor((BOTTOM - b.y) / step);
      const left = partners.length - i;
      // Fill four columns evenly, top to bottom then across, like the printed book.
      const perCol = Math.min(rows, Math.ceil(left / 4));
      for (let c = 0; c < 4 && i < partners.length; c++) {
        for (let r = 0; r < perCol && i < partners.length; r++, i++) {
          const yy = b.y + r * step;
          p.text(partners[i], colX[c] - 4, yy, { font: f.serif, size: 10.4, color: C.ink, maxW: colW, maxLines: 1 });
          dotted(colX[c] - 4, colX[c] - 4 + colW - 4, yy + step - 2.5);
        }
      }
    }
  }

  /* ---------------------------------------------------------------- now the contents */
  const keep = p.page;
  tocPages.forEach(({ page }, pi) => {
    p.page = page;
    let ty = TOP - 4;
    if (pi === 0) { pageTitle('Contents', ty); ty += 38; } else ty += 8;
    const x1 = 97.5, x2 = 533.2;
    for (const row of contents.slice(pi * PER_TOC, (pi + 1) * PER_TOC)) {
      const lw = p.width(row.label, f.serif, 11.6), nw = p.width(String(row.page), f.serif, 9.6);
      p.text(row.label, x1, ty, { font: f.serif, size: 11.6, color: C.ink });
      for (let x = x1 + lw + 6; x < x2 - nw - 6; x += 2.4) p.rect(x, ty + 10.5, 0.7, 0.7, C.ink);
      p.text(String(row.page), x2 - nw, ty + 2, { font: f.serif, size: 9.6, color: C.ink });
      ty += 16.7;
    }
  });
  p.page = keep;

  input.progress?.('Finishing the PDF…');
  return p.save();
}
