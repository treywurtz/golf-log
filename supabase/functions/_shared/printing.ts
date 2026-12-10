// Ordering printed copies: checking the address, Stripe checkout and its signature, and the Gelato order.
// Plain web APIs only (fetch, crypto.subtle), so it runs in Supabase Edge Functions and in tests.

export type ShipTo = { name: string; line1: string; line2?: string; city: string; state: string; zip: string; email: string };

const US_STATES = new Set(('AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY PR').split(' '));

const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001F]/g, '').replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** Checks a US shipping address. Returns the cleaned address, or a message saying what to fix. */
export function checkAddress(raw: unknown): { ok: true; shipTo: ShipTo } | { ok: false; error: string } {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const a: ShipTo = {
    name: clean(r.name, 50), line1: clean(r.line1, 35), line2: clean(r.line2, 35), city: clean(r.city, 30),
    state: clean(r.state, 2).toUpperCase(), zip: clean(r.zip, 10), email: clean(r.email, 120).toLowerCase(),
  };
  if (a.name.split(' ').length < 2) return { ok: false, error: 'Add a first and last name.' };
  if (!a.line1) return { ok: false, error: 'Add the street address.' };
  if (!a.city) return { ok: false, error: 'Add the city.' };
  if (!US_STATES.has(a.state)) return { ok: false, error: 'Use the two-letter state, like KY.' };
  if (!/^\d{5}(-\d{4})?$/.test(a.zip)) return { ok: false, error: 'Check the ZIP code.' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a.email)) return { ok: false, error: 'Check the email address (for shipping updates).' };
  if (!a.line2) delete a.line2;
  return { ok: true, shipTo: a };
}

/* ---------------------------------------------------------------- Stripe */

/** Starts a Stripe Checkout page for one printed item. Returns its id and address. */
export async function stripeCheckout(o: {
  fetch: typeof fetch; key: string; orderId: string; name: string; cents: number; email: string; doneUrl: string; cancelUrl: string;
}) {
  const form = new URLSearchParams({
    mode: 'payment',
    'line_items[0][quantity]': '1',
    'line_items[0][price_data][currency]': 'usd',
    'line_items[0][price_data][unit_amount]': String(o.cents),
    'line_items[0][price_data][product_data][name]': o.name,
    client_reference_id: o.orderId,
    'metadata[order_id]': o.orderId,
    customer_email: o.email,
    success_url: o.doneUrl,
    cancel_url: o.cancelUrl,
  });
  const r = await o.fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${o.key}`, 'Content-Type': 'application/x-www-form-urlencoded', 'Idempotency-Key': `checkout-${o.orderId}` },
    body: form.toString(),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.url) throw new Error(`Stripe ${r.status}: ${j?.error?.message || 'no checkout url'}`);
  return { id: j.id as string, url: j.url as string };
}

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');

/** Checks the Stripe-Signature header, so nobody can fake a "paid" message. */
export async function stripeSignatureOk(payload: string, header: string | null, secret: string, now = Date.now(), toleranceSec = 300) {
  if (!header || !secret) return false;
  const parts = header.split(',').map((p) => p.split('=') as [string, string]);
  const t = parts.find(([k]) => k === 't')?.[1];
  const sigs = parts.filter(([k]) => k === 'v1').map(([, v]) => v);
  if (!t || !sigs.length || Math.abs(now / 1000 - Number(t)) > toleranceSec) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const want = hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${t}.${payload}`)));
  // compare without stopping at the first different character
  return sigs.some((s) => s.length === want.length && [...s].reduce((d, ch, i) => d | (ch.charCodeAt(0) ^ want.charCodeAt(i)), 0) === 0);
}

/* ---------------------------------------------------------------- Gelato */

export function gelatoOrderBody(o: {
  orderId: string; userId: string; productUid: string; fileUrl: string; shipTo: ShipTo; pageCount?: number;
}) {
  const parts = o.shipTo.name.split(' ');
  const last = parts.pop() || '';
  return {
    orderType: 'order',
    orderReferenceId: o.orderId,
    customerReferenceId: o.userId,
    currency: 'USD',
    items: [{
      itemReferenceId: `${o.orderId}-1`,
      productUid: o.productUid,
      quantity: 1,
      files: [{ type: 'default', url: o.fileUrl }],
      ...(o.pageCount ? { pageCount: o.pageCount } : {}),
    }],
    shipmentMethodUid: 'normal',
    shippingAddress: {
      firstName: parts.join(' ').slice(0, 25), lastName: last.slice(0, 25),
      addressLine1: o.shipTo.line1, ...(o.shipTo.line2 ? { addressLine2: o.shipTo.line2 } : {}),
      city: o.shipTo.city, postCode: o.shipTo.zip, state: o.shipTo.state, country: 'US', email: o.shipTo.email,
    },
  };
}

export async function gelatoOrder(f: typeof fetch, key: string, body: ReturnType<typeof gelatoOrderBody>) {
  const r = await f('https://order.gelatoapis.com/v4/orders', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-API-KEY': key }, body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.id) throw new Error(`Gelato ${r.status}: ${JSON.stringify(j).slice(0, 300)}`);
  return j.id as string;
}
