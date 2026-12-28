# Fairway Folio

A logbook for your golf rounds: the course (found by GPS), who you played with, the score, a note and
photos, plus friends, posters and books. It's a **website you pin to your iPhone's home screen**, where it
opens full screen like an app and **works with no signal** (offline mode). Life events are built but
switched off for now: Fairway Folio is golf only, and asks people now and then what else they'd log.

The same code can also become an App Store app later, if it ever needs to (sections 1–3 near the end).

Built with Expo (SDK 58) and Expo Router. Screens live in `src/app/`:

| Screen | File |
|---|---|
| Sign in / create account / reset password | `src/app/sign-in.tsx` |
| Opening screen: "Played a round?" (or "What are you tracking today?" with life events on), Folio, the question card | `src/app/(tabs)/index.tsx` |
| Folio, your log (golf + life events, filter, stats, search) | `src/app/(tabs)/mylog.tsx` |
| Friends' Feed (filter by friend) | `src/app/(tabs)/feed.tsx` |
| Friends (code, requests, sharing settings, account) | `src/app/(tabs)/friends.tsx` |
| "What are you tracking today?" (pop-up from Folio) | `src/app/new.tsx` |
| Log / edit a round (GPS courses, scores, photos) | `src/app/round.tsx` |
| Log / edit a life event (photos) | `src/app/event.tsx` |
| Full-screen photos | `src/app/photo.tsx` |
| Posters & books, AI looks, ordering prints (from Folio) | `src/app/print.tsx` |
| "Would you use Fairway Folio for more than golf?" (from Friends) | `src/app/more.tsx` |

**Renaming things:** every name the app shows for itself and its tabs (Fairway Folio; the Folio tab)
is in `src/lib/labels.ts`. The home-screen name is in `public/index.html` and `public/manifest.json`. The home-screen name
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
6. `supabase/6-golf-first.sql` — the **Life events** switch (starts **off**: golf only), the answers to
   "more than golf?", and `ping()` for keeping the free project awake.
7. `supabase/7-holes-in-one.sql` — the **Hole-in-one!** switch on rounds. (Run this before people use the
   new version: saving a round needs it.)
8. `supabase/8-season-summaries.sql` — **season summaries**: from November through February the home screen
   asks "How was your 2026 season?". The answer shows at the top of that year in the Folio and goes in the
   golf books. Only the writer can see it. (Until this is run, summaries stay on the phone and say so.)
9. `supabase/9-posters-switch.sql` — the **Posters & books** switch (starts **off**: hidden from everyone but
   owners, who can keep working on them). Until this is run, Posters & books stay hidden for everyone but owners.

Every switch is in the app under Friends → **Owner settings**, which only owners see. Nothing new is
on until you turn it on, and nothing in 4 or 5 does anything until its keys are set up (below).

## Ads and the Supporter purchase (ready, switched off; App Store app only)

These use Apple and Google phone-app tools, so they only work in the App Store app, not on the website.

- **Where ads show:** only in the iPhone app, only in Folio, only once you scroll: a small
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

Folio → **Posters & books** makes a print-ready PDF from your own log:

- **Golf poster**: 24 × 18 in or 16 × 12 in (both standard frame sizes). Stat tiles, every course with
  rounds and best score, year by year, best rounds, everyone you played with (alphabetical, **no counts
  next to names**, on purpose), a **map of the courses** (US states; zooms to your area, or shows the whole
  country if you've played far apart; bigger dot = more rounds there; only courses picked from the nearby
  list have a position), and highlights. `src/print/map.ts`, using d3-geo and the us-atlas outlines.
- **Golf book**: 8.5 × 11 in. Cover, "At a glance", a chapter per season with every round, notes and up to
  3 photos per round, and a "Played with" page at the end.
- **Yearbook**: 8.5 × 11 in. A chapter per year: life events photo-first (date, title, where, who, note),
  events without photos as short entries, and a "Golf in 2026" box for that year's rounds.
- Posters also have **The Original** (below). Nine looks for each: **Vintage** (tan and brown, like grandpa's), **Clubhouse** (green and gold), **Modern**,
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

**The Original** (the first look for posters, and the one picked to start): the poster Trey made for his
grandpa, rebuilt for anyone's log. Landscape, 28 × 22 in like Grandpa's (or 14 × 11). It has:
- "1999 · TREY'S FAIRWAY FOLIO · 2026" across the top, "856 Rounds", and a row of totals (holes-in-one,
  courses, states, career best, rounds under 80 (or 90), career average)
- the **Register of Courses**, numbered by rounds played; the map's flags carry the same numbers
- a vintage **map** of home courses (state lines, major rivers and lakes, towns, big cities in capitals,
  a compass), sized to fit 85% of rounds within 35+ miles of the most-played course. Farther courses go in
  **Further afield** boxes. Only courses picked from the nearby list have a map position. No highways
  (there's no free nationwide road data small enough); Grandpa's hand-drawn roads were for his area only.
- a **career best** banner, the **holes-in-one** (marked with the switch on the golf form), and round cards
  with the player's own notes (the best round of each season that has a note, then the longest notes)
- optional **Rounds with ___** (like "Rounds with Grandma"): how many, the best together, two notes
- the **Career Scorecard**, season by season, with the best season and best rounds in red
Code: `src/print/original.ts`. Map data: `src/print/mapdata/` (Natural Earth and GeoNames; the poster credits them).
Ordering printed copies isn't set up for The Original's sizes yet (it can be made and printed anywhere as a PDF).

**The Original golf book** (the first look for the golf book): the book Trey printed for his grandpa, 8.5 × 11.
Cover with the newest photo, an optional note on the first page (first line = heading, last line = signature),
By the Numbers, up to 8 photos, Contents with page numbers, an optional "Rounds with ___" chapter, then a chapter
per season: stats, the last note of the season, the best round in a box, courses (with counts) and who they played
with (no counts), and every round with Out / In / Total boxes. It ends with the Register of Courses and Playing
Partners (alphabetical, no counts). Code: `src/print/originalBook.ts`. Notes use Crimson Text, like the printed book.

**Years:** "All years", or tap just the years you want (2019 and 2022, say) for any poster or book.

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

## Golf only, and asking what's next

With **Owner settings → Life events** off (the start), life events are hidden everywhere: the opening screen
shows just Golf round and Folio, "Log something" goes straight to the golf form, and the yearbook, life
sharing and life reminders are hidden. Nothing is deleted; switching it on brings it all back at once.

**The question:** a card on the opening screen (never a pop-up) asks "Would you use Fairway Folio for more than
golf?": life events, a list of sports, "something else", or "just golf, thanks".
- First asked on the **5th different day** someone opens the app.
- **Not now:** asked again **30 days** later. **Answered:** asked again **a year** later, with their answer filled in.
- Anyone can answer or change their answer any time: Friends → **Tell us what you'd log**.
- You see the totals (counts only, never who said what) in Owner settings → **What people want next**.
- Change the timing in `src/lib/config.ts` (`POLL_...`) or the sports list in `src/lib/pollPlan.ts`.

## Reminders

Friends → **Reminders**: one for golf and one for life events, each off, daily, weekly (pick the day)
or monthly (1st, 15th or 28th), at 8 am, noon, 6 pm or 8 pm. They're set on the phone itself
(`src/lib/reminders.ts`, expo-notifications), so no server is involved and nothing leaves the phone.
Tapping one opens the right form. **The website doesn't show reminders**: a pinned website can't schedule
them on its own. (iPhones can show notifications from pinned websites, but that needs a small server
piece; not built.)

## Putting it online (GitHub + Render, like the family calendar)

The code lives on GitHub at **treywurtz/golf-log**. Render builds and hosts it as a free **static site**,
which never sleeps (unlike Render's free web services), so there's no wake-up wait. Every change pushed
to GitHub goes live by itself a couple of minutes later. The settings are in `render.yaml`.

**One-time setup on Render:**
1. render.com → **New** → **Blueprint** → pick the **golf-log** repository → **Apply**.
   (Or New → Static Site: build command `npm ci && npm run build:web`, publish directory `dist`,
   and a rewrite rule from `/*` to `/index.html`.)
2. When the first build finishes, Render shows the address, like `https://fairway-folio.onrender.com`.

**Then in Supabase** (Authentication → URL Configuration): set **Site URL** to that address, and add it
under Redirect URLs. That's where "forgot password" emails send people.

**Forgot-password emails through Brevo** (Supabase's own email service only sends a few an hour):
Supabase → Authentication → Emails → **SMTP Settings** → turn on custom SMTP:
- Host `smtp-relay.brevo.com`, port `587`
- Username and password: Brevo → **SMTP & API** → SMTP tab (the SMTP login and an SMTP key)
- Sender email: the Gmail you use for this (verified as a sender in Brevo), sender name `Fairway Folio`

**Keeping Supabase awake with cron-job.org** (free Supabase projects pause after a week with little use):
make a daily job that calls
`https://<your project>.supabase.co/rest/v1/rpc/ping`
with the request header `apikey: <your publishable key>` (the one in `src/lib/config.ts`). Script 6 adds `ping()`.

**On the iPhone:** open the address in Safari → Share → **Add to Home Screen**. It opens full screen with
the Fairway Folio icon.

**Building it yourself** (Render does this for you): `npm run build:web` makes the website in `dist/`,
including offline mode. It includes the privacy, help and "order done" pages from `public/`.

### Offline mode

The first time someone opens the site with signal, their phone keeps a copy of the whole app (about 5 MB).
After that it opens even with no signal at the course: rounds and photos are saved on the phone and sent
when there's signal again. Opening the app tries the internet for 3 seconds to get the newest version,
then uses the copy on the phone.
- `scripts/make-offline.js` lists every file of the build in `dist/sw.js` (the offline helper) after each build.
- `scripts/sw-template.js` is how the offline helper behaves.
- `public/index.html` is the website's start page: home-screen name, icon and full-screen settings.

## Later, only if it takes off: the App Store app

The same code builds a real iPhone app (and the pieces that only work there: reminders, ads, the Supporter
purchase). It costs $99 a year for an Apple Developer account. The steps below are kept for then.

---

## 1. Try it on your iPhone

**Quickest: the website** (see "Putting it online"). It's the same screens and the same Supabase.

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
   My Apps → + → New App → iOS, name "Fairway Folio" (or the name you pick),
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

- `tests/browser/native_test2.py`: a 158-step walkthrough of the website build in a real browser
  (Playwright), against `fake_supabase2.py`, a stand-in for Supabase, Stripe and the AI. Covers sign-up,
  rounds, life events, photos, offline saving, friends' privacy, sharing, ads and AI switches,
  posters and books (sizes, photos, themes, private entries), AI looks, ordering a poster, account deletion.
  Run `npx expo export --platform web` first.
- `tests/units/`: the AI designer, ordering and payments (forged and repeated Stripe messages, wrong
  amounts, Gelato failures), and reminders, each with stand-ins for outside services. Bundle with esbuild, run with Node.
- `tests/sql/`: the database privacy rules, run on a local Postgres with `0-mock-supabase.sql` standing in
  for Supabase's sign-in and storage.
- `tests/pdf/`: makes every product in every look from sample data, to look at.


## The course list (every round gets a spot on the map)

The golf form searches every named US golf course in OpenStreetMap (`public/data/us-courses.json`, about 13,000),
built into the website so search and "Find courses near me" work with no signal. If a course isn't listed,
"My course isn't listed" keeps the name and either drops a pin on a satellite map (`src/components/PinMap.tsx`,
pictures from USGS The National Map: public domain, free, needs a signal) or places the round at the town it's in (`public/data/us-towns.json`,
GeoNames). New rounds can't be saved without a spot. Rounds logged before this show a "no spot on the map" note
in the Folio; the Fix screen (`/places`) matches each course once for all its rounds.

The list is rebuilt by the **Course list** GitHub Action (`.github/workflows/course-list.yml`) on the 3rd of every
month, or any time from GitHub → Actions → Course list → Run workflow. It saves the new list here, and Render
publishes it with the next deploy. Script: `scripts/build-course-list.js`.
