import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Switch, TextInput, View } from 'react-native';
import { Button, Chip, Field, Rule, T } from '@/components/ui';
import { useStore } from '@/lib/store';
import { fonts, useColors } from '@/lib/theme';

export function FormHeader({ title, onSave }: { title: string; onSave: () => void }) {
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 6 }}>
        <Button kind="link" title="Cancel" onPress={() => router.back()} />
        <T kind="bold">{title}</T>
        <Button kind="link" title="Save" onPress={onSave} />
      </View>
      <Rule />
    </>
  );
}

/** Who was there: chips, plus one-tap names from friends and past entries. */
export function PeopleField({ label, value, onChange, pendingRef }: {
  label: string; value: string[]; onChange: (v: string[]) => void; pendingRef?: { current: string };
}) {
  const { friends, mine } = useStore();
  const [text, setText] = useState('');
  const known = useMemo(() => {
    const names = [...friends.filter((f) => f.status === 'accepted').map((f) => f.name), ...mine.flatMap((r) => r.played_with || [])];
    return [...new Set(names)].filter((n) => !value.some((w) => w.toLowerCase() === n.toLowerCase())).sort((a, b) => a.localeCompare(b)).slice(0, 18);
  }, [friends, mine, value]);
  const add = (raw: string) => {
    const n = raw.trim().replace(/\s+/g, ' ');
    if (n && !value.some((w) => w.toLowerCase() === n.toLowerCase())) onChange([...value, n]);
    setText(''); if (pendingRef) pendingRef.current = '';
  };
  return (
    <View>
      <Field label={label} value={text} onChangeText={(v) => { setText(v); if (pendingRef) pendingRef.current = v; }} onSubmitEditing={() => add(text)}
        placeholder="Type a name and tap return" returnKeyType="done" blurOnSubmit={false} autoCapitalize="words" />
      {value.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
          {value.map((n) => <Chip key={n} label={n} onRemove={() => onChange(value.filter((w) => w !== n))} />)}
        </View>
      ) : null}
      {known.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
          {known.map((n) => <Chip key={n} label={n} dashed onPress={() => add(n)} />)}
        </View>
      ) : null}
    </View>
  );
}

export function NoteField({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  const c = useColors();
  return (
    <View>
      <T kind="bold" style={{ fontSize: 15, marginBottom: 4 }}>Note</T>
      <TextInput
        value={value} onChangeText={onChange} multiline maxLength={4000}
        placeholder={placeholder} placeholderTextColor={c.soft} accessibilityLabel="Note"
        style={{ minHeight: 110, borderWidth: 1, borderColor: c.rule, borderRadius: 10, backgroundColor: c.field, padding: 12, fontSize: 17, fontFamily: fonts.body, color: c.ink, textAlignVertical: 'top' }}
      />
    </View>
  );
}

/** "Share with friends" on or off for this one entry. */
export function ShareSwitch({ shared, onChange }: { shared: boolean; onChange: (v: boolean) => void }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
      <View style={{ flex: 1 }}>
        <T kind="bold">Share with friends</T>
        <T kind="soft">{shared ? 'Friends you’ve accepted can see this.' : 'Only you can see this.'}</T>
      </View>
      <Switch value={shared} onValueChange={onChange} trackColor={{ true: c.green, false: c.rule }} thumbColor="#FFFFFF" accessibilityLabel="Share with friends" />
    </View>
  );
}
