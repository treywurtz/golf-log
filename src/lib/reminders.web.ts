// The website can't send reminders; the iPhone app does.
import { cleanReminders, type Reminders } from './reminderPlan';

export const REMINDERS_WORK = false;
export async function loadReminders(): Promise<Reminders> { return cleanReminders(null); }
export async function saveReminders(_: Reminders): Promise<'ok' | 'denied'> { return 'ok'; }
export function useReminderTaps(_: boolean) {}
