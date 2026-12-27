// Makes small US rivers + towns files for the poster maps from Natural Earth / GeoNames data.
const fs = require('fs');
const out = process.argv[2];
const riversSrc = process.argv[3];

// --- towns: US places with 2,500+ people (enough for small-town labels when zoomed in)
const cities = require('all-the-cities');
const towns = cities
  .filter((c) => c.country === 'US' && c.population >= 2500 && /^PPL/.test(c.featureCode || ''))
  .map((c) => [c.name, c.adminCode, Math.round(c.loc.coordinates[0] * 1000) / 1000, Math.round(c.loc.coordinates[1] * 1000) / 1000, c.population])
  .sort((a, b) => b[4] - a[4]);
fs.writeFileSync(`${out}/us-towns.json`, JSON.stringify(towns));
console.log('towns', towns.length, (fs.statSync(`${out}/us-towns.json`).size / 1024).toFixed(0) + ' KB');

// --- rivers: lines inside the lower 48 + a margin, simplified
const g = JSON.parse(fs.readFileSync(riversSrc, 'utf8'));
const inBox = ([x, y]) => x > -126 && x < -65 && y > 24 && y < 50;
const r3 = (n) => Math.round(n * 1000) / 1000;
function simplify(line, tol) {
  const outL = [line[0]];
  for (let i = 1; i < line.length; i++) {
    const p = line[i], q = outL[outL.length - 1];
    if (Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) >= tol || i === line.length - 1) outL.push([r3(p[0]), r3(p[1])]);
  }
  return outL;
}
// The data is water areas (rivers drawn as thin shapes). Keep the outer ring of each shape in the US.
const lines = [];
const polys = g.geometries[0].type === 'MultiPolygon' ? g.geometries[0].coordinates : [g.geometries[0].coordinates];
let skipped = 0;
for (const poly of polys) {
  const ring = poly[0];
  if (!ring.some(inBox)) continue;
  const xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]);
  const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  if (span < 0.15) { skipped++; continue; } // ponds and specks
  const s2 = simplify(ring, 0.006);
  if (s2.length > 3) lines.push(s2);
}
console.log('skipped small', skipped);
fs.writeFileSync(`${out}/us-rivers.json`, JSON.stringify(lines));
console.log('river lines', lines.length, (fs.statSync(`${out}/us-rivers.json`).size / 1024).toFixed(0) + ' KB');

