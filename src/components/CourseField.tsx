import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Button, Field, T } from '@/components/ui';
import { fmtMiles, homeBase, locate, nearMe, norm, suggestCourses, suggestTowns, type Point, type Town } from '@/lib/courses';
import { useColors } from '@/lib/theme';
import type { Course, Round } from '@/lib/types';

/** Where a round was played. `lat`/`lon` null = no spot on the map yet. `town` = placed at its town (course not listed). */
export type Place = { course: string; city: string; state: string; lat: number | null; lon: number | null; town?: boolean };

/**
 * The course box: pick from every US course (so the round lands on the map), or
 * "My course isn't listed" → type its name and pick the town it's in.
 */
export function CourseField({ value, onChange, mine, autoFind, startOpen }: {
  value: Place; onChange: (p: Place) => void; mine: Round[]; autoFind?: boolean; startOpen?: boolean;
}) {
  const c = useColors();
  const placed = value.lat != null && value.lon != null;
  const [text, setText] = useState(value.course);
  const [open, setOpen] = useState(!!startOpen);
  const [sugg, setSugg] = useState<Course[]>([]);
  const [listErr, setListErr] = useState('');
  const [here, setHere] = useState<Point | null>(null);
  const [gpsMsg, setGpsMsg] = useState('');
  const [gpsBusy, setGpsBusy] = useState(false);
  const [onCourse, setOnCourse] = useState<Course | null>(null);
  // "My course isn't listed": the course name is kept, and the town is searched for
  const [notListed, setNotListed] = useState(!!value.town);
  const [townText, setTownText] = useState('');
  const [towns, setTowns] = useState<Town[]>([]);
  const asked = useRef(0);

  useEffect(() => {
    if (!open || notListed) return;
    const n = ++asked.current;
    suggestCourses(text, mine, here).then((l) => { if (n === asked.current) { setSugg(l); setListErr(''); } })
      .catch(() => { if (n === asked.current) setListErr('The course list didn’t load. Check your signal and try again.'); });
  }, [text, open, notListed, mine, here]);

  useEffect(() => {
    if (!notListed || !townText.trim()) return;
    let live = true;
    suggestTowns(townText, here || homeBase(mine)).then((l) => { if (live) setTowns(l); }).catch(() => {});
    return () => { live = false; };
  }, [townText, notListed, here, mine]);

  const pick = (x: Course) => {
    setText(x.name); setOpen(false); setOnCourse(null); setGpsMsg(''); setNotListed(false);
    onChange({ course: x.name, city: x.city || '', state: x.state || '', lat: x.lat, lon: x.lon });
  };
  const type = (v: string) => {
    setText(v); setOpen(true);
    // typing a different name takes the spot off until a course (or town) is picked again
    onChange({ course: v, city: notListed ? value.city : '', state: notListed ? value.state : '', lat: notListed ? value.lat : null, lon: notListed ? value.lon : null, town: notListed && value.town });
  };
  const pickTown = (t: Town) => {
    setTownText(''); setTowns([]);
    onChange({ course: text.trim(), city: t.name, state: t.state, lat: t.lat, lon: t.lon, town: true });
  };
  const startNotListed = () => {
    setNotListed(true); setOpen(false);
    onChange({ course: text.trim(), city: '', state: '', lat: null, lon: null, town: true });
  };
  const backToList = () => {
    setNotListed(false); setOpen(true);
    onChange({ course: text, city: '', state: '', lat: null, lon: null });
  };

  const findNear = async () => {
    setGpsBusy(true); setGpsMsg('Finding where you are…'); setOnCourse(null);
    try {
      const p = await locate();
      setHere(p);
      const list = await nearMe(p, 25);
      const at = list[0] && (list[0].dist as number) < 0.6 ? list[0] : null;
      if (at && autoFind && !placed) { setOnCourse(at); setGpsMsg(''); }
      else { setGpsMsg(`${list.length} course${list.length === 1 ? '' : 's'} within 25 miles. Tap the course box to pick one.`); setOpen(true); }
    } catch (e) {
      setGpsMsg((e as Error)?.message === 'denied'
        ? 'Location is off for Fairway Folio. You can turn it on in Settings → Fairway Folio → Location.'
        : 'Couldn’t find where you are right now. You can still search by name.');
    }
    setGpsBusy(false);
  };

  const row = (key: string, title: string, sub: string, right: string | null, onPress: () => void, i: number, mineN = 0) => (
    <Pressable key={key} onPress={onPress} accessibilityRole="button" accessibilityLabel={`${title}, ${sub}`}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 10, minHeight: 52, backgroundColor: pressed ? c.chip : 'transparent', borderTopWidth: i ? 1 : 0, borderTopColor: c.rule })}>
      <View style={{ flex: 1 }}>
        <T kind="bold" numberOfLines={1}>{title}</T>
        <T kind="soft" numberOfLines={1}>
          {sub}
          {mineN ? <T kind="small" style={{ color: c.green }}>{sub ? '  · ' : ''}played here</T> : null}
        </T>
      </View>
      {right ? <T kind="soft">{right}</T> : null}
    </Pressable>
  );

  const typedSomething = norm(text).length >= 3;
  const exact = sugg.some((x) => norm(x.name) === norm(text));

  return (
    <View style={{ gap: 6 }}>
      <Field
        label="Course"
        value={text}
        onChangeText={type}
        onFocus={() => setOpen(true)}
        placeholder={notListed ? 'The course’s name' : 'Search every US course'}
        autoCorrect={false}
        returnKeyType="next"
      />

      {!notListed && open && (sugg.length || typedSomething) ? (
        <View style={{ borderWidth: 1, borderColor: c.rule, borderRadius: 10, backgroundColor: c.page, overflow: 'hidden' }}>
          {sugg.map((x, i) => row(x.name + x.state + i, x.name, [x.city, x.state].filter(Boolean).join(', '), x.dist != null ? fmtMiles(x.dist) : null, () => pick(x), i, x.mine))}
          {typedSomething && !exact ? (
            <Pressable onPress={startNotListed} accessibilityRole="button"
              style={({ pressed }) => ({ paddingHorizontal: 14, paddingVertical: 12, minHeight: 48, backgroundColor: pressed ? c.chip : 'transparent', borderTopWidth: sugg.length ? 1 : 0, borderTopColor: c.rule })}>
              <T kind="bold" style={{ color: c.green }}>My course isn’t listed</T>
              <T kind="soft">Keep “{text.trim()}” and pick the town it’s in.</T>
            </Pressable>
          ) : null}
          <T kind="soft" style={{ fontSize: 11, lineHeight: 14, paddingHorizontal: 14, paddingVertical: 4, borderTopWidth: 1, borderTopColor: c.rule }}>Course list © OpenStreetMap contributors</T>
        </View>
      ) : null}
      {listErr ? <T style={{ color: c.red }}>{listErr}</T> : null}

      {notListed ? (
        <View style={{ gap: 6, padding: 12, borderRadius: 10, borderWidth: 1, borderColor: c.rule, backgroundColor: c.page }}>
          {value.town && placed ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="location-outline" size={18} color={c.green} />
              <T style={{ flex: 1 }}>On the map at <T kind="bold">{value.city}, {value.state}</T></T>
              <Button kind="link" small title="Change town" onPress={() => onChange({ ...value, city: '', state: '', lat: null, lon: null, town: true })} />
            </View>
          ) : (
            <>
              <Field label="Which town is it in?" value={townText} onChangeText={setTownText} placeholder="e.g. Alexandria" autoCorrect={false} />
              {towns.length ? (
                <View style={{ borderWidth: 1, borderColor: c.rule, borderRadius: 10, overflow: 'hidden' }}>
                  {towns.map((t, i) => row(t.name + t.state, t.name, t.state, null, () => pickTown(t), i))}
                </View>
              ) : null}
              <T kind="soft">The round goes on the map at that town.</T>
            </>
          )}
          <Button kind="link" small title="Search the course list again" onPress={backToList} style={{ alignSelf: 'flex-start' }} />
        </View>
      ) : placed ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Ionicons name="location-outline" size={18} color={c.green} />
          <T kind="soft" style={{ flex: 1 }}>{[value.city, value.state].filter(Boolean).join(', ') || 'On the map'}</T>
        </View>
      ) : null}

      {!notListed ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginTop: 2 }}>
          <Button small title="Find courses near me" onPress={findNear} busy={gpsBusy} />
          {onCourse ? (
            <Pressable onPress={() => pick(onCourse)} accessibilityRole="button"
              style={{ minHeight: 38, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: c.green, backgroundColor: c.here, justifyContent: 'center' }}>
              <T style={{ fontSize: 15 }}>Playing {onCourse.name} today?</T>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {gpsMsg ? <T kind="soft">{gpsMsg}</T> : null}
    </View>
  );
}
