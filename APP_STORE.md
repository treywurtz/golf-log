# App Store listing — draft

Everything Apple asks for when you submit, filled in as far as it can be without you.
Items marked **YOU** need a decision or a detail from you.

---

## Name (30 characters max) — **YOU: pick one**

"Golf Log" is probably taken, so here are some options. Each has its character count, and each fits.

| Name | Chars |
|---|---|
| Scorebook: Golf Round Log | 25 |
| Fairway Diary | 13 |
| Golf Log: Rounds & Friends | 26 |
| The Golf Scorebook | 18 |
| Golf Diary – Every Round | 24 |

The name on the iPhone home screen comes from `app.json` (currently "Golf Log").
It can be shorter than the App Store name.

## Subtitle (30 max)

`Log every round with friends` (28)

## Promotional text (170 max, can change any time)

`Keep a record of every round: where you played, who was with you, your score and a quick note. Add friends to see their rounds too.` (131)

## Description (4,000 max)

> Golf Log is a simple scorebook for every round you play.
>
> After a round, jot down where you played, who you played with, your front and back nine, and a quick note about how it went. Over the seasons it builds into a record you'll be glad you kept.
>
> FIND THE COURSE IN A TAP
> Standing on the first tee? Golf Log can spot the course you're at and fill in the town for you. Or type a few letters and pick from courses nearby and the ones you've played before.
>
> SEASON BY SEASON
> Your rounds are grouped by year, with your average and best score for each season. Search by course, town, playing partner or anything you wrote in a note.
>
> PLAY ALONG WITH FRIENDS
> Share your friend code. Once a friend accepts, you'll each see the other's rounds in Friends' Rounds. Mark any round private and it stays just yours.
>
> NO SIGNAL ON THE COURSE? NO PROBLEM
> Rounds you log without a connection are saved on your phone and sync on their own once you're back online.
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

> Golf Log is a personal golf scorebook. Sign in with the demo account below to see rounds and a friend's rounds.
>
> Demo account: **YOU: make one** (email + password), log 3–4 rounds, and add a second demo account as a friend so the Friends' Rounds tab isn't empty.
>
> Location is only used when the user taps "Find courses near me" on the Log a round screen, to list golf courses nearby. Account deletion: Friends tab → Delete my account.

## App Privacy ("nutrition label") answers

In App Store Connect → App Privacy, answer **Yes, we collect data**, then:

| Data type | Collected? | Used for | Linked to the user? | Tracking? |
|---|---|---|---|---|
| Contact Info → Email Address | Yes | App Functionality | Yes | No |
| Contact Info → Name | Yes (the display name) | App Functionality | Yes | No |
| User Content → Other User Content (rounds, notes, who you played with) | Yes | App Functionality | Yes | No |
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

1. My Rounds with a season of rounds
2. Log a round, with "Playing [course] today?"
3. Friends' Rounds feed
4. Friends tab with your code
5. Dark mode My Rounds (optional)
