// Stripe calls this when someone pays (or gives up). On payment, the PDF goes to Gelato to be printed and shipped.
import { gelatoOrder, gelatoOrderBody, stripeSignatureOk, type ShipTo } from '../_shared/printing.ts';

export type Order = {
  id: string; user_id: string; product: string; pdf_path: string; status: string; ship_to: ShipTo; price_cents: number;
};

export type Deps = {
  webhookSecret: string | undefined;
  gelatoKey: string | undefined;
  order: (id: string) => Promise<Order | null>;
  /** Moves an order from one status to another; false if it wasn't in the "from" status (already handled). */
  move: (id: string, from: string, to: string, extra?: Record<string, unknown>) => Promise<boolean>;
  productUid: (key: string) => Promise<string | null>;
  fileUrl: (path: string) => Promise<string>;   // a download link Gelato can use (valid for days)
  fetch: typeof fetch;
  now?: () => number;
};

const ok = (msg = 'ok') => new Response(JSON.stringify({ received: msg }), { status: 200, headers: { 'Content-Type': 'application/json' } });

export async function handle(req: Request, d: Deps): Promise<Response> {
  if (req.method !== 'POST') return new Response('Use POST', { status: 405 });
  const payload = await req.text();
  if (!d.webhookSecret || !(await stripeSignatureOk(payload, req.headers.get('stripe-signature'), d.webhookSecret, d.now?.() ?? Date.now()))) {
    return new Response('bad signature', { status: 400 });
  }
  let ev: { type?: string; data?: { object?: Record<string, unknown> } };
  try { ev = JSON.parse(payload); } catch { return new Response('bad json', { status: 400 }); }
  const s = ev.data?.object || {};
  const orderId = String(s.client_reference_id || (s.metadata as Record<string, string> | undefined)?.order_id || '');

  if (ev.type === 'checkout.session.expired') {
    if (orderId) await d.move(orderId, 'awaiting_payment', 'cancelled');
    return ok('expired');
  }
  if (ev.type !== 'checkout.session.completed') return ok('ignored');
  if (s.payment_status !== 'paid') return ok('not paid yet');

  const order = orderId ? await d.order(orderId) : null;
  if (!order) return ok('unknown order');
  if (s.amount_total != null && Number(s.amount_total) !== order.price_cents) {
    await d.move(order.id, 'awaiting_payment', 'problem', { problem: `Paid ${s.amount_total}, expected ${order.price_cents}` });
    return ok('amount mismatch');
  }
  // Only the first "paid" message does anything; Stripe may send it more than once.
  if (!(await d.move(order.id, 'awaiting_payment', 'paid'))) return ok('already handled');

  try {
    if (!d.gelatoKey) throw new Error('GELATO_API_KEY is not set');
    const uid = await d.productUid(order.product);
    if (!uid) throw new Error(`No Gelato product for ${order.product}`);
    const body = gelatoOrderBody({ orderId: order.id, userId: order.user_id, productUid: uid, fileUrl: await d.fileUrl(order.pdf_path), shipTo: order.ship_to });
    const gid = await gelatoOrder(d.fetch, d.gelatoKey, body);
    await d.move(order.id, 'paid', 'sent_to_printer', { gelato_order_id: gid });
    return ok('sent');
  } catch (e) {
    // Paid but not sent: flag it so the owner can fix it or refund it in Stripe.
    const msg = e instanceof Error ? e.message : String(e);
    console.error(msg);
    await d.move(order.id, 'paid', 'problem', { problem: msg.slice(0, 500) });
    return ok('problem');
  }
}
