// Supabase Edge Function: starts an order for a printed poster and returns a Stripe payment page.
// Deploy:  supabase functions deploy print-order
// Secrets: supabase secrets set STRIPE_SECRET_KEY=sk_live_... GELATO_API_KEY=... SITE_URL=https://your-site.netlify.app
import { createClient } from 'npm:@supabase/supabase-js@2';
import { handle } from './handler.ts';

Deno.serve((req) => {
  const url = Deno.env.get('SUPABASE_URL')!;
  const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } }, auth: { persistSession: false },
  });
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

  return handle(req, {
    stripeKey: Deno.env.get('STRIPE_SECRET_KEY'),
    gelatoKey: Deno.env.get('GELATO_API_KEY'),
    siteUrl: Deno.env.get('SITE_URL'),
    fetch,
    userId: async () => (await asUser.auth.getUser()).data.user?.id ?? null,
    switchOn: async () => !!(await admin.from('app_settings').select('print_orders').eq('id', 1).maybeSingle()).data?.print_orders,
    product: async (key) => (await admin.from('print_products').select('*').eq('key', key).maybeSingle()).data,
    pdfExists: async (path) => {
      const [folder, file] = path.split('/');
      const { data } = await admin.storage.from('prints').list(folder, { search: file, limit: 1 });
      return !!data?.some((f) => f.name === file);
    },
    insertOrder: async (row) => { const { error } = await admin.from('print_orders').insert(row); if (error) throw error; },
    setSession: async (id, session) => { await admin.from('print_orders').update({ stripe_session: session, updated_at: new Date().toISOString() }).eq('id', id); },
    dropOrder: async (id) => { await admin.from('print_orders').delete().eq('id', id).eq('status', 'awaiting_payment'); },
  });
});
