import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { T } from '@/components/ui';
import { LABELS } from '@/lib/labels';
import { useStore } from '@/lib/store';
import { fonts, useColors } from '@/lib/theme';

// What can be tracked. New sports slot in here later.
export const TRACKERS = [
  { kind: 'golf', href: '/round', icon: 'flag-outline', title: LABELS.golf, sub: 'Course, who you played with, your score' },
  { kind: 'life', href: '/event', icon: 'star-outline', title: LABELS.life, sub: 'A day worth remembering' },
] as const;

/** The big choices: one tap opens that form. `replace` swaps the current screen (used from a pop-up). */
export function TrackerPicker({ replace }: { replace?: boolean }) {
  const c = useColors();
  const { lifeEvents } = useStore();
  return (
    <View style={{ gap: 14 }}>
      {TRACKERS.filter((t) => t.kind === 'golf' || lifeEvents).map((t) => (
        <Pressable
          key={t.kind}
          accessibilityRole="button"
          accessibilityLabel={t.title}
          onPress={() => (replace ? router.replace(t.href) : router.push(t.href))}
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
      <T kind="soft" style={{ textAlign: 'center' }}>More sports are on the way.</T>
    </View>
  );
}
