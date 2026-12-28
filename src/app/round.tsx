import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CourseField, type Place } from '@/components/CourseField';
import { DateField } from '@/components/DateField';
import { FormHeader, NoteField, PeopleField, ShareSwitch } from '@/components/FormParts';
import { PhotoField } from '@/components/Photos';
import { Button, confirm, Field, T, Toggle } from '@/components/ui';
import { todayStr } from '@/lib/format';
import { useStore } from '@/lib/store';
import { fonts, useColors } from '@/lib/theme';
import { clean, Photo } from '@/lib/types';


export default function RoundScreen() {
  const c = useColors();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { mine, profile, photosOf, saveEntry, deleteEntry, newId } = useStore();
  const old = id ? mine.find((r) => r.id === id) : undefined;
  const [entryId] = useState(() => old?.id ?? newId());

  const [date, setDate] = useState(old?.date ?? todayStr());
  const [place, setPlace] = useState<Place>({
    course: old?.course ?? '', city: old?.city ?? '', state: old?.state ?? '', lat: old?.lat ?? null, lon: old?.lon ?? null,
  });
  const [who, setWho] = useState<string[]>(old?.played_with ?? []);
  const whoPending = useRef('');
  const [front, setFront] = useState(old?.front ? String(old.front) : '');
  const [back, setBack] = useState(old?.back ? String(old.back) : '');
  const [total, setTotal] = useState(old?.total ? String(old.total) : '');
  const [note, setNote] = useState(old?.note ?? '');
  const [shared, setShared] = useState(old ? !old.private : (profile?.share_golf ?? true));
  const [ace, setAce] = useState(old?.ace ?? false);
  const [pics, setPics] = useState<Photo[]>(() => photosOf(entryId));
  const [err, setErr] = useState('');
  const [photosBusy, setPhotosBusy] = useState(false);

  const num = (v: string) => (v.trim() === '' ? null : Math.round(Number(v)) || null);
  const onNine = (which: 'f' | 'b', v: string) => {
    const digits = v.replace(/[^0-9]/g, '');
    const f = which === 'f' ? digits : front, b = which === 'b' ? digits : back;
    if (which === 'f') setFront(digits); else setBack(digits);
    if (Number(f) && Number(b)) setTotal(String(Number(f) + Number(b)));
  };

  const save = () => {
    if (photosBusy) return setErr('Hang on, the photos are still getting ready.');
    const people = whoPending.current.trim() ? [...who, whoPending.current.trim()] : who;
    const name = place.course.trim();
    if (!name) return setErr('Add the course.');
    // Every new round gets a spot on the map. Older rounds without one can still be saved as they are.
    const changed = !old || name !== (old.course || '').trim() || place.lat !== old.lat;
    if (changed && (place.lat == null || place.lon == null)) {
      return setErr(place.town ? 'Pick the town the course is in.' : 'Pick the course from the list, or tap “My course isn’t listed” and pick its town.');
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return setErr('Pick a date.');
    const before = photosOf(entryId);
    saveEntry(
      clean({
        id: entryId, kind: 'golf', date, course: name,
        city: place.city.trim() || null, state: place.state.trim().toUpperCase().slice(0, 2) || null,
        lat: place.lat, lon: place.lon,
        played_with: [...new Set(people)], front: num(front), back: num(back), total: num(total),
        note: note.trim() || null, private: !shared, ace,
      }),
      pics.filter((p) => !before.some((b) => b.id === p.id)),
      before.filter((b) => !pics.some((p) => p.id === b.id)),
    );
    if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    router.back();
  };

  const remove = () => {
    if (!old) return;
    confirm('Delete this round?', `${old.course} and its photos will be removed from your log.`, 'Delete', () => { deleteEntry(old.id); router.back(); });
  };

  return (
    <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: c.bg }}>
      <FormHeader title={old ? 'Edit round' : 'Log a round'} onSave={save} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 18, paddingBottom: 48, maxWidth: 640, width: '100%', alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
          <DateField value={date} onChange={setDate} />

          <CourseField value={place} onChange={(p) => { setPlace(p); setErr(''); }} mine={mine} autoFind={!old} />

          <PeopleField label="Played with" value={who} onChange={setWho} pendingRef={whoPending} />

          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Field label="Front 9" value={front} onChangeText={(v) => onNine('f', v)} keyboardType="number-pad" maxLength={3} wrapStyle={{ flex: 1 }} />
            <Field label="Back 9" value={back} onChangeText={(v) => onNine('b', v)} keyboardType="number-pad" maxLength={3} wrapStyle={{ flex: 1 }} />
            <Field label="Total" value={total} onChangeText={(v) => setTotal(v.replace(/[^0-9]/g, ''))} keyboardType="number-pad" maxLength={3} wrapStyle={{ flex: 1 }}
              style={{ fontFamily: fonts.bodyBold }} />
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <T kind="bold">Hole-in-one!</T>
              <T kind="soft">Put the hole and yardage in the note.</T>
            </View>
            <Toggle value={ace} onValueChange={setAce} label="Hole-in-one" />
          </View>
          <NoteField value={note} onChange={setNote} placeholder="How’d it go? Birdies, weather, the one that got away…" />
          <PhotoField entryId={entryId} value={pics} onChange={(v) => { setPics(v); setErr(''); }} onBusy={setPhotosBusy} />
          <ShareSwitch shared={shared} onChange={setShared} />

          {err ? <T style={{ color: c.red }}>{err}</T> : null}
          <Button kind="main" title={old ? 'Save changes' : 'Save round'} onPress={save} />
          {old ? <Button kind="link" color={c.red} title="Delete this round" onPress={remove} style={{ alignSelf: 'center' }} /> : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
