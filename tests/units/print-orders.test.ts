import { handle as start } from '../../golf-log-native/supabase/functions/print-order/handler.ts';
import { handle as hook } from '../../golf-log-native/supabase/functions/stripe-webhook/handler.ts';
import { checkAddress, gelatoOrderBody, stripeSignatureOk } from '../../golf-log-native/supabase/functions/_shared/printing.ts';
import { createHmac } from 'crypto';

let pass = 0, fail = 0; const check = (l: string, ok: boolean, d = '') => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + l + (ok ? '' : '  ' + d)); };
const OID = '0b6f2a0e-1111-4c4c-9a9a-123456789abc', UID = 'user-1';
const addr = { name: 'Trey Smith', line1: '12 Madonna Ln', city: 'Cold Spring', state: 'ky', zip: '41076', email: 'Trey@Example.com' };

function world() {
  const w: any = { orders: {}, files: new Set([`${UID}/${OID}.pdf`]), stripeCalls: [], gelatoCalls: [], on: true, stripeDown: false, gelatoDown: false,
    products: { 'poster-large': { key: 'poster-large', name: 'Poster, 24 × 18 in', kind: 'poster', gelato_uid: 'flat_poster_18x24', price_cents: 4500, active: true },
                'poster-medium': { key: 'poster-medium', name: 'Poster, 16 × 12 in', kind: 'poster', gelato_uid: '', price_cents: 3200, active: false } } };
  w.fetch = async (url: string, init: any) => {
    if (url.includes('stripe.com')) { w.stripeCalls.push({ url, init }); return w.stripeDown ? new Response('{"error":{"message":"down"}}', { status: 500 }) : new Response(JSON.stringify({ id: 'cs_1', url: 'https://checkout.stripe.com/c/pay/cs_1' })); }
    if (url.includes('gelatoapis.com')) { w.gelatoCalls.push({ url, init }); return w.gelatoDown ? new Response('{"message":"bad file"}', { status: 400 }) : new Response(JSON.stringify({ id: 'gel-99' })); }
    throw new Error('unexpected ' + url);
  };
  w.startDeps = (over: any = {}) => ({
    stripeKey: 'sk_test', gelatoKey: 'gk', siteUrl: 'https://golflog.netlify.app/', fetch: w.fetch,
    userId: async () => UID, switchOn: async () => w.on, product: async (k: string) => w.products[k] || null,
    pdfExists: async (p: string) => w.files.has(p),
    insertOrder: async (row: any) => { if (w.orders[row.id]) throw new Error('dup'); w.orders[row.id] = { ...row, status: 'awaiting_payment' }; },
    setSession: async (id: string, s: string) => { w.orders[id].stripe_session = s; },
    dropOrder: async (id: string) => { if (w.orders[id]?.status === 'awaiting_payment') delete w.orders[id]; },
    ...over,
  });
  w.hookDeps = (over: any = {}) => ({
    webhookSecret: 'whsec_test', gelatoKey: 'gk', fetch: w.fetch,
    order: async (id: string) => w.orders[id] || null,
    move: async (id: string, from: string, to: string, extra: any = {}) => { const o = w.orders[id]; if (!o || o.status !== from) return false; Object.assign(o, { status: to, ...extra }); return true; },
    productUid: async (k: string) => w.products[k]?.gelato_uid || null,
    fileUrl: async (p: string) => `https://storage/sign/${p}?token=abc`,
    ...over,
  });
  return w;
}
const post = (b: any) => new Request('http://x', { method: 'POST', body: JSON.stringify(b) });
const signed = (ev: any, secret = 'whsec_test', t = Math.floor(Date.now() / 1000)) => {
  const body = JSON.stringify(ev);
  const sig = createHmac('sha256', secret).update(`${t}.${body}`).digest('hex');
  return new Request('http://x', { method: 'POST', body, headers: { 'stripe-signature': `t=${t},v1=${sig}` } });
};
const paid = (extra: any = {}) => ({ type: 'checkout.session.completed', data: { object: { client_reference_id: OID, payment_status: 'paid', amount_total: 4500, ...extra } } });

(async () => {
  // ---- addresses ----
  const a = checkAddress(addr) as any;
  check('address cleaned (state upper, email lower)', a.ok && a.shipTo.state === 'KY' && a.shipTo.email === 'trey@example.com');
  check('one-word name refused', !checkAddress({ ...addr, name: 'Trey' }).ok);
  check('bad state refused', !checkAddress({ ...addr, state: 'Kentucky' }).ok);
  check('bad zip refused', !checkAddress({ ...addr, zip: '4107' }).ok);
  check('ZIP+4 accepted', checkAddress({ ...addr, zip: '41076-1234' }).ok);
  const gb = gelatoOrderBody({ orderId: OID, userId: UID, productUid: 'u', fileUrl: 'f', shipTo: { ...a.shipTo, name: 'Mary Ann Van Dyke' } });
  check('Gelato name split: last word is last name', gb.shippingAddress.firstName === 'Mary Ann Van' && gb.shippingAddress.lastName === 'Dyke');
  check('Gelato order is US, normal shipping, one item', gb.shippingAddress.country === 'US' && gb.shipmentMethodUid === 'normal' && gb.items.length === 1 && gb.items[0].files[0].type === 'default');

  // ---- starting an order ----
  let w = world();
  let r = await start(post({ orderId: OID, product: 'poster-large', title: 'Trey’s Golf Log', shipTo: addr }), w.startDeps()); let j = await r.json();
  check('order starts and returns the Stripe page', r.status === 200 && j.url.startsWith('https://checkout.stripe.com') && w.orders[OID]?.stripe_session === 'cs_1', JSON.stringify(j));
  const form = new URLSearchParams(w.stripeCalls[0].init.body);
  check('price comes from the server, not the app', form.get('line_items[0][price_data][unit_amount]') === '4500');
  check('Stripe knows the order and comes back to the site', form.get('client_reference_id') === OID && form.get('success_url') === `https://golflog.netlify.app/order-done.html?order=${OID}`);
  check('order saved with cleaned address, awaiting payment', w.orders[OID].status === 'awaiting_payment' && w.orders[OID].ship_to.state === 'KY' && w.orders[OID].pdf_path === `${UID}/${OID}.pdf`);
  r = await start(post({ orderId: OID, product: 'poster-large', shipTo: addr }), w.startDeps());
  check('same order can’t start twice', r.status === 409);

  w = world(); r = await start(post({ orderId: OID, product: 'poster-large', shipTo: addr, price_cents: 1 }), w.startDeps());
  check('a price sent by the app is ignored', new URLSearchParams(w.stripeCalls[0].init.body).get('line_items[0][price_data][unit_amount]') === '4500');
  w = world(); r = await start(post({ orderId: OID, product: 'poster-medium', shipTo: addr }), w.startDeps());
  check('inactive product refused', r.status === 400 && !w.stripeCalls.length);
  w = world(); w.on = false; r = await start(post({ orderId: OID, product: 'poster-large', shipTo: addr }), w.startDeps());
  check('switched off: refused', r.status === 503 && !Object.keys(w.orders).length);
  w = world(); r = await start(post({ orderId: OID, product: 'poster-large', shipTo: addr }), w.startDeps({ stripeKey: undefined }));
  check('no keys: "not set up"', r.status === 503);
  w = world(); w.files.clear(); r = await start(post({ orderId: OID, product: 'poster-large', shipTo: addr }), w.startDeps());
  check('no uploaded PDF: refused', r.status === 400 && !Object.keys(w.orders).length);
  w = world(); r = await start(post({ orderId: '../other', product: 'poster-large', shipTo: addr }), w.startDeps());
  check('odd order id refused (no path tricks)', r.status === 400);
  w = world(); r = await start(post({ orderId: OID, product: 'poster-large', shipTo: addr }), w.startDeps({ userId: async () => 'someone-else' }));
  check('can’t order someone else’s PDF', r.status === 400 && !Object.keys(w.orders).length);
  w = world(); r = await start(post({ orderId: OID, product: 'poster-large', shipTo: { ...addr, zip: 'x' } }), w.startDeps()); j = await r.json();
  check('address problem explained', r.status === 400 && /ZIP/.test(j.error));
  w = world(); w.stripeDown = true; r = await start(post({ orderId: OID, product: 'poster-large', shipTo: addr }), w.startDeps());
  check('Stripe down: error, half-made order removed', r.status === 502 && !w.orders[OID]);

  // ---- Stripe says paid ----
  w = world(); await start(post({ orderId: OID, product: 'poster-large', shipTo: addr }), w.startDeps());
  r = await hook(new Request('http://x', { method: 'POST', body: JSON.stringify(paid()), headers: { 'stripe-signature': 't=1,v1=deadbeef' } }), w.hookDeps());
  check('forged "paid" message rejected', r.status === 400 && w.orders[OID].status === 'awaiting_payment' && !w.gelatoCalls.length);
  r = await hook(signed(paid(), 'wrong_secret'), w.hookDeps());
  check('wrong secret rejected', r.status === 400);
  r = await hook(signed(paid(), 'whsec_test', Math.floor(Date.now() / 1000) - 3600), w.hookDeps());
  check('old replayed message rejected', r.status === 400);
  r = await hook(signed(paid()), w.hookDeps());
  const g = JSON.parse(w.gelatoCalls[0]?.init.body || '{}');
  check('paid: sent to Gelato', r.status === 200 && w.orders[OID].status === 'sent_to_printer' && w.orders[OID].gelato_order_id === 'gel-99');
  check('Gelato gets the PDF link, product and address', g.items?.[0].productUid === 'flat_poster_18x24' && g.items[0].files[0].url.includes(`${UID}/${OID}.pdf`) && g.shippingAddress.city === 'Cold Spring' && w.gelatoCalls[0].init.headers['X-API-KEY'] === 'gk');
  r = await hook(signed(paid()), w.hookDeps());
  check('Stripe sending it twice prints only once', w.gelatoCalls.length === 1);

  w = world(); await start(post({ orderId: OID, product: 'poster-large', shipTo: addr }), w.startDeps()); w.gelatoDown = true;
  await hook(signed(paid()), w.hookDeps());
  check('Gelato refuses: marked as a problem with the reason', w.orders[OID].status === 'problem' && /Gelato 400/.test(w.orders[OID].problem));

  w = world(); await start(post({ orderId: OID, product: 'poster-large', shipTo: addr }), w.startDeps());
  await hook(signed(paid({ amount_total: 100 })), w.hookDeps());
  check('wrong amount paid: not printed, flagged', w.orders[OID].status === 'problem' && !w.gelatoCalls.length);

  w = world(); await start(post({ orderId: OID, product: 'poster-large', shipTo: addr }), w.startDeps());
  await hook(signed(paid({ payment_status: 'unpaid' })), w.hookDeps());
  check('not paid yet: nothing happens', w.orders[OID].status === 'awaiting_payment' && !w.gelatoCalls.length);
  await hook(signed({ type: 'checkout.session.expired', data: { object: { client_reference_id: OID } } }), w.hookDeps());
  check('gave up at checkout: cancelled', w.orders[OID].status === 'cancelled');
  await hook(signed(paid()), w.hookDeps());
  check('a cancelled order is never printed', !w.gelatoCalls.length);

  check('signature check accepts a real one', await stripeSignatureOk('{"a":1}', `t=${Math.floor(Date.now()/1000)},v1=${createHmac('sha256','s').update(`${Math.floor(Date.now()/1000)}.{"a":1}`).digest('hex')}`, 's'));
  console.log(`\n${pass}/${pass + fail} passed`);
})();
