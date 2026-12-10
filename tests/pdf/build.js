const path = require('path');
const SRC = '/home/claude/golf-log-native/src';
require('esbuild').build({
  entryPoints: ['harness.ts'], bundle: true, platform: 'node', outfile: 'out/harness.js', logLevel: 'warning',
  nodePaths: ['/home/claude/golf-log-native/node_modules'],
  plugins: [{ name: 'stubs', setup(b) {
    b.onResolve({ filter: /^@\/lib\/photos$/ }, () => ({ path: path.resolve('stubs/photos.js') }));
    b.onResolve({ filter: /^@\/lib\/supabase$/ }, () => ({ path: path.resolve('stubs/supabase.js') }));
    b.onResolve({ filter: /^expo-asset$/ }, () => ({ path: path.resolve('stubs/asset.js') }));
    b.onResolve({ filter: /\.ttf$/ }, (a) => ({ path: require.resolve(a.path, { paths: ['/home/claude/golf-log-native'] }), namespace: 'ttf' }));
    b.onLoad({ filter: /.*/, namespace: 'ttf' }, (a) => ({ contents: `module.exports = ${JSON.stringify(a.path)}`, loader: 'js' }));
    b.onResolve({ filter: /^@\// }, (a) => {
      const base = path.join(SRC, a.path.slice(2));
      for (const ext of ['.ts', '.tsx', '/index.ts']) if (require('fs').existsSync(base + ext)) return { path: base + ext };
    });
  } }],
}).catch(() => process.exit(1));
