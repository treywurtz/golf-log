import { FunctionsHttpError } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';

export type PrintProduct = { key: string; name: string; kind: 'poster' | 'book'; price_cents: number; bleed_mm: number; active: boolean };
export type ShipTo = { name: string; line1: string; line2?: string; city: string; state: string; zip: string; email: string };
export type PrintOrder = {
  id: string; product: string; title: string; status: string; price_cents: number; created_at: string;
  ship_to: ShipTo; problem?: string | null; user_id?: string;
};

export const STATUS: Record<string, string> = {
  awaiting_payment: 'Waiting for payment',
  paid: 'Paid. Sending it to the printer',
  sent_to_printer: 'Paid. Being printed and shipped',
  shipped: 'Shipped',
  problem: 'Paid, but something went wrong. We’ll sort it out',
  cancelled: 'Not paid',
};

export const dollars = (c: number) => `$${(c / 100).toFixed(c % 100 ? 2 : 0)}`;

export async function loadProducts(): Promise<PrintProduct[]> {
  const { data, error } = await supabase.from('print_products').select('key, name, kind, price_cents, bleed_mm, active').eq('active', true);
  return error ? [] : ((data || []) as PrintProduct[]);
}

export async function loadOrders(): Promise<PrintOrder[]> {
  const { data, error } = await supabase.from('print_orders')
    .select('id, user_id, product, title, status, price_cents, created_at, ship_to, problem').order('created_at', { ascending: false }).limit(50);
  return error ? [] : ((data || []) as PrintOrder[]);
}

/** Uploads the print file and starts checkout. Returns the Stripe payment page to open. */
export async function placeOrder(o: { id: string; userId: string; product: string; title: string; pdf: Uint8Array; shipTo: ShipTo }) {
  const up = await supabase.storage.from('prints').upload(`${o.userId}/${o.id}.pdf`, o.pdf, { contentType: 'application/pdf', upsert: false });
  if (up.error) throw new Error('The print file didn’t upload. Check your connection and try again.');
  const { data, error } = await supabase.functions.invoke('print-order', { body: { orderId: o.id, product: o.product, title: o.title, shipTo: o.shipTo } });
  if (error) {
    let msg = 'Ordering isn’t reachable right now. Try again later.';
    if (error instanceof FunctionsHttpError) {
      try { msg = (await error.context.json())?.error || msg; } catch { /* keep it */ }
    }
    throw new Error(msg);
  }
  return data as { url: string; price_cents: number };
}
