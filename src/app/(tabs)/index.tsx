import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PollCard } from '@/components/PollCard';
import { SeasonAskCard } from '@/components/SeasonSummary';
import { TrackerPicker } from '@/components/TrackerPicker';
import { T } from '@/components/ui';
import { fmtDate } from '@/lib/format';
import { LABELS } from '@/lib/labels';
import { checkPoll, notNow, type Vote } from '@/lib/poll';
import { useSeasons } from '@/lib/seasons';
import { useStore } from '@/lib/store';
import { fonts, useColors } from '@/lib/theme';
import { entryName } from '@/lib/types';

/** The opening screen: "What are you tracking today?", with your Folio one tap away. */
export default function Home() {
  const c = useColors();
  const { mine: all, profile, syncText, lifeEvents, session } = useStore();
  const mine = lifeEvents ? all : all.filter((r) => r.kind === 'golf');
  const uid = session?.user.id;
  // Now and then: "Would you use Fairway Folio for more than golf?" (never a pop-up)
  const [poll, setPoll] = useState<{ previous: Vote | null } | null>(null);
  useEffect(() => {
    if (!uid) return;
    checkPoll(uid).then((r) => setPoll(r.ask ? { previous: r.previous } : null)).catch(() => {});
  }, [uid]);
  // November through February: "How was your golf season?"
  const { askYear } = useSeasons();
  const [savedYear, setSavedYear] = useState<number | null>(null); // keeps the "Saved" message up after saving
  const askedYear = askYear ?? savedYear;
  const latest = [...mine].sort((a, b) => b.date.localeCompare(a.date) || (b.created_at || '').localeCompare(a.created_at || ''))[0];
  const first = (profile?.name || '').split(' ')[0];

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 28, gap: 22, maxWidth: 560, width: '100%', alignSelf: 'center' }}>
        <View>
          {first ? <T kind="soft" style={{ fontSize: 17 }}>Hi, {first}</T> : null}
          <T kind="title" style={{ marginTop: 2 }}>{lifeEvents ? LABELS.newEntryTitle : LABELS.golfOnlyTitle}</T>
          {syncText ? <T kind="soft" style={{ marginTop: 6 }}>{syncText}</T> : null}
        </View>

        <TrackerPicker />

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={LABELS.myTab}
          onPress={() => router.navigate('/mylog')}
          style={({ pressed }) => ({
            flexDirection: 'row', alignItems: 'center', gap: 16, padding: 18, borderRadius: 14,
            backgroundColor: c.green, opacity: pressed ? 0.8 : 1,
          })}
        >
          <Ionicons name="book-outline" size={28} color={c.onGreen} />
          <View style={{ flex: 1 }}>
            <T style={{ fontFamily: fonts.title, fontSize: 22, lineHeight: 27, color: c.onGreen }}>{LABELS.myTab}</T>
            <T style={{ color: c.onGreen, fontSize: 15, opacity: 0.9 }} numberOfLines={1}>
              {latest
                ? `${mine.length} ${lifeEvents ? `entr${mine.length === 1 ? 'y' : 'ies'}` : `round${mine.length === 1 ? '' : 's'}`} · last: ${entryName(latest)}, ${fmtDate(latest.date)}`
                : 'Everything you log shows up here'}
            </T>
          </View>
          <Ionicons name="chevron-forward" size={22} color={c.onGreen} />
        </Pressable>

        {askedYear ? <SeasonAskCard key={askedYear} year={askedYear} onSaved={() => setSavedYear(askedYear)} onHide={() => setSavedYear(null)} /> : null}

        {poll && uid && !askedYear ? (
          <PollCard uid={uid} previous={poll.previous} onNotNow={() => { notNow(uid); setPoll(null); }} />
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
