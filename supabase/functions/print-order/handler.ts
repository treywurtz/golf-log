// Starts an order for a printed copy: checks everything, saves the order, and returns a Stripe payment page.
import { checkAddress, stripeCheckout, type ShipTo } from '../_shared/printing.ts';

export type Product = { key: string; name: string; kind: 'poster' | 'book'; gelato_uid: string; price_cents: number; active: boolean };

export type Deps = {
  stripeKey: string | undefined;
  gelatoKey: string | undefined;
  siteUrl: string | undefined;     // the website, where the "thanks" page lives
  userId: () => Promise<string | null>;
  switchOn: () => Promise<boolean>;
  product: (key: string) => Promise<Product | null>;
  pdfExists: (path: string) => Promise<boolean>;
  insertOrder: (row: { id: string; user_id: string; product: string; title: string; pdf_path: string; price_cents: number; ship_to: ShipTo }) => Promise<void>;
  setSession: (orderId: string, session: string) => Promise<void>;
  dropOrder: (orderId: string) => Promise<void>;
  fetch: typeof fetch;
};

export const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function handle(req: Request, d: Deps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return reply(405, { error: 'Use POST.' });
  if (!d.stripeKey || !d.gelatoKey || !d.siteUrl) return reply(503, { error: 'Ordering prints isn’t set up yet.' });

  const uid = await d.userId();
  if (!uid) return reply(401, { error: 'Please sign in again.' });
  if (!(await d.switchOn())) return reply(503, { error: 'Ordering prints is switched off right now.' });

  let body: Record<string, unknown> = {};
  try { body = await req.json(); } catch { /* checked below */ }
  const orderId = String(body.orderId || '');
  if (!UUID.test(orderId)) return reply(400, { error: 'Something’s off with this order. Make the PDF again.' });

  const product = await d.product(String(body.product || ''));
  if (!product || !product.active || !product.gelato_uid) return reply(400, { error: 'That size can’t be ordered yet.' });

  const addr = checkAddress(body.shipTo);
  if (!addr.ok) return reply(400, { error: addr.error });

  // The PDF must already be uploaded, in this person's own folder.
  const pdfPath = `${uid}/${orderId}.pdf`;
  if (!(await d.pdfExists(pdfPath))) return reply(400, { error: 'The PDF didn’t upload. Try again.' });

  const title = typeof body.title === 'string' ? body.title.slice(0, 80) : '';
  try {
    await d.insertOrder({ id: orderId, user_id: uid, product: product.key, title, pdf_path: pdfPath, price_cents: product.price_cents, ship_to: addr.shipTo });
  } catch {
    return reply(409, { error: 'This order was already started. Make the PDF again to order another.' });
  }

  const site = d.siteUrl.replace(/\/$/, '');
  try {
    const s = await stripeCheckout({
      fetch: d.fetch, key: d.stripeKey, orderId, name: `${product.name}${title ? ` — ${title}` : ''}`.slice(0, 120),
      cents: product.price_cents, email: addr.shipTo.email,
      doneUrl: `${site}/order-done.html?order=${orderId}`, cancelUrl: `${site}/order-done.html?order=${orderId}&cancelled=1`,
    });
    await d.setSession(orderId, s.id);
    return reply(200, { url: s.url, price_cents: product.price_cents });
  } catch (e) {
    console.error(e);
    await d.dropOrder(orderId);
    return reply(502, { error: 'Couldn’t open the payment page. Try again in a minute.' });
  }
}
