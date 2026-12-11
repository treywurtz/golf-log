// The same Supabase project as the web version, so accounts and rounds are shared.
// The publishable key is meant to be public.
export const SUPABASE_URL = 'https://ozztxmxururvljwtucvg.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_tA0xbvB6J3F6omrkQqBk6w_z3msSIqA';

// Where the privacy policy lives (the Netlify site). Fill in once the site has its address.
export const PRIVACY_URL = '';

// ---- Ads (off until you switch them on in the app's Friends tab → Owner settings) ----
// Your AdMob banner ad unit for iPhone, from admob.google.com (looks like ca-app-pub-123…/456…).
// While this is empty, no ads ever show in the real app (Google's test ads show in development builds only).
export const AD_UNIT_IOS = '';

// ---- Supporter purchase ----
// The product ID you create in App Store Connect → your app → In-App Purchases (Non-Consumable).
export const SUPPORTER_PRODUCT_ID = 'com.treygolflog.app.supporter';


// "Would you use Fairway Folio for more than golf?" (the card on the opening screen)
export const POLL_FIRST_AFTER_DAYS = 5;   // first asked on the 5th different day someone opens the app
export const POLL_SNOOZE_DAYS = 30;       // "Not now": ask again a month later
export const POLL_REASK_DAYS = 365;       // answered: ask again a year later (answers can change)
