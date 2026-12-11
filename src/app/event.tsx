import * as Haptics from 'expo-haptics';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DateField } from '@/components/DateField';
import { FormHeader, NoteField, PeopleField, ShareSwitch } from '@/components/FormParts';
import { PhotoField } from '@/components/Photos';
import { Button, confirm, Field, T } from '@/components/ui';
import { todayStr } from '@/lib/format';
import { useStore } from '@/lib/store';
import { useColors } from '@/lib/theme';
import { clean, Photo } from '@/lib/types';

/** A life event: what happened, when, who was there, where, a note and photos. Private unless shared. */
export default function EventScreen() {
  const c = useColors();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { mine, profile, photosOf, saveEntry, deleteEntry, newId, lifeEvents } = useStore();
  const old = id ? mine.find((r) => r.id === id) : undefined;
  const [entryId] = useState(() => old?.id ?? newId());

  const [title, setTitle] = useState(old?.title ?? '');
  const [date, setDate] = useState(old?.date ?? todayStr());
  const [who, setWho] = useState<string[]>(old?.played_with ?? []);
  const whoPending = useRef('');
  const [place, setPlace] = useState(old?.place ?? '');
  const [note, setNote] = useState(old?.note ?? '');
  const [shared, setShared] = useState(old ? !old.private : (profile?.share_life ?? false));
  const [pics, setPics] = useState<Photo[]>(() => photosOf(entryId));
  const [err, setErr] = useState('');
  const [photosBusy, setPhotosBusy] = useState(false);

  const save = () => {
    if (photosBusy) return setErr('Hang on, the photos are still getting ready.');
    const name = title.trim();
    if (!name) return setErr('Give it a title, like “Drew’s wedding” or “First fish”.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return setErr('Pick a date.');
    const people = whoPending.current.trim() ? [...who, whoPending.current.trim()] : who;
    const before = photosOf(entryId);
    saveEntry(
      clean({
        id: entryId, kind: 'life', date, title: name, place: place.trim() || null,
        played_with: [...new Set(people)], note: note.trim() || null, private: !shared,
      }),
      pics.filter((p) => !before.some((b) => b.id === p.id)),
      before.filter((b) => !pics.some((p) => p.id === b.id)),
    );
    if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    router.back();
  };

  const remove = () => {
    if (!old) return;
    confirm('Delete this life event?', `“${old.title}” and its photos will be removed from your log.`, 'Delete', () => { deleteEntry(old.id); router.back(); });
  };

  if (!lifeEvents) return <Redirect href="/mylog" />; // golf only for now
  return (
    <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: c.bg }}>
      <FormHeader title={old ? 'Edit life event' : 'Log a life event'} onSave={save} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 18, paddingBottom: 48, maxWidth: 640, width: '100%', alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
          <Field label="What happened" value={title} onChangeText={setTitle} placeholder="Drew’s wedding, first fish, new house…" maxLength={120} returnKeyType="next" />
          <DateField value={date} onChange={setDate} allowFuture />
          <PeopleField label="Who was there" value={who} onChange={setWho} pendingRef={whoPending} />
          <Field label="Where" value={place} onChangeText={setPlace} placeholder="A town, a lake, a restaurant…" maxLength={200} />
          <NoteField value={note} onChange={setNote} placeholder="What you want to remember about it" />
          <PhotoField entryId={entryId} value={pics} onChange={(v) => { setPics(v); setErr(''); }} onBusy={setPhotosBusy} />
          <ShareSwitch shared={shared} onChange={setShared} />
          {err ? <T style={{ color: c.red }}>{err}</T> : null}
          <Button kind="main" title={old ? 'Save changes' : 'Save life event'} onPress={save} />
          {old ? <Button kind="link" color={c.red} title="Delete this life event" onPress={remove} style={{ alignSelf: 'center' }} /> : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
