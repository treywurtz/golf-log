import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { ComponentRef, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PhotoImage } from '@/components/Photos';
import { T } from '@/components/ui';
import { useStore } from '@/lib/store';

/** Full-screen photos for one entry; swipe sideways between them. */
export default function PhotoViewer() {
  const { entry, i } = useLocalSearchParams<{ entry: string; i?: string }>();
  const { photosOf } = useStore();
  const { width, height } = useWindowDimensions();
  const ps = photosOf(entry);
  const start = Math.min(Number(i) || 0, Math.max(0, ps.length - 1));
  const [at, setAt] = useState(start);
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => { setTimeout(() => ref.current?.scrollTo({ x: start * width, animated: false }), 0); }, [start, width]);

  const go = (d: number) => {
    const n = Math.max(0, Math.min(ps.length - 1, at + d));
    ref.current?.scrollTo({ x: n * width, animated: true }); setAt(n);
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#0d0a06' }}>
      <ScrollView
        ref={ref} horizontal pagingEnabled showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => setAt(Math.round(e.nativeEvent.contentOffset.x / width))}
        style={{ flex: 1 }}
      >
        {ps.map((p) => (
          <View key={p.id} style={{ width, height, alignItems: 'center', justifyContent: 'center' }}>
            <PhotoImage photo={p} style={{ width, height: height * 0.86, borderRadius: 0, backgroundColor: 'transparent' }} />
          </View>
        ))}
      </ScrollView>
      <SafeAreaView edges={['top', 'bottom']} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} pointerEvents="box-none">
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 12 }}>
          <T style={{ color: '#f0e4cc' }}>{ps.length ? `${at + 1} of ${ps.length}` : ''}</T>
          <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Close" hitSlop={10}
            style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(240,228,204,0.18)', alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="close" size={26} color="#f0e4cc" />
          </Pressable>
        </View>
        <View style={{ flex: 1 }} pointerEvents="box-none" />
        {ps.length > 1 ? (
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', padding: 12 }}>
            <Pressable onPress={() => go(-1)} accessibilityRole="button" accessibilityLabel="Previous photo" disabled={at === 0}
              style={{ opacity: at === 0 ? 0.3 : 1, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="chevron-back" size={30} color="#f0e4cc" />
            </Pressable>
            <Pressable onPress={() => go(1)} accessibilityRole="button" accessibilityLabel="Next photo" disabled={at === ps.length - 1}
              style={{ opacity: at === ps.length - 1 ? 0.3 : 1, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="chevron-forward" size={30} color="#f0e4cc" />
            </Pressable>
          </View>
        ) : null}
      </SafeAreaView>
    </View>
  );
}
