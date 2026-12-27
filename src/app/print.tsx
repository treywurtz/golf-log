import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { AppState, Linking, Platform, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Card, Chip, confirm, Field, Rule, T, Toggle } from '@/components/ui';
import { useSeasons } from '@/lib/seasons';
import { useStore } from '@/lib/store';
import { fonts, useColors } from '@/lib/theme';
import {
  deleteLook, designLook, fileName, loadLooks, lookTemplate, makePrint, ORIGINAL_SIZES, photoSource, POSTER_SIZES, PRODUCTS, TEMPLATES,
  type Look, type PrintOptions, type Product, type Template,
} from '@/print';
import { deliver } from '@/print/deliver';
import { dollars, loadOrders, loadProducts, placeOrder, STATUS, type PrintOrder, type PrintProduct, type ShipTo } from '@/print/orders';

const DEFAULT_TITLE: Record<Product, (first: string) => string> = {
  poster: (n) => (n ? `${n}’s Golf Log` : 'My Golf Log'),
  golfbook: (n) => (n ? `${n}’s Golf Book` : 'My Golf Book'),
  yearbook: (n) => (n ? `${n}’s Yearbook` : 'My Yearbook'),
};

/** "Grandpa", "Tom and Sam", "Tom, Sam and Ana" */
const joinNames = (l: string[]) => (l.length <= 1 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`);

function defaultTitle(product: Product, first: string, people: string[], original = false) {
  if (original && !people.length) return first ? `${first}’s Fairway Folio` : 'My Fairway Folio';
  if (!people.length) return DEFAULT_TITLE[product](first);
  return product === 'yearbook' ? `Times with ${joinNames(people)}` : `Rounds with ${joinNames(people)}`;
}

/** Posters and books made from your log, as a PDF. Free for now. */
export default function Print() {
  const c = useColors();
  const { mine, profile, photosOf, aiDesigns, printOrders, refreshSettings, session, newId, lifeEvents, canPrint, posters } = useStore();
  const { summaries } = useSeasons();
  const first = (profile?.name || '').trim().split(/\s+/)[0] || '';

  const [product, setProduct] = useState<Product>('poster');
  const [template, setTemplate] = useState<string>('original');
  const [featured, setFeatured] = useState<string | null>(null); // The Original: "Rounds with ___"
  const [looks, setLooks] = useState<Look[]>([]);
  const [describing, setDescribing] = useState(false);
  const [idea, setIdea] = useState('');
  const [designing, setDesigning] = useState(false);
  const [designMsg, setDesignMsg] = useState('');
  const [title, setTitle] = useState<string | null>(null); // null = the default for the product
  const [subtitle, setSubtitle] = useState('');
  const years = useMemo(() => [...new Set(mine.map((e) => Number(e.date.slice(0, 4))))].sort(), [mine]);
  // Which years go in: null = all of them, otherwise the ones tapped on.
  const [chosenYears, setChosenYears] = useState<number[] | null>(null);
  const [photos, setPhotos] = useState(true);
  const [notes, setNotes] = useState(true);
  const [includePrivate, setIncludePrivate] = useState(true);
  const [golfInYearbook, setGolfInYearbook] = useState(true);
  const [posterSize, setPosterSize] = useState<PrintOptions['posterSize']>('large');
  const [people, setPeople] = useState<string[]>([]);
  const [showMap, setShowMap] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  useEffect(() => { refreshSettings(); loadLooks().then(setLooks); }, [refreshSettings]);

  // Ordering printed posters
  const [products, setProducts] = useState<PrintProduct[]>([]);
  const [orders, setOrders] = useState<PrintOrder[]>([]);
  const [ordering, setOrdering] = useState(false);
  const [ship, setShip] = useState<ShipTo>({ name: profile?.name || '', line1: '', line2: '', city: '', state: '', zip: '', email: session?.user.email || '' });
  const [orderBusy, setOrderBusy] = useState<string | null>(null);
  const [orderMsg, setOrderMsg] = useState('');
  useEffect(() => {
    if (!printOrders) return;
    loadProducts().then(setProducts);
    loadOrders().then(setOrders);
    // Coming back from the payment page: show the order's new status.
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') loadOrders().then(setOrders); });
    return () => sub.remove();
  }, [printOrders]);
  const myOrders = orders.filter((o) => !o.user_id || o.user_id === session?.user.id);

  // The Original is Grandpa's poster and Grandpa's book, so the yearbook doesn't offer it.
  const allLooks: Template[] = useMemo(() => [...Object.values(TEMPLATES), ...looks.map(lookTemplate)].filter((t) => product !== 'yearbook' || t.id !== 'original'), [looks, product]);
  const look = allLooks.find((t) => t.id === template) ?? TEMPLATES.vintage;
  const original = product !== 'yearbook' && look.id === 'original';
  const originalBook = original && product === 'golfbook';
  const sizes = original ? ORIGINAL_SIZES : POSTER_SIZES;
  const [dedication, setDedication] = useState('');
  const isCustom = look.id.startsWith('look:');

  const design = async () => {
    setDesigning(true); setDesignMsg('');
    try {
      const { look: l, left } = await designLook(idea);
      setLooks((ls) => [l, ...ls]);
      setTemplate('look:' + l.id);
      setDescribing(false); setIdea('');
      setDesignMsg(`Made “${l.name}”. ${left === 1 ? '1 design' : `${left} designs`} left today.`);
    } catch (e) {
      setDesignMsg(e instanceof Error ? e.message : 'Something went wrong. Try again.');
    } finally { setDesigning(false); }
  };

  const removeLook = () => confirm(`Delete “${look.name}”?`, 'This look will be gone. PDFs you already made stay as they are.', 'Delete look', async () => {
    try {
      await deleteLook(look.id.slice(5));
      setLooks((ls) => ls.filter((l) => 'look:' + l.id !== look.id));
      setTemplate('vintage'); setDesignMsg('');
    } catch (e) { setDesignMsg(e instanceof Error ? e.message : 'Couldn’t delete it.'); }
  });

  const picked = chosenYears?.length ? [...chosenYears].sort() : years;
  const y0 = picked[0] ?? new Date().getFullYear();
  const y1 = picked[picked.length - 1] ?? new Date().getFullYear();
  const yearList = chosenYears?.length ? [...chosenYears].sort() : undefined;
  const yearsText = !yearList ? (y0 === y1 ? String(y0) : `${y0} to ${y1}`)
    : yearList.length <= 4 ? joinNames(yearList.map(String)) : `${yearList.length} years (${y0} to ${y1})`;
  const shownTitle = title ?? defaultTitle(product, first, people, original);
  const kindFor = product === 'yearbook' ? 'life' : 'golf';
  // Everyone who appears in this kind of entry, alphabetically (no counts).
  const everyone = useMemo(() => {
    const m = new Map<string, string>();
    for (const e of mine) {
      if (e.kind !== kindFor && !(product === 'yearbook' && golfInYearbook)) continue;
      for (const n of e.played_with || []) if (n.trim() && !m.has(n.trim().toLowerCase())) m.set(n.trim().toLowerCase(), n.trim());
    }
    return [...m.values()].sort((a, b) => a.localeCompare(b));
  }, [mine, kindFor, product, golfInYearbook]);
  const wanted = new Set(people.map((n) => n.toLowerCase()));
  const togglePerson = (n: string) => setPeople((l) => (l.some((x) => x.toLowerCase() === n.toLowerCase()) ? l.filter((x) => x.toLowerCase() !== n.toLowerCase()) : [...l, n]));

  const inRange = mine.filter((e) => {
    const y = Number(e.date.slice(0, 4));
    return (yearList ? yearList.includes(y) : y >= y0 && y <= y1) && (includePrivate || !e.private)
      && (!wanted.size || (e.played_with || []).some((n) => wanted.has(n.trim().toLowerCase())));
  });
  const nGolf = inRange.filter((e) => e.kind === 'golf').length;
  const nLife = inRange.filter((e) => e.kind === 'life').length;
  const nPhotos = inRange.filter((e) => (product === 'yearbook' ? e.kind === 'life' : e.kind === 'golf'))
    .reduce((a, e) => a + Math.min(3, photosOf(e.id).length), 0);
  const hasPins = inRange.some((e) => e.kind === 'golf' && e.lat != null && e.lon != null);
  const empty = product === 'yearbook' ? !nLife && !(golfInYearbook && nGolf) : !nGolf;
  const what = product === 'yearbook'
    ? [nLife ? `${nLife} life event${nLife === 1 ? '' : 's'}` : '', golfInYearbook && nGolf ? `${nGolf} round${nGolf === 1 ? '' : 's'} of golf` : ''].filter(Boolean).join(' and ')
    : `${nGolf} round${nGolf === 1 ? '' : 's'}`;

  const make = async () => {
    setError(''); setDone('');
    setBusy('Getting started…');
    try {
      const o: PrintOptions = {
        title: shownTitle.trim() || defaultTitle(product, first, people, original), subtitle: subtitle.trim(),
        from: y0, to: y1, years: yearList, photos, notes, includePrivate, golfInYearbook, posterSize, people, map: showMap,
        feature: original ? featured ?? undefined : undefined,
        dedication: originalBook ? dedication.trim() || undefined : undefined,
      };
      const pdf = await makePrint(product, look, o, { entries: mine, photosOf, getPhoto: photoSource, progress: setBusy, seasons: summaries });
      const name = fileName(o.title);
      await deliver(pdf, name);
      setDone(Platform.OS === 'web' ? `Downloaded “${name}”.` : `“${name}” is ready.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong making the PDF. Try again.');
    } finally {
      setBusy(null);
    }
  };

  const sale = product === 'poster' && !original ? products.find((x) => x.key === `poster-${posterSize}`) : undefined;

  const order = async () => {
    if (!sale || !session) return;
    setOrderMsg(''); setOrderBusy('Making the print file…');
    try {
      const o: PrintOptions = {
        title: shownTitle.trim() || defaultTitle(product, first, people), subtitle: subtitle.trim(),
        from: y0, to: y1, years: yearList, photos, notes, includePrivate, golfInYearbook, posterSize, people, map: showMap, bleedMm: Number(sale.bleed_mm) || 0,
      };
      const pdf = await makePrint(product, look, o, { entries: mine, photosOf, getPhoto: photoSource, seasons: summaries });
      setOrderBusy('Opening the payment page…');
      const { url } = await placeOrder({ id: newId(), userId: session.user.id, product: sale.key, title: o.title, pdf, shipTo: ship });
      setOrdering(false);
      setOrderMsg('Finish paying on the Stripe page. Your order shows below.');
      loadOrders().then(setOrders);
      await Linking.openURL(url);
    } catch (e) {
      setOrderMsg(e instanceof Error ? e.message : 'Something went wrong. Try again.');
    } finally { setOrderBusy(null); }
  };
  const shipField = (k: keyof ShipTo, label: string, more: object = {}) => (
    <Field label={label} value={ship[k] || ''} onChangeText={(v) => setShip((x) => ({ ...x, [k]: v }))} {...more} />
  );

  const toggleYear = (y: number) => {
    const now = chosenYears ?? [];
    const next = now.includes(y) ? now.filter((x) => x !== y) : [...now, y];
    setChosenYears(next.length ? next : null); // none picked = all years
  };

  const toggle = (label: string, help: string, value: boolean, set: (v: boolean) => void) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ flex: 1 }}>
        <T kind="bold">{label}</T>
        <T kind="soft">{help}</T>
      </View>
      <Toggle value={value} onValueChange={set} label={label} />
    </View>
  );

  // Switched off (Owner settings): only owners can open it, to keep working on it.
  if (!canPrint) {
    return (
      <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: c.bg }}>
        <View style={{ paddingHorizontal: 12, paddingVertical: 6 }}>
          <Button kind="link" title="Close" onPress={() => (router.canGoBack() ? router.back() : router.replace('/mylog'))} />
        </View>
        <Rule />
        <View style={{ padding: 20, gap: 6, maxWidth: 560, width: '100%', alignSelf: 'center' }}>
          <T kind="h2">Posters & books are coming soon</T>
          <T kind="soft">They’re still being worked on. Everything you log will be ready for them.</T>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 6 }}>
        <Button kind="link" title="Close" onPress={() => (router.canGoBack() ? router.back() : router.replace('/mylog'))} />
      </View>
      <Rule />
      {!posters ? (
        <View style={{ backgroundColor: c.page, paddingHorizontal: 20, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: c.rule }}>
          <T kind="soft" style={{ textAlign: 'center' }}>Hidden from everyone else for now. Turn it on in Friends → Owner settings.</T>
        </View>
      ) : null}
      <ScrollView contentContainerStyle={{ padding: 20, gap: 22, paddingBottom: 60, maxWidth: 680, width: '100%', alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
        <View style={{ gap: 4 }}>
          <T kind="title" style={{ fontSize: 30, lineHeight: 36 }}>Posters & books</T>
          <T kind="soft">Turn your log into something to hang on the wall or keep on the shelf.</T>
        </View>

        <View style={{ gap: 10 }}>
          <T kind="bold">What are you making?</T>
          {(Object.keys(PRODUCTS) as Product[]).filter((k) => k !== 'yearbook' || lifeEvents).map((k) => {
            const on = product === k;
            return (
              <Pressable key={k} onPress={() => { setProduct(k); setDone(''); setError(''); setPeople([]); }} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={PRODUCTS[k].name}>
                <Card style={{ borderWidth: 2, borderColor: on ? c.green : 'transparent', gap: 2 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                    <T kind="title" style={{ fontSize: 19 }}>{PRODUCTS[k].name}</T>
                    <T kind="soft">{k === 'poster' ? sizes[posterSize].label : PRODUCTS[k].size}</T>
                  </View>
                  <T kind="soft">{PRODUCTS[k].blurb}</T>
                </Card>
              </Pressable>
            );
          })}
        </View>

        <View style={{ gap: 10 }}>
          <T kind="bold">Pick a look</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {allLooks.map((t) => {
              const on = template === t.id;
              const face = t.titleFace === 'condensed' ? fonts.bodyBold : t.titleFace === 'display' ? fonts.titleMed : fonts.title;
              return (
                <Pressable key={t.id} onPress={() => { setTemplate(t.id); setDone(''); }} style={{ width: '31%' }} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={t.name}>
                  <View style={{ borderRadius: 10, borderWidth: 2, borderColor: on ? c.green : c.rule, padding: 4, gap: 6 }}>
                    {t.id === 'original' && product === 'golfbook' ? (
                      // a tiny version of Grandpa's book cover: double frame, title, photo, years
                      <View style={{ aspectRatio: 8.5 / 11, backgroundColor: '#FFFFFF', borderRadius: 6, padding: 4, borderWidth: 1, borderColor: c.rule }}>
                        <View style={{ flex: 1, borderWidth: 1.5, borderColor: '#6B5035', padding: 2 }}>
                          <View style={{ flex: 1, borderWidth: 0.5, borderColor: '#6B5035', alignItems: 'center', justifyContent: 'center', gap: 5, padding: 4 }}>
                            <T style={{ color: '#3B2F22', fontFamily: fonts.title, fontSize: 10, lineHeight: 11, textAlign: 'center' }} numberOfLines={2}>{'Grandpa’s\nFairway Folio'}</T>
                            <View style={{ width: '78%', aspectRatio: 1.55, backgroundColor: '#9DB58A', borderWidth: 1.5, borderColor: '#FFFFFF', shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 1 }}>
                              <View style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: '45%', backgroundColor: '#7E9C5E' }} />
                            </View>
                            <T style={{ color: '#7A5C3A', fontSize: 6, letterSpacing: 1.5 }} numberOfLines={1}>1999 — 2026</T>
                          </View>
                        </View>
                      </View>
                    ) : t.id === 'original' ? (
                      // a tiny version of Grandpa's poster: title, course list, map, round cards, scorecard
                      <View style={{ aspectRatio: 28 / 22, backgroundColor: t.paper, borderRadius: 6, padding: 5, gap: 3, borderWidth: 1.5, borderColor: t.ink }}>
                        <T style={{ color: t.ink, fontFamily: fonts.title, fontSize: 10, lineHeight: 11 }} numberOfLines={1}>856 Rounds</T>
                        <View style={{ flex: 1, flexDirection: 'row', gap: 2 }}>
                          <View style={{ flex: 1, backgroundColor: t.tile, borderWidth: 0.5, borderColor: t.ink, padding: 1, gap: 1.5 }}>
                            {[0, 1, 2, 3, 4].map((i) => <View key={i} style={{ height: 1.5, backgroundColor: t.soft, opacity: 0.6 }} />)}
                          </View>
                          <View style={{ flex: 2.4, backgroundColor: '#E3D5B6', borderWidth: 1.5, borderColor: t.ink, borderStyle: 'dashed', justifyContent: 'center', alignItems: 'center' }}>
                            <View style={{ width: '70%', height: 2, backgroundColor: '#6C9AB4', transform: [{ rotate: '-12deg' }] }} />
                            <View style={{ position: 'absolute', top: '30%', left: '45%', width: 4, height: 3, backgroundColor: t.accent }} />
                            <View style={{ position: 'absolute', top: '55%', left: '25%', width: 4, height: 3, backgroundColor: t.accent }} />
                          </View>
                          <View style={{ flex: 1.8, gap: 1.5 }}>
                            <View style={{ height: 6, backgroundColor: '#382C21' }} />
                            {[0, 1, 2].map((i) => <View key={i} style={{ flex: 1, backgroundColor: t.tile, borderTopWidth: 1, borderTopColor: t.accent }} />)}
                          </View>
                        </View>
                        <View style={{ height: 5, backgroundColor: t.accent2 }} />
                      </View>
                    ) : (
                    <View style={{ aspectRatio: product === 'poster' ? 4 / 3 : 8.5 / 11, backgroundColor: t.paper, borderRadius: 6, padding: 8, justifyContent: 'center', alignItems: 'center', gap: 5, borderWidth: t.border === 'none' ? 0 : 1, borderColor: t.rule }}>
                        <T style={{ color: t.ink, fontFamily: face, fontSize: 13, textAlign: 'center' }} numberOfLines={2}>
                          {t.upperTitles ? 'GOLF LOG' : 'Golf Log'}
                        </T>
                        <View style={{ width: '50%', height: 2, backgroundColor: t.accent }} />
                        <View style={{ flexDirection: 'row', gap: 3 }}>
                          {[0, 1, 2].map((i) => <View key={i} style={{ width: 14, height: 10, backgroundColor: t.hero !== 'none' && i === 1 ? t.accent : t.tile, borderWidth: 0.5, borderColor: t.rule }} />)}
                        </View>
                      </View>
                    )}
                    <T kind="bold" style={{ textAlign: 'center', fontSize: 13 }} numberOfLines={1}>{t.name}</T>
                  </View>
                </Pressable>
              );
            })}
            {aiDesigns ? (
              <Pressable onPress={() => { setDescribing(true); setDesignMsg(''); }} style={{ width: '31%' }} accessibilityRole="button" accessibilityLabel="Describe your own look">
                <View style={{ borderRadius: 10, borderWidth: 2, borderStyle: 'dashed', borderColor: c.green, padding: 4, gap: 6, flex: 1, justifyContent: 'center', alignItems: 'center', minHeight: 120 }}>
                  <T kind="title" style={{ fontSize: 28, color: c.green }}>+</T>
                  <T kind="bold" style={{ textAlign: 'center', fontSize: 13 }}>Describe your own</T>
                </View>
              </Pressable>
            ) : null}
          </View>
          <T kind="soft">{originalBook ? 'The book made for Grandpa: a chapter for every season with all your rounds and notes, then every course and everyone you played with.' : look.blurb || (isCustom ? 'Your own look.' : '')}</T>
          {isCustom ? <Button kind="link" title="Delete this look" onPress={removeLook} style={{ alignSelf: 'flex-start' }} /> : null}
          {describing ? (
            <Card style={{ gap: 10 }}>
              <Field label="Describe the look you want" value={idea} onChangeText={setIdea} maxLength={300} multiline
                placeholder="e.g. Augusta in April: deep green and yellow, classy, my best round big" style={{ minHeight: 72, textAlignVertical: 'top' }} />
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {['Old scorecard, faded pencil', 'Black and gold, bold', 'Navy and white, seaside links'].map((x) => (
                  <Chip key={x} label={x} onPress={() => setIdea(x)} />
                ))}
              </View>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Button kind="main" title={designing ? 'Designing…' : 'Design it'} busy={designing} disabled={designing || idea.trim().length < 3} onPress={design} style={{ flex: 1 }} />
                <Button title="Cancel" onPress={() => setDescribing(false)} disabled={designing} />
              </View>
              <T kind="soft">Colours and type only; your rounds and names are never sent. Up to 10 designs a day.</T>
            </Card>
          ) : null}
          {designMsg ? <T style={{ color: /^Made/.test(designMsg) ? c.green : c.red }}>{designMsg}</T> : null}
        </View>

        <View style={{ gap: 12 }}>
          <Field label="Title" value={shownTitle} onChangeText={setTitle} maxLength={60} />
          <Field label="Line under the title (optional)" value={subtitle} onChangeText={setSubtitle} maxLength={90}
            placeholder={product === 'yearbook' ? 'e.g. The years we lived in Denver' : 'e.g. Every round since college'} />
          {originalBook ? (
            <Field label="A note on the first page (optional)" value={dedication} onChangeText={setDedication} maxLength={1500} multiline
              placeholder={'To Grandpa\nThanks for every round.\nLove, Trey'} style={{ minHeight: 96, textAlignVertical: 'top' }} />
          ) : null}
          {originalBook ? <T kind="soft">Like the note at the front of Grandpa’s book. The first line becomes the heading and the last line the signature.</T> : null}
        </View>

        {years.length > 1 ? (
          <View style={{ gap: 8 }}>
            <T kind="bold">Years</T>
            <T kind="soft">{chosenYears ? `Only ${yearsText}. Tap years to add or take them out.` : 'Every year. Tap years to pick just the ones you want.'}</T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Chip label="All years" selected={!chosenYears} onPress={() => setChosenYears(null)} />
              {years.map((y) => <Chip key={'y' + y} label={String(y)} selected={!!chosenYears?.includes(y)} onPress={() => toggleYear(y)} />)}
            </View>
          </View>
        ) : null}

        {everyone.length ? (
          <View style={{ gap: 8 }}>
            <T kind="bold">Who’s in it</T>
            <T kind="soft">{people.length ? `Only ${product === 'yearbook' ? 'times' : 'rounds'} with ${joinNames(people)}.` : 'Everyone. Pick people to make it about them, like “Rounds with Grandpa”.'}</T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Chip label="Everyone" selected={!people.length} onPress={() => setPeople([])} />
              {everyone.map((n) => <Chip key={n} label={n} selected={wanted.has(n.toLowerCase())} onPress={() => togglePerson(n)} />)}
            </View>
          </View>
        ) : null}

        {original && everyone.length ? (
          <View style={{ gap: 8 }}>
            <T kind="bold">Rounds with someone special</T>
            <T kind="soft">{originalBook
              ? (featured ? `The book opens with a chapter of every round with ${featured}.` : 'Optional. Grandpa’s book opened with “Rounds with Grandma”.')
              : (featured ? `A box for your rounds with ${featured}: how many, your best together, and a couple of your notes.` : 'Optional. Grandpa’s poster had “Rounds with Grandma”.')}</T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Chip label="No one" selected={!featured} onPress={() => setFeatured(null)} />
              {everyone.map((n) => <Chip key={'feat' + n} label={n} selected={featured === n} onPress={() => setFeatured(featured === n ? null : n)} />)}
            </View>
          </View>
        ) : null}

        {product === 'poster' ? (
          <View style={{ gap: 8 }}>
            <T kind="bold">Size</T>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {(Object.keys(sizes) as PrintOptions['posterSize'][]).map((k) => (
                <Chip key={k} label={sizes[k].label} selected={posterSize === k} onPress={() => setPosterSize(k)} />
              ))}
            </View>
            <T kind="soft">{original ? 'The same shape as the one made for Grandpa (it was 28 × 22). Both fit standard frames.' : 'Both fit standard frames.'} Print shops and office stores can print either size from the PDF.</T>
          </View>
        ) : null}

        <View style={{ gap: 14 }}>
          {product === 'poster' && hasPins && !original ? toggle('Map of courses', 'A map with a dot for each course picked from the nearby list.', showMap, setShowMap) : null}
          {product !== 'poster' ? toggle('Photos', nPhotos && originalBook ? `Your newest photo on the cover and up to 8 more on the photo pages (${nPhotos} to pick from).` : nPhotos ? `Up to 3 per ${product === 'yearbook' ? 'event' : 'round'} (${nPhotos} in all).` : 'None in these years yet.', photos, setPhotos) : null}
          {product !== 'poster' ? toggle('Notes', 'Print what you wrote about each one.', notes, setNotes) : null}
          {product === 'yearbook' ? toggle('Golf in each year', 'A short box with that year’s rounds, best score and courses.', golfInYearbook, setGolfInYearbook) : null}
          {toggle('Private entries', includePrivate ? 'Included. It’s your copy.' : 'Left out. Only shared entries go in.', includePrivate, setIncludePrivate)}
        </View>

        <Rule />

        <View style={{ gap: 10 }}>
          <T kind="soft">{empty ? (product === 'yearbook' ? 'Nothing to put in yet for those years. Log a life event first.' : 'No golf rounds in those years yet.') : `${what} from ${yearsText} will go in.`}</T>
          <Button kind="main" title={busy ? busy : 'Make the PDF (free)'} busy={!!busy} disabled={!!busy || empty} onPress={make} />
          {error ? <T style={{ color: c.red }}>{error}</T> : null}
          {done ? <T style={{ color: c.green }}>{done}</T> : null}
          <T kind="soft">
            {Platform.OS === 'web'
              ? 'The PDF downloads to this device at full print size. Take it to any print shop, or print it at home.'
              : 'You’ll get the share sheet: save it to Files, print it, or send it to a print shop.'}
          </T>
          {!printOrders ? <T kind="soft">Ordering a printed copy shipped to your door is coming once the app is in the App Store.</T> : null}
        </View>

        {printOrders && sale && !empty ? (
          <Card style={{ gap: 10 }}>
            <T kind="h2">Order a printed poster</T>
            <T kind="soft">{sale.name}, printed on poster paper and shipped to you. {dollars(sale.price_cents)}, shipping in the US included.</T>
            {!ordering ? (
              <Button kind="main" title={`Order it for ${dollars(sale.price_cents)}`} onPress={() => { setOrdering(true); setOrderMsg(''); }} />
            ) : (
              <View style={{ gap: 10 }}>
                {shipField('name', 'Name', { autoComplete: 'name', maxLength: 50 })}
                {shipField('line1', 'Street address', { autoComplete: 'address-line1', maxLength: 35 })}
                {shipField('line2', 'Apt, suite (optional)', { autoComplete: 'address-line2', maxLength: 35 })}
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {shipField('city', 'City', { wrapStyle: { flex: 2 }, maxLength: 30 })}
                  {shipField('state', 'State', { wrapStyle: { flex: 1 }, autoCapitalize: 'characters', maxLength: 2, placeholder: 'KY' })}
                  {shipField('zip', 'ZIP', { wrapStyle: { flex: 1.3 }, keyboardType: 'number-pad', maxLength: 10 })}
                </View>
                {shipField('email', 'Email for shipping updates', { autoComplete: 'email', keyboardType: 'email-address', autoCapitalize: 'none' })}
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Button kind="main" title={orderBusy || 'Continue to payment'} busy={!!orderBusy} disabled={!!orderBusy} onPress={order} style={{ flex: 1 }} />
                  <Button title="Cancel" onPress={() => setOrdering(false)} disabled={!!orderBusy} />
                </View>
                <T kind="soft">US addresses only for now. You pay on Stripe’s secure page; Fairway Folio never sees your card.</T>
              </View>
            )}
            {orderMsg ? <T style={{ color: /^Finish/.test(orderMsg) ? c.green : c.red }}>{orderMsg}</T> : null}
          </Card>
        ) : null}

        {printOrders && myOrders.length ? (
          <View style={{ gap: 8 }}>
            <T kind="h2">Your orders</T>
            {myOrders.map((o) => (
              <View key={o.id} style={{ paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: c.rule, gap: 2 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                  <T kind="bold" style={{ flex: 1 }} numberOfLines={1}>{o.title || 'Poster'}</T>
                  <T kind="soft">{dollars(o.price_cents)}</T>
                </View>
                <T kind="soft">{STATUS[o.status] || o.status} · {new Date(o.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} · to {o.ship_to?.city}, {o.ship_to?.state}</T>
              </View>
            ))}
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
