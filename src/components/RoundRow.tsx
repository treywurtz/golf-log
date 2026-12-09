import { Pressable, View } from 'react-native';
import { T } from '@/components/ui';
import { fmtDate, where } from '@/lib/format';
import { fonts, useColors } from '@/lib/theme';
import type { Round } from '@/lib/types';

/** One line in the scorebook. `who` shows the golfer's name on the friends' feed. */
export function RoundRow({ r, best, who, onPress }: { r: Round; best?: boolean; who?: string; onPress?: () => void }) {
  const c = useColors();
  const place = where(r);
  const nines = r.front && r.back ? `${r.front} – ${r.back}` : '';
  const withs = r.played_with?.length ? `with ${r.played_with.join(', ')}` : 'Played solo';
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityHint={onPress ? 'Opens this round to edit' : undefined}
      style={({ pressed }) => ({ paddingVertical: 14, paddingHorizontal: 4, opacity: pressed ? 0.6 : 1 })}
    >
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <T kind="small" style={{ fontSize: 14 }}>
            {who ? <T kind="bold" style={{ fontSize: 14 }}>{who} · </T> : null}{fmtDate(r.date)}{r.private ? ' · Private' : ''}
          </T>
          <T style={{ fontFamily: fonts.title, fontSize: 19, lineHeight: 24, marginTop: 2 }}>{r.course}</T>
          {place ? <T kind="soft">{place}</T> : null}
          <T kind="soft">{withs}</T>
        </View>
        {r.total ? (
          <View style={{ alignItems: 'flex-end' }}>
            <T style={{ fontFamily: fonts.title, fontSize: 28, lineHeight: 32, color: best ? c.green : c.ink }}>{r.total}</T>
            {nines ? <T kind="small" style={{ fontFamily: fonts.body }}>{nines}</T> : null}
          </View>
        ) : null}
      </View>
      {r.note ? <T kind="note" style={{ marginTop: 6 }}>{r.note}</T> : null}
    </Pressable>
  );
}

/** Group rounds into seasons, newest first. */
export function bySeason(rows: Round[]) {
  const years = new Map<string, Round[]>();
  for (const r of [...rows].sort((a, b) => b.date.localeCompare(a.date) || (b.created_at || '').localeCompare(a.created_at || ''))) {
    const y = r.date.slice(0, 4);
    if (!years.has(y)) years.set(y, []);
    years.get(y)!.push(r);
  }
  return [...years.entries()].map(([year, data]) => {
    const scores = data.map((r) => r.total).filter((x): x is number => !!x);
    return { title: year, data, best: scores.length ? Math.min(...scores) : null, scores };
  });
}
