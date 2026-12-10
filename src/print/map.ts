import { geoAlbersUsa, geoConicEqualArea, geoPath, type GeoProjection } from 'd3-geo';
import type { Feature, FeatureCollection, Geometry } from 'geojson';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import statesTopo from 'us-atlas/states-10m.json';
import type { Pdf } from './kit';

export type MapPoint = { lat: number; lon: number; name: string; rounds: number };

let STATES: FeatureCollection | null = null;
function states() {
  if (!STATES) {
    const topo = statesTopo as unknown as Topology<{ states: GeometryCollection }>;
    STATES = feature(topo, topo.objects.states) as unknown as FeatureCollection;
  }
  return STATES;
}

/** Only places inside the US map are drawn (the outline data is US states). */
export function onUsMap(p: { lat: number | null; lon: number | null }): p is { lat: number; lon: number } {
  return p.lat != null && p.lon != null && p.lat > 18 && p.lat < 72 && p.lon > -180 && p.lon < -64;
}

/** Picks a projection: the whole country if the courses are spread out, otherwise zoomed to their area. */
function projectionFor(pts: MapPoint[], w: number, h: number): GeoProjection {
  const lons = pts.map((p) => p.lon), lats = pts.map((p) => p.lat);
  const spanLon = Math.max(...lons) - Math.min(...lons), spanLat = Math.max(...lats) - Math.min(...lats);
  const lower48 = pts.every((p) => p.lat < 50 && p.lon > -125);
  if (lower48 && (spanLon > 14 || spanLat > 9)) {
    const lower48 = { ...states(), features: states().features.filter((f) => !['02', '15', '72', '78', '60', '66', '69'].includes(String(f.id))) };
    return geoAlbersUsa().fitExtent([[8, 8], [w - 8, h - 8]], lower48);
  }
  // Pad the area around the courses so neighbouring states give it context.
  const padLon = Math.max(2.2, spanLon * 0.45), padLat = Math.max(1.4, spanLat * 0.45);
  const midLat = (Math.max(...lats) + Math.min(...lats)) / 2;
  const box: Feature<Geometry> = {
    type: 'Feature', properties: {},
    // Corners go clockwise: d3 reads the other direction as "everything except this box".
    geometry: { type: 'Polygon', coordinates: [[
      [Math.min(...lons) - padLon, Math.min(...lats) - padLat], [Math.min(...lons) - padLon, Math.max(...lats) + padLat],
      [Math.max(...lons) + padLon, Math.max(...lats) + padLat], [Math.max(...lons) + padLon, Math.min(...lats) - padLat],
      [Math.min(...lons) - padLon, Math.min(...lats) - padLat],
    ]] },
  };
  return geoConicEqualArea().parallels([midLat - 3, midLat + 3]).rotate([-(Math.max(...lons) + Math.min(...lons)) / 2, 0])
    .fitExtent([[0, 0], [w, h]], box);
}

/** Draws state outlines and a dot per course (bigger dot = more rounds there), in the box at x, y. */
export function drawCourseMap(p: Pdf, pts: MapPoint[], x: number, y: number, w: number, h: number, scale = 1) {
  const t = p.t;
  if (!pts.length) return;
  const proj = projectionFor(pts, w, h);
  // Build plain "M x y L x y Z" paths (pdf-lib can't read d3's compact form).
  let d = '';
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const ctx = {
    moveTo: (a: number, b: number) => { d += `M ${r2(a)} ${r2(b)} `; },
    lineTo: (a: number, b: number) => { d += `L ${r2(a)} ${r2(b)} `; },
    closePath: () => { d += 'Z '; },
    arc: () => {}, beginPath: () => {},
  };
  const path = geoPath(proj, ctx as unknown as CanvasRenderingContext2D);
  const pathOf = (f: Feature) => { d = ''; path(f); return /NaN|Infinity/.test(d) ? '' : d.trim(); };
  p.rect(x, y, w, h, t.tile);
  p.clip(x, y, w, h, () => {
    for (const f of states().features) {
      const sp = pathOf(f);
      if (sp) p.svgPath(sp, x, y, { fill: t.paper, stroke: t.rule, width: 0.8 * scale });
    }
    const most = Math.max(...pts.map((q) => q.rounds));
    // Biggest dots first so small ones stay visible on top.
    for (const q of [...pts].sort((a, b) => b.rounds - a.rounds)) {
      const xy = proj([q.lon, q.lat]);
      if (!xy || !Number.isFinite(xy[0]) || !Number.isFinite(xy[1])) continue;
      const r = (4 + 7 * Math.sqrt(q.rounds / most)) * scale;
      p.dot(x + xy[0], y + xy[1], r, t.accent, t.paper, 1.2 * scale);
    }
  });
  p.rect(x, y, w, h, undefined, t.rule, 1 * scale);
}
