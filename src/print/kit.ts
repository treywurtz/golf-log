import fontkit from '@pdf-lib/fontkit';
import { Asset } from 'expo-asset';
import {
  clip, degrees, endPath, PDFDocument, setCharacterSpacing, PDFFont, PDFImage, PDFPage,
  popGraphicsState, pushGraphicsState, rectangle, rgb,
} from 'pdf-lib';
import { bytes } from '@/lib/photos';
import type { Template } from './templates';

const FONT_FILES = {
  serifBold: require('@expo-google-fonts/lora/700Bold/Lora_700Bold.ttf'),
  serifItalic: require('@expo-google-fonts/lora/400Regular_Italic/Lora_400Regular_Italic.ttf'),
  serif: require('@expo-google-fonts/lora/400Regular/Lora_400Regular.ttf'),
  note: require('@expo-google-fonts/crimson-text/400Regular/CrimsonText_400Regular.ttf'),
  condensed: require('@expo-google-fonts/oswald/600SemiBold/Oswald_600SemiBold.ttf'),
  display: require('@expo-google-fonts/playfair-display/700Bold/PlayfairDisplay_700Bold.ttf'),
  body: require('@expo-google-fonts/source-sans-3/400Regular/SourceSans3_400Regular.ttf'),
  bodyBold: require('@expo-google-fonts/source-sans-3/600SemiBold/SourceSans3_600SemiBold.ttf'),
};

export type Fonts = { title: PDFFont; italic: PDFFont; body: PDFFont; bold: PDFFont; serif: PDFFont; serifBold: PDFFont; note: PDFFont };

async function fontBytes(mod: number) {
  const a = Asset.fromModule(mod);
  if (!a.localUri) await a.downloadAsync();
  return bytes(a.localUri || a.uri);
}

export const IN = 72; // points per inch

function hex(c: string) {
  const n = parseInt(c.slice(1), 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

type TextOpts = {
  font?: PDFFont; size?: number; color?: string; maxW?: number; align?: 'left' | 'center' | 'right';
  lineGap?: number; maxLines?: number; upper?: boolean;
};

/** A thin layer over pdf-lib that measures from the top-left, like a page layout. */
export class Pdf {
  doc!: PDFDocument;
  page!: PDFPage;
  f!: Fonts;
  W = 0;
  H = 0;
  /** Extra paper past the trim edge that printers cut off ("bleed"). Drawing still uses trim coordinates. */
  b = 0;
  /** PDF y of a layout y (layout measures down from the top of the trimmed page). */
  Y(y: number) { return this.H + this.b - y; }
  constructor(public t: Template) {}

  static async create(t: Template, w: number, h: number, title: string, bleed = 0) {
    const p = new Pdf(t);
    p.doc = await PDFDocument.create();
    p.doc.registerFontkit(fontkit);
    p.doc.setTitle(title);
    p.doc.setCreator('Fairway Folio');
    const titleFile = t.titleFace === 'condensed' ? FONT_FILES.condensed : t.titleFace === 'display' ? FONT_FILES.display : FONT_FILES.serifBold;
    const [tf, si, b, bb, sr, sb, nt] = await Promise.all([
      fontBytes(titleFile), fontBytes(FONT_FILES.serifItalic), fontBytes(FONT_FILES.body), fontBytes(FONT_FILES.bodyBold),
      fontBytes(FONT_FILES.serif), fontBytes(FONT_FILES.serifBold), fontBytes(FONT_FILES.note),
    ]);
    // Lora subsets cleanly; the others lose letters when subset, so they go in whole.
    const embed = (x: ArrayBuffer, subset: boolean) => p.doc.embedFont(x, { subset, features: { liga: false } });
    p.f = {
      title: await embed(tf, t.titleFace === 'serif'),
      italic: await embed(si, true),
      body: await embed(b, false),
      bold: await embed(bb, false),
      serif: await embed(sr, true),
      note: await embed(nt, false),
      serifBold: titleFile === FONT_FILES.serifBold ? undefined as unknown as PDFFont : await embed(sb, true),
    };
    if (!p.f.serifBold) p.f.serifBold = p.f.title;
    p.W = w; p.H = h; p.b = bleed;
    return p;
  }

  newPage() {
    this.page = this.doc.addPage([this.W + 2 * this.b, this.H + 2 * this.b]);
    this.page.drawRectangle({ x: 0, y: 0, width: this.W + 2 * this.b, height: this.H + 2 * this.b, color: hex(this.t.paper) });
    if (this.b) this.page.setTrimBox(this.b, this.b, this.W, this.H);
    return this.page;
  }

  rect(x: number, y: number, w: number, h: number, fill?: string, stroke?: string, sw = 1) {
    this.page.drawRectangle({
      x: x + this.b, y: this.Y(y) - h, width: w, height: h,
      color: fill ? hex(fill) : undefined, borderColor: stroke ? hex(stroke) : undefined, borderWidth: stroke ? sw : 0,
    });
  }

  line(x1: number, y1: number, x2: number, y2: number, color: string, w = 1) {
    this.page.drawLine({ start: { x: x1 + this.b, y: this.Y(y1) }, end: { x: x2 + this.b, y: this.Y(y2) }, thickness: w, color: hex(color) });
  }

  /** A little flag, for the poster's header. */
  flag(x: number, y: number, s: number, pole: string, flag: string) {
    this.rect(x, y, s * 0.06, s, pole);
    const fx = x + s * 0.06;
    // svg paths are drawn from a top-left origin at (x, y) with y going down
    this.page.drawSvgPath(`M 0 0 L ${s * 0.55} ${s * 0.17} L 0 ${s * 0.34} Z`, { x: fx + this.b, y: this.Y(y), color: hex(flag) });
  }

  frame() {
    const t = this.t, m = 22;
    if (t.border === 'double') {
      this.rect(m, m, this.W - 2 * m, this.H - 2 * m, undefined, t.rule, 2.5);
      this.rect(m + 7, m + 7, this.W - 2 * m - 14, this.H - 2 * m - 14, undefined, t.rule, 0.8);
    } else if (t.border === 'single') {
      this.rect(m, m, this.W - 2 * m, this.H - 2 * m, undefined, t.accent, 1.5);
    }
  }

  width(s: string, font: PDFFont, size: number) {
    return font.widthOfTextAtSize(s, size);
  }

  wrap(s: string, font: PDFFont, size: number, maxW: number) {
    const out: string[] = [];
    for (const para of s.replace(/\r/g, '').split('\n')) {
      let line = '';
      for (const word of para.split(/\s+/).filter(Boolean)) {
        const next = line ? line + ' ' + word : word;
        if (this.width(next, font, size) <= maxW || !line) line = next;
        else { out.push(line); line = word; }
      }
      out.push(line);
    }
    return out;
  }

  /** Draws text with its top at y; returns the height used. */
  text(s: string, x: number, y: number, o: TextOpts = {}) {
    const font = o.font ?? this.f.body, size = o.size ?? 11, color = hex(o.color ?? this.t.ink);
    const str = clean(o.upper ? s.toUpperCase() : s);
    let lines = o.maxW ? this.wrap(str, font, size, o.maxW) : [str];
    if (o.maxLines && lines.length > o.maxLines) {
      lines = lines.slice(0, o.maxLines);
      let last = lines[o.maxLines - 1];
      while (last && o.maxW && this.width(last + '…', font, size) > o.maxW) last = last.slice(0, -1);
      lines[o.maxLines - 1] = last.trimEnd() + '…';
    }
    const lh = size * (1.22 + (o.lineGap ?? 0));
    lines.forEach((ln, i) => {
      const w = this.width(ln, font, size);
      const dx = o.align === 'center' ? (o.maxW ? (o.maxW - w) / 2 : -w / 2) : o.align === 'right' ? (o.maxW ? o.maxW - w : -w) : 0;
      this.page.drawText(ln, { x: x + dx + this.b, y: this.Y(y) - size * 0.92 - i * lh, size, font, color });
    });
    return lines.length * lh;
  }

  /** Height text will take, without drawing it. */
  measure(s: string, maxW: number, o: TextOpts = {}) {
    const font = o.font ?? this.f.body, size = o.size ?? 11;
    let n = this.wrap(clean(o.upper ? s.toUpperCase() : s), font, size, maxW).length;
    if (o.maxLines) n = Math.min(n, o.maxLines);
    return n * size * (1.22 + (o.lineGap ?? 0));
  }

  /** Letter-spaced capitals, like the headings on The Original. Returns the width drawn. */
  spaced(s: string, x: number, y: number, o: { font?: PDFFont; size: number; color?: string; track: number; align?: 'left' | 'center' | 'right' }) {
    const font = o.font ?? this.f.bold, str = clean(s.toUpperCase());
    const w = this.spacedWidth(str, o.size, o.track, font);
    const cx = o.align === 'center' ? x - w / 2 : o.align === 'right' ? x - w : x;
    // one run of text with extra space between letters (so it still copies and searches as words)
    this.page.pushOperators(pushGraphicsState(), setCharacterSpacing(o.track));
    this.page.drawText(str, { x: cx + this.b, y: this.Y(y) - o.size * 0.92, size: o.size, font, color: hex(o.color ?? this.t.ink) });
    this.page.pushOperators(popGraphicsState());
    return w;
  }

  /** Letter-spaced capitals reading bottom to top, centred on (cx, cy). */
  upright(s: string, cx: number, cy: number, o: { font?: PDFFont; size: number; color?: string; track: number }) {
    const font = o.font ?? this.f.bold, str = clean(s.toUpperCase());
    const w = this.spacedWidth(str, o.size, o.track, font);
    let py = cy + w / 2; // start at the bottom
    for (const ch of str) {
      this.page.drawText(ch, { x: cx + this.b + o.size * 0.35, y: this.Y(py), size: o.size, font, color: hex(o.color ?? this.t.ink), rotate: degrees(90) });
      py -= font.widthOfTextAtSize(ch, o.size) + o.track;
    }
  }

  spacedWidth(s: string, size: number, track: number, font?: PDFFont) {
    const f = font ?? this.f.bold, str = clean(s.toUpperCase());
    return [...str].reduce((a, ch) => a + f.widthOfTextAtSize(ch, size), 0) + track * Math.max(0, str.length - 1);
  }

  /** Fit text on one line by shrinking it, never below minSize. */
  fitSize(s: string, font: PDFFont, size: number, maxW: number, minSize = 8) {
    let z = size;
    while (z > minSize && this.width(clean(s), font, z) > maxW) z -= 0.5;
    return z;
  }

  /** Places a photo filling the box, cropped to fit, with a thin frame. */
  photo(img: PDFImage, x: number, y: number, w: number, h: number, frame?: string) {
    const s = Math.max(w / img.width, h / img.height);
    const iw = img.width * s, ih = img.height * s;
    const by = this.Y(y) - h, px = x + this.b;
    this.page.pushOperators(pushGraphicsState(), rectangle(px, by, w, h), clip(), endPath());
    this.page.drawImage(img, { x: px + (w - iw) / 2, y: by + (h - ih) / 2, width: iw, height: ih });
    this.page.pushOperators(popGraphicsState());
    if (frame) this.rect(x, y, w, h, undefined, frame, 1);
  }

  /** Draws inside a box only; anything outside it is cut off. */
  clip(x: number, y: number, w: number, h: number, draw: () => void) {
    this.page.pushOperators(pushGraphicsState(), rectangle(x + this.b, this.Y(y) - h, w, h), clip(), endPath());
    draw();
    this.page.pushOperators(popGraphicsState());
  }

  /** An SVG path whose coordinates start at (x, y) and run down and right, like the layout. */
  svgPath(d: string, x: number, y: number, o: { fill?: string; stroke?: string; width?: number }) {
    this.page.drawSvgPath(d, {
      x: x + this.b, y: this.Y(y),
      color: o.fill ? hex(o.fill) : undefined, borderColor: o.stroke ? hex(o.stroke) : undefined, borderWidth: o.stroke ? (o.width ?? 1) : 0,
    });
  }

  dot(cx: number, cy: number, r: number, fill: string, ring?: string, ringW = 1) {
    this.page.drawCircle({ x: cx + this.b, y: this.Y(cy), size: r, color: hex(fill), borderColor: ring ? hex(ring) : undefined, borderWidth: ring ? ringW : 0 });
  }

  save() { return this.doc.save(); }
}

/** Characters the fonts can't draw (emoji and the like) are dropped rather than breaking the PDF. */
export function clean(s: string) {
  return (s || '').replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, '').replace(/\t/g, ' ');
}
