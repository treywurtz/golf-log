# Golf Log — iPhone app

The App Store version of Golf Log. It uses the **same Supabase project** as the
web version, so accounts, rounds and friends are shared between them.

Built with Expo (SDK 58) and Expo Router. Screens live in `src/app/`:

| Screen | File |
|---|---|
| Sign in / create account / reset password | `src/app/sign-in.tsx` |
| My Rounds (stats, seasons, search) | `src/app/(tabs)/index.tsx` |
| Friends' Rounds (feed, filter by friend) | `src/app/(tabs)/feed.tsx` |
| Friends (code, requests, account, delete account) | `src/app/(tabs)/friends.tsx` |
| Log / edit a round (GPS courses, scores, note) | `src/app/round.tsx` |

Data and syncing (works with no signal, catches up later): `src/lib/store.tsx`.
Course lookup (GPS + OpenStreetMap): `src/lib/courses.ts`.
Supabase address and key: `src/lib/config.ts`.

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

- Put the privacy policy online (it's `privacy.html` in the web folder) and
  set `PRIVACY_URL` in `src/lib/config.ts`.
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
