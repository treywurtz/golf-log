import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Rule, T } from '@/components/ui';
import { LABELS } from '@/lib/labels';
import { fonts, useColors } from '@/lib/theme';

const TRACKERS = [
  { kind: 'golf', href: '/round', icon: 'flag-outline', title: LABELS.golf, sub: 'Course, who you played with, your score' },
  { kind: 'life', href: '/event', icon: 'star-outline', title: LABELS.life, sub: 'A day worth remembering' },
] as const;

/** "What are you tracking today?" New sports slot into TRACKERS later. */
export default function NewEntry() {
  const c = useColors();
  return (
    <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', paddingHorizontal: 12, paddingVertical: 6 }}>
        <Button kind="link" title="Cancel" onPress={() => router.back()} />
      </View>
      <Rule />
      <View style={{ padding: 20, gap: 16, maxWidth: 560, width: '100%', alignSelf: 'center' }}>
        <T kind="title" style={{ fontSize: 30, lineHeight: 36 }}>{LABELS.newEntryTitle}</T>
        {TRACKERS.map((t) => (
          <Pressable
            key={t.kind}
            accessibilityRole="button"
            accessibilityLabel={t.title}
            onPress={() => router.replace(t.href)}
            style={({ pressed }) => ({
              flexDirection: 'row', alignItems: 'center', gap: 16, padding: 18, borderRadius: 14,
              backgroundColor: c.page, borderWidth: 1, borderColor: c.rule, opacity: pressed ? 0.7 : 1,
            })}
          >
            <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: c.here, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name={t.icon} size={28} color={c.green} />
            </View>
            <View style={{ flex: 1 }}>
              <T style={{ fontFamily: fonts.title, fontSize: 22, lineHeight: 27 }}>{t.title}</T>
              <T kind="soft">{t.sub}</T>
            </View>
            <Ionicons name="chevron-forward" size={22} color={c.soft} />
          </Pressable>
        ))}
        <T kind="soft" style={{ textAlign: 'center', marginTop: 4 }}>More sports are on the way.</T>
      </View>
    </SafeAreaView>
  );
}
