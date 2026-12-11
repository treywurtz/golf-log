// Saving the poll's timing on the phone, and answers in Supabase.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { todayStr } from './format';
import { answered, clean, due, snooze, visit, type PollState } from './pollPlan';
import { supabase } from './supabase';

export type Vote = { life: boolean; sports: string[]; other: string; just_golf: boolean; updated_at?: string };
export type Summary = { people: number; life: number; just_golf: number; sports: Record<string, number>; other: string[] };

const key = (uid: string) => `golflog.poll.${uid}`;

async function load(uid: string): Promise<PollState> {
  try { return clean(JSON.parse((await AsyncStorage.getItem(key(uid))) || 'null')); } catch { return clean(null); }
}
const save = (uid: string, s: PollState) => AsyncStorage.setItem(key(uid), JSON.stringify(s)).catch(() => {});

export async function myVote(): Promise<Vote | null> {
  const { data, error } = await supabase.from('interest_votes').select('life, sports, other, just_golf, updated_at').maybeSingle();
  return error || !data ? null : ({ ...data, other: data.other || '' } as Vote);
}

/** Counts today's visit and says whether to ask. */
export async function checkPoll(uid: string): Promise<{ ask: boolean; previous: Vote | null }> {
  const today = todayStr();
  const s = visit(await load(uid), today);
  await save(uid, s);
  if (!due(s, today)) return { ask: false, previous: null };
  const previous = await myVote(); // answered on another device?
  const ask = due(s, today, previous?.updated_at?.slice(0, 10));
  return { ask, previous };
}

export async function notNow(uid: string) {
  await save(uid, snooze(await load(uid), todayStr()));
}

export async function sendVote(uid: string, v: Vote) {
  const row = { user_id: uid, life: v.life, sports: v.sports.slice(0, 12), other: v.other.trim().slice(0, 60) || null, just_golf: v.just_golf, updated_at: new Date().toISOString() };
  const { error } = await supabase.from('interest_votes').upsert(row, { onConflict: 'user_id' });
  if (error) throw new Error('Couldn’t send that. Check your signal and try again.');
  await save(uid, answered(await load(uid), todayStr()));
}

export async function pollSummary(): Promise<Summary | null> {
  const { data, error } = await supabase.rpc('interest_summary');
  return error ? null : (data as Summary);
}
