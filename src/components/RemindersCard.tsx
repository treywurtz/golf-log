import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Chip, T } from '@/components/ui';
import { LABELS } from '@/lib/labels';
import { DAYS, describe, TIMES, WEEKDAYS, type Every, type Reminder, type Reminders } from '@/lib/reminderPlan';
import { loadReminders, REMINDERS_WORK, saveReminders } from '@/lib/reminders';
import { useStore } from '@/lib/store';
import { useColors } from '@/lib/theme';

const EVERY: { k: Every; l: string }[] = [{ k: 'off', l: 'Off' }, { k: 'daily', l: 'Daily' }, { k: 'weekly', l: 'Weekly' }, { k: 'monthly', l: 'Monthly' }];

/** Reminders to log things: one for golf, one for life events. They live on this phone. */
export function RemindersCard() {
  const c = useColors();
  const { lifeEvents } = useStore();
  const [rem, setRem] = useState<Reminders | null>(null);
  const [msg, setMsg] = useState('');

  useEffect(() => { loadReminders().then(setRem); }, []);

  // The website can't schedule reminders (only an installed iPhone app can), so it doesn't show them.
  if (!REMINDERS_WORK) return null;
  if (!rem) return null;

  const change = async (kind: keyof Reminders, patch: Partial<Reminder>) => {
    const next = { ...rem, [kind]: { ...rem[kind], ...patch } };
    if (!lifeEvents) next.life = { ...next.life, every: 'off' };
    setRem(next);
    try {
      const res = await saveReminders(next);
      setMsg(res === 'denied' ? 'Notifications are off for this app. Turn them on in iPhone Settings → Notifications.' : '');
    } catch { setMsg('Couldn’t set the reminder. Try again.'); }
  };

  const row = (kind: keyof Reminders, label: string) => {
    const r = rem[kind];
    return (
      <View style={{ gap: 8, paddingVertical: 10 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
          <T kind="bold">{label}</T>
          <T kind="soft">{describe(r)}</T>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {EVERY.map((e) => <Chip key={e.k} label={e.l} selected={r.every === e.k} onPress={() => change(kind, { every: e.k })} />)}
        </View>
        {r.every === 'weekly' ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {WEEKDAYS.map((d, i) => <Chip key={d} label={d} selected={r.weekday === i + 1} onPress={() => change(kind, { weekday: i + 1 })} />)}
          </View>
        ) : null}
        {r.every === 'monthly' ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {DAYS.map((d) => <Chip key={d} label={`${d}${d === 1 ? 'st' : 'th'}`} selected={r.day === d} onPress={() => change(kind, { day: d })} />)}
          </View>
        ) : null}
        {r.every !== 'off' ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {TIMES.map((t) => <Chip key={t.h} label={t.l} selected={r.hour === t.h && r.minute === 0} onPress={() => change(kind, { hour: t.h, minute: 0 })} />)}
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <View style={{ marginTop: 34, gap: 4 }}>
      <T kind="h2">Reminders</T>
      <T kind="soft">A nudge on this phone to log things. Tap it to go straight to the form.</T>
      {row('golf', LABELS.golfPlural)}
      {lifeEvents ? <View style={{ height: 1, backgroundColor: c.rule }} /> : null}
      {lifeEvents ? row('life', LABELS.lifePlural) : null}
      {msg ? <T style={{ color: c.red }}>{msg}</T> : null}
    </View>
  );
}
