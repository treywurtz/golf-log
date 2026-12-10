// The logic of the design-look function, kept free of Deno so it can be tested anywhere.
import { normalizeRecipe, RECIPE_TOOL, SYSTEM_PROMPT, type Recipe } from '../_shared/recipe.ts';

export type Deps = {
  apiKey: string | undefined;
  model: string;
  /** Uses up one of today's designs for the signed-in person; checks the switch too. */
  take: () => Promise<{ ok: boolean; reason?: string; used?: number; error?: string }>;
  /** Gives the design back if the AI failed. */
  refund: () => Promise<void>;
  /** Saves the look for the signed-in person and returns its id. */
  save: (name: string, prompt: string, recipe: Recipe) => Promise<string>;
  fetch: typeof fetch;
};

export const DAILY_LIMIT = 10;

export const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

export async function handle(req: Request, deps: Deps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return reply(405, { error: 'Use POST.' });

  let prompt = '';
  try {
    const body = await req.json();
    prompt = typeof body?.prompt === 'string' ? body.prompt.trim().slice(0, 300) : '';
  } catch { /* handled below */ }
  if (prompt.length < 3) return reply(400, { error: 'Describe the look you want in a few words.' });

  if (!deps.apiKey) return reply(503, { error: 'AI designs aren’t set up yet.' });

  const credit = await deps.take();
  if (credit.error) return reply(401, { error: 'Please sign in again.' });
  if (!credit.ok) {
    return credit.reason === 'off'
      ? reply(503, { error: 'AI designs are switched off right now.' })
      : reply(429, { error: `That’s all ${DAILY_LIMIT} designs for today. Try again tomorrow.` });
  }

  let raw: unknown;
  try {
    const r = await deps.fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': deps.apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: deps.model,
        max_tokens: 800,
        system: SYSTEM_PROMPT,
        tools: [RECIPE_TOOL],
        tool_choice: { type: 'tool', name: RECIPE_TOOL.name },
        messages: [{ role: 'user', content: `The look I want: ${prompt}` }],
      }),
    });
    if (!r.ok) throw new Error(`AI ${r.status}: ${(await r.text()).slice(0, 200)}`);
    const data = await r.json();
    raw = (data?.content || []).find((c: { type?: string }) => c?.type === 'tool_use')?.input;
    if (!raw) throw new Error('AI gave no look');
  } catch (e) {
    console.error(e);
    await deps.refund();
    return reply(502, { error: 'The designer didn’t answer. Try again in a minute; that one didn’t count.' });
  }

  const recipe = normalizeRecipe(raw);
  try {
    const id = await deps.save(recipe.name, prompt, recipe);
    return reply(200, { look: { id, name: recipe.name, prompt, recipe }, left: Math.max(0, DAILY_LIMIT - (credit.used ?? 0)) });
  } catch (e) {
    const msg = e instanceof Error ? e.message : '';
    return reply(409, { error: /20 looks/.test(msg) ? 'You can keep up to 20 looks. Delete one first.' : 'Couldn’t save the look. Try again.' });
  }
}
