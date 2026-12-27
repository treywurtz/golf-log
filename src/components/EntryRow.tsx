import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, View } from 'react-native';
import { PhotoStrip } from '@/components/Photos';
import { T } from '@/components/ui';
import { fmtDate, where } from '@/lib/format';
import { fonts, useColors } from '@/lib/theme';
import { Entry, entryName } from '@/lib/types';

/** One line in the logbook: a golf round or a life event. `who` names the friend on the feed. */
export function EntryRow({ e, best, who, onPress }: { e: Entry; best?: boolean; who?: string; onPress?: () => void }) {
  const c = useColors();
  const life = e.kind === 'life';
  const place = life ? e.place || '' : where(e);
  const nines = !life && e.front && e.back ? `${e.front} – ${e.back}` : '';
  const withs = e.played_with?.length ? `with ${e.played_with.join(', ')}` : life ? '' : 'Played solo';
  return (
    <View style={{ paddingVertical: 14, paddingHorizontal: 4 }}>
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityHint={onPress ? 'Opens this entry to edit' : undefined}
      style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
    >
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ionicons name={life ? 'star-outline' : 'flag-outline'} size={14} color={c.soft} accessibilityLabel={life ? 'Life event' : 'Golf round'} />
            <T kind="small" style={{ fontSize: 14, flexShrink: 1 }}>
              {who ? <T kind="bold" style={{ fontSize: 14 }}>{who} · </T> : null}
              {fmtDate(e.date)}
              {!who ? (e.private ? ' · Private' : ' · Shared') : ''}
            </T>
          </View>
          <T style={{ fontFamily: fonts.title, fontSize: 19, lineHeight: 24, marginTop: 2 }}>{entryName(e)}</T>
          {e.ace ? <T kind="bold" style={{ color: c.red, fontSize: 13, letterSpacing: 1 }}>HOLE-IN-ONE</T> : null}
          {place ? <T kind="soft">{place}</T> : null}
          {withs ? <T kind="soft">{withs}</T> : null}
        </View>
        {e.total ? (
          <View style={{ alignItems: 'flex-end' }}>
            <T style={{ fontFamily: fonts.title, fontSize: 28, lineHeight: 32, color: best ? c.green : c.ink }}>{e.total}</T>
            {nines ? <T kind="small" style={{ fontFamily: fonts.body }}>{nines}</T> : null}
          </View>
        ) : null}
      </View>
      {e.note ? <T kind="note" style={{ marginTop: 6 }}>{e.note}</T> : null}
    </Pressable>
    <PhotoStrip entryId={e.id} />
    </View>
  );
}

/** Group entries into seasons, newest first, with golf stats per season. */
export function bySeason(rows: Entry[]) {
  const years = new Map<string, Entry[]>();
  for (const r of [...rows].sort((a, b) => b.date.localeCompare(a.date) || (b.created_at || '').localeCompare(a.created_at || ''))) {
    const y = r.date.slice(0, 4);
    if (!years.has(y)) years.set(y, []);
    years.get(y)!.push(r);
  }
  return [...years.entries()].map(([year, data]) => {
    const scores = data.filter((r) => r.kind === 'golf').map((r) => r.total).filter((x): x is number => !!x);
    return { title: year, data, best: scores.length ? Math.min(...scores) : null, scores };
  });
}
