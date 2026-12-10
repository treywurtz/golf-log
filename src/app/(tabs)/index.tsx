import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { TrackerPicker } from '@/components/TrackerPicker';
import { T } from '@/components/ui';
import { fmtDate } from '@/lib/format';
import { LABELS } from '@/lib/labels';
import { useStore } from '@/lib/store';
import { fonts, useColors } from '@/lib/theme';
import { entryName } from '@/lib/types';

/** The opening screen: "What are you tracking today?", with My Log one tap away. */
export default function Home() {
  const c = useColors();
  const { mine, profile, syncText } = useStore();
  const latest = [...mine].sort((a, b) => b.date.localeCompare(a.date) || (b.created_at || '').localeCompare(a.created_at || ''))[0];
  const first = (profile?.name || '').split(' ')[0];

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 28, gap: 22, maxWidth: 560, width: '100%', alignSelf: 'center' }}>
        <View>
          {first ? <T kind="soft" style={{ fontSize: 17 }}>Hi, {first}</T> : null}
          <T kind="title" style={{ marginTop: 2 }}>{LABELS.newEntryTitle}</T>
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
                ? `${mine.length} entr${mine.length === 1 ? 'y' : 'ies'} · last: ${entryName(latest)}, ${fmtDate(latest.date)}`
                : 'Everything you log shows up here'}
            </T>
          </View>
          <Ionicons name="chevron-forward" size={22} color={c.onGreen} />
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}
