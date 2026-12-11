import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { RefreshControl, ScrollView, SectionList, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { bySeason, EntryRow } from '@/components/EntryRow';
import { Button, Chip, Field, Rule, T } from '@/components/ui';
import { LABELS } from '@/lib/labels';
import { useStore } from '@/lib/store';
import { useColors } from '@/lib/theme';

export default function FriendsRounds() {
  const c = useColors();
  const { feed, friends, feedError, refreshFeed, refreshFriends, lifeEvents } = useStore();
  const [who, setWho] = useState<string>('all');
  const [q, setQ] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const accepted = friends.filter((f) => f.status === 'accepted');
  const names = useMemo(() => new Map(accepted.map((f) => [f.id, f.name])), [accepted]);
  const pick = who !== 'all' && !names.has(who) ? 'all' : who;

  const sections = useMemo(() => {
    const s = q.trim().toLowerCase();
    const rows = feed.filter((r) => r.user_id && names.has(r.user_id) && (lifeEvents || r.kind === 'golf') && (pick === 'all' || r.user_id === pick)
      && (!s || [r.course, r.title, r.place, r.city, r.note, ...(r.played_with || [])].join(' ').toLowerCase().includes(s)));
    return bySeason(rows);
  }, [feed, names, pick, q, lifeEvents]);

  const refresh = async () => { setRefreshing(true); await Promise.all([refreshFriends(), refreshFeed()]); setRefreshing(false); };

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
          <View style={{ gap: 12 }}>
            <T kind="title">{LABELS.feedTab}</T>
            {feedError ? <T kind="soft">{feedError}</T> : null}
            {accepted.length ? (
              <>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                  <Chip label="Everyone" selected={pick === 'all'} onPress={() => setWho('all')} />
                  {accepted.map((f) => <Chip key={f.id} label={f.name} selected={pick === f.id} onPress={() => setWho(f.id)} />)}
                </ScrollView>
                <Field value={q} onChangeText={setQ} placeholder="Search courses, events, notes" clearButtonMode="while-editing" autoCorrect={false} accessibilityLabel="Search friends’ entries" />
              </>
            ) : null}
          </View>
        }
        renderSectionHeader={({ section }) => (
          <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 22, paddingBottom: 6, borderBottomWidth: 2, borderBottomColor: c.ink }}>
            <T kind="h2">{section.title}</T>
            <T kind="soft">{section.data.length} entr{section.data.length === 1 ? 'y' : 'ies'}</T>
          </View>
        )}
        renderItem={({ item }) => <EntryRow e={item} who={names.get(item.user_id || '')} />}
        ItemSeparatorComponent={Rule}
        ListEmptyComponent={
          <View style={{ alignItems: 'center', paddingVertical: 48, paddingHorizontal: 16, gap: 6 }}>
            <T kind="h2">{!accepted.length ? 'No friends yet' : q ? 'Nothing matches' : 'Nothing shared yet'}</T>
            <T kind="soft" style={{ textAlign: 'center' }}>
              {!accepted.length ? 'Add a friend with their code and what they share will show up here.'
                : q ? 'Try a different word.' : 'When your friends share rounds or life events, they’ll show up here.'}
            </T>
            {!accepted.length ? <Button title="Add a friend" onPress={() => router.navigate('/friends')} style={{ marginTop: 10 }} /> : null}
          </View>
        }
      />
    </SafeAreaView>
  );
}
