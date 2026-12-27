const fs = require('fs');
const { feature } = require('topojson-client');
const t = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const out = process.argv[3];
const r3 = (n) => Math.round(n * 1000) / 1000;
const grab = (name) => {
  const fc = feature(t, t.objects[name]);
  const lines = [];
  for (const f of fc.features) {
    const g = f.geometry; if (!g) continue;
    const parts = g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : g.type === 'Polygon' ? [g.coordinates[0]] : g.type === 'MultiPolygon' ? g.coordinates.map((p) => p[0]) : [];
    for (const ln of parts) if (ln.some(([x, y]) => x > -126 && x < -65 && y > 24 && y < 50)) lines.push(ln.map(([x, y]) => [r3(x), r3(y)]));
  }
  return lines;
};
const rivers = grab('rivers'), lakes = grab('lakes');
fs.writeFileSync(`${out}/us-rivers.json`, JSON.stringify({ rivers, lakes }));
console.log('rivers', rivers.length, 'lakes', lakes.length, (fs.statSync(`${out}/us-rivers.json`).size / 1024).toFixed(0) + ' KB');
