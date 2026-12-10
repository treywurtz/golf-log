// Supabase Edge Function: turns "describe the look you want" into a saved look for posters and books.
// Deploy:  supabase functions deploy design-look
// Secret:  supabase secrets set ANTHROPIC_API_KEY=sk-ant-...   (from console.anthropic.com; never put it in the app)
// Optional: supabase secrets set ANTHROPIC_MODEL=claude-haiku-5-5
// SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase automatically.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { handle } from './handler.ts';

Deno.serve((req) => {
  const url = Deno.env.get('SUPABASE_URL')!;
  // Acts as the signed-in person, so the database's own rules (and limits) apply.
  const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    auth: { persistSession: false },
  });
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  let userId = '';

  return handle(req, {
    apiKey: Deno.env.get('ANTHROPIC_API_KEY'),
    model: Deno.env.get('ANTHROPIC_MODEL') || 'claude-haiku-5-5',
    fetch,
    take: async () => {
      const { data: u, error: ue } = await asUser.auth.getUser();
      if (ue || !u.user) return { ok: false, error: 'not signed in' };
      userId = u.user.id;
      const { data, error } = await asUser.rpc('take_ai_design');
      if (error) return { ok: false, error: error.message };
      return data as { ok: boolean; reason?: string; used?: number };
    },
    refund: async () => {
      if (userId) await admin.rpc('refund_ai_design', { p_user: userId });
    },
    save: async (name, prompt, recipe) => {
      const { data, error } = await asUser.from('custom_looks').insert({ name, prompt, recipe }).select('id').single();
      if (error) throw new Error(error.message);
      return data.id as string;
    },
  });
});
