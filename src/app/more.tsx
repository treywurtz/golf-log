import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PollCard } from '@/components/PollCard';
import { Button, Rule } from '@/components/ui';
import { myVote, type Vote } from '@/lib/poll';
import { useStore } from '@/lib/store';
import { useColors } from '@/lib/theme';

/** The "more than golf?" question, opened from Friends any time. */
export default function More() {
  const c = useColors();
  const { session } = useStore();
  const [prev, setPrev] = useState<Vote | null | undefined>(undefined);
  useEffect(() => { myVote().then(setPrev); }, []);
  const close = () => (router.canGoBack() ? router.back() : router.replace('/friends'));
  return (
    <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ paddingHorizontal: 12, paddingVertical: 6 }}>
        <Button kind="link" title="Close" onPress={close} />
      </View>
      <Rule />
      <ScrollView contentContainerStyle={{ padding: 20, maxWidth: 560, width: '100%', alignSelf: 'center' }}>
        {session && prev !== undefined ? <PollCard uid={session.user.id} previous={prev} /> : null}
      </ScrollView>
    </SafeAreaView>
  );
}
