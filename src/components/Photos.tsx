import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, View } from 'react-native';
import { Button, notify, T } from '@/components/ui';
import { MAX_PHOTOS, pick, prepare } from '@/lib/photos';
import { useStore } from '@/lib/store';
import { useColors } from '@/lib/theme';
import type { Photo } from '@/lib/types';

/** One photo, from the phone while it uploads, then from storage. */
export function PhotoImage({ photo, thumb, size, style }: {
  photo: Photo; thumb?: boolean; size?: number; style?: object;
}) {
  const c = useColors();
  const { urls, requestUrls } = useStore();
  const local = thumb ? photo.localThumb || photo.local : photo.local;
  const path = thumb ? photo.thumb_path : photo.path;
  const remote = urls[path];
  useEffect(() => { if (!local && !remote) requestUrls([path]); }, [local, remote, path, requestUrls]);
  const uri = local || remote;
  const box = size ? { width: size, height: size } : { width: '100%' as const, height: '100%' as const };
  if (!uri) return <View style={[box, { backgroundColor: c.chip, borderRadius: 8 }, style]} />;
  return (
    <Image
      source={{ uri, cacheKey: local ? undefined : path }}
      style={[box, { borderRadius: 8, backgroundColor: c.chip }, style]}
      contentFit={size ? 'cover' : 'contain'}
      transition={150}
      accessibilityIgnoresInvertColors
    />
  );
}

/** A row of small photos under an entry. Tapping opens them full screen. */
export function PhotoStrip({ entryId }: { entryId: string }) {
  const { photosOf } = useStore();
  const ps = photosOf(entryId);
  if (!ps.length) return null;
  const shown = ps.slice(0, 4), more = ps.length - shown.length;
  return (
    <View style={{ flexDirection: 'row', gap: 6, marginTop: 8 }}>
      {shown.map((p, i) => (
        <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`Photo ${i + 1} of ${ps.length}`}
          onPress={() => router.push({ pathname: '/photo', params: { entry: entryId, i: String(i) } })}>
          <PhotoImage photo={p} thumb size={72} />
          {more > 0 && i === shown.length - 1 ? (
            <View style={{ position: 'absolute', inset: 0, borderRadius: 8, backgroundColor: 'rgba(30,20,10,0.55)', alignItems: 'center', justifyContent: 'center' }}>
              <T style={{ color: '#fff' }} kind="bold">+{more}</T>
            </View>
          ) : null}
        </Pressable>
      ))}
    </View>
  );
}

/** The photos part of a form: what's there, add from camera or camera roll, remove. */
export function PhotoField({ entryId, value, onChange, onBusy }: {
  entryId: string; value: Photo[]; onChange: (ps: Photo[]) => void; onBusy?: (busy: boolean) => void;
}) {
  const c = useColors();
  const { newId, session } = useStore();
  const [busy, setBusyState] = useState(false);
  const setBusy = (b: boolean) => { setBusyState(b); onBusy?.(b); };
  const room = MAX_PHOTOS - value.length;

  const add = async (source: 'library' | 'camera') => {
    try {
      const assets = await pick(source, room);
      if (!assets.length) return;
      setBusy(true);
      const uid = session?.user.id ?? 'me';
      const added: Photo[] = [];
      let pos = value.reduce((m, p) => Math.max(m, p.position + 1), 0);
      for (const a of assets) {
        const id = newId();
        const prepped = await prepare(a, id);
        added.push({
          id, entry_id: entryId, user_id: uid, position: pos++,
          path: `${uid}/${entryId}/${id}.jpg`, thumb_path: `${uid}/${entryId}/${id}_t.jpg`,
          width: prepped.width, height: prepped.height, local: prepped.local, localThumb: prepped.localThumb,
        });
      }
      onChange([...value, ...added]);
    } catch (e) {
      notify(
        (e as Error)?.message === 'camera-denied' ? 'Camera is off for Fairway Folio' : 'Couldn’t add that photo',
        (e as Error)?.message === 'camera-denied' ? 'You can turn it on in Settings → Fairway Folio → Camera.' : undefined,
      );
    }
    setBusy(false);
  };

  return (
    <View>
      <T kind="bold" style={{ fontSize: 15, marginBottom: 6 }}>Photos <T kind="soft">({value.length} of {MAX_PHOTOS})</T></T>
      {value.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
          {value.map((p, i) => (
            <View key={p.id}>
              <PhotoImage photo={p} thumb size={88} />
              <Pressable
                accessibilityRole="button" accessibilityLabel={`Remove photo ${i + 1}`}
                onPress={() => onChange(value.filter((x) => x.id !== p.id))}
                hitSlop={8}
                style={{ position: 'absolute', top: -8, right: -8, width: 28, height: 28, borderRadius: 14, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center' }}
              >
                <Ionicons name="close" size={18} color={c.bg} />
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}
      {busy ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 38 }}>
          <ActivityIndicator color={c.soft} /><T kind="soft">Getting photos ready…</T>
        </View>
      ) : room > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {Platform.OS !== 'web' ? <Button small title="Take a photo" onPress={() => add('camera')} /> : null}
          <Button small title={Platform.OS === 'web' ? 'Add photos' : 'Choose photos'} onPress={() => add('library')} />
        </View>
      ) : <T kind="soft">That’s the most photos for one entry.</T>}
    </View>
  );
}
