import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Switch, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DateField } from '@/components/DateField';
import { Button, Chip, confirm, Field, Rule, T } from '@/components/ui';
import { allCourses, fmtMiles, loadNearby, locate, nearbyCourses, Point, searchCourses, townFor } from '@/lib/courses';
import { todayStr } from '@/lib/format';
import { useStore } from '@/lib/store';
import { fonts, useColors } from '@/lib/theme';
import { clean, Course } from '@/lib/types';

type Nearby = Awaited<ReturnType<typeof loadNearby>>;

export default function RoundScreen() {
  const c = useColors();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { mine, friends, saveRound, deleteRound, newId } = useStore();
  const old = id ? mine.find((r) => r.id === id) : undefined;

  const [date, setDate] = useState(old?.date ?? todayStr());
  const [course, setCourse] = useState(old?.course ?? '');
  const [city, setCity] = useState(old?.city ?? '');
  const [state, setState] = useState(old?.state ?? '');
  const [who, setWho] = useState<string[]>(old?.played_with ?? []);
  const [whoText, setWhoText] = useState('');
  const [front, setFront] = useState(old?.front ? String(old.front) : '');
  const [back, setBack] = useState(old?.back ? String(old.back) : '');
  const [total, setTotal] = useState(old?.total ? String(old.total) : '');
  const [note, setNote] = useState(old?.note ?? '');
  const [priv, setPriv] = useState(old?.private ?? false);
  const [err, setErr] = useState('');

  // course lookup
  const [nearby, setNearby] = useState<Nearby>(null);
  const [here, setHere] = useState<Point | null>(null);
  const [gpsMsg, setGpsMsg] = useState('');
  const [gpsBusy, setGpsBusy] = useState(false);
  const [showSugg, setShowSugg] = useState(false);
  const [picked, setPicked] = useState<Course | null>(null);
  const [onCourse, setOnCourse] = useState<Course | null>(null);
  const townFor_ = useRef<Course | null>(null);

  useEffect(() => { loadNearby().then(setNearby); }, []);

  const courses = useMemo(() => allCourses(mine, nearby, here), [mine, nearby, here]);
  const suggestions = useMemo(() => searchCourses(courses, course), [courses, course]);

  const findNear = async () => {
    setGpsBusy(true); setGpsMsg('Finding where you are…'); setOnCourse(null);
    try {
      const p = await locate();
      setHere(p);
      setGpsMsg('Looking up courses nearby…');
      const n = await nearbyCourses(p);
      setNearby(n);
      const list = allCourses(mine, n, p).filter((x) => x.dist != null && x.dist <= 25);
      const at = list[0] && list[0].dist! < 0.6 ? list[0] : null;
      if (at && !course && !old) { setOnCourse(at); setGpsMsg(''); }
      else { setGpsMsg(`${list.length} course${list.length === 1 ? '' : 's'} within 25 miles. Tap the course box to pick one.`); }
    } catch (e) {
      setGpsMsg((e as Error)?.message === 'denied'
        ? 'Location is off for Golf Log. You can turn it on in Settings → Golf Log → Location.'
        : 'Couldn’t look up courses right now. You can still type one in.');
    }
    setGpsBusy(false);
  };

  const pick = async (x: Course) => {
    setPicked(x); townFor_.current = x;
    setCourse(x.name); setCity(x.city || ''); setState(x.state || ''); setShowSugg(false); setOnCourse(null); setGpsMsg('');
    if ((!x.city || !x.state) && x.lat != null && x.lon != null) {
      const t = await townFor({ lat: x.lat, lon: x.lon });
      if (townFor_.current === x) {
        setCity((v) => v || t.city);
        setState((v) => v || t.state);
      }
    }
  };

  // people: friends first, then anyone you've logged before
  const known = useMemo(() => {
    const names = [...friends.filter((f) => f.status === 'accepted').map((f) => f.name), ...mine.flatMap((r) => r.played_with || [])];
    return [...new Set(names)].filter((n) => !who.some((w) => w.toLowerCase() === n.toLowerCase())).sort((a, b) => a.localeCompare(b)).slice(0, 18);
  }, [friends, mine, who]);
  const addWho = (raw: string) => {
    const n = raw.trim().replace(/\s+/g, ' ');
    if (n && !who.some((w) => w.toLowerCase() === n.toLowerCase())) setWho([...who, n]);
    setWhoText('');
  };

  const num = (v: string) => (v.trim() === '' ? null : Math.round(Number(v)) || null);
  const onNine = (which: 'f' | 'b', v: string) => {
    const clean_ = v.replace(/[^0-9]/g, '');
    const f = which === 'f' ? clean_ : front, b = which === 'b' ? clean_ : back;
    if (which === 'f') setFront(clean_); else setBack(clean_);
    if (Number(f) && Number(b)) setTotal(String(Number(f) + Number(b)));
  };

  const save = () => {
    const pending = whoText.trim() ? [...who, whoText.trim()] : who;
    const name = course.trim();
    if (!name) return setErr('Add the course.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return setErr('Pick a date.');
    const ref = picked && picked.name === name ? picked : courses.find((x) => x.name.toLowerCase() === name.toLowerCase());
    saveRound(clean({
      id: old?.id ?? newId(), date, course: name,
      city: city.trim() || null, state: state.trim().toUpperCase().slice(0, 2) || null,
      lat: ref?.lat ?? old?.lat ?? null, lon: ref?.lon ?? old?.lon ?? null,
      played_with: [...new Set(pending)], front: num(front), back: num(back), total: num(total),
      note: note.trim() || null, private: priv,
    }));
    if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    router.back();
  };

  const remove = () => {
    if (!old) return;
    confirm('Delete this round?', `${old.course} will be removed from your log.`, 'Delete', () => { deleteRound(old.id); router.back(); });
  };

  return (
    <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 6 }}>
        <Button kind="link" title="Cancel" onPress={() => router.back()} />
        <T kind="bold">{old ? 'Edit round' : 'Log a round'}</T>
        <Button kind="link" title="Save" onPress={save} />
      </View>
      <Rule />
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
              accessibilityLabel="Course"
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

          {/* Played with */}
          <View>
            <Field label="Played with" value={whoText} onChangeText={setWhoText} onSubmitEditing={() => addWho(whoText)}
              placeholder="Type a name and tap return" returnKeyType="done" blurOnSubmit={false} autoCapitalize="words" />
            {who.length ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                {who.map((n) => <Chip key={n} label={n} onRemove={() => setWho(who.filter((w) => w !== n))} />)}
              </View>
            ) : null}
            {known.length ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                {known.map((n) => <Chip key={n} label={n} dashed onPress={() => addWho(n)} />)}
              </View>
            ) : null}
          </View>

          {/* Score */}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Field label="Front 9" value={front} onChangeText={(v) => onNine('f', v)} keyboardType="number-pad" maxLength={3} wrapStyle={{ flex: 1 }} />
            <Field label="Back 9" value={back} onChangeText={(v) => onNine('b', v)} keyboardType="number-pad" maxLength={3} wrapStyle={{ flex: 1 }} />
            <Field label="Total" value={total} onChangeText={(v) => setTotal(v.replace(/[^0-9]/g, ''))} keyboardType="number-pad" maxLength={3} wrapStyle={{ flex: 1 }}
              style={{ fontFamily: fonts.bodyBold }} />
          </View>

          <View>
            <T kind="bold" style={{ fontSize: 15, marginBottom: 4 }}>Note</T>
            <TextInput
              value={note} onChangeText={setNote} multiline maxLength={4000}
              placeholder="How’d it go? Birdies, weather, the one that got away…" placeholderTextColor={c.soft}
              accessibilityLabel="Note"
              style={{ minHeight: 110, borderWidth: 1, borderColor: c.rule, borderRadius: 10, backgroundColor: c.field, padding: 12, fontSize: 17, fontFamily: fonts.body, color: c.ink, textAlignVertical: 'top' }}
            />
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <T kind="bold">Keep this round private</T>
              <T kind="soft">Friends won’t see it.</T>
            </View>
            <Switch value={priv} onValueChange={setPriv} trackColor={{ true: c.green, false: c.rule }} accessibilityLabel="Keep this round private" />
          </View>

          {err ? <T style={{ color: c.red }}>{err}</T> : null}
          <Button kind="main" title={old ? 'Save changes' : 'Save round'} onPress={save} />
          {old ? <Button kind="link" color={c.red} title="Delete this round" onPress={remove} style={{ alignSelf: 'center' }} /> : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
