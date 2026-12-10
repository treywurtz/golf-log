import { File, Directory, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import { supabase } from './supabase';

export const MAX_PHOTOS = 6;
export const BUCKET = 'photos';
const FULL = 1600;   // longest side, in pixels: sharp on a phone, about 300 KB
const THUMB = 400;   // for lists and the friends' feed

export type Prepared = { local: string; localThumb: string; width: number; height: number };

/** Photos waiting to upload are kept in the app's own folder so a restart doesn't lose them. */
function pendingDir() {
  const d = new Directory(Paths.document, 'pending-photos');
  if (!d.exists) d.create({ intermediates: true });
  return d;
}

async function shrink(uri: string, w: number, h: number, longest: number, quality: number) {
  const scale = Math.min(1, longest / Math.max(w || longest, h || longest));
  const ctx = ImageManipulator.manipulate(uri);
  if (scale < 1) ctx.resize(w >= h ? { width: Math.round(w * scale) } : { height: Math.round(h * scale) });
  const img = await ctx.renderAsync();
  return img.saveAsync({ compress: quality, format: SaveFormat.JPEG });
}

/** Shrink a picked photo and make its thumbnail. */
export async function prepare(asset: { uri: string; width: number; height: number }, id: string): Promise<Prepared> {
  const full = await shrink(asset.uri, asset.width, asset.height, FULL, 0.72);
  const thumb = await shrink(full.uri, full.width, full.height, THUMB, 0.65);
  if (Platform.OS === 'web') return { local: full.uri, localThumb: thumb.uri, width: full.width, height: full.height };
  const dir = pendingDir();
  const a = new File(dir, `${id}.jpg`), b = new File(dir, `${id}_t.jpg`);
  if (a.exists) a.delete();
  if (b.exists) b.delete();
  await new File(full.uri).copy(a);
  await new File(thumb.uri).copy(b);
  return { local: a.uri, localThumb: b.uri, width: full.width, height: full.height };
}

/** Ask for photos from the camera roll (several) or the camera (one). Returns [] if cancelled. */
export async function pick(source: 'library' | 'camera', max: number) {
  if (max <= 0) return [];
  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) throw new Error('camera-denied');
    const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 });
    return r.canceled ? [] : r.assets;
  }
  const r = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: max, quality: 1, orderedSelection: true,
  });
  return r.canceled ? [] : r.assets.slice(0, max);
}

export async function bytes(uri: string): Promise<ArrayBuffer> {
  if (Platform.OS === 'web' || !uri.startsWith('file:')) return (await fetch(uri)).arrayBuffer();
  return new File(uri).arrayBuffer();
}

/** Send one photo and its thumbnail to storage. */
export async function uploadFiles(local: string, localThumb: string, path: string, thumbPath: string) {
  for (const [uri, p] of [[local, path], [localThumb, thumbPath]] as const) {
    const { error } = await supabase.storage.from(BUCKET).upload(p, await bytes(uri), { contentType: 'image/jpeg', upsert: true });
    if (error) throw error;
  }
}

export function forgetLocal(...uris: (string | null | undefined)[]) {
  if (Platform.OS === 'web') return;
  for (const u of uris) {
    if (!u || !u.startsWith('file:')) continue;
    try { const f = new File(u); if (f.exists) f.delete(); } catch { /* already gone */ }
  }
}

export async function removeFiles(paths: string[]) {
  for (let i = 0; i < paths.length; i += 100) {
    const { error } = await supabase.storage.from(BUCKET).remove(paths.slice(i, i + 100));
    if (error) throw error;
  }
}
