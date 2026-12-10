import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Platform, Pressable, View } from 'react-native';
import { Field, T } from '@/components/ui';
import { fmtLongDate, parseDay, todayStr } from '@/lib/format';
import { useColors } from '@/lib/theme';

export function DateField({ value, onChange, allowFuture }: { value: string; onChange: (v: string) => void; allowFuture?: boolean }) {
  const max = allowFuture ? undefined : new Date();
  const c = useColors();
  if (Platform.OS === 'web') {
    return <Field label="Date" value={value} onChangeText={onChange} placeholder="YYYY-MM-DD" />;
  }
  if (Platform.OS === 'android') {
    return (
      <View>
        <T kind="bold" style={{ fontSize: 15, marginBottom: 4 }}>Date</T>
        <Pressable
          accessibilityRole="button"
          onPress={() => DateTimePickerAndroid.open({ value: parseDay(value), mode: 'date', maximumDate: max, onValueChange: (_e, d) => onChange(todayStr(d)) })}
          style={{ minHeight: 48, borderWidth: 1, borderColor: c.rule, borderRadius: 10, backgroundColor: c.field, paddingHorizontal: 12, justifyContent: 'center' }}
        >
          <T>{fmtLongDate(value)}</T>
        </Pressable>
      </View>
    );
  }
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48 }}>
      <T kind="bold" style={{ fontSize: 15 }}>Date</T>
      <DateTimePicker
        value={parseDay(value)}
        mode="date"
        display="compact"
        maximumDate={max}
        accentColor={c.green}
        onValueChange={(_e, d) => onChange(todayStr(d))}
      />
    </View>
  );
}
