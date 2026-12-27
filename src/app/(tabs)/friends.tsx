import * as Linking from 'expo-linking';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, RefreshControl, ScrollView, Share, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RemindersCard } from '@/components/RemindersCard';
import { pollSummary, type Summary } from '@/lib/poll';
import { dollars, loadOrders, type PrintOrder } from '@/print/orders';
import { Button, Card, confirm, Field, Rule, T, Toggle } from '@/components/ui';
import { PRIVACY_URL } from '@/lib/config';
import { useStore } from '@/lib/store';
import { isOffline } from '@/lib/supabase';
import { fonts, useColors } from '@/lib/theme';
import { LABELS } from '@/lib/labels';
import { buy, loadOffer, restore, SupporterOffer } from '@/lib/supporter';
import type { Friend, Kind } from '@/lib/types';

const MESSAGES: Record<string, string> = {
  sent: 'Request sent. They’ll see it next time they open the app.',
  accepted: 'You’re now friends.',
  pending: 'You already sent them a request.',
  already: 'You’re already friends.',
  self: 'That’s your own code.',
  not_found: 'No one has that code. Check the letters and try again.',
};

export default function Friends() {
  const c = useColors();
  const s = useStore();
  const [code, setCode] = useState('');
  const [addMsg, setAddMsg] = useState('');
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState<string | null>(null); // the name while you're editing it
  const name = draft ?? s.profile?.name ?? '';
  const [acctMsg, setAcctMsg] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const errText = (e: unknown) => (isOffline(e) ? 'No signal. Try again when you’re back online.' : String((e as Error)?.message ?? e));
  const incoming = s.friends.filter((f) => f.status === 'pending' && f.incoming);
  const outgoing = s.friends.filter((f) => f.status === 'pending' && !f.incoming);
  const accepted = s.friends.filter((f) => f.status === 'accepted');

  const add = async () => {
    if (!code.trim()) return;
    setAdding(true); setAddMsg('');
    try { const r = await s.addFriend(code.trim()); setAddMsg(MESSAGES[r] ?? ''); if (r === 'sent' || r === 'accepted') setCode(''); }
    catch (e) { setAddMsg(errText(e)); }
    setAdding(false);
  };

  const act = async (fn: () => Promise<void>) => { try { await fn(); } catch (e) { setAddMsg(errText(e)); } };

  const share = async () => {
    if (!s.profile?.code) return;
    await Share.share({ message: `Add me on Fairway Folio. My friend code is ${s.profile.code}.` }).catch(() => {});
  };

  const saveName = async () => {
    const n = name.trim(); if (!n) return;
    try { await s.rename(n); setDraft(null); setAcctMsg('Name saved.'); } catch (e) { setAcctMsg(errText(e)); }
  };

  const signOut = () => {
    if (s.pending) confirm('Sign out?', `${s.pending} change${s.pending === 1 ? ' hasn’t' : 's haven’t'} synced yet and will be lost if you sign out now.`, 'Sign out anyway', s.signOut);
    else s.signOut();
  };

  const [shareMsg, setShareMsg] = useState('');
  const setDefault = async (kind: Kind, v: boolean) => {
    try { await s.setShareDefault(kind, v); setShareMsg(''); } catch (e) { setShareMsg(errText(e)); }
  };
  const changeAll = (kind: Kind, share: boolean) => {
    const what = kind === 'golf' ? 'golf round' : 'life event';
    const n = s.mine.filter((e) => e.kind === kind && e.private === share).length;
    confirm(
      share ? `Share all ${n} ${what}${n === 1 ? '' : 's'}?` : `Make all ${n} ${what}${n === 1 ? '' : 's'} private?`,
      share ? 'Every friend you’ve accepted will be able to see them, photos too.' : 'Friends won’t see them anymore. You can still share any one of them again.',
      share ? 'Share all' : 'Make private',
      async () => {
        try { const done = await s.changeAll(kind, share); setShareMsg(`${done} ${what}${done === 1 ? '' : 's'} ${share ? 'shared' : 'made private'}.`); }
        catch (e) { setShareMsg((e as Error)?.message === 'offline' ? 'No signal. Try again when your changes have synced.' : errText(e)); }
      },
      false,
    );
  };
  const shareRow = (kind: Kind, label: string, on: boolean) => {
    const count = (v: boolean) => s.mine.filter((e) => e.kind === kind && e.private === v).length;
    return (
      <View key={kind} style={{ paddingVertical: 12, gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <T kind="bold">{label}</T>
            <T kind="soft">{on ? 'New ones start shared with friends.' : 'New ones start private.'}</T>
          </View>
          <Toggle value={on} onValueChange={(v) => setDefault(kind, v)} label={`Share new ${label.toLowerCase()} with friends`} />
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Button small title={`Share all (${count(true)})`} disabled={!count(true)} onPress={() => changeAll(kind, true)} />
          <Button small title={`Make all private (${count(false)})`} disabled={!count(false)} onPress={() => changeAll(kind, false)} />
        </View>
      </View>
    );
  };

  // ---- Supporter ----
  const [offer, setOffer] = useState<SupporterOffer>(null);
  const [buying, setBuying] = useState(false);
  const [supMsg, setSupMsg] = useState('');
  useEffect(() => { let live = true; loadOffer().then((o) => { if (live) setOffer(o); }); return () => { live = false; }; }, []);
  const becomeSupporter = async () => {
    setBuying(true); setSupMsg('');
    try { if (await buy()) { await s.markSupporter(); setSupMsg('Thank you! You’re a Supporter.'); } }
    catch (e) { setSupMsg(errText(e)); }
    setBuying(false);
  };
  const restoreSupporter = async () => {
    setBuying(true); setSupMsg('');
    try {
      if (await restore()) { await s.markSupporter(); setSupMsg('Welcome back, Supporter.'); }
      else setSupMsg('No Supporter purchase found for this Apple account.');
    } catch (e) { setSupMsg(errText(e)); }
    setBuying(false);
  };

  // ---- Owner: the ads switch ----
  const [adsMsg, setAdsMsg] = useState('');
  const flipAds = (on: boolean) => {
    const go = async () => { try { await s.setAdsEnabled(on); setAdsMsg(on ? 'Ads are on for everyone who isn’t a Supporter.' : 'Ads are off for everyone.'); } catch (e) { setAdsMsg(errText(e)); } };
    if (on) confirm('Turn ads on for everyone?', 'Before you do, update the App Store privacy answers for ads (see APP_STORE.md). Supporters never see ads.', 'Turn on', go, false);
    else go();
  };

  const [printMsg, setPrintMsg] = useState('');
  const [votes, setVotes] = useState<Summary | null>(null);
  const [stuck, setStuck] = useState<PrintOrder[]>([]);
  const { isOwner, printOrders } = s;
  // Check for orders that need fixing each time this tab is opened.
  useFocusEffect(useCallback(() => {
    if (isOwner && printOrders) loadOrders().then((l) => setStuck(l.filter((o) => o.status === 'problem')));
    if (isOwner) pollSummary().then(setVotes);
  }, [isOwner, printOrders]));
  const flipPrint = (on: boolean) => {
    const go = async () => {
      try {
        await s.setPrintOrders(on);
        setPrintMsg(on ? 'People can order printed posters. Prices and products are in the print_products table.' : 'Ordering prints is off. Orders already paid still go through.');
      } catch (e) { setPrintMsg(errText(e)); }
    };
    if (on) confirm('Turn on ordering prints?', 'Only do this once Stripe, Gelato and the products are set up (see README: Ordering printed posters).', 'Turn on', go, false);
    else go();
  };
  const [aiMsg, setAiMsg] = useState('');
  const flipAi = async (on: boolean) => {
    try {
      await s.setAiDesigns(on);
      setAiMsg(on ? 'People can describe their own looks in Posters & books (10 a day each).' : 'AI designs are off. Looks already made still work.');
    } catch (e) { setAiMsg(errText(e)); }
  };

  const deleteAccount = () => confirm(
    'Delete your account?',
    'This permanently deletes everything you’ve logged, photos too, and removes you from your friends’ lists. It can’t be undone.',
    'Delete my account',
    async () => { try { await s.deleteAccount(); } catch (e) { setAcctMsg(errText(e)); } },
  );

  const row = (f: Friend, buttons: React.ReactNode, sub?: string) => (
    <View key={f.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingVertical: 12 }}>
      <T kind="bold" style={{ flex: 1 }} numberOfLines={1}>{f.name}{sub ? <T kind="soft"> · {sub}</T> : null}</T>
      <View style={{ flexDirection: 'row', gap: 8 }}>{buttons}</View>
    </View>
  );

  const section = (title: string, list: Friend[], render: (f: Friend) => React.ReactNode, empty?: string) =>
    list.length || empty ? (
      <View style={{ marginTop: 26 }}>
        <T kind="h2" style={{ marginBottom: 4 }}>{title}</T>
        {list.length ? list.map((f, i) => <View key={f.id}>{i ? <Rule /> : null}{render(f)}</View>) : <T kind="soft" style={{ paddingVertical: 10 }}>{empty}</T>}
      </View>
    ) : null;

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: 48, maxWidth: 640, width: '100%', alignSelf: 'center' }}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await s.refreshFriends(); setRefreshing(false); }} tintColor={c.soft} />}
        >
          <T kind="title">{LABELS.friendsTab}</T>

          <Card style={{ marginTop: 16, gap: 8 }}>
            <T kind="h2">Your friend code</T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 14 }}>
              <T style={{ fontFamily: fonts.title, fontSize: 36, lineHeight: 42, letterSpacing: 3 }} accessibilityLabel={`Your code is ${s.profile?.code?.split('').join(' ')}`}>{s.profile?.code || '······'}</T>
              <Button small title="Share my code" onPress={share} disabled={!s.profile?.code} />
            </View>
            <T kind="soft">Give this code to a friend. When they add it, you’ll get a request to accept.</T>
          </Card>

          <View style={{ marginTop: 26 }}>
            <T kind="h2" style={{ marginBottom: 8 }}>Add a friend</T>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Field value={code} onChangeText={(v) => setCode(v.toUpperCase())} placeholder="Their 6-letter code" autoCapitalize="characters" autoCorrect={false}
                maxLength={9} onSubmitEditing={add} returnKeyType="send" wrapStyle={{ flex: 1 }} style={{ letterSpacing: code ? 2 : 0 }} accessibilityLabel="Friend's code" />
              <Button kind="main" title="Add" onPress={add} busy={adding} />
            </View>
            {addMsg ? <T kind="soft" style={{ marginTop: 8 }}>{addMsg}</T> : null}
          </View>

          {section('Requests for you', incoming, (f) => row(f, <>
            <Button small kind="main" title="Accept" onPress={() => act(() => s.respondFriend(f.id, true))} />
            <Button small title="Decline" onPress={() => act(() => s.respondFriend(f.id, false))} />
          </>))}

          {section('Friends', accepted, (f) => row(f,
            <Button small title="Remove" onPress={() => confirm(`Remove ${f.name}?`, 'You’ll stop seeing each other’s rounds.', 'Remove', () => act(() => s.removeFriend(f.id)))} />,
          ), 'No friends yet. Add one with their code above.')}

          {section('Waiting for them to accept', outgoing, (f) => row(f,
            <Button small title="Cancel" onPress={() => act(() => s.removeFriend(f.id))} />, 'request sent'))}

          <View style={{ marginTop: 34 }}>
            <T kind="h2">Sharing</T>
            <T kind="soft" style={{ marginTop: 2 }}>Only friends you’ve accepted ever see what you share. Each entry also has its own switch.</T>
            {shareRow('golf', 'Golf rounds', s.profile?.share_golf ?? true)}
            {s.lifeEvents ? <Rule /> : null}
            {s.lifeEvents ? shareRow('life', 'Life events', s.profile?.share_life ?? false) : null}
            {shareMsg ? <T kind="soft">{shareMsg}</T> : null}
          </View>

          <RemindersCard />

          <View style={{ marginTop: 34, gap: 6 }}>
            <T kind="h2">More than golf?</T>
            <T kind="soft">Would you log other sports or big days here too? Tell us what you’d use.</T>
            <Button title="Tell us what you’d log" onPress={() => router.push('/more')} style={{ alignSelf: 'flex-start' }} />
          </View>

          {s.profile?.supporter || offer ? (
            <Card style={{ marginTop: 34, gap: 8 }}>
              <T kind="h2">Support {LABELS.appName}</T>
              {s.profile?.supporter ? (
                <T>You’re a Supporter. Thank you for helping keep {LABELS.appName} running. You’ll never see ads.</T>
              ) : (
                <>
                  <T kind="soft">{LABELS.appName} is free. If you’d like to help cover what it costs to run, become a Supporter with a one-time {offer?.price}. Supporters never see ads.</T>
                  <Button kind="main" title={`Become a Supporter · ${offer?.price}`} onPress={becomeSupporter} busy={buying} style={{ marginTop: 4 }} />
                  <Button kind="link" title="Restore an earlier purchase" onPress={restoreSupporter} style={{ alignSelf: 'flex-start' }} />
                </>
              )}
              {supMsg ? <T kind="soft">{supMsg}</T> : null}
            </Card>
          ) : null}

          {s.isOwner ? (
            <View style={{ marginTop: 34, gap: 6 }}>
              <T kind="h2">Owner settings</T>
              <T kind="soft">Only you see this.</T>
              <View style={{ paddingVertical: 8, gap: 4 }}>
                <T kind="bold">What people want next</T>
                {votes === null ? <T kind="soft">Answers show here once people reply (needs script 6).</T>
                  : votes.people === 0 ? <T kind="soft">No answers yet.</T> : (
                    <>
                      <T kind="soft">{votes.people} {votes.people === 1 ? 'person has' : 'people have'} answered.</T>
                      {[['Life events', votes.life] as const, ...Object.entries(votes.sports), ['Just golf', votes.just_golf] as const]
                        .filter(([, n]) => n > 0)
                        .map(([k, n]) => <T key={k}>{k}: {n}</T>)}
                      {votes.other.length ? <T kind="soft">Also asked for: {votes.other.join(', ')}</T> : null}
                    </>
                  )}
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 8 }}>
                <View style={{ flex: 1 }}>
                  <T kind="bold">Life events</T>
                  <T kind="soft">Off: Fairway Folio is golf only. On: everyone gets life events back (nothing was deleted).</T>
                </View>
                <Toggle value={s.lifeEvents} onValueChange={(on) => s.setLifeEvents(on).catch((e) => setPrintMsg(errText(e)))} label="Life events" />
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 8 }}>
                <View style={{ flex: 1 }}>
                  <T kind="bold">Posters & books</T>
                  <T kind="soft">Off: hidden from everyone but you (you can keep working on them). On: everyone can make them.</T>
                </View>
                <Toggle value={s.posters} onValueChange={(on) => s.setPosters(on).catch((e) => setPrintMsg(errText(e)))} label="Posters & books" />
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 8 }}>
                <View style={{ flex: 1 }}>
                  <T kind="bold">Show ads</T>
                  <T kind="soft">A small ad above the tab bar in {LABELS.myTab}, iPhone app only. Never for Supporters.</T>
                </View>
                <Toggle value={s.adsEnabled} onValueChange={flipAds} label="Show ads" />
              </View>
              {adsMsg ? <T kind="soft">{adsMsg}</T> : null}
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 8 }}>
                <View style={{ flex: 1 }}>
                  <T kind="bold">AI designs</T>
                  <T kind="soft">“Describe your own look” in Posters & books. Needs the AI key set up first (see README).</T>
                </View>
                <Toggle value={s.aiDesigns} onValueChange={flipAi} label="AI designs" />
              </View>
              {aiMsg ? <T kind="soft">{aiMsg}</T> : null}
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 8 }}>
                <View style={{ flex: 1 }}>
                  <T kind="bold">Order prints</T>
                  <T kind="soft">“Order a printed poster” in Posters & books, paid with Stripe, printed by Gelato.</T>
                </View>
                <Toggle value={s.printOrders} onValueChange={flipPrint} label="Order prints" />
              </View>
              {printMsg ? <T kind="soft">{printMsg}</T> : null}
              {stuck.length ? (
                <View style={{ gap: 4, marginTop: 6 }}>
                  <T kind="bold" style={{ color: c.red }}>{stuck.length === 1 ? '1 paid order needs you' : `${stuck.length} paid orders need you`}</T>
                  {stuck.map((o) => (
                    <T key={o.id} kind="soft">{o.ship_to?.name} · {dollars(o.price_cents)} · {o.problem || 'Unknown problem'} · order {o.id.slice(0, 8)}</T>
                  ))}
                  <T kind="soft">Fix it in Gelato, or refund it in Stripe.</T>
                </View>
              ) : null}
            </View>
          ) : null}

          <View style={{ marginTop: 34, gap: 10 }}>
            <T kind="h2">Your account</T>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Field value={name} onChangeText={setDraft} maxLength={40} wrapStyle={{ flex: 1 }} accessibilityLabel="Your name" returnKeyType="done" onSubmitEditing={saveName} />
              <Button title="Save name" onPress={saveName} />
            </View>
            <T kind="soft">Signed in as {s.session?.user.email}</T>
            {acctMsg ? <T kind="soft">{acctMsg}</T> : null}
            <Button title="Sign out" onPress={signOut} style={{ alignSelf: 'flex-start' }} />
            {PRIVACY_URL ? <Button kind="link" title="Privacy policy" onPress={() => Linking.openURL(PRIVACY_URL)} style={{ alignSelf: 'flex-start' }} /> : null}
            <View style={{ marginTop: 18, paddingTop: 14, borderTopWidth: 1, borderTopColor: c.rule }}>
              <Button kind="link" color={c.red} title="Delete my account" onPress={deleteAccount} style={{ alignSelf: 'flex-start' }} />
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
