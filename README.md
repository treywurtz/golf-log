# Golf Log — iPhone app (and website)

The App Store version of Golf Log: golf rounds and life events, with photos,
friends and per-entry sharing. The same code builds the **website** (see
"The website" below), so there's one app to keep up, not two.

Built with Expo (SDK 58) and Expo Router. Screens live in `src/app/`:

| Screen | File |
|---|---|
| Sign in / create account / reset password | `src/app/sign-in.tsx` |
| Opening screen: "What are you tracking today?" + My Log button | `src/app/(tabs)/index.tsx` |
| My Log (golf + life events, filter, stats, search) | `src/app/(tabs)/mylog.tsx` |
| Friends' Feed (filter by friend) | `src/app/(tabs)/feed.tsx` |
| Friends (code, requests, sharing settings, account) | `src/app/(tabs)/friends.tsx` |
| "What are you tracking today?" (pop-up from My Log) | `src/app/new.tsx` |
| Log / edit a round (GPS courses, scores, photos) | `src/app/round.tsx` |
| Log / edit a life event (photos) | `src/app/event.tsx` |
| Full-screen photos | `src/app/photo.tsx` |
| Posters & books, AI looks, ordering prints (from My Log) | `src/app/print.tsx` |

**Renaming things:** every name the app shows for itself and its tabs
("My Log" is a placeholder) is in `src/lib/labels.ts`. The home-screen name
is `name` in `app.json`.

Data and syncing (works with no signal, photos included): `src/lib/store.tsx`.
Photos (pick, shrink to 1600 px + 400 px thumbnail, upload): `src/lib/photos.ts`.
Course lookup (GPS + OpenStreetMap): `src/lib/courses.ts`.
Supabase address and key: `src/lib/config.ts`.

## Database

Run these in Supabase → SQL Editor, in order, once each (all are safe to run again):

1. `supabase/1-setup.sql` — accounts, friend codes, friends, privacy rules (already run on the live project)
2. `supabase/2-life-events-and-photos.sql` — turns rounds into entries (golf or life event),
   adds photos + the private `photos` storage bucket, and the sharing defaults. Keeps existing rounds.
3. `supabase/3-ads-and-supporters.sql` — the app-wide ads switch (starts **off**), app owners,
   and the Supporter flag. After running it, run the last line in it with your email to make
   yourself the owner. The **Owner settings → Show ads** switch then appears in your Friends tab.
4. `supabase/4-ai-designs.sql` — saved looks, the 10-a-day limit, and the **AI designs** switch (starts **off**).
5. `supabase/5-print-orders.sql` — products and prices, orders, the private `prints` bucket, and the
   **Order prints** switch (starts **off**).

Every switch is in the app under Friends → **Owner settings**, which only owners see. Nothing new is
on until you turn it on, and nothing in 4 or 5 does anything until its keys are set up (below).

## Ads and the Supporter purchase (ready, switched off)

- **Where ads show:** only in the iPhone app, only in My Log, only once you scroll: a small
  banner just above the tab bar with an "Ad · Remove ads" link. Never on the opening screen, the
  forms, the photo viewer, the website, or for Supporters. Non-personalized only, so the app
  never shows Apple's "Allow tracking?" pop-up.
- **Turning ads on later** (when you need Supabase's $25/month plan):
  1. Make an AdMob account (admob.google.com), add the iPhone app, and create a Banner ad unit.
  2. In `app.json`, replace the two test `ca-app-pub-3940256099942544~…` app IDs with your
     AdMob app IDs. Put the banner's ad unit ID in `AD_UNIT_IOS` in `src/lib/config.ts`.
     Then build and release an update. Until `AD_UNIT_IOS` is filled in, no ads can show.
  3. Update the App Store privacy answers (see APP_STORE.md, "If ads are turned on").
  4. Flip **Owner settings → Show ads**. It takes effect the next time people open the app,
     with no app update needed. Flip it off the same way.
- **Supporter:** a one-time, non-consumable in-app purchase that removes ads for good, with
  "Restore an earlier purchase" for new phones. Create it in App Store Connect → your app →
  In-App Purchases → **Non-Consumable**, product ID `com.treygolflog.app.supporter`, price tier
  around $2.99. Until it exists, the Supporter card simply doesn't appear. It's iPhone-only.
  **Money from purchases goes to whoever owns the App Store developer account**, which is your
  friend's account while the app is published there. Agree on that, or transfer the app first.
- Ads and the App Store purchase need a real build (EAS). They don't run in Expo Go or on the website.

## Posters and books (free PDFs for now)

My Log → **Posters & books** makes a print-ready PDF from your own log:

- **Golf poster**: 24 × 18 in or 16 × 12 in (both standard frame sizes). Stat tiles, every course with
  rounds and best score, year by year, best rounds, everyone you played with (alphabetical, **no counts
  next to names**, on purpose), a **map of the courses** (US states; zooms to your area, or shows the whole
  country if you've played far apart; bigger dot = more rounds there; only courses picked from the nearby
  list have a position), and highlights. `src/print/map.ts`, using d3-geo and the us-atlas outlines.
- **Golf book**: 8.5 × 11 in. Cover, "At a glance", a chapter per season with every round, notes and up to
  3 photos per round, and a "Played with" page at the end.
- **Yearbook**: 8.5 × 11 in. A chapter per year: life events photo-first (date, title, where, who, note),
  events without photos as short entries, and a "Golf in 2026" box for that year's rounds.
- Nine looks for each: **Vintage** (tan and brown, like grandpa's), **Clubhouse** (green and gold), **Modern**,
  **Links Navy**, **Black & Gold** (dark; uses a lot of ink on a home printer), **Old Scorecard**,
  **Spring Green** (best round in big type), **Seaside**, **Desert** (total rounds in big type).
- Options: title, a line under it, which years, photos, notes, private entries in or out.

The PDF is built inside the app (`src/print/`, using pdf-lib), so it comes out at the exact size on the
website and the iPhone alike. Browsers' own "Print → Save as PDF" can't be trusted with poster sizes on
iPhone Safari, which is why it doesn't use that. The website downloads the file; the app opens the share
sheet (Save to Files, Print, AirDrop…).

Files: `templates.ts` (the built-in looks; add a look here), `poster.ts`, `books.ts`,
`kit.ts` (drawing helpers), `data.ts` (totals, dates, which entries go in), `looks.ts` (AI looks),
`orders.ts` (ordering prints), `deliver.ts` / `deliver.web.ts` (save or share).
`metro.config.js` exists only to make pdf-lib bundle correctly; don't delete it.

**Themed:** "Who's in it" picks people, so you can make *Rounds with Grandpa* or a yearbook of
*Times with Ana*. The title changes to match until you type your own.

## AI-designed looks (built, switched off)

In Posters & books, "Describe your own" lets someone type a style ("Augusta in April, best round big").
Claude (the small, cheap model) turns it into a **recipe**: colours, title font, border, capitals, and
which poster number to feature. The app draws the poster from the recipe, so layout rules (like no
per-person counts) always hold. Only the description is sent, never rounds, names or photos.
Looks are saved to the person's account (up to 20).

- Recipe and its safety checks (fixes unreadable colours): `supabase/functions/_shared/recipe.ts`
- The server function: `supabase/functions/design-look/` (the API key lives here, never in the app)
- Limit: 10 designs per person per day, set in `4-ai-designs.sql`. A failed AI call doesn't count.
- Cost: about $0.0005 per design with Claude Haiku 5.5.

**To turn it on:**
1. Run `supabase/4-ai-designs.sql`.
2. Make an account at console.anthropic.com (personal email), add a few dollars of credit, create an API key.
3. Install the Supabase CLI, then from this folder: `supabase login`, `supabase link --project-ref <your project ref>`,
   `supabase secrets set ANTHROPIC_API_KEY=sk-ant-...`, `supabase functions deploy design-look`.
4. In the app: Friends → Owner settings → **AI designs** on.

## Ordering printed posters (built, switched off)

When it's on, Posters & books shows **Order a printed poster** with your price. The person enters a US
address and pays on Stripe's page. Stripe tells the `stripe-webhook` function, which sends the PDF
(made with 4 mm of extra edge for trimming, "bleed") and the address to **Gelato**, which prints and
ships it. You never touch the poster. Paid orders that fail show up for you in Owner settings
("1 paid order needs you") with the reason; fix it in Gelato or refund it in Stripe.

Physical goods are paid through Stripe, not Apple in-app purchase. That's what Apple requires for
physical goods, and Apple takes no cut.

Money: the person pays your price (default $45 for 24 × 18, $32 for 16 × 12, shipping included; change
`price_cents` in the `print_products` table). Gelato charges you its cost. Stripe keeps its fee (about 3% plus 30¢).
Check Gelato's price for each product before setting yours.

- Checks and the Stripe/Gelato calls: `supabase/functions/_shared/printing.ts`
- Starting an order: `supabase/functions/print-order/`; after payment: `supabase/functions/stripe-webhook/`
- The page people land on after paying: `public/order-done.html`
- Security: prices only come from the database; the Stripe message's signature is checked; each payment
  is printed once even if Stripe sends it twice; a payment for the wrong amount is flagged, not printed.

**To turn it on:**
1. Run `supabase/5-print-orders.sql`.
2. **Gelato** (gelato.com, personal email): make an account, add a payment card, create an API key
   (Developer → API keys). In the product catalog, find the poster products (e.g. 18×24 in and 12×16 in,
   matte paper) and copy each **Product UID**.
3. In Supabase → Table Editor → `print_products`: paste each `gelato_uid`, set `price_cents`, set `active` to true.
4. **Stripe** (stripe.com): make an account. Developers → API keys → copy the secret key.
   Developers → Webhooks → add endpoint `https://<project>.supabase.co/functions/v1/stripe-webhook`
   with events `checkout.session.completed` and `checkout.session.expired`; copy its signing secret.
5. Secrets and deploy:
   ```
   supabase secrets set STRIPE_SECRET_KEY=sk_... STRIPE_WEBHOOK_SECRET=whsec_... GELATO_API_KEY=... SITE_URL=https://<your site>
   supabase functions deploy print-order
   supabase functions deploy stripe-webhook --no-verify-jwt
   ```
6. Test with Stripe's **test mode** keys first (card 4242 4242 4242 4242) and a Gelato **draft** order.
   Then switch to live keys.
7. In the app: Friends → Owner settings → **Order prints** on.

**Books next:** the order pipeline already handles books (`kind = 'book'` in `print_products`).
What's missing is a book layout that matches one of Gelato's photo-book sizes and page counts.
Pick the book product in Gelato first, then the book PDF can be sized to it.

## Reminders

Friends → **Reminders**: one for golf and one for life events, each off, daily, weekly (pick the day)
or monthly (1st, 15th or 28th), at 8 am, noon, 6 pm or 8 pm. They're set on the phone itself
(`src/lib/reminders.ts`, expo-notifications), so no server is involved and nothing leaves the phone.
Tapping one opens the right form. The website says reminders are in the iPhone app.

## The website

`npx expo export --platform web` builds the website into `dist/`. It includes
the privacy and help pages (`public/privacy.html`, `public/support.html`) and
can be added to an iPhone home screen. Drag the `dist` folder onto Netlify.

---

## 1. Try it on your iPhone

**Quickest: the preview website (no computer setup, no Apple account).**
The `golf-log-app-preview` folder is this same app built as a website.
Drag it onto Netlify Drop (app.netlify.com/drop) as its own site, then open
the address in Safari on your iPhone. It's the real screens talking to the
real Supabase, so accounts you make there are real. A few things look a
little different from the true iPhone app (the date is a text box instead
of the iOS date wheel, and pop-up confirmations are browser boxes).

**Expo Go (needs a computer with Node.js from nodejs.org).**
This project uses Expo SDK 58. Expo Go in the App Store only opens projects
on the SDK it was built for, and the SDK 58 version was still on its way to
the App Store in late 2026. If Expo Go says the project is "incompatible",
use the preview website instead, or `eas go` / a development build once the
Apple account is set up (section 2).

1. On your iPhone, install **Expo Go** from the App Store.
2. On the computer, open a terminal in this folder and run:
   ```
   npm install
   npx expo start
   ```
3. A QR code appears. Scan it with the iPhone camera and it opens in Expo Go.
   (Phone and computer must be on the same Wi-Fi. If it won't connect,
   stop it and run `npx expo start --tunnel` instead.)

Changes to the code show up on the phone within a second or two.

## 2. Build the real app (EAS, needs the Apple Developer account)

EAS builds the iPhone app in the cloud, so no Mac is needed.

1. Make a free account at expo.dev, then in this folder:
   ```
   npx eas-cli@latest login
   npx eas-cli@latest init          # links this folder to your Expo account
   ```
2. **One-time Apple setup with your friend** (he's the Account Holder):
   building needs an iPhone distribution certificate from his developer
   account. Easiest: he runs the first build himself, signed in to his Apple
   account when it asks:
   ```
   npx eas-cli@latest build --platform ios --profile production
   ```
   EAS saves the certificate on Expo's servers, so after that you can build
   on your own. (Another way: he creates an App Store Connect API "team key"
   and you add it with `npx eas-cli@latest credentials`.)
3. **Create the app in App Store Connect** (you, as App Manager):
   My Apps → + → New App → iOS, name "Golf Log" (or the name you pick),
   bundle ID `com.treygolflog.app`, SKU `golflog`.
   Copy its **Apple ID** (a number under App Information) into `eas.json`
   where it says `FILL_IN_AFTER_CREATING_THE_APP_IN_APP_STORE_CONNECT`.
4. Build and send to TestFlight:
   ```
   npx eas-cli@latest build --platform ios --profile production --auto-submit
   ```
   It shows up in TestFlight 10–15 minutes after the upload. Add yourself
   and friends as testers there.

## 3. Before submitting for review

- Put the website online (the privacy policy is `/privacy.html` on it), replace
  `CONTACT_EMAIL` in `public/privacy.html` and `public/support.html`, and set
  `PRIVACY_URL` in `src/lib/config.ts`.
- Fill in the listing from `APP_STORE.md`.
- Make a **demo account** for Apple's reviewer (an email + password with a
  few rounds and a friend), and put it in the review notes.
- Check the bundle ID `com.treygolflog.app` is the one you want. It can't be
  changed after the first upload.

## Checks

```
npx tsc --noEmit     # type check
npx expo lint        # lint
```

## Tests

`tests/` holds what was run to check the app. They were run in a Linux sandbox, so some paths
inside them point at `/home/claude/...`; change those to run them elsewhere.

- `tests/browser/native_test2.py`: an 88-step walkthrough of the website build in a real browser
  (Playwright), against `fake_supabase2.py`, a stand-in for Supabase, Stripe and the AI. Covers sign-up,
  rounds, life events, photos, offline saving, friends' privacy, sharing, ads and AI switches,
  posters and books (sizes, photos, themes, private entries), AI looks, ordering a poster, account deletion.
  Run `npx expo export --platform web` first.
- `tests/units/`: the AI designer, ordering and payments (forged and repeated Stripe messages, wrong
  amounts, Gelato failures), and reminders, each with stand-ins for outside services. Bundle with esbuild, run with Node.
- `tests/sql/`: the database privacy rules, run on a local Postgres with `0-mock-supabase.sql` standing in
  for Supabase's sign-in and storage.
- `tests/pdf/`: makes every product in every look from sample data, to look at.
