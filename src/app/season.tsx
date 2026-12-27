import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SUMMARY_HINT, SummaryEditor, useSeasonLine } from '@/components/SeasonSummary';
import { Button, Rule, T } from '@/components/ui';
import { useColors } from '@/lib/theme';

/** Write or change the summary of one golf season (opened from the Folio). */
export default function Season() {
  const c = useColors();
  const { year: y } = useLocalSearchParams<{ year?: string }>();
  const year = Number(y) || new Date().getFullYear();
  const line = useSeasonLine(year);
  const [msg, setMsg] = useState('');
  const close = () => (router.canGoBack() ? router.back() : router.replace('/mylog'));
  return (
    <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ paddingHorizontal: 12, paddingVertical: 6 }}>
        <Button kind="link" title="Close" onPress={close} />
      </View>
      <Rule />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 20, gap: 14, maxWidth: 560, width: '100%', alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
          <View style={{ gap: 4 }}>
            <T kind="title">Your {year} season</T>
            <T kind="soft">{line}</T>
            <T kind="soft">{SUMMARY_HINT} Only you see it.</T>
          </View>
          <SummaryEditor year={year} onCancel={close} onSaved={(how) => {
            if (how === 'saved') close();
            else setMsg(how === 'later' ? 'No signal right now. It’s kept on this phone and will save when you’re back online.'
              : 'It couldn’t be saved online yet. It’s kept on this phone, and the app will try again.');
          }} />
          {msg ? <T style={{ color: c.red }}>{msg}</T> : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
