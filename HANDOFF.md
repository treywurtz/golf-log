# Fairway Folio: handoff to a new Claude account

The code is on GitHub at **treywurtz/golf-log** (connect it in the new Claude account), or upload
`golf-log-iphone-app.zip`. Then say: "Read HANDOFF.md and pick up where we left off."

Last updated: December 11, 2026.

---

## What this is

Trey's own logbook app, modeled on his grandpa's golf log. Grandpa kept every round he played since 1999:
the course, who he played with, the score. Trey made him a poster and a book from it for Christmas 2026.
This app lets Trey (and later anyone) keep the same kind of record.

- **Golf rounds:** course (GPS finds nearby courses), city/state, who you played with, front/back/total, a note, photos.
- **Life events:** what happened, date, who was there, where, a note, photos. **Built, but switched off: golf only for now.**
- **Friends:** see what each friend chooses to share.
- **Posters & books:** turn your log into a print-ready PDF; design your own look with AI; order a printed poster.
- **Reminders:** daily, weekly or monthly nudges. These only work in an App Store app, so the website hides them.

**Goal (changed Dec 11):** a **website pinned to the iPhone home screen**, ready by **March/April 2027**
(when Trey golfs outside again). **No App Store app unless it gets really popular.** That saves the $99/year
and Apple review. The App Store steps are kept in the README for later; the friend's developer account isn't needed now.

**Hosting (Dec 11): the same services as Trey's family-calendar website.**
- **GitHub:** treywurtz/golf-log holds the code.
- **Render:** a free static site that never sleeps. `render.yaml` holds its settings.
- **Supabase:** stays as the database, logins and photo storage. Not Turso: Turso has no logins or file storage, so switching would mean rebuilding those.
- **Brevo:** sends the forgot-password emails, as Supabase's custom SMTP.
- **cron-job.org:** calls `ping()` daily so free Supabase doesn't pause.
- **Gmail:** the contact address.
- Steps are in the README under "Putting it online".

## Decisions already made (don't reopen these without asking Trey)

**Screens**
- **Golf only (Dec 11):** the app opens to **"Played a round?"** with Golf round and Folio.
  - With life events switched on, it's "What are you tracking today?" with Golf round, Life event and Folio (the earlier 3-button design).
- Tabs: Track · Folio · Friends' Feed · Friends.
- **Name (Dec 11): Fairway Folio.** The tab that was "My Log" is now **Folio**. Every name the app shows lives in `src/lib/labels.ts`.
  - On the home screen the name may show shortened under the icon. If Trey wants it to fit, change `apple-mobile-web-app-title` in `public/index.html` and `short_name` in `public/manifest.json` to "Folio".
  - Posters still default to "Trey's Golf Log" as their title, since that describes the poster, not the app.

**Launch scope (changed Dec 11): golf only, with photos.**
- Life events wait behind the owner switch **Life events**.
- The app asks people what else they'd log:
  - A card on the opening screen (never a pop-up) asks "Would you use Fairway Folio for more than golf?"
  - Choices: life events, a list of sports, something else, or "just golf".
  - First asked on the 5th day someone uses it. "Not now" brings it back in 30 days; after an answer it comes back in a year.
  - Anyone can answer any time from Friends.
  - Trey sees totals in Owner settings → What people want next.
- Those answers decide what's next: life events, other sports, or custom trackers.

**Friends are mutual only.** One person sends a request and the other accepts before either sees anything.
No one-way follow like Instagram. Trey was explicit about this.

**Sharing**
- Every entry has a "Share with friends" switch. Never call it "public".
- Golf rounds start shared. Life events start private.
- Settings has defaults per category, plus "Share all" and "Make all private" buttons.

**Photos**
- Up to 6 per entry.
- Each is shrunk to 1600 px (about 300 KB), with a 400 px thumbnail.
- Stored in a private Supabase bucket.

**Ads and Supporter (built, ads switched OFF)**
- Ads:
  - A small banner above the tab bar in Folio, shown only after scrolling.
  - Never a pop-up, never on the opening screen.
  - Non-personalized, so there's no Apple tracking prompt.
- Trey turns ads on from Friends → Owner settings → Show ads. He'll only do this once usage forces the $25/month Supabase plan.
- "Supporter": a one-time purchase of about $2.99 that removes ads.
  - Purchase money goes to the developer account holder (the friend) while the app is published under his account.

**Posters & books (built December 9, free PDFs for now)**
- What you can make:
  - Golf poster: 24×18 or 16×12 inches.
  - Golf book: letter size, a chapter per season with every round and photos.
  - Yearbook: life events year by year, photo-first, with a box for that year's golf.
- Nine looks: Vintage (tan and brown), Clubhouse (green and gold), Modern, Links Navy, Black & Gold, Old Scorecard, Spring Green, Seaside, Desert.
- **The AI designer stays off (Trey's call, Dec 10)**, so it costs nothing. More built-in looks replace it for now.
- **Rule from the grandpa gift: never show how many rounds someone played with each person.**
  Lists of names are alphabetical with no counts. Counts per course are fine.
- PDFs are free. Once the app is public, people can pay for printed copies (built; see below).
  - Paid by card on Stripe, not Apple in-app purchase, since these are physical goods.
- **The Original (Dec 27):** Grandpa's poster design as the first poster look, for anyone's log.
  - It's the same layout as Grandpa's: "N Rounds" with totals, Register of Courses, a vintage map with numbered flags and "Further afield", a career-best banner, holes-in-one, round cards from the player's notes, optional "Rounds with ___", and the Career Scorecard.
  - Sizes are 28×22 in (like Grandpa's) or 14×11. The map has rivers, towns and state lines but no highways.
  - Tested by rebuilding it from Grandpa's real spreadsheet: it came out very close to the printed one.
  - Not orderable as a print yet.
- **Years:** "All years", or tap individual years (e.g. 2019 and 2022) for any poster or book.
- **Hole-in-one switch** on the golf form (script 7). Shown on The Original and in the list.
- **The Original golf book (Dec 27):** Grandpa's printed book as the first golf-book look (`src/print/originalBook.ts`),
  with a "note on the first page" field on the Posters & books screen. Checked against the printed book page by page.
- **Season summaries (Dec 27, script 8):** "How was your <year> season?" on the home screen Nov 1–Feb 28
  (Not now = 14 days; "Don't ask about <year>"). Any year can be written or changed from the Folio (route `/season`).
  Private to the writer; kept on the phone and uploaded when online (`src/lib/seasons.tsx`, timing in `seasonPlan.ts`).
  The Original book prints it as "Your own note at the end of the season" (the last round note stands in when there's
  none); the other golf book prints it under each year's heading. The "more than golf?" question waits while it's up.
- **Posters & books switched off (Dec 27, script 9):** Trey wants the map building and the automatic layout
  (no AI) to look right first. Off = hidden from everyone but owners (owners see a "hidden" note on the screen);
  Friends → Owner settings → Posters & books turns it on. Nothing was removed.
- **Course list (Dec 27):** the golf form picks from every US course in OpenStreetMap (built in, works offline),
  or "My course isn't listed" + the town. New rounds must have a spot on the map. Fix screen `/places` for old rounds.
  The list is built by a monthly GitHub Action because this workspace can't reach the map servers.
  Overpass/Nominatim are no longer called from the app.
- **Pin on a map (Dec 27):** "My course isn't listed" → "Show me on a map": a satellite map (USGS The National Map
  Imagery Topo tiles, public domain, no key) with a fixed flag; drag the map, + / − to zoom (must be zoom 12+), "Use this
  spot". Town/state filled from the nearest town. Picking the town stays as the no-signal backup. Built without a map
  library (`PinMap.tsx`), so it works on the website and the iPhone app.
- **Themed:** "Who's in it" makes e.g. *Rounds with Grandpa* or *Times with Ana*.
- **Map on the poster:** "Where you've played". It zooms to your area, or shows the whole US if your courses are spread out. Only courses picked from the GPS list have a spot.

**Offline mode (Dec 11):** the pinned website keeps a copy of itself on the phone and opens with no signal.
Rounds made offline are sent when there's signal.

**Built the night of December 9 (Trey asked for every held-off idea except other sports). All switched OFF:**
- **AI-designed looks.** The person describes a style; Claude Haiku fills in a recipe of colours and type (about $0.0005 a design); the app draws it.
  - Only the description is sent. Limit 10 a day each; up to 20 saved looks each.
  - Owner switch: AI designs. Needs an Anthropic API key in Supabase (README: AI-designed looks).
- **Ordering printed posters.** The person enters a US address and pays on Stripe; Gelato prints and ships.
  - Prices live in the `print_products` table: default $45 for 24×18, $32 for 16×12, shipping included. Trey sets them.
  - Paid orders that fail show up in Owner settings.
  - Owner switch: Order prints. Needs Stripe and Gelato accounts (README: Ordering printed posters).
  - **Books aren't orderable yet.** Pick a Gelato photo-book product first, then size the book layout to it.
- **Reminders.** Golf and life events each off, daily, weekly or monthly, at a chosen time. **App Store app only**, so the website hides them.
- **Not built, on purpose:** other sports and custom trackers. They'd break the 3-button opening screen and the April scope.

## How it's built

- **Code:** one codebase for the iPhone app and the website.
  - Expo SDK 58, React Native, Expo Router, TypeScript.
  - Backend: Supabase (accounts, database, photo storage).
- **Where things are:** `README.md` in the zip explains every screen and file, the database scripts, the website build and the App Store steps.
  - `APP_STORE.md` has the store listing text and the privacy answers.
- **Checks passed December 9:**
  - Type check and lint are clean.
  - A 121-step browser walkthrough of the website build passes. It covers sign-up, rounds, life events, photos, offline sync, friends' privacy, sharing, the owner switches, posters and books (sizes, photos, themes, private entries), AI looks, ordering a poster, offline mode, golf-only mode, the "more than golf?" question, and account deletion.
  - Unit tests pass for the AI designer (18), ordering and payments (33) and reminders (13), the question's timing (10), using stand-ins for the AI, Stripe and Gelato.
  - The database rules for all 5 scripts were tested on a local copy of the database.
  - All of these tests are in `tests/` in the zip.
- **Not tested yet:**
  - A real iPhone and the live Supabase project.
  - Ads and the Supporter purchase. These need a real App Store build.
  - Reminders on a real phone.
  - The real Anthropic, Stripe and Gelato services. Their keys don't exist yet; test with Stripe test mode and a Gelato draft order first.

## Accounts

The current Supabase project is `https://ozztxmxururvljwtucvg.supabase.co`. Its publishable key is in
`src/lib/config.ts`; that key is meant to be public. **Never paste the secret key (`sb_secret_…`) into a chat.**

**Moving to personal accounts.** Trey decided on December 9 to move this off his work Claude account. Use a personal email for each:
- **Claude:** a new Project. Connect GitHub (treywurtz/golf-log) or upload the app zip.
- **Supabase:**
  - If the current project was made with a work email, make a new one now, while it's nearly empty.
  - Run the 7 scripts in `supabase/` in order. Then run the owner line at the bottom of script 3 with Trey's email.
  - Put the new project URL and publishable key in `src/lib/config.ts`.
  - In Authentication, turn "Confirm email" off and make sure "Allow new users to sign up" is on.
  - Set the Site URL to the website address once it's live.
- **Render** (the website, from GitHub), **Brevo** (reset emails), **cron-job.org** (keep Supabase awake). Trey already has these accounts from the family calendar.
- **When those features get turned on:** **Anthropic API** (AI designs), **Stripe** and **Gelato** (prints), **AdMob** (ads).
- **The Supabase CLI** is needed to deploy the server functions in `supabase/functions/`.
- **Also check:** Trey's job agreement for side-project or invention clauses before the app makes money. Claude isn't a lawyer.

## Still waiting on Trey

1. Personal Supabase project (see above), with scripts 1–9 run and Trey made the owner.
2. Render: New → Blueprint → golf-log. Then set the Site URL in Supabase to the Render address.
3. Brevo as Supabase's email sender; a daily cron-job.org call to `ping()` (README: Putting it online).
4. On the iPhone: open the address in Safari → Share → Add to Home Screen. First real sign-up, a round with a photo, a poster, and a check with Airplane Mode on.
5. A contact email for the privacy and support pages (they say `CONTACT_EMAIL`). The calendar's Gmail could work, or a new one for Fairway Folio.
6. Whenever he wants them on:
   - Anthropic key → AI designs.
   - Stripe, Gelato and poster prices → ordering prints.
   - Which Gelato photo book to offer → books for sale.

## Timeline

- **Dec:** app foundation, life events, photos, sharing, ads/Supporter (off), posters and books, AI looks (off), ordering prints (off), reminders. Done.
- **Jan:** Trey and friends use the website, give feedback, pick names.
- **Feb:** first iPhone build through the friend's Apple account; TestFlight.
- **Mar:** submit to the App Store.
- **Apr:** live.

## How Trey likes to work

- Keep wording simple and plain. Nothing that sounds like AI wrote it.
- Send phone notifications when something finishes or needs his input.
- He's fine with Claude working on its own for a long stretch and checking in.
- For anything grandpa-related, use the tan/brown vintage look.
