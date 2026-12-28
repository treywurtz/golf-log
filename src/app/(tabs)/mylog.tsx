import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, SectionList, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AdBanner } from '@/components/AdBanner';
import { bySeason, EntryRow } from '@/components/EntryRow';
import { Button, Chip, Field, Rule, T } from '@/components/ui';
import { avg } from '@/lib/format';
import { LABELS } from '@/lib/labels';
import { useSeasons } from '@/lib/seasons';
import { useStore } from '@/lib/store';
import { useColors } from '@/lib/theme';
import type { Kind } from '@/lib/types';

type Filter = 'all' | Kind;

export default function MyLog() {
  const c = useColors();
  const { mine: all, syncText, refreshMine, showAds, lifeEvents, canPrint } = useStore();
  // Golf only (life events switched off): life events stay saved but aren't shown.
  const mine = useMemo(() => (lifeEvents ? all : all.filter((r) => r.kind === 'golf')), [all, lifeEvents]);
  const { summaries } = useSeasons();
  const [scrolled, setScrolled] = useState(false); // the ad only appears once you scroll
  const [filter, setFilter] = useState<Filter>('all');
  const [q, setQ] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const year = String(new Date().getFullYear());
  // rounds from before every course had a spot on the map
  const noSpot = all.filter((r) => r.kind === 'golf' && (r.lat == null || r.lon == null)).length;
  const golf = mine.filter((r) => r.kind === 'golf');
  const life = mine.filter((r) => r.kind === 'life');
  const scores = golf.map((r) => r.total).filter((x): x is number => !!x);
  const stats = filter === 'life' && lifeEvents
    ? [
      { n: String(life.length), l: 'life events' },
      { n: String(life.filter((r) => r.date.startsWith(year)).length), l: `in ${year}` },
    ]
    : [
      { n: String(golf.length), l: 'rounds' },
      { n: String(golf.filter((r) => r.date.startsWith(year)).length), l: `in ${year}` },
      { n: avg(scores), l: 'average' },
      { n: scores.length ? String(Math.min(...scores)) : '–', l: 'best' },
    ];

  const sections = useMemo(() => {
    const s = q.trim().toLowerCase();
    const rows = mine.filter((r) => (filter === 'all' || !lifeEvents || r.kind === filter)
      && (!s || [r.course, r.title, r.place, r.city, r.state, r.note, ...(r.played_with || [])].join(' ').toLowerCase().includes(s)));
    return bySeason(rows);
  }, [mine, q, filter, lifeEvents]);

  const refresh = async () => { setRefreshing(true); await refreshMine(); setRefreshing(false); };
  const open = (id: string, kind: Kind) => router.push({ pathname: kind === 'life' ? '/event' : '/round', params: { id } });

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.bg }}>
      <SectionList
        sections={sections}
        keyExtractor={(r) => r.id}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={{ padding: 16, paddingBottom: 40, maxWidth: 760, width: '100%', alignSelf: 'center' }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.soft} />}
        keyboardShouldPersistTaps="handled"
        onScroll={(e) => { if (!scrolled && e.nativeEvent.contentOffset.y > 240) setScrolled(true); }}
        scrollEventThrottle={100}
        ListHeaderComponent={
          <View style={{ gap: 14, marginBottom: 6 }}>
            <View>
              <T kind="title">{LABELS.myTab}</T>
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
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button kind="main" title="Log something" onPress={() => router.push('/new')} style={{ flex: 1 }} />
              {mine.length && canPrint ? <Button title="Posters & books" onPress={() => router.push('/print')} style={{ flex: 1 }} /> : null}
            </View>
            {noSpot ? (
              <Pressable onPress={() => router.push('/places')} accessibilityRole="button"
                style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 10, borderWidth: 1, borderColor: c.rule, backgroundColor: c.page }}>
                <View style={{ flex: 1 }}>
                  <T kind="bold">{noSpot} round{noSpot === 1 ? ' has' : 's have'} no spot on the map</T>
                  <T kind="soft">Find {noSpot === 1 ? 'its course' : 'their courses'} once and {noSpot === 1 ? 'it’s' : 'they’re'} fixed.</T>
                </View>
                <T kind="bold" style={{ color: c.green }}>Fix</T>
              </Pressable>
            ) : null}
            {mine.length ? (
              <>
                {lifeEvents ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                  <Chip label="Everything" selected={filter === 'all'} onPress={() => setFilter('all')} />
                  <Chip label={LABELS.golfPlural} selected={filter === 'golf'} onPress={() => setFilter('golf')} />
                  <Chip label={LABELS.lifePlural} selected={filter === 'life'} onPress={() => setFilter('life')} />
                </ScrollView>
                ) : null}
                <Field value={q} onChangeText={setQ} placeholder={lifeEvents ? 'Search courses, events, people, notes' : 'Search courses, people, notes'} clearButtonMode="while-editing" autoCorrect={false} accessibilityLabel="Search my log" />
              </>
            ) : null}
          </View>
        }
        renderSectionHeader={({ section }) => {
          const yr = Number(section.title);
          const summary = summaries[yr];
          const golfed = section.data.some((r) => r.kind === 'golf');
          const write = () => router.push({ pathname: '/season', params: { year: section.title } });
          return (
            <View>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 22, paddingBottom: 6, borderBottomWidth: 2, borderBottomColor: c.ink }}>
                <T kind="h2">{section.title}</T>
                <T kind="soft">
                  {section.data.length} entr{section.data.length === 1 ? 'y' : 'ies'}
                  {section.scores.length ? ` · golf avg ${avg(section.scores)} · best ${section.best}` : ''}
                </T>
              </View>
              {summary ? (
                // the golfer's own summary of the season, like Grandpa's note at the end of each year
                <Pressable onPress={write} accessibilityRole="button" accessibilityLabel={`Your ${section.title} season summary. Tap to change it.`}
                  style={{ marginTop: 10, paddingLeft: 12, borderLeftWidth: 3, borderLeftColor: c.red, gap: 2 }}>
                  <T kind="small" style={{ letterSpacing: 1 }}>YOUR {section.title} SEASON</T>
                  <T kind="note" style={{ fontStyle: 'italic' }} numberOfLines={6}>“{summary}”</T>
                  <T kind="soft" style={{ color: c.green, fontSize: 14 }}>Change</T>
                </Pressable>
              ) : golfed && !q ? (
                <Button kind="link" small title={`Write a summary of your ${section.title} season`} onPress={write} style={{ alignSelf: 'flex-start', marginTop: 4 }} />
              ) : null}
            </View>
          );
        }}
        renderItem={({ item, section }) => (
          <EntryRow e={item} best={item.kind === 'golf' && !!item.total && item.total === section.best} onPress={() => open(item.id, item.kind)} />
        )}
        ItemSeparatorComponent={Rule}
        ListEmptyComponent={
          <View style={{ alignItems: 'center', paddingVertical: 48, paddingHorizontal: 16 }}>
            <T kind="h2">{q ? `Nothing matches “${q}”` : mine.length ? 'Nothing here yet' : 'Nothing logged yet'}</T>
            <T kind="soft" style={{ textAlign: 'center', marginTop: 6 }}>
              {q ? 'Try a course, an event, a name or a word from a note.' : 'Tap “Log something” after your next round or a day worth remembering.'}
            </T>
          </View>
        }
      />
      {showAds && scrolled ? <AdBanner onRemove={() => router.navigate('/friends')} /> : null}
    </SafeAreaView>
  );
}
