import { ReactNode } from 'react';
import {
  ActivityIndicator, Alert, Platform, Pressable, Switch, StyleProp, StyleSheet, Text, TextInput, TextInputProps, TextStyle, View, ViewStyle,
} from 'react-native';
import { fonts, useColors } from '@/lib/theme';

export function T({ children, style, kind = 'body', numberOfLines, accessibilityLabel }: {
  children: ReactNode; style?: StyleProp<TextStyle>; kind?: 'body' | 'bold' | 'title' | 'h2' | 'soft' | 'note' | 'small'; numberOfLines?: number; accessibilityLabel?: string;
}) {
  const c = useColors();
  const base: TextStyle = {
    body: { fontFamily: fonts.body, fontSize: 17, lineHeight: 24, color: c.ink },
    bold: { fontFamily: fonts.bodyBold, fontSize: 17, lineHeight: 24, color: c.ink },
    title: { fontFamily: fonts.title, fontSize: 34, lineHeight: 38, color: c.ink },
    h2: { fontFamily: fonts.title, fontSize: 22, lineHeight: 27, color: c.ink },
    soft: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: c.soft },
    note: { fontFamily: fonts.note, fontSize: 17, lineHeight: 24, color: c.ink },
    small: { fontFamily: fonts.bodyBold, fontSize: 13, lineHeight: 17, color: c.soft },
  }[kind];
  return <Text style={[base, style]} numberOfLines={numberOfLines} accessibilityLabel={accessibilityLabel}>{children}</Text>;
}

export function Button({ title, onPress, kind = 'plain', disabled, busy, style, small, color }: {
  title: string; onPress: () => void; kind?: 'main' | 'plain' | 'danger' | 'link'; disabled?: boolean; busy?: boolean; style?: StyleProp<ViewStyle>; small?: boolean; color?: string;
}) {
  const c = useColors();
  const bg = kind === 'main' ? c.green : kind === 'danger' ? c.red : kind === 'link' ? 'transparent' : c.page;
  const fg = color ?? (kind === 'main' ? c.onGreen : kind === 'danger' ? '#fff' : kind === 'link' ? c.green : c.ink);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || busy}
      style={({ pressed }) => [
        {
          minHeight: small ? 38 : 48, paddingHorizontal: kind === 'link' ? 4 : small ? 12 : 18, borderRadius: 10,
          backgroundColor: bg, borderWidth: kind === 'plain' ? 1 : 0, borderColor: c.rule,
          alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.5 : pressed ? 0.75 : 1,
        },
        style,
      ]}
    >
      {busy ? <ActivityIndicator color={fg} /> : (
        <Text style={{ color: fg, fontFamily: fonts.bodyBold, fontSize: small ? 15 : 17, textDecorationLine: kind === 'link' ? 'underline' : 'none' }}>{title}</Text>
      )}
    </Pressable>
  );
}

export function Field(props: TextInputProps & { label?: string; style?: StyleProp<TextStyle>; wrapStyle?: StyleProp<ViewStyle> }) {
  const c = useColors();
  const { label, style, wrapStyle, ...rest } = props;
  return (
    <View style={wrapStyle}>
      {label ? <T kind="bold" style={{ fontSize: 15, marginBottom: 4 }}>{label}</T> : null}
      <TextInput
        placeholderTextColor={c.soft}
        accessibilityLabel={label}
        {...rest}
        style={[{
          minHeight: 48, borderWidth: 1, borderColor: c.rule, borderRadius: 10, backgroundColor: c.field,
          paddingHorizontal: 12, paddingVertical: 10, fontSize: 17, fontFamily: fonts.body, color: c.ink,
        }, style]}
      />
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  return (
    <View style={[{
      backgroundColor: c.page, borderRadius: 14, borderWidth: 1, borderColor: c.rule, padding: 16,
      shadowColor: '#3c2814', shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: 6 },
    }, style]}>{children}</View>
  );
}

export function Chip({ label, onPress, selected, dashed, onRemove }: {
  label: string; onPress?: () => void; selected?: boolean; dashed?: boolean; onRemove?: () => void;
}) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress ?? onRemove}
      accessibilityRole="button"
      accessibilityLabel={onRemove ? `Remove ${label}` : dashed ? `Add ${label}` : label}
      accessibilityState={selected === undefined ? undefined : { selected }}
      style={{
        flexDirection: 'row', alignItems: 'center', minHeight: 38, paddingHorizontal: 14, borderRadius: 999,
        backgroundColor: selected ? c.ink : dashed ? 'transparent' : c.chip,
        borderWidth: dashed || !selected ? 1 : 0, borderStyle: dashed ? 'dashed' : 'solid', borderColor: dashed ? c.rule : c.chip,
      }}
    >
      <Text style={{ fontFamily: fonts.body, fontSize: 15, color: selected ? c.bg : c.ink }}>{dashed ? `+ ${label}` : label}</Text>
      {onRemove ? <Text style={{ marginLeft: 8, fontSize: 18, color: c.soft }}>×</Text> : null}
    </Pressable>
  );
}

/** An on/off switch in the app's colours. (On the website the "on" knob needs its own colour.) */
export function Toggle({ value, onValueChange, label }: { value: boolean; onValueChange: (v: boolean) => void; label: string }) {
  const c = useColors();
  return (
    <Switch value={value} onValueChange={onValueChange} trackColor={{ true: c.green, false: c.rule }} thumbColor="#FFFFFF"
      accessibilityLabel={label} {...(Platform.OS === 'web' ? ({ activeThumbColor: '#FFFFFF' } as object) : {})} />
  );
}

export function Rule() {
  const c = useColors();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.rule }} />;
}

/** A yes/no question. Uses the system alert on the phone. */
export function confirm(title: string, message: string, yes: string, onYes: () => void, destructive = true) {
  if (Platform.OS === 'web') {
    if (globalThis.confirm?.(`${title}\n\n${message}`)) onYes();
    return;
  }
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: yes, style: destructive ? 'destructive' : 'default', onPress: onYes },
  ]);
}

export function notify(title: string, message?: string) {
  if (Platform.OS === 'web') { console.log(title, message ?? ''); return; }
  Alert.alert(title, message);
}
