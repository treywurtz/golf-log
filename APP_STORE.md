# App Store listing — draft

Everything Apple asks for when you submit, filled in as far as it can be without you.
Items marked **YOU** need a decision or a detail from you.

---

## Name (30 characters max) — **YOU: pick one**

"Fairway Folio" is probably taken, so here are some options. Each has its character count, and each fits.

| Name | Chars |
|---|---|
| Scorebook: Golf Round Log | 25 |
| Fairway Diary | 13 |
| Fairway Folio: Rounds & Friends | 26 |
| The Golf Scorebook | 18 |
| Golf Diary – Every Round | 24 |

The name on the iPhone home screen comes from `app.json` (currently "Fairway Folio").
It can be shorter than the App Store name.

## Subtitle (30 max)

`Your rounds and life, logged` (28)

## Promotional text (170 max, can change any time)

`Keep a record of every round and every day worth remembering, with photos. Share the ones you choose with friends.` (114)

## Description (4,000 max)

> Fairway Folio is a simple scorebook for every round you play, and for the days you want to remember.
>
> After a round, jot down where you played, who you played with, your front and back nine, a quick note and a few photos. Log life events too: a wedding, a first fish, a new house. Over the years it builds into a record you'll be glad you kept.
>
> FIND THE COURSE IN A TAP
> Standing on the first tee? Fairway Folio can spot the course you're at and fill in the town for you. Or type a few letters and pick from courses nearby and the ones you've played before.
>
> SEASON BY SEASON
> Your rounds are grouped by year, with your average and best score for each season. Search by course, town, playing partner or anything you wrote in a note.
>
> PHOTOS
> Add up to six photos to any round or life event, from the camera or your camera roll. They follow the same privacy as the entry.
>
> PLAY ALONG WITH FRIENDS
> Share your friend code. Once a friend accepts, you'll see what each other shares. Every entry has a Share with friends switch: rounds start shared, life events start private, and you can change either for everything at once.
>
> NO SIGNAL ON THE COURSE? NO PROBLEM
> Anything you log without a connection, photos too, is saved on your phone and syncs on its own once you're back online.
>
> YOUR DATA, YOUR CALL
> No ads. Your rounds are only seen by friends you accept. You can delete your account and everything in it from the app at any time.

## Keywords (100 max, commas, no spaces after commas)

`scorecard,scorebook,journal,tracker,course,handicap,partner,record,history,stats,season,putt,par` (96)

Don't repeat words that are already in the name or subtitle, because Apple already indexes those. So "log", "every", "round" and "friends" are left out. If the name you pick uses "Scorebook", swap `scorebook` for `diary`.

## Category

Primary: **Sports**. Secondary (optional): **Lifestyle**.

## Age rating

Answer "None" to every content question. The app has no user-to-user chat
or open public content (friends must accept each other), so it rates **4+**.

## URLs — **YOU**

- **Privacy policy URL:** your Netlify site + `/privacy.html` (the page is ready in the web folder). It needs a contact email filled in where it says `CONTACT_EMAIL`.
- **Support URL:** required. Simplest is the same Netlify site's main page, or a short "Contact" page. I can make one.

## Copyright

`2027 Trey [last name]` — **YOU**. If it's published under your friend's account, it's still fine for the copyright to be yours.

## App Review notes (for Apple's reviewer)

> Fairway Folio is a personal golf scorebook. Sign in with the demo account below to see rounds and a friend's rounds.
>
> Demo account: **YOU: make one** (email + password), log 3–4 rounds, and add a second demo account as a friend so the Friends' Rounds tab isn't empty.
>
> Location is only used when the user taps "Find courses near me" on the Log a round screen, to list golf courses nearby. The camera and photo library are only used when the user adds photos to an entry. Account deletion: Friends tab → Delete my account.

## App Privacy ("nutrition label") answers

In App Store Connect → App Privacy, answer **Yes, we collect data**, then:

| Data type | Collected? | Used for | Linked to the user? | Tracking? |
|---|---|---|---|---|
| Contact Info → Email Address | Yes | App Functionality | Yes | No |
| Contact Info → Name | Yes (the display name) | App Functionality | Yes | No |
| User Content → Photos or Videos (photos added to entries) | Yes | App Functionality | Yes | No |
| User Content → Other User Content (rounds, life events, notes, who you played with) | Yes | App Functionality | Yes | No |
| Identifiers → User ID | Yes (account ID) | App Functionality | Yes | No |
| Location → Coarse Location | See note | App Functionality | No | No |

**About location:** the app doesn't save your location. It sends your position to
OpenStreetMap at the moment you tap "Find courses near me", to get the list of
courses, and saves only the chosen course's position with the round. Apple's
definition of "collect" includes sending data to a third party, so the safer
answer is to declare Coarse Location, not linked, not used for tracking. It
costs nothing to declare it.

No analytics, no ads, no tracking, no third-party sign-in.

## Export compliance

Already answered in `app.json` (`usesNonExemptEncryption: false`). The app only
uses standard HTTPS, so App Store Connect won't ask each time.

## Screenshots

At least one set is required for iPhone, in the size App Store Connect's
media manager asks for. Once the app runs in TestFlight, take these on your
phone (or I can produce them at the exact size from the app):

1. My Log with rounds, life events and photos
2. "What are you tracking today?"
3. Log a round, with "Playing [course] today?" and photos
4. A life event with photos
5. Friends' Feed
6. Sharing settings in the Friends tab

## If ads are turned on later

Before flipping **Show ads** on, add these to App Privacy (Google's ad SDK collects them for
non-personalized ads, frequency capping and fraud prevention). Keep "used to track you": **No**,
since the app only requests non-personalized ads and never asks to track.

| Data type | Used for | Linked to the user? | Tracking? |
|---|---|---|---|
| Identifiers → Device ID | Third-Party Advertising | No | No |
| Usage Data → Advertising Data | Third-Party Advertising | No | No |
| Diagnostics → Crash Data, Performance Data | Third-Party Advertising | No | No |
| Location → Coarse Location (from IP address) | Third-Party Advertising | No | No |

Check Google's current "Data disclosure" page for the Mobile Ads SDK when the time comes, since
their list can change. Also answer **Yes** to "Does your app contain ads?" in the age-rating questions.

## The Supporter purchase

In-App Purchases → Non-Consumable, ID `com.treygolflog.app.supporter`, reference name
"Supporter", display name "Supporter", description "Help keep the app running. Removes ads."
It needs its own review screenshot (the Support card in the Friends tab) and is reviewed with the
next app version. The Paid Apps agreement and banking must be set up on the developer account.


## If AI designs or ordering prints are turned on later

Update the App Privacy answers before (or right after) turning these on.

| Data | Why | Linked to the person | Tracking |
|---|---|---|---|
| Name, Email Address, Physical Address (Contact Info) | Ordering prints: shipping | Yes | No |
| Purchase History (Purchases) | The order list in the app | Yes | No |
| Other User Content | The look description sent to the AI, and saved looks | Yes | No |

Reminders don't add anything; they stay on the phone.

**App Review notes, add:** "Printed posters are physical goods shipped to the customer, so they're paid
with Stripe on a web page, not In-App Purchase, as Apple's rules require for physical goods."
Give the reviewer the demo account and say ordering can be tested with Stripe's test card if test mode is on.
