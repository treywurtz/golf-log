// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  { ignores: ['dist/*', '.expo/*', 'tests/*', 'scripts/sw-template.js', 'supabase/functions/design-look/*', 'supabase/functions/print-order/*', 'supabase/functions/stripe-webhook/*'] }, // Deno code, checked separately
]);
