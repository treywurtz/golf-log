import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { PanResponder, Platform, Pressable, View } from 'react-native';
import { T } from '@/components/ui';
import type { Point } from '@/lib/courses';
import { useColors } from '@/lib/theme';

// A satellite map to drop a pin on a course that isn't in the list.
// Pictures: USGS The National Map (public domain, free, no limits on use). US only, needs a signal.
const TILE = 256;
const TILES = 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryTopo/MapServer/tile';
export const MIN_ZOOM = 4, MAX_ZOOM = 16;

const worldSize = (z: number) => TILE * 2 ** z;
/** Latitude/longitude → pixels on the whole-world picture at this zoom. */
export function toPixels(p: Point, z: number) {
  const s = worldSize(z), lat = Math.max(-85, Math.min(85, p.lat)) * (Math.PI / 180);
  return { x: ((p.lon + 180) / 360) * s, y: ((1 - Math.log(Math.tan(lat) + 1 / Math.cos(lat)) / Math.PI) / 2) * s };
}
export function toPoint(x: number, y: number, z: number): Point {
  const s = worldSize(z);
  const lon = (x / s) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * y) / s;
  return { lat: (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))), lon: ((lon + 540) % 360) - 180 };
}

export function PinMap({ start, zoom: startZoom, height = 380, onMove }: {
  start: Point; zoom: number; height?: number; onMove?: (p: Point, zoom: number) => void;
}) {
  const c = useColors();
  const [view, setView] = useState({ center: start, zoom: Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.round(startZoom))) });
  const { center, zoom } = view;
  const [drag, setDrag] = useState({ dx: 0, dy: 0 });
  const [width, setWidth] = useState(0);
  const [failed, setFailed] = useState(0);

  // tell the form where the flag is whenever the map stops moving
  useEffect(() => { onMove?.(view.center, view.zoom); }, [view, onMove]);

  const [pan] = useState(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) + Math.abs(g.dy) > 2,
    onPanResponderTerminationRequest: () => false,
    onPanResponderMove: (_e, g) => setDrag({ dx: g.dx, dy: g.dy }),
    onPanResponderRelease: (_e, g) => {
      setDrag({ dx: 0, dy: 0 });
      setView((v) => {
        const px = toPixels(v.center, v.zoom);
        return { ...v, center: toPoint(px.x - g.dx, px.y - g.dy, v.zoom) };
      });
    },
    onPanResponderTerminate: () => setDrag({ dx: 0, dy: 0 }),
  }));

  // On the website, mouse and finger drags use pointer events (more reliable there than PanResponder).
  const [down, setDown] = useState<{ x: number; y: number; id: number } | null>(null);
  type PE = { nativeEvent: { pageX?: number; pageY?: number; clientX?: number; clientY?: number; pointerId?: number }; currentTarget?: unknown };
  const pos = (e: PE) => ({ x: e.nativeEvent.clientX ?? e.nativeEvent.pageX ?? 0, y: e.nativeEvent.clientY ?? e.nativeEvent.pageY ?? 0 });
  const webDrag = Platform.OS === 'web' ? {
    onPointerDown: (e: PE) => {
      const p = pos(e);
      setDown({ ...p, id: e.nativeEvent.pointerId ?? 0 });
      (e.currentTarget as { setPointerCapture?: (id: number) => void })?.setPointerCapture?.(e.nativeEvent.pointerId ?? 0);
    },
    onPointerMove: (e: PE) => { if (down) { const p = pos(e); setDrag({ dx: p.x - down.x, dy: p.y - down.y }); } },
    onPointerUp: (e: PE) => {
      if (!down) return;
      const p = pos(e), dx = p.x - down.x, dy = p.y - down.y;
      setDown(null); setDrag({ dx: 0, dy: 0 });
      setView((v) => { const px = toPixels(v.center, v.zoom); return { ...v, center: toPoint(px.x - dx, px.y - dy, v.zoom) }; });
    },
    onPointerCancel: () => { setDown(null); setDrag({ dx: 0, dy: 0 }); },
  } : pan.panHandlers;

  const zoomBy = (d: number) => setView((v) => ({ ...v, zoom: Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, v.zoom + d)) }));

  // which picture squares cover the view
  const tiles: { key: string; uri: string; left: number; top: number }[] = [];
  if (width) {
    const px = toPixels(center, zoom);
    const left = px.x - drag.dx - width / 2, top = px.y - drag.dy - height / 2;
    const n = 2 ** zoom;
    for (let ty = Math.floor(top / TILE); ty <= Math.floor((top + height) / TILE); ty++) {
      if (ty < 0 || ty >= n) continue;
      for (let tx = Math.floor(left / TILE); tx <= Math.floor((left + width) / TILE); tx++) {
        const wx = ((tx % n) + n) % n;
        tiles.push({ key: `${zoom}/${ty}/${tx}`, uri: `${TILES}/${zoom}/${ty}/${wx}`, left: tx * TILE - left, top: ty * TILE - top });
      }
    }
  }

  const btn = (icon: 'add' | 'remove', label: string, d: number, disabled: boolean) => (
    <Pressable onPress={() => zoomBy(d)} disabled={disabled} accessibilityRole="button" accessibilityLabel={label}
      style={({ pressed }) => ({ width: 48, height: 48, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? c.chip : c.page, opacity: disabled ? 0.4 : 1 })}>
      <Ionicons name={icon} size={26} color={c.ink} />
    </Pressable>
  );

  return (
    <View style={{ height, borderRadius: 12, overflow: 'hidden', borderWidth: 1, borderColor: c.rule, backgroundColor: '#5b6b4f' }}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <View style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, ...({ touchAction: 'none', cursor: down ? 'grabbing' : 'grab', userSelect: 'none' } as object) }} {...(webDrag as object)}
        accessibilityLabel="Satellite map. Drag it to move the pin onto the course." testID="pin-map">
        {tiles.map((t) => (
          <Image key={t.key} source={{ uri: t.uri }} style={{ position: 'absolute', left: t.left, top: t.top, width: TILE, height: TILE }}
            cachePolicy="memory-disk" transition={0} onError={() => setFailed((f) => f + 1)} pointerEvents="none" draggable={false} />
        ))}
      </View>
      {/* the pin stays in the middle; the map moves under it */}
      <View pointerEvents="none" style={{ position: 'absolute', left: '50%', top: '50%', marginLeft: -18, marginTop: -36 }}>
        <Ionicons name="golf" size={36} color="#C0392B" style={{ textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 4 }} />
      </View>
      <View pointerEvents="none" style={{ position: 'absolute', left: '50%', top: '50%', marginLeft: -5, marginTop: -3, width: 10, height: 6, borderRadius: 5, backgroundColor: 'rgba(0,0,0,0.45)' }} />
      <View style={{ position: 'absolute', right: 10, top: 10, borderRadius: 10, overflow: 'hidden', borderWidth: 1, borderColor: c.rule }}>
        {btn('add', 'Zoom in', 1, zoom >= MAX_ZOOM)}
        <View style={{ height: 1, backgroundColor: c.rule }} />
        {btn('remove', 'Zoom out', -1, zoom <= MIN_ZOOM)}
      </View>
      {failed > 3 && tiles.length ? (
        <View pointerEvents="none" style={{ position: 'absolute', left: 10, right: 70, top: 10, padding: 10, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.92)' }}>
          <T kind="soft" style={{ color: '#3B2F22' }}>The map needs a signal. You can pick the town instead.</T>
        </View>
      ) : null}
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, bottom: 0, paddingHorizontal: 6, paddingVertical: 2, backgroundColor: 'rgba(255,255,255,0.75)', borderTopRightRadius: 6 }}>
        <T style={{ fontSize: 10, lineHeight: 13, color: '#333' }}>USGS The National Map</T>
      </View>
    </View>
  );
}
