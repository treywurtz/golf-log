import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { RefreshControl, SectionList, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { bySeason, RoundRow } from '@/components/RoundRow';
import { Button, Field, Rule, T } from '@/components/ui';
import { avg } from '@/lib/format';
import { useStore } from '@/lib/store';
import { useColors } from '@/lib/theme';

export default function MyRounds() {
  const c = useColors();
  const { mine, syncText, refreshMine } = useStore();
  const [q, setQ] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const year = String(new Date().getFullYear());
  const scores = mine.map((r) => r.total).filter((x): x is number => !!x);
  const stats = [
    { n: String(mine.length), l: 'rounds' },
    { n: String(mine.filter((r) => r.date.startsWith(year)).length), l: `in ${year}` },
    { n: avg(scores), l: 'average' },
    { n: scores.length ? String(Math.min(...scores)) : '–', l: 'best' },
  ];

  const sections = useMemo(() => {
    const s = q.trim().toLowerCase();
    const rows = s ? mine.filter((r) => [r.course, r.city, r.state, r.note, ...(r.played_with || [])].join(' ').toLowerCase().includes(s)) : mine;
    return bySeason(rows);
  }, [mine, q]);

  const refresh = async () => { setRefreshing(true); await refreshMine(); setRefreshing(false); };

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.bg }}>
      <SectionList
        sections={sections}
        keyExtractor={(r) => r.id}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={{ padding: 16, paddingBottom: 40, maxWidth: 760, width: '100%', alignSelf: 'center' }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.soft} />}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={{ gap: 14, marginBottom: 6 }}>
            <View>
              <T kind="title">My Golf Log</T>
              {syncText ? <T kind="soft" style={{ marginTop: 4 }}>{syncText}</T> : null}
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {stats.map((s) => (
                <View key={s.l} style={{ flex: 1, backgroundColor: c.page, borderColor: c.rule, borderWidth: 1, borderRadius: 10, paddingVertical: 10, paddingHorizontal: 10 }}>
                  <T kind="h2" style={{ fontSize: 24, lineHeight: 28 }} numberOfLines={1}>{s.n}</T>
                  <T kind="soft" style={{ fontSize: 13 }} numberOfLines={1}>{s.l}</T>
                </View>
              ))}
            </View>
            <Button kind="main" title="Log a round" onPress={() => router.push('/round')} />
            {mine.length ? (
              <Field value={q} onChangeText={setQ} placeholder="Search courses, people, notes" clearButtonMode="while-editing" autoCorrect={false} accessibilityLabel="Search my rounds" />
            ) : null}
          </View>
        }
        renderSectionHeader={({ section }) => (
          <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 22, paddingBottom: 6, borderBottomWidth: 2, borderBottomColor: c.ink }}>
            <T kind="h2">{section.title}</T>
            <T kind="soft">
              {section.data.length} round{section.data.length === 1 ? '' : 's'}
              {section.scores.length ? ` · avg ${avg(section.scores)} · best ${section.best}` : ''}
            </T>
          </View>
        )}
        renderItem={({ item, section }) => (
          <RoundRow r={item} best={!!item.total && item.total === section.best} onPress={() => router.push({ pathname: '/round', params: { id: item.id } })} />
        )}
        ItemSeparatorComponent={Rule}
        ListEmptyComponent={
          <View style={{ alignItems: 'center', paddingVertical: 48, paddingHorizontal: 16 }}>
            <T kind="h2">{q ? `Nothing matches “${q}”` : 'No rounds yet'}</T>
            <T kind="soft" style={{ textAlign: 'center', marginTop: 6 }}>
              {q ? 'Try a course, a town, a name or a word from a note.' : 'Tap “Log a round” after your next round and it’ll show up here.'}
            </T>
          </View>
        }
      />
    </SafeAreaView>
  );
}
