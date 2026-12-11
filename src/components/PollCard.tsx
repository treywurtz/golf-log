import { useState } from 'react';
import { View } from 'react-native';
import { Button, Card, Chip, Field, T } from '@/components/ui';
import { sendVote, type Vote } from '@/lib/poll';
import { SPORTS } from '@/lib/pollPlan';
import { useColors } from '@/lib/theme';

/** "Would you use Fairway Folio for more than golf?" — on the opening screen now and then, or from Friends any time. */
export function PollCard({ uid, previous, onDone, onNotNow }: {
  uid: string; previous?: Vote | null; onDone?: () => void; onNotNow?: () => void;
}) {
  const c = useColors();
  const [life, setLife] = useState(previous?.life ?? false);
  const [sports, setSports] = useState<string[]>(previous?.sports ?? []);
  const [other, setOther] = useState(previous?.other ?? '');
  const [justGolf, setJustGolf] = useState(previous?.just_golf ?? false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [sent, setSent] = useState(false);

  const picked = life || sports.length > 0 || other.trim().length > 0 || justGolf;
  const toggleSport = (s: string) => { setJustGolf(false); setSports((l) => (l.includes(s) ? l.filter((x) => x !== s) : [...l, s])); };
  const pickJustGolf = () => { const on = !justGolf; setJustGolf(on); if (on) { setLife(false); setSports([]); setOther(''); } };

  const send = async () => {
    setBusy(true); setMsg('');
    try {
      await sendVote(uid, { life, sports, other, just_golf: justGolf });
      setSent(true);
      onDone?.();
    } catch (e) { setMsg(e instanceof Error ? e.message : 'Couldn’t send that. Try again.'); } finally { setBusy(false); }
  };

  if (sent) {
    return (
      <Card style={{ gap: 4 }}>
        <T kind="bold">Thanks!</T>
        <T kind="soft">That helps decide what Fairway Folio does next.</T>
      </Card>
    );
  }

  return (
    <Card style={{ gap: 12 }}>
      <View style={{ gap: 4 }}>
        <T kind="title" style={{ fontSize: 21, lineHeight: 26 }}>{previous ? 'Still want these?' : 'Would you use Fairway Folio for more than golf?'}</T>
        <T kind="soft">{previous ? 'Here’s what you said last time. Change anything, then send.' : 'It’s golf only for now. Pick anything you’d log here too.'}</T>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Chip label="Life events: big days, trips, with photos" selected={life} onPress={() => { setJustGolf(false); setLife(!life); }} />
      </View>
      <T kind="bold">Other sports</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {SPORTS.map((s) => <Chip key={s} label={s} selected={sports.includes(s)} onPress={() => toggleSport(s)} />)}
      </View>
      <Field label="Something else?" value={other} onChangeText={(v) => { setOther(v); if (v) setJustGolf(false); }} maxLength={60} placeholder="e.g. Darts league" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Chip label="Just golf, thanks" selected={justGolf} onPress={pickJustGolf} />
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button kind="main" title={busy ? 'Sending…' : 'Send'} busy={busy} disabled={busy || !picked} onPress={send} style={{ flex: 1 }} />
        {onNotNow ? <Button title="Not now" onPress={onNotNow} disabled={busy} /> : null}
      </View>
      {msg ? <T style={{ color: c.red }}>{msg}</T> : null}
    </Card>
  );
}
