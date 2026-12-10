import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { T } from '@/components/ui';
import mobileAds, { BannerAd, BannerAdSize, TestIds } from 'react-native-google-mobile-ads';
import { AD_UNIT_IOS } from '@/lib/config';
import { useColors } from '@/lib/theme';

let started: Promise<unknown> | null = null;
/** The ad library only starts the first time an ad is actually needed, never at app launch. */
function startAds() {
  if (!started) started = mobileAds().initialize().catch(() => null);
  return started;
}

/** A small banner. Non-personalized ads only, so the app never asks to track anyone. */
export function AdBanner({ onRemove }: { onRemove?: () => void }) {
  const c = useColors();
  const unit = AD_UNIT_IOS || (__DEV__ ? TestIds.BANNER : '');
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => { if (unit) startAds().then(() => setReady(true)); }, [unit]);
  if (!unit || !ready || failed) return null;
  return (
    <View style={{ alignItems: 'center', backgroundColor: c.page, borderTopWidth: 1, borderTopColor: c.rule, paddingTop: 2, paddingBottom: 4 }}>
      {onRemove ? (
        <Pressable onPress={onRemove} accessibilityRole="button" hitSlop={8} style={{ alignSelf: 'flex-end', paddingHorizontal: 10, paddingVertical: 2 }}>
          <T kind="small" style={{ fontSize: 12 }}>Ad · Remove ads</T>
        </Pressable>
      ) : null}
      <BannerAd
        unitId={unit}
        size={BannerAdSize.BANNER}
        requestOptions={{ requestNonPersonalizedAdsOnly: true }}
        onAdFailedToLoad={() => setFailed(true)}
      />
    </View>
  );
}
