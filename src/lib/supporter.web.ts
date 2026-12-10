/** The website can't take App Store purchases, so the Supporter option is iPhone-only. */
export type SupporterOffer = { price: string } | null;
export async function loadOffer(): Promise<SupporterOffer> { return null; }
export async function buy(): Promise<boolean> { return false; }
export async function restore(): Promise<boolean> { return false; }
export function disconnect() {}
