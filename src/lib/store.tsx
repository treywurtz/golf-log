import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session } from '@supabase/supabase-js';
import { randomUUID } from 'expo-crypto';
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { isOffline, supabase } from './supabase';
import { clean, Friend, Op, Profile, Round } from './types';

type AddFriendResult = 'sent' | 'accepted' | 'pending' | 'already' | 'self' | 'not_found';

type Store = {
  ready: boolean;
  session: Session | null;
  profile: Profile | null;
  mine: Round[];
  feed: Round[];
  friends: Friend[];
  pending: number; // changes waiting to sync
  syncText: string;
  feedError: string;
  newId: () => string;
  saveRound: (r: Round) => void;
  deleteRound: (id: string) => void;
  refreshMine: () => Promise<void>;
  refreshFeed: () => Promise<void>;
  refreshFriends: () => Promise<void>;
  addFriend: (code: string) => Promise<AddFriendResult>;
  respondFriend: (id: string, accept: boolean) => Promise<void>;
  removeFriend: (id: string) => Promise<void>;
  rename: (name: string) => Promise<void>;
  deleteAccount: () => Promise<void>;
  signOut: () => Promise<void>;
};

const Ctx = createContext<Store | null>(null);
export const useStore = () => {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore outside StoreProvider');
  return s;
};

const read = async <T,>(k: string, d: T): Promise<T> => {
  try { const v = await AsyncStorage.getItem(k); return v ? (JSON.parse(v) as T) : d; } catch { return d; }
};
const write = (k: string, v: unknown) => { AsyncStorage.setItem(k, JSON.stringify(v)).catch(() => {}); };

/** Turn any thrown value into an Error with a readable message. */
const asError = (e: unknown) => (e instanceof Error ? e : new Error(String((e as { message?: string })?.message ?? e)));

export function StoreProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [mine, setMine] = useState<Round[]>([]);
  const [feed, setFeed] = useState<Round[]>([]);
  const [friends, setFriends] = useState<Friend[]>([]);
  const [pending, setPending] = useState(0);
  const [syncText, setSyncText] = useState('');
  const [feedError, setFeedError] = useState('');

  const uid = session?.user.id ?? null;
  const outbox = useRef<Op[]>([]);
  const mineRef = useRef<Round[]>([]);
  const flushing = useRef(false);
  const keys = useMemo(() => (uid ? {
    mine: `golflog.mine.${uid}`, outbox: `golflog.outbox.${uid}`, friends: `golflog.friends.${uid}`,
    profile: `golflog.profile.${uid}`, feed: `golflog.feed.${uid}`,
  } : null), [uid]);

  const setMineBoth = useCallback((rows: Round[]) => {
    mineRef.current = rows; setMine(rows); if (keys) write(keys.mine, rows);
  }, [keys]);
  const setOutbox = useCallback((ops: Op[]) => {
    outbox.current = ops; setPending(ops.length); if (keys) write(keys.outbox, ops);
  }, [keys]);

  /* ---------- sign-in state ---------- */
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); });
    const { data } = supabase.auth.onAuthStateChange((_ev, s) => {
      if (!s) { // signed out: forget the last person's data on screen
        mineRef.current = []; outbox.current = [];
        setMine([]); setFeed([]); setFriends([]); setProfile(null); setPending(0); setSyncText('');
      }
      setSession(s);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  /* ---------- syncing my rounds ---------- */
  const flush = useCallback(async () => {
    if (flushing.current || !uid) return;
    flushing.current = true;
    while (outbox.current.length) {
      const op = outbox.current[0];
      try {
        const res = op.t === 'up'
          ? await supabase.from('rounds').upsert({ ...op.row, user_id: uid })
          : await supabase.from('rounds').delete().eq('id', op.id);
        if (res.error) throw res.error;
        setOutbox(outbox.current.slice(1));
      } catch (e) {
        if (isOffline(e)) break;
        setOutbox(outbox.current.slice(1)); // the server refused it; don't retry forever
        setSyncText('One change couldn’t be saved: ' + asError(e).message);
      }
    }
    flushing.current = false;
    const n = outbox.current.length;
    if (n) setSyncText(`No signal. ${n} change${n === 1 ? '' : 's'} will sync when you’re back online.`);
    else setSyncText((t) => (t.startsWith('One change') ? t : ''));
  }, [uid, setOutbox]);

  const applyOps = (rows: Round[]) => {
    let list = [...rows];
    for (const op of outbox.current) {
      if (op.t === 'up') {
        const i = list.findIndex((r) => r.id === op.row.id);
        if (i >= 0) list[i] = op.row; else list.push(op.row);
      } else list = list.filter((r) => r.id !== op.id);
    }
    return list;
  };

  const refreshMine = useCallback(async () => {
    if (!uid) return;
    try {
      const { data, error } = await supabase.from('rounds').select('*').eq('user_id', uid).order('date', { ascending: false });
      if (error) throw error;
      setMineBoth(applyOps((data || []).map((r) => clean(r as Round))));
      await flush();
    } catch (e) {
      setSyncText(isOffline(e) ? 'No signal. Showing rounds saved on this phone.' : 'Couldn’t load your rounds: ' + asError(e).message);
    }
  }, [uid, flush, setMineBoth]);

  const saveRound = useCallback((row: Round) => {
    const list = [...mineRef.current];
    const i = list.findIndex((r) => r.id === row.id);
    if (i >= 0) list[i] = row; else list.push(row);
    setMineBoth(list);
    setOutbox([...outbox.current, { t: 'up', row }]);
    flush();
  }, [flush, setMineBoth, setOutbox]);

  const deleteRound = useCallback((id: string) => {
    setMineBoth(mineRef.current.filter((r) => r.id !== id));
    setOutbox([...outbox.current.filter((o) => !(o.t === 'up' && o.row.id === id)), { t: 'del', id }]);
    flush();
  }, [flush, setMineBoth, setOutbox]);

  /* ---------- friends ---------- */
  const refreshFriends = useCallback(async () => {
    if (!uid || !keys) return;
    try {
      const { data, error } = await supabase.rpc('list_friends');
      if (error) throw error;
      setFriends((data || []) as Friend[]); write(keys.friends, data || []);
    } catch { /* keep the saved list while offline */ }
  }, [uid, keys]);

  const refreshFeed = useCallback(async () => {
    if (!uid || !keys) return;
    try {
      const { data, error } = await supabase.from('rounds').select('*').neq('user_id', uid)
        .order('date', { ascending: false }).order('created_at', { ascending: false }).limit(300);
      if (error) throw error;
      setFeed((data || []) as Round[]); write(keys.feed, data || []); setFeedError('');
    } catch (e) {
      setFeedError(isOffline(e) ? 'No signal. Showing the last rounds you loaded.' : asError(e).message);
    }
  }, [uid, keys]);

  const refreshProfile = useCallback(async () => {
    if (!uid || !keys) return;
    try {
      const { data, error } = await supabase.from('profiles').select('name,code').eq('id', uid).maybeSingle();
      if (error) throw error;
      if (data) { setProfile(data as Profile); write(keys.profile, data); }
    } catch { /* keep the saved copy */ }
  }, [uid, keys]);

  const rpc = async <T,>(name: string, args: Record<string, unknown>): Promise<T> => {
    const { data, error } = await supabase.rpc(name, args);
    if (error) throw asError(error);
    return data as T;
  };

  const addFriend = useCallback(async (code: string) => {
    const r = await rpc<AddFriendResult>('add_friend', { friend_code: code });
    if (r === 'sent' || r === 'accepted') { await refreshFriends(); if (r === 'accepted') refreshFeed(); }
    return r;
  }, [refreshFriends, refreshFeed]);

  const respondFriend = useCallback(async (id: string, accept: boolean) => {
    await rpc('respond_friend', { other: id, accept });
    await refreshFriends();
    if (accept) refreshFeed();
  }, [refreshFriends, refreshFeed]);

  const removeFriend = useCallback(async (id: string) => {
    await rpc('remove_friend', { other: id });
    setFeed((f) => f.filter((r) => r.user_id !== id));
    await refreshFriends();
  }, [refreshFriends]);

  const rename = useCallback(async (name: string) => {
    if (!uid || !keys) return;
    const { error } = await supabase.from('profiles').update({ name }).eq('id', uid);
    if (error) throw asError(error);
    setProfile((p) => { const next = { code: p?.code || '', name }; write(keys.profile, next); return next; });
  }, [uid, keys]);

  const signOut = useCallback(async () => { await supabase.auth.signOut(); }, []);

  const deleteAccount = useCallback(async () => {
    await rpc('delete_my_account', {});
    if (keys) await AsyncStorage.multiRemove(Object.values(keys)).catch(() => {});
    await supabase.auth.signOut();
  }, [keys]);

  /* ---------- on sign-in: show what's saved on the phone, then refresh ---------- */
  useEffect(() => {
    if (!uid || !keys) return;
    let live = true;
    (async () => {
      const [m, o, f, p, fd] = await Promise.all([
        read<Round[]>(keys.mine, []), read<Op[]>(keys.outbox, []), read<Friend[]>(keys.friends, []),
        read<Profile | null>(keys.profile, null), read<Round[]>(keys.feed, []),
      ]);
      if (!live) return;
      mineRef.current = m; setMine(m); outbox.current = o; setPending(o.length);
      setFriends(f); setFeed(fd);
      setProfile(p || { name: String(session?.user.user_metadata?.name || ''), code: '' });
      refreshMine(); refreshProfile(); refreshFriends(); refreshFeed();
    })();
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid]);

  /* ---------- coming back to the app, and retrying while changes wait ---------- */
  useEffect(() => {
    if (!uid) return;
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') { flush(); refreshFriends(); refreshFeed(); if (!profile?.code) refreshProfile(); }
    });
    const timer = setInterval(() => { if (outbox.current.length) flush(); }, 30000);
    return () => { sub.remove(); clearInterval(timer); };
  }, [uid, flush, refreshFriends, refreshFeed, refreshProfile, profile?.code]);

  const value: Store = {
    ready, session, profile, mine, feed, friends, pending, syncText, feedError,
    newId: randomUUID,
    saveRound, deleteRound, refreshMine, refreshFeed, refreshFriends,
    addFriend, respondFriend, removeFriend, rename, deleteAccount, signOut,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
