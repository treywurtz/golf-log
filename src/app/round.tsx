import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DateField } from '@/components/DateField';
import { FormHeader, NoteField, PeopleField, ShareSwitch } from '@/components/FormParts';
import { PhotoField } from '@/components/Photos';
import { Button, confirm, Field, T, Toggle } from '@/components/ui';
import { allCourses, fmtMiles, loadNearby, locate, nearbyCourses, Point, searchCourses, townFor } from '@/lib/courses';
import { todayStr } from '@/lib/format';
import { useStore } from '@/lib/store';
import { fonts, useColors } from '@/lib/theme';
import { clean, Course, Photo } from '@/lib/types';

type Nearby = Awaited<ReturnType<typeof loadNearby>>;

export default function RoundScreen() {
  const c = useColors();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { mine, profile, photosOf, saveEntry, deleteEntry, newId } = useStore();
  const old = id ? mine.find((r) => r.id === id) : undefined;
  const [entryId] = useState(() => old?.id ?? newId());

  const [date, setDate] = useState(old?.date ?? todayStr());
  const [course, setCourse] = useState(old?.course ?? '');
  const [city, setCity] = useState(old?.city ?? '');
  const [state, setState] = useState(old?.state ?? '');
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

  // course lookup
  const [nearby, setNearby] = useState<Nearby>(null);
  const [here, setHere] = useState<Point | null>(null);
  const [gpsMsg, setGpsMsg] = useState('');
  const [gpsBusy, setGpsBusy] = useState(false);
  const [showSugg, setShowSugg] = useState(false);
  const [picked, setPicked] = useState<Course | null>(null);
  const [onCourse, setOnCourse] = useState<Course | null>(null);
  const lookingUp = useRef<Course | null>(null);

  useEffect(() => { loadNearby().then(setNearby); }, []);

  const courses = useMemo(() => allCourses(mine.filter((r) => r.kind === 'golf'), nearby, here), [mine, nearby, here]);
  const suggestions = useMemo(() => searchCourses(courses, course), [courses, course]);

  const findNear = async () => {
    setGpsBusy(true); setGpsMsg('Finding where you are…'); setOnCourse(null);
    try {
      const p = await locate();
      setHere(p);
      setGpsMsg('Looking up courses nearby…');
      const n = await nearbyCourses(p);
      setNearby(n);
      const list = allCourses(mine.filter((r) => r.kind === 'golf'), n, p).filter((x) => x.dist != null && x.dist <= 25);
      const at = list[0] && list[0].dist! < 0.6 ? list[0] : null;
      if (at && !course && !old) { setOnCourse(at); setGpsMsg(''); }
      else { setGpsMsg(`${list.length} course${list.length === 1 ? '' : 's'} within 25 miles. Tap the course box to pick one.`); }
    } catch (e) {
      setGpsMsg((e as Error)?.message === 'denied'
        ? 'Location is off for Fairway Folio. You can turn it on in Settings → Fairway Folio → Location.'
        : 'Couldn’t look up courses right now. You can still type one in.');
    }
    setGpsBusy(false);
  };

  const pick = async (x: Course) => {
    setPicked(x); lookingUp.current = x;
    setCourse(x.name); setCity(x.city || ''); setState(x.state || ''); setShowSugg(false); setOnCourse(null); setGpsMsg('');
    if ((!x.city || !x.state) && x.lat != null && x.lon != null) {
      const t = await townFor({ lat: x.lat, lon: x.lon });
      if (lookingUp.current === x) {
        setCity((v) => v || t.city);
        setState((v) => v || t.state);
      }
    }
  };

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
    const name = course.trim();
    if (!name) return setErr('Add the course.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return setErr('Pick a date.');
    const ref = picked && picked.name === name ? picked : courses.find((x) => x.name.toLowerCase() === name.toLowerCase());
    const before = photosOf(entryId);
    saveEntry(
      clean({
        id: entryId, kind: 'golf', date, course: name,
        city: city.trim() || null, state: state.trim().toUpperCase().slice(0, 2) || null,
        lat: ref?.lat ?? old?.lat ?? null, lon: ref?.lon ?? old?.lon ?? null,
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

          {/* Course with suggestions */}
          <View>
            <Field
              label="Course"
              value={course}
              onChangeText={(v) => { setCourse(v); setPicked(null); setShowSugg(true); }}
              onFocus={() => setShowSugg(true)}
              placeholder="Start typing a course"
              autoCorrect={false}
              returnKeyType="next"
            />
            {showSugg && suggestions.length ? (
              <View style={{ marginTop: 6, borderWidth: 1, borderColor: c.rule, borderRadius: 10, backgroundColor: c.page, overflow: 'hidden' }}>
                {suggestions.map((x, i) => (
                  <Pressable key={x.name} onPress={() => pick(x)} accessibilityRole="button"
                    style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 10, minHeight: 52, backgroundColor: pressed ? c.chip : 'transparent', borderTopWidth: i ? 1 : 0, borderTopColor: c.rule })}>
                    <View style={{ flex: 1 }}>
                      <T kind="bold" numberOfLines={1}>{x.name}</T>
                      <T kind="soft" numberOfLines={1}>
                        {[x.city, x.state].filter(Boolean).join(', ')}
                        {x.mine ? <T kind="small" style={{ color: c.green }}>{x.city || x.state ? '  · ' : ''}played here</T> : null}
                      </T>
                    </View>
                    {x.dist != null ? <T kind="soft">{fmtMiles(x.dist)}</T> : null}
                  </Pressable>
                ))}
              </View>
            ) : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginTop: 8 }}>
              <Button small title="Find courses near me" onPress={findNear} busy={gpsBusy} />
              {onCourse ? (
                <Pressable onPress={() => pick(onCourse)} accessibilityRole="button"
                  style={{ minHeight: 38, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: c.green, backgroundColor: c.here, justifyContent: 'center' }}>
                  <T style={{ fontSize: 15 }}>Playing {onCourse.name} today?</T>
                </Pressable>
              ) : null}
            </View>
            {gpsMsg ? <T kind="soft" style={{ marginTop: 6 }}>{gpsMsg}</T> : null}
          </View>

          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Field label="City" value={city} onChangeText={setCity} wrapStyle={{ flex: 2 }} />
            <Field label="State" value={state} onChangeText={(v) => setState(v.toUpperCase())} maxLength={2} autoCapitalize="characters" wrapStyle={{ flex: 1 }} />
          </View>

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
