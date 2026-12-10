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
| Posters & books (from My Log) | `src/app/print.tsx` |

**Renaming things:** every name the app shows for itself and its tabs
("My Log" is a placeholder) is in `src/lib/labels.ts`. The home-screen name
is `name` in `app.json`.

Data and syncing (works with no signal, photos included): `src/lib/store.tsx`.
Photos (pick, shrink to 1600 px + 400 px thumbnail, upload): `src/lib/photos.ts`.
Course lookup (GPS + OpenStreetMap): `src/lib/courses.ts`.
Supabase address and key: `src/lib/config.ts`.

## Database

Run these in Supabase → SQL Editor, in order, once each (both are safe to run again):

1. `supabase/1-setup.sql` — accounts, friend codes, friends, privacy rules (already run on the live project)
2. `supabase/2-life-events-and-photos.sql` — turns rounds into entries (golf or life event),
   adds photos + the private `photos` storage bucket, and the sharing defaults. Keeps existing rounds.
3. `supabase/3-ads-and-supporters.sql` — the app-wide ads switch (starts **off**), app owners,
   and the Supporter flag. After running it, run the last line in it with your email to make
   yourself the owner. The **Owner settings → Show ads** switch then appears in your Friends tab.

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
  next to names**, on purpose), highlights.
- **Golf book**: 8.5 × 11 in. Cover, "At a glance", a chapter per season with every round, notes and up to
  3 photos per round, and a "Played with" page at the end.
- **Yearbook**: 8.5 × 11 in. A chapter per year: life events photo-first (date, title, where, who, note),
  events without photos as short entries, and a "Golf in 2026" box for that year's rounds.
- Three looks for each: **Vintage** (tan and brown, like grandpa's), **Clubhouse** (green and gold), **Modern**.
- Options: title, a line under it, which years, photos, notes, private entries in or out.

The PDF is built inside the app (`src/print/`, using pdf-lib), so it comes out at the exact size on the
website and the iPhone alike. Browsers' own "Print → Save as PDF" can't be trusted with poster sizes on
iPhone Safari, which is why it doesn't use that. The website downloads the file; the app opens the share
sheet (Save to Files, Print, AirDrop…).

Files: `templates.ts` (colours and fonts of each look; add a look here), `poster.ts`, `books.ts`,
`kit.ts` (drawing helpers), `data.ts` (totals, dates), `deliver.ts` / `deliver.web.ts` (save or share).
`metro.config.js` exists only to make pdf-lib bundle correctly; don't delete it.

**Later, charging for printed copies:** `PRINT_ORDERS` in `src/lib/config.ts` is the switch (off).
The plan: the person pays for the printed copy, the app sends the same PDF and their address to a
print-on-demand service (Lulu's Print API for books, Printful or similar for posters), and the service
prints and ships it. You never print or mail anything. Physical goods are paid with a normal card
checkout (e.g. Stripe), not Apple in-app purchase. This needs a small server function to place orders,
which isn't built yet.

**Later, AI designs:** a person describes a look ("Augusta green, old-fashioned, best round big"), and
an AI fills in a design recipe (the same fields as in `templates.ts`). The poster maker draws it, so the
rules above still hold. Needs an Anthropic API key kept in a Supabase Edge Function (never in the app)
and a daily limit per person. Costs a small fraction of a cent per design with a small model.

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
