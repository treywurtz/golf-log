// Run after `expo export --platform web` (npm run build:web does both).
// Writes dist/sw.js: a list of every file in the website, so the phone keeps a copy of all of it
// and the app opens even with no signal. Each build gets a new version, so phones pick up updates.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DIST = path.join(__dirname, '..', 'dist');
const SKIP = new Set(['sw.js', '_redirects', '_headers', 'metadata.json']);

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    return d.isDirectory() ? walk(p) : [p];
  });
}

const files = walk(DIST)
  .map((p) => '/' + path.relative(DIST, p).split(path.sep).join('/'))
  .filter((f) => !SKIP.has(f.slice(1)) && !f.endsWith('.map'))
  .sort();

const hash = crypto.createHash('sha256');
for (const f of files) hash.update(f).update(fs.readFileSync(path.join(DIST, f)));
const version = hash.digest('hex').slice(0, 12);

const sw = fs.readFileSync(path.join(__dirname, 'sw-template.js'), 'utf8')
  .replace('__VERSION__', version)
  .replace('[/*__FILES__*/]', JSON.stringify(files, null, 2));
fs.writeFileSync(path.join(DIST, 'sw.js'), sw);

const kb = files.reduce((a, f) => a + fs.statSync(path.join(DIST, f)).size, 0) / 1024;
console.log(`Offline mode: ${files.length} files (${Math.round(kb)} KB) kept on the phone, version ${version}`);
