import { Redirect, router } from 'expo-router';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { TrackerPicker } from '@/components/TrackerPicker';
import { Button, Rule, T } from '@/components/ui';
import { LABELS } from '@/lib/labels';
import { useStore } from '@/lib/store';
import { useColors } from '@/lib/theme';

/** The same choices as the opening screen, as a pop-up from My Log. */
export default function NewEntry() {
  const c = useColors();
  const { lifeEvents } = useStore();
  if (!lifeEvents) return <Redirect href="/round" />; // golf only: nothing to choose
  return (
    <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', paddingHorizontal: 12, paddingVertical: 6 }}>
        <Button kind="link" title="Cancel" onPress={() => router.back()} />
      </View>
      <Rule />
      <View style={{ padding: 20, gap: 16, maxWidth: 560, width: '100%', alignSelf: 'center' }}>
        <T kind="title" style={{ fontSize: 30, lineHeight: 36 }}>{LABELS.newEntryTitle}</T>
        <TrackerPicker replace />
      </View>
    </SafeAreaView>
  );
}
