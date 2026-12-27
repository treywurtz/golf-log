import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { Button, Card, Field, T } from '@/components/ui';
import { avg } from '@/lib/format';
import { SUMMARY_MAX, useSeasons } from '@/lib/seasons';
import { useStore } from '@/lib/store';
import { useColors } from '@/lib/theme';

/** "12 rounds · average 86.4 · best 79 · 5 courses" for one year, to jog the memory. */
export function useSeasonLine(year: number) {
  const { mine } = useStore();
  return useMemo(() => {
    const rs = mine.filter((r) => r.kind === 'golf' && r.date.startsWith(String(year)));
    // full rounds only for the average and best, so nine-hole rounds don't skew them
    const full = rs.filter((r) => r.total != null && r.total >= 50 && !((r.front != null) !== (r.back != null))).map((r) => r.total as number);
    const courses = new Set(rs.map((r) => (r.course || '').trim().toLowerCase()).filter(Boolean)).size;
    const bits = [`${rs.length} round${rs.length === 1 ? '' : 's'}`];
    if (full.length) bits.push(`average ${avg(full)}`, `best ${Math.min(...full)}`);
    if (courses) bits.push(`${courses} course${courses === 1 ? '' : 's'}`);
    return bits.join(' · ');
  }, [mine, year]);
}

export const SUMMARY_HINT = 'How did you play? A round you’ll remember? Who you played with, and what you want to work on next year.';

/** Write or change a year's summary. */
export function SummaryEditor({ year, onStart, onSaved, onCancel, extra }: {
  year: number; onStart?: () => void; onSaved?: (how: 'saved' | 'later' | 'error') => void; onCancel?: () => void; extra?: React.ReactNode;
}) {
  const c = useColors();
  const { summaries, saveSummary } = useSeasons();
  const had = summaries[year] || '';
  const [text, setText] = useState(had);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    onStart?.();
    const how = await saveSummary(year, text);
    setBusy(false);
    onSaved?.(how);
  };
  return (
    <View style={{ gap: 10 }}>
      <Field label={`Your ${year} season`} value={text} onChangeText={setText} maxLength={SUMMARY_MAX} multiline
        placeholder={SUMMARY_HINT} style={{ minHeight: 150, textAlignVertical: 'top' }} />
      <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
        <Button kind="main" title={busy ? 'Saving…' : 'Save'} busy={busy} disabled={busy || (!text.trim() && !had) || text.trim() === had} onPress={save} style={{ flex: 1, minWidth: 140 }} />
        {onCancel ? <Button title="Cancel" onPress={onCancel} disabled={busy} /> : null}
      </View>
      {extra}
      {had && !text.trim() ? <T kind="soft" style={{ color: c.red }}>Saving with nothing written takes this summary out.</T> : null}
    </View>
  );
}

/** On the home screen from November through February: "How was your 2026 season?" */
/** onSaved is called as saving starts, so the card stays up to say it's saved. */
export function SeasonAskCard({ year, onSaved, onHide }: { year: number; onSaved: () => void; onHide: () => void }) {
  const c = useColors();
  const { notNow, skipYear } = useSeasons();
  const { posters } = useStore();
  const line = useSeasonLine(year);
  const [done, setDone] = useState<'saved' | 'later' | 'error' | null>(null);

  if (done) {
    return (
      <Card style={{ gap: 4 }}>
        <T kind="bold">{done === 'error' ? 'Kept on this phone' : 'Saved'}</T>
        <T kind="soft" style={done === 'error' ? { color: c.red } : undefined}>
          {done === 'saved' ? `Your ${year} summary is in your Folio, at the top of ${year}.${posters ? ' It goes in your book too.' : ''}`
            : done === 'later' ? 'No signal right now. It’s kept on this phone and will save when you’re back online.'
              : 'It couldn’t be saved online yet. It’s kept on this phone, and the app will try again.'}
        </T>
      </Card>
    );
  }
  return (
    <Card style={{ gap: 12 }}>
      <View style={{ gap: 4 }}>
        <T kind="title" style={{ fontSize: 21, lineHeight: 26 }}>How was your {year} season?</T>
        <T kind="soft">{line}</T>
        <T kind="soft">Write a few lines about your year of golf. Only you see it. It goes at the start of {year} in your Folio{posters ? ' and in your book' : ''}.</T>
      </View>
      <SummaryEditor year={year} onStart={onSaved} onSaved={setDone}
        extra={(
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, justifyContent: 'space-between' }}>
            <Button kind="link" title="Not now" onPress={() => { notNow(); onHide(); }} />
            <Button kind="link" title={`Don’t ask about ${year}`} onPress={() => { skipYear(year); onHide(); }} color={c.soft} />
          </View>
        )} />
    </Card>
  );
}
