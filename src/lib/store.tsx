import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session } from '@supabase/supabase-js';
import { randomUUID } from 'expo-crypto';
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { BUCKET, forgetLocal, removeFiles, uploadFiles } from './photos';
import { isOffline, supabase } from './supabase';
import { clean, Entry, Friend, Kind, Op, Photo, Profile } from './types';

type AddFriendResult = 'sent' | 'accepted' | 'pending' | 'already' | 'self' | 'not_found';

type Store = {
  ready: boolean;
  session: Session | null;
  profile: Profile | null;
  mine: Entry[];
  feed: Entry[];
  photos: Photo[];          // mine and friends' shared ones, in order
  urls: Record<string, string>;
  friends: Friend[];
  pending: number;          // changes waiting to sync
  syncText: string;
  feedError: string;
  adsEnabled: boolean;      // the app-wide switch (starts off)
  isOwner: boolean;         // can flip that switch
  showAds: boolean;         // ads on, and this person isn't a Supporter
  setAdsEnabled: (on: boolean) => Promise<void>;
  aiDesigns: boolean;       // "describe your own look" switch (starts off)
  printOrders: boolean;     // ordering printed posters (starts off)
  lifeEvents: boolean;      // life events shown (starts off: golf only)
  posters: boolean;         // Posters & books shown to everyone (starts off)
  canPrint: boolean;        // this person sees Posters & books (switch on, or an owner)
  setPosters: (on: boolean) => Promise<void>;
  setLifeEvents: (on: boolean) => Promise<void>;
  setPrintOrders: (on: boolean) => Promise<void>;
  setAiDesigns: (on: boolean) => Promise<void>;
  markSupporter: () => Promise<void>;
  refreshSettings: () => Promise<void>;
  newId: () => string;
  photosOf: (entryId: string) => Photo[];
  requestUrls: (paths: string[]) => void;
  saveEntry: (e: Entry, addPhotos?: Photo[], removePhotos?: Photo[]) => void;
  deleteEntry: (id: string) => void;
  refreshMine: () => Promise<void>;
  refreshFeed: () => Promise<void>;
  refreshFriends: () => Promise<void>;
  addFriend: (code: string) => Promise<AddFriendResult>;
  respondFriend: (id: string, accept: boolean) => Promise<void>;
  removeFriend: (id: string) => Promise<void>;
  rename: (name: string) => Promise<void>;
  setShareDefault: (kind: Kind, share: boolean) => Promise<void>;
  changeAll: (kind: Kind, share: boolean) => Promise<number>;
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
const asError = (e: unknown) => (e instanceof Error ? e : new Error(String((e as { message?: string })?.message ?? e)));
const filesOf = (ps: Photo[]) => ps.flatMap((p) => [p.path, p.thumb_path]);
const byPos = (a: Photo, b: Photo) => a.position - b.position;
const DEFAULT_PROFILE: Profile = { name: '', code: '', share_golf: true, share_life: false, supporter: false };

export function StoreProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [mine, setMine] = useState<Entry[]>([]);
  const [feed, setFeed] = useState<Entry[]>([]);
  const [photos, setPhotosState] = useState<Photo[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [friends, setFriends] = useState<Friend[]>([]);
  const [pending, setPending] = useState(0);
  const [syncText, setSyncText] = useState('');
  const [feedError, setFeedError] = useState('');
  const [adsEnabled, setAdsOn] = useState(false);
  const [aiDesigns, setAiOn] = useState(false);
  const [printOrders, setPrintOn] = useState(false);
  const [lifeEvents, setLifeOn] = useState(false);
  const [posters, setPostersOn] = useState(false);
  // Remember the switch on the phone, so the app looks right when it opens with no signal.
  useEffect(() => { AsyncStorage.getItem('golflog.lifeEvents').then((v) => { if (v === '1') setLifeOn(true); }).catch(() => {}); }, []);
  const [isOwner, setIsOwner] = useState(false);

  const uid = session?.user.id ?? null;
  const outbox = useRef<Op[]>([]);
  const mineRef = useRef<Entry[]>([]);
  const photosRef = useRef<Photo[]>([]);
  const flushing = useRef(false);
  const wantUrls = useRef(new Set<string>());
  const haveUrls = useRef(new Set<string>());
  const urlTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const keys = useMemo(() => (uid ? {
    mine: `golflog.mine.${uid}`, outbox: `golflog.outbox.${uid}`, friends: `golflog.friends.${uid}`,
    profile: `golflog.profile.${uid}`, feed: `golflog.feed.${uid}`, photos: `golflog.photos.${uid}`,
  } : null), [uid]);

  const setMineBoth = useCallback((rows: Entry[]) => {
    mineRef.current = rows; setMine(rows); if (keys) write(keys.mine, rows);
  }, [keys]);
  const setPhotos = useCallback((ps: Photo[]) => {
    photosRef.current = ps; setPhotosState(ps); if (keys) write(keys.photos, ps);
  }, [keys]);
  const setOutbox = useCallback((ops: Op[]) => {
    outbox.current = ops; setPending(ops.length); if (keys) write(keys.outbox, ops);
  }, [keys]);

  /* ---------- sign-in state ---------- */
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); });
    const { data } = supabase.auth.onAuthStateChange((_ev, s) => {
      if (!s) { // signed out: forget the last person's data on screen
        mineRef.current = []; outbox.current = []; photosRef.current = [];
        haveUrls.current.clear(); wantUrls.current.clear();
        setMine([]); setFeed([]); setFriends([]); setProfile(null); setPending(0); setSyncText('');
        setPhotosState([]); setUrls({}); setAdsOn(false); setIsOwner(false);
      }
      setSession(s);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  /* ---------- photo addresses (short-lived links, fetched in batches) ---------- */
  const requestUrls = useCallback((paths: string[]) => {
    let added = false;
    for (const p of paths) if (p && !haveUrls.current.has(p) && !wantUrls.current.has(p)) { wantUrls.current.add(p); added = true; }
    if (!added || urlTimer.current) return;
    urlTimer.current = setTimeout(async () => {
      urlTimer.current = null;
      const batch = [...wantUrls.current];
      wantUrls.current.clear();
      try {
        const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(batch, 60 * 60 * 24);
        if (error) throw error;
        const next: Record<string, string> = {};
        for (const d of data || []) if (d.signedUrl && d.path) { next[d.path] = d.signedUrl; haveUrls.current.add(d.path); }
        setUrls((u) => ({ ...u, ...next }));
      } catch { /* offline: try again next time they're asked for */ }
    }, 60);
  }, []);

  /* ---------- syncing ---------- */
  const flush = useCallback(async () => {
    if (flushing.current || !uid) return;
    flushing.current = true;
    while (outbox.current.length) {
      const op = outbox.current[0];
      try {
        if (op.t === 'up') {
          const { error } = await supabase.from('entries').upsert({ ...op.row, user_id: uid });
          if (error) throw error;
        } else if (op.t === 'del') {
          if (op.files.length) await removeFiles(op.files).catch((e) => { if (isOffline(e)) throw e; });
          const { error } = await supabase.from('entries').delete().eq('id', op.id);
          if (error) throw error;
        } else if (op.t === 'photo') {
          const p = op.photo;
          if (p.local && p.localThumb) {
            try { await uploadFiles(p.local, p.localThumb, p.path, p.thumb_path); }
            catch (e) {
              if (isOffline(e)) throw e;
              if (/load|read|not found|no such file/i.test(asError(e).message)) throw new Error('A photo on this phone went missing before it could upload.');
              throw e;
            }
          }
          const { local: _l, localThumb: _t, user_id: _u, ...row } = p;
          const { error } = await supabase.from('photos').upsert({ ...row, user_id: uid });
          if (error) throw error;
          forgetLocal(p.local, p.localThumb);
          setPhotos(photosRef.current.map((x) => (x.id === p.id ? { ...x, local: null, localThumb: null } : x)));
        } else {
          const { error } = await supabase.from('photos').delete().eq('id', op.id);
          if (error) throw error;
          await removeFiles(op.files).catch((e) => { if (isOffline(e)) throw e; });
        }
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
  }, [uid, setOutbox, setPhotos]);

  /** Lay changes still waiting to upload over what the server sent. */
  const applyOps = (rows: Entry[], ps: Photo[]) => {
    let list = [...rows], pl = [...ps];
    for (const op of outbox.current) {
      if (op.t === 'up') { const i = list.findIndex((r) => r.id === op.row.id); if (i >= 0) list[i] = op.row; else list.push(op.row); }
      else if (op.t === 'del') { list = list.filter((r) => r.id !== op.id); pl = pl.filter((p) => p.entry_id !== op.id); }
      else if (op.t === 'photo') { if (!pl.some((p) => p.id === op.photo.id)) pl.push(op.photo); }
      else pl = pl.filter((p) => p.id !== op.id);
    }
    return { list, pl };
  };

  const refreshMine = useCallback(async () => {
    if (!uid) return;
    try {
      const [er, pr] = await Promise.all([
        supabase.from('entries').select('*').eq('user_id', uid).order('date', { ascending: false }),
        supabase.from('photos').select('*').order('position', { ascending: true }).limit(5000),
      ]);
      if (er.error) throw er.error;
      if (pr.error) throw pr.error;
      // keep the on-phone copy of photos still uploading
      const localById = new Map(photosRef.current.filter((p) => p.local).map((p) => [p.id, p]));
      const server = (pr.data || []).map((p) => ({ ...(p as Photo), local: localById.get(p.id)?.local ?? null, localThumb: localById.get(p.id)?.localThumb ?? null }));
      const { list, pl } = applyOps((er.data || []).map((r) => clean(r as Entry)), server);
      setMineBoth(list);
      setPhotos(pl.sort(byPos));
      await flush();
    } catch (e) {
      setSyncText(isOffline(e) ? 'No signal. Showing what’s saved on this phone.' : 'Couldn’t load your log: ' + asError(e).message);
    }
  }, [uid, flush, setMineBoth, setPhotos]);

  const saveEntry = useCallback((row: Entry, addPhotos: Photo[] = [], removePhotos: Photo[] = []) => {
    const list = [...mineRef.current];
    const i = list.findIndex((r) => r.id === row.id);
    if (i >= 0) list[i] = row; else list.push(row);
    setMineBoth(list);
    const goneIds = new Set(removePhotos.map((p) => p.id));
    setPhotos([...photosRef.current.filter((p) => !goneIds.has(p.id)), ...addPhotos].sort(byPos));
    // a photo removed before it ever uploaded just drops its queued upload
    const queuedIds = new Set(outbox.current.filter((o) => o.t === 'photo').map((o) => (o as { photo: Photo }).photo.id));
    const ops: Op[] = [...outbox.current.filter((o) => !(o.t === 'photo' && goneIds.has(o.photo.id))), { t: 'up', row }];
    for (const p of addPhotos) ops.push({ t: 'photo', photo: p });
    for (const p of removePhotos) {
      if (queuedIds.has(p.id)) forgetLocal(p.local, p.localThumb);
      else ops.push({ t: 'photo-del', id: p.id, files: [p.path, p.thumb_path] });
    }
    setOutbox(ops);
    flush();
  }, [flush, setMineBoth, setPhotos, setOutbox]);

  const deleteEntry = useCallback((id: string) => {
    const its = photosRef.current.filter((p) => p.entry_id === id);
    setMineBoth(mineRef.current.filter((r) => r.id !== id));
    setPhotos(photosRef.current.filter((p) => p.entry_id !== id));
    const queued = new Set(outbox.current.filter((o) => o.t === 'photo' && o.photo.entry_id === id).map((o) => (o as { photo: Photo }).photo.id));
    its.filter((p) => queued.has(p.id)).forEach((p) => forgetLocal(p.local, p.localThumb));
    setOutbox([
      ...outbox.current.filter((o) => !((o.t === 'up' && o.row.id === id) || (o.t === 'photo' && o.photo.entry_id === id))),
      { t: 'del', id, files: filesOf(its.filter((p) => !queued.has(p.id))) },
    ]);
    flush();
  }, [flush, setMineBoth, setPhotos, setOutbox]);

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
      const [er, pr] = await Promise.all([
        supabase.from('entries').select('*').neq('user_id', uid)
          .order('date', { ascending: false }).order('created_at', { ascending: false }).limit(300),
        supabase.from('photos').select('*').neq('user_id', uid).order('position', { ascending: true }).limit(3000),
      ]);
      if (er.error) throw er.error;
      if (pr.error) throw pr.error;
      setFeed((er.data || []) as Entry[]); write(keys.feed, er.data || []);
      const theirs = (pr.data || []) as Photo[];
      setPhotos([...photosRef.current.filter((p) => p.user_id === uid || !p.user_id || mineRef.current.some((m) => m.id === p.entry_id)), ...theirs].sort(byPos));
      setFeedError('');
    } catch (e) {
      setFeedError(isOffline(e) ? 'No signal. Showing what you loaded last time.' : asError(e).message);
    }
  }, [uid, keys, setPhotos]);

  const refreshProfile = useCallback(async () => {
    if (!uid || !keys) return;
    try {
      const { data, error } = await supabase.from('profiles').select('*').eq('id', uid).maybeSingle();
      if (error) throw error;
      if (data) {
        const d = data as Partial<Profile>;
        const p: Profile = { ...DEFAULT_PROFILE, name: d.name ?? '', code: d.code ?? '', share_golf: d.share_golf ?? true, share_life: d.share_life ?? false, supporter: !!d.supporter };
        setProfile(p); write(keys.profile, p);
      }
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
    setPhotos(photosRef.current.filter((p) => p.user_id !== id));
    await refreshFriends();
  }, [refreshFriends, setPhotos]);

  const updateProfile = useCallback(async (fields: Partial<Profile>) => {
    if (!uid || !keys) return;
    const { error } = await supabase.from('profiles').update(fields).eq('id', uid);
    if (error) throw asError(error);
    setProfile((p) => { const next = { ...DEFAULT_PROFILE, ...(p || {}), ...fields }; write(keys.profile, next); return next; });
  }, [uid, keys]);

  const rename = useCallback((name: string) => updateProfile({ name }), [updateProfile]);
  const setShareDefault = useCallback((kind: Kind, share: boolean) =>
    updateProfile(kind === 'golf' ? { share_golf: share } : { share_life: share }), [updateProfile]);

  const changeAll = useCallback(async (kind: Kind, share: boolean) => {
    if (outbox.current.length) await flush();
    if (outbox.current.length) throw new Error('offline');
    const n = await rpc<number>('set_category_sharing', { p_kind: kind, p_share: share });
    setMineBoth(mineRef.current.map((e) => (e.kind === kind ? { ...e, private: !share } : e)));
    return n;
  }, [flush, setMineBoth]);

  /* ---------- ads switch and Supporters ---------- */
  const refreshSettings = useCallback(async () => {
    if (!uid) return;
    try {
      const [st, ow] = await Promise.all([
        supabase.from('app_settings').select('*').eq('id', 1).maybeSingle(),
        supabase.from('app_owners').select('user_id').eq('user_id', uid).maybeSingle(),
      ]);
      const set = st.error ? null : (st.data as { ads_enabled?: boolean; ai_designs?: boolean; print_orders?: boolean; life_events?: boolean; posters?: boolean } | null);
      if (set) {
        setLifeOn(!!set.life_events);
        AsyncStorage.setItem('golflog.lifeEvents', set.life_events ? '1' : '0').catch(() => {});
      }
      setPrintOn(!!set?.print_orders);
      setPostersOn(!!set?.posters);
      setAdsOn(!!set?.ads_enabled);
      setAiOn(!!set?.ai_designs);
      setIsOwner(!ow.error && !!ow.data);
    } catch { /* offline: keep what we had (ads stay off by default) */ }
  }, [uid]);

  const setAdsEnabled = useCallback(async (on: boolean) => {
    const v = await rpc<boolean>('set_ads_enabled', { p_on: on });
    setAdsOn(!!v);
  }, []);

  const setAiDesigns = useCallback(async (on: boolean) => {
    const v = await rpc<boolean>('set_ai_designs', { p_on: on });
    setAiOn(!!v);
  }, []);

  const setLifeEvents = useCallback(async (on: boolean) => {
    const v = await rpc<boolean>('set_life_events', { p_on: on });
    setLifeOn(!!v);
    AsyncStorage.setItem('golflog.lifeEvents', v ? '1' : '0').catch(() => {});
  }, []);

  const setPosters = useCallback(async (on: boolean) => {
    const v = await rpc<boolean>('set_posters', { p_on: on });
    setPostersOn(!!v);
  }, []);

  const setPrintOrders = useCallback(async (on: boolean) => {
    const v = await rpc<boolean>('set_print_orders', { p_on: on });
    setPrintOn(!!v);
  }, []);

  const markSupporter = useCallback(async () => {
    await rpc('mark_supporter', {});
    setProfile((p) => { const next = { ...DEFAULT_PROFILE, ...(p || {}), supporter: true }; if (keys) write(keys.profile, next); return next; });
  }, [keys]);

  const signOut = useCallback(async () => { await supabase.auth.signOut(); }, []);

  const deleteAccount = useCallback(async () => {
    if (!uid) return;
    // files first: the database can't delete them itself
    const { data, error } = await supabase.from('photos').select('path,thumb_path').eq('user_id', uid);
    if (error) throw asError(error);
    await removeFiles(filesOf((data || []) as Photo[]));
    await rpc('delete_my_account', {});
    photosRef.current.forEach((p) => forgetLocal(p.local, p.localThumb));
    if (keys) await AsyncStorage.multiRemove(Object.values(keys)).catch(() => {});
    await supabase.auth.signOut();
  }, [uid, keys]);

  /* ---------- on sign-in: show what's saved on the phone, then refresh ---------- */
  useEffect(() => {
    if (!uid || !keys) return;
    let live = true;
    (async () => {
      const [m, o, f, p, fd, ph] = await Promise.all([
        read<Entry[]>(keys.mine, []), read<Op[]>(keys.outbox, []), read<Friend[]>(keys.friends, []),
        read<Profile | null>(keys.profile, null), read<Entry[]>(keys.feed, []), read<Photo[]>(keys.photos, []),
      ]);
      if (!live) return;
      mineRef.current = m.map((e) => clean(e)); setMine(mineRef.current);
      outbox.current = o; setPending(o.length);
      photosRef.current = ph; setPhotosState(ph);
      setFriends(f); setFeed(fd);
      setProfile({ ...DEFAULT_PROFILE, name: String(session?.user.user_metadata?.name || ''), ...(p || {}) });
      refreshMine(); refreshProfile(); refreshFriends(); refreshFeed(); refreshSettings();
    })();
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid]);

  /* ---------- coming back to the app, and retrying while changes wait ---------- */
  useEffect(() => {
    if (!uid) return;
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') { flush(); refreshFriends(); refreshFeed(); refreshSettings(); if (!profile?.code) refreshProfile(); }
    });
    const timer = setInterval(() => { if (outbox.current.length) flush(); }, 30000);
    return () => { sub.remove(); clearInterval(timer); };
  }, [uid, flush, refreshFriends, refreshFeed, refreshProfile, refreshSettings, profile?.code]);

  const photosOf = useCallback((entryId: string) => photos.filter((p) => p.entry_id === entryId), [photos]);

  const value: Store = {
    ready, session, profile, mine, feed, photos, urls, friends, pending, syncText, feedError,
    adsEnabled, isOwner, showAds: adsEnabled && !profile?.supporter, setAdsEnabled, markSupporter,
    aiDesigns, setAiDesigns, printOrders, setPrintOrders, lifeEvents, setLifeEvents, posters, setPosters, canPrint: posters || isOwner, refreshSettings,
    newId: randomUUID, photosOf, requestUrls,
    saveEntry, deleteEntry, refreshMine, refreshFeed, refreshFriends,
    addFriend, respondFriend, removeFriend, rename, setShareDefault, changeAll, deleteAccount, signOut,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
