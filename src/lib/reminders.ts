import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { cleanReminders, message, type Reminder, type Reminders } from './reminderPlan';

export const REMINDERS_WORK = true;
const KEY = 'golflog.reminders';

// Show reminders even if the app happens to be open.
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

export async function loadReminders(): Promise<Reminders> {
  try { return cleanReminders(JSON.parse((await AsyncStorage.getItem(KEY)) || 'null')); } catch { return cleanReminders(null); }
}

function trigger(r: Reminder): Notifications.NotificationTriggerInput {
  const T = Notifications.SchedulableTriggerInputTypes;
  if (r.every === 'daily') return { type: T.DAILY, hour: r.hour, minute: r.minute };
  if (r.every === 'weekly') return { type: T.WEEKLY, weekday: r.weekday, hour: r.hour, minute: r.minute };
  return { type: T.MONTHLY, day: r.day, hour: r.hour, minute: r.minute };
}

/**
 * Saves the reminders and sets them up on this phone.
 * Returns 'denied' if notifications are turned off for the app in iPhone Settings.
 */
export async function saveReminders(next: Reminders): Promise<'ok' | 'denied'> {
  await AsyncStorage.setItem(KEY, JSON.stringify(next));
  await Notifications.cancelAllScheduledNotificationsAsync();
  const on = (['golf', 'life'] as const).filter((k) => next[k].every !== 'off');
  if (!on.length) return 'ok';
  let perm = await Notifications.getPermissionsAsync();
  if (!perm.granted && perm.canAskAgain) perm = await Notifications.requestPermissionsAsync();
  if (!perm.granted) return 'denied';
  for (const k of on) {
    const m = message(k, next[k].every);
    await Notifications.scheduleNotificationAsync({
      content: { title: m.title, body: m.body, data: { url: m.url } },
      trigger: trigger(next[k]),
    });
  }
  return 'ok';
}

/** Tapping a reminder opens the right form. Mount once, near the top of the app. */
export function useReminderTaps(enabled: boolean) {
  const last = Notifications.useLastNotificationResponse();
  useEffect(() => {
    const url = last?.notification.request.content.data?.url;
    if (!enabled || typeof url !== 'string' || !['/round', '/event'].includes(url)) return;
    router.push(url as '/round' | '/event');
    Notifications.clearLastNotificationResponse(); // so it doesn't open again next time
  }, [last, enabled]);
}
