import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CourseField, type Place } from '@/components/CourseField';
import { Button, Card, Chip, Rule, T } from '@/components/ui';
import { noSpotGroups, norm, type NoSpotGroup as Group } from '@/lib/courses';
import { useStore } from '@/lib/store';
import { useColors } from '@/lib/theme';
import { clean } from '@/lib/types';

function Fixer({ g, onDone }: { g: Group; onDone: (n: number) => void }) {
  const c = useColors();
  const { mine, saveEntry } = useStore();
  const [place, setPlace] = useState<Place>({ course: g.name, city: '', state: '', lat: null, lon: null });
  const [keepName, setKeepName] = useState(true);
  const placed = place.lat != null && place.lon != null;
  const renamed = placed && !place.town && norm(place.course) !== norm(g.name);
  const save = () => {
    if (!placed) return;
    const name = renamed && !keepName ? place.course : g.name;
    for (const r of g.rounds) {
      saveEntry(clean({ ...r, course: name, city: place.city || r.city, state: place.state || r.state, lat: place.lat, lon: place.lon }));
    }
    onDone(g.rounds.length);
  };
  return (
    <View style={{ gap: 10 }}>
      <CourseField value={place} onChange={setPlace} mine={mine} startOpen />
      {renamed ? (
        <View style={{ gap: 6 }}>
          <T kind="bold">Call it</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Chip label={g.name} selected={keepName} onPress={() => setKeepName(true)} />
            <Chip label={place.course} selected={!keepName} onPress={() => setKeepName(false)} />
          </View>
        </View>
      ) : null}
      <Button kind="main" title={`Save for ${g.rounds.length} round${g.rounds.length === 1 ? '' : 's'}`} disabled={!placed} onPress={save} />
      {!placed ? <T kind="soft" style={{ color: c.soft }}>Pick the course from the list, or “My course isn’t listed” and its town.</T> : null}
    </View>
  );
}

export default function Places() {
  const c = useColors();
  const { mine } = useStore();
  const groups = useMemo(() => noSpotGroups(mine), [mine]);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const close = () => (router.canGoBack() ? router.back() : router.replace('/mylog'));
  const yrs = (g: Group) => (g.first.slice(0, 4) === g.last.slice(0, 4) ? g.first.slice(0, 4) : `${g.first.slice(0, 4)}–${g.last.slice(0, 4)}`);

  return (
    <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ paddingHorizontal: 12, paddingVertical: 6 }}>
        <Button kind="link" title="Close" onPress={close} />
      </View>
      <Rule />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 20, gap: 14, maxWidth: 640, width: '100%', alignSelf: 'center', paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
          <View style={{ gap: 4 }}>
            <T kind="title">Put rounds on the map</T>
            <T kind="soft">These courses were logged before every course had a spot on the map. Find each one once and all its rounds get fixed.</T>
          </View>
          {msg ? <T style={{ color: c.green }}>{msg}</T> : null}
          {!groups.length ? (
            <Card style={{ gap: 4 }}>
              <T kind="bold">All set</T>
              <T kind="soft">Every round has a spot on the map.</T>
            </Card>
          ) : groups.map((g) => (
            <Card key={g.key} style={{ gap: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <T kind="bold">{g.name}{g.state ? `, ${g.state}` : ''}</T>
                  <T kind="soft">{g.rounds.length} round{g.rounds.length === 1 ? '' : 's'} · {yrs(g)}</T>
                </View>
                {openKey !== g.key ? <Button small title="Find it" onPress={() => { setOpenKey(g.key); setMsg(''); }} /> : null}
              </View>
              {openKey === g.key ? (
                <Fixer g={g} onDone={(n) => { setOpenKey(null); setMsg(`${g.name}: ${n} round${n === 1 ? '' : 's'} put on the map.`); }} />
              ) : null}
            </Card>
          ))}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
