import {
  endConnection, fetchProducts, finishTransaction, getAvailablePurchases, initConnection,
  purchaseErrorListener, purchaseUpdatedListener, requestPurchase, restorePurchases,
} from 'expo-iap';
import { SUPPORTER_PRODUCT_ID } from './config';

/** The Supporter purchase, through the App Store. A one-time, non-consumable purchase. */
export type SupporterOffer = { price: string } | null;

let connected: Promise<unknown> | null = null;
const connect = () => (connected ??= initConnection().catch((e) => { connected = null; throw e; }));

/** The price to show, or null if the App Store doesn't have the product (not set up yet). */
export async function loadOffer(): Promise<SupporterOffer> {
  try {
    await connect();
    const list = (await fetchProducts({ skus: [SUPPORTER_PRODUCT_ID], type: 'in-app' })) || [];
    const p = (list as { id?: string; productId?: string; displayPrice?: string }[]).find((x) => (x.id ?? x.productId) === SUPPORTER_PRODUCT_ID);
    return p?.displayPrice ? { price: p.displayPrice } : null;
  } catch {
    return null;
  }
}

/** Ask the App Store to buy it. Resolves true when it went through, false if cancelled. */
export async function buy(): Promise<boolean> {
  await connect();
  return new Promise<boolean>((resolve, reject) => {
    const ok = purchaseUpdatedListener(async (purchase) => {
      if (purchase.productId !== SUPPORTER_PRODUCT_ID) return;
      cleanup();
      try { await finishTransaction({ purchase, isConsumable: false }); } catch { /* finished next launch */ }
      resolve(true);
    });
    const err = purchaseErrorListener((e) => {
      cleanup();
      if (String((e as { code?: string }).code || '').toLowerCase().includes('cancel')) resolve(false);
      else reject(new Error((e as { message?: string }).message || 'The App Store couldn’t complete that.'));
    });
    function cleanup() { ok.remove(); err.remove(); }
    requestPurchase({ request: { apple: { sku: SUPPORTER_PRODUCT_ID } }, type: 'in-app' }).catch((e) => { cleanup(); reject(e); });
  });
}

/** For someone who bought it before (new phone, reinstall). True if a Supporter purchase was found. */
export async function restore(): Promise<boolean> {
  await connect();
  try { await restorePurchases(); } catch { /* still read what's there */ }
  const owned = (await getAvailablePurchases()) || [];
  return owned.some((p) => p.productId === SUPPORTER_PRODUCT_ID);
}

export function disconnect() {
  if (connected) { connected = null; endConnection().catch(() => {}); }
}
