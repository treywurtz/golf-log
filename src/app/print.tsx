import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, Switch, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Card, Chip, Field, Rule, T } from '@/components/ui';
import { PRINT_ORDERS } from '@/lib/config';
import { useStore } from '@/lib/store';
import { fonts, useColors } from '@/lib/theme';
import { fileName, makePrint, photoSource, POSTER_SIZES, PRODUCTS, TEMPLATES, type PrintOptions, type Product, type TemplateId } from '@/print';
import { deliver } from '@/print/deliver';

const DEFAULT_TITLE: Record<Product, (first: string) => string> = {
  poster: (n) => (n ? `${n}’s Golf Log` : 'My Golf Log'),
  golfbook: (n) => (n ? `${n}’s Golf Book` : 'My Golf Book'),
  yearbook: (n) => (n ? `${n}’s Yearbook` : 'My Yearbook'),
};

/** Posters and books made from your log, as a PDF. Free for now. */
export default function Print() {
  const c = useColors();
  const { mine, profile, photosOf } = useStore();
  const first = (profile?.name || '').trim().split(/\s+/)[0] || '';

  const [product, setProduct] = useState<Product>('poster');
  const [template, setTemplate] = useState<TemplateId>('vintage');
  const [title, setTitle] = useState<string | null>(null); // null = the default for the product
  const [subtitle, setSubtitle] = useState('');
  const years = useMemo(() => [...new Set(mine.map((e) => Number(e.date.slice(0, 4))))].sort(), [mine]);
  const [from, setFrom] = useState<number | null>(null);
  const [to, setTo] = useState<number | null>(null);
  const [photos, setPhotos] = useState(true);
  const [notes, setNotes] = useState(true);
  const [includePrivate, setIncludePrivate] = useState(true);
  const [golfInYearbook, setGolfInYearbook] = useState(true);
  const [posterSize, setPosterSize] = useState<PrintOptions['posterSize']>('large');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  const y0 = from ?? years[0] ?? new Date().getFullYear();
  const y1 = to ?? years[years.length - 1] ?? new Date().getFullYear();
  const shownTitle = title ?? DEFAULT_TITLE[product](first);

  const inRange = mine.filter((e) => {
    const y = Number(e.date.slice(0, 4));
    return y >= y0 && y <= y1 && (includePrivate || !e.private);
  });
  const nGolf = inRange.filter((e) => e.kind === 'golf').length;
  const nLife = inRange.filter((e) => e.kind === 'life').length;
  const nPhotos = inRange.filter((e) => (product === 'yearbook' ? e.kind === 'life' : e.kind === 'golf'))
    .reduce((a, e) => a + Math.min(3, photosOf(e.id).length), 0);
  const empty = product === 'yearbook' ? !nLife && !(golfInYearbook && nGolf) : !nGolf;
  const what = product === 'yearbook'
    ? [nLife ? `${nLife} life event${nLife === 1 ? '' : 's'}` : '', golfInYearbook && nGolf ? `${nGolf} round${nGolf === 1 ? '' : 's'} of golf` : ''].filter(Boolean).join(' and ')
    : `${nGolf} round${nGolf === 1 ? '' : 's'}`;

  const make = async () => {
    setError(''); setDone('');
    setBusy('Getting started…');
    try {
      const o: PrintOptions = {
        title: shownTitle.trim() || DEFAULT_TITLE[product](first), subtitle: subtitle.trim(),
        from: y0, to: y1, photos, notes, includePrivate, golfInYearbook, posterSize,
      };
      const pdf = await makePrint(product, template, o, { entries: mine, photosOf, getPhoto: photoSource, progress: setBusy });
      const name = fileName(o.title);
      await deliver(pdf, name);
      setDone(Platform.OS === 'web' ? `Downloaded “${name}”.` : `“${name}” is ready.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong making the PDF. Try again.');
    } finally {
      setBusy(null);
    }
  };

  const pickYear = (which: 'from' | 'to', y: number) => {
    if (which === 'from') { setFrom(y); if (y > y1) setTo(y); } else { setTo(y); if (y < y0) setFrom(y); }
  };

  const toggle = (label: string, help: string, value: boolean, set: (v: boolean) => void) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ flex: 1 }}>
        <T kind="bold">{label}</T>
        <T kind="soft">{help}</T>
      </View>
      <Switch value={value} onValueChange={set} trackColor={{ true: c.green, false: c.rule }} thumbColor="#FFFFFF" accessibilityLabel={label} />
    </View>
  );

  return (
    <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 6 }}>
        <Button kind="link" title="Close" onPress={() => (router.canGoBack() ? router.back() : router.replace('/mylog'))} />
      </View>
      <Rule />
      <ScrollView contentContainerStyle={{ padding: 20, gap: 22, paddingBottom: 60, maxWidth: 680, width: '100%', alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
        <View style={{ gap: 4 }}>
          <T kind="title" style={{ fontSize: 30, lineHeight: 36 }}>Posters & books</T>
          <T kind="soft">Turn your log into something to hang on the wall or keep on the shelf.</T>
        </View>

        <View style={{ gap: 10 }}>
          <T kind="bold">What are you making?</T>
          {(Object.keys(PRODUCTS) as Product[]).map((k) => {
            const on = product === k;
            return (
              <Pressable key={k} onPress={() => { setProduct(k); setDone(''); setError(''); }} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={PRODUCTS[k].name}>
                <Card style={{ borderWidth: 2, borderColor: on ? c.green : 'transparent', gap: 2 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                    <T kind="title" style={{ fontSize: 19 }}>{PRODUCTS[k].name}</T>
                    <T kind="soft">{k === 'poster' ? POSTER_SIZES[posterSize].label : PRODUCTS[k].size}</T>
                  </View>
                  <T kind="soft">{PRODUCTS[k].blurb}</T>
                </Card>
              </Pressable>
            );
          })}
        </View>

        <View style={{ gap: 10 }}>
          <T kind="bold">Pick a look</T>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {(Object.keys(TEMPLATES) as TemplateId[]).map((k) => {
              const t = TEMPLATES[k], on = template === k;
              return (
                <Pressable key={k} onPress={() => { setTemplate(k); setDone(''); }} style={{ flex: 1 }} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={t.name}>
                  <View style={{ borderRadius: 10, borderWidth: 2, borderColor: on ? c.green : c.rule, padding: 4, gap: 6 }}>
                    <View style={{ aspectRatio: product === 'poster' ? 4 / 3 : 8.5 / 11, backgroundColor: t.paper, borderRadius: 6, padding: 8, justifyContent: 'center', alignItems: 'center', gap: 5, borderWidth: t.border === 'none' ? 0 : 1, borderColor: t.rule }}>
                      <T style={{ color: t.ink, fontFamily: t.titleFace === 'condensed' ? fonts.bodyBold : fonts.title, fontSize: 13, textAlign: 'center' }} numberOfLines={2}>
                        {t.upperTitles ? 'GOLF LOG' : 'Golf Log'}
                      </T>
                      <View style={{ width: '50%', height: 2, backgroundColor: t.accent }} />
                      <View style={{ flexDirection: 'row', gap: 3 }}>
                        {[0, 1, 2].map((i) => <View key={i} style={{ width: 14, height: 10, backgroundColor: t.tile, borderWidth: 0.5, borderColor: t.rule }} />)}
                      </View>
                    </View>
                    <T kind="bold" style={{ textAlign: 'center', fontSize: 13 }} numberOfLines={1}>{t.name}</T>
                  </View>
                </Pressable>
              );
            })}
          </View>
          <T kind="soft">{TEMPLATES[template].blurb}</T>
        </View>

        <View style={{ gap: 12 }}>
          <Field label="Title" value={shownTitle} onChangeText={setTitle} maxLength={60} />
          <Field label="Line under the title (optional)" value={subtitle} onChangeText={setSubtitle} maxLength={90}
            placeholder={product === 'yearbook' ? 'e.g. The years we lived in Denver' : 'e.g. Every round since college'} />
        </View>

        {years.length > 1 ? (
          <View style={{ gap: 8 }}>
            <T kind="bold">Years</T>
            <T kind="soft">From</T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {years.map((y) => <Chip key={'f' + y} label={String(y)} selected={y === y0} onPress={() => pickYear('from', y)} />)}
            </View>
            <T kind="soft">To</T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {years.map((y) => <Chip key={'t' + y} label={String(y)} selected={y === y1} onPress={() => pickYear('to', y)} />)}
            </View>
          </View>
        ) : null}

        {product === 'poster' ? (
          <View style={{ gap: 8 }}>
            <T kind="bold">Size</T>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {(Object.keys(POSTER_SIZES) as PrintOptions['posterSize'][]).map((k) => (
                <Chip key={k} label={POSTER_SIZES[k].label} selected={posterSize === k} onPress={() => setPosterSize(k)} />
              ))}
            </View>
            <T kind="soft">Both fit standard frames. Print shops and office stores can print either size from the PDF.</T>
          </View>
        ) : null}

        <View style={{ gap: 14 }}>
          {product !== 'poster' ? toggle('Photos', nPhotos ? `Up to 3 per ${product === 'yearbook' ? 'event' : 'round'} (${nPhotos} in all).` : 'None in these years yet.', photos, setPhotos) : null}
          {product !== 'poster' ? toggle('Notes', 'Print what you wrote about each one.', notes, setNotes) : null}
          {product === 'yearbook' ? toggle('Golf in each year', 'A short box with that year’s rounds, best score and courses.', golfInYearbook, setGolfInYearbook) : null}
          {toggle('Private entries', includePrivate ? 'Included. It’s your copy.' : 'Left out. Only shared entries go in.', includePrivate, setIncludePrivate)}
        </View>

        <Rule />

        <View style={{ gap: 10 }}>
          <T kind="soft">{empty ? (product === 'yearbook' ? 'Nothing to put in yet for those years. Log a life event first.' : 'No golf rounds in those years yet.') : `${what} from ${y0 === y1 ? y0 : `${y0} to ${y1}`} will go in.`}</T>
          <Button kind="main" title={busy ? busy : 'Make the PDF (free)'} busy={!!busy} disabled={!!busy || empty} onPress={make} />
          {error ? <T style={{ color: c.red }}>{error}</T> : null}
          {done ? <T style={{ color: c.green }}>{done}</T> : null}
          <T kind="soft">
            {Platform.OS === 'web'
              ? 'The PDF downloads to this device at full print size. Take it to any print shop, or print it at home.'
              : 'You’ll get the share sheet: save it to Files, print it, or send it to a print shop.'}
          </T>
          {!PRINT_ORDERS ? <T kind="soft">Ordering a printed copy shipped to your door is coming once the app is in the App Store.</T> : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
