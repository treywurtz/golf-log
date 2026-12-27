import { bytes } from '@/lib/photos';
import { supabase } from '@/lib/supabase';
import { makeGolfBook, makeYearbook } from './books';
import type { PhotoSource, PrintInput, PrintOptions } from './data';
import { makeOriginal } from './original';
import { makeOriginalBook } from './originalBook';
import { makePoster } from './poster';
import type { Product, Template } from './templates';

export { PRODUCTS, TEMPLATES } from './templates';
export type { Product, Template, TemplateId } from './templates';
export { deleteLook, designLook, loadLooks, lookTemplate, type Look } from './looks';
export type { PrintOptions } from './data';
export { POSTER_SIZES } from './poster';
export { ORIGINAL_SIZES } from './original';

export function makePrint(product: Product, t: Template, o: PrintOptions, input: PrintInput): Promise<Uint8Array> {
  if (product === 'poster') return t.id === 'original' ? makeOriginal(t, o, input) : makePoster(t, o, input);
  if (product === 'golfbook') return t.id === 'original' ? makeOriginalBook(t, o, input) : makeGolfBook(t, o, input);
  return makeYearbook(t, o, input);
}

/** Photos come from the phone if they haven't uploaded yet, otherwise from storage. */
export const photoSource: PhotoSource = async (ph, size) => {
  const local = size === 'thumb' ? ph.localThumb || ph.local : ph.local || ph.localThumb;
  if (local) {
    try { return await bytes(local); } catch { /* fall back to the uploaded copy */ }
  }
  const { data } = await supabase.storage.from('photos').createSignedUrls([size === 'thumb' ? ph.thumb_path : ph.path], 600);
  const url = data?.[0]?.signedUrl;
  if (!url) return null;
  const r = await fetch(url);
  return r.ok ? r.arrayBuffer() : null;
};

/** A file name people will recognise in their downloads. */
export function fileName(title: string) {
  const base = title.replace(/[^\p{L}\p{N} _-]+/gu, '').replace(/\s+/g, ' ').trim() || 'Fairway Folio';
  return `${base}.pdf`;
}
