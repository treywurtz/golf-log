// Supabase Edge Function: Stripe tells us an order was paid; we send it to Gelato to print and ship.
// Deploy WITHOUT the sign-in check (Stripe isn't signed in to Fairway Folio; the Stripe signature is checked instead):
//   supabase functions deploy stripe-webhook --no-verify-jwt
// Secrets: supabase secrets set STRIPE_WEBHOOK_SECRET=whsec_... GELATO_API_KEY=...
// In Stripe → Developers → Webhooks, add https://<project>.supabase.co/functions/v1/stripe-webhook
// with the events checkout.session.completed and checkout.session.expired.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { handle } from './handler.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

Deno.serve((req) => handle(req, {
  webhookSecret: Deno.env.get('STRIPE_WEBHOOK_SECRET'),
  gelatoKey: Deno.env.get('GELATO_API_KEY'),
  fetch,
  order: async (id) => (await admin.from('print_orders').select('*').eq('id', id).maybeSingle()).data,
  move: async (id, from, to, extra = {}) => {
    const { data } = await admin.from('print_orders').update({ status: to, updated_at: new Date().toISOString(), ...extra })
      .eq('id', id).eq('status', from).select('id');
    return !!data?.length;
  },
  productUid: async (key) => (await admin.from('print_products').select('gelato_uid').eq('key', key).maybeSingle()).data?.gelato_uid || null,
  fileUrl: async (path) => {
    const { data, error } = await admin.storage.from('prints').createSignedUrl(path, 60 * 60 * 24 * 14);
    if (error || !data) throw new Error('Couldn’t make a download link for the PDF');
    return data.signedUrl;
  },
}));
