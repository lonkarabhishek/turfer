# TapTurf web feature inventory

What the website tapturf.in does, feature by feature, written for the team building the TapTurf phone app
(repository lonkarabhishek/tapturf-app) so the app can match it. Asked for by the site owner on 14 Dec 2026:
"share what all we have in webapp ... tournaments, live scorecards etc etc. Every thing."

- **Describes**: the code live on tapturf.in on 14 Dec 2026 (branch `main`, commit `7497aea`), in the folder
  `tapturf-next/` of this repository.
- **Covers**: all 64 pages and all 163 API routes under `tapturf-next/app/` (checked by script against the
  folder: every one is named in this file), plus the routes outside `/api` (`/report/<token>`, `/email/off`,
  `/app/off`, `/avatars/<file>`, `/photos/turf/...`). 212 entries in seven parts.
- **How it was written**: seven writers, one part each, working from the project's own notes
  (`tapturf-next/CLAUDE.md`) and then the code. Each entry was taken from the code where it could be; anything
  taken from the notes alone is marked "(not confirmed in code)" or listed at the end of its part. The parts
  were spot-checked, not re-verified line by line, so treat the code as the final word: every entry names its
  files.
- **This file changes nothing**: it is documentation only, on the website session's working branch. Nothing
  here is deployed by adding it.

## Read this first

- **Base address**: `https://www.tapturf.in`. Every route below is relative to it.
- **Who is calling**: a signed-in request sends `Authorization: Bearer <token>`. A phone sign-in sends its
  Firebase ID token; a Google (or Apple, app only) sign-in sends its Supabase access token. The server
  verifies the token and looks the account up itself; no route trusts an account id sent by the client.
  Part 6 has the full rules, the refusals and the routes made for the app.
- **Each entry has the same seven labels**: What it does, Screens and tabs, States and empty states, Who can
  use it, API routes, Kept on the device, Notes for the app. "Kept on the device" lists the browser's
  localStorage, sessionStorage and cookie keys: the app needs its own equivalent for each.
- **Not everything is an API route**: some reads go straight to Supabase from the browser (games lists and
  lineups under row level security; turf owners' actions as database functions). Parts 4 and 7 say which.
- **Words people read**: player-facing words never say "book"; where bookings come up the line is
  "For bookings, contact the turf directly." No exclamation marks, no invented urgency or numbers. Quoted
  strings in this file are the website's own words, so the app can use the same ones.
- **Times** are India time (UTC+5:30) unless an entry says otherwise.
- **Database files**: many features answer "not set up" quietly until their database file is applied. As of
  14 Dec 2026 every file named here is applied in production unless its entry says otherwise.

## Contents

**Part 1: Tournaments and turf sessions** (28 entries)

- 1. How access works: the secret on the device versus an account
- 2. Creating a live tournament (`/tournament/new`)
- 3. The setup helper: "Describe it, and it is set up"
- 4. The tournament page: masthead, tabs and following (`/tournament/<code>`)
- 5. Standings and net run rate
- 6. Fixtures: the list, numbering, adding, editing, reordering, own overs
- 7. Scoring a match: Score live, Toss, linking a scorecard, typed results
- 8. Playoffs
- 9. Awards
- 10. Leaderboard and tournament summary
- 11. Squads, team owners, "owner also plays", and the hand-over from an auction
- 12. Managers and scorers (helpers)
- 13. "Started by" and the About strip
- 14. Logo
- 15. Venue from TapTurf turfs, and "On at this turf" (`/api/turf-events`)
- 16. Public or Private, and tournament cards on `/live`
- 17. Activity log
- 18. FAQ on the page
- 19. Sharing: the link, the fixtures picture, certificates
- 20. Ask TapTurf on a tournament page
- 21. View counts
- 22. "My tournaments" on the Me tab
- 23. Stats for tagged players from tournament matches
- 24. Taking a tournament down
- 25. Cricket Tournament Manager (offline) and "Go live" (`/tools/cricket-tournament-scorer`)
- 26. Turf sessions (`/tools/turf-session`)
- Found outside the list
- Not confirmed in code (taken from the project notes only)

**Part 2: Live scorecards, scoring and the free tools** (29 entries)

- 1. Tools hub and the tool page shell
- 2. Live Cricket Scorer: the page, match setup and saved matches
- 3. Live Cricket Scorer: ball-by-ball scoring
- 4. Tagging TapTurf players by username
- 5. Score headline, tabs, player of the match and finishing a match
- 6. The live link: turning it on and sending (the scorer's side)
- 7. Public or Private for a live match
- 8. The follower's scorecard page
- 9. View counts and "watching now"
- 10. Tournament banner on a scorecard
- 11. Deleting a live scorecard from its own page
- 12. The Live page
- 13. Live Scoreboard for other sports
- 14. Match history kept with an account
- 15. The Me tab's Matches: live links
- 16. Ask TapTurf on a live score page
- 17. Cricket Toss
- 18. The toss counter
- 19. The toss funnel and the toss page's own counts
- 20. Cricket Scorecard Maker
- 21. Player of the Match share card
- 22. QR codes for live links
- 23. Cricket NRR Calculator
- 24. Cricket Team Generator
- 25. Match Expense Splitter
- 26. Umpire Counter
- 27. Tool use log, guest tag and medals from tools
- 28. TapTurf Arcade and Smash the Neighbour's Window
- Found outside the list

**Part 3: Player auctions** (28 entries)

- How an auction works: roles, modes and the bid rules
- The front page `/auction`
- Creating an auction `/auction/new`
- The 2 auctions a month allowance
- Auction states, and the pause after an hour idle
- The organiser's desk: access and shell `/auction/<code>/manage`
- The desk's Live tab: the auctioneer
- The desk's Players tab: by hand, from a sheet, by registration, pre-selected
- The desk's Teams tab: owner links, owner tags, "owner also plays", logos, pre-selected players
- The desk's Settings tab: rules, auction day, logo, finish, reopen, take down
- The desk's Share tab, and Public or Private
- Player registration `/auction/<code>/register`
- A team owner's bidding room `/auction/<code>/bid`
- Tagging people with TapTurf profiles, and what tagged people see
- The big screen `/auction/<code>/screen`
- The watch page `/auction/<code>`
- Results: squads, top buys, reports, posters, history
- The hand-over into a tournament
- Auction notifications and alerts ("Notify me")
- How live updates reach each page, and the clock
- Images: player photos, team logos, the auction's logo
- The browse page `/auctions`
- "Your auctions" on `/auction`, and the Me tab's Auctions
- Ask TapTurf's auction answers
- The ad at the foot of the watch page
- The admin's view of auctions
- Found outside the list
- Known gaps and cautions for the app team

**Part 4: Games and finding players** (26 entries)

- Games list (`/games`) and the city-scoped lists
- How game data is read (direct reads vs API routes)
- The game page (`/game/<words>-<code>`)
- Creating a game (the wizard, `/game/create`)
- Describing a game in words (`/api/games/draft`)
- Venues not on TapTurf (typed venue)
- Repeat games (series)
- Editing a game, moving it, and cancelling
- Deleting a hosted game
- Join requests
- "Already confirmed": typed names, "+N" and tagged players
- Ready to Play (mark yourself available)
- Host invites: ready players and earlier players
- Regular squads and replacement discovery (repeats)
- Players bar and "Filling fast"
- The host's Updates
- Activity log
- The lineup, verified ticks and medals on photos
- The WhatsApp number rule
- Sharing a game: link format, share text, share card, share location
- "Score this game" hand-off
- Games on the map
- Game notifications and emails (which events send them)
- Game rows on the home page
- The Me tab's Games and Requests tabs (`/dashboard`)
- Found outside the list

**Part 5: Turfs, search, the map and Ask TapTurf** (37 entries)

- The home page (signed-out visitor and the city home)
- City handling: live city list, detection, the picked-city cookie, and the `/c/` and `/c/pick/` routes
- Turf listing: search, sport chips, sorts and Show more
- The Filters sheet: toggles, price cap, surface, "Free hours marked"
- Nearest first, and how location is found
- City pages and city+sport pages
- Sport pages
- Near-me pages
- The turf page: layout and data
- Turf page: photos gallery
- Turf page: pricing table and price bands
- Turf page: amenities, details, opening hours, roof
- Turf page: ground sizes and the benchmark sentence
- Turf page: map embed, Share location and "This turf on the map"
- Claimed, "Managed by", TapTurf verified, and claim prompts
- Trending: the weekly pick and trending by views
- Games at this turf, and "On at this turf"
- "From players": suggested info, and pages with no number
- Contacting a turf: Call, WhatsApp, the sign-in gate, and what is counted
- "Ask for a slot"
- Free slots card (the owner's marked hours)
- Free hours nearby
- Booking requests where a turf takes them (the player's side)
- "Did you get a slot?" card and its anti-nag rules
- Favourites and recently viewed
- Reviews on a turf: reading, Helpful votes and "Report this review"
- Writing a review (a game report), with photos
- The map
- Ask TapTurf (the chat)
- Ask TapTurf: owner help and sending a turf's details
- The corporate turf request form
- The copy rule: player-facing words never say "book"
- Cookie consent, and what loads only after Accept
- The traffic counter
- The blog
- Infrastructure routes: health, revalidate, the list parts
- Found outside the list

**Part 6: Sign-in, accounts, the Me section, profiles and notifications** (27 entries)

- 1. How every API call proves who is calling
- 2. Phone sign-in (OTP through Firebase)
- 3. Google sign-in (Supabase OAuth), `/login` and `/login/complete`
- 4. Sign in with Apple, and the app's sign-in start
- 5. Session state on the device (AuthProvider), tokens, and a sign-in ended elsewhere
- 6. The account model and `/api/account/me`
- 7. Adding Google to a phone account, and removing it
- 8. A phone number on a Google account
- 9. Profile editing (name, city, email, the verified tick, the one-time asks)
- 10. Profile photo
- 11. Usernames and "Let others find and tag me"
- 12. The Me section (`/dashboard`): the Me card and its tabs
- 13. Alerts tab and notification types
- 14. Web Push ("Notifications on this phone")
- 15. Push to the phone app (Expo)
- 16. Emails
- 17. The Passport
- 18. Medals (27)
- 19. "Flaunt my medals" story image
- 20. The public profile `/u/<username>` and its JSON twin
- 21. Cricket stats for tagged players
- 22. Bringing numbers from CricHeroes
- 23. The signed-in home (`/` for a signed-in person)
- 24. "What's new" guide
- 25. Deleting your own account
- 26. Log out
- Found outside the list

**Part 7: Turf owners (myTapturf), the admin, the app page, and site-wide parts** (37 entries)

- How owner calls work (database functions called from the browser)
- myTapturf home and claiming a turf (`/my`)
- Claim roles, and the approve / reject notice
- A turf on myTapturf: the three tabs (`/my/turf/[id]`)
- Slots tab: the Free slots editor
- Slots tab: booking requests (the switch and the list)
- Slots tab: the site owner's read-only view
- Your page tab: listing edits, numbers, hours and roof
- Your page tab: photos and their automatic check
- Your page tab: ground sizes
- Your page tab: player reports and asking for a removal
- "Managed by @username" on a turf's page
- Analytics tab
- Emails to owners: slot-update reminders and booking-request emails
- The owner's report link (`/report/[token]`)
- Admin: who the site owner is and how the server decides
- Admin home (`/admin`): the folds, in order
- Admin: People, contacts and bookings; Auctions
- Admin: myTapturf owners (the claims queue)
- Admin: Owner photos; Reported reviews; owners' removal requests
- Admin: Emails card
- Admin: Owner outreach
- Admin: "Did you get a slot?" totals
- Admin: Turfs sent in; Corporate requests; Ready to play; Accounts being deleted
- Admin: App waitlist fold
- Admin: AI tools, suggestions, Ask digest, live take-down
- Admin detail views (`/admin/[view]`) and `/admin/tools`
- The app page (`/app`)
- App waitlist: joining, the confirmation, the referral link
- The launch email and its stop link (`/app/off`)
- The site-wide app announcement bar
- Navigation: header, menu, bottom bar, footer
- Cookie consent
- "What's new" guide
- Privacy and Terms pages
- Manifest and service workers
- Found outside the list

---

## Part 1: Tournaments and turf sessions

Sources read: `CLAUDE.md` (lines 91, 104-107, 110, 112, 115, 116, 128, 139-152, 155, 156, 162, 163, 165, 167, 173-175, 177, 183, 203), `lib/tournament/*`, `lib/turfSession/*`, `lib/ask/tournament*.ts`, `components/tournament/*`, `components/tools/TournamentScorer.tsx`, `TournamentShelf.tsx`, `TurfSession.tsx`, `components/tools/session/*`, every route under `app/api/tournament` and `app/api/turf-events`, `lib/logo/route.ts`, `lib/stats/tournament.ts`. Database functions were read only where a limit needed confirming (`supabase/migrations/20261102_live_tournaments.sql`); other database behaviour is taken from the notes and marked so.

Shared terms used below:
- **Code**: a tournament's public id, 12 characters `[a-z0-9]`, minted by the server (8 random + 4 tag made with the server key `LIVE_WRITE_KEY`). A made-up code fails the tag check and is refused with no lookup (`lib/tournament/codes.ts`).
- **Secret**: 64 hex characters (32 random bytes) made on the organiser's device. The server stores only its sha256. Every change carries it.
- **Role**: what a device's secret is to a tournament: `host` (the organiser), `manager` or `scorer` (`lib/tournament/helpers.ts`).

---

### 1. How access works: the secret on the device versus an account

- **What it does**: Managing a tournament never goes by a sign-in alone. It goes by a secret kept on the device. Creating a tournament needs a sign-in (since 29 Nov 2026), and the new tournament is then kept with that account, so another device signed in to the same account can ask for a secret of its own. A tournament made before that date without an account still works by its device secret alone. A helper (manager or scorer) the organiser added gets a secret of their own for their device the same way. Following a tournament needs no sign-in and no secret.
- **Screens and tabs**: no screen of its own. It decides what `/tournament/<code>` shows: with a secret, the Manage tab, pencils, Score live and so on; without one, a quiet line at the foot of the page: "Added as a scorer or a manager?" with "Get access on this phone" (signed in) or "Sign in to get access on this phone" (signed out, link to `/login?next=/tournament/<code>?manage=1`).
- **States and empty states**:
  - Device holds the organiser's secret: full control. Under Manage: signed in, "Kept with your account. Sign in on another phone and open it from the Me tab to manage it there too."; signed out, "Only this phone can manage it. Sign in to keep it with your account and manage it from any phone."
  - Device holds a helper's secret: one line under the masthead, "You are a scorer of this tournament: you can score its matches and enter results." or "You are a manager of this tournament: you can change everything except taking it down."
  - Opened with `?manage=1` while signed in and with no secret: the device makes a new secret and claims. Success: "This phone can manage the tournament now." (or "This phone can score this tournament's matches now." for a scorer). Refused: "This tournament isn't kept with your account, and you haven't been added to it."
  - A helper taken off: "You no longer help run this tournament, so this phone can't change it." and the device forgets the tournament.
  - A change refused for a helper: "Your access to this tournament has changed. Try again in a moment."
  - A change tried with no usable secret: "This phone can't change this tournament. Open it on the phone that set it up, or sign in with the account it is kept with."
- **Who can use it**: The server decides per request. `PATCH` and the helpers, stats and logo routes check the secret's hash in the database (`tournament_update` and friends); no sign-in is read. `POST /api/tournament`, `/claim` and `/mine` verify the caller's Bearer token (`liveSigner`: Firebase phone OTP or Supabase Google sign-in resolved to an account id).
- **API routes**:
  - `POST /api/tournament/<code>/claim` body `{ secret }`, header `Authorization: Bearer <token>`. Three cases in order: (a) the secret is already the tournament's: keep the tournament with this account (first account stays) -> `{ kept: true, device: false, account }`; (b) the account is the one it is kept with: take this new secret as another device's -> `{ kept: true, device: true, account }`; (c) the account is a helper: take the secret as the helper's device -> `{ kept: true, device: true, account, role: "manager" | "scorer" }`. Errors: `bad` 400 (secret not 64 hex), `login` 401, `forbidden` 403 (not this account's and not a helper), `other` 409 (kept with another account), `gone` 410 (bad code or taken down), `unavailable` 503. No caching (private headers).
- **Kept on the device**:
  - localStorage `tapturf_tournaments_v1`: `{ v: 1, list: { <code>: { secret, name, at, acct?, role? } } }`, newest 30 (`STORE_MAX`). `acct` is the account id it was last kept with; `role` only for a helper's secret.
  - sessionStorage `tt_manage_<code>` = "1": set when the page is opened with `?manage=1`, read once after sign-in.
- **Notes for the app**: The app needs secure storage for `{code -> secret, role}` and must generate the secret itself (32 random bytes, hex). The organiser's account can hold up to 10 device secrets (the database keeps the newest; `secret_hashes` 1 to 10). A helper keeps their 3 newest devices (notes, not confirmed in code). A helper's device re-checks its role once per page load by calling claim again with its stored secret, only when the signed-in account equals the stored `acct`. Rotating `LIVE_WRITE_KEY` ends every tournament link.

---

### 2. Creating a live tournament (`/tournament/new`)

- **What it does**: A signed-in person names a tournament, picks a format and teams, and gets a shareable page. The fixtures are made at once from the choices and can all be changed later. Formats: League, League + playoffs, Bilateral series (2 teams), Tri-series (3 teams). The create needs a sign-in; a signed-out person's filled form is kept in the tab for 30 minutes across the trip to `/login`.
- **Screens and tabs**: `/tournament/new` (noindex). Breadcrumb Tools > Tournament Manager. One form (`components/tournament/TournamentCreate.tsx`), top to bottom:
  - The setup helper box (feature 3).
  - "Tournament name" (60 characters, placeholder "Sunday Box League").
  - "Format": four radio cards. League: "Everyone plays everyone; top of the table wins." League + playoffs: "Then semi-finals, IPL-style playoffs or a final." Bilateral series: "Two teams, a few matches." Tri-series: "Three teams, a table, then a final for the top two." Default is League + playoffs.
  - Fixture choices (`FixtureChoices.tsx`, words in `lib/tournament/plan.ts`): a series' length 1, 3, 5 or 7; a tri-series' "League matches per team" 2, 4, 6 or 8 (3, 6, 9, 12 matches) and "A final for the top two?" Yes/No (Yes by default); a league's "League matches per team" stepper over every number that works, with shortcuts "Everyone once (n)" and "Home and away (2n)"; for League + playoffs: "Semi-finals", "IPL style", "Final only" (semis and IPL need 4 teams; with 3 it is a final).
  - "Teams": rows of name (30) and optional short code (4, A-Z 0-9). League: 3 to 16, "Add a team" and a remove button per row above 3. Series fixed at 2, tri-series at 3. A new League + playoffs form starts with 5 rows.
  - "Overs a side": 5, 6, 8, 10, 20 (default 6); the helper can set any 1 to 50, shown as one more button.
  - Awards switches (feature 9), all six on.
  - Fold "Venue, dates and points": venue picker (feature 15), Starts and Ends dates (a tri-series has one "Date"), points for Win, Tie, No result, Loss (0 to 99, default 2/1/1/0).
  - "Who can see it": Public or Private (feature 16), Public by default.
  - A summary line, for example "7 matches in all: 6 in the league, then the final." followed by "Made for you. Change, move or add any of them later."
  - Button "Create and get the link" (signed in) or "Sign in to create" (signed out).
- **States and empty states**:
  - Checking readiness: a blank busy block.
  - Server cannot take tournaments (`GET /api/tournament` says `ready: false`): "Coming soon" / "Live tournaments are almost here" with a link "Open the Tournament Manager".
  - Signed out: under the button, "Starting a tournament needs a sign-in, so it is kept with your account and you can manage it from any phone. What you filled in stays here while you sign in."
  - Signed in: "It is kept with your account, so you can manage it from any phone."
  - Back from sign-in with the draft restored: "You're signed in. Check it over, then create."
  - From an auction (`?auction=<code>`): "Teams from the <name> auction." then either "Its squads will show on this tournament's page, and fill in the players when you score a match live." or "To carry the squads over, create this on the phone that ran the auction."
  - Errors (`errorText` in `components/tournament/api.ts`): "Every team needs a name, and no two the same." / "Check the number of teams for this format." / "Give the tournament a name." / "Something in that didn't look right. Check it and try again." / "Too many new tournaments from this network today. Try again later." / "Lots of tournaments are being set up right now. Try again in a few minutes." / "Couldn't reach TapTurf. Check your connection and try again."
  - Success: the device saves the secret and goes to `/tournament/<code>?new=1`, which shows "Your tournament is live" with "Share the link" and "Later".
- **Who can use it**: Anyone can open the form. Creating needs a verified sign-in (Bearer token). A request with no token is refused before it counts against the network's limit.
- **API routes**:
  - `GET /api/tournament` -> `{ ready: boolean }`: whether the key is set and the database has the functions. CDN 300 s when ready, 60 s when not.
  - `POST /api/tournament` body `CreateBody`: `{ secret, name, settings, teams: [{ name, short }], fixtures?, game? }`, Bearer token required, body at most 150,000 bytes. `settings` is `Settings` (see Notes). `fixtures` as made by `makeFixtures`; left out, the server makes them. Response `{ code, rev: 1, kept }` (`kept`: whether it was kept with the account). Errors: `login` 401 (no token or bad token; nothing made), `bad` 400 with `field` (`secret`, `name`, `teams`, `team_names`, `settings`, `fixtures`, `size`, `body`, `game`), `limit` 429 (per instance 10 creates per 10 minutes per network; in the database 5 an hour and 20 a day per network), `busy` 503 (100 an hour site-wide), `forbidden` 403 with `field: "game"`, `taken` 409 with `code` (only with `game`), `unavailable` 503. No caching.
- **Kept on the device**: sessionStorage `tapturf_tournament_draft_v1` = `{ v: 1, at, form }` (the form's fields only, 30 minutes, removed once read); sessionStorage `tapturf_tournament_from_auction_v1` = `<auctionCode>:<ms>` (30 minutes, only for the sign-in round trip); localStorage `tapturf_tournaments_v1` gets the new entry.
- **Notes for the app**:
  - Limits (`lib/tournament/types.ts`): `MIN_TEAMS` 2, `MAX_TEAMS` 16, `MAX_FIXTURES` 300, `NAME_MAX` 60, `TEAM_MAX` 30, `SHORT_MAX` 4, `MAX_SERIES` 9, `MAX_OVERS` 50, `MAX_WICKETS` 30, `MAX_ROUND` 99, `MAX_LEGS` 4, `MAX_EACH` 30. Team names must differ ignoring case.
  - `Settings`: `{ format: "league" | "bilateral" | "tri", legs: 1..4, matches (series length, else 0), each? (league matches per team when not once or twice round), playoffs: "none" | "final" | "semis" | "ipl", overs: number | null, points: { win, tie, nr, loss }, venue: { id, slug, name, area } | null, starts, ends (YYYY-MM-DD India days), listed?, fixtureOvers?, owners?, awards? }`. Whole settings must stay under 2,000 bytes in the database (4,000 once `20261227_tournament_settings_room.sql` is applied).
  - `draftSettings` in `lib/tournament/draft.ts` is the one place that turns the form into `Settings`; `makeFixtures` in `lib/tournament/fixtures.ts` is the one fixture engine (circle-method round robin; second leg swaps home and away; `eachRounds` for a number of matches per team; playoffs appended with empty teams). Reuse both rules exactly so fixture ids match.
  - Team ranges per format (`teamRange`): bilateral 2, tri 3, league 3 to 16. Playoffs allowed (`allowedPlayoffs`): series none; tri none or final; league final from 3 teams, semis and ipl from 4. A league's matches per team must make teams x matches even and be at most four times round.
  - IPL style is stored as: Qualifier 1 = stage `semi` slot `s1`, Eliminator = `semi` slot `s2`, Qualifier 2 = `semi` with no slot, Final = `final` slot `f`. Always pass the tournament's `playoffs` when naming a fixture (`playoffPart`, `PLAYOFF_NAMES`).
  - The format and the team count cannot be changed after creating (the database refuses a settings change with another format). Not done: quarter-finals, groups, a third-place match, a straight knockout, days and times at setup, a logo at setup.

---

### 3. The setup helper: "Describe it, and it is set up"

- **What it does**: A box at the top of the create form takes a message in any words ("6 teams, 4 matches each, then IPL-style playoffs, 8 overs") and fills in the form. A language model only reads the message into fields; code fits them to what a tournament can be, says what it set and what it could not do. It never creates anything; Create is still the form's button. Each message is sent with the form as it stands, so a follow-up is a change.
- **Screens and tabs**: on `/tournament/new` only (`TournamentAssist.tsx`). Title "Describe it, and it is set up", hint "Say it your way: teams, matches per team, what comes after the league, overs, the date.", three example chips, a text box (3 to 400 characters). After an answer, a card: chips of what was set (for example "8 teams", "IPL-style playoffs"), notes, the plan (summary line, first round by team name, what comes after the league), "Still yours to pick" with buttons for matches per team, playoffs and overs, "Undo", and "The form below has all of it. Check it over, then create." The form is disabled while a message is being read.
- **States and empty states**: nothing read: "I could not find anything to set in that. Say the teams, the matches per team, or what comes after the league." Out of free tries: button "Sign in to keep using this" with "You have used today's free tries. What you filled in stays here while you sign in." 429: "Too many tries just now. Give it a few minutes, or fill in the form below." 503: "The helper is not available right now. The form below works as always." Other failure: "That did not go through. Try once more, or fill in the form below." Notes for things it cannot do come from a fixed list (`ASSIST_CANNOT`), for example "Quarter-finals are not here yet. The playoffs can be semi-finals, IPL style or a final."
- **Who can use it**: an account id, or a visitor's browser id with Ask TapTurf's daily free allowance, then sign-in. The ids are sent in the body and trusted as ids (Ask's own rule and budget, database function `ask_begin_v2`); a per-network budget caps abuse.
- **API routes**:
  - `POST /api/tournament/draft` body `{ text, form, uid | aid }` (`form` is the `Draft` shape in `lib/tournament/draft.ts`; `uid`/`aid` are UUIDs; body at most 12,000 bytes). Response `AssistResult` (`lib/tournament/assist.ts`): `{ form (the whole Draft, filled in), did: string[] (what was set), notes: string[] (what could not be done, and explanations), said: ("teams" | "each" | "playoffs" | "overs")[] }`. Errors: `bad` 400 (text under 3 characters or a form that does not read whole), `sign_in` 401 (no id, or free tries used), `limit` 429, `off` 503 (no model key), `failed` 502 (model failed or 15 s deadline). `Cache-Control: private, no-store`. The message is logged as an Ask query marked `[tournament]` with intent `create_tournament`.
- **Kept on the device**: nothing of its own (it uses the Ask browser id and the draft key above).
- **Notes for the app**: The server already does all the fitting (`applyAssist`), so the app only needs to send its form in the `Draft` shape and apply the returned form. `ASSIST_TEXT_MAX` 400, `ASSIST_TEXT_MIN` 3. The helper is not offered in the offline Tournament Manager or for a tournament already made.

---

### 4. The tournament page: masthead, tabs and following (`/tournament/<code>`)

- **What it does**: One public page per tournament: the points table (or series score), every match with its result or live score, the playoffs, awards, leaderboard, squads, activity, an FAQ and Ask. It keeps itself up to date by polling. In the organiser's or a helper's device it is also where the tournament is run.
- **Screens and tabs**:
  - Masthead (dark card): format pill (`formatLabel`: "League", "Double round robin", "League + semi-finals", "League + playoffs", "League + final", "Tri-series", "3-match series"), "Share" button, logo beside the name, venue (link to the turf's page), dates (`whenLabel`: "8 to 15 Nov", "From 8 Nov", a tri-series just "6 Dec"), "N teams · N overs a side", progress line "4 of 6 matches played" with a bar and the view count, a "Champions: <team>" or "Title shared" chip once decided, a "Certificates" button once it is over, then the About strip (feature 13).
  - "Live now": one card per match being scored (red border, LIVE pill, both scores, the chase line, "Ball by ball" link to `/live/<liveCode>`). Two columns on a wide screen.
  - The scorer's desk (only on a device that may score; feature 7).
  - Phone: sticky tabs `Table` (called `Series` for a two-team series), `Matches`, `Playoffs` (only with playoff fixtures), `Manage` (organiser and managers only), `Activity`. With five tabs under 390 px each tab is as wide as its word; under 340 px the text is a size smaller.
  - Wide screen (`lg`): no tabs. Left column: Points table, Awards, Leaderboard/Summary, Playoffs, Manage. Right column: Matches. Playoff groups are not repeated in the Matches column.
  - Under the columns, in order: Team owners, Squads (from an auction), Activity, "Questions people ask", "Ask about this tournament", a one-line footer nav "Start your own tournament · Find a turf (or See the venue) · Report" (Report is a mailto to the site's contact address with subject "Report tournament <code>"), and the helper access line.
  - Manage rows: "Share the link", "Add a match" ("Any two teams"), "Add matches automatically" (league or tri-series with 3+ teams), "Settings" ("Name, overs, points, venue and dates"), "Logo", "Awards", "Managers and scorers" (organiser only), "Count matches on players' stats" (organiser only, with an auction and a match played), "Player auction", one row per team ("Name, short code and owner"), "Take the tournament down" (organiser only, red).
  - A team's players (18 Dec 2026): each team row under Manage ("Nashik Titans" with "Owner: Asha, also plays · 11 players", or "Name, short code, owner and players") opens "Edit <team>": Name, Code, "Owner's name (optional)", the owner's tag, "The owner also plays", and "Players (optional)": a box, one name per line or commas, hint "One per line, or commas. Up to 20. 6 players so far.", note "They show under Squads on the tournament's page, and fill in this team's names when a match is scored live." Refusals: "\"98765 43210\" is not a name. Type names only: no phone number, email or link.", "A team's list holds 20 players at most.", "That is more names than this tournament can keep. Shorten the lists a little (first names are enough), then save again." Kept as `settings.squads` `{ "<teamId>": ["name", ...] }` and saved with the settings change `PATCH /api/tournament/<code> { secret, op: "settings", name, settings }`; a settings change that leaves the `squads` key out keeps the stored squads, one that sends it (even `{}`) replaces them; error `bad` with field `room` when the settings would be too big. The page shows "Squads" / "Added by the organiser." under the table (a fold per team, numbered names) unless a player auction has sold players (then the auction's squads); "Score live" fills each side's names from them. Just created: also "Add each team's players under Manage: tap a team."
  - Settings sheet: Name, Overs a side (blank allowed), four points fields, Venue, Starts/Ends (one Date for a tri-series), Public/Private, "Save settings".
- **States and empty states**:
  - Bad or unknown code: not-found page "Tournament not found" / "This tournament link is not right. Check that you have the whole link, or ask the organiser to send it again." with "Start a live tournament" and "Find a box cricket turf".
  - Could not be read: "The tournament will be back in a moment" / "We could not load it just now. Pull down to refresh, or try again in a minute."
  - Taken down (`status: "removed"`): "This tournament has been taken down" / "The organiser took it off TapTurf. If it is still on, ask them for a new link." and "Taken down <ago> · <stamp>".
  - Poll failing (5xx, timeout or offline): "Can't get the latest scores. Trying again."
  - No matches: "No matches yet." Series card before a result: "No matches yet"; level: "All square"; "<team> leads"; finished: "<team> won the series" or "Series drawn".
  - Playoffs before the league is done: "The places fill in from the table once every league match has a result." Champion box: "To be decided".
  - Just created (`?new=1`): "Your tournament is live" / "Send the link to your players. They see the table, the fixtures and every match you score live, without signing in." Signed out it adds "This phone can manage it. Sign in to manage it from any phone."
- **Who can use it**: Public, no sign-in. Never indexed (`robots: noindex, follow`), not in the sitemap. Controls depend on the device's role (feature 1): `powers(role)` gives `score` (any role), `manage` (host, manager), `host`.
- **API routes**:
  - `GET /api/tournament/<code>` -> `TournamentGetResponse`: `{ tournament: { code, status: "on" | "removed", name, settings, teams: [{ id, name, short }], fixtures: [{ id, stage, slot, round, seq, home, away, day, time, result, live, liveResult }], rev, createdAt, updatedAt }, live: { <fixtureId>: LiveNow }, at, host?, activity?, logo? }`. `LiveNow`: `{ status: "live" | "done" | "off" | "waiting", closed, headline, a, b, batting, updatedAt, result }`. `host` null means nobody to name; left out means it could not be asked. `activity` is `{ log, total }` with the newest 30 entries. `logo` is a version number, 0 for none. Errors: 404 `not_found` (bad code cached a day at the CDN; unknown code a minute), 503 `unavailable`. CDN: fresh 5 s, stale-while-revalidate 8 s, stale-if-error 60 s; the server's data cache holds the tournament 30 s and is purged on every change. At most 40 linked scorecards are read per answer.
  - `PATCH /api/tournament/<code>` body `{ secret, op, ...fields }` (20,000 bytes max) -> `{ ok: true, rev, view }` where `view` is the fresh `TournamentGetResponse` (or null). Ops (`Op` in `types.ts`): `settings { name, settings }`, `team { id, name, short }`, `fixture_add { stage, slot, round, home, away, day, time }`, `fixture_edit { id, round, home, away, day, time }`, `fixture_remove { id }`, `fixture_order { ids }`, `result { id, result | null, home?, away? }`, `live_link { id, liveCode, home?, away? }`, `live_unlink { id }`, `remove`. Errors: `bad` 400 with `field`, `forbidden` 403, `taken` 409 (team name in use), `gone` 410, `slow` 429 (per instance 60 changes a minute per network), `limit` 429 (5,000 changes in a tournament's life), `unavailable` 503. A `live_link` code must be a live scorecard code this server minted.
- **Kept on the device**: `tapturf_tournaments_v1` (secret and role). Nothing else for following.
- **Notes for the app**:
  - Polling (`types.ts`): every 15 s (`TOURNAMENT_LIVE_POLL_MS`) while a match is live and the page is on screen, else every 60 s (`TOURNAMENT_POLL_MS`); never while hidden; one request at a time; 8 s timeout; poll at once on becoming visible or back online. Followers send no query string so they share one CDN copy. Take an answer only if its `rev` is not lower than the one held; `live`, `host`, `activity` and `logo` can change without a rev. Keep the previous `activity` and `logo` when an answer leaves them out.
  - After a `PATCH`, use `view` if `view.tournament.rev >= rev`, else read again with `?v=<rev>` (the query only makes a separate CDN copy).
  - Everything shown is worked out on the client from that one answer by `resolve()` in `lib/tournament/standings.ts`: fixture states, table, playoff teams, champion, `played`, `total`, `qualify`. Port it exactly (it is pure).
  - Share link format: `https://www.tapturf.in/tournament/<code>`. Query flags `?new=1` and `?manage=1` are removed from the address after use.
  - Not done: changing the format or team count, removing a team, an admin take-down button.

---

### 5. Standings and net run rate

- **What it does**: A league or tri-series shows a points table sorted by points, then net run rate (NRR), then wins. A two-team series shows the series score instead. Points per result are the tournament's own (default win 2, tie 1, no result 1, loss 0). NRR is total runs scored per over minus total runs conceded per over across a team's league matches; a side bowled out counts its full overs when "Overs a side" is set (or the match's own overs); a no-result match is left out. Playoff matches do not count in the table.
- **Screens and tabs**: Table tab / "Points table" section. Columns Team, P, W, L, T, NR, Pts, NRR (T and NR hide under 360 px; the team column is sticky). Rows that go through to the playoffs are marked, with a legend "Top 4 go to the semi-finals" / "playoffs" (IPL) / "Top 2 go to the final". Under the table: "Win 2, tie 1, no result 1. Level on points: net run rate, then wins. A side bowled out counts the full 6 overs." Series card: big "2 - 1", the status line, tied and no-result counts, and an "NRR:" line for the two teams.
- **States and empty states**: Before any result, teams are listed in the order entered and nobody is marked as going through. Negative NRR is red, positive green.
- **Who can use it**: public.
- **API routes**: none of its own; worked out from `GET /api/tournament/<code>`.
- **Kept on the device**: nothing.
- **Notes for the app**: The sums are `computeStandings`, `decideResult`, `describeResult`, `seriesStatus` in `lib/cricket/nrr.ts` (shared with the NRR tools; outside this section but required). A fixture's result is, first that applies: a hand result (`fixture.result`); its linked live scorecard while readable (live counts for nothing yet, finished counts); the `liveResult` kept on the fixture. A hand result always wins. A hand result may carry `text` (the sender's own margin words, used by turf sessions), shown instead of the page's wording.

---

### 6. Fixtures: the list, numbering, adding, editing, reordering, own overs

- **What it does**: Every match is a fixture with two teams (or playoff places), an optional day and time, and a result. League matches are named "Match 1", "Match 2" by their place in the tournament's order; the database keeps that order the order of play (a league match that has just begun moves up behind those already begun), so Match 1 is the first match played. There are no rounds anywhere on screen. Managers and the organiser can add a match, edit teams/day/time, give one match its own overs, move matches, and take a match out. Fixtures can also be added in bulk from "matches per team".
- **Screens and tabs**:
  - Matches tab / section: buttons "Add a match" (organiser/manager) and "Share fixtures" (anyone). Groups: by day when any fixture has a day (headings like "Sat 8 Nov", then "Date to be set"), else one list "Matches", then "Semi-finals" or "Playoffs" (IPL), then "Final".
  - Fixture card: title ("Match 3", "Final · 7 overs" when it has its own overs), day and time, a state mark (LIVE pill, "Result", "Paused"), both teams with scores "45/3 (5.2)", the result line, "Player of the match: <name>", the chase headline while live, "The live scorecard stopped updating." when stalled. Buttons by role: "Watch live" / "Scorecard so far" / "Scorecard" (anyone, when a scorecard exists), "Score live", "Toss", "Open the scorer", "Enter result" / "Correct result" / "Edit result", a three-dots "More" button, and a pencil (organiser/manager).
  - Pencil sheet ("Edit Match 3" or "Add a match"): Team A, Team B (playoffs: First, Second, with "From the table"), Day, Time, "Overs a side for this match" (empty is the tournament's), Save, "Move up", "Move down", "Unlink the live scorecard", "Take this match out".
  - "Add matches automatically" sheet ("Make the fixtures"): subtitle such as "Each team has 4 league matches now."; a select "League matches for each team"; "This adds 6 matches, in 2 new rounds." with the first six pairings; "Matches already here stay as they are. Nothing is taken out. The new matches have no day set. The pencil on a match sets its day and time."; button "Add 6 matches", progress "Adding 3 of 6".
- **States and empty states**: "Pick both teams." / "Pick two different teams." / confirm "This match has a result. Change its teams anyway? The result stays with the new teams." / confirm "Take Match 3 out of the tournament? Its result stops counting." / "That is too many matches with overs of their own. Change the tournament's overs under Settings." Auto-add: "Every team already has that many, so there is nothing to add." / "That is more than 50 matches to add in one go. Pick a smaller number first, then come back for the rest." / "3 matches of 6 added, then it stopped: <why> Open this again to add the rest."
- **Who can use it**: view, public. Add, edit, remove, reorder, own overs: organiser and manager (the secret, checked in the database). A scorer cannot; the More sheet tells them "Changing teams, the day or the order is for the organiser or a manager."
- **API routes**: `PATCH /api/tournament/<code>` with `fixture_add`, `fixture_edit`, `fixture_remove`, `fixture_order` (all fixture ids in the new order), and `settings` (for `fixtureOvers`). Auto-add sends one `fixture_add` per match, one after another, then a `settings` change with the new `each` or `legs`.
- **Kept on the device**: nothing.
- **Notes for the app**: `fixtureTitle`, `groupFixtures`, `dayLabel` ("Sat 8 Nov"), `timeLabel` ("7:30 pm", "12 noon") in `lib/tournament/format.ts`. A new match takes the last league round number; the round is sent but never shown. Own overs: `settings.fixtureOvers` maps fixture id to overs (1 to 50, at most 40 matches, `MAX_OWN_OVERS`); saved as a `settings` change before the `fixture_edit`. `AUTO_ADD_MAX` 50 (`lib/tournament/autoFixtures.ts`). A fixture taken out is only marked in the database and disappears from the read. The played-order trigger is in `20270107_tournament_played_order.sql` (from the notes); before it is applied, matches are numbered by the organiser's order. Not done: dragging to reorder, moving a playoff, a "played at" time on cards, adding playoffs automatically.

---

### 7. Scoring a match: Score live, Toss, linking a scorecard, typed results

- **What it does**: A match can be scored ball by ball on the Live Cricket Scorer, or its result typed in. "Score live" opens the scorer with the two teams, overs, title and venue filled in (and squads from an auction when there is one); once that match's live link has a code, the fixture is linked to it automatically, followers see the score on the tournament page, and when the scorecard finishes its result is kept on the fixture. "Toss" opens the toss tool for that match and then the scorer with who bats first. A scorer can also restart a match with a new scorecard, put one of their existing scorecards on a match, take a scorecard off, and exchange two matches' places.
- **Screens and tabs**:
  - Scorer's desk (under the masthead, only for a device with a secret): "Being scored" and "Stopped part of the way" rows with "Open the scorer" and "Watch live"; "Up next" (the first match not started) with "Score live" and "Toss".
  - A match's More sheet (`MatchActionsSheet`): "Score live", "Toss"; for a match with a scorecard and no result, "Open the scorer" and "Start again with a new scorecard"; "Use a scorecard you already started" (a picker of the account's own live cricket scorecards, same two teams first and marked "Same two teams", others marked "Already a match of <name>" where that applies); "Take the scorecard off this match"; "Enter the result by hand" / "Edit the result" / "Correct the result"; "Edit teams, day and time"; and under "Order": "Play this next", "Move up", "Move down" (organiser/manager). After a move it stays open and says "Now Match 2."
  - Result sheet ("Enter the result" / "Edit the result"): per team Runs, Wickets (max 30), Overs, and "All out (counts the full N overs for NRR)" when overs are set; "Batted first"; "Result" select: From the scores, <home> won, <away> won, Tie, No result (hint "For a DLS result or a super over, pick the winner."); "Player of the match (optional)" when the tournament gives that award; "Save result"; and for a hand result "Use the live scorecard's result" or "Clear the result".
- **States and empty states**: Result sheet opened on a live-scored match: "Filled in from the live scorecard. Change anything that is wrong; your result then counts instead." Confirms: "Start Match 3 again with a new scorecard? The scorecard on it now is taken off the match (it is not erased: its link still opens)." / "Take the live scorecard off this match? Its score stops showing here. The scorecard itself is not erased." Picker: "Finding your live scorecards" / "Sign in to see the scorecards you started." / "No live scorecard of yours to use. In the scorer, turn on the match's live link first: it then shows here." / "Couldn't read your scorecards just now. Try again." / "Done. The score shows on this match now." A scorer who tries something else: "A scorer can score matches and enter results. Ask the organiser for anything else." Fixture states: `scheduled`, `live` (with `closed` true after 2 hours with no update: shown as "Paused"), `done`.
- **Who can use it**: every role with a secret (host, manager, scorer). The database allows a scorer only `result`, `live_link`, `live_unlink`. A scorer scores on their own phone with their own live link; a match being scored on another phone cannot be taken over.
- **API routes**: `PATCH /api/tournament/<code>` with `result` (send `home`/`away` to pin a playoff's teams filled from the table), `live_link`, `live_unlink`, `fixture_edit`, `fixture_order`. The picker reads `GET /api/live/mine` (other section). The live scorecard's own writes go through `/api/live/<code>` (other section); after a finished write the server copies the result onto every fixture linked to that scorecard.
- **Kept on the device**:
  - localStorage `tapturf_tournament_score_v1`: the one hand-off `ScoreHandoff` `{ code, fixture, title, teamA, teamB, overs, venue, home, away, at, playersA?, playersB?, profilesA?, profilesB?, matchId?, linked? }`, valid 30 minutes (`HANDOFF_FOR_MS`).
  - localStorage `tapturf_tournament_score_links_v1`: `{ v: 1, list: [{ matchId, code, fixture, title, home, away, at, linked? }] }`, newest 30: every scorer match started for a fixture, so each is linked when its live link gets a code.
- **Notes for the app**: Deep links: scorer `/tools/cricket-live-scorer?tournament=<code>&fixture=<id>`; toss `/tools/cricket-toss?t=<code>&f=<fixture>` (only ids ride in the address; team names come from the hand-off on the same device). The scorer takes who bats first from the toss only when the toss's two teams are the match's two in the same order, and says "From your toss: A bat first." The auto-link (`useScoreLink`) retries after a refusal at most every 20 s. "Start again" sends `live_unlink` first, then opens the scorer as for a new match. Exchange of two matches (`exchangeOps`): two `fixture_edit`s swapping round/day/time where they differ, then one `fixture_order`. The live scorecard page shows a banner linking back to the tournament ("League · Match 3 of 6", tournament name, "Next: ...", "Points table and fixtures"); that belongs to the live scorecard section. Not done: letting a scorer move matches, linking from inside the scorer, a non-cricket scoreboard picked for a fixture.

---

### 8. Playoffs

- **What it does**: After the league: a final (1st v 2nd), semi-finals (1st v 4th, 2nd v 3rd, then a final), or IPL style (Qualifier 1: 1st v 2nd; Eliminator: 3rd v 4th; Qualifier 2: loser of Qualifier 1 v winner of the Eliminator; Final: the two Qualifiers' winners). Playoff teams are empty until every league match has a result, then filled from the table; a final after semis takes their winners. A tie or no result in a semi sends the team listed first through unless the organiser sets the winner; in the final the title is shared.
- **Screens and tabs**: Playoffs tab / section (`Bracket`): semis (or Qualifier 1 and Eliminator) on the left, the final (with Qualifier 2 above it in IPL style) and a Champions box on the right from 640 px; stacked on a phone. Each card shows seed tags beside teams ("1st", "4th", "SF1", "Lost Q1", "Elim", "Q1", "Q2") and place names until filled ("Winner SF1", "Loser Qualifier 1", "Winner Eliminator"). IPL style adds: "Qualifier 1's winner goes straight to the final. Its loser plays the Eliminator's winner in Qualifier 2 for the other place."
- **States and empty states**: "The places fill in from the table once every league match has a result." Champions box: "To be decided" / the team / "Title shared".
- **Who can use it**: public to view; scoring and results as feature 7; the pencil (pin teams by hand) organiser/manager.
- **API routes**: none of its own.
- **Kept on the device**: nothing.
- **Notes for the app**: all in `resolve()`; `qualify` is 4 with semis or IPL, 2 with a final only, else 0. A fixture filled from the table has `filled: true`; when it is scored or given a result the client sends `home`/`away` so the teams are pinned.

---

### 9. Awards

- **What it does**: A tournament can give six awards: Player of the match, MVP, Player of the tournament (league) or Player of the series (series, tri-series), Best batter, Best bowler, Best fielder. The organiser picks which, can rename each and the section, add up to five awards of their own, and names every winner by hand (a name and optionally a team). For matches scored live the page also works out who leads each award from the scorecards and offers that name with one tap. An option "One award a player" passes over someone already named or leading for another award, MVP first.
- **Screens and tabs**:
  - Setup: switches for the six awards (`AwardChoices`), all on, with the note "Shown on the tournament's page. You name the winners; for matches scored live, TapTurf shows who leads. Rename them or add your own later, under Manage, Awards."
  - Page: section headed "Awards" (or the organiser's title) under the points table: one row per award with the winner, or "Leading: Imran · Royals" with the numbers, or "Top of the scorecards" once every match is played, or "To be named"; Player of the match says "Named after every match". One line explains the sums (`AWARDS_COPY.how`); with one award a player, `AWARDS_COPY.howOnce`.
  - Manage > Awards sheet (`AwardsEditor`): "Section name", the switches, "One award a player", each award with "Rename", "Winner's name", a team select and "Use <leader>", then "Your own awards" with "Add an award", "Award's name", "Remove"; "Save awards".
  - Each finished fixture card shows "Player of the match: <name>" (the typed one, else the scorecard's own).
- **States and empty states**: A tournament from before awards shows nothing until its organiser opens Manage > Awards (row subtitle "MVP, best batter, your own awards and more"). A tournament of typed results only: every award says "To be named". A repeated name in the sheet: "Already named for Best batter." (not refused). Name refused: "Type the player's name only: no phone number, email or link."
- **Who can use it**: view, public. Edit: organiser and manager (a `settings` change).
- **API routes**:
  - `GET /api/tournament/<code>/awards` -> `AwardLeaders`: `{ matches, mvp, player, batter, bowler, fielder, ranks: { <award>: [{ name, team, text }] up to 10 }, match: { <fixtureId>: "<player of the match text>" } }`; each leader is `{ name, team, text } | null`. Errors: 404 `not_found`, 503 `unavailable`. Cache: browser 30 s, CDN 60 s, stale-while-revalidate 300 s. No database function of its own; built from the same reads Ask uses.
  - Saving: `PATCH` op `settings` with `settings.awards = { has: AwardKey[], won?: { <award>: { name, team } }, title?, names?, more?: [{ name, won? }], once?: true }`. A typed player of the match rides in a hand result as `result.potm`.
- **Kept on the device**: nothing.
- **Notes for the app**: Constants in `lib/tournament/awards.ts`: `AWARD_KEYS` = match, mvp, player, batter, bowler, fielder; `AWARD_NAME_MAX` 40; `AWARD_TITLE_MAX` 30; `OWN_AWARDS_MAX` 5; `RANKS_MAX` 10; `PLAYER_POINTS` = 1 per run, 20 per wicket, 8 per catch, stumping or run out. The page asks the awards route only when the tournament gives awards and some fixture has `live` or `liveResult`, once per count of matches played, never on a timer. Leaders are never called winners. Quick-mode placeholder names ("Batter 1") are nobody. Not done: award certificates, a player linked to an account, telling anyone they were named, awards for non-cricket boards.

---

### 10. Leaderboard and tournament summary

- **What it does**: From the first played match the page shows a "Leaderboard": batting, bowling, fielding and MVP points tables (ten rows each), totals and records, built only from matches scored ball by ball on TapTurf. Once every match is played the same section is headed "Tournament summary" and adds the champion. It can be shared as text.
- **Screens and tabs**: under Awards on the Table tab. Four table tabs "Batting" (Inns, NO, Runs, Avg, SR, HS, 4s, 6s), "Bowling" (Wkts, Ov, Runs, Econ, Avg, Best), "Fielding" (Ct, St, RO, Total), "MVP points" (Bat, Bowl, Field, Pts). The player column stays in view while numbers scroll sideways. Then a totals line ("12 matches · 1,840 runs · 96 wickets · 54 sixes · 120 fours"), "Records" (highest score, best bowling, most sixes, most fours, highest team total, biggest win by runs and by wickets), "MVP points: 1 for a run, 20 for a wicket, 8 for a catch, stumping or run out.", and "Share leaderboard" / "Share summary" (the system share sheet, else copied: "Leaderboard copied" / "Summary copied").
- **States and empty states**: before any match: heading "Leaderboard" and "Most runs, most wickets, fielding and MVP points show here after the first match, for every match scored live on TapTurf." Loading: "Working out the leaderboard" / "Working out the summary". Failed: "The leaderboard could not be read just now." / "The summary could not be read just now." Under the tables while running: "From the 3 matches played so far, scored live on TapTurf. Updated after each match." or, with typed results among them, "From the 2 matches scored live on TapTurf, of 3 played so far. A result that was typed in has no scorecard, so its players are not counted. Updated after each match." Typed results only: "Batting, bowling and fielding numbers come from matches scored live on TapTurf. The results so far were typed in, so there are none yet." (finished: "This tournament's results were typed in, so there are none.").
- **Who can use it**: public.
- **API routes**: `GET /api/tournament/<code>/summary?p=<matches played>` -> `{ played, total, scored, champion (name, "shared" or null), totals: { runs, wickets, fours, sixes } | null, batting[], bowling[], fielding[], mvp[], records: [{ label, text }] }` (row shapes in `lib/tournament/summary.ts`). `p` is read by nobody; it only gives each count its own CDN copy. Errors 404, 503. Cache: browser 30 s, CDN 60 s, stale-while-revalidate 300 s.
- **Kept on the device**: nothing.
- **Notes for the app**: `SUMMARY_ROWS` 10. Ask once a match is played and again only when `played` changes. Only finished matches count. Share text is `summaryText` (top three of each table, the records, the link last; first line "<name>: leaderboard after 3 matches" or "<name>: tournament summary"). Not done: a summary picture, the leaderboard in the offline tool, strike-rate or economy leaders, rows linked to profiles.

---

### 11. Squads, team owners, "owner also plays", and the hand-over from an auction

- **What it does**: A tournament has teams but no player lists of its own. If a player auction was held for it (same account), the tournament page shows each team's squad with prices, and "Score live" starts the scorer's name lists with those squads and tags the players the auction links to public profiles, so the match counts on their stats. Separately, the organiser can type an owner per team, tick "The owner also plays", and tag the owner's TapTurf profile. An auction's results offer "Take these teams into a tournament", which opens the create form with the auction's teams.
- **Screens and tabs**:
  - Manage > team row > "Edit <team>" sheet: Name (30), Code (4), "Owner's name (optional)" (30), "Tag the owner's TapTurf profile" (player search; only people who let others find them), checkbox "The owner also plays" ("Shown on the tournament's page, and the owner's name is in this team's list when a match is scored."), Save.
  - Page: "Team owners" list (only when some team has one): team, owner's name, `@username` link to `/u/<username>`, chip "also plays".
  - Page: squads section from the auction: before players are sold, one line "Player auction" with "On now. Watch it live." or "The squads will show here once players are sold."; after, each team's squad with price or "Kept"; an owner who plays is row 1 marked "Owner".
  - Manage > "Player auction": "Open the auction held for this tournament" (to `/auction/<code>`) or "Pick the teams by auction: purses, bids and a big screen" (to `/auction/new?tournament=<code>`).
  - Auction results > "Take these teams into a tournament" > `/tournament/new?auction=<code>`: 2 teams start a series, 3 a tri-series, more a League + playoffs; the name is prefilled.
- **States and empty states**: "A team needs a name." / "Type the owner's name only: no phone number, email or link." / "Type the owner's name first." (when plays or a tag is set with no name) / "Another team already has that name." No auction: no squads section at all.
- **Who can use it**: view, public. Edit team and owner: organiser, manager. Linking an auction to the new tournament happens only on the device that holds the auction desk's secret.
- **API routes**: `PATCH` op `team { id, name, short }`; owners via op `settings` with `settings.owners = { <teamId>: { name, plays, u? } }`. The page reads `GET /api/auction/for/<tournamentCode>` -> `{ code }` (auction section; CDN 300 s) and then the auction and its tags.
- **Kept on the device**: `tapturf_tournament_from_auction_v1` (sessionStorage, see feature 2).
- **Notes for the app**: Owner usernames are never served as stored: every read runs them through the live tag check, so a profile that turns off "Let others find and tag me" loses the tag at once. `OWNER_NAME_MAX` 30 (`lib/tournament/owners.ts`). When a match is scored, an owner who plays leads that team's name list (`namesWithOwner`), never twice. Teams cannot be added or removed after creating. Not done: a squad list for a tournament with no auction.

---

### 12. Managers and scorers (helpers)

- **What it does**: The organiser adds other TapTurf players by public username as a manager (everything except taking the tournament down and choosing helpers) or a scorer (results and live scorecards only). The person is told once in the app (notification type `tournament_helper_added`, linking to `/tournament/<code>?manage=1`; no email), sees the tournament under My tournaments, and when they open it signed in their phone gets its own secret. Taking someone off ends their access at once. Eight helpers at a time, forty ever (notes; the route accepts `n` 1 to 40).
- **Screens and tabs**: Manage > "Managers and scorers" sheet (organiser only): intro text; the list (photo, name, `@username`, "Using it on their phone" or "Hasn't opened it yet", role chip, "Make a scorer" / "Make a manager", "Take off"); "Find them on TapTurf" search ("They need a TapTurf account with a public profile. Search by name or @username."); "They can": Scorer ("Score matches and enter results") or Manager ("Also change matches, teams and settings"); button "Add as a scorer" / "Add as a manager".
- **States and empty states**: "Nobody yet. Add your umpire as a scorer, or a co-organiser as a manager." / "Adding helpers isn't available yet." (database file not applied) / "A tournament can have 8 helpers at a time. Take someone off to add another." / "No public TapTurf profile by that name. Ask them to sign in to TapTurf and check their username in Profile." / "That is your own account: you already run it." / "Only the organiser can choose who helps." / confirm "Take <name> off? Their phone can change nothing from now." Success lines: "<name> is a scorer now. They are told in the app: when they open the tournament signed in, their phone can score it." A helper whose account is gone is listed as "An account that is gone" so it can be taken off.
- **Who can use it**: the organiser's own secret only; a helper's secret is refused (`forbidden`). The player search needs a sign-in ("Sign in to find people on TapTurf.").
- **API routes**: `POST /api/tournament/<code>/helpers` body `{ secret, do: "list" }` | `{ secret, do: "add", username, role: "manager" | "scorer" }` | `{ secret, do: "set", n, role: "manager" | "scorer" | "none" }`. Every success answers `{ list: [{ n, role, name, username, photo, on }], max }`. Username is lower-cased, a leading `@` dropped, must match `[a-z0-9_]{3,20}`. Errors: `bad` 400, `forbidden` 403, `none` 404 (no public profile of that name), `self` 409, `limit` 409, `gone` 410, `slow` 429, `off` 503, `unavailable` 503. No caching.
- **Kept on the device**: the helper's own entry in `tapturf_tournaments_v1` with `role`.
- **Notes for the app**: The list never carries an account id, only `n` (the helper's number in that tournament). `mayDo(role, op)` mirrors the database rule: host all; manager all but `remove`; scorer `result`, `live_link`, `live_unlink`. A manager can change the logo; a scorer cannot. Depends on `20261225_tournament_helpers.sql`. Not done: an invite link for someone without an account, a helper leaving by themselves, naming the scorer on a match.

---

### 13. "Started by" and the About strip

- **What it does**: The foot of the masthead says when the tournament was started, who started it (only an organiser who was signed in and has a public profile right now), how long it has been running, how many matches were scored live, and when it last changed. All times are India's.
- **Screens and tabs**: `TournamentAbout`. With someone to name: their photo with their best medal, "Started 16 Nov by" over their name and verified tick, the whole row a link to `/u/<username>`; then "Running for 7 days · 3 scored live" and "Updated 2 h ago · Sun 22 Nov, 9:14 pm". With nobody to name: "Started 16 Nov · Running for 7 days · 3 scored live" and the Updated line. Under Manage the organiser sees one line about their own name (`hostNote`).
- **States and empty states**: "Started today" / "Started yesterday" / "Started 16 Nov" (year added when not this year); "Set up 10 Nov" when the organiser gave a start date on another day. "Running for N days/weeks/months" only with a result, matches still to play, a change in the last 14 days, started 2+ India days ago and no dates of its own. "All 4 scored live" when every match was. No Updated line for one never changed; from a week on it is the day and time alone. Organiser's line: "Your name and photo show on this page, linked to your profile, because your profile is public. To hide them, turn off "Let others find and tag me"." (link "Open that switch" to `/dashboard?tab=profile#find-and-tag`), or "This page shows no name for who started it..." with the reason (not signed in, no username with link "Pick a username", profile not public); no line when the server could not ask.
- **Who can use it**: public. There is no per-tournament setting; the profile's one switch decides.
- **API routes**: rides in `GET /api/tournament/<code>` as `host: { username, name, photo, verified, medal, medals } | null` (left out when it could not be asked).
- **Kept on the device**: nothing.
- **Notes for the app**: Words are `lib/tournament/about.ts` (`aboutOf`, `QUIET_AFTER_DAYS` 14) and `lib/tournament/host.ts`. The server never shows a cached host older than 90 s (`HOST_COPY_MAX_MS`), so a profile switched off disappears within about a minute and a half on a new load and at the next poll on an open page. The name is never in page titles or share previews. Depends on `20261123_tournament_host.sql`; before it, nobody is named.

---

### 14. Logo

- **What it does**: The organiser (or a manager) can set one small picture shown beside the tournament's name on its page. The device shrinks it first (whole picture on a white square, at most 256 px, JPEG under 60,000 bytes). It is saved as soon as it is picked.
- **Screens and tabs**: Manage > "Logo" row (subtitle "Shown beside the name on its page" or "Change it or take it off") > sheet with `LogoPicker`: "Add a logo" / "Change logo" / "Remove logo", hint "Any picture from your phone. It is made small before it is sent, and shown whole." Shown in the masthead at 56 px (72 px from `sm`), alt "<name> logo".
- **States and empty states**: "Logo added." / "Logo changed." / "Logo removed." / "Sending the logo" / "That file isn't a picture this phone can read. Try another one." / "That picture couldn't be used. Try another one." / "Only the organiser can change the logo." / "This has been taken down, so its logo can't be changed." / "The logo has been changed too many times. It stays as it is." / "Logos aren't available yet." No logo or a failed load draws nothing.
- **Who can use it**: organiser or manager, by the device secret; never a scorer.
- **API routes**:
  - `GET /api/tournament/<code>/logo?v=<version>` -> the image bytes (`image/jpeg`, `image/png` or `image/webp`), only at the logo's current version. Missing or wrong version, or no logo: 404. 429 when a network makes more than 600 uncached requests a minute. Cache 600 s (browser and CDN), `nosniff`, sandboxed CSP.
  - `POST /api/tournament/<code>/logo` body `{ secret, mime, data }` (`data` base64; body at most 90,000 bytes) -> `{ ok: true, v }`.
  - `DELETE /api/tournament/<code>/logo` body `{ secret }` -> `{ ok: true }`.
  - Errors for both writes: `bad` 400, `forbidden` 403, `gone` 410, `limit` 429 (200 changes in a logo's life, notes), `slow` 429 (20 changes a minute per network), `off` 503, `unavailable` 503.
- **Kept on the device**: nothing.
- **Notes for the app**: Build the image URL from the `logo` version in the tournament read; never request without `v`. A version is never reused; 0 means none. The version is not part of `rev`. Never SVG. Depends on `20261228_event_logos.sql`. Not shown on: the create screen, share pictures, certificates, Live page cards, turf page cards, Me tab lists.

---

### 15. Venue from TapTurf turfs, and "On at this turf" (`/api/turf-events`)

- **What it does**: The organiser can pick the venue from TapTurf's listed turfs by name; the tournament page then links to the turf's page. While the tournament is on, kept with an account and not Private, the turf's own page shows it in a section "On at this turf" ("Coming up at this turf" when every tournament listed is still to start) with a card per tournament: its name, a "Live now · Titans v Kings" row for each match being scored, format, start and progress, the next match, and a link "Points table and fixtures" ("Series score and fixtures" for a series). It never says who organises it.
- **Screens and tabs**: `VenuePicker` in the create form and in Manage > Settings: search box "Search TapTurf turfs by name", up to six results, an X to remove. The turf page section is drawn by `components/turf/TurfEventsCard.tsx` (turf page section of the inventory).
- **States and empty states**: no match: "No turf by that name on TapTurf yet." Under a picked venue: signed in, "This tournament will show on the turf's page while it is on."; signed out, "Sign in and this tournament will show on the turf's page while it is on." A turf with nothing on has no section, no heading and no empty state.
- **Who can use it**: picking: organiser/manager. The turf page section: public.
- **API routes**:
  - `GET /api/turf-events` (no query) -> `{ turfs: [{ turf: <turfId>, tournaments: [{ code, name, format, legs, matches, playoffs, started, starts, played, total, live: [{ code, home, away }], next: { stage, slot, n, home, away, day, time } | null }] }] }`. One list for all of India: at most 200 turfs and 3 tournaments a turf. A tournament is in it when its status is on, it has an account, its venue is an active listed turf, it is not Private, and it was changed in the last 14 India days or has a match being scored now (scorecard live and updated in the last 2 hours). Before the database file: an empty list. Failed read: 503 `unavailable` with `Retry-After: 30`. Cache: `public, max-age=60, s-maxage=60, stale-while-revalidate=120`.
  - The picker uses `GET /api/turfs/list?q=<term>&limit=6` (turf listing section).
- **Kept on the device**: sessionStorage `tt_turf_events_v1`: the list as read, kept 5 minutes per tab (`TURF_EVENTS_KEEP_MS`).
- **Notes for the app**: The venue is stored in `settings.venue` as `{ id, slug, name, area }` with `id` the turf's UUID; never match a venue by its text. The website's turf page reads the list in the browser only (once per tab in 5 minutes, when the page is idle and on screen) and inserts the section only while its place is off screen, so nothing in view moves; an app has no such constraint but should keep the 5 minute rule. Words: `lib/tournament/turfEvents.ts` (`EVENTS_HEADING`, `eventItem`, `comingUp`). A turf session made from a game on a listed turf appears the same way. Taking the venue off removes it from the turf's page within about ten minutes. An in-app notice `tournament_on_turf_page` was sent once to organisers (notes).

---

### 16. Public or Private, and tournament cards on `/live`

- **What it does**: The organiser chooses "Who can see it": Public (default) puts the tournament on TapTurf's Live page and on its venue's page; Private means by its link only. A scorecard that is a tournament's match follows the tournament's choice.
- **Screens and tabs**: the `VisibilityChoice` control (two buttons Public / Private and one line) on the create form and in Manage > Settings. On `/live` (Live page section of the inventory), "Tournaments" lists cards built like the turf page's card with the venue's name and area and a last line "Created Fri 4 Dec · Updated today, 7:29 am"; "Sort": "Last updated" (default) or "Newest" when two or more cards have times.
- **States and empty states**: Public line: "Anyone can find this tournament on TapTurf's Live page. With a TapTurf turf as its venue it shows on that turf's page too." Private line: "Only people you send the link to can see this tournament. It is on no list, and not on its turf's page." The offline tool's Go live card says "It will be public on TapTurf's Live page. To keep it to people with the link, pick Private under Manage, Settings on its page."
- **Who can use it**: organiser/manager.
- **API routes**: stored as `settings.listed` (true, false or absent; absent counts as public) through `POST /api/tournament` and `PATCH` op `settings`. The Live page reads `GET /api/live/browse` (other section).
- **Kept on the device**: nothing for tournaments (the choice is in the draft across sign-in).
- **Notes for the app**: `LISTED_BY_DEFAULT` true, `isListed(x)` is `x !== false` (`lib/live/visibility.ts`). A save that does not choose must leave an old tournament without the key (send `listed` only when it is a real boolean). Only tournaments kept with an account are ever listed.

---

### 17. Activity log

- **What it does**: The Activity tab lists what happened and when, newest first: the tournament started, settings changed, teams renamed, matches added, moved, changed or taken out, a match going live, results, corrections, results cleared, the league stage ending, the tournament finishing. It never says who made a change.
- **Screens and tabs**: Activity tab on a phone; last section (two columns) on a wide screen. Ten lines, then "Show all" / "Show all N" / "Show fewer". Each line has an icon by kind, the text (a result or "went live" line may link to `/live/<code>`), and a time "2 h ago · Sun 22 Nov, 9:14 pm" (from a week on, the day and time alone).
- **States and empty states**: no lines: the section is not drawn. Loading the rest: "Loading the earlier activity." Failed: "Couldn't load the earlier activity. Tap Show fewer, then Show all, to try again." Example lines (`logLine`): "Tournament started" ("<name> started the tournament" when a host is named), "Tournament renamed: X", "Venue set: X", "Dates changed: 8 to 15 nov", "Overs a side changed: 6 → 7", "Points changed: win 2, tie 1, no result 1", "Team renamed: A → B", "Match added: Titans v Kings, Sat 28 Nov, 7:30 pm", "Match taken out: ...", "Titans v Kings went live", "Titans beat Kings by 12 runs" or "Titans v Kings: Match tied", "Result corrected: ...", "Result updated: ..." (changed by its scorecard), "Result cleared: ...", "League stage over: the final is set", "Tournament finished" with "Champions: Titans", "Series finished".
- **Who can use it**: public.
- **API routes**:
  - Newest 30 entries ride in every `GET /api/tournament/<code>` as `activity: { log, total }`.
  - `GET /api/tournament/<code>/activity` -> `{ log, total }`, every entry oldest first (at most 100 are kept). Asked only when "Show all" is open on a log longer than 30, and again only when the log has moved on. Errors: 404 `not_found`, 503 `unavailable`. Same CDN timers as the tournament read (5 s + 8 s).
- **Kept on the device**: nothing.
- **Notes for the app**: Entry shapes `LogEntry` in `lib/tournament/activity.ts` (`k`: name, venue, dates, overs, points, format, team, team_add, fx_add, fx_move, fx_teams, fx_out, live, res, fix, clear, draw, done; `at` in ms). `ACTIVITY_SHOWN` 10, `ACTIVITY_KEPT` 100, `ACTIVITY_POLL_MAX` 30. The page also works some lines out itself ("Tournament started" from `createdAt`, results of finished live scorecards), so a tournament with an empty log still has lines; port `activityLines`. An unknown `k` draws nothing. Depends on `20261128_tournament_activity.sql` (database triggers write the log; from the notes).

---

### 18. FAQ on the page

- **What it does**: "Questions people ask": a list of questions and answers built from this tournament's own settings. A league or tri-series lists eleven; a series replaces the first three with "How is the series decided?".
- **Screens and tabs**: under the page's sections and above Ask, on every tab of a phone. Heading "Questions people ask", line "How this page works: the table, the awards, who keeps the scores." Each question folds open.
- **States and empty states**: none. Questions: "How is the points table worked out?", "What is net run rate (NRR)?", "Who goes through to the playoffs?", "Are the awards decided automatically?", "Who updates the scores?", "How do I follow a match live?", "A score looks wrong. Who can fix it?", "Can I share this tournament?", "Who can see this tournament?", "How do I run a tournament like this?" (link "Start a tournament" to `/tournament/new`), "I'm the organiser. Where do I change things?".
- **Who can use it**: public.
- **API routes**: none.
- **Kept on the device**: nothing.
- **Notes for the app**: `tournamentFaq(input)` in `lib/tournament/faq.ts` with input `{ series, points, qualify, awards, once }`. The answers use the tournament's own points and playoff count. Ask on the page answers the same questions with the same words. No FAQ structured data.

---

### 19. Sharing: the link, the fixtures picture, certificates

- **What it does**: Anyone on the page can share the link, make a picture of the fixtures, and, once the tournament is over, make a certificate for a team or a player's name. Pictures are drawn on the device; nothing is uploaded or stored.
- **Screens and tabs**:
  - Share sheet ("Share the tournament" / "Anyone with the link can follow the table, the fixtures and live scores. No app or sign-in needed."): WhatsApp (`https://wa.me/?text=...`), the system share sheet where there is one, "Copy link" ("Link copied"), and a QR code toggle ("Scan to follow the tournament").
  - "Share fixtures" sheet: 1080 x 1350 pictures, twelve matches each ("1 of 2"), with "Previous picture", "Next picture", share and "Save image". Each picture: "FIXTURES" or "FIXTURES AND RESULTS", the name, the format line ("League + final · 6 overs a side · <venue>"), then each match with its name, sides, day and time and its result; footer "Fixtures on TapTurf".
  - "Certificates" sheet (button in the masthead once over): pick a team, optional "Player's name" (40 characters, "Optional. Leave empty for the team's own certificate."), preview, "Download" and share. The winning team gets "CHAMPIONS", others "CERTIFICATE OF PARTICIPATION"; it names the tournament, format, venue, dates (the day it finished when none were set), "Organised by <name>" only when the page names a host, and the tournament's address; footer "Made on TapTurf". A4-shaped PNG, 1754 x 1240.
- **States and empty states**: "Saved the picture to your downloads." / "Saved picture 2 of 3 to your downloads." / "Couldn't make the picture." / "Couldn't share the pictures together. Share or save them one at a time." / "Saved the certificate to your downloads." / "Couldn't make the certificate."
- **Who can use it**: public.
- **API routes**: none.
- **Kept on the device**: nothing.
- **Notes for the app**: Share text: "Follow <name> on TapTurf: the points table, fixtures, results and live scores.\n<url>" (`shareText`). `PER_PAGE` 12, `SHARE_ALL_MAX` 10 (more pictures than that: only the one on screen is shared). Certificates are ready when `res.champion != null` or every match is played (`certificatesReady`). A certificate is a keepsake: the player's name is whatever was typed. Layouts: `lib/tournament/fixturesImage.ts`, `certificate.ts`, drawn by `components/tournament/drawFixtures.ts`, `drawCertificate.ts`. Not done: runners-up, award certificates, a PDF.

---

### 20. Ask TapTurf on a tournament page

- **What it does**: "Ask about this tournament" opens the Ask chat with the tournament as context. Questions are answered from the table, results and the scorecards of matches scored live. The usual questions are answered by code with no model call; only others reach a language model, which may only say which view to work out (code computes every number). On the organiser's or a manager's device, Ask can also make some changes when asked.
- **Screens and tabs**: a card at the foot of the page: "Got a question about this tournament?" with "Who's ahead, any result, the top scorer or one player's numbers: answered from this page's table and scorecards." (or, with no scored match, "Who's ahead, any result or the next match: answered from this page's table and results."), button "Ask about this tournament". The chat shows up to four chips built from what the tournament has ("What's on now?", "Who won the tournament?", "Who's leading the table?" / "What's the series score?", "Who's the top scorer?", "Most wickets?", "Latest result?", "When's the next match?", "Who's playing?", "What's the format?", "How many matches are left?") and up to three follow-up chips after each answer. Answers may carry cards (tiles, bars, tables) drawn under the reply.
- **States and empty states**: signed out: the chat asks for sign-in (the route answers 401 `{ error: "sign_in", live: true }`). Not answerable: "I can't tell that from this tournament's scorecards." followed by what can be said. A forecast: "I can't say what will happen, only how it stands." A typed result: "That match's result was typed in, so there is no scorecard to read". A view with no rows: "Nothing in this tournament's scorecards matches that." Change requests on a device without the key start "If you run this tournament, yes" and say where to tap.
- **Who can use it**: asking needs a signed-in account (no free visitor answers on this page). Changes are made only by a device that holds the organiser's or a manager's secret; the Ask server never changes a tournament.
- **API routes**: the shared Ask route, `GET /api/ask?q=...&ctx={"tournament":"<code>"}&uid=<account id>&h=<history>` (Ask section). On this page the answer has `via: "tournament"`, `intent: "tournament"`, `tournament: { code, state, kind, scored }`, `followups`, optional `views` (cards) and optional `action` (`ManageAction` plus `code`).
- **Kept on the device**: nothing of its own.
- **Notes for the app**:
  - What it can answer in code (`TournamentAskKind` in `lib/ask/tournamentKind.ts`): who leads or the series score, the points table, the champion, the playoffs, who won match N / the last match / the final / a semi-final / Qualifier 1 and so on, the score of X v Y, all results, one match in full, its key moments, players of the match, most runs, most wickets, highest score, best bowling, most sixes and fours (per team too), highest team total, biggest win, the next match, how many are left, what is on now, a team's results, squad and next match, a player's runs and wickets match by match, how a batter got out and dismissals by type, a team's NRR and what NRR means, the name, format, venue, dates, teams and points rules, the FAQ's "how does it work" questions, a greeting. Hindi/Hinglish phrasings are recognised for many.
  - Changes Ask can make (`ManageAction`, `lib/ask/tournamentManage.ts`): overs for one match or all, the tournament's name, a team's name or short code, a match's day and time, one more match between two teams, every pair playing N times (`rounds`, 1 to 4, at most 40 matches added an ask), the points, the dates, Public or Private, which awards it gives. The page turns each into the same `PATCH` the buttons send (`lib/tournament/actionOp.ts`) and replies with `doneReply` / `roundsReply`. Left to taps on purpose: taking a match or the tournament out, results, the venue, teams added or removed, the format.
  - An app that wants Ask to make changes must do what `TournamentFollow` does: when the answer carries `action` for this code and the device may manage, build the op(s), send them, and show the reply.
  - Limits: 30 finished scorecards read per tournament (`MAX_CARDS`), 6 in play (`MAX_IN_PLAY`), digest 24,000 characters. Card views: `VIEWS_MAX` 4, rows default 10, at most 30. Placeholder names ("Batter 1") are nobody. Not done: ball-by-ball questions finer than an over, partnerships, charts over time.

---

### 21. View counts

- **What it does**: The masthead shows how many times the page was viewed. A view is counted once the page is on screen, not for bots or prefetches, not on a device that holds the tournament's secret, and the same browser again within 30 minutes is the same view. Unique viewers are counted once a day per browser.
- **Screens and tabs**: a small count beside the progress line (`viewsLabel`), shown only when above 0.
- **States and empty states**: null or 0: nothing shown.
- **Who can use it**: public.
- **API routes**:
  - `POST /api/tournament/<code>/views` body `{ unique: boolean, v: <16 hex tag> }` -> `{ counted: true, views, viewers }` or `{ counted: false, views: null }`. Only counted when the request comes from this site's own page (Origin/Referer check), is not a bot or prefetch, and passes per-network limits. Errors: 404 `not_found`, 400 `bad`, 429 `slow`.
  - `GET /api/tournament/<code>/views` -> `{ views, viewers }` (CDN 30 s) or `{ views: null }` (CDN 10 s).
- **Kept on the device**: localStorage `tapturf_tournament_seen_v1`: the tournaments this browser counted (code, day, time).
- **Notes for the app**: The POST is counted only with `Content-Type: application/json` and either `Sec-Fetch-Site: same-origin` or an `Origin` header whose host is the site's own (`viewFromPage` in `lib/live/views.ts`); anything else answers `{ counted: false }`. A native app's request will not be counted as it stands; flag this as a gap. Constants there: `VIEW_AGAIN_MS` 30 min, `VIEWS_REFRESH_MS` 2 min, `VIEW_GAP_MS` 10 s, `VIEWS_PER_MIN` 120.

---

### 22. "My tournaments" on the Me tab

- **What it does**: The signed-in person's Matches tab (`/dashboard?tab=matches`) lists the live tournaments kept with their account, the ones they help with (with "You score its matches" or "You help manage it"), and any this phone runs that are not kept with the account yet ("Run from this phone"). Each row opens the tournament; on a phone without its key the link carries `?manage=1`, which asks for access.
- **Screens and tabs**: `components/tournament/MyTournaments.tsx`, inside the Matches tab. Row: name, "League · 4 teams · 3 of 6 played", and for account rows "Created Fri 4 Dec · Updated today, 7:29 am". "Sort": "Last updated" (default) / "Newest" when two or more rows have times. A link to `/tournament/new`.
- **States and empty states**: nothing shows when there are none. `list: null` (cannot be read, signed out, database not ready): only this phone's own rows show.
- **Who can use it**: signed in (verified Bearer token).
- **API routes**: `GET /api/tournament/mine` -> `{ list: MineItem[] | null }`, each `{ code, name, format, status, teams, fixtures, played, createdAt, updatedAt, role? }`; the account's own first (last changed first), then the ones they help with. Errors: `login` 401, `unavailable` 503. Private, not cached.
- **Kept on the device**: reads `tapturf_tournaments_v1`.
- **Notes for the app**: At most 12 rows (`TOURNAMENTS_MAX`, `lib/matches/tournaments.ts`). Date words are `lib/cardDates.ts`. The offline Tournament Manager's tournaments are not listed here. The signed-in home's "Next for you" also uses tournaments (home section) and leaves out one whose every match has a result.

---

### 23. Stats for tagged players from tournament matches

- **What it does**: Cricket stats count only for players the scorer tagged with a TapTurf profile. For a tournament with an auction, "Score live" now tags the auction's linked players automatically as the match starts. For matches already played, the organiser can tap "Count matches on players' stats": the server reads each finished scorecard, puts the auction's profiles on the players of that exact name, and stores the stat lines. Each player is told once in the app and can take a match out of their own stats.
- **Screens and tabs**: Manage > "Count matches on players' stats" ("For players the auction links to a TapTurf profile"), shown to the organiser only, with an auction and at least one match played. A confirm, then the answer is said in the row.
- **States and empty states**: confirm text: "Count this tournament's finished matches on the stats of the players its auction links to a TapTurf profile? Each of them is told in the app, and can take any match out of their own stats." Busy: "Counting the matches". Results: "3 matches now count on the stats of 13 players. Each sees them on their Me tab, under Matches." / "No finished match scored live on TapTurf to count yet." / "None of the finished matches has a player the auction links to a TapTurf profile, under the name the scorecard has." Errors: "This tournament has no player auction on TapTurf to take the profiles from. Tag the players in the scorer and their matches count." / "Only the organiser can do this." / "Couldn't count the matches just now. Try again in a minute."
- **Who can use it**: the organiser's own secret only (checked by the helpers list read, which refuses a helper's secret).
- **API routes**: `POST /api/tournament/<code>/stats` body `{ secret }` -> `{ matches, counted, players }`. Errors: `bad` 400, `forbidden` 403, `none` 404 (no auction), `gone` 410, `slow` 429, `unavailable` 503. At most 60 scorecards a call (`COUNT_MATCHES_MAX`). Safe to call twice.
- **Kept on the device**: the hand-off's `profilesA`/`profilesB` (feature 7).
- **Notes for the app**: Tagging never guesses: a name is tagged only when exactly one player on that side has it and one profile claims it (`lib/cricket/squadTags.ts`). The stored scorecards are not changed by the count. Not done: tagging for a tournament with no auction, the admin doing it.

---

### 24. Taking a tournament down

- **What it does**: The organiser can take the tournament down. Its link then shows only that it was taken down; this cannot be undone. Its logo is wiped at the same time (notes).
- **Screens and tabs**: Manage > "Take the tournament down" ("Its link stops showing it"), confirm "Take <name> down? Everyone with the link sees it was taken down. This can't be undone."
- **States and empty states**: the removed page (feature 4). A manager who tries: "Only the organiser can take the tournament down."
- **Who can use it**: the organiser's secret only.
- **API routes**: `PATCH /api/tournament/<code>` op `remove`. Afterwards `GET` answers the tournament with `status: "removed"` and every write answers `gone` 410.
- **Kept on the device**: the entry stays in `tapturf_tournaments_v1`.
- **Notes for the app**: There is no admin take-down button; the site owner sets the status in the database by hand.

---

### 25. Cricket Tournament Manager (offline) and "Go live" (`/tools/cricket-tournament-scorer`)

- **What it does**: A free tool that runs a tournament entirely in the browser with no account: Bilateral series (2 teams), Tri-series (3 teams) or Round robin (up to 10 teams, optional playoffs). It makes the fixtures from the same choices as the live create form, takes each result by hand, and shows the table, series score, playoffs and champion using the same `resolve()` as the live page. Several tournaments can be kept on one phone. "Go live" turns the open tournament into a live one with its results carried over.
- **Screens and tabs**: a public, indexed tool page with an intro, the tool, an explainer and an FAQ.
  - "Your tournaments on this phone" (`TournamentShelf`): the open one ("Open now"), the ones put aside with "Open" and "Delete", "New tournament", and "Kept in this browser, not in your account. Tournaments you run live are on the Me tab, under Matches. See them" (link to `/dashboard?tab=matches`). Row line: "Tri-series · 3 teams · 2 results · started 5 Dec".
  - Setup: "What are you running?" (three format cards), "Tournament or series name" (48), "Teams" (24 characters each), "Fixtures" choices (as the live form; a round robin also offers "No playoffs"), awards switches, "Points and overs settings" (Win, Tie, No result, Overs a side "For the all-out rule"), Start. Footer: "Saved in this browser only. No account needed."
  - Running: name, "Reset", Champions line, Series card or points table, "Fixtures" ("Made for you from the format") with "Enter result" on each playable match and one big button for the next one, edit and clear on played ones, "Extra matches", playoffs ("The teams fill in from the table once every league match has a result."), "Add a match that is not in the fixtures", the Awards block ("Names, winners and your own awards"), the Go live card, and a link to start a live tournament instead.
  - Result form: Team A / Team B (only for an extra match), Runs, Wkts (max 10 here), Overs, All out, Batted first, Result select, "Player of the match (optional)".
  - Go live card: "Live tournament" / "Share one link with your players" / "The table, the fixtures and every match scored live, on a page anyone can follow. Your results come with it." Button "Go live: share a link" or "Sign in to go live". After: a link "This tournament is live" / "Results you add here stay on this phone. Run it on the live page now."
- **States and empty states**: "Untitled tournament"; "Team names must be different."; "Pick two different teams."; confirms "Clear this result?" / "Delete this match?" / "Reset the whole tournament? This clears every match." / "Delete <name> from this phone? Its results go with it."; after New tournament: "<name> is kept under "Your tournaments on this phone". Open it again any time."; a broken playoff: "The same team is on both sides. Check the results of the playoffs before this one."; Go live errors "Every team needs its own name to go live." / "This tournament has too many matches to go live."; signed out "Going live needs a sign-in, so the tournament is kept with your account." The Go live card is hidden until `GET /api/tournament` says ready.
- **Who can use it**: the tool: anyone, no sign-in. Go live: signed in.
- **API routes**: the tool calls none. Go live calls `GET /api/tournament` and `POST /api/tournament` (with `settings.listed: true`), then opens `/tournament/<code>?new=1`.
- **Kept on the device**: localStorage `tapturf_tournament_v1` (the open `LocalTournament`: `{ v: 1, format: "bilateral" | "tri" | "roundrobin", name, teams: string[], points, matches: [{ ...scores, battedFirst, at, fx?, potm? }], startedAt, plan?: { legs, matches, playoffs, each? }, awards? }`); `tapturf_tournaments_saved_v1` (up to 12 put aside, `SHELF_MAX`, told apart by `startedAt`); `tapturf_tournament_went_live_v1` (`{ <startedAt>: <code> }`).
- **Notes for the app**: Fixtures are never stored: they are rebuilt from `plan` each time (`lib/tournament/planned.ts`), and a result is kept with its fixture id `fx`. A tournament from before plans has no fixtures and results are added by hand; never give it a plan. `fromLocal` (`lib/tournament/local.ts`) builds the create body. The offline tournament stays as it is after going live and is not kept in sync. The Me tab does not list these. Not done here: live scoring, leaderboard, logo, the setup helper, a third-place match.

---

### 26. Turf sessions (`/tools/turf-session`)

- **What it does**: A "Turf Session Scorer" for one group playing a few short matches in one slot between the same two sides, with the running result ("Titans 3 - 2 Strikers"). Each match is scored ball by ball on the Live Cricket Scorer's scoring screen, or just its final score is typed in. Everything is saved on the phone first. An optional live link is an ordinary two-team live tournament: only team names and results go up, never player names. A session can start from a cricket game on TapTurf ("Score this game" on the game page), which fills in the teams, format and venue and makes the result show on the game page.
- **Screens and tabs**: one public, indexed tool page with four screens inside the tool.
  - Setup (`SessionSetup`): "From your game" strip when started from a game; "Same teams again: A v B" shortcut; "Format" Box cricket or Cricket; "Team 1", "Team 2" (30); "Overs a match" chips (box 4, 5, 6, 8, 10, default 6; cricket 5, 6, 8, 10, 20, default 10; up to 50); "Players a side" chips (box 5 to 8, default 6; cricket 7, 8, 11, default 11; up to 30); "Batting first in match 1" with a toss; fold "Players (optional)" with "Names, one per line or commas", "Split into 2 teams" / "Shuffle again", tap a name to move it, and the switch "Ask who bats and bowls"; fold "House rules, venue and matches" (a wide gives, a no-ball gives, free hit, last man stands, max overs a bowler, batter retires at; "Venue" 48 characters; matches planned 3, 4, 5, 6, 8 or "Not sure"); "Start match 1"; "Saved on this phone after every ball. No sign-up needed."
  - Hub (`SessionHub`): the running result card; "Start match N" with "<team> bat first · Swap", or the match in progress with "Swap who bats first" before a ball; "Enter match N's final score"; "Change teams or overs"; the "Matches" list (tap a row for a sheet: open the scorecard, "Correct the score" / "Type its final score instead", remove); the live link card; "End session".
  - Scoring: the Live Cricket Scorer's own scoring screen; when a match ends, "Next match" starts the next one with the other side batting first. Back closes the scorer and returns to the hub.
  - Summary (`SessionSummary`): the result and verdict, every match's line, "Top run scorers" and "Top wicket takers" (when players were named), a 1080 x 1350 picture ("The picture Share sends"), "Share the result" (picture or text), a link to the live page when there is one, "Reopen the session", and for a session at a listed turf a link to create a game there.
  - "Past sessions" list with delete; "Kept on this phone. Clearing your browser's site data removes them."
  - Live link card states: off ("Let friends follow: one link with the running result and every match. No app needed." with "Share a live link" and the Public/Private choice; from a game: "Shows on the game page once match 1 is over." with "Share a live link now"); on (WhatsApp, share, "Copy link", "Also on the game page.", Public/Private).
- **States and empty states**: "No matches yet. Start match 1, or type its final score." / "The two teams need different names." / "Match 2 has no result now: its last ball was taken back. Open it to finish it, or correct its score." / end with unfinished matches: sheet "Match 3 isn't finished" with "Keep playing" or "End without match 3" / "Remove match 2 from the session?" ("Its score stops counting. It comes off the live link too.") / starting from a game while another session is open: "End the session with <tally> first?" ("It stays in Past sessions with its summary.", "End it and start new") / "Delete this session and its 4 matches?" ("This can't be undone."). Summary: "No match finished." / "No runs scored ball by ball." / "No wickets yet." / "Name players next time to see the top scorers." Live link errors (`LiveError`): `login` "Log in to share a live link. Your session stays on this phone." (from a game: "Log in again to show this on the game page."); `not_in_game` "Only the host and players in the game can show it on the game page."; `taken` "Another phone is already putting this game's score on the game page. Your session stays on this phone." with a link to follow and "Score on this phone instead"; `stopped` "Live link stopped. Your session is still saved here."; `failed` "The live link couldn't take that change. Your session is saved here; try again."; `limit` "Too many live links from this network right now. Your session is saved here; try again later."; `busy` retries by itself. Phases: `unready`, `off`, `creating`, `on`, `waiting` (results waiting to go up), `error`.
- **Who can use it**: the tool: anyone, no sign-in. A live link: signed in. A game's link: only the game's host or a player in it, for a cricket match game (not nets or practice), not cancelled, from the day before the game to two days after in India (`serverWindowOk`). The game page offers "Score this game" from 30 minutes before the start to 3 hours after the end (`scoreWindow`).
- **API routes**: the same tournament routes. Create: `POST /api/tournament` with a bilateral `CreateBody` (`toCreateBody` in `lib/turfSession/sync.ts`): name "Turf session: <venue>, Sun 8 Nov" or "Turf session: A vs B"; `settings { format: "bilateral", legs: 1, matches: <plan or played + 1, 3 to 9>, playoffs: "none", overs, points default, venue: <the game's turf or null>, starts = ends = the session's India day, listed }`; teams 1 and 2; one fixture per planned match with `round = n` and results as typed results with `text`. With `game: <gameId>` for a session from a game: the tournament gets the game's own code; 409 `{ error: "taken", code }` when the game already has one; 403 when the caller is not in the game. Afterwards one `PATCH` at a time decided by `nextOp`: team renames, `fixture_add` for a missing round, `result`, `fixture_remove` after the end, `settings` for the series length and for Public/Private.
- **Kept on the device**: localStorage `tapturf_turf_session_v1`: `{ v: 1, current, list: Session[] }`, up to 10 sessions (`MAX_SESSIONS`), each up to 30 matches (`MAX_MATCHES`); the `Session` shape is `lib/turfSession/types.ts` (sides, matches with results and batting/bowling lines, `game`, and `live { want, secret, code, pushed, teamsPushed, ended, error, follow, listed }`). `tapturf_turf_session_ask_v1`: the game page's hand-off (30 minutes). The scored matches themselves are in the Live Cricket Scorer's own `tapturf_scorer_*` keys. The live link's secret is also saved in `tapturf_tournaments_v1`. History state flag `tapturfSession` marks the scorer being open.
- **Notes for the app**:
  - Deep links: `/tools/turf-session?game=<gameId>` (and `&local=1` for "Score on this phone instead", which never uses the game's code). The session's live link is `/tournament/<code>`; share text "Follow A v B, every match: <url>".
  - The game's tournament code is derived on the server from the game id and the server key (`gameTournamentCode`). The website's game page gets it from its server render; no API route returns it on its own (a successful create returns it, and a 409 returns it). An app needs a route for this or must rely on those two answers. This is a gap to raise.
  - The secret is saved in the session before the create is sent, so a lost reply can be recovered: on 409 the phone tries a harmless `team` change with each secret it holds for that code; a 200 means the link is its own.
  - Sync retries: 2, 4, 8, 16, then 30 s, and again when back online or visible. A fixture is added only against a freshly read view, so it is never added twice. Three refused changes in a row (400/409) stop with `failed`.
  - A session from a game asks for its link by itself once match 1 has a result; one from the tools page only when asked.
  - The slot plan (`planMatches`): box 1.5 minutes an over and 2 minutes between matches; cricket 2.5 and 4. `MAX_PLAN` 9. Names: side 30, player 40, 30 players a side. Sessions on game pages only for games on or after 2026-11-06 (`SESSION_SINCE`). Resume straight into the scorer only within 12 hours.
  - The tool page hides every mention of live links when `LIVE_WRITE_KEY` is not set at build.
  - The live page shows the session's own margin words (for example "Strikers won by 3 wickets" for 6 a side) because the page's own wording assumes 10 wickets.

---

### Found outside the list

- `app/tournament/[code]/not-found.tsx`: the not-found page for a bad tournament link (covered in feature 4).
- `GET /api/auction/for/<tournamentCode>`: used by the tournament page to find its auction (feature 11); owned by the auctions section.
- `GET /api/ask` with `ctx.tournament`: the tournament branch of Ask (feature 20); owned by the Ask section.
- `GET /api/live/mine`: used by "Use a scorecard you already started" (feature 7); owned by the live scores section.
- `GET /api/turfs/list?q=&limit=6`: used by the venue picker (feature 15); owned by the turf listing section.
- Deep links into other tools that only exist for tournaments: `/tools/cricket-live-scorer?tournament=<code>&fixture=<id>`, `/tools/cricket-toss?t=<code>&f=<fixture>`, `/auction/new?tournament=<code>`, `/tournament/new?auction=<code>`, `/tools/turf-session?game=<id>[&local=1]`, `/tournament/<code>?new=1`, `/tournament/<code>?manage=1`.
- The banner on a live scorecard that is a tournament's match (`components/live/TournamentBanner.tsx`, database read `live_tournament`): described in the notes; belongs to the live scores section.
- In-app notification types tied to tournaments (from the notes, not read in code here): `tournament_helper_added`, `tournament_host_shown`, `tournament_on_turf_page`, `tournament_note`; each opens the tournament's page.

### Not confirmed in code (taken from the project notes only)

- Database-side rules I did not read in the migration files: the helpers' limits (8 at a time, 40 ever, 3 devices each), the activity log's triggers and its 100 entries / 40,000 bytes cap, the played-order trigger, the logo's 200 changes cap and wipe on take-down, the `turf_events_now` conditions, the 4,000-byte settings limit after `20261227`.
- Whether every listed migration is applied in production; the notes say each was applied on its date. Features that degrade quietly before their file: host name (`20261123`), activity (`20261128`), turf events (`20261128`), fixture choices ipl/legs 3-4 (`20261215`), helpers (`20261225`), settings room (`20261227`), logos (`20261228`), tournament times on Live cards (`20270105`), played order (`20270107`).


---

## Part 2: Live scorecards, scoring and the free tools

Scope: `/live`, `/live/<code>`, `/tools` and every tool page except the tournament manager and the turf session, the arcade, and the API routes under `/api/live/*`, `/api/matches` and `/api/tools/*`. Everything below was read from the code in `/home/user/turfer/tapturf-next`; where the project notes (CLAUDE.md) and the code differ, the code is given and the difference is said.

Two ideas run through the whole section and the app must keep both:

1. Every scoring tool is event sourced and works with no account and no network. A match is its setup plus an append-only list of events; the screen is worked out from that list by one pure function (`derive(match)` in `lib/cricket/scoring.ts`, `deriveBoard(board)` in `lib/board/index.ts`). Undo drops events. The match is saved on the device after every tap.
2. The server only ever sees a match when its scorer turns on a live link. Turning a link on needs a sign-in; scoring never does. A follower sees the score without a sign-in but must sign in to keep getting updates.

Sign-in everywhere in this section is `Authorization: Bearer <token>`: a Firebase ID token (phone OTP) or a Supabase access token (Google). The server works out the account from the token (`liveSigner` in `lib/live/server.ts`, `lib/live/gate.ts`); the client never names an account.

---

### 1. Tools hub and the tool page shell

- **What it does**: Lists the ten free tools, links to the eight per-sport scoreboards, the auction, the arcade, the Live page and the medals. Each tool has its own page with the tool first and plain help text (intro, how it works, questions) under it.
- **Screens and tabs**: `/tools` (H1 "Turf Tools in a Tap!", a grid of tool cards from `TOOLS` in `lib/tools/registry.ts`, then "Scoreboards by sport", then single lines to `/auction`, `/arcade/smash-the-window`, `/arcade`, `/dashboard?tab=passport#medals`, `/live`). Each tool page uses `components/tools/ToolPage.tsx`: breadcrumb, H1, intro, the tool, one call to action (`ToolCta`), explainer, FAQ, related tools.
- **States and empty states**: Static pages, no loading state. A tool shows a blank card of fixed height until it has read the device's storage.
- **Who can use it**: Public. No sign-in on any tool page.
- **API routes**: None for the hub.
- **Kept on the device**: Nothing by the hub.
- **Notes for the app**: The registry order is: Cricket NRR Calculator, Cricket Toss, Cricket Scorecard Maker, Live Cricket Scorer, Turf Session Scorer, Live Scoreboard, Cricket Tournament Manager, Cricket Team Generator, Match Expense Splitter, Umpire Counter. Each has `slug`, `key` (the analytics name: `nrr_calculator`, `toss`, `scorecard_maker`, `live_scorer`, `turf_session`, `live_scoreboard`, `tournament_scorer`, `team_generator`, `expense_splitter`, `umpire_counter`), `name`, `tagline`, and a `cta {label, href}`. Not mine, one line each: `/tools/cricket-tournament-scorer` (the offline Tournament Manager) and `/tools/turf-session` (several short matches in one slot) belong to the tournaments section. Whether live links show at all is a build-time switch: the tool pages pass `liveLinks = Boolean(process.env.LIVE_WRITE_KEY)`; with it off no live link control is drawn anywhere.

---

### 2. Live Cricket Scorer: the page, match setup and saved matches

- **What it does**: `/tools/cricket-live-scorer` starts a new cricket match or carries on a saved one. Setup asks only for two team names, overs, players a side and who bats first; house rules, player names, venue, a tournament title and the live link are optional. The match is saved on the device after every tap and up to 25 matches are kept. A match in progress that was touched in the last 12 hours reopens straight into the scoring screen on reload.
- **Screens and tabs**: One page with, top to bottom:
  - A dark card for the current match: "Match in progress" or "Last match", the two sides, the headline, the first innings summary in a chase, a live link row ("Live link on", the short link, the view count, "Copy link"; or "Live link paused, log in again" with "Log in"), a tournament row when the match is a tournament fixture, and "Continue scoring" / "Open scorecard", plus "Make the result card" once finished.
  - "Start a new match instead" (while one is in play) or the setup form:
    - Team 1, Team 2 (32 characters; defaults "Team A", "Team B"; two equal names make the second "<name> 2").
    - "Overs a side": chips 5, 6, 8, 10, 20 and Custom (up to 50 in the form; the engine clamps 1 to 100). Default 6.
    - "Players a side": chips 6, 8, 11 and Custom (up to 30; engine 2 to 30). Form default 8.
    - "Batting first": a two-way switch with the team names.
    - "House rules" (collapsed, with a one-line summary): "A wide gives" 1, 0 or 2 runs; "A no-ball gives" 1, 2 or 0 runs; "Free hit after a no-ball" On/Off (default on); "Last man stands" Off/On; "Max overs a bowler" No limit, 1, 2, 3, 4; "Batter retires at" Off, 25, 30, 50 (a reminder only).
    - "Player names and venue" (collapsed): one text box a side ("One per line, or commas. Batting order if you like."; 900 characters, the first 30 names), Venue (48), "Tournament or series" (48).
    - A switch "Live link: let others follow the score" ("One link for the group. No app needed."), shown only when live links exist. With a recent link from the previous match, a checkbox "Keep the same live link" ("Friends following <match> move to this match.").
    - "Start match", and under it "Saved in this browser after every ball. No account needed."
  - "Saved matches": each row has the sides, "In progress: " plus headline and when ("Today, 7:41 pm", "Yesterday, ...", else the date), "Resume" or "View", and a bin. Under the list: "Kept in this browser only, unless you turn on a live link. Clearing site data removes them."
  - A sign-in offer card (`components/matches/SaveOffer.tsx`) once there is a match on the device (see feature 14).
- **States and empty states**: Not yet read from storage: an empty card 420 px tall. No match: only the setup form. Deleting asks with the browser's confirm: "Delete <A> vs <B>? This cannot be undone." plus " Its live link turns off too." when one is on or closed.
- **Who can use it**: Public. No sign-in to score, save or share as text.
- **API routes**: None to score. See feature 6 for the live link.
- **Kept on the device** (localStorage):
  - `tapturf_scorer_v1`: the index `{v:1, current: <match id or null>, list: [{id, teamA, teamB, headline, status: "live"|"done", createdAt, updatedAt}]}`.
  - `tapturf_scorer_m_<id>`: one whole match `{v:1, id, createdAt, setup, events}`. Match ids look like `m<time base36><5 random>`.
  - At most 25 matches (`MAX_SAVED` in `components/tools/scorer/storage.ts`); the oldest is dropped and its live link, if any, is turned off.
- **Notes for the app**:
  - Ways the page can be opened with something filled in, all read once and then taken off the address: `?venue=<text>&from=game` (a game reminder: venue filled, live link switch on); `?tournament=<code>&fixture=<n>` (a tournament fixture: teams, overs, title and squads filled, live link on; tournaments section); `?live=1` (back from the live link login); and a toss hand-off in sessionStorage `tapturf_toss_handoff_v1` (teams and who bats first, valid 30 minutes).
  - On the web the scoring screen is a full-screen layer with its own history entry, so the phone's Back closes the scorer (and an open sheet first) instead of leaving the page. Two tabs on the same match stay in step through the `storage` event.
  - Engine defaults (`normalizeSetup`): overs 6, players 11, wide 1, no-ball 1, free hit on. The form's own default for players is 8.

---

### 3. Live Cricket Scorer: ball-by-ball scoring

- **What it does**: One tap records a ball. The scorer keeps batters, bowler, strike, overs, extras, wickets, partnerships, fall of wickets and commentary, and works out the target, the required rate, the result and the awards. Any tap can be undone and redone.
- **Screens and tabs**: The scoring screen (`components/tools/scorer/ScoringScreen.tsx`). Phone: score header on top, tabs in the middle, the pad fixed at the bottom. Wide screen (1024 px up): header and pad in a 420 px left column, tabs on the right, and keyboard keys work: 0 to 6 runs, W wicket, D wide, N no-ball, B bye, L leg bye, U undo, Esc cancels an armed extra.
  - Header (`ScoreHeader`): leave button ("Leave the scorer. The match is saved."), team names, a LIVE pill and eye count when a link is on, share and More buttons, the big score, the story line (feature 5), the two batters (tap a name to edit the player), the bowler.
  - Pad: a "This over" strip of ball chips (".", "1", "4", "6", "W", "Wd", "Wd+1", "Nb+4", "2b", "2lb", "1+W"; a dot is shown as 0), a More button, run keys 0, 1, 2, 3, 4, 6, extra keys Wd, Nb, B, LB, a Wicket key and Undo. A "FREE HIT" band shows over the pad when the next ball is one.
  - Extras: tapping an extra key arms it (the pad turns amber and each run key shows what it will record, for example "Wd+2", "Nb+4", "3lb"); tapping the same extra again records the plain one (a wide, a no-ball, one bye, one leg bye). With a no-ball armed, a small switch Bat / B / LB says where the runs came from. 6 is not offered on a wide, a bye, a leg bye or no-ball byes. Rules: wides and no-balls are not legal balls; runs on a wide are wides; bat runs on a no-ball go to the batter; byes and leg byes count as a ball faced but not against the bowler.
  - Wicket sheet ("How out?"): Bowled, Caught, LBW, Run out, Stumped, Hit wicket, Obstructing the field, and (from More, "Retire a batter") Retired hurt or Retired out. What is offered depends on the ball (`allowedWicketKinds`): off a wide only stumped, run out, hit wicket, obstructing; off a no-ball, a free hit, byes or a ball with runs only run out or obstructing; the non-striker can only be run out. The sheet also takes who is out (striker or non-striker), runs completed, the fielder ("Caught by", "Stumped by (keeper)", or an optional fielder for a run out, picked from the fielding side or typed), who faces the next ball, and the next batter. "Free hit: only a run out counts." shows on a free hit.
  - Picking players: sheets open by themselves when the match needs someone: "Who opens?" (striker, non-striker, opening bowler), "Next batter in", and the bowler for a new over ("Bowled the last over" is blocked until tapped again: "Tap again to let them bowl"; a bowler over the house limit is marked). Every sheet offers the side's named players as chips and "Or type a name".
  - More sheet: "5 runs" (overthrows), "Swap strike", "Retire a batter", "Change bowler" (mid-over), "Share live score", "Match settings", "End innings", "All matches", and a red "Abandon match (no result)".
  - Match settings sheet ("Changes apply from the next ball."): both team names, overs, players a side, and all six house rules.
  - Player sheet (tap any name): rename ("Changes the name everywhere, old balls included."), tag or untag a TapTurf profile (feature 4), and for players at the crease Swap strike, "Hurt or out", Change bowler.
  - Confirm sheets: "End <team>'s innings?" and "Abandon the match?".
- **States and empty states**: The pad's big key changes with what the match waits for: "Pick the openers", "Pick the next batter", "Pick the bowler for over N", "Start the chase" (at the innings break), and once the match is over "Make the result card". Errors and warnings are a toast over the pad (for example a bowler bowling two overs in a row, a batter reaching the retire mark). Undo shows "Took back ball 4.2 (4)" with a Redo button for 5 seconds. Empty tabs: "No one has batted yet.", "No overs yet.", "Ball by ball commentary appears here as you score."
- **Who can use it**: Public.
- **API routes**: None.
- **Kept on the device**: As feature 2. Up to 50 redo steps are held in memory only.
- **Notes for the app**:
  - Named players versus quick mode. In the Live Cricket Scorer the sheets always ask who bats and bowls, but they come pre-filled with placeholder names ("Batter 1", "Batter 2", "Bowler 1") so a scorer can accept them with one tap and rename later. A real quick mode (`autoPick`, `autoPicks()` in `components/tools/scorer/logic.ts`), where openers, new batters and bowlers go in automatically as placeholders with no sheet, exists in the engine but only the Turf Session Scorer turns it on ("Ask who bats and bowls" off). Placeholder names never get a Player of the Match card and are "nobody" in stats.
  - Undo (`smartUndo`): every event of one tap shares a timestamp and is taken back together (a wicket and the batter who came in). A batter or bowler picked because a ball asked for one goes back with that ball. With an extra armed, Undo only cancels the extra.
  - A double-tap guard ignores a second action within 250 ms. Haptics: a short buzz on each key, a longer one on a wicket (`navigator.vibrate`, so not on iPhones in a browser).
  - Event types (`MatchEvent`): `ball {runs, extra, extraRuns?, noBallExtra?, wicket?}`, `setBatter`, `setBowler`, `swapStrike`, `retire`, `endInnings {reason?: "declared"|"abandoned"}`, `addPlayer`, `renamePlayer`, `tagPlayer`, `changeSetup`. Limits when a match is sent to the server (`sanitizeMatch`): 3000 events, 40 players a side, names 40 characters.
  - Innings end: overs done, all out (players minus one wickets, or every player with last man stands), target passed, declared, or abandoned. Strike changes on odd runs actually run and at the end of every over. After a catch the new batter takes strike unless the scorer says the batters crossed.

---

### 4. Tagging TapTurf players by username

- **What it does**: A scorer can attach a TapTurf profile (its username) to a player in the cricket scorer, or to a singles player or a named scorer in the Live Scoreboard. Followers then see the player linked to that profile. For cricket, a match finished with its live link on is counted on each tagged player's TapTurf cricket stats, and the player is told once in the app and can say "Not me" (the stats screens belong to the profile section).
- **Screens and tabs**: `components/tools/PlayerSearch.tsx`, shown inside the openers, next batter, bowler and player sheets. It has "Tag a TapTurf profile" with up to 6 recently tagged profiles as chips, and "Find on TapTurf" search (2 characters or more, a leading @ is ignored, 300 ms debounce). A tagged player shows "@username · TapTurf profile" with "Remove tag". Under a tagged player in the player sheet: "With the live link on, this match counts on their TapTurf stats once it is finished."
- **States and empty states**: Search is offered only when signed in and online; signed out or offline only the recent chips show (or nothing at all). Tagging the same profile on two players of one side is refused: "@<username> is already on another <team> player." A bad tag: "That is not a TapTurf username".
- **Who can use it**: Anyone can keep tags already on the device; searching needs a sign-in. Only profiles that left "Let others find and tag me" on are found.
- **API routes**: `GET /api/players/search?q=<text>` with the Bearer token (owned by the accounts section; returns `{players: [{u, name, photo}]}`). On every live link write and every read the server runs the tags through `live_tags_check`: a tag of someone who turned tagging off is dropped, an old username becomes the current one, and a match with more than 64 tags (`LIVE_TAGS_MAX`) loses all of them.
- **Kept on the device**: localStorage `tapturf_tag_recent_v1`: the last 12 tagged profiles `{u, name, photo}`.
- **Notes for the app**: Only the username travels (`Tag = {u}`, 3 to 20 characters, lowercase letter first, then letters, digits, underscore). A tag rides on the event that picks the player, so undo takes it back with the pick. A typed name alone never joins a player to a profile: two players with the same name stay two players. Stats only come from matches the server saw, so a match with no live link counts for nobody.

---

### 5. Score headline, tabs, player of the match and finishing a match

- **What it does**: The top of every cricket score, in the scorer and on the follower page alike, says one big true line and a few short notes: in a chase "Titans need 24 runs from 18 balls", in the first innings "Titans are heading for 96", at the break the target, at the end the result. Five tabs show the rest. When a match ends the scorer shows the result, the awards and what to do next.
- **Screens and tabs**: Tabs (`MATCH_TABS`): Live, Scorecard, Overs, Graphs, Commentary.
  - Live: "The chase" card (target, runs needed, balls left, "Req. rate", "Run rate"), "Batting" and "Bowling" tables (the striker marked, "On a hat-trick"), "Last wicket", "Recent overs", "Projected score" (first innings only: at the current rate and at 8, 10 and 12 an over, with balls left), "This innings" (Fours, Sixes, Dots, Extras).
  - Innings break panel: the first innings summary and "<team> need N to win from M balls, at R an over", with "Start the chase".
  - Result panel: "Result", both innings, "Make the result card", "Share result" (or "Share this link" on the follower page), "New match", and "Stars of the match": player of the match, "Top scorer", "Best bowler", and "Share Player of the Match card" (feature 21).
  - Scorecard: an innings switch, batting card with how out, "Yet to bat:", "Fall of wickets:", extras, bowling card, "Partnerships".
  - Overs: every over with its ball chips and "Maiden".
  - Graphs: "Runs per over" bars (tap a bar) and "Worm: runs as the overs go" (touch to compare both sides; dots are wickets).
  - Commentary: one line a ball, newest first.
- **States and empty states**: Before a ball: "<team> bat first" and "6 overs a side. First ball coming up." Graphs: "The chart fills in from the first ball.", "The worm starts with the first ball."
- **Who can use it**: Public in the scorer. On the follower page the tabs need a sign-in (feature 8).
- **API routes**: None.
- **Kept on the device**: Nothing more.
- **Notes for the app** (`lib/cricket/story.ts`, pure):
  - Chase: "<team> need N runs from M balls"; "from the last over" at exactly 6 left; "need N off the last ball"; prefixed "Scores level." when 1 is needed; "Target reached" at 0. Notes in order: free hit or hat-trick alert, then the pace ("Less than a run a ball", "A run a ball", "Required rate 8.00 an over", each with ", going at X") and what a hit would do ("Any run wins it.", "A four wins it.", "A six wins it.", "3 sixes would do it.", "N runs ties it."), the hit first when 6 or fewer are needed, then "7 wickets in hand." or "Last wicket standing.", then where the first innings stood at the same stage.
  - First innings: the projection is said only from 6 legal balls in (`PROJECT_FROM_BALLS`). `projected = round(runs + currentRate * ballsLeft / 6)`. Notes: rate and balls left, a batter within 5 of fifty or a hundred, the last over, a partnership of 30 or more (`STAND_FROM_RUNS`), wickets in hand.
  - It never says who will win. The follower page shows up to three notes, the scorer one; on a screen 700 px high or less the scorer shows a single shorter band so the pad fits.
  - Player of the match (`derive(match).awards.potm`): an impact score of runs plus half the runs above a run a ball; 20 a wicket, 1 a dot ball, runs saved against the match's run rate; 8 for each catch, stumping or run out; plus 10 for being on the winning side. Top scorer is most runs; best bowler most wickets then fewest runs.
  - Finishing: there is no "finish" button. The match is done when the second innings ends (or it is abandoned). The result text is the engine's ("Strikers won by 3 wickets with 10 balls left", "Titans won by 12 runs", "Match tied", no result). The last ball can still be undone, which makes the match live again.
  - Share text (`shareText(view, {link})`): a WhatsApp-ready message with `*bold*` marks; ends "Live score: <link>" when a live link is on, else "Scored ball by ball on TapTurf.in".

---

### 6. The live link: turning it on and sending (the scorer's side)

- **What it does**: A live link is one address, `/live/<code>`, that shows the match as it is scored. Turning it on needs a sign-in. The scorer's device then sends the whole match after each change. A link that gets no accepted update for 2 hours is closed: the server takes no more writes and followers keep the last score. A match is cleared from the server 30 days after its last update. The scorer can turn the link off at any time, which clears the match at once.
- **Screens and tabs**:
  - The switch in setup (feature 2), and the Share sheet in the scoring screen (`components/tools/scorer/ShareSheet.tsx`, shared with the Live Scoreboard). The sheet's title is "Share live score" or "Share the result", subtitle "Bold bits show as bold in WhatsApp.": the share text with the phone's share sheet and "Copy text", and a "Live link" block:
    - Off: the Public or Private choice (feature 7), "Turn on live link" or "Log in and turn on live link" with "Log in with Google or your phone to share. Your match is saved on this phone.", and the line "Team and player names, any TapTurf usernames you tag, and the score are uploaded for this link." with a Privacy link.
    - On: the link, a status line with a coloured dot ("Live, all balls sent" for cricket, "Live, up to date" for boards, "Sending…", "Offline. Balls are saved and will send when you are back online."), "Copy link", "Show QR code" (feature 22), the view count, and "Turn off live link" which asks "Turn off the live link? Friends will see that it is off."
    - Closed (2 hours with no update): "Friends with this link still see its last score. A new link turns this one off." and "Start a new link".
  - A LIVE pill in the header: green (all sent), amber (sending, offline, or waiting for a login), red (stopped). Tapping it opens the Share sheet. Beside it an eye with how many are watching.
  - A slim note over the pad when a login is needed again: "Live link paused. Log in again to keep it updating."
- **States and empty states** (the fault words, exact):
  - offline: "No internet? Try again."
  - unavailable: "Live links are not working right now. Try again in a bit."
  - busy: "Live links are busy right now. Retrying…"
  - limit: "Too many live links from this network for now. Try again later." (on a link that is on: "This live link has reached its limit. Turn it off, then turn on a new one to keep sharing.")
  - too_big: "This match is too long to share live."
  - forbidden: "This link was made in another browser, so it cannot be updated here. Turn on a new live link."
  - gone: "This live link was turned off or has expired. Turn on a new one to keep sharing."
  - closed: "This live link closed after 2 hours without an update. Start a new link to share again."
  - bad: "The live link could not take this update. Turn it off and on again."
  - login: "Log in again to keep your live link updating. Your match is saved here, so nothing is lost."
  - not_off: "Could not turn it off. Check your internet and try again."
- **Who can use it**: Signed in to get a code and to write. The server checks the token on `POST /api/live/new` and on every `PUT`; the first signed write records that account as the link's starter. Turning off (`DELETE`) and Public/Private (`PATCH`) need only the link's secret, on purpose, so a scorer whose login lapsed can still take a match down. The secret is 32 random bytes as 64 hex characters made on the scorer's device; the server stores only its hash.
- **API routes**:

| Route | What it does | Request | Response | Notes |
|---|---|---|---|---|
| `POST /api/live/new` | Mints a code for a new link. No database call. | No body. Bearer token. | `200 {code}` (12 characters a-z0-9). | `401 {error:"login"}` without a valid sign-in; `429 {error:"limit"}` over 20 codes per network per 10 minutes; `503 {error:"unavailable"}` when sign-ins cannot be checked or live links are not configured. `no-store`. |
| `PUT /api/live/<code>` | Stores the scorer's whole match. The first accepted PUT creates the row. | Bearer token. JSON `{secret, match, rev, listed?}`. `match` is the whole cricket Match or Board; `rev` a whole number from 1 to 2^52 that only goes up; `listed` the Public/Private choice. Body at most 200,000 bytes. | `200 {ok:true, rev, listed?}`. | Errors, as `{error, rev?, idle?}`: `stale` 409 (carries the server's `rev`; set rev to that plus 1 and resend), `slow` 429 (retry after about 1.25 s), `forbidden` 403 (wrong secret), `gone` 410 (turned off or expired; with `idle:true` it closed after 2 hours), `limit` 429, `busy` 503 (site-wide cap, retry), `too_big` 413, `bad` 400, `login` 401, `unavailable` 503. `no-store`. |
| `DELETE /api/live/<code>` | Turns the link off: the match is cleared, status becomes `stopped`. | JSON `{secret}`. No sign-in. | `200 {ok:true}` | Same error table. |
| `PATCH /api/live/<code>` | Sets Public or Private. | JSON `{secret, listed: boolean}`. No sign-in. | `200 {ok:true, listed}` | Works on a closed link too. |

- **Kept on the device**:
  - localStorage `tapturf_live_links_v1`: `{v:1, links: {<match id>: {code, secret, on, rev, sentRev, okAt?, stopped?, createdAt, listed?, listedSent?}}}`, at most 40. Kept under its own key so deleting an old match never loses a secret. Cricket match ids start with "m", board ids with "b".
  - sessionStorage `tapturf_live_login_v1`: `{tool: "cricket"|"board", id, at}` for the trip to the login page, good for 30 minutes, read once.
  - sessionStorage `tapturf_live_pick_v1`: the Public/Private pick made before signing in, 30 minutes, read once.
- **Notes for the app** (constants in `lib/live/types.ts`):
  - Flow: `POST /api/live/new` for a code, make the secret locally, then `PUT` the whole match. After that, every local change bumps `rev = max(Date.now(), rev + 1)` and queues a send of the match as stored at send time.
  - Sending: one request per match at a time; the first change goes at once, later ones at most once per 2.5 s (`LIVE_SEND_EVERY_MS`); an innings end or match end skips the throttle; a request is given up after 12 s; network errors and 5xx back off 2, 4, 8, 16, 30 s. When the page is hidden or closed the web flushes with `keepalive` if the body is under 60,000 bytes. A `login` answer is retried once with a fresh token; if it stands, scoring carries on locally and sending waits for a new login.
  - Server limits: sanitised match at most 160,000 characters; writes to one link from one network at least 400 ms apart and 60 a minute per network (answer `slow`); in the database 4000 writes per link, a link takes writes for at most 36 hours from its creation, 8 new links an hour and 30 a day per network, 200 new links an hour site-wide (`supabase/migrations/20261021_live_matches.sql`, `20261029_live_idle_close.sql`).
  - The 2-hour rule (`LIVE_IDLE_CLOSE_MS`): worked out from the last accepted update, never stored. The scorer's device also guesses it from its own clock (`okAt`) so the UI can say "closed" before the server does. A finished match's link is not shown as closed by the device clock, because its result is still worth sharing.
  - The 30-day rule: an hourly database job sets `match = null, status = 'expired'` for rows not updated in 30 days.
  - Keeping a link for the next match: offered only when the link is on, was created under 24 hours ago and has not idled out. The same code then shows the new match, and followers move with it.
  - The login trip: `/login?next=<this page>?live=1&via=live` (plus `&again=1` when the device still looks signed in but the server refused, and `&closed=1` when the link had closed). Back on the page the link turns on by itself.
  - The server rebuilds every match from a whitelist before storing, so only what the engines produce is stored and served.
  - A code is 8 random base36 characters plus a 4-character tag made with the server key, so made-up codes are refused without a database read. Rotating the key ends every link.
  - After an accepted write of a finished cricket match the server also records a tournament result (tournaments section) and tagged players' stats (profile section).

---

### 7. Public or Private for a live match

- **What it does**: Whoever starts a live link chooses whether it is listed on TapTurf's Live page. Public is the default; Private means by its link only. A link started before the choice existed counts as public. A scorecard that is a tournament's match follows the tournament's choice.
- **Screens and tabs**: `components/live/VisibilityChoice.tsx`: label "Who can see it", two buttons "Public" and "Private", and one line: "Anyone can find this match on TapTurf's Live page and follow the score." or "Only people you send the link to can see this match. It is on no list." Shown in the scorers' Share sheet before and after the link is on.
- **States and empty states**: "Saving…"; "Now public. It shows on the Live page within a couple of minutes."; "Now private. It leaves the Live page within a couple of minutes."; "Couldn't save that. Check your connection and try again."; "This link no longer shows a score, so there is nothing to list."; "A match that is part of a tournament follows the tournament's choice."
- **Who can use it**: Whoever holds the link's secret (the device that made the link).
- **API routes**: `PATCH /api/live/<code>` (above). The first `PUT` also carries `listed`, and every `PUT` after a change does until an answer says it back.
- **Kept on the device**: `listed` and `listedSent` on the link record; the waiting pick in `tapturf_live_pick_v1`.
- **Notes for the app**: Words and rules are `lib/live/visibility.ts` (`LISTED_BY_DEFAULT = true`, `isListed(x) = x !== false`). Depends on `supabase/migrations/20261203_live_page.sql`; before it the choice is not recorded and nothing fails. The site owner can also take a public match off the lists from the admin; that changes nothing else and the host is not told.

---

### 8. The follower's scorecard page

- **What it does**: `/live/<code>` shows one live or finished match, read only: the scorer's own header and tabs for cricket, the scoreboard's header and tabs for other sports. Anyone with the link sees the current score. A signed-in follower gets updates by themselves; a signed-out one sees the score as it was when the page loaded and is asked to log in for updates and the full tabs.
- **Screens and tabs**: Phone: tournament banner (if any), score header with a red LIVE pill and the eye count, a freshness line, the view count, the owner's Delete strip (feature 11), then the tabs, then a share bar ("Share this link", "Copy link", "Show QR code") and one quiet line of links ("Score your own match" · "Find a turf" · "Report"). Wide screen: header column 400 px on the left, tabs on the right.
  - Cricket tabs: Live, Scorecard, Overs, Graphs, Commentary, with "Make the result card" and the Player of the Match card on a finished match.
  - Board tabs: Live, Timeline, Stats. The clock ticks on the follower's device.
  - Signed out, in the tabs' place, a card: "Log in to follow live" with "This score does not update while you are logged out. Log in and it updates by itself, with the full scorecard, overs and commentary." (boards: "the timeline and stats"), the button "Log in with Google or phone" and "Free. You come straight back to this score." On a finished or stopped match the title is "Log in to see the full scorecard" / "Log in to see the timeline and stats".
- **States and empty states**:
  - Code not ours: a 404 page, "Live score not found", "This live link is not right. Check that you have the whole link, or ask the scorer to send it again."
  - waiting: "Waiting for the scorer's first update" / "The score shows here as soon as it comes in. No need to refresh."
  - unavailable (the server could not read it): "Score will be back in a moment" / "We could not get the score just now. This page keeps trying by itself."
  - stopped: "The scorer turned this live link off" / "If the match is still on, ask the scorer for a new link."
  - expired: "This live link has expired" / "A live score is cleared 30 days after its last update."
  - Freshness line under the score: "Updated 20 s ago · updates by itself"; in a planned gap "Innings break. Last update 6 min ago." or "Waiting for the first ball." (boards: "Waiting for the start.", "Clock running.", "Between games.", the period's own label); after 2 minutes with no update and no gap "No update for 6 min. The scorer may be offline."; after 2 hours "Stopped updating at 7:41 pm. This is the last score." (India time; "yesterday at ..." or "on Mon 27 Oct at ..."); finished "Final score. Last update 3 min ago."
  - A failed poll: "Can't get the latest score. Trying again."
  - Checking the sign-in: a spinner in the tabs' place.
- **Who can use it**: Public for the score. Updates and tabs: signed in (any account). The login link is `/login?next=/live/<code>&via=follow`.
- **API routes**:

| Route | What it does | Response | Caching and errors |
|---|---|---|---|
| `GET /api/live/<code>` | What followers poll. No auth, no query string (so everyone shares one CDN copy). | `200 {status: "waiting"|"live"|"done"|"stopped"|"expired", match: <Match or Board> or null, rev, updatedAt: ISO or null}`. A valid code with no row yet is `waiting` with rev 0. `match` is null once stopped or expired. | `Cache-Control: public, max-age=0, s-maxage=4, stale-while-revalidate=5, stale-if-error=60`, noindex. The server keeps its own copy 10 s under the tag `live:<code>`, purged by every accepted write or stop. `404 {error:"not_found"}` for a code that fails the tag check (kept a day by the CDN). `503 {error:"unavailable"}` when the read failed. |

- **Kept on the device**: Nothing for following itself. See feature 9 for the view note.
- **Notes for the app** (`components/live/follow.ts`, pure and tested):
  - Poll timing while the screen is visible: live 10 s (`LIVE_POLL_MS`); 20 s once the score has not moved for 2 minutes; nothing once it is 2 hours old (only when the page is looked at again). Finished: 30 s until the last update is 30 minutes old (the last ball is often undone), then only on return. Waiting: 15 s for the first 10 minutes the page is open, then 60 s. Stopped or expired: never again. After a failed poll: 10, 20, then 30 s. A poll is given up after 8 s. Nothing is polled while hidden; becoming visible, focus, coming online polls at once (not more than once in 2 s).
  - Signed out: the page polls only until it has a score to show, then stops.
  - Only an answer with a higher `rev` replaces what is shown; the one exception is the same rev with status `stopped` or `expired`.
  - Ages are worked out from the server's clock (the response's `Date` plus `Age` headers), not the phone's.
  - A board's clock for followers: `sentAt` (the scorer's clock at send) plus how long the server has had the copy.
  - The page is `noindex`. Its link preview title is "<A> vs <B> live score" (boards: "<Sport>: <A> vs <B> live score") and the description is the headline.
  - "Make the result card" writes the scorecard fields to localStorage `tapturf_scorecard_handoff_v1` and opens `/tools/cricket-scorecard-maker?from=live-follow&code=<code>` (cricket only).
  - The same link can move on to a new match: the tabs are keyed by the match id, so they reset to Live.
  - The report link is a mailto with the subject "Report live link <code>".

---

### 9. View counts and "watching now"

- **What it does**: A scorecard shows how many times its page was opened ("1,234 views") and, for signed-in followers and the scorer, an eye with how many people have it open right now ("12", or "100+").
- **Screens and tabs**: On `/live/<code>` under the freshness line; on the scorer's page card and Share sheet; the eye beside the LIVE pill in both.
- **States and empty states**: No count is drawn at zero, before the count has come, or when it cannot be read.
- **Who can use it**: Views: anyone opening a scorecard that shows a score, counted once; never the scorer's own device (it holds the link), a bot, an automated browser or a background tab. Watching: only signed-in followers join the count; the scorer listens without being counted.
- **API routes**:

| Route | What it does | Request | Response |
|---|---|---|---|
| `POST /api/live/<code>/views` | Counts one view. | JSON `{unique: boolean, v: <16 hex random tag for this one view>}`, body under 200 bytes. | `200 {counted:true, views, viewers}` or `{counted:false, views:null}`. `400 {error:"bad"}`, `404 {error:"not_found"}`, `429 {error:"slow"}`. `no-store`. |
| `GET /api/live/<code>/views` | Reads the counts. | None. | `200 {views, viewers}` (`s-maxage=30, stale-while-revalidate=60`) or `{views:null}` when not counted right now (`s-maxage=10`). |

- **Kept on the device**: localStorage `tapturf_live_seen_v1`: `{<code>: {d: "<India day YYYY-MM-DD>", at: <ms>}}`, at most 40 links, each kept 48 hours.
- **Notes for the app** (`lib/live/views.ts`):
  - The same device opening the same link again within 30 minutes is the same view. `unique` is true for the first view of that link from that device on that India day. If the server did not count it, the note is taken back so the next visit tries again. The count is read again every 2 minutes while on screen.
  - Server limits per instance: the same view within 10 s is not counted; 120 views a minute per network; 20 views of one link per network in 10 minutes; 50 uniques of one link per network a day.
  - Important for a native app: the POST is only counted when it looks like the website's own page: `Content-Type: application/json`, and `Sec-Fetch-Site: same-origin` or an `Origin` whose host is the site's. A user agent matching the bot list is never counted, and that list includes `okhttp`, `dart`, `axios`, `node-fetch` and `python`. A React Native request as it stands would therefore answer `{counted:false}`. Counting app views needs a server change.
  - Watching now is not an API route. It is Supabase Realtime Presence on the public channel `live-watch:<code>` with the anon key (`components/live/watch.ts`, `useWatchers.ts`): each follower's tab joins under a random key with an empty payload. A follower who finds 100 already there does not join and sees "100+". A tab hidden for 30 s leaves the count. Nothing is stored.
  - Depends on `supabase/migrations/20261101_live_views.sql`.

---

### 10. Tournament banner on a scorecard

- **What it does**: When a live scorecard is a match of a live tournament, a strip over the score says which match it is ("League · Match 3 of 6", "Semi-final 1", "Final"), the tournament's name, the next match once this one is over, and links to the tournament.
- **Screens and tabs**: `components/live/TournamentBanner.tsx` on `/live/<code>`: one link, the whole strip, to `/tournament/<code>`, ending "Points table and fixtures" ("Series score and fixtures" for a series). Edge to edge on a phone, a card from 640 px up. It shows in every state of the link (waiting, live, done, turned off).
- **States and empty states**: A scorecard that is no tournament's draws nothing.
- **Who can use it**: Public.
- **API routes**: None of mine. The data comes with the page's server render (`getLiveTournament`, tournaments section), never from the poll.
- **Kept on the device**: Nothing.
- **Notes for the app**: Because it does not ride in `GET /api/live/<code>`, an app needs the tournaments section's read to draw it. Shape used: `{code, name, format, fixture, stage, slot, n, of, home, away, next}` (`lib/tournament/scorecard.ts`).

---

### 11. Deleting a live scorecard from its own page

- **What it does**: Whoever started a scorecard sees "You started this scorecard." and a red "Delete" on `/live/<code>`. Deleting is the same as turning the live link off: the match is cleared from TapTurf at once, it leaves the Live page and the Me tab, and the link says it was turned off. The match stays in the scoring tool on the device that scored it.
- **Screens and tabs**: A slim strip under the score (`components/live/OwnerDelete.tsx`), then one confirm sheet "Delete this scorecard?" listing what happens (`removeLiveLines`): "The live score stops at once and the scorecard comes off TapTurf." (or "The scorecard comes off TapTurf at once."), "It leaves the Live page and your Me tab, and this link will say it was turned off.", a tournament line when it is one ("Match 3 of <tournament> keeps its result. Its scorecard, and what the tournament's leaderboard and Ask TapTurf read from it, go." or "... is left without a scorecard. You can score it again from the tournament."), for a finished cricket match "Runs and wickets it already added to tagged players' stats stay.", "The match stays in the scoring tool on the phone that scored it.", "It can't be undone." Buttons "Delete scorecard" and "Keep it". Afterwards the page shows "Scorecard deleted" / "It is off TapTurf. Anyone who opens this link is told it was turned off." with "Back to the tournament" and "My matches".
- **States and empty states**: Errors, exact: "Sign in again to delete it.", "Only whoever started this scorecard can delete it.", "It was already off TapTurf.", "Too many tries just now. Wait a minute and try again.", "Deleting from another phone isn't available yet. Turn the live link off from the phone that scored it.", "Couldn't delete it just now. Try again.", "You're offline. Try again when you're back online."
- **Who can use it**: Only the starter, decided two ways: (1) this device holds the link's secret: no request to find out, signed in or not, and it deletes with `DELETE /api/live/<code> {secret}`; (2) signed in on another device: one `GET /api/live/<code>/mine` asks whether this account started the link, and it deletes with `DELETE /api/live/<code>/mine`. Nobody else is drawn anything. A tournament's organiser cannot delete a scorecard another account started.
- **API routes**:

| Route | Request | Response | Errors |
|---|---|---|---|
| `GET /api/live/<code>/mine` | Bearer token. | `200 {mine: boolean, can: boolean, off?: true}`. `can`: there is still a score to take away. `off`: the database function is not there yet. | `401 {error:"login"}`, `404 {error:"not_found"}`, `429 {error:"slow"}`, `503 {error:"unavailable"}`. `private, no-store`. |
| `DELETE /api/live/<code>/mine` | Bearer token. | `200 {ok:true}` | `403 forbidden` (not theirs), `410 gone` (already off; the client treats it as done), `503 remove_off` (before `20270106_live_stop_mine.sql`), `503 unavailable`, `429 slow`, `401 login`. |

- **Kept on the device**: sessionStorage `tt_live_mine_v1`: the answer of the one "is it mine" read, per scorecard, for the tab.
- **Notes for the app**: Ask `/mine` once per scorecard and only for a signed-in user whose device has no secret for it; never poll it. There is no Delete on the Me tab's rows or the Live page's cards.

---

### 12. The Live page

- **What it does**: `/live` lists, for anyone, matches of any sport being scored right now, tournaments that are on, and results from the last 7 days. Only what its host left public and was started with an account is listed, and never who started it.
- **Screens and tabs**: H1 "Live scores", then three sections: "Live now" (cards linking to `/live/<code>`: sport, the two sides, the score line as the follower page says it, "Part of <tournament>" or the match title, "Updated 2 min ago"); "Tournaments" (cards as a turf page draws them, with the venue and area, and "Created Fri 4 Dec · Updated today, 7:29 am" when the times are known; a "Sort" pair "Last updated" / "Newest" when two or more tournaments all have times); "Latest results" ("Finished in the last 7 days."). Under the lists: the intro text, a line to `/auctions`, and "Score your own match" with three links: "Score a cricket match" (`/tools/cricket-live-scorer`), "Score football, badminton and more" (`/tools/live-scoreboard`), "Run a tournament" (`/tournament/new`).
- **States and empty states**: Loading: "Loading the scores…". Read failed with nothing to show: "Couldn't load the scores. Trying again shortly." Nothing at all: "Nothing is live right now" / "When someone scores a match or runs a tournament on TapTurf and keeps it public, it shows here." No live match but other lists present: "No match is being scored right now."
- **Who can use it**: Public.
- **API routes**: `GET /api/live/browse` (no query, no auth): `200 {live: [...], results: [...], tournaments: [...], at}`. Each match row is `{code, tool: "cricket"|"board", status: "live"|"done", startedAt, updatedAt, sport, teamA, teamB, title, tournament: {code, name} or null, line}`; `line` is the score line for the first 12 of each list, null for the rest. Each tournament is the turf-events shape (`lib/tournament/turfEvents.ts`, tournaments section) plus `venue {name, area}`, `created`, `updated` (server ms or null). `at` is the server's clock. At most 24 matches of each kind and 30 tournaments. `Cache-Control: public, max-age=0, s-maxage=30, stale-while-revalidate=60`. `503 {error:"unavailable"}` with `Retry-After: 30` on a failed read. Before the database file is applied the answer is three empty lists.
- **Kept on the device**: Nothing.
- **Notes for the app**: The page reads the route when it opens and every 60 s while on screen (`LIVE_BROWSE_POLL_MS`), and again when it becomes visible if the last read is 30 s old. "Live now" means status live and updated in the last 2 hours. Sorting tournaments is done on the device. `/live` is indexable; a score's own page is not. Constants in `lib/live/browse.ts`. Depends on `20261203_live_page.sql`, `20261206_live_takedown.sql` and (for the times) `20270105_tournament_times.sql`.

---

### 13. Live Scoreboard for other sports

- **What it does**: `/tools/live-scoreboard` keeps score for football, basketball, volleyball, badminton, pickleball, tennis, table tennis, padel and "Other sport" (any game with points, with its own name). It works exactly like the cricket scorer: saved on the device after every point, undo, share text, and the same live link, follower page, view count, QR code and Public/Private choice. Eight sports also have a page of their own that opens the same tool on that sport.
- **Screens and tabs**:
  - Pages: `/tools/live-scoreboard` and `/tools/football-scoreboard`, `/tools/basketball-scoreboard`, `/tools/volleyball-scoreboard`, `/tools/badminton-scoreboard`, `/tools/pickleball-scoreboard`, `/tools/tennis-scoreboard`, `/tools/table-tennis-scoreboard`, `/tools/padel-scoreboard` (`app/tools/[board]/page.tsx`, only these eight exist).
  - Setup (`components/tools/board/Setup.tsx`): pick the sport, two names (32 characters; doubles as "Asha / Ravi"), the sport's rule presets with a "Custom" option, "Serves first" for racquet sports (or "Toss later"), for basketball "Track player points", for Other sport "Which sport?" (for example "Kabaddi, frisbee, carrom"), "Venue and title", the live link switch and "Start match". Under it: "Saved in this browser after every point. No account needed."
  - Board screen (`components/tools/board/BoardScreen.tsx`): a header with both scores, the clock or the current game score, a LIVE pill; a pad of buttons per side supplied by the sport's engine (`padFor`): Goal, Penalty, Own goal, cards, +1/+2/+3, Foul, Timeout, Point, with an optional "Add scorer" name sheet; Undo; a More sheet ("Team names", "Change rules", "Go to penalties", "Swap sides", "Change server", "Fix server number", "Track player points" / "Stop asking names", "Timeline and stats", "Share live score", "All matches", and "End match": "Time up, retired, walkover, conceded or abandoned"). Prompts between games: "Set over" / "Game over", "Change ends", "Keep the sides", "Start game N", "New toss: pick who serves next." Football and basketball have a clock with "Set time", "Stoppage time" and "Time up". Wide screens: left and right arrow keys score for that side, U undoes.
  - Tabs: Live, Timeline, Stats.
  - The page card and "Saved matches" list are as the cricket scorer's ("Continue scoring" / "Open the scoreboard").
- **States and empty states**: As the cricket scorer. Rename errors: "Give both a name.", "Use two different names.", "Tag two different profiles." A rules change the score cannot take is refused with the engine's reason.
- **Who can use it**: Public; live link needs a sign-in.
- **API routes**: The same live link routes. A board is told from a cricket match by `kind: "board"`.
- **Kept on the device** (localStorage): `tapturf_board_v1` (index `{v:1, current, list: [{id, sport, teamA, teamB, headline, status, createdAt, updatedAt}]}`), `tapturf_board_b_<id>` (one board), `tapturf_board_ui_v1` (per board: `swap` sides, `names` asking, and which side prompts were answered). At most 25 boards. Live links share `tapturf_live_links_v1`.
- **Notes for the app**:
  - What a board holds (`lib/board/types.ts`): `{v:1, kind:"board", id, createdAt, sport, setup: {teamA, teamB, title, venue, rules, tags?}, events, sentAt?}`. Events: `point {side, value?, how?, player?, tag?}`, `card {side, color: "yellow"|"red", player?}`, `foul`, `clock {run, at, ms?}`, `period`, `serve {side, server?}`, `end {reason?, side?}`, `rename`, `timeout`, `rules`.
  - The view (`BoardView`) gives: both scores and the unit ("Goals", "Points", "Sets", "Games"), the score inside the current game ("40"/"AD"), the period label, the clock, the server and serve note (pickleball's "4-2-1"), finished sets with tiebreaks, a timeline, per-sport stats, scorers and cards, notices ("Set point Asha", "Match point", "Deuce", "Golden point", "Change ends"), a one-line headline ("Red FC 2-1 Blue FC, 2nd half") and the result.
  - Default rules: football 2 halves of 20 minutes, no cards, no penalties, 5 shootout kicks; basketball 4 periods of 10 minutes with a clock, 2s and 3s, foul limit 4; badminton to 21, win by 2, cap 30, best of 3; volleyball to 25, deciding set to 15, best of 3; table tennis to 11, best of 5, serve changes every 2; pickleball side-out scoring to 11, win by 2, one game, doubles; tennis best of 3, 6 games, tiebreak, advantage; padel the same with the star point and doubles; other sport one point a tap, no target. Each engine file in `lib/board/` has its `defaults` and `presets`.
  - Racquet sports can tag each singles player with a TapTurf profile; football and basketball can tag a named scorer.
  - Game reminders open the tool with `?sport=<board sport>&name=<game name>&venue=<text>&from=game`.
  - Sport pages (`/sport/<sport>`) carry one line pointing at the matching scorer (`scorerForSport` in `lib/tools/sportBoards.ts`).
  - Board matches are not counted on player stats. There is no result card for boards (the scorecard maker is cricket only).

---

### 14. Match history kept with an account

- **What it does**: Signing in stays optional, but when a signed-in person finishes a match in either scorer, a compact scorecard of it is kept with their account, so the history shows on any device. Player stats by typed name are added up from the kept cricket scorecards. Only the owner ever sees it.
- **Screens and tabs**: Under the scorer, for a guest with a match on the device, one card "Sign in to save your matches and player stats" (optional, never a pop-up); signed in, one line "Finished matches are saved to your account." with "See your history and player stats". The lists themselves are on the Me tab's Matches (`components/dashboard/SavedMatches.tsx`): "Match history" (rows open the scorecard in place; "Remove from history"), a button to save the finished matches already on this device, and "Player stats".
- **States and empty states**: "No matches saved yet. Finish a match in the scorer while signed in and it is saved here."; "Stats show once a match in your history has named players."; "Your history is full (300 matches). Remove one to save more."; remove asks "Remove this match from your history? Its saved scorecard is cleared from your account. The match on the phone that scored it is not touched."; "Couldn't do that. Check your connection and try again."
- **Who can use it**: Signed in, for the caller alone.
- **API routes** (all Bearer, `private, no-store`):

| Route | Request | Response |
|---|---|---|
| `GET /api/matches` | None. | `200 {list: [SavedMatch] or null, total, stats: [PlayerStat]}`. `list` is the newest 60 with their cards; null when it cannot be read. `stats` at most 80 names, most runs first. |
| `POST /api/matches` | `{match}`: the whole Match or Board (body up to 200,000 bytes). | `{r}` with a status: `ok` 200, `login` 401, `off` 503 (database not ready), `full` 409, `removed` 409 (the owner took this match off before), `not_finished` 409, `bad` 400, `slow` 429 (80 saves per account in 10 minutes), `unavailable` 503. |
| `DELETE /api/matches?id=<match id>` | Query `id`. | `{r}`: `ok` 200, `gone` 404, `off`/`unavailable` 503, `login` 401. |

- **Kept on the device**: localStorage `tapturf_saved_matches_v1`: per match id a short signature `<account>:<event count>:<headline>` (newest 80), so a match is sent once as it stands and again only if it changes.
- **Notes for the app**: The server cuts the match down to its card itself (`savedCardOf`, at most 12,000 characters): cricket `{kind:"cricket", a, b, line, result, innings: [{side, score, overs, bat: [...], bowl: [...]}], potm}`; board `{kind:"board", sport, a, b, line, result, score, unit, sets, players}`. The ball by ball record is never kept. 300 matches an account (`SAVED_MAX` in `lib/matches/saved.ts`). After `off` or `full` the client sends nothing for 10 minutes. Placeholder names are nobody in stats; the same typed name in two matches is one player. Depends on `20261205_saved_matches.sql`.

---

### 15. The Me tab's Matches: live links

- **What it does**: On `/dashboard?tab=matches` a signed-in player sees the live links they started that still show a score, live ones first, each with the two sides, the score line as followers see it, a state word and when.
- **Screens and tabs**: "Live matches" rows (`components/dashboard/MyMatches.tsx`): title "Titans vs Royals", line ("Royals need 40 runs off 22 balls"; a stopped link reads "Last score: ..."), "Live" / "Finished" / "Stopped", the sport word, "Updated 2 min ago" or the India day and time, a link to the tournament when it is a fixture, and a link to `/live/<code>`. On the device that holds the link's secret and still has the match, the row's button is "Continue scoring" (or "Open on this phone" once it is not live), which opens the match in its tool. The rest of the tab (My tournaments, "On this phone", shortcuts, saved history, stats) belongs to other sections.
- **States and empty states**: "Loading your matches". When the server list cannot be read the section is simply absent; nothing fails.
- **Who can use it**: Signed in, for the caller alone.
- **API routes**: `GET /api/live/mine` (Bearer): `200 {list: [MineLink] or null}` with the row shape of feature 12, at most 30, score lines for the first 12. `401 {error:"login"}`, `503 {error:"unavailable"}`. `private, no-store`. `list: null` before `20261124_live_mine.sql` or when it cannot be read.
- **Kept on the device**: Reads the scorers' own stores only.
- **Notes for the app**: "Stopped" is worked out on the client: status live with the last update 2 hours old or more (`linkState` in `lib/matches/links.ts`). A link that was turned off or expired is not in the list. The tab's badge counts only what is live right now. Deep links into the tools: `/tools/cricket-live-scorer`, `/tools/live-scoreboard`, `/tools/turf-session`, after setting that tool's "current" match.

---

### 16. Ask TapTurf on a live score page

- **What it does**: On `/live/<code>` the site's chat answers questions about that match (the score, who is batting or bowling, what is needed, the run rate, who won, a named player's figures) from the match itself. Asking there needs an account.
- **Screens and tabs**: The page hands the chat its code and a few suggested questions (`liveAskChips`): cricket live "What's the score?", "Who's batting?", "Who's bowling?", "What's the run rate?"; in a chase "What's the score?", "How many needed?", "Who's batting?", "Required run rate?"; finished "Who won?", "Who was top scorer?", "Best bowling?"; boards "What's the score?", "Who's winning?", "How long is left?" (with a clock), "Who's playing?"; no score yet "What's the score?", "Who's playing?".
- **States and empty states**: Signed out: the ask is refused and the chat shows its sign-in step.
- **Who can use it**: Signed in only on this page (elsewhere the chat gives visitors some free answers).
- **API routes**: Uses `POST /api/ask` (the Ask section's route) with the context `{live: "<code>"}`. Signed out it answers `401 {error:"sign_in", live:true}`.
- **Kept on the device**: Nothing of its own.
- **Notes for the app**: Rules are `lib/ask/live.ts` and `lib/ask/liveKind.ts`. The usual questions get a sentence built from the match's facts without a model; others may go to the model, which may only phrase those facts and may not use a number they do not contain. It never predicts a winner. A turf or game search typed on the page goes on to the normal search.

---

### 17. Cricket Toss

- **What it does**: `/tools/cricket-toss` flips a coin: pick heads or tails, tap Flip, and if you won, pick bat or bowl. That quick path is two taps and has no sign-in, pop-up or extra step. Optional extras: Match Mode (two team names and who calls, so the result reads as theirs), sharing the result, a hand-off to the Live Cricket Scorer, three coin looks, a buzz on landing, sound, and a home-screen hint.
- **Screens and tabs**: One card:
  - Top right: a sound button (off by default) and a "Coin settings" button.
  - The coin stage with a status line: "Heads or tails?" style prompt, "<caller> called heads. Flip it.", "Call it first: heads or tails?" (if Flip is tapped with no call, the two buttons shake), "In the air…", then "It's heads." with "You won the toss." / "You lost the toss." / "<team> won the toss."
  - Controls: Heads and Tails buttons, "Flip coin", and under it "Match Mode: add team names" (toggles to "Match Mode: on. Turn off") with Team A, Team B (24 characters) and "Who calls?".
  - After landing: Bat and Bowl buttons for the winner; then the recorded line "Titans won the toss and chose to bat." (quick toss: "You won the toss and chose to bat."); if the caller lost in a quick toss "The other side decides whether to bat or bowl."; share buttons "WhatsApp" and "Share as picture"; "New toss"; and a card to the scorer: "Score this match live" or, in Match Mode, "Start scoring Titans vs Strikers", with "Ball by ball on your phone. Free, and your group can follow along."
  - Coin settings: "Coin" with Gold, Silver, Turf green; "Buzz when it lands" (shown only where the device can vibrate, off until turned on).
  - After three tosses in one visit on a phone's browser, one quiet line: "Use the toss often? Add TapTurf to your home screen." with "Add to home screen".
- **States and empty states**: Idle, flying (controls disabled), landed. Picture share: "Saved the picture. Send it from your gallery." or "Couldn't make the picture."
- **Who can use it**: Public.
- **API routes**: None for the flip. The counter and the counts are features 18, 19 and 27.
- **Kept on the device**: localStorage `tapturf.toss.sound` ("1" or "0"), `tapturf_toss_teams_v1` (`{a, b, caller, on}`), `tapturf_toss_coin_v1` ("gold" | "silver" | "turf"), `tapturf_toss_buzz_v1` ("1"). sessionStorage `tapturf_toss_handoff_v1` (`{teamA, teamB, first: "a"|"b"|null, at}`, 30 minutes, this tab, read once by the scorer). The page deletes the old `tapturf_toss_history_v1`.
- **Notes for the app**:
  - The result is decided before the coin moves, from `crypto.getRandomValues` (one bit), and the animation is thrown to land on it.
  - Share text (`tossShareText`): "Toss: Titans vs Strikers" (or "Coin toss"), "Titans called heads. It's heads.", "*Titans won the toss and chose to bat.*", "Flipped on TapTurf: https://www.tapturf.in/tools/cricket-toss". The picture is 1080x1350, drawn on the device (`components/tools/toss/drawTossCard.ts`), file name `tapturf-toss.png`.
  - History and random batting order: the brief lists them, but both were removed on 2 Dec 2026 on the owner's word, with the three chips to other tools. The code confirms it: no list of earlier tosses is kept and the page clears the old key. Do not build them.
  - Coin designs are tints of the same two face pictures (silver and turf green are a CSS filter), not separate artwork. The buzz pattern is `[18, 40, 28]` ms.
  - Home-screen shortcut: the web manifest has a "Cricket Toss" shortcut to `/tools/cricket-toss?utm_source=shortcut`. The app's equivalent would be a quick action.
  - Toss for a tournament match: `/tools/cricket-toss?t=<tournament code>&f=<fixture number>` opens with that match's teams and "Start scoring" opens that fixture in the scorer (tournaments section).
  - One Google AdSense unit may run under the toss on this page only, behind the build switch `NEXT_PUBLIC_ADS=toss` and only after cookie consent. An app has no equivalent requirement.
  - Analytics: Flip is the "started" use, the coin landing the "finished" use.

---

### 18. The toss counter

- **What it does**: One quiet line above the toss card: "575 tosses flipped on TapTurf since Oct 2026". The number is the real count of finished tosses and nothing else.
- **Screens and tabs**: `components/tools/toss/TossTotal.tsx`, above the card on `/tools/cricket-toss`. The line's space is reserved from the first paint so nothing moves.
- **States and empty states**: Nothing shows until the number has come, when it cannot be read, or when it is under 100 (`TOTAL_SHOW_FROM`).
- **Who can use it**: Public.
- **API routes**: `GET /api/tools/toss-total` (no query, no auth): `200 {n, since}` (`since` is the India day counting began, `YYYY-MM-DD`), or `{n:null, since:null}` before the database file. `Cache-Control: public, max-age=0, s-maxage=10, stale-while-revalidate=10`. `503 {error:"unavailable"}` with `Retry-After: 30`.
- **Kept on the device**: sessionStorage `tt_toss_total_seen`: the highest number this tab has shown, so a reload never shows a lower one (a kept number more than 500 above the server's is not believed).
- **Notes for the app**: The rule, in the owner's own instruction recorded in the notes: never a made-up number. No baseline, no multiplier, nothing that was not counted. The page asks once when it opens; each toss that lands on the page adds one to what is shown; the number is written the Indian way ("1,23,456") with a short count-up (from 24 below, 700 ms; none with reduced motion). Depends on `20261214_toss_total.sql`.

---

### 19. The toss funnel and the toss page's own counts

- **What it does**: Counts, as plain numbers per India day, what people do after a finished toss in the same tab within the hour: shared the result, opened another tool, opened the scorer, started a match, made an account, hosted a game. It also counts three things about the toss page: opened, a first toss finished, an ad asked for. Nothing about who.
- **Screens and tabs**: None for players. The owner reads it on `/admin/tools` under "After a toss".
- **States and empty states**: The page never waits on it and never shows anything.
- **Who can use it**: Sent by any visitor's browser; no sign-in, no device tag, no cookie.
- **API routes**: `POST /api/tools/funnel` with a JSON body of exactly one key: `{step}` where step is one of `toss`, `share`, `tool`, `scorer`, `signup`, `match`, `game`; or `{page}` where page is `view`, `first` or `ad`. Body under 100 bytes. Answers: `200 {ok: boolean}`; `400` for a body that is neither; `204` and nothing counted for a bot, a prefetch, a request that is not from the site's own page, more than 120 from one network in 10 minutes, or when the server key is missing. Never cached.
- **Kept on the device**: sessionStorage `tt_after_toss_v1`: `{at, done: [steps]}`, the note a toss leaves so each later step is counted once for that toss, for one hour.
- **Notes for the app**: Same "own page only" check as the view count (feature 9), so a native client's request gets a 204 and is not counted without a server change. The same step also goes to Google Analytics as `toss_funnel` when consent allows. Depends on `20261209_toss_funnel.sql` and `20261213_toss_page.sql` (the notes say the second was not yet applied when written; not confirmed in code).

---

### 20. Cricket Scorecard Maker

- **What it does**: `/tools/cricket-scorecard-maker` makes a square result picture from typed scores: both teams, runs, wickets, overs, the result line (worked out from the scores, editable), and optionally a tournament name, player of the match, top scorer, best bowler and venue. It can be downloaded as a PNG or shared. The Live Cricket Scorer and the follower page can open it already filled in.
- **Screens and tabs**: A form (Tournament or series, Team A and Team B with Runs, Wickets, Overs, "Who batted first", Result with the hint "Worked out from the scores. Edit it if you like.", and "Add player of the match, venue and more"), a "Preview" canvas, "Download PNG" and "Share" (only where the device can share files). A line at the top points at the live scorer: "Scoring live? Use the ball-by-ball scorer".
- **States and empty states**: "Add both team names and scores to enable download." until both teams and both scores are in.
- **Who can use it**: Public.
- **API routes**: None. Drawn on the device.
- **Kept on the device**: Reads localStorage `tapturf_scorecard_handoff_v1` (`{v:1, at, fields}`), valid for one hour, when opened with `?from=live-scorer` or `?from=live-follow&code=<code>`.
- **Notes for the app**: The card is 1080x1080 with "Made with TapTurf.in" at the foot. Hand-off fields: `tournament, aName, aRuns, aWkts, aOvers, bName, bRuns, bWkts, bOvers, result, potm, topScorer, bestBowler, venue` (team a is the side that batted first). A "finished" use is counted once per page load when both teams and scores are in, so a reload counts again.

---

### 21. Player of the Match share card

- **What it does**: On a finished cricket match, in the scorer and on `/live/<code>`, "Share Player of the Match card" under "Stars of the match" draws a picture of the scorecard's own pick and opens the share sheet with it, or saves it where pictures cannot be shared.
- **Screens and tabs**: One button in the result panel.
- **States and empty states**: No button while a match is on, when nobody was picked, or when the pick has a placeholder name ("Batter 2", "Bowler 1", "Player 3"). "Saved the picture. Send it from your gallery." / "Couldn't make the picture."
- **Who can use it**: Anyone who can see the result panel (on the follower page that means signed in).
- **API routes**: None. Nothing is uploaded.
- **Kept on the device**: Nothing.
- **Notes for the app**: 1080x1350. Content (`potmCardOf` in `lib/cricket/potmCard.ts`): eyebrow "PLAYER OF THE MATCH", the name, a badge of up to two initials (a star when the name has no Latin letter), the team, up to three lines ("34* (15) with the bat", "2/12 with the ball", "1 catch"), the result, each innings ("Strikers 86/4 (8 ov)"), the match's title and venue, footer "Scored on TapTurf · tapturf.in". File name `player-of-the-match-<name>.png`. Share text: "Player of the match: <name> (<team>), <what they did>. <result>."

---

### 22. QR codes for live links

- **What it does**: Wherever a live score link is shared, "Show QR code" draws a QR code of the link so people at the ground can scan the scorer's phone. "Save QR image" makes a picture with the match's name and the link under it, to print.
- **Screens and tabs**: Under "Copy link" in the scorers' Share sheet once a link is on, and in the follower page's share bar (caption "Scan to follow the live score"). Also in the tournament's share sheet (tournaments section).
- **States and empty states**: No code for an empty text or one over 300 characters.
- **Who can use it**: Anyone who can see the link.
- **API routes**: None. Worked out on the device.
- **Kept on the device**: Nothing.
- **Notes for the app**: `lib/qr/qr.ts`: medium error correction, the smallest version that fits, a quiet zone of 4 squares, always dark on white whatever the theme. The saved picture is 1080 px. The web uses the `qrcode-generator` package (2.0.4); any QR library gives the same result.

---

### 23. Cricket NRR Calculator

- **What it does**: `/tools/cricket-nrr-calculator` takes runs scored and overs faced for your team and the opponent and shows run rate, opponent run rate and net run rate.
- **Screens and tabs**: Two groups, "Your team" and "Opponent", each with "Runs scored" and "Overs faced" (hints "Like 6 or 5.3" and "The overs you bowled"), and three results: "Run rate", "Opponent", "Net run rate".
- **States and empty states**: "Fill in all four boxes. Overs use cricket notation: 5.3 is five overs and three balls." A bad overs value shows the parser's error under the box.
- **Who can use it**: Public.
- **API routes**: None.
- **Kept on the device**: Nothing.
- **Notes for the app**: NRR is runs per over scored minus runs per over conceded, with overs read as cricket overs (5.3 is 33 balls). Runs must be whole numbers from 0 to 2000. Maths in `lib/cricket/nrr.ts` and `lib/cricket/overs.ts`. This single-match page does not apply the "bowled out counts the full quota" rule; the tournament table does.

---

### 24. Cricket Team Generator

- **What it does**: `/tools/cricket-team-generator` splits a list of names into 2, 3 or 4 teams, at random or balanced by a 1 to 5 rating per player, and copies the teams as text.
- **Screens and tabs**: A text box "Player names, one per line" (also commas; 2000 characters; "Try the sample"), "How many teams" (2, 3, 4), "Mode" (Random, Balanced), for Balanced "Rate each player, 1 to 5", "Generate teams" (then "Regenerate"), the teams, and "Copy teams".
- **States and empty states**: A counter "N players" with ", need at least <teams>" when there are too few; the button does nothing until there are at least as many players as teams.
- **Who can use it**: Public.
- **API routes**: None.
- **Kept on the device**: Nothing.
- **Notes for the app**: Duplicate names (case-insensitive) are dropped; at most 40 players. Random: shuffle and deal round-robin. Balanced: shuffle, sort strongest first, deal in snake order; an unrated player is 3 (`splitTeams` in `lib/tools/teams.ts`). Copied text is "Team 1: a, b, c" one line a team. Every Generate is a "finished" use.

---

### 25. Match Expense Splitter

- **What it does**: `/tools/match-expense-splitter` takes how many played (2 to 30, names optional), what was paid and by whom (up to 12 expenses, whole rupees), and shows what each owes and the fewest payments that settle it. Everyone shares every expense equally. The summary is shared as text with a link that carries the whole split. It moves no money and says so.
- **Screens and tabs**: "Match name" (40 characters), a player count stepper and name boxes (20 characters, "Tap a name to change it."), "Expenses" rows (what for, 24 characters; amount; paid by) with "Add expense", then "The split": the headline "₹2,400 · 8 players · ₹300 each", "Paid by" lines, "To settle" lines ("Kiran pays Asha ₹300"), and the buttons "Share summary" (the phone's share sheet), "Share on WhatsApp", "Copy summary", "Copy link", "Start over".
- **States and empty states**: "Add an amount to see the split."; "All settled: everyone paid their share."; opened from a shared link: "This split was shared with you. Change anything and share it again."; under the tool: "Kept on this phone only. A shared link carries the names and amounts in the link itself."
- **Who can use it**: Public.
- **API routes**: None.
- **Kept on the device**: localStorage `tapturf_expenses_v1`: the split being typed `{title, players: [names], expenses: [{what, amount, by}]}`, until Start over.
- **Notes for the app** (`lib/tools/expenses.ts`):
  - Limits: 30 players, 12 expenses, names 20, "what" 24, title 40, an amount at most 200,000. A new split starts with 6 players and one expense "Turf".
  - When the total does not divide, everyone owes one round amount (`floor(total / players)`) and one of the people who paid covers the rupees left over, chosen so the list of payments is shortest; the summary says "Asha covers the last ₹2."
  - Share link: `https://www.tapturf.in/tools/match-expense-splitter#s=<code>`, where the code is base64url of the JSON `{t?: title, p: [names], e: [[what, amount, payerIndex], ...]}` (at most 6000 characters). The part after `#` never reaches a server. The page reads it, shows the split, then takes it off the address. A deep link into the app should decode the same code.
  - Summary text: "Match expenses: <title>", the headline, the "covers" line, "Paid by" bullets, "To settle" bullets or "All settled: ...", and "Split on TapTurf: <link>".
  - Its uses are analytics events only: `expense_splitter` is not in `COUNTED_TOOLS`, so no admin count and no medals.

---

### 26. Umpire Counter

- **What it does**: `/tools/umpire-counter` is a one-thumb counter for an umpire: balls, overs, wickets, wides and no-balls, with undo, configurable rules, a free hit reminder and an Activity list of every tap with its time, to settle disputes. It counts balls, not runs. It saves on every tap, works with no network, and sends nothing anywhere.
- **Screens and tabs**: A big place line ("Over 4, ball 3 of 6"; after an over "Over 3 done" with "Next: over 4"), the "This over" marks (• wd nb W b lb d), wickets and extras ("Wides 3 · No balls 1 · Byes 2" or "No extras"), large buttons for Ball, Wide, No ball, Wicket, a "Bye, leg bye, dead ball" group (also "Wicket (no ball counted)"), Undo, "Start next innings", "New match". A Rules panel: "Balls an over" (1 to 10), "Overs in the innings" (1 to 50 or "No limit"), "Wickets that end the innings" (1 to 15 or "No limit"), whether a wide and a no-ball are bowled again, "Free hit after a no-ball". Two device switches: "Buzz on every tap" and "Keep the screen on". The "Activity" list, newest first, with "Copy activity", the phone's share sheet and "Share on WhatsApp".
- **States and empty states**: "Nothing tapped yet."; "Nothing to undo"; "Free hit next ball"; innings end "All overs bowled" or "All out"; new match asks "Start a new match? The count and the activity on this phone are cleared. The rules stay." with "Yes, clear it" / "Keep it"; "Saved on this phone after every tap."; "This page now opens with no network." (only once the offline copy is complete); "This browser cannot buzz the phone."; "This browser cannot keep the screen on."
- **Who can use it**: Public.
- **API routes**: None. The screen makes no request of its own.
- **Kept on the device**: localStorage `tapturf_umpire_v1` (`{v:1, rules, taps: [{k, at}]}`, the newest 3000 taps) and `tapturf_umpire_prefs_v1` (`{buzz, awake}`, both on by default).
- **Notes for the app** (`lib/umpire/counter.ts`, pure):
  - What is stored is the list of taps; the count is always worked out from it (`countOf`). An undo is a tap too: the tap it takes back stays in the Activity marked "taken back". A new innings is a tap and can be undone. A rules change is its own line, and the whole innings is then counted under the rules as they are now.
  - Tap kinds: `ball, wide, noBall, wicket, bye, legBye, wicketOnly, dead`, plus `undo`, `innings`, `rules`. A wide or no-ball is a legal ball only when "bowled again" is off for it.
  - Default rules: 6 balls an over, no overs or wickets limit, wides and no-balls bowled again, free hit on.
  - Buzz patterns (ms): ball `[14]`, extra `[10,40,10]`, wicket `[40,60,40]`, over `[70,60,70,60,160]`, undo `[30]`, innings `[160]`.
  - The WhatsApp link carries the newest 60 taps (`SHARE_LINK_TAPS`); Copy carries all.
  - Service worker (web only): the page registers `public/umpire-sw.js` with scope `/tools/umpire-counter` only, in production builds. It keeps one cache (`tt-umpire-v1`) of the page and the build files it loaded, answers a navigation to that page network first and from the cache when the network does not answer, and leaves every other page alone. It also imports `/sw.js`, the push worker. A native app is offline by nature and needs no equivalent; it does need its own keep-awake and haptics.
  - Not in `COUNTED_TOOLS`: no admin count and no medals.

---

### 27. Tool use log, guest tag and medals from tools

- **What it does**: Each tool's own "started" and "finished" events are logged for the site owner's counts and, when the person is signed in, for their medals. A signed-in use is tied to the account the server verified; a guest's use carries a random device tag, and only if they accepted cookies.
- **Screens and tabs**: None in the tools. On `/tools`: "Signed in? What you do here counts toward medals: a match scored, a toss, a scorecard." linking to `/dashboard?tab=passport#medals`. The medals themselves are the profile section's.
- **States and empty states**: The tools never wait on it and show nothing about it.
- **Who can use it**: Sent by every visitor. The server decides who: a Bearer token it can verify makes it that account's use; anything else is a guest's.
- **API routes**: `POST /api/tools/use` with JSON (under 600 bytes) `{tool, event: "started"|"finished", detail?, tags?, code?, device?}`. `tool` must be one of `live_scorer`, `live_scoreboard`, `scorecard_maker`, `tournament_scorer`, `toss`, `nrr_calculator`, `team_generator`. `detail` is one slug (a scoreboard's sport), `tags` up to 4 slugs ("6-overs 8-a-side"), `code` a live link code (the two live tools only), `device` the guest tag (8 to 32 lowercase letters and digits). Answers `204` at once and records after the reply; `400` for a body that is not a use; `429` over 30 a minute per network. Optional `Authorization: Bearer`.
- **Kept on the device**: localStorage `tt_tools_device`: a 12-character random tag for a guest's uses, made only after Accept on the cookie banner, deleted on Reject, and started over on every sign-in and sign-out so it is never tied to an account.
- **Notes for the app**:
  - Mapping (`lib/analytics/tools.ts`, `lib/tools/usage.ts`): the analytics event `tool_used` is "started", `tool_result_generated` is "finished". The web sends a guest's use with `sendBeacon` and a signed-in use with a keepalive fetch carrying the token and no device tag. This route has no "own page only" check, so an app can call it directly.
  - What a finished use is, per tool: Live Cricket Scorer and Live Scoreboard, a match scored to its end (sent once when the match becomes done, with the live link's code when one is on); scorecard maker, a card with both teams and both scores in; toss, a coin that landed; team generator, a split made; tournament manager, a result saved to the table; NRR calculator, a net run rate worked out.
  - The scorer's "started" use carries `overs`, `players`, `named`, `live` and waits up to 1.5 s for a new link's code (`START_CODE_WAIT_MS`).
  - Medals from tools (from the notes and `lib/profile/toolUses.ts`; the medal list itself is in the profile section): Keeping Score (1 match scored to the end) and Third Umpire (10); Match Report (1 scorecard) and Press Box (5); Heads or Tails (a toss) and Lucky Coin (a toss on 5 different India days); Team Sheet (a team split); Table Topper (3 results added to a tournament table); On Air (a match scored to the end with its live link on); Kit Bag (3 different tools) and Kit Manager (5). Only uses made while signed in count.
  - The expense splitter, the umpire counter, the turf session as such and the arcade are not counted.

---

### 28. TapTurf Arcade and Smash the Neighbour's Window

- **What it does**: `/arcade` is a hub of quick games and `/arcade/smash-the-window` is the only one so far. Every tap bats a tennis ball into a building: windows shatter, flowerpots break, a parked car's alarm goes off and an uncle on the roof gets angrier. From the 100th hit he throws slippers; three landing end the game. Nothing is sent to the server.
- **Screens and tabs**: The hub lists games from `lib/arcade/games.ts` ("TapTurf Arcade", "Quick, silly games from the gully. Free, in your browser, nothing to install."). The game page has a start screen with the best score, the play screen (one canvas with a score, level, a progress bar "Hits until the slippers start", lives, a sound button and "Stop here"), and an end screen ("Stumps" or "Uncle's chappal got you", the score, "New best", windows, best combo, what was unlocked, how many windows to the next unlock, play again and Share).
- **States and empty states**: While a game is on it is a fixed layer over the whole screen and the page behind does not scroll. The clock stops while the tab is hidden.
- **Who can use it**: Public.
- **API routes**: None.
- **Kept on the device**: localStorage `tapturf_smash_v1`: `{v:1, best, total, ball, bat, mute}` (best score, windows smashed in all games, the ball and bat picked, sound off).
- **Notes for the app** (`lib/arcade/smash.ts`, pure and replayable from a seed):
  - A tap is aimed, in this order, at a slipper in the air, the uncle, a flowerpot, a window, the car, else the wall.
  - Points: window 10, a window glowing gold 30 (it glows for 2.2 s), pot 15, car 5 (once per 3 s alarm), a bonk on the uncle 50 (he ducks 1.5 s), a slipper batted away 20; all times the combo multiplier `min(5, 1 + floor(combo / 5))`. A tap on the wall, a broken window or a wailing car is a miss and resets the combo, as do 2.5 s with no hit.
  - Buildings: 3 by 3, then 3 by 4, 4 by 4, then 4 by 5. Clearing one pays 50 times its level.
  - Temper by hits: 10 annoyed, 30 angry, 60 furious, 100 slippers (`SLIPPERS_AT`). Slipper pace: one every `max(520, 1700 - 7 * (hits - 100))` ms, in the air `max(720, 1500 - 4 * (hits - 100))` ms. Three lives.
  - Unlocks by windows smashed across all games: balls at 0, 40, 120, 280, 500, 900, 1600 (Tennis ball, Rubber ball, Tape ball, Coconut, Laddoo, Watermelon, Disco ball); bats at 0, 80, 200, 400, 700, 1200 (Wooden plank, Washing bat, Kashmir willow, Belan, Tawa, Golden bat). They only change how things are drawn.
  - Share: the last frame with the score across it, and the text "I smashed N windows and uncle is still shouting. Score S, best combo C. Beat that on TapTurf Arcade:" plus `https://www.tapturf.in/arcade/smash-the-window`.
  - Drawn with shapes only (no image files); sounds are made on the device. Counted only as Google Analytics events with consent (`arcade_opened`, `arcade_played`, `arcade_over`, `arcade_shared`). Rules from the notes: never a timer that hurries, a fake leaderboard or a number that was not counted. Linked from `/tools` only, not from the header or the bottom bar.

---

### Found outside the list

- **Followers must sign in to keep following.** Not in the brief: the score is free, but a signed-out follower's page stops polling once it has a score and shows a login card in place of the tabs (feature 8). The scorer's setup says so too: "Friends see the score and log in to follow it live."
- **Public or Private** (`PATCH /api/live/<code>`, feature 7) and the site owner's take-down of a public match.
- **"Watching now"**: Supabase Realtime Presence on `live-watch:<code>`, no API route (feature 9).
- **Match history with an account** and the sign-in offer card under the scorers (feature 14); its routes were on the list but the feature was not named.
- **`GET /api/players/search`** is what tagging uses (feature 4); it belongs to the accounts section.
- **Per-sport scoreboard pages** `/tools/<sport>-scoreboard` are the `/tools/[board]` route: eight fixed slugs.
- **Deep links into the scorers**: `?venue`, `?from=game`, `?sport`, `?name` from game reminders; `?tournament=&fixture=` and the toss's `?t=&f=` from tournaments; `?live=1` from the login.
- **The toss page's three page counts** (`{page: "view"|"first"|"ad"}` on `/api/tools/funnel`) and the single ad on the toss page.
- **`public/umpire-sw.js`**, a service worker scoped to the Umpire Counter page only.
- **On the list but not in the product**: the toss's history of earlier tosses and its random batting order. Both were built and then removed on 2 Dec 2026; the code clears the old history key.
- **Quick mode** exists in the cricket engine but only the Turf Session Scorer turns it on; the Live Cricket Scorer itself always asks through sheets with placeholder names pre-filled.
- **Could not confirm in code**: whether `20261213_toss_page.sql` (the toss page counts) is applied in production; the notes written on 1 Dec say it was not. The medal names and thresholds are taken from the notes and `lib/profile/toolUses.ts`, not from the medal list file.


---

## Part 3: Player auctions

Source of truth used for this section: `lib/auction/*` (types, rules, payload, server, quota, quiet, when, browse, home, draft, store, tags, squads, report), `components/auction/**`, `app/auction/**`, `app/auctions/page.tsx`, `app/api/auction/**`, `lib/logo/route.ts`, `lib/me/home.ts`, `lib/my/claimNotice.ts`, `lib/ask/auctionHelp.ts`, the auction migrations in `supabase/migrations/`, and the auction entries of `CLAUDE.md`. Where the notes and the code disagree the code is followed and the difference is said.

Shared facts every feature below relies on:

- An auction has a 12 character code (`^[a-z0-9]{12}$`): 8 random base36 characters plus a 4 character HMAC tag made with the server key (`lib/auction/codes.ts`). A made-up code is refused before any database call. The app never mints a code.
- Three roles, all decided by the database: the organiser (holds a 64 hex secret made on their device, stored server side only as a hash; the account the auction is kept with can add another device's secret), a team's owner (holds that team's 32 hex link token), everyone else (reads the public view).
- Money is whole numbers in the auction's own unit, `points` or `rupees`. It is play money. Nothing is paid on TapTurf and no page may suggest otherwise. Display: `money()` in `lib/auction/rules.ts` gives "₹12.5 L", "₹2.5 Cr", "45,000 pts" (Indian lakh and crore short forms from 1,00,000 up).
- The database is the only authority. A page sends an operation and then shows the view that comes back. It never shows auction state it worked out itself.
- All routes answer JSON with `X-Robots-Tag: noindex`. The error word is in `error`; HTTP status per word is `auctionStatus()` in `lib/auction/server.ts`: forbidden 403, gone 410, taken 409, limit 429, slow 429, busy 409, closed 409, paused 409, low 409, leader 409, purse 409, squad 409, none 409, moved 409, week 429, month 429, mine 429, room 409, other 403, bad 400, login 401, unavailable 503.
- Signed-in calls send `Authorization: Bearer <token>` (phone OTP via Firebase or Google via Supabase). The server works out the account from the token (`liveSigner` in `lib/live/server.ts`); the client never names an account.
- Limits (`lib/auction/types.ts`): 2 to 16 teams, 500 players on the list (waiting registrations included), 400 players in one sheet, squad size 1 to 40, clocks 5 to 300 seconds, 6 bid steps at most, largest amount 10,000,000,000, auction name 60 characters, team name 30, short code 4 (A-Z, 0-9), owner name 40, player name 40, set 24, note 80, each stat 0 to 99,999, a picture 60,000 bytes after shrinking (jpeg, png or webp), 40,000 changes per auction (database; at the cap only sold, unsold, undo, pause, finish, link and remove still pass).

### How an auction works: roles, modes and the bid rules

- **What it does**: An organiser sets up teams with a purse each, squad sizes, a base price, bid steps and a clock, then adds players. On the day the organiser's desk puts one player "on the block" (a lot), bids are recorded, and the lot ends Sold (to the leading team at the highest bid) or Unsold. Two settings shape the night. `mode`: `room` (bids are called in the hall and only the desk records them) or `online` (team owners also bid from their own phones; the desk can still record bids). `autoSell` and `autoNext`: the clock can close a lot by itself (sold to the highest bid, unsold with none) and bring the next player up by itself in list order or at random after an 8 second gap (`NEXT_GAP_MS`). Nothing is ever deleted: an undo marks the event it reverses and adds its own line.
- **Screens and tabs**: no screen of its own; these rules drive every screen below.
- **States and empty states**: bid refusals, in the server's words and the text shown (`errorText` in `components/auction/api.ts`): `closed` "Bidding on this player has closed."; `paused` "The auction is paused."; `low` "Someone bid first. Bid again at the new price."; `leader` "This team already has the highest bid."; `purse` "That is more than this team can spend and still fill its squad."; `squad` "This team's squad is full."; `room` "Bids are being taken in the room. Raise your paddle."; `moved` "Something changed just before that. Check what is on the block and try again."; `busy` "Finish with the player on the block first."; `none` "There is nothing to do that with yet."; anything unknown or a network failure "Couldn't reach TapTurf. Check your connection and try again."
- **Who can use it**: see each screen.
- **API routes**: see each screen.
- **Kept on the device**: nothing for the rules themselves.
- **Notes for the app**:
  - Port `lib/auction/rules.ts` as is. It is pure and is tested against `lib/auction/rules.cases.json`, the same cases the database check runs.
  - Next valid bid: the player's base price when there is no bid yet, else highest bid plus the step for that amount (`stepAt`: the first tier whose `upTo` the amount is under, else the last tier). Quick choices are that amount and two raises above it (`bidChoices`).
  - A team's numbers (`teamMoney`): `left = purse - spent`; `slots = maxSquad - squad`; `needed = minSquad - squad`; `keep = max(0, minSquad - squad - 1) * basePrice`; `maxBid = 0` with a full squad, else `left - keep`. Pre-selected players count as squad and spent.
  - `bidCheck` order: not live or no lot `closed`; paused `paused`; auto-sell clock run out `closed`; same team already leads `leader`; under the next bid `low`; no slots `squad`; over `left - keep` `purse`.
  - A team's leading bid on the open lot counts as money spent and a place taken for every other check (purse edits, pre-selecting, max squad, removing the team): `keepRoom` in `rules.ts`.
  - Settings must hold together (`settingsWhy`): purse 1 or more, base price from 1 to the purse, min squad 1 to 40 and max not under min, both clocks 5 to 300, steps rising with the last one open ended, and `minSquad * basePrice` not over the purse (`purse_small`).
  - Defaults (`defaultSettings`): purse 100,000, squads 8 to 12, base price 2,000, steps 500 up to 10,000 then 1,000 up to 30,000 then 2,000, clock 30 s, after each bid 15 s, mode room, autoSell off, autoNext off, unit points, registration open.
  - "Pre-selected" is the one word shown for a retained player (`PRESELECTED`); never show "kept" or "retained" to people. Counts keep them apart: "2 pre-selected · 5 sold" (`soldWords`).

### The front page `/auction`

- **What it does**: Explains the feature and leads to creating one. It is the only auction page meant for search (indexable, in the sitemap, with FAQ structured data). It also lists "Your auctions" for the device and the signed-in account, and shows two short clips from a real auction night.
- **Screens and tabs**: `/auction`, one long page (`components/auction/AuctionHome.tsx`), in this order:
  - Hero: label "TapTurf player auction", headline "Run your cricket tournament's player auction like the pros", a paragraph, buttons "Start an auction" (to `/auction/new`) and "How it works" (scrolls to `#how-it-works`), the line "Free. No app to install. Works for a hall with a projector, or with every owner on their phone.", a link "See auctions on TapTurf" (to `/auctions`), and a drawn preview of the big screen with made-up names (not live data).
  - "Your auctions" (only when there is at least one; see its own feature below).
  - Clips (`AuctionNight.tsx`, words in `AUCTION_NIGHT` of `lib/auction/home.ts`): eyebrow "From a real auction", a title naming the league, one line, and two 9:16 clips side by side with captions "The hall, as the next player comes up" (19 s) and "The big screen, as the bids come in" (9 s). Each is a still with a play button; nothing of the video loads before the tap (`preload="none"`), never autoplay, the browser's own controls, and starting one stops the other. Files: `/auction/clips/yuva-hall.mp4|.webp`, `/auction/clips/yuva-big-screen.mp4|.webp`.
  - Features, "Everything auction night needs", six cards: "The auctioneer's desk", "Owners bid from their phones", "A big screen for the hall", "Purses and squads, checked", "Players, your way", "Squads, reports and posters".
  - "How it works", three steps: "Set it up", "Share the links", "Run it live", then a "Start an auction" button.
  - "An IPL-style auction for your own cricket league" (`AUCTION_LEAGUE`), with links to `/tournament/new`, `/tools/cricket-live-scorer`, `/tools/cricket-tournament-scorer`.
  - "Questions organisers ask": the twelve questions of `AUCTION_FAQ` (Is it free?, Is real money involved?, Is there an app to install?, IPL-style for box cricket or a turf league?, How many teams and players?, Do owners need an account?, Can we run it in a hall with paddles?, Can players register themselves?, Can a team keep players before the auction?, Can a team's owner also play?, What do we get at the end?, What happens after the auction?).
  - Closing block: "Give your teams an auction they'll talk about all season", "Start an auction", and "Then run the tournament itself on TapTurf".
- **States and empty states**: the page is fully server rendered. "Your auctions" is drawn only after the page is up and only when there are rows; otherwise nothing shows in its place.
- **Who can use it**: public.
- **API routes**: `GET /api/auction/mine` and `GET /api/auction/<code>` for "Your auctions" (see that feature).
- **Kept on the device**: reads `tapturf_auctions_v1` (see "Your auctions").
- **Notes for the app**: Title "Cricket Player Auction App: Free Online Live Auction", description and FAQ are in `lib/auction/home.ts`; the FAQ answer to "Is it free?" says every account can start 2 auctions a month and more may cost a reasonable amount. The FAQ numbers come from `MAX_TEAMS`, `MAX_PLAYERS`, `MAX_SQUAD`. The "Is there an app to install?" answer currently says no; the app team should raise that wording with the site owner (the head and FAQ text are his to approve).

### Creating an auction `/auction/new`

- **What it does**: A signed-in person fills one form and creates the auction; the device makes the organiser secret, the server mints the code, and the person lands on the desk. The create form holds: name, optional auction day and start time (India time), teams (name, colour, optional owner name), purse and unit, squad minimum and maximum, base price, how bids arrive, and under "More settings" the bid steps, both clocks, auto-sell, next player, registration open or closed, and the tournament it is for. Not on the create form, added on the desk afterwards: players (by hand, from a sheet, by registration link), pre-selected players, each team's own purse, short code and logo, the owner's TapTurf tag, "The owner also plays", the auction's logo, and Public or Private (a new auction is public).
- **Screens and tabs**: `/auction/new` (`components/auction/AuctionCreate.tsx`, form model in `lib/auction/draft.ts`). Breadcrumb "Player auction > New", heading "Start a player auction". Controls in order:
  - Quota line or card (signed in only; see the allowance feature).
  - A banner when opened with `?tournament=<code>`: "This auction is for <tournament name>. You can change that under More settings."
  - "Auction name" (placeholder "Sunday League player auction", 60 characters).
  - "Auction day" date field and "Start time (optional)" time field; helper "Optional. Players and team owners see it on the auction's pages. Times are India time."; once picked "People see Auction day: Sun 13 Dec, 6:30 pm. Times are India time."; a past day shows "That day has passed."; "Clear the day".
  - "Teams": starts with 4 rows (`START_TEAMS`); each row has a colour swatch that opens 16 colour choices (`TEAM_COLORS`), a name (placeholders Titans, Strikers, Royals, Kings ...), "Owner's name (optional)" and a remove button; add a team up to 16, never under 2.
  - Purse amount with quick picks 50,000, 1 L, 5 L, 10 L, 1 Cr (`PURSE_CHIPS`) and "Points" or "Rupees"; the line "This is play money for the auction, to keep the bidding fair: nothing is paid on TapTurf."
  - "Players in each squad": Minimum and Maximum steppers (1 to 40); "Every team has to reach the minimum, and can't go past the maximum."
  - "Base price".
  - "How bids arrive": "In the room" ("Paddles or raised hands. Your desk records each bid.") or "From owners' phones" ("Each owner gets their own link and bids from their phone. Your desk can still record bids.").
  - "More settings" fold (summary line like "Bids go up from 500 pts · 30 s clock · registration open"): "Bid steps" rows ("Bids up to" X go up by Y, "Above that" / "Every bid"), "Use the suggested steps" (`stepsFor(base)`: three tiers from a quarter of the base price); "The clock" with "When a player comes up" and "After each bid" (5 to 300 s); switch "The clock closes each player by itself" (default follows the mode: on for phones, off in the room); "Next player": "I choose", "By itself, in order", "By itself, at random"; switch "Player registration link open"; a tournament select (None, or one of the organiser's own tournaments; "The auction's pages link to the tournament.").
  - Button "Create the auction" (or "Sign in to create" when signed out; "Creating" while sending). Under it: "Next you'll add your players and get the links for the big screen and each team owner." and the note "Your auction will be public on TapTurf's Auctions page, with your name as its organiser if your profile is public. To keep it to people with the link, pick Private on its Share tab." (`LISTED_COPY.createNote`).
  - On success the browser stores the secret and goes to `/auction/<code>/manage`.
- **States and empty states**:
  - Auctions not available on the server (`GET /api/auction` says `ready: false`): "Coming soon", "Auctions are not ready here yet", "The database part goes live with the next update. Come back after that and you can set up your auction in a few minutes." No form.
  - Signed out: the form is shown; the button reads "Sign in to create" with "Starting an auction needs a sign-in, so it is kept with your account. What you filled in stays here while you sign in." The form is kept in the tab and restored after `/login?next=/auction/new[?tournament=<code>]`; back from sign-in: "You're signed in. Check it over, then create."
  - None left this month: the form is replaced by the allowance card (below).
  - Form problems, said under the button: "Give it a name.", "Every team needs a name, and no two the same.", "Give each team a purse of at least 1.", "The base price must be at least 1 and no more than the purse.", "Check the squad sizes: the maximum can't be under the minimum.", "The clock takes 5 to 300 seconds.", "The purse is too small to fill the minimum squad at the base price.", "Check the bid steps: each limit above the last.", "Check the auction day: pick the date again."
  - Server refusals: `login` (sign in again, form kept), `limit` "That's the limit for now. Try again later.", `month` (the allowance card), `week` (only before the monthly database file: "You've started 2 auctions in the last 7 days, the most one account can. You can start the next one from <day, time>. ..."), `unavailable`.
- **Who can use it**: signed in only. The server refuses a request with no bearer token (401 `login`) before counting it, then verifies the token. The auction is kept with that account.
- **API routes**:

| Route | What it does | Request | Response | Auth, errors, caching |
|---|---|---|---|---|
| `GET /api/auction` | Whether auctions can be made here | none | `{ ready: boolean }` | Public. CDN `s-maxage` 300 when ready, 60 when not. Asked once per page. |
| `POST /api/auction` | Create an auction | JSON `{ secret (64 hex made on the device), name, settings, teams: [{ name, short: null, color "#rrggbb", owner or null, purse: null }] }`, body at most 30,000 bytes. `settings` is the full `Settings` object: `purse, minSquad, maxSquad, basePrice, steps:[{upTo,by}], timer, bidTimer, mode, autoSell, autoNext, unit, registration, tournament, at` | `{ code, rev: 1 }` | Bearer token. `login` 401; `limit` 429 (10 creates per network per 10 minutes on the instance; database: 5 an hour and 20 a day per network); `busy` 409 (site-wide 60 an hour); `month` 429 with `next` (server ms when the next month begins) and `limit`; `week` 429 with `next` (old rule); `bad` 400 with `field` (`secret`, `name`, `teams`, `team_names`, `team_name`, `color`, `owner`, `purse`, `basePrice`, `squad`, `timer`, `steps`, `mode`, `unit`, `tournament`, `at`, `purse_small`, `size`, `body`); `unavailable` 503. Never cached. |

- **Kept on the device**: `sessionStorage` `tapturf_auction_draft_v1` = `{ v: 1, at, form }`, the form only, for 30 minutes across the sign-in (`DRAFT_FOR_MS`), removed once read. `localStorage` `tapturf_auctions_v1` gains `desk[code] = { secret, name, at }` after a successful create.
- **Notes for the app**:
  - The secret is 32 random bytes as 64 lowercase hex (`newSecret` in `lib/auction/store.ts`). Lose it and the device cannot run the desk; the same account can claim the desk again (see the desk feature). The app needs secure storage for it.
  - `at` is `null`, `"YYYY-MM-DD"` or `"YYYY-MM-DDTHH:MM"` on India's clock, years 2020 to 2100 (`lib/auction/when.ts`). It is a label only: nothing starts, stops or reminds by it.
  - Teams sent at create have no short code and no own purse (`formTeams`).
  - Deep links: `/auction/new`, `/auction/new?tournament=<12 char tournament code>` (from a tournament's Manage row "Player auction").
  - Deliberately not on the website's create form: players, logos, tags, a Public or Private choice.

### The 2 auctions a month allowance

- **What it does**: Every account can start 2 auctions in one calendar month of India time (`AUCTIONS_A_MONTH` in `lib/auction/quota.ts`). An auction counts when it is set up, and one taken down still counts. The site owner's own accounts are not counted. More is arranged by email: the page says "Need more? Email us. We may ask a reasonable amount for them, for example ₹1,000 for 5 auctions." and "The limit is there to prevent misuse and spam." No payment is taken on TapTurf; the site owner then sets the account's own monthly number (0 to 500, with an optional last day) in the admin.
- **Screens and tabs**: on `/auction/new` (`components/auction/QuotaNote.tsx`):
  - Some left: one quiet line over the form, "You have 1 of 2 left this month." followed by the "Need more?" sentence and the contact address as a mailto link.
  - None left: a card instead of the form: title "That's this month's auctions"; "You've started your 2 auctions for this month. You can start the next from 1 January."; the "Need more?" sentence; the "why" sentence; button "Email us for more"; and "Or write to <contact address> from any email app."
  - A limit of 0 reads "This account can't start auctions right now. Email us and we'll look into it."
  - The Start confirmation on the desk also says what is left (see the Live tab).
- **States and empty states**: signed out, not counted (`own`), quota unreadable, or the database file not applied: nothing is shown about a number. A create refused with `month` shows the same card built from the answer's `next` and `limit`.
- **Who can use it**: signed in. The database enforces it inside the create call.
- **API routes**: `GET /api/auction/quota` with a bearer token answers `{ quota: { used, limit, next } }` (`next` = server ms when the next month begins in India), or `{ quota: { own: true } }`, or `{ quota: null }` (not readable, or no monthly limit in the database yet). `login` 401, `unavailable` 503. Private headers, never cached.
- **Kept on the device**: nothing.
- **Notes for the app**: The "Email us for more" button opens `mailto:` to `CONTACT_EMAIL` with subject "More auctions on TapTurf" and a body that names the account's public username when it has one (`moreMailto`). The example price is written once, `MORE_EXAMPLE = { rupees: 1000, auctions: 5 }`, always as an example with "may", never a price list. `nextMonthDay` formats "1 January" in `Asia/Kolkata`. The limit is shown only on the create page and the Start sheet, not on `/auction` or the Me tab. Depends on `20261231_auction_monthly.sql`; before it the old rule (2 in any 7 days, answer `week`) applies. The terms page has a "Player auctions" section (`/terms#auctions`) and the privacy page says the rule under `#player-auctions`.

### Auction states, and the pause after an hour idle

- **What it does**: An auction's `status` is `setup`, `live`, `done` or `removed`, plus a `paused` flag while live. Setup: everything can be edited, nobody is on the block. Start makes it live. Live: a lot is open or the room is between players; Pause freezes the clock (a lot keeps what its clock had left, `lot.leftMs`), Resume carries on. Finish makes it `done` and every screen shows results; "Open it again" returns it to live. "Take it down" makes it `removed` for everyone and cannot be undone from the site. A live auction that is not paused and has had no change of any kind for 60 minutes is paused by the database by itself (a job every 10 minutes, 200 auctions a run); nothing is ended or lost and Resume carries on. An auction the organiser paused, one in setup, done or removed is never touched.
- **Screens and tabs**: status words used in headers (`statusWord` in `components/auction/ui.tsx`): "Starting soon" (setup), "Bidding open" (live with a lot), "Next player soon" (live, no lot), "Paused", "Auction complete", "Taken down". Desk pill: "Setup", "Live", "Paused", "Finished". Me tab: "Not started", "Live", "Live, paused", "Finished". Browse card pill: "Live", "Paused", "Not started", "Finished".
- **States and empty states**:
  - Removed, on any auction page loaded fresh: "This auction has been taken down" / "Its organiser removed it, so there is nothing to show here any more." Page title "Auction taken down".
  - Unknown or malformed code: the site's not-found page (title "Auction not found").
  - Could not be read: "The auction will be back in a moment" / "We could not load it just now. Pull down to refresh, or try again in a minute."
  - An open page whose poll gets a 404 marks the auction removed in place.
  - Desk paused line (`components/auction/desk/live/parts.tsx`): "Paused. Bids wait until you resume."; after the idle pause "Paused after an hour with no activity. Resume when ready." (`IDLE_PAUSED_LINE`, shown when the pause came an hour or more after the newest feed item); after an undo put a lot back "Back on the block, paused. Resume when ready."
- **Who can use it**: only the organiser changes state (ops `start`, `pause`, `resume`, `finish`, `again`, `remove` on `PATCH /api/auction/<code>`). The idle pause is the database's own job, recorded on the trail as a pause by `timer`.
- **API routes**: `PATCH /api/auction/<code>` (see the desk). Start needs at least 2 teams and 1 player still to come.
- **Kept on the device**: nothing.
- **Notes for the app**:
  - What open pages do when the auction goes quiet (`lib/auction/quiet.ts`, `paceOf`): pace `live` (live, not paused, changed in the last 10 minutes or a clock still counting) polls every 12 s with the live channel joined and every 3 s without; `quiet` (setup, paused, done, or live with no change for 10 minutes) 60 s joined and 10 s without; `asleep` (no change for an hour) 5 minutes joined and 1 minute without. The pace is looked at again every 30 s. Any change wakes the page at once (a channel note, the answer to the page's own action, or returning to the foreground).
  - A page in the background for 2 minutes (`AWAY_AFTER_MS`) leaves the live channel unless the auction is at the `live` pace; it joins again and reads when it is back. Nothing is polled while hidden.
  - Never slow the `live` pace. `ASLEEP_AFTER_MS` equals the database's 60 minutes.
  - Depends on `20270102_auction_idle.sql` for the auto-pause; the page pacing needs no database file.
  - The auction day line "Auction day: Sun 13 Dec, 6:30 pm" (also "Today, 6:30 pm", "Tomorrow", "12 noon"; the year is added when it is not this year) shows on the watch page, registration form, owner's room, big screen and desk only while status is `setup` (`atLine`). A day that has passed is hidden from followers and kept on the desk.

### The organiser's desk: access and shell `/auction/<code>/manage`

- **What it does**: The desk is where the organiser runs everything. It works on the device that holds the secret. On another device, the account the auction is kept with can make that device able to run it. The desk has five tabs and a "Before you start" card while in setup.
- **Screens and tabs**: `/auction/<code>/manage` (`components/auction/desk/Desk.tsx`). Light theme except the Live tab, which is the dark stage.
  - Header: "Organiser's desk", the auction's logo and name, the status pill, "Updates" with the connection dot, the auction day (kept even when past), and links "Watch page" and "Big screen" (new tab).
  - Tabs: Live, Players (with an "N waiting" badge), Teams, Settings, Share. Default tab is Players in setup and Live otherwise. The tab is kept in the address as `?tab=<name>`; links inside tabs of the form `?tab=<name>` switch in place; left and right arrows move along the tab row.
  - "Before you start" card (setup only), rows that jump to a tab: "N teams" ("Names, purses, colours and logos are on Teams." or "An auction needs 2 or more."), "N players on the list" or "No players on the list yet" ("It needs 1 or more to start."), "N registrations waiting" ("They join the list only after your yes."), "Say when the auction is" ("Optional. Players and team owners see the day on the auction's pages.") or the day with "That day has passed. Change it or clear it on Settings.", "Send each owner their link" ("Every team has its own, on Teams."), "Put up the big screen" ("Open it on the laptop at the projector or TV."). Then "Starting opens the room on every screen. It doesn't put anyone on the block yet: you bring up the first player from the Live tab." and the button "Start the auction" (disabled with "Add at least 2 teams to start." or "Add at least 1 player to start.").
  - One message line (toast) for results and errors: 4 s for ok, 7 s for an error.
- **States and empty states**:
  - Before the device's storage is read: two skeleton blocks.
  - No secret on this device: "This auction is run from another device" / "An auction is run from the phone or computer that set it up, or from the account it is kept with." Signed in: "You're signed in. If this auction is kept with your account, you can run it from here too." and the button "Run this auction on this device". Signed out: "If you set it up, sign in with that account to run it from here." and "Sign in" (to `/login?next=/auction/<code>/manage`). Always a "Watch the auction" link.
  - Secret refused (`forbidden`): "This device can no longer run this auction" / "What let this device run the auction has stopped working. ..." with the same options.
  - Claim refused with `other`: "This auction is kept with another account. Sign in with the account that set it up to run it here."
  - Organiser-only data could not be read: "Couldn't load the owners' links and registrations." with "Try again".
  - Removed: "This auction has been taken down" / "Its links no longer show it to anyone." and a link "Your auctions" (to `/auction`).
- **Who can use it**: the holder of the secret. The server checks the secret on every call (the database keeps only its sha256). Claiming needs a verified sign-in on the account the auction is kept with.
- **API routes**:

| Route | What it does | Request | Response | Auth, errors, caching |
|---|---|---|---|---|
| `POST /api/auction/<code>/manage` | What only the organiser reads | `{ secret }` (body at most 1,000 bytes) | `{ manage: { view (the public Auction), tokens: { "<team id>": "<32 hex>" }, usernames: { "<player id>": "<username>" }, owners: { "<team id>": "<username>" } (owner tags as stored), ownerPlays: [team ids], pending: [{ id, name, role, set, base, stats, photo, status: "pending" or "rejected", at }], writes, listed: { listed, chosen } or null } }` | Secret. `bad` 400, `forbidden` 403, `gone` 410, `slow` 429 (600 a minute per network), `unavailable` 503. Never cached. A POST so the secret is never in an address. |
| `PATCH /api/auction/<code>` | One change from the desk | `{ secret, op, ...fields }`, body at most 140,000 bytes. Ops are listed in the tabs below. | `{ ok: true, rev, view, manage }` (the fresh organiser read comes back with every success) | Secret. A refusal the desk can act on comes as `{ error, rev, view }` with the auction as it now stands; `forbidden`, `gone`, `unavailable`, `bad` come without a view. `bad` carries `field`. `slow` 429. Never cached. |
| `POST /api/auction/<code>/claim` | Let this device's new secret run the desk | `{ secret }` (a new 64 hex made on this device) with a bearer token | `{ ok: true }` | `login` 401, `other` 403 (kept with another account), `gone` 410, `bad` 400, `unavailable` 503. |

- **Kept on the device**: `localStorage` `tapturf_auctions_v1` = `{ v: 1, desk: { [code]: { secret, name, at } }, owner: { [code]: { token, at } } }`, newest 30 of each (`STORE_MAX`). Unsaved Settings drafts live in page memory only.
- **Notes for the app**: The desk re-reads `manage` once on open, whenever the tab returns to the foreground, and every 20 s (`MANAGE_EVERY_MS`) while registration is open and the auction is not finished, because registrations arrive without a rev change. After every successful op apply `view` and `manage` from the answer. On `forbidden` drop to the no-access screen. A refusal can still carry a newer `rev` (the clock closed a lot inside the call): always apply the returned `view`.

### The desk's Live tab: the auctioneer

- **What it does**: Start the auction (after a confirmation), bring a player up (from the list, the next in order, or a random draw, optionally within one set), record bids for teams, run the clock (pause, resume, add 10 or 30 seconds), call Sold or Unsold, undo the last step, put unsold players back for another go, finish, and open again. With `online` mode the desk updates by itself as owners bid; with auto-sell and auto-next the clock closes lots and brings the next player up.
- **Screens and tabs**: `components/auction/desk/LiveDesk.tsx` and `desk/live/*`. Wide screen: player and clock on the left, controls in the middle, every purse on the right. Phone: one column, most used controls first.
  - Status bar: connection dot, status word, "N pre-selected · N sold · N unsold · N to come", "Owners bid from phones" or "Bids at the desk", buttons "Sound off/on", "History", "Big screen".
  - Setup: "Before the first player", "The auction has not started yet", "N teams and N players are on the list.", what is missing ("It needs at least 2 teams and a player to sell.", "It needs one more team: an auction takes at least 2.", "It needs at least one player to sell."), the "Start the auction" button and links to Players and Teams.
  - Start confirmation sheet (`StartConfirm.tsx`, words in `lib/auction/startConfirm.ts`): "Start the auction now?", "6 teams and 42 players are on the list.", "Starting opens the room on every screen: team owners, players and the hall all see it go live.", three points ("Start only when you are ready to run it. Until then you can keep changing teams, players and settings.", "Stay with it once it is live. An auction with no activity for an hour pauses by itself, and you can resume it.", "Taking a break? Use Pause. Done for the night? Use Finish."), the allowance line when readable ("This is one of your 2 auctions this month. You can set up 1 more." or "This is the last of your 2 auctions this month. You can set up the next from 1 January."), then "Yes, start the auction" and "Not yet". Escape, a tap outside, the cross and "Not yet" leave it in setup. With a team or a player missing the tap says what is missing and opens no sheet. After a start: "The auction is live. Put the first player on the block."
  - With a player on the block: the stage (photo, "On the block · Lot N · <set>", name, role, stats, "Base price" or "Highest bid", clock ring, "Leading <team> · N bids" or "Waiting for the first bid.", "Next bid from X · Base Y" or "Bidding opens at X"); clock controls "Pause" / "Resume", "+10 s", "+30 s"; "Bids on this player" (last 5); the bid pad: "Amount to record" with three quick amounts ("Next bid", "One raise", "Two raises") and "Other amount" (typed; must be at least the next valid bid), then one button per team showing "Bid <amount>", "Leading", "Paused", "Squad full", "Can't afford", "Time is up", "Amount too low" or "Set an amount", with "Max <amount>"; hint "Tap a team to record <amount> for it."; the hammer row: "Sold to <team> for <amount>" (or "Needs a highest bid"), "Unsold · No bids" (or "Has a bid"), and Undo.
  - Sold and Unsold take two taps: the first arms the button for about 3.2 s (`ARM_MS`) and it reads "Confirm: sold to <team> for <amount>" or "Confirm unsold: tap again"; the second tap counts only 350 ms after the first (`ARM_READY_MS`), so a double tap never confirms.
  - Between players ("Who's next"): "Bring up next" (or "Bring up next in <set>"), "Random draw", a search "Find a player", set chips ("All sets"), the list of players to come with "Bring up" (first 100 shown, "Show all N players"), "Unsold players (N)" with "Bring up again" and "Put all unsold back on the list", the line "Done for the day? Finishing shows everyone the results. You can open it again." and the two-tap "Finish the auction" / "Confirm: finish the auction". When nobody is left: "No players left to come." with "N unsold players can come back for another go, or you can finish the auction." or "Every player has been through. You can finish the auction." A helper line says what the clock is doing, for example "Nothing is counting down. Bring a player up; after each hammer the next in the list comes up by itself."
  - Undo button says exactly what it reverses: "Undo last bid", "Take <player> off the block", "Undo: <player> sold to <team>" (two taps, "Confirm: undo <player>'s sale to <team>"), "Undo: <player> unsold", or "Nothing to undo". Undoing a sale or an unsold call puts the lot back on the block, paused.
  - Finished: "That's a wrap", "The auction is finished", "N sold · X spent · N unsold · N never came up", the button "Open it again", then the full results with the organiser's "Take these teams into a tournament" block.
  - History sheet: "Everything that happened, newest first. Times are India time.", each event with who made it ("Desk", "Owner's phone", "Clock"), reversed events struck through, 150 at a time.
  - Keyboard shortcuts, wide screens only (1024 px and up): Space pause or resume, 1 to 9 bid for that team, S sold, U unsold, Z undo, N random draw, + ten more seconds. Not needed on a phone.
- **States and empty states**: refusals are said in the line over the bid buttons when a player is up, else in the desk's message line. Examples: "Sold needs a highest bid. With no bid, the player goes unsold.", "There is a bid on this player. Sell, or undo the bid first.", "That player is no longer waiting. The list is up to date now.", "Someone is on the block already. Finish with them first.", "No players left to come. Put unsold players back on the list, or finish.", "There are no unsold players to put back.", "Something changed just before that tap, so nothing was undone. Check what the button says now.", "That was already done. The desk is up to date now.", "There is no clock to add time to.", "Finish with the player on the block first." After a player comes up or goes down the buttons wait 600 ms so a tap aimed at the old layout is not taken.
- **Who can use it**: the organiser (secret).
- **API routes**: `PATCH /api/auction/<code>` with these ops:
  - `{ op: "start" }`, `{ op: "pause" }`, `{ op: "resume" }`, `{ op: "finish" }`, `{ op: "again" }` (open a finished auction again), `{ op: "back" }` (all unsold players back on the list).
  - `{ op: "open", player }` bring a player up; `{ op: "draw", set?: string|null }` random draw.
  - `{ op: "bid", player, team, amount }` record a bid for a team.
  - `{ op: "sold", player }`, `{ op: "unsold", player }`.
  - `{ op: "extend", seconds }` (1 to 300; the buttons send 10 and 30).
  - `{ op: "undo", expect?: <event id> }`: `expect` is the feed event the button named (the lot's newest bid, its opening, or `last.id`). If something else is newest by then, nothing is reversed and the answer is `moved`.
  - `GET /api/auction/<code>/history` for the History sheet (see Results).
- **Kept on the device**: sound choice (see the big screen feature).
- **Notes for the app**: Build the undo label from the view exactly as `undoInfoOf` does (`components/auction/desk/live/controls.ts`). All button states come from `bidCheck` and `teamMoney` on the newest view at the server's clock. The desk can record a bid in either mode. The typed amount is forgotten whenever the lot's bid changes.

### The desk's Players tab: by hand, from a sheet, by registration, pre-selected

- **What it does**: Lists everyone on the auction's list with what became of them, and offers every way onto it: typed in one at a time, a whole CSV or Excel sheet at once, or the players' own registrations waiting for a yes. A player can be edited, given a photo, linked to a TapTurf profile, pre-selected for a team, released from a team, or removed.
- **Screens and tabs**: `components/auction/desk/PlayersTab.tsx` and `desk/players/*`.
  - List: search "Search by name", filters All, "To come", Sold, Unsold, set chips ("No set"), columns Player, Set, Base price, Status (wide screens), 60 rows at a time with "Show more". A row opens the player's menu.
  - Waiting banner: "A player signed up on the registration link." / "Players who signed up on the registration link." "Say yes or turn them away."
  - Add a player sheet ("Add a player" / "Edit player"): name, role (Batter, Bowler, All-rounder, Wicketkeeper or "Not set"), "Set or category (optional)" (for example "Marquee, Set A"; existing sets offered as chips), "Base price" ("Leave it empty for the auction's base price: X."; "The base price can't change once a player is on the block or sold."), "Numbers (optional)" Matches, Runs, Wickets, "A short note (optional)", "Photo (optional)" ("It is cropped square and made small before it is sent."), "Link a TapTurf player (optional)" (search "Search by name or @username", for signed-in organisers; "Picking one fills in the name if it is empty. Only people who let others find them show up."). Buttons "Add player", "Add and add another", "Save".
  - Import sheet ("Import a sheet", "Add many players at once from a CSV or Excel file."): "Choose a file" (CSV or .xlsx, up to 5 MB), or "Paste rows copied from a spreadsheet" and "Read these rows"; sample downloads in CSV and Excel (`tapturf-auction-players.xlsx`); "Columns it understands: Name, Role, Base price, Set, Matches, Runs, Wickets, Note, Photo Link. Only the name is needed, and the headings can be in any order."; a preview of the first 8 players, "N players will be added", skipped rows listed, then "Add N players" (all or nothing) or "Another sheet".
  - Photo links in a sheet (18 Dec 2026, on the working branch, NOT DEPLOYED): the sample sheets' last heading is "Photo Link (Optional)" (both cells under it empty), and the screen says "Photo Link (Optional): a web link to the player's picture (https://...), as a sign-up form gives for an uploaded photo. Each picture is fetched once after the players are added and kept as their photo." The reader takes that heading and its everyday forms (Photo, Photo URL, Player Photo, Picture, Image link, Profile Pic, "Upload your photo"), and "(Optional)" after any heading. A cell is taken when it is an https web link to a public site (http is read as https, "www." too, a Google Drive share link is asked for the file); anything else is "N photo link(s) can't be used: This player is added without a photo, since the cell is not a web link (https://...): Name (row N)." and never costs the player their row. The preview marks each player who has a link with "Photo" and says "5 have a photo link: the photos are fetched right after the players are added." After "Add N players" the sheet becomes "Players' photos": "Adding photos: 3 of 5" with a bar, "The players are on the list already. Keep this open until their photos are in.", and "Stop adding photos". Each photo is one `POST /api/auction/<code>/photo-link { secret, id, url }` (three at a time; the server fetches the picture, cuts it square, makes it 256 px JPEG and keeps it as that player's photo; 15 MB at most, JPEG, PNG or WebP). All fine: the sheet closes and the desk says "7 players added from the sheet. 5 photos added." Otherwise it stays: "3 of 5 photos added", a list "Asha Rao: the photo link did not open." / "the link is not a JPEG, PNG or WebP picture." / "the photo is too big (15 MB at most)." / "the photo link is not a web link we can open." / "the photo could not be saved.", and "Done".
  - Registrations sheet ("N waiting for approval" / "Nobody is waiting"; "Players who signed up on the registration link. Approved players join the list at the base price, and you can edit them after."): each with photo, details, "Approve" and "Turn away", plus "Approve all N".
  - Player menu: "Edit details" ("Everything but the base price" once on the block or sold), "Add a photo" / "Change photo", "Remove photo", "Pre-select for a team" ("An icon player, a captain: straight into that squad, never on the block"), "Release from <team>" ("Back on the list, money back in the purse"), "Remove from the list" (confirm: "They are taken off the list. You can add them again later." with "Remove" / "Keep on the list").
  - Pre-select sheet from the menu (`RetainSheet.tsx`): pick the team and "Price off the purse" (0 allowed); a full squad cannot be picked and the price cannot exceed what `keepRoom` allows.
- **States and empty states**: "No players yet" with "Fill the list any way you like. You can mix all three." and three cards ("Type them in", "Import a sheet", "Let players sign up"); after it is over "Nobody was put on this auction's list." and "The auction is over, so nobody new can be added to the list."; search with no hits "Nobody matches that" / "Try another name, or show everyone again." with "Show all players". Refusals: "The list is full: 500 players at most.", "A row in the sheet was refused, so nothing was added. Check the sheet and try again.", "That would take the list past 500 players, so nothing was added.", "That sheet is empty.", "Old .xls files can't be read here. Save the sheet as .xlsx or CSV and choose that.", "That file is too big to read here. ...", "<name> can't be removed now. They may already be with a team.", "They are on the block now, so they can't be pre-selected or removed until the hammer falls."
- **Who can use it**: the organiser (secret). The profile search needs the organiser to be signed in.
- **API routes**: `PATCH /api/auction/<code>` ops:
  - `{ op: "player_add", name, role, set, base, stats: { matches?, runs?, wickets?, note? }, username }` (`role` one of `bat`, `bowl`, `all`, `wk` or null; `base` null for the auction's base price; `username` `^[a-z0-9_]{3,20}$` or null).
  - `{ op: "players_add", players: [PlayerInput] }` (1 to 400).
  - `{ op: "player_edit", id, ...PlayerInput }`, `{ op: "player_remove", id }`.
  - `{ op: "approve", ids: [..] }`, `{ op: "reject", ids: [..] }` (1 to 500 ids).
  - `{ op: "retain", id, team, price }` (pre-select; price 0 or more), `{ op: "release", id }`.
  - `{ op: "photo", kind: "p", id, mime, data }` (base64), `{ op: "photo_clear", kind: "p", id }`.
  - A waiting registration's photo: `POST /api/auction/<code>/img/p<id>` with `{ secret }` (see Images).
  - The profile search is the site's player search (`searchPlayers` in `lib/account/client`), outside this section.
- **Kept on the device**: nothing.
- **Notes for the app**: Sheet reading is done on the device (`lib/auction/sheet.ts`, `lib/auction/xlsx.ts`; the website reads .xlsx with no library using the browser's DecompressionStream, so the app needs its own reader or CSV only). Headings are matched loosely ("Player Name", "Base Price", "Category"); with no headings the columns are Name, Role, Base price, Set. The username the organiser links is never in the public view; only the organiser's read has it (`manage.usernames`).

### The desk's Teams tab: owner links, owner tags, "owner also plays", logos, pre-selected players

- **What it does**: Shows every team with its money and squad and, only here, each owner's secret bidding link. A team is added, edited (its own purse, short code, colour, owner name), removed, or given a logo. The organiser can tag the owner's TapTurf profile, tick "The owner also plays", add pre-selected players to the team, and make a new link if the old one leaked.
- **Screens and tabs**: `components/auction/desk/TeamsTab.tsx`. Header "Teams N of 16" with "Whoever has a team's link can bid for that team, so send each link only to that team's owner." Each team card: mark and name, "Owner: <name>" or "No owner named yet" (with @username when tagged), Edit, squad count and money, "Pre-selected players" ("An icon player, a captain, anyone this team already has. They skip the bidding and everyone sees them in the squad from the start."; each with role and "<amount> off the purse" or "Nothing off the purse" and a release button; "Add a pre-selected player" or "Squad is full"), the "<owner>'s bidding link" with "Copy link", "Share" (where the device can), "QR code" ("Only for <owner>: whoever scans it can bid for this team."), "Make a new link", and "Add a logo" / "Change logo" / "Remove logo".
  - Team sheet ("Add a team" / "Edit <team>"): name (placeholder "Nashik Titans"), "Short code" (up to 4 letters or digits), colour radio group (16 named colours; "Faded colours are already another team's."), "Owner's name (optional)" ("Who bids for this team"), "Tag the owner's TapTurf profile" (hint: "Their profile is linked from this team on the auction's page, and the auction shows on their own home. Tagging them also lets them bid for this team from their own TapTurf account, signed in, without the link. Only people who let others find them show up."), checkbox "The owner also plays" (needs an owner name: "Type the owner's name first."; explanation: "The owner is listed first in the team's squad, here and on its tournament's page, and is in the team's list of names for scoring. It does not count in the squad's size or its money."), "Purse" ("New teams start with the purse in Settings, X. Change it here for this team only." or "Spent so far: X."). Buttons "Add team" / "Save team".
  - Pre-select sheet from a team card (`PreselectSheet.tsx`): "Pre-selected player for <team>", a name (or pick one "On the list:"; "New names are added to the players list for you."), "Role (optional)", the price off the purse (0 by default), "Pre-select" and "Save and add another".
  - Confirm sheets: "Remove <team>?" ("The team comes off every screen and its owner's link stops working at once."), "Make a new link for <team>?" ("The old link stops working at once. Whoever is using it can't bid for <team> until you send them the new one." "Do this if the link reached someone it shouldn't have.").
- **States and empty states**: "Getting the link..." until the organiser read arrives. "An auction needs at least 2 teams. Add another team first, then remove this one." "That's 16 teams, the most an auction can have." "Another team already has that name." "This team has already spent more than that (a leading bid on the player on the block counts), so its purse can't be that low." "The auction is finished. Open it again in Settings to add a team." Tag refusals: "@<username> can't be tagged right now: their profile isn't public."; one profile can own one team per auction (`taken`); "The owner's tag couldn't be saved right now. Open the team again in a moment."
- **Who can use it**: the organiser (secret).
- **API routes**: `PATCH /api/auction/<code>` ops:
  - `{ op: "team_add", name, short, color, owner, purse }` (purse null for the auction's purse), `{ op: "team_edit", id, name, short, color, owner, purse }` (purse required), `{ op: "team_remove", id }`.
  - `{ op: "team_token", id }` makes a new owner link (the old one stops at once).
  - `{ op: "team_tag", id, username }` (null clears). Sent after the team itself is saved, as its own call.
  - `{ op: "team_owner_plays", id, plays }`. Sent after the tag, as its own call.
  - `{ op: "photo", kind: "t", id, mime, data }`, `{ op: "photo_clear", kind: "t", id }` for a team's logo.
  - `{ op: "retain", ... }`, `{ op: "release", id }`, `{ op: "player_add", ... }` for pre-selected players (a new name is two calls: add, then retain).
- **Kept on the device**: nothing.
- **Notes for the app**: Owner link format: `https://<site>/auction/<code>/bid#t=<32 hex token>`; the token is `manage.tokens["<team id>"]`. Share text: "Your bidding link for <team> in <auction>". The token sits after `#` so it never reaches a server log. Owner tags need `20261222_auction_owner_tags.sql` and "owner also plays" needs `20261224_auction_owner_plays.sql`; without them the team still saves and the desk says the extra could not be saved. A removed team's tag and flag are cleared by the database. Not done on the website: the tag on posters and downloaded reports.

### The desk's Settings tab: rules, auction day, logo, finish, reopen, take down

- **What it does**: Edits the auction's name and every rule as one form saved whole, sets or clears the auction day, sets the auction's logo, links a tournament, and holds the three end actions: finish, open again, take down.
- **Screens and tabs**: `components/auction/desk/SettingsTab.tsx`.
  - A logo card above the form (`components/logo/LogoPicker.tsx`): "Add a logo" / "Change logo" / "Remove logo", "Any picture from your phone. It is made small before it is sent, and shown whole.", "Anyone who opens the auction sees it. Use a picture you have the right to use, and no person's photo without their say." Saved as soon as it is picked; usable on a finished auction.
  - Sections: "Name and money" (name; "Amounts are in" Points or Rupees with "Shown as 45,000 pts" / "Shown as ₹45,000"); "Auction day" (date, "Start time (optional)", "Pick the day first, then a time if you have one. Times are India time.", "Clear the day"); "Purse and base price" ("Each team's starting purse", checkbox "Set every team's purse to this", "Base price"); "Squad size" ("Fewest players", "Most players"); "Bid steps"; "The clock" ("When a player comes up", "After each bid", steps of 5 s, switch "The clock closes each player by itself"); "How bids arrive" ("In the room", "Owners bid from their phones"); "Next player" ("I choose", "By itself, in list order", "By itself, at random"); "Player registration" (switch "The registration link is open" / "closed", link "Get the registration link"); "Tournament" (select from the signed-in organiser's tournaments, "None").
  - Save bar: "No unsaved changes" / "You have unsaved changes" / the problem, and "Save settings". Results: "Settings saved." or "Settings saved. Every team's purse was set."
  - "When the auction is over": "Finish the auction" (confirm "Finish the auction?": "Bidding ends and every screen shows the results. Players not sold yet stay as they are." "If you finish too soon, you can open it again from here."); "Open it again" (when finished); "Take this auction down" ("Removes it for everyone. The watch page, the big screen, owners' links and registration all stop showing it."; confirm "Take this auction down?" ... "This can't be undone from here.").
- **States and empty states**: field problems: "Give the auction a name.", "Give each team a starting purse: a whole number, 1 or more.", "The base price is a whole number from 1 up to the purse.", "<team> has already spent more than that, so every purse can't be set to it.", "Squad sizes go from 1 to 40, and the maximum can't be less than the minimum.", "Each clock is 5 to 300 seconds.", "A team already has more players than that maximum (the team leading the player on the block counts them too).". Tournament select hints: "Sign in to pick from the tournaments you run.", "You have no live tournaments on TapTurf yet.", "Only tournaments kept with your account are listed." End actions: "The auction hasn't started yet, so there is nothing to finish.", "A player is on the block. Sell them or call them unsold on the Live tab first, then finish.", "The auction is finished. The results are showing.", "The auction is open again." Logo before its database file: "Logos aren't available yet."
- **Who can use it**: the organiser (secret).
- **API routes**: `PATCH /api/auction/<code>` ops `{ op: "settings", name, settings, purseAll?: true }`, `{ op: "link", tournament: <code>|null }`, `{ op: "finish" }`, `{ op: "again" }`, `{ op: "remove" }`. The logo uses `POST` and `DELETE /api/auction/<code>/logo` (see Images). The tournament list comes from the tournaments section's own "mine" read.
- **Kept on the device**: nothing in storage (drafts are in memory).
- **Notes for the app**: Settings are sent whole every time, including `tournament` and `at`. Changing the unit changes only how amounts are written. After `remove` the answer has no view; read the auction again and show the taken-down state.

### The desk's Share tab, and Public or Private

- **What it does**: Hands out the three public links (watch page, big screen, player registration), each with Copy, Share and a QR code, and lets the organiser choose whether the auction is Public (on TapTurf's Auctions page, with the organiser named when their profile is public) or Private (by link only). A new auction is public unless Private is picked.
- **Screens and tabs**: `components/auction/desk/ShareTab.tsx`, `ListedChoice.tsx`. Heading "Links to share", "Copy a link, send it from your phone, or show its QR code for people to scan."
  - "Who can find it": two buttons, Public and Private. Public line: "Anyone can find this auction on TapTurf's Auctions page and watch it. The page lists its name, when it was set up and last changed, its day, how many teams and players it has, and you as its organiser if your profile is public." Private line: "Only people you send the link to can see this auction. It is on no list." Saved notes: "Now public. It shows on the Auctions page within a minute." / "Now private. It leaves the Auctions page within a minute." While public, a note that the organiser's name and photo show while both the auction and their profile are public, with a link to the profile switch.
  - "Watch page" ("For everyone following along: the player on the block, every bid, every squad. No account needed."), share text "Follow the <name> auction live".
  - "Big screen" ("Open it on the laptop plugged into the projector or TV, then press Full screen."), share text "The big screen for the <name> auction".
  - "Player registration" ("Players sign in and put their own names in. They show only after you approve them on Players."), share text "Put your name in for the <name> auction"; status "Open now: players can put their names in." / "Closed now: the link takes no new names." / "Closed: the auction is finished.", links "Close it in Settings" / "Open it in Settings" and "N waiting for your yes".
  - A row to Teams: "Team owners' links" / "Each owner has their own link to follow and bid for their team. They are on Teams."
- **States and empty states**: the Public or Private choice is not drawn when `manage.listed` is null (not read, or the database file is not applied). "Couldn't save that. Check your connection and try again." "Couldn't copy the link. Show the QR code instead."
- **Who can use it**: the organiser (secret).
- **API routes**: `POST /api/auction/<code>/listed` with `{ secret, listed: boolean }` answers `{ listed: { listed, chosen: true } }`. `bad` 400, `forbidden` 403, `gone` 410, `slow` 429, `unavailable` 503 (also before `20270103_auctions_page.sql`). It is not a change to the auction: `rev` and the last-change time stay. It purges the browse list's cache and the auction's own cache.
- **Kept on the device**: nothing.
- **Notes for the app**: Link formats: watch `/auction/<code>`, big screen `/auction/<code>/screen`, registration `/auction/<code>/register`. The app can show the same QR codes (the site draws them itself, dark on white).

### Player registration `/auction/<code>/register`

- **What it does**: A player signs in and puts their own name in: name, role, optional numbers (matches, runs, wickets), a short note and a photo. Each registration waits unseen for the organiser's yes; approved players join the list at the base price. One account can put in at most 5 names per auction (whatever became of them), a network 40 a day, and at most 300 can be waiting. No phone number is asked for, on purpose. A person whose TapTurf profile is public can choose to show their profile and medals on their player card.
- **Screens and tabs**: `components/auction/RegisterForm.tsx`, light theme, one narrow column.
  - Form: "Put your name in for <auction>", the auction day line (setup only), "The organiser approves each name before it shows. Then the teams bid for you.", "If the organiser keeps this auction public, anyone can find it on TapTurf's Auctions page and see its players."; "Add photo, optional" / "Change"; name (placeholder "Rohan Patil", hint "Just your name, no phone number or link"); "What you play as" (four role chips); "Your numbers (optional)"; "Anything the captains should know (optional)" (placeholder "Opening bat, left-arm spin..."); checkbox "Show my TapTurf profile and medals on my player card" (only for a signed-in person with a public profile; ticked for their first name, unticked after "Register another player"); "Your name, role, numbers and photo are shown on this auction's pages once the organiser approves. Don't add a phone number."; button "Put my name in" ("Sending").
  - The account's own name is offered once as the name.
- **States and empty states**:
  - Signed out: "Put your name in for <auction>", "Sign in first, then add your name, role and a photo. It takes a minute, and you come straight back here.", button "Sign in to register" (to `/login?next=/auction/<code>/register`), "The organiser sees only the name and details you type, never your number. Your TapTurf profile shows only if you choose it.", link "See the auction".
  - Closed: "Registration is closed for <auction>" with "This auction is over, so no new names are being taken." or "The organiser isn't taking new names on this link right now. Ask them to add you."
  - Sent: "You're in the list for approval", "<name> has gone to the organiser of <auction>. Once they say yes, the name shows on the auction's pages.", "See the auction", "Register another player".
  - Refusals: "Type your name first."; a name with a link or 5 or more digits in a row is refused (`bad`, field `name`); "Keep the note to cricket: no phone number or link." (`note`); "You've put in 5 names for this auction, the most one account can. Ask the organiser to add anyone else." (`mine`); "That's the limit from this network for today, or the list is full. Ask the organiser to add you." (`limit`); "That picture didn't work. Try another one." (`photo`); `closed` switches to the closed screen; `login` asks to sign in again.
- **Who can use it**: signed in only (bearer token verified by the server). The account goes with the registration only to count the 5; it is served to nobody, the organiser included.
- **API routes**: `POST /api/auction/<code>/register` with a bearer token and JSON `{ name, role, stats: { matches?, runs?, wickets?, note? }, photo?: { mime, data (base64) }, profile?: true }`, body at most 90,000 bytes. Answers `{ ok: true }`. Errors: `login` 401, `closed` 409, `limit` 429 (60 per network per 10 minutes on the instance; database 40 a network a day and 300 waiting, or the list of 500 is full), `mine` 429, `bad` 400 with `field` (`name`, `role`, `stats`, `note`, `photo`, `body`, `page`), `gone` 410, `unavailable` 503.
- **Kept on the device**: nothing.
- **Notes for the app**: This route only accepts requests that look like they come from the site's own page: `Content-Type: application/json`, `Sec-Fetch-Site: same-origin` or an `Origin` whose host equals the site's, no bot user agent and no prefetch header; anything else is `bad` with field `page` (`viewFromPage` in `lib/live/views.ts`). A native app's request will be refused unless it sends a matching `Origin` header or the server is changed; raise this with the site owner. The photo must be shrunk on the device first (256 px square, JPEG, under 60,000 bytes). `profile: true` puts the account's own username on the name only when the profile is public at that moment and no other name in that auction already carries it. Depends on `20261217_auction_guardrails.sql` for the account and the 5-name rule.

### A team owner's bidding room `/auction/<code>/bid`

- **What it does**: The page a team owner opens from their secret link to follow the auction and bid for their one team from a phone. It always shows their team, money left, the most they can bid on one player right now and their squad, the player on the block, and one large bid button for the next valid bid plus up to two raises. In `room` mode it is the same page without bid buttons. An owner the organiser tagged with their TapTurf profile can open the page signed in, with no link, and the server hands them their team's link.
- **Screens and tabs**: `components/auction/OwnerRoom.tsx`, `owner/*`. Dark stage. Phone: the "My team" card pinned at the top, the bid bar fixed at the bottom over the site's bottom bar; wide screen: both in a side column.
  - Header: logo, "TapTurf player auction", the auction name, the auction day (setup), "Sound off/on".
  - "My team": "You're bidding for <team>", the connection dot and status word, three cells: "Money left" ("of <purse>"), "Max bid" ("on one player"; a tap opens the explanation "The most you can bid on one player right now is X." plus "You must keep Y back to fill your minimum squad of N." or "Nothing needs keeping back for your minimum squad of N, so you can bid all you have left." or "Your squad is full (N of M), so you can't bid on another player."), "Squad" N/M with "needs N more", "N places open" or "full". When the team buys a player the top line turns gold: "You got <player> for <amount>" (held 8 s, with a vibration pattern).
  - Stage (same as the watch page), "Bids on this player", "My squad", "The teams" ("Tap a team to see its squad"), "Players to come" (closed until opened; by set, with "Find a player or a set", "Show N more"), link "Open the watch page: every player and result".
  - Bid bar: a thin clock line along the top edge (gold, orange from 10 s, red from 5 s, grey when paused); the player's name and the current price ("base price", or the highest bid with "You lead" or the leading team); the main button "Bid <amount>" ("Sending your bid..."); up to two smaller "Bid <amount>" raises, each only if the team could really make it.
  - Bar notes when there is no button: "The auction hasn't started yet" ("Stay on this page: your bid button shows here." or in room mode "Bids will be taken in the room. Follow along here."); "The auction is over" / "See the results" (link to the watch page); "This auction has been taken down"; "Waiting for the next player" ("Next player in N" or "N players still to come"); "Paused" ("Back in a moment." / "Bidding opens again in a moment."); "You have the highest bid" with the amount; "Bidding on this player has closed"; "Your squad is full" ("N of M players"); room mode "Raise your paddle" / "The desk is taking bids." or "Next bid is over your limit" / "Your limit is X"; over the limit in online mode the button is disabled with "That's over what you can bid: your limit is X". Between players the bar shows "Last: <player>" with "Sold to you / <team> for X" or "Went unsold".
  - Flash lines after a tap: "Your bid is in" (2.5 s, short vibration), "Someone bid first" (3.5 s), "Outbid by <team>" (4 s, vibration) when another team passes this team's lead, "Couldn't reach TapTurf. Try again."; "Reconnecting..." while the view is stale.
- **States and empty states** (gate screens, `owner/Gate.tsx`): "Checking your bidding link..." (spinner); no link and not a tagged owner: "This page is for team owners" / "Open the bidding link the organiser sent you." with "Watch the auction"; link no longer valid: "This bidding link doesn't work any more" / "Ask the organiser for a new one."; removed: "This auction has been taken down" / "Its organiser removed it, so there is nothing to bid on here any more."; unreachable: "Couldn't reach TapTurf" / "Check your connection. This page keeps trying by itself, so there is no need to reload." (retries every 4 s); "Finding your team..." while the view does not yet contain the team (re-read every 3 s).
- **Who can use it**: whoever holds the team's link token (no account needed), or the signed-in account whose username is that team's owner tag. The server decides which team a token bids for; the page never does.
- **API routes**:

| Route | What it does | Request | Response | Auth, errors, caching |
|---|---|---|---|---|
| `POST /api/auction/<code>/owner` | Which team a link bids for | `{ token }` (32 hex; body at most 300 bytes) | `{ team: <team id> }` | Token. `forbidden` 403 (not a team's link, or a new one was made since), `gone` 410, `slow` 429, `unavailable` 503. A POST so the token is never in an address. |
| `GET /api/auction/<code>/my-team` | The bid link of the team the signed-in account is the tagged owner of | bearer token | `{ team, token }` or `{ team: null }` | `login` 401, `gone` 410, `off` 503 (database file `20270105_auction_owner_link.sql` not applied), `unavailable` 503, `slow` 429. Private, never cached. |
| `POST /api/auction/<code>/bid` | A bid from an owner's phone | `{ token, player (the player id seen on the block), amount }` (body at most 500 bytes) | `{ ok: true, rev, view }` | Token. Refusals come as `{ error, rev, view }` with the auction as it stands: `low`, `leader`, `purse`, `squad`, `closed`, `paused`, `room`. Others: `forbidden`, `gone`, `bad`, `unavailable`, `slow` 429 (90 a minute per link, 1,200 a minute per network). Never cached. |

- **Kept on the device**: `localStorage` `tapturf_auctions_v1` `owner[code] = { token, at }`. On first open the token is read from `#t=`, stored, and removed from the address with `history.replaceState` (kept in the address only when storage is blocked). If a new link is opened over a working one and the new one is refused, the old one is tried again.
- **Notes for the app**:
  - Deep link: `/auction/<code>/bid#t=<32 hex>`. The app must read the fragment, store the token securely, and not log it.
  - One bid in flight at a time. A tap within 400 ms of the price on the button changing is dropped (it was aimed at the old price). Always apply the `view` in the answer, success or not.
  - When a stored token gets `forbidden`, ask `my-team` once; a tagged owner gets the new token.
  - The Me tab still says "To bid, open the bidding link the organiser sent you." under an owner's line (`OWNER_BID_NOTE` in `lib/me/home.ts`), although a tagged owner can now open the bid page directly. The notes say the TapTurf app already opens the bid screen from the tag.
  - Untagging, or "Make a new link", takes the access away at the next ask.

### Tagging people with TapTurf profiles, and what tagged people see

- **What it does**: Three kinds of tag exist. (1) A player on the list can carry a TapTurf username: the organiser links it on the desk, or the player asks for it when registering. (2) A team's owner can be tagged by the organiser. (3) The organiser of a public auction is named when their own profile is public. A tag shows only while that profile is public right now ("Let others find and tag me" on); turning it off removes the tag from the auction within minutes. There is no "waiting for your yes" approval step for a tag and no claim step for a tagged person on the website: the only things that wait for a yes are player registrations (the organiser's yes), and the only "claim" is the organiser's account claiming the desk on a new device.
- **Screens and tabs**:
  - Player card (`components/auction/PlayerCard.tsx`), opened by tapping any player row on the watch page, the results and the owner's room: large photo, name, role and set, one status line ("On the block now · highest bid X" / "On the block now · base price X", "Pre-selected for <team> · X", "Sold to <team> for X", "Unsold · base price X", "Still to come · base price X", "Did not come up · base price X"), the note in quotes, tiles Matches, Runs, Wickets, "No details were added for this player." when empty, and "Close". For a tagged player a last row links to `/u/<username>`: the medal, its name and "7 medals on TapTurf · @asha_rao", or "@<username>" with "On TapTurf" when there is no medal. In lists the tagged player's small photo wears the medal.
  - Team owner: a team's row reads "Asha (@asha_rao)", plus ", also plays" when set; a squad card reads "Owner: Asha @asha_rao" with the medal, the handle linking to `/u/<username>` (`components/auction/OwnerTag.tsx`). An owner who also plays is listed first in the squad as "Owner, also plays" with no price (or their own player row is marked "Owner" when the names match).
  - Organiser: a pill "Organised by <name>" with photo, tick and best medal, linking to `/u/<username>`, under the auction's name on the watch page and on the browse card (`HostLine.tsx`).
  - What the tagged person sees on their own home and Me tab (from `GET /api/me/home`, outside this section's routes): a tagged player gets "You're a player", "As <name> · <role>", and "You're on the players list", "Still to come up", "Sold to Royals for ₹3,000", "Pre-selected by Royals", "Unsold so far", "Unsold" or "Was not put up"; a tagged owner gets "You own a team", "You own Royals · Purse ₹10,000" before the start and "You own Royals · ₹42,000 left · 4 players" after, plus the bid note; the organiser gets "You run this" and "N registrations waiting for your yes".
  - Alerts for tagged owners: outbid and won notifications without any sign-up (see Notifications).
- **States and empty states**: no tags are shown when the read fails or the database files are missing; an unknown medal id draws nothing.
- **Who can use it**: tags are set by the organiser (secret) or asked for by the registering player; everyone reads the public tags.
- **API routes**: `GET /api/auction/<code>/tags` (public) answers `{ tags: { "<player id>": { u, medal, medals } }, owners: { "<team id>": { u, medal, medals } }, plays: [team ids whose owner also plays], host?: { username, name, photo, verified, medal, medals } | null }`. `host` is left out when it could not be asked (keep what you have) and is `null` when there is nobody to name. CDN `s-maxage=60, stale-while-revalidate=120`. A failed read is a 503 with empty tags, never cached. A bad code is a 404.
- **Kept on the device**: nothing.
- **Notes for the app**: Read tags once about 800 ms after the page is up (`TAGS_AFTER_MS`), again when the player list gains or loses a player, and every 5 minutes while on screen (`TAGS_EVERY_MS`); never with the bid polling. The username is never in the live view. Tagging a team owner gives them the bid link (`my-team`); the older note that "a tag gives no right to bid and nobody is notified" is replaced. Database files: `20261218_auction_tags.sql`, `20261222_auction_owner_tags.sql`, `20261224_auction_owner_plays.sql`, `20270103_auctions_page.sql` (host). Not done on the website: tagging on the create form, the player card on the desk and the big screen, a notification that you were tagged.

### The big screen `/auction/<code>/screen`

- **What it does**: A full-window view for the hall's projector or TV that needs nobody to touch it: the player on the block with a large photo, the highest bid and who leads, the clock, the latest results, counts, every team's purse and squad, a QR code to follow on a phone, and a SOLD or UNSOLD moment with sound and confetti when the hammer falls.
- **Screens and tabs**: `components/auction/Screen.tsx`. Drawn over the whole window (the site's header and bottom bar are hidden under it); everything scales with the window; the display is kept awake (wake lock, asked again when the tab returns).
  - Header: logo, "TapTurf player auction · <tournament name>", the auction name, the auction day (setup only), connection dot and status word, and controls that fade after 4 to 6 s without pointer or key movement: "Sound off/on", "Full screen" / "Exit full screen", and a close cross back to the watch page.
  - Stage (`Stage.tsx`, size "screen"): "On the block · Lot N · <set>", name, role, stats and note, "Base price" or "Highest bid" in large gold, the clock ring (seconds, "SEC", "PAUSED", "TIME UP"; red and pulsing in the last five seconds), "Leading <team> · N bids" or "Waiting for the first bid." / "Paused.", "Next bid from X · Base Y" or "Bidding opens at X".
  - Between players: "Next" / "Next player coming up" / "N players still to come"; with auto-next "Next player in N"; paused "Paused" / "Back in a moment"; setup "TapTurf auction" / the auction name / "N teams · N players · N pre-selected · starting soon"; nobody left "Unsold players may come back" or "Every player has been through"; done "That's a wrap" / "Auction complete" / "N sold · X spent · N unsold" and "Top buy: <player> to <team> for X"; while live "Last: <player> to <team> for X" or "went unsold".
  - The moment (about 5.5 s): the stage is covered by "Sold" in gold on the team's colour with the player, "to <team>" and the price, plus a confetti burst (gold and the team's colour, about 3 s, none under reduced motion); or "Unsold" in grey with "No bids this time."
  - Side column: "Latest results" (6), tiles Sold, Unsold, To come, "N pre-selected · Spent so far X", and "Follow on your phone" with a QR code and the short address of `/auction/<code>`.
  - Bottom: a strip of team cards (money left, squad, pre-selected names, the leader highlighted).
- **States and empty states**: the same not-found, taken-down and unavailable pages as every auction page.
- **Who can use it**: public (anyone with the link).
- **API routes**: the shared live read (see "How live updates reach each page").
- **Kept on the device**: `localStorage` `tapturf_auction_sound_v1` = "1" or "0" (the sound switch, shared by all auction pages on the device; never sent).
- **Notes for the app**: Sounds are synthesised on the device, no files (`components/auction/sound.ts`): `gavel` (three knocks, played when sound is switched on), `sold` (knock and a rising four-note call), `unsold` (knock and two falling tones), `bid` (short blip), `open` (two notes when a player comes up), `tick` (each of the last five seconds). Sound is off until tapped. A moment is shown only for a result that arrives while the page is open, never the one already there at load, and never after an undo (`useMoment`). The app may treat the big screen as web-only (it is for a projector) or offer a landscape mode; the data is the same public view.

### The watch page `/auction/<code>`

- **What it does**: Anyone with the link watches live with no account: the player on the block and the bidding as it happens, every team's purse and squad, every player and what became of them, and the latest results. Once the auction is done the same address shows the results. The organiser sees an "Edit auction" button here.
- **Screens and tabs**: `components/auction/Watch.tsx`, dark stage, a 768 px column (wider once done).
  - Header: logo, "TapTurf player auction", the auction name, connection dot ("Live" or "Connected", "Reconnecting"; tooltip "Updates arrive as they happen" / "Updating every few seconds"), status word, "N pre-selected · N sold · N to come", the auction day (setup), a link to the tournament it is for, and the "Organised by" pill.
  - Button row: "Edit auction" (organiser only, to the desk), "Sound off/on", "Notify me" (see Notifications), "Share" (native share sheet with title "<name> auction", else copies the link and shows "Link copied"), "Big screen".
  - Stage (size "page") and under it the bid ticker for the lot.
  - Tabs: Teams (the teams list; "Tap a team to see its squad."; a tap opens that team's squad under it), Players (filters All, "To come", Sold, Unsold; "Find a player"; first 200 rows; each row opens the player card), Results (the latest 40 results; "Results will show here as players are sold.").
  - Done: the Results view replaces the stage and tabs (next feature).
  - Foot: the ad slot (see the ad feature; currently off).
- **States and empty states**: "No players on the list yet.", "No players match.", squad "No players yet.", plus the shared not-found, taken-down and unavailable pages.
- **Who can use it**: public. "Edit auction" shows when this device holds the desk secret, or the signed-in account is the one the auction is kept with (one `GET /api/auction/mine` per signed-in account per tab, asked only when the device has no secret). The desk itself still decides who may change anything.
- **API routes**: `GET /api/auction/<code>` and `GET /api/auction/<code>?rev=N` (next feature but one), `GET /api/auction/<code>/tags`, `GET /api/auction/mine`, the follow routes.
- **Kept on the device**: reads `tapturf_auctions_v1` (desk secret) and `tapturf_auction_sound_v1`.
- **Notes for the app**: The page is `noindex, nofollow`. Share link format `https://<site>/auction/<code>`. The page head's title is "<name>: Live auction" and description "<name>, a live player auction on TapTurf: N teams, N players."

### Results: squads, top buys, reports, posters, history

- **What it does**: Shows what the auction left behind: headline numbers, every squad with each player's price, the ten dearest buys, the unsold players, the reports to download, shareable posters and the whole history. Everyone sees it on the watch page once the auction is done; the organiser also sees it on the desk, with the way on to a tournament.
- **Screens and tabs**: `components/auction/Results.tsx`, `results/*`.
  - Top card: the logo (or a trophy), "Auction complete" (or "Results so far"), the name, button "All teams poster"; tiles "Players sold" ("and N pre-selected"), "Unsold", "Spent in all", "Dearest buy" (player, team, price; "No player has been sold yet.").
  - "Squads" (N teams): one card per team with owner line, money, the squad (pre-selected players tagged "pre-selected"; the first 12 then "Show all N players"), and buttons "Poster", "Copy squad" ("Copied" / "Couldn't copy") and "Share".
  - "Top buys" ("The 10 dearest"; a line like "x times base" only from double the base price; "The dearest buys will show here as players are sold.").
  - "Unsold players" (N; first 10 then "Show all N unsold players"), or "Not put up" / "Still to come" for players who never came up.
  - "Download the reports": "Excel file" (one workbook with sheets Summary, Squads, Players, Top buys, Unsold, History) and "One sheet as a CSV file" for each sheet. Notes: "Saved <file>", "Saved <file> without the History sheet: the history couldn't be read just now.", "The Excel file couldn't be made. Try again."
  - "The whole history" ("Every bid, sale and undo, with its time"): closed until opened, newest first or "Oldest first", 100 at a time, reversed events struck through and labelled "reversed"; "Nothing has happened yet."; "The history couldn't be read just now."
  - Poster sheet: "A picture to post on WhatsApp or Instagram.", chips to pick "All teams" or one team, a preview, "Share" and "Save image" ("Saved to your downloads."); "Getting the picture ready..."; "The picture couldn't be made here. Try another browser."
- **States and empty states**: listed above.
- **Who can use it**: public once done (and "Results so far" works mid-auction on the desk). The tournament block needs the organiser's secret.
- **API routes**: `GET /api/auction/<code>/history` (public) answers `{ history: [{ id, at, k, lot, player, team, amount, who, undone, what }] }`, oldest first. `k` is one of start, open, bid, sold, unsold, pause, resume, extend, undo, retain, release, back, finish, again; `who` is auctioneer, owner or timer. CDN `s-maxage=5`; 404 `not_found`; 503 `unavailable`. Read only when History is opened or a report asks for it, and again when the auction's rev moves while it is open.
- **Kept on the device**: nothing.
- **Notes for the app**: Reports and posters are built on the device from the same view (`lib/auction/report.ts`, `components/auction/results/poster.ts`); nothing is uploaded. Report columns: Summary (Team, Owner, Players, Purse, Spent, Left, Dearest buy, Price, then totals rows), Squads (Team, No., Player, Role, Price, How = "Pre-selected" or "Bought"), Players (Player, Role, Set, Base price, Result, Team, Price, Matches, Runs, Wickets, Note), Top buys (Rank, Player, Role, Team, Price, Base price; top 20), Unsold (Player, Role, Set, Base price), History (Time (India), What happened, Player, Team, Amount, By, Reversed later). Posters are 1080 x 1350 PNG, file names like `<auction-slug>-<team-slug>-squad.png` and `<auction-slug>-teams.png`. Copied squad text comes from `squadText` and starts with "Owner, also plays: <name>" when that applies. Not done on the website: the playing owner and owner tags on posters and reports; the auction logo on posters.

### The hand-over into a tournament

- **What it does**: An auction can say which TapTurf tournament it is for. After the auction, the organiser can start a tournament with the same teams. The tournament's page then shows the auction's squads under its table, and "Score live" starts each match with each side's squad names (the playing owner first), with players linked to public profiles tagged from the start.
- **Screens and tabs**:
  - On the desk's results (organiser, done): "Take these teams into a tournament" with "Start a TapTurf tournament with these teams: fixtures, a points table and live scoring." and the button "Start a tournament" (to `/tournament/new?auction=<code>`); when already linked: "This auction is for <tournament>. You can also start another TapTurf tournament with these teams.", a link to the tournament and "Start another".
  - `/tournament/new?auction=<code>` fills the form with the auction's team names and short codes (2 teams bilateral, 3 tri-series, more playoffs) and, once the tournament is created on the device that holds the auction's secret, sends `{ op: "link", tournament }` to the auction.
  - The other direction: a tournament's Manage has a row "Player auction" ("Pick the teams by auction: purses, bids and a big screen" to `/auction/new?tournament=<code>`, or "Open the auction held for this tournament").
  - On the tournament page (`components/tournament/TournamentSquads.tsx`): before any sale a line "Player auction" with "On now. Watch it live." or "The squads will show here once players are sold."; after sales the squads with "From the player auction" and a link "Auction results".
  - The watch page and the big screen show the linked tournament's name.
- **States and empty states**: no auction for the tournament: nothing is drawn.
- **Who can use it**: the link is made by the organiser (settings or the `link` op). Squads are shown on a tournament only for an auction kept with the same account as the tournament (the database checks), so nobody can put squads on someone else's tournament.
- **API routes**: `GET /api/auction/for/<tournament code>` (public) answers `{ code: "<auction code>" | null }`: the newest auction whose settings name that tournament and that is kept with the same account. CDN `s-maxage=300, stale-while-revalidate=600`; a bad tournament code is a 404 with `{ code: null }`; a failed read is a 503. The tournament page asks it once in the browser, then reads `GET /api/auction/<code>` and `GET /api/auction/<code>/tags`.
- **Kept on the device**: `sessionStorage` `tapturf_tournament_from_auction_v1` = `<code>:<ms>` for the sign-in round trip (30 minutes).
- **Notes for the app**: Teams are matched between the two by name (case and spacing ignored; `lib/auction/squads.ts`). `squadNames` and `squadProfiles` give the scorer its name lists and profile links. The link only happens automatically on the device that ran the auction; otherwise the organiser picks the tournament in Settings.

### Auction notifications and alerts ("Notify me")

- **What it does**: A signed-in viewer can tap "Notify me" on the watch page and for 12 hours gets in-app notifications (which also go out as phone and browser push where enabled) for sales, pauses, resumes and the finish. A team's tagged owner gets their own alerts with no sign-up: when they are outbid and when their team buys a player, plus the finish. No email is sent. An undo sends nothing and takes nothing back.
- **Screens and tabs**: the button on the watch page (`components/auction/NotifyButton.tsx`): "Notify me" / "Notifying you" (pressed), or for someone signed out a link "Sign in for alerts" (to `/login?next=/auction/<code>`). After a tap a line says "You'll get sales (at most one every 2 minutes), pauses and the finish in your Alerts, on the TapTurf app and wherever notifications are on, for 12 hours." or "Alerts for this auction are off." Notifications appear in the Me tab's Alerts list with a gavel icon and open the auction.
- **States and empty states**: hidden for a finished auction and when the database has no function yet (`off`) or the auction is `gone`; "You're following 20 auctions already. Turn one off first." (`limit`); "Couldn't change that. Try again in a moment."
- **Who can use it**: signed in (verified caller) to follow. Tagged owners are told automatically.
- **API routes**:

| Route | What it does | Response | Auth, errors |
|---|---|---|---|
| `GET /api/auction/<code>/follow` | How it stands for this account | `{ following: boolean, until: string or null }` | Bearer token. `login` 401, `gone` 410, `off` 503, `unavailable` 503, `slow` 429. Private, never cached. |
| `POST /api/auction/<code>/follow` | Follow for 12 hours | `{ following: true, until }` | As above, plus `limit` 429 (20 auctions followed at once) and `gone` 410 for a finished or removed auction. |
| `DELETE /api/auction/<code>/follow` | Stop | `{ following: false, until }` | As above. |

- **Kept on the device**: nothing.
- **Notes for the app**: Notification types (`AUCTION_ALERTS` in `lib/my/claimNotice.ts`), each with `metadata.auction = <code>` and opening `/auction/<code>`:
  - `auction_outbid` (tagged owner; at most one a minute per auction): title "You were outbid on <player>", message "<team> bid <amount> in <auction>."
  - `auction_won` (tagged owner): "<player> joins <team>" / "<team> bought <player> for <amount> in <auction>."
  - `auction_sale` (followers; at most one every 2 minutes, the ones in between folded in): "Sold: <player> to <team>" / "For <amount> in <auction>. And 2 more sold since the last alert."
  - `auction_paused` and `auction_resumed` (followers; one of each in 5 minutes): "<auction> is paused" / "Bidding stopped for now. You'll hear when it is back on."; "<auction> is back on" / "Bidding is on again."
  - `auction_finished` (followers and tagged owners, once each; following ends): "<auction> has finished" / "Every squad and what each player went for are on the auction's page."
  - `auction_now_listed` (a one-off notice to organisers of older auctions, `metadata.code`): opens `/auction/<code>/manage` with the label "Open the auction's desk".
  - Depends on `20270106_auction_alerts.sql`. Not done on the website: a live lock-screen card (iPhone Live Activity, Android live notification), which the notes leave to the app's own build.

### How live updates reach each page, and the clock

- **What it does**: Every auction screen holds the newest view it has seen, by `rev`, and never goes back to an older one. New views arrive three ways: a small "rev N" note on a Supabase Realtime broadcast channel, after which the page reads the auction at that rev; a poll; and the answer to the page's own action. Countdowns run against the server's clock, not the device's. When a clock reaches zero on an auction that runs itself, any open page asks the server to settle it and the database does it once.
- **Screens and tabs**: all auction screens use the same hook (`components/auction/useAuction.ts`).
- **States and empty states**: `joined` (channel joined: the dot is green, "Updates arrive as they happen"), not joined (amber, "Updating every few seconds"), `stale` after 3 failed reads in a row ("Reconnecting"; the last view stays on screen). A 404 on a read marks the auction removed.
- **Who can use it**: public reads.
- **API routes**:

| Route | What it does | Response | Caching and limits |
|---|---|---|---|
| `GET /api/auction/<code>` | The auction as everyone sees it | The `Auction` object: `code, name, status, paused, rev, now (server ms at read), settings, lot { no, player, bid, team, endsAt, leftMs, openedAt, bids } or null, nextAt, last { id, k, player, team, amount, at } or null, teams [{ id, name, short, color, owner, purse, logo }], players [{ id, name, role, set, base, status, team, price, retained, stats, photo, at }], feed (newest first, 40 at most; kinds open, bid, sold, unsold, retain), created, updated, tournament? { code, name }, logo? (version, 0 for none)` | CDN `s-maxage=1, stale-while-revalidate=4, stale-if-error=30`; the server's own shared copy lives 3 s at most and is purged on every change. 404 `not_found` (bad code cached a day, missing 30 s), 503 `unavailable`. |
| `GET /api/auction/<code>?rev=N` | The same, at rev N or later | The same object | CDN `s-maxage=60` when the answer has reached N (every page asks the same address after a note); `no-store` when the database has not reached N. |
| `POST /api/auction/<code>/settle` | Do what the clock owes (close a lot whose time ran out, bring the next player up) | `{ rev: number or null, moved: boolean }` | No body, no auth. One call per server instance per 400 ms reaches the database; 6,000 a minute per network ceiling (429). 404 for a bad code. |
| `GET /api/auction/time` | The server's clock | `{ now: <ms> }` | `no-store`. |

- **Kept on the device**: nothing.
- **Notes for the app**:
  - Realtime: Supabase Realtime broadcast with the public (anon) key only, never the viewer's login. Topic `auction:<code>` (`auctionTopic`), event `rev` (`AUCTION_EVENT`), payload `{ rev: N }`. Accept a note only when `rev` is a safe integer above the current rev and under 1,000,000. A note only triggers a read; it never changes what is shown, so a note a stranger sends does no harm. If the read returns a rev below the one asked, forget that number and do one plain read 1.5 s later.
  - On joining the channel, read once. Poll intervals follow the pace table in the states feature (live 12 s joined / 3 s alone; quiet 60 s / 10 s; asleep 5 min / 1 min). Read immediately on returning to the foreground and on regaining the network. Do not poll in the background.
  - Clock sync: ask `/api/auction/time` three times 250 ms apart when a screen opens, keep the quickest answer, and set `offset = now - (sentAt + took / 2)`; server time is then device time plus offset. The first paint may use the view's own `now`.
  - Countdown: `clockLeft(lot, paused, serverNow)`: while paused show `lot.leftMs`; else `max(0, lot.endsAt - serverNow)`. The ring's total is `bidTimer` seconds once the lot has a bid, else `timer`; the gap before an auto-next player counts down to `nextAt` (8 s).
  - Settle: when `status` is live and not paused, the due time is `lot.endsAt` if a lot is open and `autoSell` is on, or `nextAt` with no lot. Ask 150 to 650 ms after it passes (random, so a room of phones does not ask in the same instant), up to 6 tries 0.9 to 1.5 s apart while the rev has not moved, and only when in the foreground.
  - The logo's version is not part of the rev: accept a view with the same rev when its `logo` differs; a view with no `logo` field keeps the one shown.

### Images: player photos, team logos, the auction's logo

- **What it does**: A player can have a photo and a team a logo; the auction itself can have one logo shown beside its name on its own pages (watch page, big screen, owner's room, results, desk) and on its browse card. Pictures are made small on the device before sending, so the original file and its camera data never leave the device. A removed picture is overwritten at once and served to nobody. A waiting registration's photo is visible only to the organiser.
- **Screens and tabs**: pickers on the desk (player sheet and menu, team card, Settings logo card) and on the registration form. Display everywhere a player, team or auction is shown; with no picture, initials on the team's colour or a soft gradient.
- **States and empty states**: "That picture didn't work. Try another one."; logos before their database file: "Logos aren't available yet."
- **Who can use it**: the organiser sets pictures (secret); a registering player sends their own photo with the registration; everyone reads public pictures.
- **API routes**:

| Route | What it does | Request | Response and caching |
|---|---|---|---|
| `GET /api/auction/<code>/img/p<player id>?v=<version>` and `.../img/t<team id>?v=<version>` | A player's photo or a team's logo | `v` must equal the picture's current version (`player.photo`, `team.logo`) | The image bytes with the stored type; `nosniff`, a content policy that runs nothing; `Cache-Control: public, max-age=600, s-maxage=600`. No `v`, a wrong `v`, or no picture: 404. 429 over 600 misses a minute per network; 503 when unreadable. |
| `POST /api/auction/<code>/img/p<id>` | The same for the organiser, a waiting registration's photo included | `{ secret }` | The image bytes, `no-store`. 400 for a bad secret. |
| `GET /api/auction/<code>/logo?v=<version>` | The auction's logo | `v` = `auction.logo` | Image bytes, cached 10 minutes; 404 for another version or none. |
| `POST /api/auction/<code>/logo` | Set the logo | `{ secret, mime, data (base64) }`, body at most 90,000 bytes | `{ ok: true, v }`. Errors `bad` 400, `forbidden` 403, `gone` 410, `slow` 429 (20 changes a minute per network), `limit` 429, `off` 503 (before `20261228_event_logos.sql`), `unavailable` 503. |
| `DELETE /api/auction/<code>/logo` | Take the logo off | `{ secret }` | `{ ok: true }`; same errors. |

  Player photos and team logos are set with the `photo` and `photo_clear` ops on `PATCH /api/auction/<code>`.
- **Kept on the device**: nothing.
- **Notes for the app**: Shrink before upload (`components/auction/imageFile.ts`): at most 256 px a side, JPEG, under 60,000 bytes (quality steps down until it fits). Photos and team logos are cropped square from the middle (a little above centre, for faces); the auction logo is kept whole on a white square ("contain"). Never an SVG. The server checks the type and the real image bytes (`readImage`). A version is never reused; 0 means none. Image URLs are built by `imageUrl(code, kind, id, v)`. Player ids go up to 5000 in addresses, team ids 1 to 16.

### The browse page `/auctions`

- **What it does**: Lists every public auction on TapTurf, whatever its state, newest set up first (100 at most), with search, a status filter and a sort. A card shows only general facts and the organiser when their profile is public; never a player's or an owner's name. An auction is listed unless its organiser picked Private.
- **Screens and tabs**: `app/auctions/page.tsx`, `components/auction/AuctionsBrowse.tsx` (words in `AUCTIONS_PAGE`, `lib/auction/browse.ts`). The list comes first; the pitch comes after it.
  - Title "Player auctions" with a small button "Start" on a phone, "Start an auction" on wider screens (to `/auction/new`).
  - Search box (placeholder "Search by auction or organiser", 60 characters, a clear button), filter chips with counts: All, Live, "Not started", Finished (one row that scrolls sideways on a phone), and Sort: "Newest" (default) or "Last updated".
  - A grid of cards, one, two or three to a row, 24 at first and "Show more" for the next 24. Card: the auction's logo or a gavel, a pill (Live, Paused, Not started, Finished), the name, "Auction day: Sun 13 Dec, 6:30 pm" for one not started with a day that has not passed or "Finished yesterday" for one that is over, "Organised by <name>" with photo and tick, numbers Teams, Players and Sold (Sold only once started), a bar of how much is sold, "Created Fri 4 Dec · Updated today, 1:42 am" in India time, and a foot saying what a tap does ("Watch the auction", "See the squads", "Open the auction"). The whole card links to `/auction/<code>`.
  - After the list, a dark block: "On TapTurf", "Run your own auction", the intro line, buttons "Start an auction" and "How it works" (to `/auction`), and "It's free. Your auction shows here unless you make it private."
- **States and empty states**: loading "Loading the auctions…" with skeleton cards; failed with nothing to show "Couldn't load the auctions. Trying again shortly."; nothing listed at all "No auctions to show right now" / "When someone runs a player auction on TapTurf and keeps it public, it shows here."; nothing matches "No auction matches that." with "Show all auctions". A failed refresh keeps what is shown.
- **Who can use it**: public.
- **API routes**: `GET /api/auction/browse` (no query) answers `{ list: [{ code, name, status: "setup"|"live"|"done", paused, teams, players, sold, at, created, updated, logo, host: { username, name, photo, verified, medal, medals } | null }], at: <server ms> }`. Shared copy: 30 s in the server cache and `s-maxage=30, stale-while-revalidate=60` at the CDN. Before the database file: an empty list. A failed read: 503 `{ error: "unavailable" }` with `Retry-After: 30`.
- **Kept on the device**: nothing; search, filter and sort are not kept or put in the address.
- **Notes for the app**: Read on open and every 60 s while on screen (`AUCTION_BROWSE_POLL_MS`); on returning to the foreground read again if 30 s have passed. Search, filter, counts and sort run on the device over the list already held (`searchAuctions`, `filterCounts`, `sortAuctions`; every typed word must appear in the auction's name, the organiser's name or their username, case and accents ignored). Use the answer's `at` as "now" for day words. The reader also accepts the older shape with three lists (`live`, `soon`, `done`). The page is `noindex, follow` and out of the sitemap; its meta description still says "live now, coming up and just finished", which is older than the one-list page. Linked from the header menu ("Player auctions"), the footer, `/live` and `/auction`. Database files: `20270103_auctions_page.sql`, `20270104_auctions_all.sql`. Not done on the website: more than 100 auctions, a city or sport on an auction, search in the address.

### "Your auctions" on `/auction`, and the Me tab's Auctions

- **What it does**: `/auction` lists the auctions this device runs and the ones the signed-in account started, newest change first, so an organiser can get back to the desk. The Me tab's Matches (and the signed-in home's "Next for you") shows the auctions the account runs, owns a team in, or is a tagged player in.
- **Screens and tabs**:
  - `/auction` "Your auctions" (`AuctionHome.tsx`): up to 12 rows; each has the name, a status chip ("Setting up", "Live", "Finished"), "N teams · N players · N sold", "N waiting for your yes", and links to the desk (the row) and "Watch".
  - Me tab, "Auctions" (`components/dashboard/MyAuctions.tsx`, words in `lib/me/home.ts`): live first, then not started by day, then finished. Each row: name, status ("Not started", "Live", "Live, paused", "Finished"), chips "You run this", "You own a team", "You're a player", the day ("Sun 13 Dec, 6:30 pm"), the owner line and the bid note, the player line and "As <name> · <role>", "N registrations waiting for your yes", "3 teams · 17 players · 2 sold", and a link: "Set it up" or "Open the desk" for the organiser, "Watch it live", "Open the auction" or "See the squads" for others, plus "See its page" for the organiser.
- **States and empty states**: both draw nothing when there is nothing to list. On `/auction`, a device entry whose auction was taken down is dropped.
- **Who can use it**: `/auction` list: this device (no sign-in needed for its own entries) plus the signed-in account. Me tab: signed in.
- **API routes**:
  - `GET /api/auction/mine` with a bearer token answers `{ list: [{ code, name, status, created, updated, teams, players, sold, waiting }] }` newest first, or `{ list: null }` when it could not be read. `login` 401, `unavailable` 503. Private. It carries no auction day and only auctions the account started. Used by "Your auctions" and by the watch page's organiser check.
  - Device entries not covered by that list are looked up one by one with `GET /api/auction/<code>` (the newest 6, `LOOKUPS_MAX`).
  - The Me tab and the home do not use `/api/auction/mine`: they use `GET /api/me/home` (another section), whose `auctions` list has up to 20 items with `organiser`, `waiting`, `player` and `owner` blocks.
- **Kept on the device**: reads `tapturf_auctions_v1`.
- **Notes for the app**: The brief names `/api/auction/mine` for the Me tab; in the code the Me tab's data is `/api/me/home` (depends on `20261223_me_home.sql`). A row's target is the desk for the organiser while not finished (`/auction/<code>/manage`), else the public page.

### Ask TapTurf's auction answers

- **What it does**: A question about player auctions typed into Ask TapTurf is answered by fixed rules, never by the model: what the auction is and where to start, or the matching FAQ answer, with one card that opens `/auction`.
- **Screens and tabs**: inside the Ask panel (another section). The reply is a tool card (name, tagline "Team purses, live bids and final squads.", note "Free. Only the organiser signs in.", link `/auction`) and three follow-up chips from: "How many teams and players?", "Can players register themselves?", "Can we run it in a hall?", "What happens after the auction?".
- **States and empty states**: none of its own.
- **Who can use it**: whoever can use Ask.
- **API routes**: none in this section (the Ask route answers it; logic in `lib/ask/auctionHelp.ts`).
- **Kept on the device**: nothing.
- **Notes for the app**: Triggers: the word auction and common slips, "nilami", "neelami", "lilav" and the Devanagari forms, or bid/bidding/boli together with players, teams, tournament, league, IPL or cricket. Kinds: start, cost, more, money, join, register, size, hall, app, account, keep, end, after. The lead answer: "Yes, TapTurf runs player auctions. It's a free IPL-style auction for your cricket league: give every team a purse, bring the players up one at a time, and owners bid live from their phones or in a hall. Open it below to set one up." The join answer says the links come from the organiser, a public auction is on the Auctions page, and one you run or play in is on the Me tab under Matches. Cost and more answers reuse the FAQ and `QUOTA_COPY` with the example price and the contact address. A follow-up after an auction answer need not say the word.

### The ad at the foot of the watch page

- **What it does**: One ad unit is placed as the very last element of the watch page, well clear of everything above. It is switched off in production since 8 Dec 2026 (`NEXT_PUBLIC_ADS=toss` in `.env.production`), so the page currently has no ad slot and loads nothing from the ad network.
- **Screens and tabs**: `/auction/<code>` only (`components/ads/AuctionAd.tsx`); never the bidding room, desk, big screen, registration form or `/auction`.
- **States and empty states**: off: renders nothing. When on: hidden until cookie consent is Accept, a fixed size, labelled "Advertisement", loaded only when within 600 px of the screen.
- **Who can use it**: n/a.
- **API routes**: none.
- **Kept on the device**: uses the site's cookie consent (another section).
- **Notes for the app**: Treat as absent. The notes of 5 Dec describe it as on; the 8 Dec entry and the environment file say off.

### The admin's view of auctions

- **What it does**: The site owner's admin page has an "Auctions" fold with counts, a list of the newest 50 auctions and a control to give an account more auctions a month; it belongs to the admin section (`GET /api/admin/auctions`, `GET`/`POST /api/admin/auctions/allowance`). There is no admin take-down for an auction.

### Found outside the list

- `GET /api/me/home`: the real source of the Me tab's and home's auction rows (not `/api/auction/mine`).
- `GET /api/admin/auctions` and `GET`/`POST /api/admin/auctions/allowance`: the admin's numbers and the monthly allowance control.
- Query-string entry points: `/auction/new?tournament=<code>`, `/tournament/new?auction=<code>`, `/auction/<code>/manage?tab=live|players|teams|settings|share`, and the fragment `#t=<token>` on `/auction/<code>/bid`.
- The Supabase Realtime broadcast channel `auction:<code>` (event `rev`), which is not an `/api` route but is half of the live update path.
- The one-off notification type `auction_now_listed` and the six alert types, routed by `lib/my/claimNotice.ts`.
- Terms and privacy text about auctions (`/terms#auctions`, `/privacy#player-auctions`).
- The tournament page's "Player auction" Manage row and squads block (`components/tournament/TournamentSquads.tsx`), and the tournament-side owner tags, which reuse the auction desk's profile picker.
- Nothing on the given list is missing: all eight pages and all twenty route files exist.

### Known gaps and cautions for the app team

- Several features depend on database files that may or may not be applied in a given environment; each route degrades quietly when its function is missing (`off`, `unavailable`, `null` or empty answers): guardrails `20261217`, tags `20261218`, owner tags `20261222`, me home `20261223`, owner plays `20261224`, logos `20261228`, monthly allowance `20261231`, idle pause `20270102`, browse `20270103` and `20270104`, owner link `20270105`, alerts `20270106`. The notes say all are applied in production except that the owner link and alerts files were "applied after that deploy is READY" (not confirmed in code).
- `POST /api/auction/<code>/register` requires a same-origin style request (see Player registration); this will block a native client as written.
- Database-side details quoted from the notes and migrations rather than from app code: the row lock per change, the exact create and registration caps, the 40,000 change cap, and the idle job's schedule.
- The website has no way to: edit a tag's visibility per auction, approve a tag, pay for more auctions, restore a taken-down auction, or run the desk without the secret or the owning account.


---

## Part 4: Games and finding players

Shared ground for every feature in this section (read this first).

- **Data model.** A game is one row of `public.games`: `id, creator_id, turf_id | venue_* (typed venue), title, description, sport, skill_level (beginner|intermediate|advanced|all), max_players, current_players, date (YYYY-MM-DD, India), start_time, end_time (HH:MM[:SS], India), price_per_player, status (open|full|in_progress|completed|cancelled), host_name, host_phone, host_profile_image_url, turf_booked, series_id, confirmed_names[], confirmed_extra, confirmed_tagged, updates[], activity[], removed_at, created_at, updated_at` (`types/game.ts`). The lineup is `public.game_participants` (`game_id, user_id, joined_at`); the host is always a participant. Join requests are `public.game_requests`. Repeats, tags, invites, squads and ready players live in the `private` schema and are only reached through API routes.
- **Who is the caller.** Every write, and every private read, sends `Authorization: Bearer <token>`: a Firebase ID token (phone OTP sign-in) or the Supabase access token (Google sign-in). The server verifies it (`lib/account/identity.ts`), opens the account it belongs to, and calls a server-key database function with that account id. The browser never sends a user id (one exception: `/api/games/draft`, see there).
- **Error shape of the games routes** (`lib/games/server.ts`, `lib/account/route.ts`): JSON `{ error, reason?, field?, players?, status? }` with HTTP status by `error`: `sign_in` 401, `bad` 400, `new` 404 (the sign-in has no TapTurf account yet), `not_allowed` 409, `conflict` 409, `limit` 429 (a daily limit in the database), `slow` 429 (rate limit), `unavailable` 503. `reason` is one of `gone, not_host, own, closed, full, joined, pending, answered, too_few, venue, many, not_ready, venue_off, confirmed_off, updates_off, updates_full, others, remove_off`. All answers carry `Cache-Control: private, no-store`. The words shown for each reason are in `lib/games/client.ts` `gameProblem` (quoted per feature below).
- **Rate limits.** Games routes: 60 reads and 20 writes a minute per client network, per server instance. In the database: 10 games created per host per day, 30 join-request sends per player per day.
- **Time rules (India time, UTC+5:30 all year).** Three clocks exist and differ slightly:
  - Game page state (`getGameStatus`, `lib/utils/game.ts`): `upcoming`; `live` from start to end on the game's day (end defaults to start + 60 min); `expired` after the end, or once the day has passed.
  - Lists (`isGameExpired`): a game leaves lists 30 minutes after kickoff, or once its day has passed.
  - Server "over" (`gameOver` in `lib/games/payload.ts`, the database's `private.game_over`): the end (or start + 2 hours when the end is not after the start) plus 30 minutes.
- **Feature switches by database file.** Several parts appear only when their migration is applied. The website detects each by asking for a column or function and degrades quietly: typed venues (`games.venue_name`), confirmed people (`games.confirmed_names`), updates (`games.updates`), delete (`games.removed_at`), repeats (`GET /api/game-series` answers `ready`), Ready to Play, invites and squads (answers carry `on`). CLAUDE.md says all of these are applied in production.

### Games list (`/games`) and the city-scoped lists

- **What it does**: Lists every open game, soonest kickoff first, with a search box, sport chips and a skill filter, all applied in memory to the games already in the page (no fetch on load). A repeat shows once, as its soonest game (`oneGamePerRepeat`). In a city view the city's games come first and "Open games in other cities" follows. Games drop off 30 minutes after kickoff (the browser re-filters after hydration). The Ready to Play band sits under the heading.
- **Screens and tabs**:
  - `/games`: header "Open games" with the city line and a "Host game" button (signed out: opens the sign-in instead of navigating); Ready to Play band; search input (placeholder "Turf, sport, host name…", matches venue name, address, area, city, sport, host name); a filter toggle that opens the "Skill level" chips (Anyone, Beginners, Intermediate, Advanced); sport chips `All, Cricket, Box Cricket, Football, Basketball, Tennis, Pickleball` (case-insensitive exact match on `games.sport`); result heading "N open games in <City> · Sorted by kickoff" or "N open games across India · Sorted by kickoff"; a grid of game cards; on phones a second "Host game" button at the foot.
  - Game card (`components/game/GameCard.tsx`), one link to the game page: turf photo (or a sport drawing) with the sport chip and "Full" or "Happening now"; day and time range; venue name; area and city; "Hosted by <name>" with verified tick; chips for skill level, "Turf booked" / "Turf not booked yet" ("Venue ..." at a typed venue), "Repeats" for a game of a repeat; the players bar; "N of M going · K open" (or "Full · N of M"); price ("Free" or "₹150 / player").
  - `/c/[city]/games`: the same view for one city. Not a public URL. The proxy (`proxy.ts`) rewrites `/games` to `/c/<city>/games` for a visitor whose `tt_city` cookie holds a confirmed city; the address bar, title and canonical stay `/games`. A direct hit on `/c/...` answers 308 to the public URL.
  - `/c/pick/[city]/games`: the "Where do you play?" city pick screen shown at `/games` to every human with no confirmed city (`[city]` is the IP-guessed city offered as the one-tap answer, or `none`). Static, no game data. Crawlers get neither rewrite: they see the all-India `/games`.
- **States and empty states**: No loading state (games are in the HTML, ISR 10 minutes, purged within about a minute of any game change). Empty in a city with no filters: "No open games in <City> yet." with "Host a game" and, when other cities have games, "N open in other cities". Empty otherwise: "No upcoming games" / "Be the first to host one."; with a search: "No games match" / "Try a different search". An unknown city slug under `/c/` is a 404.
- **Who can use it**: Public. "Host game" needs a sign-in.
- **API routes**: None of its own for the list (server-rendered from a direct database read, see "How game data is read"). The Ready band calls `/api/ready*` (see Ready to Play). Verified ticks: `GET /api/players/verified` (see Lineup).
- **Kept on the device**: `tt_city` cookie (the confirmed city; owned by the city feature). Nothing else.
- **Notes for the app**: The app has no need for the `/c/` twins: they exist only so one public URL can be cached per city. Implement "my city first, then other cities" in the client. Sport chip values and skill labels are in `components/game/GamesListingClient.tsx` and `skillInfo` (`lib/utils/game.ts`). A game's city is its turf's `city`, or a typed venue's `venue_city` when that is a city id (`gameCity`); a typed venue in a town TapTurf has no city for is listed with the other cities.

### How game data is read (direct reads vs API routes)

- **What it does**: Public game data is read straight from Supabase with the anon (public) key under row level security; everything private or written goes through API routes as the verified caller. The database lets the anon key read only games, lineups, turfs and public user columns, and since the delete feature the games policy is `removed_at is null`, so a deleted game disappears from every read.
- **Screens and tabs**: Not a screen. Direct reads made by the browser (`lib/queries/games.ts`):
  - One game: `games` `select("*")` by id, then its turf (`turfs`: `id, slug, name, address, area, city, lat, lng, "Gmap Embed link", cover_image, images, image_review`) in a second read. No joins anywhere ("fetch turfs separately").
  - Lineup: `game_participants` `select("*")` by `game_id` ordered by `joined_at`, then `users` (`id, name, profile_image_url`) for those ids.
  - Lists: `games` with `LIST_COLUMNS` (every column except `updates` and `activity`; falls back to `*` on an older database): open games (`status in (open, upcoming, active)`, ordered by date), my hosted games (`creator_id = me`, newest first, plus `removed_at`), my joined games (`game_participants` by `user_id`, then `games` by ids), a repeat's next games (`series_id`, `status in (open, full)`, `date >= today`, limit 12), game lines for request rows.
  - RPCs with the anon key: `game_series_public(p_ids)` (a repeat's rule for any game page), `player_badges_for(p_ids)` (medals on photos).
  - Turf search for the venue picker: `turfs` `id, name, address, area, city` where `is_active`, `name ilike` or `address ilike`, limit 20.
- **States and empty states**: A failed direct read is treated as empty or "Game not found".
- **Who can use it**: Anyone holding the anon key.
- **API routes**: Through API routes (Bearer token): every create, edit, cancel, delete, update post, join request (send, list, answer, withdraw), tags, invites, squads, repeats, Ready to Play set/read, notifications. Public cached API routes: `/api/ready/counts`, `/api/ready/areas/<city>`, `/api/map/games`, `/api/players/verified`, `/api/og/game/<id>`.
- **Kept on the device**: Nothing.
- **Notes for the app**: The app can make the same direct reads with the anon key. Server-rendered pages strip rows before they reach public HTML (`cardGame`: no `host_phone`, no `confirmed_names`, no `updates`, no `activity`), but the browser's own list reads name `host_phone` in `LIST_COLUMNS`, and the game page reads `*`. The names of tagged players are the one thing the browser can NOT read: the game page's server render reads them with the server key (`public.game_tags_shown`, `lib/games/shownTags.server.ts`) and hands them to the client. There is no API route for them, so the app needs one added (or shows "+N more").

### The game page (`/game/<words>-<code>`)

- **What it does**: Shows one game: what, where, when, price, spots, skill level, whether the turf is booked, the host and their updates, the lineup, the venue with map, and the one action that fits the viewer. The same page serves the host (requests to answer, fill spots, edit, delete, post updates, regulars) and players (ask to join, answer a tag or an invitation). The clock on the page ticks every minute for "2 h ago" labels.
- **Screens and tabs**: No tabs. Sections in order: back link "All games"; hero photo with back and share buttons and one status chip ("You're hosting", "Happening now", "Full", "Ended", "Cancelled"); title "<Sport> game at <venue>", place, "Hosted by <name>"; host only: join requests (`#requests`), then "Fill your N open spots" (`#fill`); status note for players (full, ended, cancelled); "You're invited" card (`#invited`); tagged player card; "Did you play?" line; facts list (day and time range with length, price, players, skill level, turf booked); repeat card and, for the host, Regulars; host card with updates and contact; lineup "Who's playing"; "Where you'll play" (turf link "Photos, prices, reviews and other games here", address, "Share location", "How far is it?", map); cricket score card or Live Scorer promo; "Report this game" (a `mailto:` to the contact address with the game URL, not shown to the host); Activity.
  - Phone and tablet: a fixed bottom bar with two lines of text on the left and one control on the right. Wide screens: a sticky side card with price, day, time, players, the control and a Share button.
  - Sheets: "Request to join", "Post an update", "Edit game", "Delete this game?", "Stop repeating?".
- **States and empty states**: Loading: a skeleton. Not found (unknown code, deleted game): "Game not found" / "This game may have been removed or the link is incorrect." with "Browse Games" (HTTP 200, noindex). One state drives the bar, the side card and the lineup chip (`ctaState`, `lib/utils/gameState.ts`), checked in this order:

  | State | When | Bar title / sub | Control |
  |---|---|---|---|
  | host | viewer created it | "Your game" / "N requests waiting" or "N of M going" | Edit (pencil) and "Manage" (to `/dashboard`); wide: "Edit game" and a link to `#requests` |
  | cancelled | `status = cancelled` | "Cancelled" / the day | "Find a game"; wide: "The host cancelled this game." |
  | ended | timing expired | "Game ended" / the day | "Find a game"; wide: "This game has ended." |
  | accepted | in the lineup, or request accepted | "You're in" / day and start | "WhatsApp host" when the game has a number, else a "You're in" pill |
  | pending | request sent | "Request sent" / "<Host> will accept or decline" | "Waiting" pill |
  | declined | latest request declined | "Request declined" / "Try another game" | "Find a game" |
  | full | no spots | price / "<day> · Full" | "See open games" |
  | live | started, spots left | price / "Till <end> · N open" | "Request to join" |
  | open | otherwise | price / "<day> · N open" | "Request to join"; wide helper: "The host accepts each player. You'll get a notification." |

  Status note for non-hosts: "This game is full", "This game has ended" / "Joining is closed.", "The host cancelled this game" / "Joining is closed.".
- **Who can use it**: Public to view. Signed in to ask, answer or see the host's number. Host-only parts are decided in the browser by `game.creator_id === user.id` and again by every route on the server.
- **API routes**: Reads on load: the game and lineup (direct), `player_badges_for` (direct RPC), `GET /api/games/<id>/requests` (host: all requests; signed-in non-player: own request), `GET /api/games/<id>/tags` (only when `confirmed_tagged > 0` and signed in), `game_series_public` and the repeat's games (direct, only when `series_id`), `GET /api/games/<id>/invites` (only on `#invited`, or when the host taps Find players or arrives at `#fill`). No polling on this page except the cricket score card (30 s, tournaments section).
- **Kept on the device**: Nothing for the page itself.
- **Notes for the app**: URL format and redirects are under Sharing. The page is ISR (10 minutes, purged by the games change key), so the server copy of tagged names can be about a minute old; the browser reconciles it against the row it reads (`namedTags`). Deep-link fragments used by notifications: `#invited`, `#fill`, `#requests`.

### Creating a game (the wizard, `/game/create`)

- **What it does**: A signed-in person posts a game in three steps (Sport, When and where, Squad details) and lands on a success screen with share buttons. The host becomes the game's first player (`current_players` starts at 1 plus anyone confirmed). The date must be from today to 365 days ahead (India date); for today, start times before now are hidden. A host can create at most 10 games a day.
- **Screens and tabs**: `/game/create` (query params: `turf` and `turfName` preselect a turf, e.g. from a turf page's "Create a game here"; `draft=<sentence>` runs the describe box at once). Sticky header with a back arrow, three progress bars labelled Sport, When, Squad and "n/3".
  - **Step 1, "What are you playing?"**: eight sport tiles, each sets a default max players: Cricket 22, Box Cricket 12, Football 14, 5v5 Football 10, Basketball 10, Tennis 4, Pickleball 4, Badminton 4. Tapping one goes to step 2. Under the grid: "Or just describe it" (next feature).
  - **Step 2, "When & where?"**: Schedule group: Date row (native date input, min today; labelled "Starts" when a repeat is set; shows Today, Tomorrow, weekday or "Sat, 15 Nov"); "Start time" row opening a bottom sheet "Pick a start time" with 30-minute slots only, 6:00 AM to 11:30 PM, grouped Morning, Afternoon, Evening, Night; Duration segmented control `30m, 1h, 1.5h, 2h` (options that would end after 23:59 are hidden) showing the end time; "Repeat" row (only when repeats are on) showing "Does not repeat" or the rule. Venue group: search box "Search a turf by name…" (2+ characters, 300 ms debounce, dropdown of name and address); a chosen turf shows with "Change"; "Not on TapTurf? Add the venue" (see Typed venues). "Next" is enabled when date, start, duration and a venue are set and the repeat is valid.
  - **Step 3, "Squad details"**: summary card (sport, venue, date and time or the repeat line, plus "Next games" for a repeat); Skill level segmented control `Any, Beginner, Mid, Pro` (values `all, beginner, intermediate, advanced`, default `all`); Max players stepper 2 to 50 (never below 1 + confirmed people); switch "Turf already booked" ("Venue already booked" at a typed venue, "First game's turf booked" for a repeat); "Already confirmed (optional)" section (see that feature); Cost per person chips `Free, ₹50, ₹100, ₹150, ₹200, ₹300, ₹500` plus a Custom rupee field (default ₹100); Notes (optional, max 500, placeholder "e.g. Bring your own shoes, red jersey"); "WhatsApp number for players (optional)" with a fixed +91 and 10 digits, hint "Players see it on this game's page. Leave it empty to keep your number to yourself." (prefilled from the profile's Indian number, else the last one used on this device). Button "Post game" or "Post repeating game".
  - **Step 4, success ("Game on.")**: sport and venue; buttons "WhatsApp" (opens `https://wa.me/?text=<share text>`), "Copy link", "View my game" ("View the first game" for a repeat, plus "See all of them on the Me tab" to `/dashboard?tab=games`). For a repeat: the rule, "N games are up: <dates>", and "More go up 4 weeks ahead. Share each game; players join each one. Book the turf for each date yourself." A Live Scorer promo follows for sports the scorer knows.
- **States and empty states**: Auth loading: spinner "Loading…". Signed out: the sign-in sheet opens once automatically; behind it "Log in to host" / "Sign in to create games, invite your crew, and manage your squad." with "Log in". Time sheet with nothing left today: "No slots left today" / "Pick a future date to see start times. TapTurf slots run 6 AM to 11:30 PM." No turf match: "No turfs found for "<text>". Try a different name, or add it yourself." Submit errors come from `gameProblem`, e.g. "Pick a date from today on.", "Check the start and end time.", "Max players must be 2 to 50.", "The price must be ₹0 to ₹10,000.", "Keep the note to 500 characters.", "Enter a 10-digit mobile number for players, or leave it empty.", "Pick the turf again.", "That venue isn't listed on TapTurf any more. Pick another one.", "That's a lot for one day. Try again later.", "Your login ended. Please log in again.", "Couldn't reach TapTurf. Check your connection and try again."
- **Who can use it**: Signed in only. The server takes the host, their name and photo from the verified account.
- **API routes**:
  - `POST /api/games`: body `CreateGameBody` = `{ turf_id | (venue_name, venue_address, venue_city, venue_area?, venue_maps_url?), sport (1 to 40 chars), skill_level, max_players (2 to 50), date, start_time, end_time, price_per_player (0 to 10000, at most 2 decimals), description? (max 500), turf_booked?, host_phone? ("" or +91 and 10 digits starting 6 to 9), confirmed_names?, confirmed_extra?, confirmed_tags? }`. Body limit 8,000 bytes. Unknown keys are refused. Answers `{ r: "ok", game }`. Errors: `bad` with `field` (first bad field; `confirmed` when host + confirmed people exceed max players; `date` outside today to +365 days), `bad` with `reason: venue` (the turf is not listed), `limit` (10 a day), `unavailable` with `reason: venue_off` or `confirmed_off`.
  - `POST /api/game-series` when a repeat is set (see Repeat games).
- **Kept on the device**: `localStorage["tapturf_host_phone_v1"]`: the last 10-digit WhatsApp number given for players.
- **Notes for the app**: Constants in `lib/games/payload.ts` (`MAX_PLAYERS 50`, `MAX_PRICE 10000`, `DESCRIPTION_MAX 500`, `NOTE_MAX 300`, `DAYS_AHEAD 365`, `SKILLS`). The wizard's sport names are free text to the server; lists match the sport chip by exact name, and Ready to Play maps names by keyword (`readySportOf`). The title stored is "<Sport> Game" and an empty note is not shown (`hostNote`). The wizard only offers end times via the four durations, but the edit sheet allows any end time.

### Describing a game in words (`/api/games/draft`)

- **What it does**: The host types one sentence (English or Hinglish, e.g. "Football kal 8 baje Royal MultiSports, 14 log, 100 per head") and the wizard is filled in: sport, date, start time (snapped to the nearest half hour between 06:00 and 23:30), duration (nearest of 0.5, 1, 1.5, 2 hours), max players (2 to 40), cost (0 to 5000), skill, notes (first 200 chars) and the venue matched against TapTurf's turfs, preferring the player's city. The player still confirms every step. An AI model reads the sentence; each draft is logged in the Ask transcript.
- **Screens and tabs**: On step 1 of the wizard: "Or just describe it", a 2-row textarea (max 240 chars, rotating example placeholders), button "Fill it in" (enabled from 4 characters; Enter submits). After a draft, a note shows the model's reply plus "Still to pick: the sport, the day, the time, the venue." or "Check each step and you're set."; when the named turf was not found, "If <name> isn't on TapTurf, tap "Add the venue" under the search." The wizard jumps to step 2 when a sport was found.
- **States and empty states**: Busy spinner on the button. Errors shown under the box: "I couldn't make a game out of that. Try: Box cricket Saturday 7pm at Hindu Gymkhana, 10 players, 150 each." (422), "I couldn't read that right now. Try again in a moment." (502), "Too many requests, try again in a few minutes" (429), fallback "Couldn't read that. Try again."
- **Who can use it**: Signed in in practice, but the server only checks that `uid` is shaped like a UUID: it does not verify a token on this route. Abuse is capped by the Ask per-IP budget.
- **API routes**: `POST /api/games/draft` body `{ text, city?, uid }` (also `GET` with `q`, `city`, `uid` query params). Answers `GamePrefill` = `{ sport, date, startTime, duration, maxPlayers, costPerPerson, skill, turf: { id, name } | null, turfName, notes, reply }` with `Cache-Control: private, no-store`. Errors: 503 `{ error: "not_configured" }` (no AI key), 400 "text is required" (under 4 chars), 401 `{ error: "sign_in" }` (no valid `uid`), 429, 422, 502. The city used for venue matching is `city` from the body, else the `tt_city` cookie.
- **Kept on the device**: Nothing.
- **Notes for the app**: Send the user's account id as `uid` and their city id as `city`. The Ask chat links here with `/game/create?draft=<sentence>`.

### Venues not on TapTurf (typed venue)

- **What it does**: When the turf is not listed, the host types the venue: name and address are required, area and a Google Maps link are optional, and a city (suggested from the live city list, any town accepted as typed). The game then has no `turf_id`; nothing is added to the turfs list. Text rules block phone numbers, links and emails in the name, address, area and city.
- **Screens and tabs**: In the wizard's Venue group and in the edit sheet: "Not on TapTurf? Add the venue" / "Type its name and address", also offered inside the search dropdown as "Not listed? Add "<text>" as the venue". Form "Add a venue that isn't on TapTurf": Venue name, Address, Area (optional), City (combobox), Google Maps link (optional, hint "In Google Maps, open the place, tap Share, then Copy link, and paste it here."), buttons "Use this venue" and "Cancel", footer "For bookings, contact the venue directly." The chosen venue shows name, address, place and "Not on TapTurf" with "Change". On the game page: "Not on TapTurf: the host added this venue and books it.", "Open in Maps" (the host's link, else a search), and an approximate map noted "Approximate: Google's match for the address the host typed." when there is no host link.
- **States and empty states**: Field errors appear after a field is left or on "Use this venue". Server words: "Check the venue's name: 2 to 80 characters, no phone number, link or email.", "Check the address: 5 to 200 characters, no phone number, link or email.", "Check the area: up to 60 characters, no phone number, link or email.", "Check the city.", "Paste the link Google Maps gives you (Share, then Copy link), or leave it empty." Before the database file: the option is hidden and the server answers `venue_off` ("Venues that aren't on TapTurf can't be added just yet. Pick a TapTurf turf for now.").
- **Who can use it**: Signed-in hosts.
- **API routes**: The venue keys ride on `POST /api/games`, `PATCH /api/games/<id>` and `POST /api/game-series`. A body has either `turf_id` or venue keys, never both; a typed venue needs `venue_name`, `venue_address`, `venue_city`.
- **Kept on the device**: Nothing (the city starts from the `tt_city` preference).
- **Notes for the app**: Limits in `lib/games/otherVenue.ts` `VENUE_LENGTH` (name 2 to 80, address 5 to 200, area up to 60, city 2 to 60, maps URL up to 300). The Maps link must be https on `maps.app.goo.gl`, `goo.gl/maps`, `google.com/maps` or `maps.google.com` (`isMapsUrl`). `venue_city` is a city id when known, else the host's words.

### Repeat games (series)

- **What it does**: In the create flow the host can make the game repeat: weekly on chosen weekdays every 1 to 4 weeks, or monthly on the same date or the nth (or last) weekday; ending never (runs up to 365 days), on a date, or after N games (2 to 52). A repeat puts up ordinary games, each joined on its own: games go up 28 days ahead, at most 8 not yet played, and always at least the next one. A daily database job (`game-series-fill`, 00:07 UTC, about 5:37 AM India time) tops them up. A host can run 3 repeats at once. The host books the turf for each date. Lists show a repeat once (its soonest game, chip "Repeats").
- **Screens and tabs**:
  - Wizard step 2 "Repeat" row opens the "Repeat" sheet: radio "Does not repeat", "Weekly" (hint "On the days you pick, every 1 to 4 weeks"; "Every" Week / 2 weeks / 3 weeks / 4 weeks; day buttons M T W T F S S, at least one), "Monthly" (hint "The same date, or a weekday such as the first Sunday"; choices derived from the first date, e.g. "On the 14th", "On the second Saturday", "On the last Saturday"); "Ends": "Never" ("Runs up to a year. Stop it any time."), "On a date" (date input, default first day + 56 days, max first day + 365), "After a number of games" (stepper, default 8); note "Each game goes up 4 weeks ahead and players join each one. For bookings, contact the turf directly for each date."; live summary ("Every Tue and Thu, 7 to 8 PM, until 20 Dec") and "Next: <up to 4 dates>"; "Done".
  - Game page, for any game of a repeat: card "Repeats every Tue and Thu" (or "Repeated ..." once stopped, "No more games are going up."), "Join each game on its own.", "Next games" with up to 4 links; host: "Stop repeating".
  - "Stop repeating?" sheet (game page and Me tab): "No new games will go up for this repeat (<rule>)."; "Stop, keep the games already up" ("They stay on, and players can still join them."); "Stop and cancel the N games not played yet" ("Their players and anyone waiting to join are told."); "Keep repeating".
  - Me tab Games: section "Repeating · N" with each repeat's sport, venue, summary, "Next <date> · N games up", and "Stop repeating".
- **States and empty states**: Repeat row hidden until `GET /api/game-series` says `ready`. At 3 running: the row is disabled with "You have 3 repeating games running. Stop one on the Me tab to start another." Invalid rule: "That repeat ends before a second game." / "Check how it repeats." Saved but nothing went up: "Your repeat is saved, but its first game couldn't go up yet. It goes up within a day: see it on the Me tab." Server words: `many` "You have 3 repeating games running. Stop one from the Me tab to start another."; `not_ready` "Repeating games aren't on yet. Post this as a single game for now."; field words "Repeat every 1 to 4 weeks.", "Pick at least one day of the week.", "Pick the monthly day again.", "Check when it ends: at least 2 games, within a year of the first."
- **Who can use it**: Signed-in hosts; stop is host only (`not_host`). Anyone can read a repeat's rule on its games' pages.
- **API routes**:
  - `POST /api/game-series`: body `{ game: CreateGameBody, repeat: { rule, ends } }` (only those two keys; 10,000 bytes). `rule` = `{ freq: "weekly", interval: 1..4, days: [0..6 unique, 0 = Sunday] }` or `{ freq: "monthly", by: "date", day }` or `{ freq: "monthly", by: "weekday", nth: 1..4 | -1, weekday }`; a monthly rule must fall on the first date. `ends` = `{ type: "never" }` | `{ type: "on", date }` | `{ type: "after", count: 2..52 }`. Answers `{ r: "ok", series, games: Game[] (soonest first), made }`. Errors: `bad` with field `repeat | rule | interval | days | month | ends` or any create field; `not_allowed` reason `many`; `unavailable` reason `not_ready`.
  - `GET /api/game-series`: `{ ready: boolean, series: GameSeries[] }` newest first; each has `id, turf_id, venue_*, sport, skill_level, max_players, start_time, end_time, price_per_player, rule, starts_on, ends, active, ended ("stopped" | "done" | null), stopped_at, created_at, upcoming, unstarted, next: { id, date, start_time } | null`.
  - `POST /api/game-series/<id>/stop`: body `{ cancel: boolean }` (exactly that key). Answers `{ r: "ok", series, cancelled }`.
  - Direct RPC `game_series_public(p_ids)` (anon key): `id, rule, starts_on, ends, start_time, end_time, active` for up to 50 ids.
- **Kept on the device**: Nothing.
- **Notes for the app**: Constants in `lib/games/repeat.ts`: `MAX_EVERY 4`, `MAX_GAMES 52`, `SERIES_DAYS 365`, `AHEAD_DAYS 28`, `AHEAD_GAMES 8`, `MAX_RUNNING 3`. The preview maths (`seriesDays`, `nextDays`, `monthlyChoices`, `repeatLabel`) is pure and shared test cases are in `lib/games/repeat.cases.json`: port it rather than re-derive it. Weekly intervals count weeks from the Monday of the first game's week. Confirmed names and the "+N" are copied to every game of the repeat; tags apply to the first game only. An edit changes one game only. Repeats have no legacy fallback.

### Editing a game, moving it, and cancelling

- **What it does**: The host edits date, start and end time, max players, price, skill level, turf booked and the confirmed people, and can move the game to another venue in the same save. Players and people with a waiting request are told of a move ("Asha moved Football on Sat 7 Nov to Dribble Den, Begur") and of a new date or start time. Max players cannot go below the people already in. Once the updates feature is on, the original note is no longer edited: the host posts an update instead. Cancelling sets status `cancelled` and tells players and waiting requests.
- **Screens and tabs**: "Edit game" sheet (pencil in the bar, "Edit game" on the wide card). Fields in order: Venue (hidden once the game is over or cancelled): current venue with "Change venue", which opens a search ("Turf name or area…"), a list of the nearest other venues for the sport with straight-line distance ("Straight-line distance from <venue>, not by road."), and "Not on TapTurf? Add the venue"; a staged pick shows "New venue", "Was <old>", Undo, and asks "Is <venue> booked?" (Not yet / Yes, booked); Date; Start time; End time (free time inputs); Max players; Price per player (₹); Already confirmed section; Skill level select (All levels, Beginners, Intermediate, Advanced); either "Something to tell the players?" with "Post an update" or, before updates exist, "Note for players"; checkbox "Turf booked" ("Players see this on the game page"); "Save changes"; at the foot "Delete game" or the line why not.
- **States and empty states**: Save errors from `gameProblem`: "N players are in already: max players can't be fewer." (`too_few`), "Only the host can do that.", "This game is over or cancelled.", "This game isn't on TapTurf any more.", "That venue isn't listed on TapTurf any more. Pick another one.", "Something there doesn't look right. Check it and try again." Venue picker: "No turfs found. Try a different name, or add it yourself.", "Couldn't load nearby turfs. Search by name above.", "None other within <N> km. Search by name above."
- **Who can use it**: Host only (server checks `creator_id`).
- **API routes**:
  - `PATCH /api/games/<id>`: body `GameChanges`, any of `date, start_time, end_time, max_players, price_per_player, description, turf_booked, skill_level, turf_id (a move), venue_* (a move to a typed venue, all at once), confirmed_names, confirmed_extra, confirmed_tags (usernames), confirmed_untag (waiting tag ids)`. Empty body is `bad` field `body`. `description` is silently dropped when the database has updates. Answers `{ r: "ok", game, notified }`.
  - `POST /api/games/<id>/cancel`: body `{}`. Answers `{ r: "ok" }`; already cancelled also answers ok; `not_allowed` reason `closed` for a game that is not open or full; `not_host`.
- **Kept on the device**: Nothing.
- **Notes for the app**: No page on the website calls `POST /api/games/<id>/cancel` today (`cancelGameCall` exists in `lib/games/client.ts` but nothing uses it). A host calls a game off by deleting it (which cancels first) or by stopping a repeat with cancel. The route works and the app may offer a plain Cancel. The web sends every editable field on each save, not a diff (except confirmed people, sent only when changed).

### Deleting a hosted game

- **What it does**: "Delete" means: call the game off if it has not started (players and waiting requests get the usual cancelled notice and email, tagged players still to answer get an in-app notice), then hide it from everyone. The row is kept with `removed_at` set; nothing reads it again. A game that has started or is over can be deleted only when no other account was a player in it, because it counts on their Passports. One game of a repeat deletes only that game and the repeat never puts that date up again. It cannot be undone from the app.
- **Screens and tabs**: "Delete game" at the foot of the edit sheet and under each hosted row on the Me tab's Games list. Both open the "Delete this game?" sheet, which first asks the server what would happen and shows: the game line ("Football · Sat 21 Nov, 7 PM · Kings Turf"); who is told, e.g. "3 players and 1 waiting request will be told it's off." or "Nobody else is in it yet, so there is nobody to tell."; for typed friends "TapTurf can't tell the 2 friends you added by name: let them know yourself."; "It comes off TapTurf at once: the lists, its page and its share link."; for a played game "It leaves your Passport too: it stops counting toward your games, streak and medals, so a medal can go with it."; for a repeat "Only this one game is deleted. The rest of the repeat stays as it is."; "You can't undo this from the app."; buttons "Delete game" and "Keep game". After deleting from the game page the host lands on `/dashboard?tab=games&deleted=<told>`, which shows "Game deleted. 4 people were told it's off." (or "Game deleted.") for 8 seconds and removes the query.
- **States and empty states**: Checking: "Checking who is in this game…". Check failed: "Couldn't check this game. Please try again." with "Close". Refused (played with others): "It can't be deleted: other players were in it, and it counts on their Passports." with "Close"; where the page can tell beforehand it shows that line instead of a button, and the Me tab says once over past games "Games other players were in can't be deleted: they count on those players' Passports." Already called off: "It's already called off, so nobody is told again." Before the database file: no button anywhere; routes answer `remove_off` "Deleting a game isn't available yet."
- **Who can use it**: Host only.
- **API routes**:
  - `GET /api/games/<id>/removal`: `{ can, state: "upcoming" | "off" | "played", players, requests, tags, repeat }` (counts of other accounts). Changes nothing.
  - `DELETE /api/games/<id>`: `{ r: "ok", state, told }`. Errors: `not_allowed` reason `others` with `players`; `not_host`; `gone`; `unavailable` reason `remove_off`. Deleting an already hidden game answers ok.
- **Kept on the device**: Nothing.
- **Notes for the app**: Whether to offer the button is `removeOffer` in `lib/games/remove.ts` (needs the `removed_at` key on the row; a started game with other joined players is "blocked"; the count comes from the lineup or `joinedOnTapTurf`). All sheet lines come from `removeLines`. The deep link `/dashboard?tab=games&deleted=<n>` is the web's hand-off; the app needs its own.

### Join requests

- **What it does**: A signed-in player asks to join with an optional note (max 300 characters). The host is notified and accepts or declines; the player is notified either way. Accepting adds the player to the lineup and recounts the spots. A player can take back a pending request (kept as `withdrawn`, never listed again) and can ask again after a decline or withdrawal (the same row is reused). Nobody joins without the host's yes, except through a tag or an invitation.
- **Screens and tabs**: Player: "Request to join" in the bar or side card, or the dashed "Your spot?" chip in the lineup; signed out, either opens the sign-in first. Sheet "Request to join": "<Host> will see your request and can accept or decline it. You'll get a notification either way.", textarea "Add a note for <host> (optional)", "Send request". Host: section at the top of their game page "N people want to join" / "Accept to add them to the lineup. They get a notification either way." with a card per pending request (photo, name, verified tick, "Asked <time ago>", the note, "Decline" and "Accept"). Me tab Requests lists both sides (see Me tab).
- **States and empty states**: Statuses: `pending`, `accepted`, `declined`, `withdrawn`. Player's page state after sending: "Request sent" / "Waiting"; after a decline: "Request declined" / "Try another game"; after acceptance: "You're in". Host with no pending: "Join requests" / "No requests waiting." (the section shows only when the game has any request). Refusals: `own` "This is your own game."; `closed` "This game is over or cancelled."; `joined` "You're already in this game."; `pending` "You already have a pending request."; `full` "This game is full."; `answered` "This request was already answered. Refresh to see it."; `limit` "That's a lot for one day. Try again later."; note too long "Keep the note to 300 characters."; fallback "Couldn't send your request. You may have asked already." Accept errors show for 4 seconds.
- **Who can use it**: Signed in. Only the game's host can answer; only the requester can withdraw.
- **API routes**:
  - `POST /api/games/<id>/requests`: body `{ note }` (string or null, trimmed, max 300; 2,000 bytes). Answers `{ r: "ok", request: { id, status, created_at } }`. Allowed while the game is open or full-status and not over; refused when the lineup is full. Limit: 30 sends a day per player.
  - `GET /api/games/<id>/requests`: host gets `{ host: true, requests: [{ id, game_id, user_id, note, status, requester_name, requester_avatar, created_at, responded_at }] }` (every request except withdrawn, never a phone number); anyone else gets `{ host: false, mine: { id, status } | null }`.
  - `PATCH /api/game-requests/<id>`: body `{ action: "accept" | "decline" }`. Answers `{ r: "ok", status, current_players }`. Errors: `not_host`, `answered` (with `status`), `closed`, `full`, `gone`.
  - `DELETE /api/game-requests/<id>`: the requester withdraws a pending request. `{ r: "ok" }`.
  - `GET /api/game-requests?mine=1`: `{ requests }` the caller sent. `GET /api/game-requests?incoming=1`: pending requests on games the caller hosts. Neither parameter: `bad`.
- **Kept on the device**: Nothing.
- **Notes for the app**: The host's view refreshes requests, game and lineup after each answer; there is no polling or realtime. Request rows carry a copy of the requester's photo from when they asked; the web re-reads current photos from `users` (direct read). A request row has only the game id, so links from it use `/game/<uuid>` (which redirects).

### "Already confirmed": typed names, "+N" and tagged players

- **What it does**: The host can say who is in before anyone joins on TapTurf, in three ways that each take a spot at once: names typed by the host (up to 20, each 1 to 20 characters, letters, spaces, dot, hyphen, apostrophe only, no digits, no links), people without a name ("+N", 0 to 30), and tagged TapTurf players (up to 20, only people with "Let others find and tag me" on, never the host or someone already in). `current_players` counts the host, joined players and all three. Typed names appear only on the game page; they are not accounts and get nothing. A tagged player is listed on the page at once by name and photo, gets one in-app notification, and can tap "I'm in" (becomes a normal player) or "Remove me" (before the start only; frees the spot and that host cannot tag them on that game again). The host can untag. The host hears each answer in the app. An unanswered tag stays on the lineup through kickoff but is never a player; afterwards the Passport asks "Did you play?".
- **Screens and tabs**:
  - The section (same component in the wizard's step 3 and the edit sheet): title "Already confirmed (optional)", hint "Friends who are in already, from your group. They take spots, so players see how many are really left."; one text field (placeholder "Friend's name") that adds a typed name ("Add name" or Enter) and doubles as a player search: on focus it loads the host's Played with people who have a public username, and from 2 characters (300 ms debounce) adds search hits; rows show name, "@username", "played with you" and "Tag"; chips for names (removable), new tags ("Tagged"), waiting tags ("Waiting", with untag); stepper "More without names" "+N"; a line "6 of 10 going · 4 spots left for others." or "…: the game will show as full." or the over-limit alert; footnote "Names show on the game page. A TapTurf player you tag gets a notification and can take themselves off." plus, for a repeat, "Names and the count go on every game of this repeat. Tags are for the first game only."
  - Lineup on the game page: after the players, under "Confirmed with <host>" ("Added by <host>" once over): dashed name chips, tagged players with photo and a link to `/u/<username>` (and "You" on the viewer's own), then "+N more". The host sees their waiting tags marked "Waiting" or "Hidden" (counted, not named).
  - Tagged player's card on the game page: "You're on the list" with "<Host> added you to this game, and your name shows in the lineup. Tap I'm in to confirm, or remove yourself: your name comes off at once." and buttons "I'm in" / "Remove me". (A tag made before the "shown" database file reads "Are you in?" with "Yes, I'm in" / "Not me".) The same two buttons are on the notification in the Alerts tab.
  - After the game: on the game page "<Host> added you to this game. Did you play? Confirm it on your Passport" (to `/dashboard?tab=passport`); the Passport's card "You were tagged in these games. Did you play?" with "Yes, I played" / "No, I didn't" per game (10 shown, then Show more; games up to 90 days old).
- **States and empty states**: Name errors: "Type a first name or nickname.", "Keep it to 20 characters: a first name or nickname is enough.", "No numbers here: the game page is public. A first name or nickname is enough.", "No links here. A first name or nickname is enough.", "Letters only: a first name or nickname."; full: "That fills the game. Raise max players to add more."; over: "That's N people for M spots. Raise max players, or confirm fewer." Answer results: "You're in. See you at the game.", "Done. You're off this game.", "This tag isn't there any more." (`gone`), "This game has started or is off." (`closed`). Played answers: "Added to your Passport.", "Done. You're off that game.", "That one is already answered.", "That game can't be confirmed any more." Server field words: "Check the names: a first name or nickname each, letters only, up to 20 characters.", "Check how many more are confirmed: 0 to 30.", "Couldn't tag those players. Pick them again.", "Couldn't untag that player. Refresh and try again." Before the database file: the section is hidden; routes answer `confirmed_off` "Adding confirmed players isn't on just yet. Post the game without them for now."
- **Who can use it**: The host adds and removes. A tagged player answers their own tag. Player search is for signed-in callers and returns only people who allow tagging.
- **API routes**:
  - Create and edit carry `confirmed_names: string[]`, `confirmed_extra: number`, `confirmed_tags: string[]` (public usernames, `^[a-z][a-z0-9_]{2,19}$`), and on edit `confirmed_untag: string[]` (waiting tag ids).
  - `GET /api/games/<id>/tags`: host gets `{ host: true, tags: [{ id, name, photo, u, shown? }] }` (tagged players still to answer); anyone else `{ host: false, mine: "pending" | null, shown? }`. Before the file: `{ host: false, mine: null }`.
  - `POST /api/games/<id>/tags`: body `{ answer: "yes" | "no" | "played" | "not_played" }` (exactly that key). `yes`/`no` before the game; `played`/`not_played` once it is over. Answers `{ r: "ok", status: "yes" | "no", current_players }`. Errors: `gone`, `closed`, `full` and the usual ones.
  - `GET /api/players/search?q=<text>`: `{ players: [{ u, name, photo, v? }] }`, up to 8, by username prefix or name; `q` under 2 characters (after a leading `@`) answers an empty list; over 30 characters is `bad`. Signed in only; 120 a minute per network.
  - The Played with list for the picker comes from `GET /api/me/passport` (`playedWith`, profile section). The "Did you play?" list is `tagged` in the same answer.
- **Kept on the device**: Nothing.
- **Notes for the app**: Limits in `lib/games/confirmed.ts`: `NAME_MAX 20`, `NAMES_MAX 20`, `EXTRA_MAX 30`, `TAGS_MAX 20`, `TAGS_PER_DAY 50` (tag notifications a host can send in a day). CLAUDE.md adds, in SQL: 20 waiting tags a game, one player told about one game at most 3 times (not confirmed in code). `confirmedLimits` gives the room and the minimum max players. Names never appear in list rows, the share card, emails or JSON-LD. Tagged names for other viewers come only from the server render (see "How game data is read"): everyone else must fall back to "+N more" (`moreChip`). A player who said "I'm in" after the start via "Yes, I played" unlocks no WhatsApp number through that game.

### Ready to Play (mark yourself available)

- **What it does**: A signed-in player says they are free to play: one city, 1 to 3 sports (football, cricket, badminton, pickleball, tennis, basketball, volleyball), up to 3 localities chosen from that city's listed turfs' areas (none means anywhere), a run of days (Today, Tomorrow, This weekend, Next 7 days: never more than 6 days ahead) and parts of the day (Morning 5 am to 12 pm, Afternoon 12 to 4 pm, Evening 4 to 8 pm, Night 8 pm onwards; none means any time). One row per account; it expires by itself after its last day (India date) and "Turn off" ends it at once. At most 10 changes per India day. Anyone can see how many players are ready per city and per sport, numbers only. Who they are is read only by the host of an open game in that city and sport (next feature).
- **Screens and tabs**: On `/games`, a band under the heading: title "Ready to Play"; one line that starts as "Say when you're free and hosts with open spots can invite you." and becomes the real count, e.g. "12 players are ready to play in Pune this week" with per-sport counts ("Football 7 · Cricket 5"), or across India "N players are ready to play this week, across K cities" with the top four cities; button "I'm ready to play". When the player is ready: "You're ready to play", their line ("Football · Evenings · Today to Sun 7 Dec · Baner, Aundh"), "Change" and "Turn off". Sheet "Ready to play?": "Tell hosts when you're free. If a game has an open spot, its host can invite you."; City select (live cities); Sports chips ("Up to 3"); When chips ("This weekend" is not offered on a Sunday); Time of day chips ("Leave all off for any time"); "Where in the city" chips with "Anywhere" and a search box when the city has more than 10 localities ("Up to 3 localities, or leave it as anywhere"); privacy line "Hosts of open games in your city and sport see your first name, localities and timings, and can invite you. Never your photo or number. You can turn it off any time." plus "It turns off by itself after <day>."; button "I'm ready".
- **States and empty states**: Zero ready: "Nobody has said they're ready in <City> yet" with "Be the first: hosts with open spots can invite you." (all India: "Nobody has said they're ready yet"). No localities: "No localities to pick here yet: you'll be ready anywhere in the city." Loading localities: "Loading localities…". Saved: "You're marked ready." Turned off: "Turned off. Hosts no longer see you as ready." Errors: "Pick a city.", "Pick 1 to 3 sports.", "Pick up to 3 localities from the list.", "Pick the times of day again.", "Pick the days again.", "You've changed this a lot today. Try again tomorrow." (`limit`), "Ready to Play isn't available yet." (`off`), "That didn't save. Check your connection and try again." Signed out: tapping the button adds `?ready=1` to the address and opens the sign-in; the form opens on return.
- **Who can use it**: Counts and areas are public. Setting, reading and turning off need a sign-in (`liveSigner` verifies the Bearer token; 401 `{ r: "login" }`).
- **API routes**:
  - `GET /api/ready`: `{ ready: Ready | null, last: Ready | null, on }` where `Ready = { city, sports[], areas[], from, to, bands[], at? }`; `ready` only while it still counts; `last` prefills the form; `on: false` before the database has the feature.
  - `POST /api/ready`: body `{ city, sports, areas, from, to, bands }`. Answers `{ r: "ok", ready }` 200; `{ r: "bad", field? }` 400 (`field` in `city, sports, areas, bands, when`); `{ r: "limit" }` 429 (10 a day in the database, plus 12 in 10 minutes per instance); `{ r: "off" }` 503; `{ r: "unavailable" }` 503; `{ r: "login" }` 401.
  - `DELETE /api/ready`: `{ r: "ok" }` 200, else `{ r: "off" | "unavailable" }` 503.
  - `GET /api/ready/counts`: `{ on, cities: [{ city, n, sports: { football: 3, ... } }] }`, cities with at least one ready player, most first. Public, `Cache-Control: public, max-age=60, s-maxage=60, stale-while-revalidate=120`, one database read a minute at most. Failure: 503 with `Retry-After: 30`.
  - `GET /api/ready/areas/<city>`: `{ areas: string[] }`, up to 80, the localities with most turfs first. Public, cached a day at the CDN (`max-age=3600`). 400 `{ error: "bad" }` for a slug that is not a live city; 503 on a failed read.
- **Kept on the device**: Nothing (the `?ready=1` query parameter carries the intent across the sign-in).
- **Notes for the app**: Rules, limits and every word are in `lib/ready/ready.ts` (`READY_LIMITS { sports 3, areas 3, days 7, setsPerDay 10 }`, `whenChoices`, `checkDraft`, `readyLine`, `countWords`), with shared cases in `lib/ready/cases.json`. `from` must be today or later and `to` at most today + 6 (India). A game's sport maps to a Ready sport by keyword (`readySportOf`: "Box Cricket" is cricket, "5v5 Football" is football, table tennis maps to nothing). Not done on the web: counts on city or sport pages, a notification or email of its own.

### Host invites: ready players and earlier players

- **What it does**: The host of a game that is open, has not started and has a spot free can find players and invite them: people who said they are ready in the game's city and sport, and people who played in the host's own games in the last 180 days. A ready player appears as a first name and last initial with localities and timings, never a photo, number or username; an earlier player has their photo (they were in the host's public lineup). An invitation holds no spot and is one in-app notification. "I'm in" makes the player a player at once while a spot is free; "Can't make it" ends it; the host is told either way. An unanswered invitation simply stops counting when the game starts.
- **Screens and tabs**: Host, on their game page: card "Fill your N open spots" (`#fill`), lead "Invite players to this game. An invite holds no spot: the first to say they're in take the open spots.", button "Find players" (nothing is read until tapped, or the page is opened at `#fill`). Then: "Ready to play in <City>" with rows (initials avatar, name, "Evenings · Today to Sun 7 Dec · Baner", tags "Free at this time" and "Picked this locality", "Invite"); "Played with you before" with rows (photo, name, "3 games with you · last on Sat 22 Nov", "From this repeat", "Invite"); "Invited" list with each person's status ("Waiting", "In", "Can't make it"); footer "N invites waiting. You can send K more today." Invited player, on the game page opened from the alert (`#invited`): card "You're invited" / "<Host> invited you to this game. Say you're in to take a spot, while one is free." with "I'm in" and "Can't make it"; for a regular's invitation also "Leave the regulars". The same two answers are on the notification in the Alerts tab.
- **States and empty states**: "Finding players…"; failed: "That didn't go through. Check your connection and try again." with "Try again"; feature absent: "Invites aren't available yet."; no ready players: "Nobody has said they're ready for this sport here right now."; no earlier players: "Nobody yet. Players from your earlier games will show here."; reasons the lists are closed: "This game has started or is off, so nobody can be invited.", "This game is full. Raise the number of players to invite more.", "Ready to Play doesn't cover this sport yet.", "This game is at a place TapTurf has no city for, so there are no ready players to show." Send refusals (`sendProblem`): "They're already in this game.", "They've already asked to join: accept their request above.", "You've already added them as confirmed.", "They took themselves off this game's list.", "They've already been invited to this game.", "They said they couldn't make one of your games. You can invite them again 14 days after that.", "They haven't answered your invite to another game yet.", "You've invited them 2 times this week. Try them next week.", "They've had a few invites today. Try them tomorrow.", "They're no longer on this list.", "10 invites are already waiting on this game. Wait for some answers first.", "You've sent 20 invites in the last day. You can send more tomorrow.", "That's a lot of invites at once. Give it a minute." Player answers: "You're in. See you there.", "Thanks for letting the host know.", "This game filled up before you answered. If a spot opens you can still say you're in." (`full`, the invitation stays), "This game has started or was called off.", "That invite is no longer open."
- **Who can use it**: The host for the lists and sending; the invited player for answering. Both signed in (`liveSigner`).
- **API routes**:
  - `GET /api/games/<id>/invites`: host gets `{ on, host: true, open, why: "closed" | "full" | "sport" | "city" | null, spots, waiting, left, ready: [{ ref, name, areas, from, to, bands, fits, near }], past: [{ ref, name, photo, games, last, series }], invites: [{ name, photo, status: "pending" | "yes" | "no", source: "ready" | "past" | "squad", at }] }`; anyone else `{ on, host: false, mine: { source, by } | null }`. Errors: 404 `{ error: "not_found" }`, 429 `{ error: "slow" }` (30 reads a minute per account), 503.
  - `POST /api/games/<id>/invites` with `{ kind: "ready" | "past", ref }`: the host invites one player by the handle a list gave. `{ r: "ok", waiting, left }` 200; `{ r: "no", why }` 409 (`why` in `own, gone, joined, asked, tagged, declined, invited, cool, waiting, often, busy`); `closed | full | away` 409; `many | limit | slow` 429; `not_host` 403; `gone` 404; `bad` 400; `off | unavailable` 503; `login` 401.
  - `POST /api/games/<id>/invites` with `{ answer: "yes" | "no" }`: the invited player's answer. `{ r: "ok", status, current_players }` 200; `full | closed` 409; `gone` 404; `slow` 429; `bad` 400; `off | unavailable` 503; `login` 401.
- **Kept on the device**: Nothing.
- **Notes for the app**: Limits in `lib/ready/invites.ts` `INVITE_LIMITS` (enforced in SQL): 10 of a host's invitations waiting on one game, 20 sent by a host in 24 hours, 3 reaching one player in 24 hours, 2 from one host to one player in 7 days and one waiting at a time, 14 days after a "no" before that host can invite (or see) that player again, earlier players from the last 180 days, lists of 30, invited list of 40. `ref` handles are opaque and change each time a player sets Ready. The lists are read lazily on purpose: do not read them on every page view.

### Regular squads and replacement discovery (repeats)

- **What it does**: The host of a repeat keeps up to 30 regulars, picked from the people of their earlier games; each is told once when added. An hourly job (every hour at :07, active only 8 am to 10 pm India time) asks the regulars who are not yet in about the repeat's next game when it is within 72 hours and has a spot free, and reminds once 12 hours later when the game is within 24 hours. Those invitations do not count against the host's invite limits. A regular can leave; then that host cannot add them to any of their repeats again. Replacement discovery: the same job tells a host, at most once per game and twice a day, when a game 2 to 24 hours away has open spots and at least one invitable player is ready, with the real numbers; that alert and a "can't make it" alert both open the game at `#fill`.
- **Screens and tabs**: Host, on a game of their repeat, under the repeat card: "Regulars" with "N of 30", lead "Your regulars are asked 3 days before each game whether they're in, and reminded once the day before. It holds no spot for them.", button "Manage regulars" (nothing read until tapped). Then the regulars as chips with a remove button, and "Add from your earlier games" rows (photo, name, "N games with you", "Played this repeat", "Add"). Regular's side: "Leave the regulars" on the invitation card.
- **States and empty states**: "Loading regulars…"; "No regulars yet."; "Nobody to add yet. People who play in your games will show here."; stopped repeat: "This repeat has stopped, so it takes no new regulars."; absent: "Regulars aren't available yet."; problems: "They left your regulars, so they can't be added again.", "They said they couldn't make one of your games lately. Try again in a couple of weeks.", "A repeat can have 30 regulars.", "That's a lot of regulars added today. Add more tomorrow.", "They're no longer on this list."; after leaving: "You've left the regulars. You won't be asked about this host's repeat games again."
- **Who can use it**: The repeat's host manages; a regular can only leave. Signed in.
- **API routes**:
  - `GET /api/game-series/<id>/squad`: host gets `{ on, host: true, active, max, squad: [{ ref, name, photo }], can: [{ ref, name, photo, games, series }] }`; anyone else `{ on, host: false, mine: boolean }`. 404, 429 `slow`, 503 as for invites.
  - `POST /api/game-series/<id>/squad`: body exactly one of `{ add: ref }`, `{ remove: ref }`, `{ leave: true }`. `{ r: "ok" }` 200; `{ r: "no", why: "own" | "left" | "cool" }` 409; `many | away | closed` 409; `limit | slow` 429; `not_host` 403; `gone` 404; `bad` 400; `off | unavailable` 503; `login` 401.
- **Kept on the device**: Nothing.
- **Notes for the app**: `SQUAD_MAX 30` (`lib/ready/squads.ts`); a host adds at most 40 regulars in 24 hours (CLAUDE.md; enforced in SQL). The job and its notification types (`game_squad_invite`, `game_squad_reminder`, `game_squad_added`, `game_squad_left`, `game_fill_nudge`) are database-side; the app only needs to render and answer them. Not done on the web: a player leaving a game they already joined (there is no such button).

### Players bar and "Filling fast"

- **What it does**: A thin progress bar of `current_players` of `max_players` on the game page's lineup, on every game card, on the home's open-games rows and the signed-in home's rows. A label is shown only when true: "Full"; "Almost full: N spots left" at 1 or 2 spots left in a game at least 60% full; "Filling fast" when players really joined quickly. A slow game says nothing. Nothing is shown once a game has started, is over or is cancelled.
- **Screens and tabs**: Game page: the bar under "N of M going", and a line such as "Filling fast · 3 joined in the last 24 hours" or "Almost full: 2 spots left · Filling fast". Cards and tiles: the bar with a small label beside it.
- **States and empty states**: Colours: accent normally, hot when almost full, grey when full or over. The fill animates once when it scrolls into view and a filling-fast bar has a slow sheen; neither under reduced motion. Screen readers get "7 of 14 players going, 7 spots open. Filling fast."
- **Who can use it**: Public.
- **API routes**: None. No database read of its own.
- **Kept on the device**: Nothing.
- **Notes for the app**: All thresholds are `FAST` in `lib/games/progress.ts`: on the game page, 3 or more players (2 in a game under 10 spots) joined in the last 24 hours, the host left out (from `game_participants.joined_at`); on a card (no lineup), the game was posted at most 48 hours ago, is at least half full and that many joined on TapTurf besides the host (`joinedOnTapTurf` = current minus the host minus confirmed names, "+N" and waiting tags). Confirmed people move the bar but never the speed. The bar shows at least a 4% sliver when anyone is in. Never put these words in titles, share images or notifications.

### The host's Updates

- **What it does**: The host posts short updates (1 to 300 characters) on their game; each shows on the game page with "2 h ago" and the India date and time, newest first. The note written with the game is the first entry ("Posted with the game"). Nothing is edited; the host can remove an update. Limits: 20 updates on a game, 10 posts per game per day (a removed one still counts), only while the game is open and not over. Each post sends one in-app notification ("Asha: Turf booked, please bring bottles") to the game's players, people with a waiting or accepted request and tagged players still to answer.
- **Screens and tabs**: Host card on the game page: with only the original note, a quote titled "A note from <host>" ("Your note" for the host); otherwise a list "Updates from <host>" ("Your updates"), each with the time and, for the host, "Remove". Host: button "Post an update" (also reachable from the edit sheet's "Something to tell the players?"). Sheet "Post an update": textarea (placeholder "Turf booked, bring a dark tee…"), a counter "n/300", hint "Players in the game and anyone waiting on a request get a notification. Updates show on the game page with the time.", button "Post update".
- **States and empty states**: Host with nothing posted: "No updates yet. Post one when something changes: the turf is booked, what to bring." Players see nothing when there is nothing. Errors: "Write the update first.", "Keep it to 300 characters.", server "Write the update: up to 300 characters.", `updates_full` "This game has 20 updates, the most it can have. Remove one to post another.", `updates_off` "Updates aren't on just yet. Try again in a little while.", `limit` "That's a lot for one day. Try again later.", `closed`.
- **Who can use it**: Host posts and removes; everyone reads.
- **API routes**:
  - `POST /api/games/<id>/updates`: body `{ text }` (exactly that key; 2,000 bytes). Answers `{ r: "ok", updates: [{ id, at, text }], notified }`.
  - `DELETE /api/games/<id>/updates/<update>`: `{ r: "ok", updates }`.
  - Updates are read with the game row (`games.updates`), not by a route.
- **Kept on the device**: Nothing.
- **Notes for the app**: Constants `UPDATE_CHARS 300`, `UPDATES_MAX 20`, `UPDATES_PER_DAY 10` in `lib/games/updates.ts`. List reads must not select `updates` or `activity`. Time words come from `lib/games/when.ts` (`agoWords`, `stampWords`, India time).

### Activity log

- **What it does**: The last section of the game page: a timeline of what happened to the game, newest first. Worked out from data the page already has: "<Host> posted the game", "<Name> joined" for each lineup player (not the host), "<Host> posted an update: "…"". Read from `games.activity` (written by a database trigger, newest 50): "Day changed: … → …", "Time changed", "End time changed", "Venue changed: A → B", "Spots changed: 10 → 12", "<Host> said the turf is booked", "+3 confirmed with <host>", "Game filled up", "<Host> called the game off". Nothing private is ever in it: no request or note, nobody not accepted, no typed or tagged name, nobody who removed themselves.
- **Screens and tabs**: "Activity" list, five entries then "Show all N" / "Show fewer". Each entry: icon, text, "2 h ago · Mon 17 Nov, 3:40 PM".
- **States and empty states**: Hidden when there is nothing. Games older than the database file show only what can be worked out.
- **Who can use it**: Public.
- **API routes**: None (part of the game row and lineup).
- **Kept on the device**: Nothing.
- **Notes for the app**: Build with `activityLog` and `activityView` (`lib/games/activity.ts`): entry kinds `posted, joined, update, time, venue, spots, booked, confirmed, full, cancelled`; `ACTIVITY_SHOWN 5`; "confirmed" entries noted within 2 minutes merge into one count; unknown stored kinds are skipped. The web marks the section `data-nosnippet`.

### The lineup, verified ticks and medals on photos

- **What it does**: "Who's playing" lists the players who joined (photo, name, verified tick, "Host" and "You" marks), then the confirmed people, then a dashed "Your spot?" chip for a viewer who can still ask. A player with a medal and a public profile has their best medal drawn small on the lower right of their photo, and their chip (or the host's name on the host card) links to `/u/<username>`. The count is said once: "N of M going" with the bar under it.
- **Screens and tabs**: Heading "Who's playing" ("Who played" once ended, "Who joined" if cancelled). Phones show 8 chips, wide screens 16, then "Show all N" / "Show fewer". Sentence below: "3 open spots. Be one of the first to join." (when 2 or fewer have joined and 2 or more spots are open), "1 open spot.", "All 12 spots are taken."; for players "The host accepts each player."; for the host "Share the link to fill the open spots." with a Share button. Host card: photo with medal, "Your host" / "You're the host", name with verified tick.
- **States and empty states**: After the game: "N players joined this game." Players with no name show "Player".
- **Who can use it**: Public.
- **API routes**:
  - Lineup and names: direct reads (see "How game data is read").
  - Medals: direct RPC `player_badges_for(p_ids uuid[])` with the anon key, first 60 ids, answering `[{ id, m, n, u }]` (medal id, how many medals, username) only for accounts with a medal and a taggable public username. The web caches one answer per set of people for 60 seconds per tab and treats any failure as no badges.
  - `GET /api/players/verified?ids=<uuid>,<uuid>,...`: 1 to 50 ids, ascending, no repeats (else 400). Answers `{ verified: [ids] }`. Public; CDN-cached 60 s (`s-maxage=60, stale-while-revalidate=60`); a failed read answers `{ verified: [] }` cached 30 s; 429 `{ error: "slow" }` at 120 a minute per network.
- **Kept on the device**: Nothing.
- **Notes for the app**: Medal sizes on the web: 16 px on a lineup chip, 14 on a tagged chip, 20 on the host card. The medal's label for screen readers is like "Turf Veteran medal, 7 medals earned". A badge appears only after the medal holder next opens TapTurf signed in (the server syncs it then). Sort ids ascending before calling `/api/players/verified`, so the CDN key is shared.

### The WhatsApp number rule

- **What it does**: Two separate numbers with two separate rules.
  1. **The host's number on a game.** Optional, given per game in the wizard (`host_phone`, "" or +91 and 10 digits). On the game page any signed-in viewer sees it with "Call <host> on <number>" and a "WhatsApp" button (`https://wa.me/91<number>`); a signed-out viewer sees "Sign in to see <host>'s number." with "Sign in to contact"; nothing is shown once the game has ended or is cancelled unless the viewer is signed in (the lock line is hidden when closed). An accepted player also gets "WhatsApp host" as the bar's control. The host sees "Players who sign in see your number here."
  2. **A player's own number ("Let players I've played with see my WhatsApp").** A switch on the Me tab's Passport, off by default, usable only for a number confirmed with a one-time code. When on, people who were in a TapTurf game with that player (both in it before it started, at a time set before it came, and the game has happened) see the number and a WhatsApp button in their own Played with list. Nobody else, never on the public profile or in search. Turning it off removes it at once.
- **Screens and tabs**: Host card on the game page (rule 1). Passport tab: the switch with "Off by default. Only people you've actually played a game with see your number (…) here, never on your public profile. Turn it off any time." and a "How this works" disclosure; Played with rows show a WhatsApp button with the spaced number (rule 2).
- **States and empty states**: Switch unavailable: "Not available yet. Your number stays private." No number on the account: "Add your phone number in Profile to use this." Unproven number: "Confirm your number with a one-time code first." Failure: "Couldn't save. Please try again."
- **Who can use it**: Rule 1: the rule is `canSeeHostNumber` in `lib/utils/gameState.ts` and is only `signedIn`. It is a display rule in the browser, not a server check: the game row, `host_phone` included, is readable with the anon key (`getGameById` selects `*`; the code comment says a server check is a follow-up). Server-rendered list HTML strips the number (`cardGame`). Rule 2: decided entirely in the database (`private.whatsapp_mates`, `public.played_with_extras`) for the verified caller.
- **API routes**: `PATCH /api/me/whatsapp`: body `{ on: boolean }` (exactly that key). Answers `{ whatsapp: { on, phone: "ok" | "unproven" | "none" } | null }`; `null` means the database has no sharing yet. Refused with `error: not_allowed` (409) and the current state when the number is not proved. Bearer token required. The current state and the shared numbers are read with `GET /api/me/passport` (`whatsapp`, `playedWith[].whatsapp`), which belongs to the profile section.
- **Kept on the device**: `localStorage["tapturf_host_phone_v1"]` (the last host number typed, see Creating a game).
- **Notes for the app**: Match rule 1 as it is (signed-in viewers) unless the owner changes `canSeeHostNumber`; the function's comment records that "accepted players only" was offered and declined. `waNumber` prefixes 91 to a bare 10-digit number. A host moving a game to a time already past, a game made after its start, or a player added after the start unlocks no number under rule 2.

### Sharing a game: link format, share text, share card, share location

- **What it does**: Share buttons send a short message with the link last; the link's preview is a generated card image. Separately, "Share location" sends only the place.
- **Screens and tabs**: Share buttons: the hero's share icon, the wide card's "Share", the host's "Share" in the lineup, and the wizard's success screen ("WhatsApp", "Copy link"). On phones the native share sheet opens (`navigator.share({ title, text })`); without one the text is copied and a toast says "Link copied". "Share location" under the venue opens the share sheet with the place, or copies it ("Location copied").
- **States and empty states**: A cancelled game has no Share on the wide card; a closed game's message says "(ended)" or "(cancelled)" and omits spots and price.
- **Who can use it**: Public.
- **API routes**:
  - `GET /api/og/game/<id>?v=<version>`: the share card, PNG 1200x630; the game page's `og:image` and `twitter:image`.
  - `GET /api/og/game/<id>/4x3?v=` (1200x900) and `/1x1?v=` (1200x1200): the other shapes (used in the SportsEvent JSON-LD). Any other shape is 404.
  - Caching: a URL whose `v` is current is drawn and kept (`max-age=3600, s-maxage=86400`); any other `v` (or none) answers 307 to the current URL (kept 60 s); unknown game 404 (a minute); a non-id or bad shape 404 (a day).
- **Kept on the device**: Nothing.
- **Notes for the app**:
  - **Link format** (`lib/utils/gamePath.ts`): `https://www.tapturf.in/game/<words>-<code>`, e.g. `/game/football-dn-parande-dhanori-pune-sat-15-nov-7pm-4b63fb76`. Words: sport (max 20 chars), venue name (36), area and city (20 each, skipped when already said), the India day (`sat-15-nov`) and start (`7pm`, `7-30pm`), lower-case ASCII. Code: the first 8 hex characters of the game id. The page finds the game by the code alone, so `/game/<uuid>`, a bare code or stale words all answer 308 to the current URL. Two games sharing a code live at `/game/<words>-<uuid>`. The app should handle these as deep links by extracting the trailing 8-hex code or UUID. API routes, the og route and `/tools/turf-session?game=<id>` always use the full id.
  - **Share text** (`gameShareText`, `lib/utils/gameShare.ts`), one line each, empty lines dropped: "<sport emoji> Join my football game on TapTurf!" (host) or "<Sport> game on TapTurf, join in"; "📍 Venue, Area, City"; "🗓️ Sat 1 Nov, 7 to 8 PM" (always the date, never "Today"); "🔁 Every Tue and Thu" for a running repeat; "👥 Intermediate · 4 of 12 spots left · ₹150 per player · Turf booked"; then the URL.
  - **Card content** (`lib/og/gameCard.ts`): sport, stored India day and time, venue, area and city, who is in of how many with spots left ("Almost full" only with 1 or 2 left in a mostly full game, "Full", "Joining closed", "Cancelled"), price or "Free", level, "Turf booked", the host's first name, "Join on tapturf.in". Never a confirmed or tagged name. `v` is a hash of what the card says, so it changes when spots change; get the current URLs from `gameShareImages(id, game)`.
  - **Share location text** (`lib/utils/shareLocation.ts`): "📍 <name>", the address, a Google Maps link, and for a listed turf "On TapTurf: <turf page>". Never the game, its time or a person.

### "Score this game" hand-off

- **What it does**: On a cricket game's page, the host and its players get a "Score this game" card around the game's time that opens the Turf Session Scorer prefilled from the game (`/tools/turf-session?game=<id>`); once that session has a live link, everyone sees its running result (polled every 30 s). It belongs to the tournaments and tools section. Other sports show the Live Scorer promo until the game is over.
- **Screens and tabs**: The card on the game page (`components/game/detail/GameScore.tsx`).
- **States and empty states**: Nothing to show: the promo, or nothing after the game.
- **Who can use it**: Host and lineup players start it; anyone sees the result.
- **API routes**: None in this section (it reads the tournament API with the game's own code).
- **Kept on the device**: Turf sessions are in `localStorage` (owned by the tools section).
- **Notes for the app**: The game's tournament code is derived on the server from the game id and a server-only key, and passed to the page.

### Games on the map

- **What it does**: `/map` shows a pin and card for every open game whose turf has a location, soonest first. Games at typed venues (no coordinates) are not on the map.
- **Screens and tabs**: `/map` (owned by the map section); game cards there are the same `GameCard`.
- **States and empty states**: A failed read gives no game pins.
- **Who can use it**: Public.
- **API routes**: `GET /api/map/games`: `{ games: MapGame[] }` with `id, creator_id, sport, skill_level, date, start_time, end_time, current_players, max_players, price_per_player, turf_booked, status, host_name, turfs: { id, slug, name, address, area, city, lat, lng, photos (max 2) }`. Never the host's number. `Cache-Control: public, max-age=60, s-maxage=60, stale-while-revalidate=300`; one shared copy re-read at most once a minute. Failure: 503 `{ error: "unavailable" }` with `Retry-After: 10`.
- **Kept on the device**: Nothing.
- **Notes for the app**: A new game shows on the map within about two minutes. Coordinates are rounded; (0, 0) is treated as no location.

### Game notifications and emails (which events send them)

- **What it does**: Lists only which game events notify whom; the notifications and email systems are documented in their own section. In-app notification types written by the database for games:
  - `game_request` (to the host: someone asked to join), `game_request_waiting` (to the host: a request still unanswered), `game_request_accepted`, `game_request_declined` (to the player).
  - `game_cancelled` (players and waiting requests; on a delete also tagged players still to answer), `game_venue_changed` (a move), `game_time_changed` (new date or start time), `game_reminder` (6 PM the day before and about 3 hours before, India time).
  - `game_update_posted` (the host's update).
  - `game_tagged` (to the tagged player, with answer buttons), `game_tag_yes`, `game_tag_no` (to the host), `game_tag_played_ask` (to a tagged player after the game, at most one a day, pointing to the Passport).
  - `game_invite` (to the invited player, with answer buttons), `game_invite_yes`, `game_invite_no` (to the host; the "no" opens `#fill`).
  - `game_squad_added`, `game_squad_invite`, `game_squad_reminder` (to a regular), `game_squad_left` (to the host), `game_fill_nudge` (to the host, opens `#fill`).
- **Screens and tabs**: The Alerts tab of `/dashboard`; tag and invitation alerts carry their two answer buttons inline.
- **States and empty states**: See the notifications section.
- **Who can use it**: Signed in.
- **API routes**: `GET /api/notifications`, `POST /api/notifications` (implemented in `lib/games/server.ts`, documented in the notifications section). Answers from an alert use `POST /api/games/<id>/tags` and `POST /api/games/<id>/invites`.
- **Kept on the device**: Nothing here.
- **Notes for the app**: Emails exist only for: a join request to the host (batched per game for 15 minutes), a request still waiting, "You're in" (accepted), game cancelled, game changed (venue, day or time), and the two reminders. Tags, invitations, squads, updates and tag answers are in-app only (web push sends any notification that has a game). Links from a notification use `/game/<uuid>` plus `#invited` or `#fill` where relevant (`lib/my/claimNotice.ts`).

### Game rows on the home page

- **What it does**: The public home shows up to 3 open games for the page's city (or across India) with a count of how many are looking for players. The signed-in home shows the person's own upcoming games inside its one "Next for you" list, and a "Discover" section with up to 3 open games in their city that are not theirs.
- **Screens and tabs**:
  - Public home (`components/home/OpenGames.tsx`, server-rendered): heading "Open games in <City>" or "Open games across India", "N looking for players", link "All games"; each row: a date tile (weekday, day, month), "<Sport> at <Turf>", time and place, the players bar (tile size), "N spots" / "1 spot" / "Full", and "₹150/player" when not free. Link "N open in other cities" to `/games#other-city-games`.
  - Signed-in home (`components/home/LoggedInHome.tsx`, client-rendered): quick actions "Host" (`/game/create`) and "Games" (`/games`); section "Open games in <City>" with rows: venue, "<sport> · <date> · <time> · ₹price or Free", "N/M" with the players bar.
- **States and empty states**: Public: "No open games in <City> yet." or "No open games yet. Be the one who starts it." with "Pick a turf, set a time, share the link." and "Host one". Signed-in with nothing on: one quiet link to `/games`.
- **Who can use it**: Public home: everyone. Signed-in home: signed in.
- **API routes**: None of its own. The signed-in home reads in the browser: my hosted games, my joined games and all open games (direct Supabase reads), `GET /api/game-requests?mine=1` and `?incoming=1`, and game lines (direct) to count who is waiting.
- **Kept on the device**: Nothing for games.
- **Notes for the app**: `GAMES_PER_CITY = 3` (`lib/home/data.ts`). On the signed-in home a game's city falls back to a guess from the turf's address when the turf has no city. The order of "Next for you" is `nextItems` in `lib/me/home.ts` (live first, then players waiting for this person's answer, then upcoming by time); that list is owned by the home section.

### The Me tab's Games and Requests tabs (`/dashboard`)

- **What it does**: Games lists the person's games under three pills, "All (n)", "Hosted (n)", "Joined (n)": All shows both lists with each game once (a host is a player of their own game, so the three numbers do not add up). Upcoming games come first (soonest first), then past ones (latest first; a cancelled game counts as past). Requests shows the players waiting for this person's answer, then the requests this person sent.
- **Screens and tabs**:
  - `/dashboard?tab=games` (the default tab). Pills All / Hosted / Joined. In All and Hosted: section "Repeating · N" (see Repeat games). "Upcoming · N" and "Past · N" sections. Each row links to the game and shows: sport, the repeat's rule (or "Repeats"), a status pill ("Upcoming", "Live now", "Ended", "Cancelled"), venue, date, time range, "N/M" players; "You host" on the person's own game in All and Joined; "Hosted by <name>" on others'; a chip "N players want to join" on hosted upcoming games with pending requests; and "Delete game" under a hosted row when allowed.
  - `/dashboard?tab=requests`. "Waiting for your answer · N": each row has the requester's photo, name and tick, "<sport> · <date>, <time>", their note, "Asked <ago>" and "Review" (opens the game page, where the answer is given). Then the person's turf booking requests (another section). Then "Requests you sent" (titled "Your requests" when the first list exists), pending first: "<Sport> at <venue>" linking to the game, date and time, a status chip (Pending, Accepted, Declined, Withdrawn), "Hosted by <name>", the note, "Sent <date>", and "Cancel request" while pending.
- **States and empty states**: Loading: three skeleton rows. Games empty: All "No games yet" / "Host one for your crew, or find one to join"; Hosted "No games yet" with "Host a game"; Joined "You haven't joined a game" / "Find one that fits your squad" with "Browse games". Requests empty: "No requests yet" / "Find a game near you and tap Join" with "Browse games". After a delete: "Game deleted. N people were told it's off." for 8 seconds. Past games that cannot be deleted: one line "Games other players were in can't be deleted: they count on those players' Passports."
- **Who can use it**: Signed in (the page redirects to login otherwise).
- **API routes**: Hosted and joined games: direct Supabase reads. `GET /api/game-requests?mine=1` (sent), `GET /api/game-requests?incoming=1` (waiting on me, filtered in the browser to hosted games that are not over or cancelled), `DELETE /api/game-requests/<id>` (Cancel request), `GET /api/game-series` and `POST /api/game-series/<id>/stop` (repeats), `GET /api/games/<id>/removal` and `DELETE /api/games/<id>` (delete). Game names for sent requests: a direct read of `games` (`id, creator_id, turf_id, sport, date, start_time, end_time, host_name, host_profile_image_url, venue_name`) plus turf names.
- **Kept on the device**: Nothing for these tabs.
- **Notes for the app**: Tab keys are `games, requests, matches, notifications, profile, passport` (`lib/dashboard/tabs.ts`); deep link `/dashboard?tab=<key>`. List logic is pure in `lib/dashboard/games.ts` (`allGames`, `gamesOf`, `splitGames`, `viewLabel`). A sent request whose game can no longer be read (deleted) is left out. Withdrawn requests are never returned by the routes. Data is read once when the Me page mounts and re-read after an action; no polling.

### Found outside the list

- `GET /api/games/draft` exists as well as `POST` (same handler, with `q`, `city`, `uid` query parameters), and the route does not verify a sign-in token (it only requires a UUID-shaped `uid`).
- `POST /api/games/<id>/cancel` is implemented but no page on the website calls it; cancelling happens through delete or through stopping a repeat with cancel.
- Typed venues ("Not on TapTurf? Add the venue") were not on the list; covered above as their own feature.
- Direct database RPCs with the anon key that the game page depends on: `game_series_public` (a repeat's rule) and `player_badges_for` (medals on photos).
- The names of tagged players are read only by the game page's server render (`public.game_tags_shown` behind the server key); there is no API route for them, which is a gap for the app.
- "Report this game": a `mailto:` link on the game page (subject "Report game <id>"), not shown to the host.
- "Share location" and "How far is it?" (distance from the viewer, asked with one tap, with a Directions link) on the game page's venue section.
- `GET /api/me/passport` supplies the tag picker's Played with list and the "Did you play?" list (`tagged`); it belongs to the profile section.
- The game page and `/games` also emit SportsEvent JSON-LD (`lib/seo/gameJsonLd.ts`); web-only, nothing for the app.
- `lib/games/legacy.ts` is a server-side fallback for the core game functions on a database from before `20261030_games_lockdown.sql`; it knows nothing of repeats, confirmed people, updates or delete. Not relevant to the app if production has every file applied.
- Nothing on the list was missing. Not confirmed in code (taken from CLAUDE.md only): the SQL limits "20 waiting tags a game" and "one player told about one game 3 times at most", the squad limit "40 added in 24 hours", the squad job's 72 hour / 12 hour / 2 to 24 hour windows, and that every game migration is applied in production.


---

## Part 5: Turfs, search, the map and Ask TapTurf

Scope: finding a turf (home, lists, city and sport pages, near-me pages, the map), a turf's own page, reaching a turf (Call, WhatsApp, Ask for a slot, Free slots, booking requests), reviews, favourites, Ask TapTurf, the corporate request form, the blog, cookie consent and the traffic counter. Sources: `/home/user/turfer/tapturf-next/CLAUDE.md` and the code under `/home/user/turfer/tapturf-next`. Where the two disagree the code is followed and the difference is said.

Things that hold for the whole section:

- A turf's public URL is `/turf/<slug>` (`lib/utils/turfPath.ts`). `/turf/<uuid>` answers 308 to the slug. Share text, links and JSON-LD always use the slug.
- India time is fixed UTC+05:30 arithmetic, never the device's zone (`lib/availability/slots.ts` `IST_OFFSET_MIN = 330`).
- Sign-in is a Firebase phone OTP or Google through Supabase. Account routes read `Authorization: Bearer <token>` (a Firebase ID token or a Supabase access token) and work out the account on the server (`lib/account/identity.ts`, `lib/account/route.ts` `caller`). The browser never names a user id on those routes.
- Several write routes (`/api/traffic`, `/api/slot-ask`, `/api/contact-outcome`, `/api/listing-request`, `/api/corporate-request`, `/api/map/views`) only count a JSON POST that comes from the site's own page: `Content-Type: application/json` plus `Sec-Fetch-Site: same-origin`, or an `Origin` whose host is the site's (`lib/live/views.ts` `viewFromPage`). Anything else gets a quiet 204 and nothing is stored. A native app calling them as they are will be ignored.
- Some reads and counts do not go through `/api` at all: the browser calls Supabase functions with the public anon key (`turf_page`, `log_turf_view`, `log_turf_contact_click`, `get_turf_suggestions`, `save_turf_suggestion`). They are listed where they are used.

### The home page (signed-out visitor and the city home)

- **What it does**: `/` shows a hero, the top turfs, open games, sports, the visitor's own saved turfs, a city list, tools, guides and a closing band, for one city or for all of India. A person whose city is not confirmed never sees the all-India home: they get the "Where do you play?" pick screen at the same URL (see City handling). A signed-in person gets a different top block (`LoggedInHome`, another section); everything under it is shared.
- **Screens and tabs**: `/` (`app/page.tsx`, `components/home/HomeView.tsx`). In order: hero (`HomeHero`: heading "Book turf." / "Find your squad.", the line "The easiest way to find a sports turf or join an open match near you.", a count line such as "<N> turfs in <City>, with photos, ratings and prices", buttons "Find a turf" to `/turfs` and "Join a game" to `/games`, the Ask box with example chips, and the city line with "Change"); "Top-rated in <City>" / "Turfs in <City>" / "Top-rated across India" tiles with "All <N> turfs in <City>"; "Open games in <City>" / "Open games across India"; "Browse by sport in <City>" / "Browse by sport across India"; two strips "Your favourites" and "Recently viewed"; "Every city on TapTurf" (India, biggest first) or a folded "Turfs in other cities" (city view, nearest first, with km); "Find the nearest turf" band (wide screens only); tools row; guides row (blog posts); final band ("No booking fee", "Call the turf. Pay the turf. Play.", "Own a turf? List it on TapTurf."); a closing line.
- **States and empty states**: no open games: "No open games in <City> yet." or "No open games yet. Be the one who starts it." with "Pick a turf, set a time, share the link." A city with no live turfs shows the nearest live city within 200 km, else all of India (`resolveCityScope` in `lib/city.ts`). The favourites strips draw nothing when both lists are empty. While sign-in state is loading the hero shows for everyone.
- **Who can use it**: public.
- **API routes**: none of its own. The Ask chips come from `GET /api/ask/chips`; the page data is read on the server (`lib/home/data.ts`).
- **Kept on the device**: the city cookie `tt_city`; favourites and recents (see Favourites).
- **Notes for the app**: the page is static per city and refreshed hourly; an app can treat "home" as: city header, top turfs for the city, open games, sports grid, saved turfs, other cities. The top-rated rule is `compareTopRated` in `lib/utils/ranking.ts`: turfs with 15 or more reviews first by rating then review count, the rest by review count. The hero heading is one of the places that says "Book" (see the copy rule).

### City handling: live city list, detection, the picked-city cookie, and the `/c/` and `/c/pick/` routes

- **What it does**: every list is scoped to one city once a person has confirmed it. The city is found three ways: an IP guess made by the proxy from Vercel's headers (not confirmed, only offered as a one-tap answer), GPS ("Use my location"), or a tap on a city. Only a confirmed pick unlocks the city versions of `/`, `/turfs` and `/games`. There is no "all of India" choice for people; crawlers get the all-India pages.
- **Screens and tabs**:
  - `/c/pick/<city|none>` and `/c/pick/<city|none>/turfs` (also `/games`, another section): the pick screen, served by a proxy rewrite at the public URL `/`, `/turfs` or `/games`; the browser URL never shows `/c/...` and a direct hit on `/c/...` answers 308 to the public URL. Heading "Where do you play?"; sub-line per page ("Pick your city and we'll show you its turfs and open games." / "Pick your city to see its turfs, with prices and ratings." / "Pick your city to see open games you can join."); when the IP named a city, one big button "Looks like you're in <City>" with "Continue"; "Use my location" (or "Not in <City>? Use my location"); the 12 biggest cities as chips with counts; the rest A to Z under "More cities". One static page per curated city plus `none`.
  - `/c/<city>` and `/c/<city>/turfs`: the per-city twins of `/` and `/turfs`, served by a proxy rewrite for a person with a confirmed pick. Same metadata and canonical as the public page. A slug with no live turfs that is not a curated city is a 404 (the client then forgets the cookie).
  - The city picker sheet (`components/city/CityPickerSheet.tsx`), opened by "Change" or "Pick a city" on the city line and from the header menu's city row: search box ("Search <N> cities"), "Use my precise location", "Popular", "Cities A to Z", "Detect my city again" (calls `GET /api/geo`, then stores the answer as a confirmed pick).
  - "Make <City> my city" pill on `/<city>` and `/<city>/<sport>`; shows "<City> is your city" once picked.
  - The city line on home and `/turfs`: the city shown with "Change", or "Showing all of India." with "Pick a city".
- **States and empty states**: GPS too far: "No TapTurf city within 200 km of you yet. The closest is <City>, <N> km away."; denied: "Location is off. Pick your city below."; unsupported: "This browser can't share your location. Pick your city below."; other: "Couldn't get your location. Pick your city below." IP detection found nothing: "We couldn't tell your city from your connection. Pick one above." While a pick is saving: "Opening <City>…". A requested city with no turfs shows a nearby live city (within 200 km) or India.
- **Who can use it**: public. No sign-in.
- **API routes**:

| Route | What it does | Request | Response | Notes |
|---|---|---|---|---|
| `GET /api/cities` | Every city with active turfs, biggest first, for the picker | none | `[{ id, label, state, n }]` | `Cache-Control: public, max-age=600, s-maxage=3600, stale-while-revalidate=86400` |
| `POST /api/city` | Stores a confirmed pick in the `tt_city` cookie | JSON `{ choice }` (a city slug, or `"reset"`), or a form post with `choice` and `next` | JSON: `{ value }`; form: 303 to `next` | Same-origin only (403 otherwise). 400 for a value that is not a live city, 503 when the live list cannot be read. A form post with a bad value goes back to `next` unchanged. Never cached. Sets the cookie for a year so Safari's 7-day cap on script cookies does not drop it. |
| `GET /api/geo` | The city guessed from the IP headers, without touching the cookie | none | `{ city: "pune" \| null }` | `private, no-store`. Outside India is null. Coordinates decide (nearest curated city within 200 km), the city-name header is a fallback. |

- **Kept on the device**: cookie `tt_city` (first-party, readable by script, one year): `"pune"` a confirmed pick, `"geo.pune"` an IP guess, `"unknown"` detection found nothing, `"all"` retired but still parsed. sessionStorage `tt_city_reissued` (the pick the server last re-issued), `tt_pick_left` (guard against a reload loop on the pick screen). localStorage `tapturf_city_src` (`"<city>|<source>"` of the last confirmed pick, sources: ask, picker, gps, make_my_city, near_me, reset), plus a legacy city key and its timestamp.
- **Notes for the app**: the app does not need the cookie or the `/c/` routes; it needs the same rule: keep a confirmed city on the device, offer the IP guess as a default, never treat a guess as confirmed. `GET /api/cities` is the list to pick from; `GET /api/geo` gives an IP guess. GPS to city is done on the device with `nearestCity` (curated centroids in `lib/city.ts`, 200 km limit); the point is never sent. Old `/sport/<label>` URLs 308 to the sport page in the same proxy (`lib/cityRouting.ts`). City pages with fewer than 3 turfs are noindex but stay linked (`MIN_TURFS_TO_INDEX`).

### Turf listing: search, sport chips, sorts and Show more

- **What it does**: `/turfs` lists the turfs of the person's city (or all of India for `/turfs?q=...` and for crawlers). The server renders the first 10 cards of the default order; every later change (search text, sport chip, sort, a Filters choice, "Show more") fetches a batch from `GET /api/turfs/list`, ranked by the same code. Search matches a turf's name, address or any of its sports. A sport chip matches any sport label containing it ("Cricket" includes Box Cricket and Cricket Nets). The same list component is the list on `/<city>` and `/<city>/<sport>`.
- **Screens and tabs**: `/turfs` (`app/turfs/page.tsx`, `components/search/TurfsView.tsx`, `TurfListingClient.tsx`). Heading "Find your turf"; city line; link "Turfs near me, sorted by distance" to `/turf-near-me`; "Map" pill to `/map` opened on this city; count line. Controls: search box (placeholder "Filter by name, area, or sport", 120 characters, 250 ms debounce); "Filters" button with a count badge; sport chips "All", Football, Box Cricket, Cricket, Badminton, Volleyball, Yoga, Pickleball, Basketball, Tennis (only those the scope has, `SPORT_CHIPS`); pills for each Filters choice with "Clear all"; a row with the count ("<N> turfs in <City>"), "Near me" and the Sort select. Sorts (`SORTS`): "Top rated" (default), "Nearest first" (only once a location is known), "Most reviewed", "Price: Low to High", "Price: High to Low". The city's weekly "Most trending turf" spotlight sits over the grid while no search, sport or filter is on. Grid: 1 column on phones, 2, 3, then 4 on wide screens. Under the grid: "Show <N> more" and "Showing X of Y". Then a folded A to Z index of every turf in scope and a folded "Turfs in other cities" (nearest first) or "Turfs by city" (biggest first). A card (`components/turf/TurfCard.tsx`) shows a swipeable photo strip, name with the Claimed mark, rating and review count, area (with the city on all-India lists), distance when known, "Open 24 hours", sports, price ("₹600 - ₹800 /hr", "~₹1,000 /hr, reported", "See reported prices", or nothing), a gold frame and "Trending this week" for the weekly pick, a coral "Trending #N" for trending by views, and a free-hours line on a "Free hours marked" list.
- **States and empty states**: loading a new list: old cards dimmed, "Finding turfs". First batch failed: "Couldn't load these turfs. Check your connection." with "Try again" (old cards hidden). More failed: "Couldn't load more turfs. Check your connection." Nothing at all: "Couldn't load turfs" / "Check your connection and try again." No match: "No turfs found" / "Try adjusting your search or filters" with "Clear all filters". No match with Filters on: "No turfs match these filters" / "Turn one or two off, or clear them all." with "Clear filters" and "Change filters". In a city with a search that finds fewer than 3: "Nothing in <City> for "<q>"." and a "Search all of India" button that loads `/turfs?q=<text>`. Back from a turf page restores the list and scroll position.
- **Who can use it**: public.
- **API routes**:
  - `GET /api/turfs/list?city&ps&sport&q&f&price&surface&sort&lat&lng&ist&counts&offset&limit&v&t`. `city`: a city slug or absent for India. `ps`: a sport page slug (a city+sport page's list). `sport`: a chip slug such as `box-cricket`. `q`: text, cut to 120. `f`: comma-separated toggles from `free,open,24h,lights,covered,parking,washroom,changing,rated,coaching,equipment,claimed`. `price`: one of 600, 800, 1000, 1200, 1500, 2000. `surface`: `artificial|natural|wooden|hard|clay`. `sort`: `rating|nearby|reviews|price-low|price-high` (`nearby` needs `lat` and `lng`). `lat`, `lng`: rounded to 2 decimals (about 1.1 km) by the client and again by the server. `ist`: India day and minute as `<0-6>.<minute>` (Monday 0, minute rounded down to 15). `counts=1`: only on `offset=0`, asks for the Filters sheet's numbers. `offset` (max 20000), `limit` (default 10, capped at 80). `v`, `t`: the list version and trending-picks tag of the cards on screen. Response (`ListPage` in `lib/turfList/query.ts`): `{ v, t, total, near, nearAt?, offset, items: [{ turf, hot?, free? }], counts?, ist?, freeAt? }`. `turf` is a card row (id, slug, name, address, area, city, sports, images, cover image, rating, total_reviews, lat, lng, the six price columns, price mentions, price unit, slot minutes, covered, floodlights, hours start and end, 24x7, members-only, claimed). `near` is how many are within 5 km of the rounded point; `nearAt` (first batch only) is `[lat, lng]` of every match within 5.8 km so the device can count exactly. Errors: 400 `{ error }` for a bad value ("bad city", "bad sport", "bad sort", "bad lat/lng", "nearby needs lat and lng", "bad offset", "offset too large", "bad limit", "bad f", "bad price", "bad surface", "bad ist", "bad counts", "bad ps", "bad v", "bad t", "q too long"); 503 `{ error: "unavailable" }` with `Retry-After: 10`. Caching: public, 5 minutes at the CDN (60 s in the browser), a minute for a free-hours list or a counts batch, uncached when the server's rows are older than `v`. No auth.
  - `GET /api/turf-list/<db>/<v>/<i>`: internal. Part `i` of the turf list snapshot at version `v`, from Next's data cache only, so page regenerations do not read the database. 404 `{ error: "not_cached" }` on a miss. Cached a year on a hit. Not for the app.
- **Kept on the device**: sessionStorage `tt_turfs_list_v1`: the settled list (filters, cards, scroll position) for Back, kept 30 minutes, at most 400 cards, never a nearest-first list, and a free-hours list only for 60 seconds. Filters live in the page URL: `q` (India) or `search` (a city), `sport`, `sort`, `f`, `price`, `surface`. "Nearest first" is never written to the URL.
- **Notes for the app**: constants in `lib/turfList/query.ts`: `FIRST_PAGE` 10, `MAX_LIMIT` 80, `MAX_Q` 120, `NEAR_KM` 5. "Show more" asks for 10, then 20, 40, 80, then 80 at a time (`nextBatch`). Ask for batches with the same parameter order as `listSearch` so answers are shared at the CDN. The weekly trending pick leads the default sort only (not on a city+sport page). Price sorts put turfs without a listed price last. With a sport chip the card shows only that sport's price.

### The Filters sheet: toggles, price cap, surface, "Free hours marked"

- **What it does**: narrows a list by facts about each turf, worked out on the server and never sent to the device. Every toggle that is on must hold. Each choice shows how many turfs it would give with everything else as it is; a choice with none is greyed, not hidden. Choices apply at once.
- **Screens and tabs**: a bottom sheet on phones, a popover under the Filters button from 768 px up (`components/search/FilterSheet.tsx`). Groups: "Timings": "Free hours marked" (hint "Hours the turf's owner marked free on TapTurf"), "Open now" (hint "By the hours we have, India time"), "Open 24 hours". "At the ground": "Floodlights" ("Night play"), "Covered (where we know)" ("Few turfs are marked yet"), "Parking", "Washroom", "Changing room", "Equipment provided" ("To use or hire there"), "Coaching". "Rating": "Rated 4.5+" ("The Google rating"). "Owner": "Claimed by owner" ("Its owner or manager runs its page on TapTurf"). "Price per hour, up to": ₹600, ₹800, ₹1,000, ₹1,200, ₹1,500, ₹2,000. "Surface": Artificial grass, Natural grass, Wooden court, Hard court, Clay court. Foot: "Show <N> turfs" and a clear control. Pills under the chips use the labels in `FACET_LABELS` ("4.5+ on Google", "Up to ₹1,000/hr" and so on).
- **States and empty states**: counts loading shows a busy state; if the counts cannot be read the sheet still works without numbers. "Free hours marked" with nobody marked: "No turf in <City> has marked free hours yet." (or "No turf in <City> with these filters has marked free hours yet."), then "Own a turf? Mark your free hours on myTapturf" linking `/my`, with "Clear filters" and "Change filters". When free hours cannot be read a free list is a 503, never "none marked".
- **Who can use it**: public.
- **API routes**: `GET /api/turfs/list` with `f`, `price`, `surface`, `ist` and `counts=1` (above). `counts`: `{ f: { <toggle>: n }, price: { "600": n, ... }, priced, anyPrice, surface: { <kind>: n }, anySurface }`; `f.free` is missing when free hours could not be read.
- **Kept on the device**: nothing beyond the URL parameters.
- **Notes for the app**: rules are in `lib/turfList/facts.ts`. A facility counts when the turf's column is true or its amenities list names it. "Rated" is a Google rating of 4.5 or more with at least one review (`RATED_MIN`). "Open now" is worked out at the India time the client sends, rounded down to a quarter hour (`IST_STEP` 15), and later batches of that list reuse the first batch's time. "Open 24 hours" needs every day known and open all day. The price cap uses the card's price per hour (a per-slot price is converted by its slot length; per-person, reported or missing prices are under no cap). On a "Free hours marked" list each item carries `free: { updatedAt, requests, days: [{ date, night?, keys }] }` and the card says "Free today: 6 PM, 7 PM, 8 PM, 9 PM +2" (at most 4 times, `FREE_LINE_TIMES`) and opens the turf page at `#free-slots`.

### Nearest first, and how location is found

- **What it does**: a list can be sorted by distance and each card can show "1.2 km away". Location comes from the device's GPS only when the person taps "Near me" (lists, map) or "Use my location" (near-me pages, pick screen, picker). The IP is used only to guess a city, never a point. A picked city scopes the list but gives no distance.
- **Screens and tabs**: the "Near me" button on any list turns on "Nearest first" and changes to "<N> within 5 km"; tapping it again stops using the location. `/turf-near-me` and the court near-me pages have their own finder (below). `/map` has "Near me".
- **States and empty states**: on a list: denied: "Location access is blocked. Enable it in your browser's site settings (address-bar 🔒 → Location → Allow), then reload." (no Retry); unavailable: "Your device couldn't determine location right now. Try again outdoors or with GPS on."; timeout: "Location request timed out. Please try again."; other: "Couldn't get location. Please try again."
- **Who can use it**: public.
- **API routes**: `GET /api/turfs/list` with `sort=nearby&lat&lng`; `GET /api/turfs/near` (near-me pages).
- **Kept on the device**: the exact point stays in memory for the page; it is never stored or sent. Only a point rounded to 2 decimals goes to the list route.
- **Notes for the app**: geolocation options on lists are an 8 s timeout and a 60 s maximum age (`lib/utils/location.ts`); city location uses low accuracy, 7 s, 15 minutes maximum age (`locateCity` in `lib/city.ts`). The server ranks from the rounded point; the browser re-sorts exactly with `exactNearest` and counts "within 5 km" from `nearAt` (`lib/turfList/client.ts` `nearCount`). Distances print as "850 m", "3.4 km", "12 km" (`formatDistance`). An app can send its exact point to `/api/turfs/near` (not cached) or follow the rounding scheme for the list route.

### City pages and city+sport pages

- **What it does**: `/<city>` is a city's landing page and `/<city>/<sport>` is one sport in one city. Both carry the same interactive list as `/turfs` and plain links to every turf in scope.
- **Screens and tabs**:
  - `/<city>` (`app/[city]/page.tsx`): "<N> grounds", the city name as the headline, "Make <City> my city", the line "Every cricket, football, box-cricket and multi-sport turf in <City>.", "Turfs and courts by sport in <City>" (links to `/<city>/<sport>` with counts), "Popular in <City>" or "Find a turf in <City>" with the list (default sort Top rated, search, chips, Filters, Show more), "All <N> turfs in <City>" as plain links, "Turfs in other cities".
  - `/<city>/<sport>` (`app/[city]/[sport]/page.tsx`): breadcrumb Home, City, sport; headline; "Make <City> my city"; 24 photo cards from the server then the list (that sport's turfs by exact label, no sport chips, ranked by rating with no trending lead); the rest as links; an FAQ block; "Guides" (blog posts); "<Sport> in other cities"; a link to the sport's near-me page for badminton, pickleball and tennis; "Other sports in <City>".
- **States and empty states**: an unknown city or a city with no live turfs is a 404. A city+sport pair with no turfs is a 404. When the data cannot be read fresh the page answers 503 with Retry-After rather than an empty page.
- **Who can use it**: public.
- **API routes**: `GET /api/turfs/list` with `city` (and `ps` for a city+sport page).
- **Kept on the device**: as the listing.
- **Notes for the app**: sport pages come from `lib/sports.ts`: football, box-cricket, cricket, badminton, pickleball, volleyball, basketball, tennis, table-tennis, padel, ultimate-frisbee, swimming, futsal, cricket-nets. Each has a `venue` word (turf, court, pool, table, net) used in all copy ("courts" for racquet sports). CLAUDE.md lists only the first eight; the code has fourteen. Deep links: `/<city>`, `/<city>/<sport>`, and `/<city>?f=free` (the free-hours list of a city).

### Sport pages

- **What it does**: `/sport/<sport>` is the all-India page for a sport: its 24 best rated venues as cards, then the sport's venues by city.
- **Screens and tabs**: `/sport/<sport>` (`app/sport/[sport]/page.tsx`): breadcrumb, headline with where the sport is played ("in N cities across India", or the cities named when three or fewer), a near-me link for the three court sports, the top 24 cards with that sport's price, a link to the matching free scorer where one exists, "<Sport> turfs by city" linking `/<city>/<sport>` (or `/<city>`, or "and N more cities"), a link to `/turfs`.
- **States and empty states**: an unknown sport slug is a 404. Cards show the coral "Trending #N" once the page is idle.
- **Who can use it**: public.
- **API routes**: none (server data); the trending label reads `GET /api/map/trending`.
- **Kept on the device**: none.
- **Notes for the app**: the page itself has no search or filters; use `/api/turfs/list` with `sport=<chip>` for an interactive all-India sport list.

### Near-me pages

- **What it does**: `/turf-near-me` finds the nearest turfs to the person's GPS point. `/badminton-courts-near-me`, `/pickleball-courts-near-me` and `/tennis-courts-near-me` do the same for one sport. Location is asked only on the tap (or at once if already allowed). The nearest venue's city is saved as the person's city (source `near_me`).
- **Screens and tabs**: `/turf-near-me` (`app/turf-near-me/page.tsx`, `components/near/NearMeFinder.tsx`): "Use my location" button with the line "We sort all <N> turfs by distance. Your location stays on your phone."; results headed "Closest turfs to you" with distance on each card; under it, for anyone without location, the six biggest cities' top 8 as cards, links to every city page, and an FAQ. The court pages (`components/near/CourtNearMe.tsx`, `lib/near/courtNearMe.ts`) have the same finder for that sport, venues grouped by city, and city chips.
- **States and empty states**: "Finding you…", "Sorting turfs…" / "Sorting courts…". Location off: "Location is turned off for this site. Pick your city or area below instead." Failure: "Couldn't get your location. Try again, or pick your area below." Nearest venue further than 60 km (`FAR_KM`): "No turfs close to you yet" / "No <courts> close to you yet", with the closest ones still listed.
- **Who can use it**: public.
- **API routes**: `GET /api/turfs/near?lat&lng&limit&sport&plays`. `lat`, `lng` required. `limit` default 12, max 24. `sport`: `badminton|pickleball|tennis` only (else 400 "unknown sport"). `plays`: any sport page slug, for venues that can host a game of that sport (used by the game edit sheet). Response: `{ turfs: [card + distanceKm], within5, within10 }`, plus `nearestAny` when `sport` is given. 400 `{ error: "lat and lng are required" }`. `Cache-Control: private, no-store`. No auth. The location is used for the one calculation and not stored.
- **Kept on the device**: the city cookie is set from the nearest venue.
- **Notes for the app**: this route is the simplest one for an app's "near me" screen: it takes the exact point and returns ready cards with distances.

### The turf page: layout and data

- **What it does**: `/turf/<slug>` shows everything TapTurf knows about one turf and the ways to reach it. The page is static, kept up to a week, and purged within about a minute when the turf, its reviews, votes, suggestions, games, claim or weekly trending pick change. Everything live (free slots, trending by views, what is on, the viewer's own review) is read in the browser after load.
- **Screens and tabs**: one page, no tabs (`app/turf/[id]/page.tsx`). Order: breadcrumb (Home, City, name); the gold line "Most trending turf in <City> this week" with an optional tagline when it is the weekly pick; the name with the heart "Save"; the Claimed badge and "by @name"; Google rating ("4.6 on Google", "<N> reviews", or "No ratings yet") and the address; on phones a price and hours line ("₹600 - ₹800/hr, from the owner", "Reported prices below" or "Prices not listed yet", then the daily hours); a "Members' club" note with access notes; the photos; on phones "Ask about this turf"; sport tags (linked to sport pages where one exists); the owner's hint. Then the body: description; amenities; details and opening hours; Free slots; Ground size; Pricing; "On at this turf"; "Games at this turf" with "Host a game here"; "From players"; "Where you'll play" (map, Get directions, Share location, "This turf on the map"); Player reports; the claim invite or the Claimed panel. Wide screens (1024 px up) have a sticky right-hand card: price, rating, members' note, the Call and Ask for a slot buttons (the Call button reads "Call to Book", or "Call to ask" for a members' club), "Create a game here", "For bookings, contact the turf directly. No booking fee.", the owner's line and "Spotted a mistake?" with the contact address. Phones have a fixed bottom bar instead: the line "For bookings, contact the turf directly." over Call and Ask for a slot (or WhatsApp).
- **States and empty states**: unknown turf: 404 with title "Turf not found". No number: the page carries `data-no-contact`, the bar and sidebar show the no-number card (Get directions, the turf's website or Instagram, "I know the number"). No prices: "Prices not listed yet". No rating: "No ratings yet". Members' club: no booking line, "Booking is for members. Call to ask about guest access." or "For members only. We don't have a number for it yet."
- **Who can use it**: public to read. Call, WhatsApp, sending an Ask for a slot, booking requests, reviews, votes, flags and suggestions need a sign-in.
- **API routes**: there is no `/api` route for a turf's page data. The server calls the Supabase function `turf_page(p_key)` (slug or old id) with the read-only anon client; it returns the turf row, `claimed`, the weekly trending pick, reviews, review stats, per-part review counts, play-again counts, suggestions and upcoming games (`lib/queries/turfPage.ts`, `lib/turfPage/shape.ts`). A claimed turf adds one `turf_managers` read for the "Managed by" names. Each view is counted by a direct call to the Supabase function `log_turf_view(p_turf_id)` from the browser (anonymous, bots skipped, once per page, and once per tab session when cookies are accepted).
- **Kept on the device**: recently viewed and favourites (below); sessionStorage `tt_viewed_<turfId>` only after Accept on the cookie banner.
- **Notes for the app**: the app has to read `turf_page` itself (it is a public function on the anon key) or the website needs a JSON route for it; none exists today. `log_turf_view` is what feeds the map's Popular layer and Trending by views, so an app that does not call it will not count towards either. The phone order (name, rating, address, price and hours line, photos, then Ask and tags) is a standing rule: no buttons or tags between the address and the photos. Research text that names a booking app is scrubbed before display (`scrubBookingApps`).

### Turf page: photos gallery

- **What it does**: shows the turf's photos, the turf's own stored copies first and Google links last. A photo that fails to load is dropped instead of leaving a blank box.
- **Screens and tabs**: phones: a full-width swipeable carousel with "Photo X of N". Wide screens: a photo grid. An always-visible "Show all <N> photos" chip opens a full-screen viewer with previous and next, a thumbnail rail and "Close gallery". The trending-by-views chip is laid over the top left corner of the gallery.
- **States and empty states**: no photos: a placeholder block; the trend chip then sits on its own.
- **Who can use it**: public.
- **API routes**: none. Photos that owners added on myTapturf are served from the site at `GET /photos/turf/owner/<turf id>/<24 hex>[-card].<webp|jpg>` (`app/photos/turf/[...path]/route.ts`); other photos keep their Supabase storage or Google links.
- **Kept on the device**: none.
- **Notes for the app**: images from Google must be loaded without a referrer (`referrerPolicy="no-referrer"`). Alt text comes from `turfMeta().photoAlt` ("<Name>, box cricket & football turf in <Area>, <City>").

### Turf page: pricing table and price bands

- **What it does**: shows listed prices in one of two tables, or reported prices, or an empty state. The owner's own prices win over researched bands. The header line, the sidebar and the page title always quote the same numbers as the table shown.
- **Screens and tabs**: the Pricing section (`components/turf/TurfPricing.tsx`, `PriceBands.tsx`). Table A, six columns: rows Morning "6AM - 12PM", Afternoon "12PM - 5PM", Evening "5PM - Close", each with a weekday and a weekend price (`SLOT_TIMES` in `lib/utils/prices.ts`). Table B, price bands by format and time: Morning "5 am to 12 pm", Afternoon "12 to 5 pm", Evening "5 to 9 pm", Night "after 9 pm" (`BAND_TIMES`), with the note "Rates as of <Mon YYYY>. Times are approximate; confirm the rate with the turf." (or "check the rate at the turf." with no number). A missing cell is "-", never ₹0. Unit suffix follows the turf: "/hr", "/90-min slot" or "/person". On a claimed turf with the owner's prices: "from the owner", with "(last set <date>)" when old.
- **States and empty states**: reported prices only: up to three reported lines with "Reported prices, not confirmed by the turf. Check the rate with the turf before you book." (or "...at the turf before you play."). Nothing listed: "Prices not listed yet", or "The owner hasn't added prices yet" on a claimed turf, or "Not listed by the turf yet" when players reported some; then "Call or WhatsApp for slot rates" / "Call for slot rates" / "WhatsApp the turf for slot rates" / "Contact details not listed yet either."; a button "Played here? Share the rate" (or "Paid a different rate? Share it") opening the suggestion sheet; on a page with no number, the quiet owner line "Turf owner? Add your prices on myTapturf". Player-reported range: "A player reports ₹X an hour, under From players below."
- **Who can use it**: public.
- **API routes**: none (part of `turf_page`).
- **Kept on the device**: none.
- **Notes for the app**: use `summarisePagePrice`, `showsPriceBands`, `SLOT_TIMES`, `BAND_TIMES` and `LATE_NIGHT_UNTIL` (2: 12 am and 1 am belong to the night before) from `lib/utils/prices.ts`. Never default a missing price to a number. Card price priority (`summarisePrice`): real range, reported range with "~" and "reported", "See reported prices", else nothing.

### Turf page: amenities, details, opening hours, roof

- **What it does**: lists what the turf has, in plain rows. Only confirmed facts show: a missing or false value is not drawn (never a crossed-out item). Opening hours are a seven-day table with today's row marked "Today", worked out in the browser in India time and again when the tab comes back after midnight.
- **Screens and tabs**: amenities (`TurfAmenities.tsx`): "Covered / netted" or "Partly covered", "Floodlights", "Free parking on premises", "Washroom available", "Changing room", "Sitting area", "Drinking water", "Cafeteria", "Coaching available", "Equipment provided", then any other amenity words from the row. Details (`TurfDetails.tsx`): "Dimensions", "Number of Grounds", "Nearby Landmark", "Grass Condition", "Boundary nets", Website and Instagram links, "Opening hours", and "good to know" notes headed "From public reviews, updated <Mon YYYY>. Confirm with the turf." (or "Check at the turf." with no number).
- **States and empty states**: no hours: "Hours not listed". A closed day reads "Closed"; hours text that did not parse is shown as stored.
- **Who can use it**: public.
- **API routes**: none.
- **Kept on the device**: none.
- **Notes for the app**: Roof: owners choose Covered, Partly covered or Open air on myTapturf; it is stored in `turfs.roof` and keeps `is_covered` in step (covered true, partly and open false, not said null). Lists and the "Covered" filter read `is_covered`; the turf page shows "Partly covered" from `roof`. There is no "Open now" badge on the turf page itself: "Open now" is a list filter; the page marks today's row and the Free slots card shows hours still to come. Hours reading order (`normaliseOpeningHours`): the 24x7 flag, then researched `opening_hours`, then the row's start and end time.

### Turf page: ground sizes and the benchmark sentence

- **What it does**: when the owner gave each ground's length, width and net height on myTapturf, the page shows a "Ground size" card: each ground in feet and metres, drawn to scale from above and from the side, in size words, compared with other turfs, and what it suits.
- **Screens and tabs**: the Ground size card (`components/turf/GroundSize.tsx`, `GroundDiagrams.tsx`). Each ground leads with one sentence, for example "Box 1 is 120 ft long, 70 ft wide and 40 ft high (36.6 × 21.3 × 12.2 m): great for adult cricket, lots of singles and doubles." Then size words (Short, Medium, Long; Narrow, Medium, Wide; Low, Medium, High), benchmark lines such as "Longer than 72% of turfs in Nashik", "Wider than any other turf across India", "About as wide as most turfs in Pune", suitability chips, and the note "Compared with the 34 other turfs in Nashik whose owners shared their size on TapTurf." The card ends "A guide from the sizes; confirm with the turf." (or "check at the turf.").
- **States and empty states**: no sizes: no card at all. Fewer than 20 turfs with sizes in all of India: no percentile lines. Fewer than 10 in the turf's city: the comparison is across India. No net height: the sentence says ", with no net height given".
- **Who can use it**: public.
- **API routes**: none on the player side (the peers are a day-cached server read, `lib/queries/groundSizes.ts`; owners save through `/api/my/ground-sizes`, another section).
- **Kept on the device**: none.
- **Notes for the app**: all constants and sentences are in `lib/turfSize/benchmark.ts` and `sizes.ts`: size bands in feet (length 100 and 140, width 55 and 80, height 25 and 40), `BENCHMARK_MIN_TURFS` 20, `CITY_MIN_TURFS` 10. Sizes are stored in feet in `turfs.ground_sizes`. The same sentence is in the turf's JSON-LD.

### Turf page: map embed, Share location and "This turf on the map"

- **What it does**: "Where you'll play" shows a Google Maps embed of the turf, a "Get directions" link, a one-tap "Share location" button, and a card that opens TapTurf's own map around the turf.
- **Screens and tabs**: the Google embed loads only after Accept on the cookie banner; before that a placeholder offers "Show map" (loads this one map) and "Open in Google Maps" (a plain link). "Share location" opens the phone's share sheet with "📍 <name>", the address, a Google Maps link to the place (by place id, else the point, else a search) and "On TapTurf: <turf page>"; without a share sheet it copies the text and says "Location copied" for two seconds. "This turf on the map" is a drawn card (no request) that on a tap grows into a live mini map with the turfs around it, and an "Open full map" link to `/map?turf=<slug>`.
- **States and empty states**: no coordinates, embed link or address: the whole section is left out. A turf at 0,0 has no "on the map" card. While the mini map loads: "Opening the map".
- **Who can use it**: public.
- **API routes**: `GET /api/map/turfs` (mini map pins); `POST /api/map/views` with kind `mini` when the card is opened.
- **Kept on the device**: none.
- **Notes for the app**: the message builder is `lib/utils/shareLocation.ts`. The share text is the place only, never a game, a time or a person. Nothing loads from Google until a tap or an Accept.

### Claimed, "Managed by", TapTurf verified, and claim prompts

- **What it does**: a turf with an active claim by its owner or manager shows a Claimed badge under its name and a panel at the end of the page saying who runs it. An unclaimed turf shows prompts for its owner, kept few so players do not mistake them for a way to book.
- **Screens and tabs**: claimed: the Claimed pill under the name, then "by @name" and "and N more" (only people with a public username and tagging on), jumping to `#managed-by`; the panel "Managed by @a and @b" with a "TapTurf verified" stamp and, when the prices are theirs, when they set them; then one line for the owner of another turf. On lists and the map a claimed turf has the owner mark on its card. Unclaimed (`lib/turfPage/claimPrompts.ts`): a quiet line under the sport tags "Own or manage this turf? Manage this page, free" (only with a usable number); in an empty Pricing section with no number "Turf owner? Add your prices on myTapturf"; the sidebar line on wide screens (only with a number); and the invite after the reviews: "For the turf's owner or manager", "Is this your turf?", lead text, button "Claim this turf" to `/my?claim=<id>`, a preview of the page with the badge, and a last line "Here to play?" followed by "For bookings, contact the turf directly." (or "If you know the turf's number, tap I know the number." on a page with no number).
- **States and empty states**: nobody can be named: the pill and the panel heading stand alone. A phone never shows more than two prompts plus the invite. A claimed turf shows none.
- **Who can use it**: public to read. Claiming is myTapturf's flow (another section).
- **API routes**: none here. Claim state comes from `turf_page` (`claimed`) and the card column `turfs.claimed`; names from `turf_managers`.
- **Kept on the device**: none.
- **Notes for the app**: "TapTurf verified" means only that the page is claimed; the site never says how the claim was checked. Words are in `CLAIM_COPY`; never a bare "Claim it free". The list filter `f=claimed` gives claimed turfs.

### Trending: the weekly pick and trending by views

- **What it does**: there are two separate labels. The weekly pick is the team's choice of one turf per city (`trending_turfs`): gold. Trending by views is automatic: the top ten turfs across India by turf page views in the last 24 hours, 7 days or 30 days (the server picks the window by how busy the site is): coral, ranks only, never a count, and nothing at all when fewer than five turfs qualify.
- **Screens and tabs**: weekly pick: "Most trending turf in <City> this week" at the top of its page, a spotlight card over the city's list, a gold frame and "Trending this week" on its card, and first place in the default sort. By views: on the turf page a chip over the photos "Trending #3 on TapTurf" with "Number 3 by page views in the last 7 days"; on every list card "Trending #N"; on `/map` with Trending on.
- **States and empty states**: neither label: nothing is shown and no room is held. A failed read counts as nobody trending for 10 minutes.
- **Who can use it**: public.
- **API routes**: `GET /api/map/trending`: `{ window: "24h" | "7d" | "30d", trending: [{ k, y, x, r }] }` where `k` is the turf's slug (else id), `y`/`x` its latitude and longitude to 5 decimals, `r` its rank from 1. Empty list when fewer than 5. 503 `{ error: "unavailable" }` with `Retry-After: 30`. Cached 10 minutes at the CDN, 5 in the browser. No auth.
- **Kept on the device**: sessionStorage `tt_trending_v1`: the answer and its time, reused for 10 minutes per tab (memory when storage is blocked).
- **Notes for the app**: read the route at most once in 10 minutes and only when the screen is idle and visible; never on admin or owner screens (`lib/map/trendingClient.ts`, `lib/keptAnswer.ts`). The by-views label is a label only: no list order reads it. Words: `trendChip`, `trendMeaning`, `trendSpan`, `trendLegend` in `lib/map/trendWire.ts` and `trendingClient.ts`. Constants: `TRENDING_TOP` 10, `TRENDING_MIN_TURFS` 5. The weekly pick comes with the page data and with each list item as `hot: true`.

### Games at this turf, and "On at this turf"

- **What it does**: the turf page lists upcoming open games at the turf with a button to host one there. It also shows live tournaments that have this turf as their venue, while they are on, when the organiser was signed in.
- **Screens and tabs**: "Games at this turf": game cards, soonest first, a repeat shown once as its soonest game, "Show all <N> games" / "Show less", then "Host a game here" / "Create a game here" which opens `/game/create` with the turf prefilled (signed out: the sign-in first). "On at this turf" (or "Coming up at this turf" when every listed tournament is still to start), sub-line "A tournament with this turf as its venue.", up to three cards: the tournament's name, a "Live now · Titans v Kings" row per match being scored (link to `/live/<code>`), a line such as "League + final · Started 16 Nov · 4 of 6 matches played" or "League + final · Starts Sat 12 Dec · 7 matches", "Next: Match 5 · Strikers v Kings · Sat 28 Nov, 7:30 pm", and "Points table and fixtures" (or "Series score and fixtures") to `/tournament/<code>`.
- **States and empty states**: no games: an empty line with the host button (someone who played here sees a "You played here on ..." line from the profile section). Nothing on: no section, no heading, no empty state.
- **Who can use it**: public to read; hosting needs a sign-in.
- **API routes**: games come with `turf_page`. `GET /api/turf-events` (not on this section's list; it exists in code): `{ turfs: [{ turf, tournaments: [{ code, name, format, legs, matches, playoffs, started, starts, played, total, live: [{ code, home, away }], next }] }] }` for all of India, at most 200 turfs and 3 tournaments a turf; cached 60 s; 503 on a failed read; an empty list before its database file is applied.
- **Kept on the device**: sessionStorage `tt_turf_events_v1` (the answer for 5 minutes per tab).
- **Notes for the app**: the "On at this turf" section depends on `supabase/migrations/20261128_turf_events.sql`. A live match that is not a tournament fixture is never shown (its venue is typed text, never a turf id). It never says who organises the tournament. Words and parsing: `lib/tournament/turfEvents.ts`. On the web the section appears only while its place is off screen so nothing in view moves; an app can simply render it when the data arrives.

### "From players": suggested info, and pages with no number

- **What it does**: any signed-in person can add what they know about a turf: a contact number, a WhatsApp number, a price range per hour, opening hours, sports, facilities and a note, and how they know the turf (player, owner, staff, other). Suggestions never overwrite the turf's own row. A suggested phone number shows only after a human check; until then it is masked. One suggestion per person per turf; sending again edits it.
- **Screens and tabs**: the "From players" section on the turf page (`components/turf/TurfSuggestions.tsx`) with the suggestion sheet: "How do you know this turf?", "Contact number", "WhatsApp number (optional)", "Price per hour", "Opening hours", "Sports played here", facility chips, "Anything else?", button "Send suggestion" / "Save changes". On a page with no number, the bar and sidebar card offer Get directions, the turf's website or Instagram, and "I know the number" which opens the sheet with the number field first.
- **States and empty states**: errors: "That phone number doesn't look right. Use a 10 digit Indian number.", "That WhatsApp number doesn't look right.", "Prices should be between ₹100 and ₹20,000 per hour.", "Add at least one detail before sending." Done: "Thank you!" / "Your info is now on the page. Phone numbers show up after a quick check."; "Updated" / "Your changes are on the page, marked as edited. A new phone number shows up after a quick check."; "Nothing changed" / "Your info is already up to date."
- **Who can use it**: signed in to send; public to read.
- **API routes**: none under `/api`. The browser calls Supabase functions directly: `get_turf_suggestions(p_turf_id)`, `get_my_turf_suggestion(p_turf_id, p_user_id)`, `save_turf_suggestion(p_turf_id, p_user_id, p_submitter_name, p_relationship, p_contact_phone, p_whatsapp_phone, p_price_min, p_price_max, p_price_notes, p_opening_hours, p_sports, p_amenities, p_notes)` returning created, updated or unchanged (`lib/queries/suggestions.ts`). The first list comes with `turf_page`.
- **Kept on the device**: none.
- **Notes for the app**: these functions take the user id from the caller (they are not the verified-caller routes). A page with no number shows no claim link in its bar or card; the no-number rules are in `lib/turfPage/noContact.ts`.

### Contacting a turf: Call, WhatsApp, the sign-in gate, and what is counted

- **What it does**: TapTurf takes no bookings and no payment. A player calls or WhatsApps the turf. Reading the page needs no sign-in, but the Call and WhatsApp links are gated: a signed-out tap opens the sign-in instead of the dialer, and the person taps again once signed in. Every tap is counted, signed in or not.
- **Screens and tabs**: turf page phone bar and wide-screen sidebar (`components/ui/CTAButtons.tsx`). Call dials the first dialable number of owner phone, contact phone, landline. WhatsApp uses the WhatsApp number if set, else the call number when it is a mobile; a landline alone gets Call only ("Call (landline)"). On the turf page "Ask for a slot" takes WhatsApp's place (not for a members' club). The plain WhatsApp message is: "Hi! I'm interested in booking *<name>*.", the address, "Found you on TapTurf: <turf page>", "Could you share available slots and pricing?", "Thanks!" (`lib/utils/whatsapp.ts`). A compact variant of the same two buttons is used in Ask's comparison table.
- **States and empty states**: signed out: the tap is counted with `signed_in` false and the sign-in opens. No usable number: no buttons, the no-number card instead.
- **Who can use it**: signed in (either kind) to actually open the dialer or WhatsApp.
- **API routes**: none under `/api`. Each tap calls the Supabase function `log_turf_contact_click(p_turf_id, p_kind: "call" | "whatsapp", p_source, p_signed_in, p_user_id)` with the anon key, keepalive, fire and forget (`lib/analytics/contactClicks.ts`). Sources used: `turf_bar`, `turf_sidebar`, `slot_ask`, `turf_slots`, `suggested_number` and others up to 40 characters of `[a-z0-9_]`.
- **Kept on the device**: a tap that opened the dialer or WhatsApp is noted in sessionStorage `tapturf_contact_tap_v1` for the "Did you get a slot?" card.
- **Notes for the app**: the account id on a tap is whatever the client sends (the function checks nothing), so send the signed-in account's id. A unique contact in the admin is one (account, turf) pair. GA events (`turf_call_click`, `turf_whatsapp_click`) fire only after Accept. Numbers are normalised as Indian numbers (`lib/utils/phone.ts`); WhatsApp links are `wa.me` links built by `buildWhatsAppLink`.

### "Ask for a slot"

- **What it does**: on a turf page only, the player picks a day, a start time, a length, a sport and optionally a player count, and WhatsApp opens with a written message they can edit. Opening the sheet needs no sign-in; Send does. The ask (never the message or who sent it) is stored so owners and the team can see which times players ask for.
- **Screens and tabs**: the sheet `components/turf/SlotAskSheet.tsx` (title "Ask for a slot", lead "Pick a time. WhatsApp opens with your message, ready to edit. The turf replies there."). "Day": Today, Tomorrow and five more India dates. "Start time": the turf's own hours with past hours left out (half-hour starts where the turf opens on one). "How long": 1 h, 1.5 h, 2 h, 3 h. "Sport": only when the turf lists more than one. "Players": a stepper, blank at first (starts at 10 for a team sport, 4 otherwise; 2 to 30). Foot: "Send on WhatsApp" (disabled until a time is picked: "Pick a start time") and "Just message them" (the plain chat). Where the owner's Free slots are fresh, starts not marked Booked carry a "Free" dot and the legend "Free: marked by the owner. Other hours may be open too, so ask." On a turf that takes booking requests a free start opens the request sheet instead ("Free: marked by the owner. Tap one to send the turf a request on TapTurf. For other hours, ask on WhatsApp.").
- **States and empty states**: hours unknown for a day: 5 AM to 1 AM with "We don't have this turf's hours for this day, so these are the usual ones." Closed day: "Closed on Mondays. Pick another day." Nothing left today: "No hours left today. Pick another day." Signed out: "Quick sign-in first. Your choice is kept."; back from sign-in: "You're signed in. Send your message."
- **Who can use it**: anyone can pick; a signed-in person can send.
- **API routes**: `POST /api/slot-ask`, JSON `{ turf, date, hour, minute?, minutes, sport?, players?, signed }`: `turf` a UUID, `date` the India calendar date of the start (`YYYY-MM-DD`), `hour` 0 to 23, `minute` 0 to 59, `minutes` one of 60, 90, 120, 180, `sport` the turf's own label in lower case, `players` 1 to 60, `signed` boolean. Any other key makes it a 400. Response `{ ok: boolean }`; 204 with nothing stored for a bot, a prefetch, a request not from the site's own page, or more than 20 asks from one network in 10 minutes. No auth is read. The database (`slot_ask_add`) takes only active turfs, a date from yesterday to 8 days on, a sport the turf lists, 100 a turf and 5000 in all per India day. Sent with keepalive and never waited on.
- **Kept on the device**: sessionStorage `tapturf_slot_ask_draft_v1`: a signed-out person's choice, kept 30 minutes, so the sheet reopens with it after sign-in.
- **Notes for the app**: the message is `slotAskMessage` in `lib/slotAsk/message.ts`: one line, at most 300 characters, for example "Hi! Is Kings Turf Arena free on Sat 21 Nov, 7 PM to 8 PM for football (about 10 players)? Found you on TapTurf: <page>?utm_source=whatsapp-ask". Today and tomorrow are said so ("today (Wed 18 Nov), 7 PM to 8 PM"); an hour after midnight names its night ("(late Sat night)"). The send is also a WhatsApp contact tap with source `slot_ask`. Because the route only counts requests from the site's own page, the app's asks will not be stored unless the server is changed. Depends on `supabase/migrations/20261118_slot_asks.sql`; without it WhatsApp still opens and nothing is stored.

### Free slots card (the owner's marked hours)

- **What it does**: on a claimed turf with a number, the page shows the start times the owner marked free on myTapturf, only while the owner changed or confirmed them in the last 24 hours, and never past hours. An hour with no mark is free. Tapping a time asks the turf on WhatsApp with the day and time in the message (or calls where there is no WhatsApp), behind the same sign-in as the page's buttons. On a turf that takes booking requests the time opens the request sheet.
- **Screens and tabs**: the card `components/turf/FreeSlotsCard.tsx`, title "Free slots", "Updated 2 h ago by the owner", day chips (Today, Tomorrow, five more, plus last night's after-midnight hours when some are left), a grid of start times, an "After midnight" group, a hint ("Tap a time to ask the turf on WhatsApp." / "Tap a time to call the turf." / "Tap a time to send a request. The turf confirms."), and a last line "Free means the owner marked the hour free; the turf confirms it. For bookings, contact the turf directly." (members' club: "Members' club: ask the turf about guest access."; a requests turf: "Free means the owner marked the hour free. Pay at the turf; nothing is paid online."). The WhatsApp message for a time: "Hi! Is 7 PM to 8 PM today (Thu 5 Nov) free at *<name>*? I'd like to book it." then "Found you on TapTurf: <page>".
- **States and empty states**: nothing fresh, an unclaimed turf, a page with no number, or a failed read: no card at all. A day with nothing free: "No free slots marked for the rest of today." / "...for tomorrow." / "...for Saturday." / "...for Saturday night."
- **Who can use it**: public to see; signed in to tap through.
- **API routes**: `GET /api/availability/<turf uuid>` (lowercase id, no query string): `{ fresh: true, updated_at, now, booked: [slot keys], requests: boolean }` or `{ fresh: false }`. A slot key is the start in India time, `2026-11-05T19:00`; an after-midnight hour has the next calendar date. 404 `{ error: "not_found" }` for any other spelling, 400 `{ error: "bad_request" }` for a query string. Never 503: a failed read is `{ fresh: false }`. Cached 60 s at the CDN plus 60 s stale. No auth.
- **Kept on the device**: none.
- **Notes for the app**: slot maths is `lib/availability/slots.ts`: one-hour slots (`SLOT_MINUTES` 60), `FRESH_HOURS` 24, `DAYS_SHOWN` 7, `AHEAD_DAYS` 8, at most 384 marks a turf, re-read when the app comes back after 5 minutes (`REFETCH_AFTER_MS`). Build the day and hour grid from the turf's hours with `slotDays`, then remove `booked`. Use the server's `now` rather than the device clock (`clientNow`). The deep link `/turf/<slug>#free-slots` opens the page at the card. Depends on `supabase/migrations/20261105_turf_availability.sql`.

### Free hours nearby

- **What it does**: one cached read of all of India says which turfs' owners have free hours showing now, with their next free start times in the next 36 hours. It feeds the "Free hours marked" filter, a public route, the "Slot was full" link on the outcome card and Ask TapTurf's free-hours answers.
- **Screens and tabs**: no screen of its own; see the Filters sheet, the outcome card and Ask.
- **States and empty states**: a turf whose page has no number is left out. None marked is said plainly; a failed read is an error, never "none".
- **Who can use it**: public.
- **API routes**: `GET /api/availability/free/<city|india>` (no query string): `{ now, turfs: [{ id, slug, name, area, city, lat, lng, updatedAt, requests, days: [{ date, night?, keys: [slot keys] }] }] }`. 404 for a bad scope, 400 for a query string, 503 `{ error: "unavailable" }` (kept 15 s) when the read fails. Cached 60 s plus 60 s stale. No auth.
- **Kept on the device**: none.
- **Notes for the app**: constants in `lib/availability/free.ts`: `FREE_WINDOW_HOURS` 36, at most 200 turfs and 24 keys a turf. The card line is built by `freeLine` at the current time ("Free today", "Free tonight", "Free tomorrow", or a weekday), so an hour drops off once it starts; update it every minute. Depends on `supabase/migrations/20261111_free_slots_nearby.sql`.

### Booking requests where a turf takes them (the player's side)

- **What it does**: a pilot, off per turf until its owner turns on "Take booking requests on TapTurf". On such a turf with fresh free slots and a number, a signed-in player with a verified phone number asks for 1 to 3 consecutive free hours with an optional note. The turf confirms or declines on myTapturf; the player pays at the turf; nothing is paid online. A waiting request expires at its start. Confirming marks the hours Booked and declines other waiting requests for them. Every step is an in-app notification, never email or SMS to the player.
- **Screens and tabs**: the request sheet `components/turf/RequestSheet.tsx`, opened from a free time on the Free slots card or the Ask for a slot sheet: title "Request this time", "How long?" (1 hour, 2 hours, 3 hours, each with its range such as "7 PM to 9 PM", only as many as are free in a row), "Note for the turf (optional)" (140 characters, placeholder "For example: 5-a-side, 10 players"), "The turf will see your name and number.", "Pay at the turf; nothing is paid online.", "The turf confirms or declines. You'll get a message.", button "Send request", and "Or ask on WhatsApp" / "Or call the turf". After sending: "Request sent." / "The turf confirms here; you'll get a message." / "Pay at the turf.", "Tell the turf on WhatsApp" (message: "Hi! I just sent a request on TapTurf for *<name>*: <when>. Please confirm it on myTapturf: https://www.tapturf.in/my") and "See your requests". The player's list is on the Me tab's Requests under "Turf requests" (another section draws it) with a status pill and "Cancel request" ("Cancel this? The turf will be told." / "Yes, cancel" / "Keep it").
- **States and empty states**: statuses and their lines (`ME_COPY`): Waiting "The turf confirms here; you'll get a message."; Confirmed "Confirmed. Pay at the turf."; Declined "The turf declined this." or "Those hours went to someone else."; Cancelled "You cancelled this." or "The turf cancelled this."; Expired "No answer before it started." Sheet refusals (`SHEET_COPY`): signed out "Log in to send a request."; Google account with no verified number "Add your phone number first" / "The turf needs a number to reach you. Add it in your profile, then come back here." / "Add your number"; "That time isn't free any more. Pick another time."; "This turf isn't taking requests right now. You can still contact the turf directly."; "This is your turf. Players' requests show on myTapturf."; "You have 3 requests waiting for an answer. Cancel one on your Me tab, or wait for an answer."; "You already have a request waiting at this turf for <day>."; "You already have a request waiting at this turf for some of these hours."; "You've sent 10 requests today. Try again tomorrow."; "Your login ended. Log in again to send a request."; "Couldn't send. Check your connection and try again." Cancel: "It has started, so it can't be cancelled here. Contact the turf directly."; "The turf confirmed this just now. Tap Cancel if you still want to cancel it."
- **Who can use it**: signed in, with a verified phone number (a phone sign-in's own number counts; a Google account must add one). Not the turf's own owner or manager. The server decides from the Bearer token and a server-key database function that checks every rule again.
- **API routes**:

| Route | Request | Response | Errors |
|---|---|---|---|
| `POST /api/booking-requests` | JSON `{ turf_id, at, hours, note }`; `at` is the first hour's slot key, `hours` 1 to 3, `note` up to 140 characters or null | `{ r: "ok", request }` | 400 `bad` `{ field }` or `{ reason: "gone" }`; 409 `not_allowed` `{ reason: "off" \| "own" \| "no_phone" \| "started" }`; 409 `conflict` `{ reason: "taken", booked: [keys] }`, `{ reason: "past" }`; 429 `limit` `{ reason: "day" \| "overlap" \| "waiting" \| "sends" }`; 401 `sign_in`; 404 `new` (no account yet); 429 `slow`; 503 `unavailable` (with `reason: "not_ready"` before the database file) |
| `GET /api/booking-requests` | none | `{ ready, requests: [request] }`, newest first, at most 50 | 401, 429, 503 |
| `DELETE /api/booking-requests/<id>?expect=waiting\|confirmed` | `expect` is the state the screen showed | `{ r: "ok", status: "cancelled", request }` | 409 `conflict` `{ reason: "answered", status }` when the state changed meanwhile; 409 `not_allowed` `{ reason: "started" }`; 400 for a bad id or `expect` |

  A `request` is `{ id, turf_id, turf_name, turf_slug, at, hours, when, note, status, changed_by, reason, created_at, changed_at, can_cancel }`; `status` is `waiting | confirmed | declined | cancelled | expired`; `changed_by` is `owner | player | taken | clock`; `when` reads "Sun 8 Nov, 7 PM to 9 PM". No answer ever carries a phone number. All private, never cached. Per-network limits: 60 reads and 20 writes a minute.
- **Kept on the device**: none.
- **Notes for the app**: limits in `lib/booking/requests.ts`: `MAX_HOURS` 3, `MAX_WAITING` 3 across all turfs, `MAX_PER_TURF_DAY` 1, `MAX_SENDS_PER_DAY` 10, `LIST_MAX` 50, `NOTE_MAX` 140. Whether a turf takes requests comes only from `GET /api/availability/<id>` (`requests: true`). Always pass `expect` when cancelling so a one-tap cancel of a waiting request never cancels one the turf just confirmed. Read the list again each time the screen is shown; there is no polling. Players' words never say "book", "instant" or "guaranteed". Depends on `supabase/migrations/20261106_booking_requests.sql`.

### "Did you get a slot?" card and its anti-nag rules

- **What it does**: after a Call or WhatsApp tap that actually opened the dialer or WhatsApp, when the player comes back to the site a small card over the bottom bar asks once whether they got a slot. The answer is stored with nothing about the player. It is not a modal: no backdrop, ✕ and Esc close it.
- **Screens and tabs**: the card `components/outcome/OutcomeCard.tsx` in the root layout. Step 1: "Back from <turf>?" / "Did you get a slot?" with "Yes! 🎉", "Not this time", "Still deciding". After an Ask for a slot tap it asks "Did you get the 7 PM slot at <turf>?" with "You asked about <day>." and skips the time questions. Yes: "Nice! When are you playing?" with Today, Tomorrow, Later and an hour row (5 AM to 11 PM, then 12 AM and 1 AM, opened at the next hour in India), "Skip", "Done". Not this time: "Ah, what happened?" with "Slot was full", "Too pricey", "No reply", "Wrong number", "Just asking"; "Slot was full" asks "Which time did you want?" and may show "See turfs with free hours in <City>" linking `/<city>?f=free`. Thanks lines: "Have a great game! ⚽", "Got it, thanks! This helps us show free hours.", "Thanks for telling us. We'll check this number.", "Thanks! 🙌", "No worries! Good luck 🙂".
- **States and empty states**: the rules (`lib/outcome/prompt.ts`): asked only on a return (the page was hidden or the window lost focus after the tap) 15 seconds to 3 hours after the tap; after an Ask for a slot tap, 15 minutes to 12 hours; a sooner return waits for the next one; once per tap and only the latest tap; not for a turf answered about in the last 7 days; at most 2 asks a day per device (India's day); ✕ snoozes all asks for 3 days; never on `/admin`, `/my`, `/report`, `/email` or an auction's own pages; it waits while the cookie card, the Ask panel or any modal sheet is open; with storage blocked nothing is asked.
- **Who can use it**: whoever made the tap (so in practice signed in); the route reads no sign-in.
- **API routes**: `POST /api/contact-outcome`, JSON `{ turf, kind, source, outcome, reason?, day?, hour?, signed }`: `kind` `call | whatsapp`; `source` the tap's source; `outcome` `got_slot | not_this_time | deciding | dismissed`; `reason` (only with `not_this_time`) `full | price | no_reply | wrong_number | just_asking`; `day` (only with `got_slot` or reason `full`) `today | tomorrow`; `hour` 0 to 23 (only with a day). Response `{ ok: true, free?: { href, city } }` or `{ ok: false }`; 400 for a body that is not exactly an answer; 204 for a bot, prefetch, another site's page, or more than 20 from one network in 10 minutes. One answer per tap, sent at the end of the flow: `dismissed` on ✕ at the question, what was said so far on a later ✕, nothing when they just leave. The database (`contact_outcome_add`) caps 40 a turf and 3000 in all per India day.
- **Kept on the device**: sessionStorage `tapturf_contact_tap_v1` (the waiting tap: turf, name, kind, source, signed in, the asked time). localStorage `tapturf_contact_asks_v1` (snooze end, turfs answered and when, today's count; at most 30 turfs). First-party, no identifier, never sent.
- **Notes for the app**: constants `MIN_AWAY_MS`, `MAX_AGE_MS`, `ASK_MIN_AWAY_MS`, `ASK_MAX_AGE_MS`, `SAME_TURF_MS`, `SNOOZE_MS`, `MAX_ASKS_PER_DAY`, `ANSWERED_MAX` in `lib/outcome/prompt.ts`; words in `OUTCOME_COPY` (`lib/outcome/outcome.ts`), never "book". On a phone app "the player is back" maps to the app returning to the foreground after the dialer or WhatsApp. The route only counts requests from the site's own page. Depends on `supabase/migrations/20261113_contact_outcomes.sql`.

### Favourites and recently viewed

- **What it does**: a heart on the turf page saves it to favourites; opening a turf page notes it as recently viewed. Both lists live in this browser only: no sign-in, never sent to TapTurf and never read from it.
- **Screens and tabs**: the heart "Save" / "Saved" beside the turf's name (`components/myTurfs/SaveTurfButton.tsx`). Two strips on the home page, "Your favourites" ("Turfs you saved, kept on this phone.") and "Recently viewed" ("Turfs you opened lately, kept on this phone."), each with "See all". `/turfs/saved` ("Your turfs", noindex): every favourite with a button to take it out, the recents with "Clear recently viewed", and "Find turfs". Linked from the header menu as "Favourites and recently viewed".
- **States and empty states**: "No favourites yet. Tap the heart on a turf's page to save it here."; "Turfs you open will show here."; at 50: "You can keep 50 favourites. Take one out to add another."; storage blocked: "This browser isn't keeping anything for TapTurf, so favourites can't be saved here." A recent turf that is a favourite shows only among the favourites.
- **Who can use it**: public.
- **API routes**: none.
- **Kept on the device**: localStorage `tapturf_fav_turfs_v1` (at most 50) and `tapturf_recent_turfs_v1` (the latest 12). Each entry: `{ id, slug, name, place, photo, at }`; a photo is an https link or a path on the site. Refreshed whenever the turf's page is opened.
- **Notes for the app**: `lib/myTurfs/store.ts` has every rule and word. Not done on the web: a heart on list cards, favourites kept with an account across devices, hiding a turf that has since been taken off (its tile opens the not-found page). The tiles carry no rating or price because they would go stale.

### Reviews on a turf: reading, Helpful votes and "Report this review"

- **What it does**: the "Player reports" section shows the Google rating summary, TapTurf players' own reports (stars, a tip, a per-part scorecard, photos), and a short "What players say" summary. A signed-in person can mark someone else's TapTurf report Helpful and can report a review to TapTurf.
- **Screens and tabs**: on the turf page (`components/turf/TurfReviews.tsx`, `components/turf/reviews/`): summary cards (Google rating and "<N> Google reviews" with "Read them on Google" to Google Maps only; "Summarised by TapTurf from <N> written ... reviews."); the scorecard bars per part (Pitch, Lights, Nets, Goals, Lines, Staff, Washroom, Value) with reason chips; the would-play-again share; the list of reviews, each with name ("TapTurf player" or "Google user" when unnamed), date ("Updated <Mon YYYY>" when edited), stars, sport and when played, chips, the tip, up to 3 photo thumbnails that open a viewer, a "Played here (verified)" badge (help text "Played a TapTurf game here"), a "Helpful" button with its count, and "Report this review". The flag sheet lists reasons: "Fake, or they didn't play here", "Abusive or hateful", "Spam or ads", "Shares someone's personal details", "Something else", with a note up to 300 characters.
- **States and empty states**: bars show only from 3 ratings of a part (`BAR_MIN`); play-again only from 3 answers. Flag answers: "Thanks. TapTurf will look at this review. It stays up while we do."; "You've already reported this review. TapTurf will look at it."; "That's your own review. You can edit or remove it instead."; "This review is no longer on the page."; "That's 10 reports today. Try again tomorrow."; "Your login ended. Log in again to report this review."; "Reporting a review isn't open yet. Try again soon." Signed out, Helpful and Report ask to log in.
- **Who can use it**: public to read. Voting and flagging: signed in, on someone else's TapTurf report (not your own, not a Google review). Verified from the Bearer token.
- **API routes**:
  - `GET /api/reviews?turf=<uuid>` (signed in): `{ mine, voted: [review ids], blocked: "own_turf" | null, hint, my_price, daily }`. `mine` is the caller's own report in any status with their private note; `hint` suggests the rate card (`{ kind: "game" | "call" | "whatsapp", at, sport?, played_when? }`); `daily` is `{ allowed, posted, played, full }`.
  - `POST /api/reviews/vote`, JSON `{ review_id, on }`: `{ r: "ok", on, upvotes }`; 409 `not_allowed` `{ reason: "own" | "google" }`; 400 `{ reason: "gone" }`.
  - `POST /api/reviews/flag`, JSON `{ review_id, reason, detail }` (`reason` one of `not_played | abusive | spam | personal | other`, `detail` up to 300): `{ r: "ok", already }`; same refusals as a vote; 429 past 10 a day; 503 `{ reason: "not_ready" }` before the database file.
  - All need `Authorization: Bearer <token>`; 401 `sign_in`, 404 `new`, 429 `slow`, 503 `unavailable`. Per-network limits a minute: 60 reads, 40 votes, 10 flags.
- **Kept on the device**: none for reading.
- **Notes for the app**: the public list, stats, scorecard counts and play-again counts come with `turf_page`; only the viewer's own data needs `GET /api/reviews`. A review's `status` is `live | held | hidden | removed`. A flagged review stays up while the team looks. The turf's JSON-LD carries an aggregate rating only from TapTurf players' own live reports, from 5 of them. Flagging and "Played here (verified)" depend on `supabase/migrations/20261102_reviews_trust.sql`.

### Writing a review (a game report), with photos

- **What it does**: a signed-in player rates a turf they played at: overall stars, what and when they played, one tap per part of the turf with optional reason chips, would they play again, an optional public tip, the price they paid per hour, an optional private note for the owner, and up to 3 photos. One report per account per turf; posting again edits it. One new report a day, or one for each turf played at that day through a TapTurf game (India time). Someone who owns or manages the turf cannot rate it.
- **Screens and tabs**: a rate card at the top of "Player reports" where the first star is tapped (`RateInline.tsx`), then a three-screen sheet (`ReportSheet.tsx`, `steps/`): 1 "How was your game?" (stars with words Bad, Not great, Okay, Good, Loved it); 2 "Quick scorecard" (sport, when: morning, afternoon, evening, night; each part Needs work, Okay or Great with up to 3 chips; Lights only for an evening or night game; one sport row among Nets, Goals, Lines; at most 6 parts); 3 wrap-up (play again, "Rupees per hour", the tip box "Type here, or leave it" up to 500 characters, the private note up to 400 with "Only the turf's owner and TapTurf see this. It never shows on the page.", a show-my-name choice for the note, "Photos from your game", and the line "Posting as <name>. Your name, stars, taps, tip and photos are public. The private note never is."). Buttons: "Post", "Save changes", or "Log in to post" when signed out. Thanks screen: "Posted. Thanks, <name>!" / "Saved." / "Thanks. We'll check it first.", when the note reaches the owner, and "Send to your team" with a share link. The sheet also opens from `/turf/<slug>?rate=1`.
- **States and empty states**: errors: "You manage this turf, so you can't rate it. You can see what players say on myTapturf."; "You've already rated this turf. Posting this replaces that report."; daily limit: "You can post one review a day. Played at more than one turf today? Each one you played at counts. Your answers stay on this phone, so you can post tomorrow."; contact details in the tip: "Please take out phone numbers, emails, links and @handles. The turf's contact is already on this page."; in the note: "Please take out phone numbers, emails and links. ..."; "Finish signing up to post."; "Your login ended. Log in again to post; your answers are saved."; "This turf isn't taking reports right now."; "Couldn't post just now. Your answers are saved on this phone." Held for checking: "Reports from turf owners, and many at once on one turf, are checked before they show. Yours goes on the page once it's through." Photo errors: "That photo seems to show a number, a document or a code. Pick another one."; "That looks like a poster, an ad or a screenshot. Add a photo you took at the turf."; "We couldn't see the turf in that photo. Add one of the pitch, the court or your game."; "We couldn't check your photo just now, so it wasn't added. Try again in a few minutes."; "That's 10 photos today. Try again tomorrow."; "Up to 3 photos on a report."; "That photo is too small to show. Pick a bigger one."; "We couldn't open that photo. If it's an HEIC photo, share it as JPG from your gallery and try again."
- **Who can use it**: signed in (either kind), with a finished account, not a manager of that turf. The line shown to writers: "Only review a turf you have actually played at."
- **API routes**:
  - `POST /api/reviews`, JSON `ReportBody` (`lib/reviews/types.ts`): `{ turf_id, rating (1 to 5), sport?, played_when?, aspects? ({ <part>: { score: -1 | 0 | 1, tags?: [] } }), play_again? (-1 | 0 | 1), comment?, note? ({ body, show_name }), price_paid? (up to 20000), channel? ("turf_page" | "link" | "edit"), ms?, base? (the id of the report being replaced, null for a new one), photos? (up to 3 photo ids) }`. Response `{ r: "ok", created, review, note: { delivers: "tomorrow" | "batch" | "on_claim", at } | null, after: { tapturf_n, aspects }, price_saved }`. Refusals: 409 `not_allowed` `{ reason: "own_turf" }`; 409 `conflict` `{ reason: "exists", review }` when the account already has a report and `base` does not name it; 400 `{ reason: "contact_info", field: "comment" | "note" }`; 400 `{ reason: "gone" }`; 429 `limit` `{ reason: "daily", allowed, played }`.
  - `DELETE /api/reviews?turf=<uuid>`: takes the caller's report off the page (`{ r: "ok" }`); nothing is deleted.
  - `GET /api/reviews/photos`: `{ ready, upload, left }` (whether photos exist on this database, whether uploads are on now, how many the account may still add today).
  - `POST /api/reviews/photos?turf=<uuid>`: multipart form with files `full` and `thumb` (same image type). Response `{ r: "ok", photo: { id, path, thumb, w, h }, left }`. Errors carry `problem` (`not_photo`, `too_big`, `too_small`, or from the check `personal_info`, `spam`, `not_venue`, `other`) or `reason` (`own_turf`, `gone`); error names include `bad`, `refused`, `unchecked`, `limit`, `not_allowed` (HTTP status of `refused` and `unchecked` not confirmed in code read).
  - `DELETE /api/reviews/photos?id=<uuid>`: removes a photo not yet on a report.
  - `POST /api/reviews/photos/sweep`: internal, called by the database's quarter-hour job with the `x-revalidate-secret` header; removes files of photos nothing shows any more. 401 without the secret.
  - All but the sweep need the Bearer token. Limits a minute per network: 20 writes, 30 photo reads.
- **Kept on the device**: localStorage `tt_report_<turfId>`-style draft per turf (key prefix in `lib/reviews/draft.ts`; exact prefix not confirmed), kept 14 days, so answers survive a sign-in or a failed post. sessionStorage `tt_report_waiting`: a report waiting on a sign-in, good for 30 minutes, then posted automatically.
- **Notes for the app**: photo rules in `lib/reviews/photos.ts` (`REVIEW_PHOTOS`): 3 a report, 10 uploads a day, long side 1600 px and thumbnail 360 px, shorter side at least 480 px, 1 MB and 128 KB limits, the device shrinks and re-encodes before upload (`photoPrep.ts`), camera details are stripped, each photo is checked by an automated judge before it is stored, files live in the `review-photos` bucket, a photo never posted is removed after 2 days. The catalogue of parts and chips is `lib/reviews/catalog.ts` and must match the database's. Text limits `TIP_MAX` 500, `NOTE_MAX` 400 (`lib/reviews/screen.ts`). The private note reaches the owner the next morning at 9 India time, or in a batch of three when unnamed, or when the turf is claimed.

### The map

- **What it does**: `/map` shows every active turf with a location as pins on a street map, and open games as a second layer. A list beside the map (wide screens) or in a sheet over it (phones) shows what is in view, top rated first, or nearest first after "Near me". Two optional overlays: "Popular" (a heatmap of turf page views over the last 30 days) and "Trending" (ranks by views).
- **Screens and tabs**: `/map` (`components/map/MapExplorer.tsx`, `engine.ts`; MapLibre with OpenFreeMap's street map, loaded only on this page). Top bar: a Turfs / Games switch (Games shows a count), "Near me", "Popular", "Trending" (turfs only), then sport chips ("All sports" and the chips the data has). Pins: a price pill, or the price alone or a dot where pills would crowd; count bubbles where pins cluster; games as green "when" pills. A tap opens the place's card (`PickCard.tsx`) with a link to the turf or game page. Legends: Popular "Fewer views" to "More"; Trending "Most viewed · last 7 days". The list shows a first batch and adds more with "Show more". Phones: the list is a bottom sheet whose closed state shows the handle and "<N> turfs in this area"; the Ask pill is icon-only here.
- **States and empty states**: "Loading turfs" / "Loading games"; "Couldn't load turfs"; nothing in view: "No turfs here." or "No open games here right now." with "Zoom out or move the map."; Popular with too little data: "Not enough views yet to show popular turfs."; Trending with none: "No turfs are trending right now." (or the not-enough-views line); map failures: "This browser can't show the map. The list still works." / "The street map couldn't load. The pins and the list still work."; location: "Location is blocked. Allow it in your browser's site settings, then try again." / "Finding your location took too long. Try again." / "Couldn't find your location. Try again outdoors or with GPS on."
- **Who can use it**: public.
- **API routes**:

| Route | Response | Caching |
|---|---|---|
| `GET /api/map/turfs` | `{ turfs: [{ k, n, p?, c?, y, x, s?, r?, v?, pr?, u?, sm?, m?, ph?, h?, o? }] }`: key (slug else id), name, place, city id, latitude, longitude, sports, rating, review count, six prices (morning, afternoon, evening, then weekends), price unit, slot minutes, reported prices, one photo, open 24 hours, claimed. Public listing fields only, never a phone. Top rated first. | 15 min CDN, 10 min browser; 503 `unavailable` |
| `GET /api/map/heat` | `{ heat: [{ k, y, x, l }] }`, `l` a level 1 to 5 (rank by views over 30 days, never a count). Empty before its database file. | 1 hour CDN |
| `GET /api/map/trending` | see Trending | 10 min |
| `POST /api/map/views` | Counts map use. JSON `{ k: "view" \| "tap" \| "mini", u?: true, v: <random tag> }`; `u` only on a view, true for the browser's first of the India day. Always 204 (400 for a body that is not a use). A signed-in browser sends its Bearer token so the account is put on the count. Only counted from the site's own page. | never cached |
| `GET /api/map/games` (not on this section's list) | `{ games: [...] }`: every open game whose turf has a location, soonest first, card fields only. | 1 min |

- **Kept on the device**: localStorage `tapturf_map_seen_v1` (`{ d, at }`: the India day of the last unique view and when a view was last counted). The view, the switch and the chip live in the URL: `?b=<west,south,east,north>` (4 decimals), `?show=games`, `?sport=<chip>`, `?city=<slug>`, `?turf=<slug>`. A view found with "Near me" never goes into the URL. The page's history entry keeps the sheet, list length, picked card and overlays so Back finds them.
- **Notes for the app**: deep links: `/map`, `/map?city=<slug>&b=...` (the list's Map button), `/map?turf=<slug>` (a turf page's "Open full map", opens around that turf with its card open), `/map?show=games`. Map limits: India bounds `[68.1, 6.7, 97.4, 35.6]`, max bounds `[55, -2, 110, 42]` (`lib/map/view.ts`). Popular and Trending are off on every visit and fetched only when turned on. The map is not indexed. Never record where on the map anyone looked. Heat depends on `supabase/migrations/20261101_map_turf_heat.sql`; the trending window on `20261102_map_trending_window.sql`.

### Ask TapTurf (the chat)

- **What it does**: one chat box for the whole site. It answers turf searches ("box cricket near me under ₹1,000"), game searches, comparisons of two or more venues, questions about one venue, free hours ("which turf is free tonight"), "host a game Saturday 7pm" (hands a draft to the create-game wizard), which free tool fits, a turf owner's questions, and on a blog post the article itself. Hinglish works. Follow-ups build on the last three answered turns. Answers on live score pages, tournament pages and auctions belong to other sections.
- **Screens and tabs**: a floating "Ask TapTurf" pill on most pages opens the panel (`components/ask/AskPanel.tsx`, `AskLauncher.tsx`, `AskProvider.tsx`). The home hero has an Ask box (placeholder "Ask for a turf, a game, or compare two") with example chips. A turf page has an "Ask about this turf" button (phones) and the panel opens with "Ask about <turf>" and "What players say, prices, timings, facilities, or how it compares with another turf." Elsewhere: "What are you playing today?" / "Turfs, open games, prices and comparisons. Hinglish chalega." On a turf list the pill offers once "Got a turf question? Ask me about prices, timings or comparing two turfs in <City>."; on a blog post "Short on time? I can summarize this blog." Answers show a reply, then cards: turf cards (with distance, a sport's price, free times), game cards, a comparison table with compact Call and WhatsApp buttons, an answer block with an optional "Read Google reviews" link, a tool card, an owner help card, and follow-up chips. The pill is hidden on admin, login, account-linking, myTapturf and auction pages; on turf, game and tool pages it is wide-screen only (the bottom bar owns the edge on phones).
- **States and empty states**: the input placeholder changes: "Ask a follow-up", "Ask about this <turf>", "Ask anything about this article", "Sign in to keep going", "Sign in to ask". Free answers used up: a sign-in card "Sign in to keep chatting. It's free and takes ten seconds, and I'll pick up right where we are."; the question is kept and sent after sign-in. Errors: "That's a lot of questions in a row. Give it a few minutes." (429); "This is taking too long on our side. Try again in a moment." (25 s, 45 s on an article); "Couldn't reach TapTurf just now. Check your connection and try again."; "I'm having trouble right now. Try again in a moment."; each with Try again where it can help. No results: "Nothing matched that. Try fewer conditions."; "No open games match yet."; "I couldn't find "<name>" in our listings."; "Name two venues we list and I'll put them side by side."; needs location: the answer says so and the panel asks for it. Free hours with none marked is said plainly with the usual cards; a venue TapTurf does not list is said so.
- **Who can use it**: anyone. A signed-out visitor gets 3 answers a day (counted per browser id over the last 24 hours), then must sign in. Signed-in people are not capped that way. Every caller is limited to 40 questions per 10 minutes per network. On live score and tournament pages asking always takes a sign-in. The route trusts the ids it is sent (`uid` for an account, `aid` for a browser); there is no token check on this route.
- **API routes**:
  - `GET /api/ask?q&city&lat&lng&h&ctx&uid|aid`. `q`: 2 to 160 characters. `city`: the page's or the person's city. `lat`, `lng`: 4 decimals, when known. `h`: JSON of the last three turns `[{ user, reply, filters }]` where `filters` is the previous answer's `memo`. `ctx`: JSON `{ turf, turfId, city, blog, live?, tournament? }` for the page the person is on. `uid`: the signed-in account's id; else `aid`: a random browser UUID. Response `AskResponse` (`components/ask/AskProvider.tsx`): `{ query, intent, summary, reply, followups, source, filters, memo, needsLocation, freeLeft, relaxed, total, failed?, turfs?, rows?, games?, missing?, compare?, visuals?, cardPrices?, freeSlots?, answer?, draft?, tool?, blog?, owner?, live?, tournament?, views?, action? }`. `intent` is one of `find_turf | find_game | compare | question | create_game | tool | other | blog | live | tournament | owner`. `freeLeft` is the free answers left today for a signed-out visitor, null when signed in. Errors: 400 `{ error: "q is required" }`; 401 `{ error: "sign_in" }` with no id, `{ error: "sign_in", freeLeft: 0 }` when the free answers are used, `{ error: "sign_in", live: true }` on a live or tournament page; 429 `{ error: "Too many searches, try again in a few minutes" }`. Up to 60 s. A `Server-Timing` header says where the time went.
  - `GET /api/ask/chips?city=<slug>`: `{ chips: [strings] }`, the opening suggestions for a city (the all-India set, which names no place, for an unknown city). Cached 10 minutes at the CDN.
  - `GET /api/ask/art?t=<token>`: a drawing for a blog answer. The token is signed by `/api/ask`. 200 `{ svg }` (cached a day in the browser, a month at the CDN); 202 `{ status: "drawing" }` (ask again shortly); 503 `{ error: "retry" }` or `"not_configured"`; 502 `{ error: "no_art" }`; 400 `{ error: "bad_token" }`; 429 `{ error: "busy" }` past 60 a minute per network.
- **Kept on the device**: sessionStorage `tapturf_ask_thread_v1` (the conversation, at most 30 turns, so it survives moving between pages), `tapturf_ask_pending` (a question parked behind the sign-in). localStorage `tapturf_ask_anon` (the random browser id for the free allowance).
- **Notes for the app**: what is logged: every question is written to `ask_queries` by the database function `ask_begin_v2` (the text, a hash of the network address, the account id or browser id), and `ask_finish` fills in the filters read, how many results, the time taken, the source (model or keywords), the reply text and the intent. The 3 free answers and the 40 per 10 minutes are in `supabase/migrations/20261009_ask_free_asks.sql`. A common question is read without a model call (chips and common shapes), else from a cache of earlier readings, else by the model; free hours and owner answers are written by the route from the database rows, never by the model. Replies never name a booking app. Ask cards never carry "Ask for a slot": that is the turf page only. An app should send the same `ctx` when opened from a turf so "is it open late?" refers to that turf by id.

### Ask TapTurf: owner help and sending a turf's details

- **What it does**: when a turf owner asks the chat ("claim my turf page", "how do I list my venue", "how long does verification take", "mera turf list karna hai", "update my turf prices"), the route answers with myTapturf's own steps, before the sentence is read by the model. If the question is about a turf TapTurf does not list, the answer offers a short form to send the turf's details. Nothing is listed by sending: the team checks each one and adds the turf by hand. Ask stays a players' tool: nothing about this is on a page, a chip or a welcome line.
- **Screens and tabs**: the owner help card in an answer (`OwnerHelpCard` in `components/ask/AskResults.tsx`): numbered steps, notes, and buttons (myTapturf, "Claim <name>" to `/my?claim=<id>&owner=1`, the team's email). "Send your turf's details" (`components/ask/ListingForm.tsx`) opens a form in the card (open at once when the turf is not listed): "Your turf's details" / "We check them and add your turf to TapTurf. It's free."; fields: turf's name, city, area, "Google Maps link" (optional; "In Google Maps, open your turf, tap Share and paste the link here."), sports (chips: Football, Box Cricket, Cricket, Badminton, Pickleball, Tennis, Basketball, Volleyball, Table Tennis, Padel, Swimming, Other; at least one, at most 8), "Phone number for players" (a 10-digit Indian mobile) with "This number is on WhatsApp", hours, prices, who is sending (The owner, The manager, Someone else), "Anything else"; "Only TapTurf's team sees what you send."
- **States and empty states**: sent: "Sent. We check the details and add your turf to TapTurf. Once it's listed, claim its page at tapturf.in/my." with "Send another turf". Field errors: "Type the turf's name.", "Type the city.", "That isn't a Google Maps link. Paste the one from Maps' Share button, or leave this empty.", "Pick at least one sport.", "Type a 10-digit mobile number.", "Pick one.", "That's too long. Please shorten it."; "Check the fields marked below." When sending fails or the database file is not applied the form says so and offers "Email these details instead" (a mailto with the same details).
- **Who can use it**: public, no sign-in.
- **API routes**: `POST /api/listing-request`, JSON `{ name, city, area, maps, sports: [ids], phone, whatsapp, hours, prices, relation, note }`. Limits (`LIMITS` in `lib/listing/request.ts`): name 2 to 80, city 2 to 40, area 60, maps 300, hours 80, prices 160, note 300. Response `{ ok: true }` or `{ ok: false, error: "bad" | "busy" | "unavailable", fields? }`: 400 with the wrong fields, 429 past 5 from one network in 10 minutes or at the database's caps, 503 before `supabase/migrations/20261208_listing_requests.sql` or with the database down, 204 for a request not from the site's own page. The database keeps the same number and name once in 30 days and caps 3 a number and 200 in all per India day.
- **Kept on the device**: none; what is typed is held in memory only.
- **Notes for the app**: the owner's answer is `intent: "owner"` with `owner: { kind, about, steps, notes, links, send?: { name, city, open } }`. The words never say when the turf will be added and never "book". The steps must match myTapturf's claim flow (`lib/ask/ownerHelp.ts`).

### The corporate turf request form

- **What it does**: someone from an office says who they are and what they need for a corporate match; TapTurf's team looks for a turf by hand and replies by email. It is a request, not a reservation: nothing is reserved, charged or listed, and no sign-in is asked. Two emails go out: one to the team, and a confirmation to the sender with a reference such as `CT-3F9A1C`.
- **Screens and tabs**: `/corporate-turf-booking` (`app/corporate-turf-booking/page.tsx`, `components/corporate/CorporateForm.tsx`). Title "Book a turf for your corporate match" and a lead; three steps; "Sending a request costs nothing, and nothing is reserved or paid by sending it." A box "Using Copilot, ChatGPT or Claude?" with "Copy the prompt" and a paste box ("Already have your assistant's answer?", "Fill the form"). Form, "About your office": office or company name, your name, work email, mobile number, "This number is on WhatsApp". "What you need": city, preferred area (optional), sport (Cricket, Box cricket, Football, Badminton, Pickleball, Tennis, Basketball, Volleyball, Something else), "This is for" (One match, A tournament, Regular games), day (today to 180 days ahead) with "The day can move if needed", start time (half hours from 5:00, or "Not sure yet"), how long (1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 12 hours), players (2 to 500), grounds or courts (up to 10), budget in their own words, "Must have" checkboxes (Floodlights, Parking, Washrooms, Changing rooms, Drinking water, Bats, balls and bibs, Umpire or referee, Scorer, Food and refreshments, Seating for spectators, Covered or indoor, GST invoice), "Anything else" (500 characters, no links). Button "Send the request". Under the form, "For AI assistants" says in sentences what the page is, the keys and an example link.
- **States and empty states**: sent: "Your request is in", then "We've emailed a copy to <email>. We're now searching for a turf for you: stay tuned, and keep an eye on that email thread. We reply there." or, when no copy went, "We're now searching for a turf for you, and will email you at <email>."; "Your reference"; "Send another request". Prefill: "Filled in. Check every field, then send." / "Nothing in that could be read. Paste the link or the lines your assistant gave you, or fill the form in below." Failures: "Couldn't send just now. Try again, or email the details to <team address>."; "That's a lot of requests from here in a short time. Try again in a few minutes."; "Email these details instead"; "Check the fields marked below."
- **Who can use it**: public, no sign-in.
- **API routes**: `POST /api/corporate-request`, JSON of the form's fields `{ company, name, email, phone, whatsapp, city, area, sport, kind, date, flexible, start, hours, players, grounds, budget, needs, note, website }` where `website` is a hidden field a person never fills in. Response `{ ok: true, ref, mailed }` or `{ ok: false, error: "bad" | "busy" | "unavailable", fields? }`: 400 with the wrong fields, 429 past 3 from one network in 10 minutes or at the database's caps (3 a day an address, 3 a number, 200 in all), 503 before `supabase/migrations/20270101_corporate_requests.sql` or with the database down, 204 for a request not from the site's own page. A filled hidden field is answered `{ ok: true, ref: null, mailed: false }` and nothing is kept. The same email, day, sport and city again within 10 minutes is kept once and not mailed again. Up to 30 s (two emails are sent before the answer).
- **Kept on the device**: none; no draft is kept across a reload.
- **Notes for the app**: the prefill link carries answers after the `#` (`/corporate-turf-booking#company=...&city=...`), never in the query, and the form removes it from the address at once (`lib/corporate/prefill.ts`). Emails go only where the deployment is set up to send (`RESEND_API_KEY` in production). Linked only from the site footer (hidden on phones) and the sitemap. This page's title is the one place the rule against "book" is deliberately set aside. Limits and every word: `lib/corporate/request.ts`.

### The copy rule: player-facing words never say "book"

- **What it does**: TapTurf does not take bookings, so words a player reads do not claim them. Where people need to know how to book, the one approved line is "For bookings, contact the turf directly." (`BOOKING_LINE` in `lib/turfPage/noContact.ts`, also `BOOKINGS_LINE` in `lib/ask/freeHours.ts`). Never "TapTurf doesn't take bookings" or "we don't take bookings". No urgency ("hurry", "filling fast", "limited"), no "best" or "top" claims, no star glyphs, no "compare" in SEO copy (`BANNED_COPY` in `lib/seo/defaults.ts`, which allows "booking fee").
- **Screens and tabs**: the line shows over the phone's Call bar, under the sidebar buttons ("For bookings, contact the turf directly. No booking fee."), in the Free slots card's footer and in the claim invite's last line. Not on a members' club page and not on a page with no number.
- **States and empty states**: not applicable.
- **Who can use it**: not applicable.
- **API routes**: none.
- **Kept on the device**: none.
- **Notes for the app**: the rule is tested per feature (Ask for a slot, booking requests, the outcome card, listing form, claim prompts), not site-wide. Places in the code that do say "book", which an app copying strings should know about: the home hero "Book turf."; the sidebar Call button "Call to Book"; the plain WhatsApp message "I'm interested in booking *<name>*"; the Free slots WhatsApp message "I'd like to book it."; the reported-prices note "...before you book."; the members' line "Booking is for members."; the `/pune` page title; and the corporate page's title. CLAUDE.md states the rule as near absolute; the code has these standing exceptions. Booking request screens use "request", "confirmed" and "Pay at the turf", never "book", "instant" or "guaranteed".

### Cookie consent, and what loads only after Accept

- **What it does**: a banner asks once whether Google Analytics and similar tools, Google maps and ads from Google may load. Nothing that tracks or stores a visit runs until Accept. A browser that sends Global Privacy Control is treated as Reject until the person accepts in Cookie settings. A Reject stops analytics at once and deletes what was kept. The choice applies in every open tab without a reload.
- **Screens and tabs**: the banner `components/consent/CookieBanner.tsx`: "Cookies on TapTurf" (or "Cookie settings" when reopened from the footer), the text "We'd like to use Google Analytics and similar tools to see how TapTurf is used, to show maps from Google, and to show ads from Google AdSense on some pages, which uses cookies to show and measure ads and may personalise them. They load only if you accept. TapTurf's own anonymous counts run either way and keep nothing on your device.", Accept and Reject, and a status line when reopened ("Now: accepted. Google Analytics, Google maps and, on some pages, ads from Google are on." / "Now: rejected. They stay off." / "Now: off, because your browser sends Global Privacy Control."). A Google Maps embed shows a placeholder with "Show map" and "Open in Google Maps" until Accept.
- **States and empty states**: unknown (before the page hydrates: treated as no), unset (banner shows), granted, denied.
- **Who can use it**: everyone.
- **API routes**: none.
- **Kept on the device**: cookie `tt_consent` = `accepted.v2` or `rejected.v2`, about six months (`CONSENT_VERSION` 2; an older Accept asks again, an older Reject holds). Only with consent: localStorage `tt_first_v1`, `tt_visits_v1`, `tt_interest_v1`, `tt_funnel_v1`, `tapturf_signup_ga_v1`, `tapturf_signup_sent_v1`, `tt_tools_device`, `tapturf_city_detect_logged`; sessionStorage keys starting `tt_viewed_`; Google's own cookies. All removed on Reject.
- **Notes for the app**: loads only after Accept: Google Analytics, the AdSense script on the pages `lib/ads.ts` names, the on-device visit note sent at sign-up, the free tools' random guest tag, Google Maps embeds, and every `gaEvent` (for example `turf_view`, `turf_call_click`, `slot_ask_open`, `location_share`, `city_chosen`). Runs for everyone, with or without consent: the traffic counter, turf page view counts, Call and WhatsApp tap counts, map use counts, slot asks and outcome answers, because they store nothing on the device and name no one. Favourites, recents, the outcome card's marks, drafts and the city choice are functional storage and do not wait on the banner. A native app has no cookie banner but needs the same split if it adds analytics.

### The traffic counter

- **What it does**: every page shown sends one view to `POST /api/traffic`, with or without cookie consent: nothing is kept on the device, no identifier, no IP stored, no third-party code. A visit is the first view of a page load that came from outside the site on a real navigation (not a reload or Back); moves inside the site are views. The server leaves out bots, prefetches, `/admin`, the API and the site owner's own signed-in views, and counts per India day.
- **Screens and tabs**: none (`components/analytics/TrafficCounter.tsx` in the root layout, `lib/traffic/track.ts`).
- **States and empty states**: not applicable.
- **Who can use it**: everyone; a signed-in browser sends its Bearer token so the view counts as a signed-in one (and so the site owner's views are dropped). No account row is read and nothing of the sign-in is stored with the count.
- **API routes**: `POST /api/traffic`, JSON at most 400 bytes: `{ "p": "<path, at most 120 characters>", "s": "<source>", "v": 1, "h": "<referrer host, at most 100>", "nf": 1 }`. `s` is one of `google, search_other, ai, whatsapp, instagram, facebook, youtube, x, other_site, app, direct, internal`. `v` marks a visit. `h` is sent only for a visit from another site or an app. `nf` marks a not-found page. The page kind is worked out on the server from the path. Always 204 at once (400 only for a body that is not a view); counted after the reply. Not counted: a bot agent, a prefetch, a request not from the site's own page, or past the per-network limits (240 a minute in all, 60 views of one page per 10 minutes, 120 visits). Never cached.
- **Kept on the device**: nothing.
- **Notes for the app**: the source comes from the referrer host and `utm_source` only (`lib/traffic/traffic.ts`: `utm_source=whatsapp-ask` counts as WhatsApp; an `android-app://` or `ios-app://` referrer is source `app`). The view is sent when the page is on screen and the browser is idle, or at once if the page is leaving. The route only counts requests from the site's own page, so app screens are not counted by it today. Depends on `supabase/migrations/20261104_traffic.sql`; before it the route still answers 204.

### The blog

- **What it does**: guides, rules explainers and city playbooks, written as structured blocks in the repository (48 post files under `content/blog/posts`). Each post can be asked about in Ask TapTurf (a short version, questions about it, charts and diagrams).
- **Screens and tabs**: `/blog` (`app/blog/page.tsx`): a hero, category chips (Best Turfs, Guides, Rules, Playbook and city names), a featured post and a grid of post cards. `/blog/<slug>` (`app/blog/[slug]/page.tsx`): breadcrumb, category, city, "<N> min read", date, title, hook, hero image or a cover emoji, table of contents, the blocks, a share bar (native share, copy link, WhatsApp), published and updated dates, related posts, and on phones a sticky button for the post's call to action. Block types (`content/blog/types.ts`): paragraph, headings, lists, quote, callout, call to action, a linked turf card, a stat grid, a table, an FAQ (also emitted as FAQ JSON-LD), a row of related turf cards, a per-player price calculator, a DLS lesson picture, an image, cited sources.
- **States and empty states**: unknown slug: 404.
- **Who can use it**: public. Asking about an article follows Ask's rules.
- **API routes**: none of its own; `GET /api/ask` with `ctx.blog`, and `GET /api/ask/art` for a drawing.
- **Kept on the device**: none.
- **Notes for the app**: posts are code, not database rows, so there is no feed route; an app would link out to `/blog/<slug>` or need a new JSON route. Pages refresh hourly. The India turf price map post (`/blog/india-turf-price-map-2026`) is rebuilt from a database snapshot (`content/blog/data/turfPriceMap.ts`).

### Infrastructure routes: health, revalidate, the list parts

- **What it does**: three routes in this section's list are not features a person uses.
- **Screens and tabs**: none.
- **States and empty states**: not applicable.
- **Who can use it**: an uptime monitor (`/api/health`); the database's own jobs with a shared secret (`/api/revalidate`); the site's own page regenerations (`/api/turf-list/...`).
- **API routes**:
  - `GET /api/health` (and `HEAD`): 200 `{ ok: true }` when one tiny read of the database answered within about 6 seconds, else 503 `{ ok: false }`. The answer is kept per server instance for 20 seconds (5 when bad), never by the CDN. Says nothing else.
  - `POST /api/revalidate`: header `x-revalidate-secret` (matched against `REVALIDATE_SECRET`, else checked by the database); body `{ keys: ["list:<city>", "turf:<slug>", "games", ...] }` posted by the database's cache queue at most about once a minute. `turf:<key>` purges that turf's page; `list:<city>` marks that city's list pages and the all-India pages stale; `games` marks pages that show games stale. 401 `{ ok: false, error: "Unauthorized" }` otherwise. The older per-row webhook body is still accepted but only purges the turf page it names.
  - `GET /api/turf-list/<db>/<v>/<i>`: see the listing feature.
- **Kept on the device**: none.
- **Notes for the app**: the app should not call revalidate or the list parts. Because pages are cached (turf pages up to a week, list pages a day, home an hour) and purged by this queue within about a minute of a change, an app reading the same data live may briefly be ahead of the website.

### Found outside the list

- `GET /api/map/games`: the map's games layer (described under The map). The brief listed the games layer as a feature but not this route.
- `GET /api/turf-events`: feeds "On at this turf" on the turf page (described under Games at this turf). Not on the route list.
- `GET /photos/turf/owner/<turf id>/<name>`: serves owners' photos from the site's own domain (described under the photos gallery). Not under `/api`.
- Supabase functions called straight from the browser with the anon key, with no `/api` route: `turf_page` (all turf page data, server side), `log_turf_view` (turf page view count, feeds Popular and Trending), `log_turf_contact_click` (Call and WhatsApp taps), `get_turf_suggestions`, `get_my_turf_suggestion`, `save_turf_suggestion` ("From players").
- `/c/<city>/games` and `/c/pick/<city>/games` exist beside the listed `/c/` routes; they are the games page's twins and belong to the games section.
- "From players" (player-suggested info and the "I know the number" flow) is a turf page feature that was not named in the brief; it is covered above.
- The header menu's city row, the city line and "Make <City> my city" are parts of city handling not named in the brief; covered above.
- Sport page slugs: CLAUDE.md lists eight; `lib/sports.ts` has fourteen (adds table-tennis, padel, ultimate-frisbee, swimming, futsal, cricket-nets).
- Nothing on the list was missing from the code. One wording point: the brief mentions "open-now in India time" on the turf page; in code "Open now" is a list filter only, and the turf page marks today's row of the hours table in India time.


---

## Part 6: Sign-in, accounts, the Me section, profiles and notifications

Sources: `components/auth/`, `lib/account/`, `lib/auth/`, `lib/firebase/`, `lib/profile/`, `lib/stats/`, `lib/me/`, `lib/dashboard/`, `lib/push/`, `lib/email/`, `lib/my/claimNotice.ts`, `components/dashboard/`, `components/profile/`, `components/account/`, `components/home/LoggedInHome.tsx`, and the matching entries of `CLAUDE.md`. Where the notes and the code differ, the code is what is written here and the difference is said.

Conventions used below: "account routes" means the routes under `/api/account`, `/api/me`, `/api/push`, `/api/notifications`. All of them answer `Cache-Control: private, no-store`. India time is UTC+5:30 everywhere a day or a week is counted.

### 1. How every API call proves who is calling

- **What it does**: Every signed-in call sends `Authorization: Bearer <token>`. A phone sign-in sends its Firebase ID token, a Google (or Apple) sign-in sends its Supabase access token, never the other. The server verifies the token, then asks the database which account that sign-in opens. The browser never names a user id, and no route trusts a cookie for identity (the `tt_uid` cookie is only a hint).
- **Screens and tabs**: none (server rule). Code: `lib/account/identity.ts` (`identify`, `identifyToken`), `lib/account/route.ts` (`caller`, status table), `lib/firebase/verifyIdToken.ts`.
- **States and empty states**: three outcomes that routes keep apart: verified, invalid (401 `sign_in`), could not check right now (503 `unavailable`, never treated as signed out).
- **Who can use it**: n/a. How the server decides:
  - The token's unverified `iss` only picks the checker. A token over 8,000 characters, not three parts, or already expired is refused before any check.
  - Firebase token (`iss` = `https://securetoken.google.com/<Firebase project id>`): RS256 signature checked against Google's published x509 certs (no admin key), `aud` = project id, `exp`/`iat`/`auth_time` with 60 s skew. It counts only when it carries `phone_number` matching `^\+91\d{10}$` (Indian numbers only). Identity: `{kind:"phone", phone, sub, authTime, iat, provider}`.
  - Supabase token (`iss` = `<SUPABASE_URL>/auth/v1`): the server calls `GET <SUPABASE_URL>/auth/v1/user` with it (5 s timeout). 401/403 is invalid. The user must not be anonymous, must have `app_metadata.providers` containing `google` or `apple`, and the token's `amr` must hold `{method:"oauth", timestamp}`; an email and password session is refused. Identity: `{kind:"google", uid, email, name, avatar, oauthAt}` (Apple keeps kind "google").
  - A verified identity is reused per server instance, keyed by a hash of the token: Firebase up to 5 minutes, Supabase up to 60 s (`FIREBASE_CACHE_MS`, `SUPABASE_CACHE_MS`).
  - The account is then `account_resolve` in the database, called with the server-only `ACCOUNT_KEY`. Without that env var every account route answers 503.
- **API routes**: shared error codes and HTTP statuses (`STATUS` in `lib/account/route.ts`), body always `{ error: "<code>", ... }`:

| code | status | meaning |
|---|---|---|
| `sign_in` | 401 | token is not a valid, current sign-in |
| `unavailable` | 503 | try later; never sign the person out for this |
| `slow` | 429 | per-network rate limit (per server instance, per minute) |
| `bad` | 400 | malformed request |
| `new` | 404 | no account for this sign-in yet |
| `name` | 422 | a phone sign-up needs a name |
| `conflict` | 409 | this number is on a Google account it never signed in to |
| `reserved` 422, `taken` 409, `limit` 429 | | username (or other daily) refusals |
| `linking` 409, `replaced` 409 | | a Google sign-in that opens no account right now (feature 7) |
| `not_allowed` 409, `has_account` 409, `other_account` 409, `mismatch` 409, `used` 409 | | linking and phone refusals |
| `expired` 410, `unverified` 422, `proof` 422 | | link attempt ran out, Google did not confirm the email, bad OTP proof |
| `reauth` 403, `stale` 403 | | sign-in not recent enough (phone OTP in the last 5 min, Google in the last 10) |
| `refused` 422, `unchecked` 503 | | profile photo check said no / could not run |

- **Kept on the device**: see feature 5.
- **Notes for the app**: Send the same Bearer token on every call. Treat 401 as "sign in again", 503 and network failures as "try again", 429 as "wait a minute". `GET /api/me/home` answers 401 with `{error:"login"}` instead of `sign_in` (it uses the live-score signer). Freshness rules are in `lib/account/fresh.ts` (`PHONE_FRESH_S` 300, `GOOGLE_FRESH_S` 600, `MINT_SLACK_S` 60: the Firebase token must have been minted at that OTP, not refreshed later).

### 2. Phone sign-in (OTP through Firebase)

- **What it does**: A person types a 10-digit Indian mobile number, gets a six-digit SMS code from Firebase Phone Auth, and is signed in. The server makes the account on first sign-in after asking for a name. The profile the server returns is kept in localStorage and that is the phone session on the website.
- **Screens and tabs**: `/login` (section "Sign in with phone", `components/auth/PhoneOTPForm.tsx`), three steps:
  - phone: "+91" prefix, field "10-digit number", button "Send OTP" (invisible reCAPTCHA, `signInWithPhoneNumber`).
  - otp: six boxes (paste of 6 digits verifies at once; auto-submit on the sixth digit), "change number", countdown "Resend in m:ss" from 120 s, then "resend code".
  - name (only when the server answers `name`): "Welcome! What should we call you?", field "Your name", button "Let's play".
  - Success beat "Taa-daa!" / "Welcome in, <first name>." for 350 ms, then go to `next`.
- **States and empty states**: "Enter a valid 10-digit phone number"; a wrong code clears the boxes with Firebase's friendly error (fallback "That code didn't work. Please try again."); server unreachable after a right code: "Couldn't reach TapTurf. Check your connection and try again." with a "Try again" button that reuses the Firebase session (no new SMS); `conflict`: "This number is on an account that logs in with Google. Log in with Google, open Profile and tap Confirm with OTP, and this number will work too."; name step with `wasUsed`: "This number used to open a TapTurf account. If that was you, log in with Google instead. Or carry on to make a new account."; code expired on retry: "Your code has expired. Send a new one."
- **Who can use it**: public. The server takes only a verified Firebase token with an Indian number.
- **API routes**: `POST /api/account/me` with the Firebase ID token and `{}` or `{ name }` (feature 6). Created accounts answer `created: true`.
- **Kept on the device**: localStorage `auth_token` (the Firebase ID token at sign-in), `user` (the profile as the app's user object, feature 5), Firebase's own IndexedDB session (source of fresh ID tokens), `tapturf_profile_checked_v1`, cookie `tt_uid`.
- **Notes for the app**: The app can use Firebase Phone Auth natively; what the server needs is only the Firebase ID token of the same Firebase project with a `+91` number. Sign-up needs a second `POST /api/account/me { name }` after a 422 `name`. OTP send outcomes are logged by the web (`logOtpSend`, belongs to analytics).

### 3. Google sign-in (Supabase OAuth), `/login` and `/login/complete`

- **What it does**: "Continue with Google" starts Supabase `signInWithOAuth` (provider `google`, `prompt=select_account`, PKCE). Google returns to `/api/auth/callback`, which swaps the code for a session, resolves or makes the TapTurf account before the session cookies reach the browser, and sends the browser to `/login/complete`, which waits for the session to be picked up and then goes to `next`. A Google account that opens no TapTurf account right now gets no session and an explanation on `/login`.
- **Screens and tabs**:
  - `/login`: Google button first, "or", then the phone form. Inside an in-app browser (Instagram, Facebook, Snapchat, LinkedIn, LINE, TikTok, X, generic WebView: `lib/auth/inApp.ts`) the phone form comes first with a note "Google sign-in doesn't work inside <app>." and on Android an "Open in Chrome" intent link. Query: `next` (path on this site only, `lib/auth/next.ts` `safeNext`: never `/login`, `/api/auth/`, `/account/link`, another site), `error` (`oauth`, `callback`, `account`, `ended`), `why`, `via` (`live` or `follow` change the heading), `again=1`, `closed=1`. Headings: "Sign in", "Log in to share a live link", "Log in to follow the live score", "Log in again to keep your live link going", "Log in again to start a new live link", or the turf-claim title when `next` is `/my?claim=<id>`.
  - A signed-in visitor is sent straight to `next`, except with an account error or `again=1`.
  - `replaced` adds two choices: "Log in with your phone number" and "Make a new TapTurf account with Google" (confirm box, then sets cookie `tt_g_new=1` for 10 minutes on path `/api/auth` and starts Google again).
  - `/login/complete?next=`: spinner "Signing you in" / "One second, taking you home…"; after 6 s with a session cookie "Still signing you in…" with "Reload"; after 6 s with no session cookie (or 15 s with one) "Something got stuck" and back to `/login?error=callback&why=slow&next=`.
- **States and empty states**: the lines `/login` shows by `why` (`lib/auth/callback.ts`): denied "Google sign-in was cancelled. Tap Continue with Google to try again."; again; google; lost ("this browser lost the sign-in on the way back"); used; expired; slow; other; linking "You were adding this Google account to a TapTurf account that logs in with a phone number. Finish it on that phone, or wait 10 minutes and try again."; replaced "This Google account was taken off your TapTurf account. Log in with your phone number, or add it again from your profile."; `error=ended` "Your login on this device has ended. Log in again to carry on." With an account error while a phone sign-in is still on the device: "You're still logged in with your phone number. Carry on".
- **Who can use it**: public.
- **API routes**:
  - `GET /api/auth/callback?code=&next=` (also `error`, `error_code`, `error_description` from Supabase). No auth. Exchanges the code (`@supabase/ssr`), holds the session cookies back, runs `account_resolve` with create and log (3 s timeout, tried twice). `linking` or `replaced`: the new session is revoked, only the PKCE verifier cookie's removal is sent, redirect `/login?error=account&why=<linking|replaced>&next=`. With the `tt_g_new` cookie a `replaced` Google account gets a fresh account of its own (`account_google_fresh`). Otherwise redirect `/login/complete?next=` with the session cookies and `tt_g_done=1` (httpOnly, 5 min, path `/api/auth`) so a Back or double return carries on. Failures redirect to `/login?error=oauth|callback&why=<...>&next=`.
  - Then the browser's first page load calls `POST /api/account/me` with the Supabase access token (feature 5).
- **Kept on the device**: Supabase session cookies `sb-<project ref>-auth-token[.n]`, cookies `tt_g_done`, `tt_g_new`, localStorage `tapturf_google_profile_v1`.
- **Notes for the app**: The app signs in through Supabase itself (PKCE or `signInWithIdToken`) and then calls `POST /api/account/me` with the access token; that call is what makes the account for an app sign-in (the web callback is not involved). Handle 409 `linking` and `replaced` on that call by ending the Supabase session locally and saying why. The website makes a new account for a `replaced` Google login only by the person's choice on `/login`; the app has no equivalent route (not confirmed in code that `account_google_fresh` is reachable from any Bearer route: it is only called from the web callback).

### 4. Sign in with Apple, and the app's sign-in start

- **What it does**: The website offers Google and phone only. The server accepts a Supabase session whose provider is Apple exactly as a Google one (same account model, kind "google"), so the iPhone app can sign in with Apple through Supabase. `GET /api/auth/app` exists so iPhone's sign-in sheet names tapturf.in: the app opens it and is redirected on to Supabase's authorize address.
- **Screens and tabs**: none on the website.
- **States and empty states**: n/a.
- **Who can use it**: the mobile app.
- **API routes**:
  - `GET /api/auth/app?u=<Supabase authorize URL>` : 302 to `u` only when `u` is https, at most 4,000 characters, same origin as this project's Supabase URL, path exactly `/auth/v1/authorize`, no username or password, `provider` is `google` or `apple`, and its `redirect_to` parses with scheme `exp:` or `tapturf:` (`APP_RETURN_SCHEMES` in `lib/account/appSignIn.ts`). Anything else: 400 `{ "error": "bad" }`. Headers on every answer: `Cache-Control: no-store`, `X-Robots-Tag: noindex, nofollow`, `Referrer-Policy: no-referrer`. The PKCE challenge in `u` passes through untouched.
- **Kept on the device**: nothing by the website.
- **Notes for the app**: Supabase's Apple provider must be enabled with the app's bundle ids (set by the site owner). An Apple email is often a private relay and is never emailed. The notes mark as unverified that GoTrue stamps an Apple id-token session's `amr` as `oauth`; if it does not, both the server check (feature 1) and the database's `_caller_key` refuse it (`supabase/migrations/20270107_apple_sign_in.sql`). Apple gives the name only the first time; the app must keep it as `full_name` in user metadata.

### 5. Session state on the device (AuthProvider), tokens, and a sign-in ended elsewhere

- **What it does**: `components/auth/AuthProvider.tsx` wraps every page and publishes `user`, `loading`, `settled`, `profileFresh`, `signedInWith` ("phone" or "google"), `accountProblem`, `getToken`, `confirmedUser`, `applyProfile`, `refreshUser`, `login`, `logout`, a welcome toast and a longer notice. Two sign-ins can sit on one device; the phone sign-in wins unless the page is `/login/complete`.
- **Screens and tabs**: `WelcomeToast` ("Welcome, <first name>!" for 3.5 s; notices stay 9 s). Header shows a grey pulse until the sign-in is known.
- **States and empty states**:
  - First-render rule: every page first renders as signed out and "still finding out" (`user` null, `loading` true, `settled` false), exactly as the server HTML. The phone user is read from localStorage in a layout effect (so `getToken` works from a page's first effect) and published in the mount effect. Never read storage, cookies, the clock or `window` during a render.
  - `loading` turns false after 3 s at the latest; `settled` only on a real answer.
  - Google: on `INITIAL_SESSION` with a session (and no phone user, or on `/login/complete`) the provider shows this device's last server copy at once and calls `POST /api/account/me`; with no copy it waits up to 8 s. Failures retry twice, 15 s apart, with the notice "Couldn't load your TapTurf account. Check your connection; we'll keep trying." If the server returns a different account than the copy: "This Google login now opens your TapTurf account, <name>."
  - `confirmedUser()` (used before writes): a phone user at once; a Google user only after the server answered in this tab, waiting up to 12 s, else null and the write says "Couldn't load your TapTurf account. Check your connection and try again."
  - Phone background check: at most once a day, when idle, not offline, not with data saver, not on quiet paths (`/live*`, `/tools*`, `/account/link*`): `GET /api/account/me`. A different account id: "You are signed in to the account for your phone number, <name>." 404 `new`: sign out with "This phone number has no TapTurf account. Log in with the number on your profile, ending in NN." or, with `wasUsed`, "This number no longer opens your TapTurf account. Log in with Google." Server errors never sign out.
  - A missing Firebase session signs the phone user out only when seen twice at least 10 minutes apart in the background, or at once when a foreground action needs a token (`getToken`) outside quiet paths: "Your login ended. Please log in again with your phone number." If a Google session is present it takes over: "Your phone login ended. You are signed in with Google as <name>."
  - Sign-in ended from another device (Google): a 401 on `POST /api/account/me` makes the provider ask Supabase `getUser()` (at most once in 30 s). If Supabase says the session is over (`AuthSessionMissingError`, or codes `session_not_found`, `session_expired`, `refresh_token_not_found`, `refresh_token_already_used`: `lib/auth/ended.ts`), the library drops it, `SIGNED_OUT` fires, a phone sign-in kept on the device takes over or the person is signed out, with the toast "Your login on this device has ended. Log in again to carry on." A network failure changes nothing. `/admin` does the same with a local sign-out and a full reload to `/login?next=<path>&error=ended`.
  - `linking` / `replaced` on the profile call: the Google session is ended on this device only (`signOut({scope:"local"})`), a phone sign-in is kept, and `/login/complete` forwards to `/login?error=account&why=...`.
  - Other tabs: a `storage` event on `user` or `auth_token` syncs phone sign-in and sign-out across tabs.
- **Who can use it**: everyone.
- **API routes**: `GET` and `POST /api/account/me` (feature 6).
- **Kept on the device** (localStorage unless said):
  - `auth_token`, `user`: the phone sign-in. `user` holds id, name, email, phone, role, profile_image_url, username, taggable, contactEmail, googleEmail, googleLinkable, phoneConfirmed, phoneSettable, askGoogle, verified, phoneProven, emailProven.
  - `tapturf_google_profile_v1`: `{ uid, user }`, the last server profile for this device's Google sign-in.
  - `tapturf_profile_checked_v1` (time of the last daily phone check), `tapturf_fb_missing_v1` (first time no Firebase session was found).
  - Cookie `tt_uid=<users.id>` (30 days, SameSite=Lax, not HttpOnly): a hint only, never used to grant access. Cookie `tt_fid` (admin's Firebase token hand-over) is cleared on sign-out.
  - sessionStorage `tt_prompt_visit` (which one-time ask opened this visit), `tt_played_v2` (played summary, feature 17).
- **Notes for the app**: Mirror the rules, not the storage: (1) never act on a cached Google or Apple profile for a write until the server confirmed the account in this run; (2) never sign out on 503 or network errors; (3) on 401 for a Supabase token ask Supabase whether the session is over before signing out; (4) the app should sign out of Supabase with `scope: "local"`. The website's own Log out calls `supabase.auth.signOut()` with no scope, which ends that account's Supabase sessions everywhere, the app included (noted as the owner's open decision).

### 6. The account model and `/api/account/me`

- **What it does**: One TapTurf account (a `users` row) can be opened by a phone number (OTP), by a Google or Apple sign-in, or both. The server decides which account a verified sign-in opens and never merges or deletes accounts here. The profile the owner sees is `AccountProfile`.
- **Screens and tabs**: consumed by every signed-in screen; edited on `/dashboard?tab=profile`.
- **States and empty states**: `new` (no account yet), `name` (sign-up needs a name), `conflict` (support case), `linking` and `replaced` (feature 7), `closing` (feature 25).
- **Who can use it**: signed in.
- **API routes** (limits per network per minute: 60 reads, 20 writes):
  - `GET /api/account/me` : `{ profile, closing? }`. Never makes an account. 404 `{error:"new", wasUsed?}`.
  - `POST /api/account/me` body `{ name? }` (at most 2,000 characters of JSON; an `email` field is ignored): `{ profile, created, fresh, closing? }`. Makes the account if there is none (phone sign-up needs `name`, else 422 `{error:"name", wasUsed?}`). `fresh` is true for an account made in the last 15 minutes. Logs a phone sign-in for the admin; after the reply it gives a username to an account without one (feature 11), notes the city and that the phone was checked.
  - `PATCH /api/account/me` body any of `{ name?: string, username?: string, taggable?: boolean, email?: null, skipEmail?: true }` (at least one; `email` may only be `null`, to remove an email typed into an earlier TapTurf; `email` and `skipEmail` not together): `{ profile }`, or `{ profile, error }` when a later part of the edit was refused (name is applied first, then the email, then username and switch). Errors: `bad`, `reserved`, `taken`, `limit`, `new`.
  - `AccountProfile` fields: `id, name, email, phone, role, profile_image_url, created_at, username, taggable, contact_email, ask_email, email_editable, google_email, google_linkable, phone_confirmed, phone_settable, ask_google, verified (boolean or null), phone_proven, email_proven`.
- **Kept on the device**: the profile copies of feature 5; `tapturf_closing_v1` (feature 25).
- **Notes for the app**: Requests also carry the header `x-tt-city-src: <city>|<how>` (how is one of ask, picker, gps, make_my_city, near_me, reset) and the `tt_city` cookie; the server records the person's city for the admin from them after the reply (`lib/account/city.ts`). The app can omit both. `email` is the Google address of an account whose own way in is Google; `google_email` is a Google account added to a phone account; `contact_email` is a legacy typed address that is never used to log in.

### 7. Adding Google to a phone account, and removing it

- **What it does**: A phone account can add one Google account so that either opens the same account, swap it for another, or remove it. Each step needs a phone OTP from the last 5 minutes (the Bearer token itself, or a `proof`: the Firebase token of a fresh OTP for the same number and Firebase user, taken on a throwaway Firebase instance). The Google round trip is run by the server: no Supabase session is ever given to the browser for it, and the Google session made is revoked at once. Accounts are never joined.
- **Screens and tabs**:
  - Profile tab email row (`components/account/GoogleLinkActions.tsx`): "Add email with Google" ("Log in with Google too" when a typed email exists), or for a linked account "Use a different Google account" and "Remove", each behind a confirm. "Confirm it's you" sheet (`PhoneProofSheet.tsx`) sends a code to the account's own number when the sign-in is older than 5 minutes.
  - `/account/link?then=<path>&err=<why>` (`app/account/link/page.tsx`): reads where the attempt stands and shows one screen: "Add this Google account?" (email, "After this, you can log in with Google or with your phone number ... Both open this same TapTurf account.", buttons "Add Google account", "Use a different Google account", "Cancel"), "Done!", "Your Google account is already added", or a refusal.
- **States and empty states** (screen titles): "This Google account has an empty TapTurf account", "This Google account already has its own TapTurf account" ("we never join two accounts"), "This Google account is already added to another TapTurf account", "Google didn't confirm this email", "Google sign-in was cancelled", "Google didn't finish", "That took too long", "Adding Google was cancelled", "Your phone login changed", "Your phone login ended", "We couldn't finish here" (Google opened in another browser or app), "This account already has an email", "Too many tries", "Couldn't reach TapTurf".
  - What the two sign-in refusals mean: `linking`: this Google account is being added to a phone account right now (an attempt is open, up to 10 minutes), so a normal Google sign-in with it opens no account. `replaced`: this Google account was taken off a phone account; it opens no account until the person chooses "Make a new TapTurf account with Google" on `/login`.
- **Who can use it**: signed in by phone only (a Google sign-in gets 400 `bad`; the profile says "To change or remove this Google account, log in with your phone number."). `google_linkable` on the profile says whether the buttons show.
- **API routes** (Bearer: the phone sign-in's Firebase token, except the callback and DELETE):

| route | does | request | answers |
|---|---|---|---|
| `POST /api/account/link/google` | start an attempt | `{ then?, proof? }` | `{ url, expiresAt }` plus an httpOnly link cookie; the browser goes to `url` itself. Errors: `reauth` 403, `proof` 422, `limit` 429 with `until`, `new`, `conflict`, `not_allowed`, `used`, `bad` |
| `POST /api/account/link/google/leg` | another Google round trip on the same attempt | `{}` | `{ url, expiresAt }`; `expired` 410, `mismatch`, `limit` |
| `GET /api/account/link/google/callback` | Google's return (no Bearer; needs the link cookie) | `code` or `error` | always 302 to `/account/link?then=...[&err=lost|expired|denied|google|unavailable]` |
| `GET /api/account/link/google` | where the attempt stands | none | `{ state: "none"|"waiting"|"attached"|"refused"|"closed", googleEmail?, problem?, otherEmpty?, otherMadeOn?, outcome?, expiresAt?, legsLeft? }` |
| `POST /api/account/link/google/complete` | the person confirmed | `{}` | `{ profile }`; `expired`, `mismatch`, `not_allowed`, `has_account` (with `otherEmpty`, `otherMadeOn`), `other_account`, `unverified` |
| `DELETE /api/account/link/google` | cancel (also on log out) | none, same-origin only, no Bearer | 204 |
| `POST /api/account/link/google/remove` | take the Google account off | `{ proof? }` | `{ profile }`; `reauth`, `proof`, `not_allowed`, `used` |

  Limits per network per minute: start 10, leg 10, remove 10, status 20, complete 20, cancel 20.
- **Kept on the device**: httpOnly cookies `__Host-tt_link` (the leg's PKCE verifier and `then`, 10 minutes), `__Host-tt_link_done` (5 minutes), `__Host-tt_link_seen` (1 day); on plain http the same names without `__Host-`.
- **Notes for the app**: This flow depends on cookies and a browser redirect to this site's callback, so the app should open the Profile page of the website for it (a web view that keeps cookies and can present the phone token is needed; not built for the app). `LINK_TTL_S` 600 in `lib/account/link.ts`. After linking, the Google sign-in opens the phone account; a Google account that had its own empty TapTurf account keeps that row, unused.

### 8. A phone number on a Google account

- **What it does**: An account whose own way in is Google can add a number, confirm a number that was never proved, change it, or remove it. Adding needs an OTP to the new number and a Google sign-in from the last 10 minutes. A number never moves between accounts. A phone account reached through its Google link cannot change its number here ("If you've lost that SIM, email" support).
- **Screens and tabs**: Profile tab phone row (`components/account/PhoneAddForm.tsx`): "Add phone number", "Confirm number", "Change", "Remove" (confirm), OTP boxes, and "Continue with Google" when the Google sign-in is older than 10 minutes (it returns to `/dashboard?tab=profile&add=phone`). Read-only rows otherwise: "This is the number you log in with. Only you can see it."
- **States and empty states**: done lines "Number added. You can now log in with an OTP on this number too.", "Number confirmed...", "Number changed. Your old number no longer opens this account. Logging in with it would start a new account.", "Number removed."; `taken`: "This number already has its own TapTurf account. Log out and log in with an OTP on this number to use that account. We can't join two accounts." (or the empty-account and needs-checking variants); `limit`: "You've set your number 3 times in the last 30 days. You can change it again on <date>."; `proof`: "That OTP has expired. Send a new one."
- **Who can use it**: signed in with Google where the profile says `phone_settable`.
- **API routes** (Bearer: Supabase token; 10 per minute each):
  - `POST /api/account/phone` body `{ proof }` (Firebase ID token of a fresh OTP for the number, at most 8,000 characters): `{ profile }`. Errors: `bad` 400 (also for a phone sign-in), `reauth` 403 (Google sign-in older than 10 minutes), `proof` 422, `taken` 409 with `holderOpens`, `holderEmpty`, `holderMadeOn`, `limit` 429 with `until`, `not_allowed`, `used`, `new`.
  - `DELETE /api/account/phone` : `{ profile }`; `reauth`, `not_allowed`, `new`.
- **Kept on the device**: nothing new. The OTP for the proof runs on a separate in-memory Firebase instance (`lib/firebase/proof.ts`, app names `link-proof`, `phone-add`), so it never changes the main sign-in.
- **Notes for the app**: The proof is just a Firebase ID token minted at a phone OTP in the last 5 minutes for the number to add. The app must not replace its main sign-in to obtain it.

### 9. Profile editing (name, city, email, the verified tick, the one-time asks)

- **What it does**: The Profile tab edits the name, username, the "Let others find and tag me" switch, phone and email rows, email switches, and links to deleting the account. City is not a profile field: the Me card's city button opens the site's city picker, and the server only records the city for the admin. The verified tick shows when both a phone number (OTP) and an email (Google) are proved and still the account's own.
- **Screens and tabs**: `/dashboard?tab=profile` (`components/dashboard/ProfileSection.tsx`), top to bottom: the given-username card (feature 11); photo row with "Add photo" / "Change"; the verify card (`VerifyCard`: rows "Phone number" and "Email" with "Confirmed", "Confirm it with an OTP", "Add it with an OTP", "Confirmed with Google", "Add it with Google"); Name (max 60); Username (max 20, live check); the switch with the link "See your public profile"; Phone; Email; "Save Changes" ("Saving...", "Saved!"); Emails block (feature 16); "Delete my account". Anchors: `#username`, `#find-and-tag`, `#verify`, `#emails`, `#delete-account`. Query `?add=phone` and `?add=phone-step` open the phone row.
  - One-time asks, at most one per visit, only on browsing pages (`lib/account/prompts.ts` `askHere`: `/`, `/dashboard`, `/turfs`, `/games`, `/c/*`, `/turf/*`, `/game/<id>`): `EmailPrompt` asks a phone account with no email to add Google ("Add your email with Google?" or "Get the verified tick", "No thanks" sends `PATCH { skipEmail: true }`); `PhonePrompt` asks a Google sign-in in its first 5 minutes to add or confirm its number; `UsernamePrompt` only on a database without given usernames.
- **States and empty states**: save errors: "Someone already has this username.", "This username is not allowed.", "Check your name and username.", "You can change your username 3 times in 30 days. Try again later.", "Your login ended. Please log in again.", "Too many tries. Wait a minute and try again.", "Couldn't reach TapTurf. Check your connection and try again." A cleared username: "Usernames can't be removed. Type one, or undo." Buttons that leave the page are disabled while there are unsaved edits: "Save your changes first."
- **Who can use it**: signed in. Which rows show depends on `signedInWith` and the profile flags (`google_linkable`, `phone_settable`, `email`, `google_email`, `contact_email`).
- **API routes**: `PATCH /api/account/me` (feature 6). Only changed fields are sent. The section calls `GET /api/account/me` once when it opens.
- **Kept on the device**: localStorage `tapturf_email_asked_v3`, `tapturf_phone_asked_v1`, `tapturf_username_asked_v1` (per account: done, or put off with a time; an ask put off once comes back once a week later).
- **Notes for the app**: The public tick read is `GET /api/players/verified?ids=` (see "Found outside the list"). The tick never says which half is missing to anyone but the owner. Emails are added only through Google; a typed email string in PATCH is 400.

### 10. Profile photo

- **What it does**: A person can upload a photo (cropped square in the browser), pick one of 23 drawn sports avatars, use their Google photo (Google sign-ins only), or go back to initials. An upload is checked by an AI model before it is stored; a refused or uncheckable photo is never kept.
- **Screens and tabs**: `PhotoSheet` (opened by the camera on the Me card and "Add photo"/"Change" in Profile): current picture line, "Upload a photo" / "Upload a new photo", "Use my Google photo" (not confirmed exact label; action saves "Using your Google photo"), avatar grid in five groups (Cricket, Football, Racquet sports, Court sports, Other sports; 3 per row), "Remove photo" / "Remove avatar". Crop step: "Drag the photo so your face sits in the circle.", zoom up to 4x, keyboard arrows and plus/minus.
- **States and empty states**: "Photo uploads are paused for a bit. You can pick an avatar."; refused: "That photo can't be a profile picture on TapTurf. Pick another photo, or an avatar." or, for numbers, documents and QR codes, "That photo seems to show a number, a document or a code. ..."; unchecked: "We couldn't check your photo just now, so it wasn't saved. ..."; file problems: "That photo is too small. Pick a bigger one.", "That photo is too big to open (over 30 MB). Try another.", "That file isn't a photo we can use. Try a JPG or PNG from your gallery.", the HEIC hint; limit: "You've changed your photo a lot today. Try again tomorrow, or pick an avatar."; not_allowed: "Your Google photo isn't available here. Log in with Google to use it." Success notes: "Photo updated", "Avatar set: <name>", "Photo removed", "Avatar removed".
- **Who can use it**: signed in (30 reads, 12 writes per minute).
- **API routes**:
  - `GET /api/account/photo` : `{ ready, upload, google }` (`ready` false before the photos migration; `upload` false when paused or the checker is not set up; `google` is this Google sign-in's own photo URL or null).
  - `POST /api/account/photo` : raw body, the image bytes (`Content-Type` image/webp or image/jpeg; the server sniffs the real type and ignores the header). Rules (`PHOTO_UPLOAD` in `lib/account/avatar.ts`): at most 524,288 bytes, shorter side at least 96 px, longer side at most 1,024 px (a larger one also answers `too_small`), the browser sends a 512 px square. Camera details (EXIF) are stripped. `{ profile }`, or 400 `{error:"bad", problem:"not_photo"|"too_big"|"too_small"}`, 422 `{error:"refused", problem:"sexual"|"violent"|"hateful"|"drugs_or_weapons"|"offensive"|"personal_info"|"other"}`, 503 `unchecked`, 429 `limit`.
  - `PATCH /api/account/photo` body exactly one of `{ preset: "<id>" }` or `{ google: true }` : `{ profile }`; `bad`, `not_allowed` (Google photo from a phone sign-in).
  - `DELETE /api/account/photo` : `{ profile }` with no picture.
  - `POST /api/account/photo/sweep` : from the database's quarter-hour job only, header `x-revalidate-secret`; removes files nothing shows any more; `{ ok, listed, removed }`, 401 without the secret, 503 when the list cannot be read.
- **Kept on the device**: nothing.
- **Notes for the app**: Preset ids (kept in `users.profile_image_url` as `/avatars/<id>.svg`): batter, fast-bowler, spinner, wicketkeeper, all-rounder, captain, gully-cricketer, umpire, striker, midfielder, defender, goalkeeper, winger, tennis-player, badminton-player, pickleball-player, table-tennis-player, padel-player, basketball-player, volleyball-player, frisbee-player, swimmer, coach. Uploaded photos live in a public bucket under a random 24-hex name; only the server writes there. The check can take a few seconds (20 s timeout). Initials and their colour come from `initialsOf` / `initialsColor` in `lib/account/avatar.ts`.

### 11. Usernames and "Let others find and tag me"

- **What it does**: Every account has, or is given, a username. Since 5 Dec 2026 a username TapTurf gives is public from the start (findable, taggable, with a public profile); the person can keep it, change it, or turn the switch off. Names given before that waited privately until kept, and were made public by a one-time migration with an in-app notice. A person's own changes are limited to 3 in 30 days; the first username and the first change away from a given name do not count. A username can be changed but never removed; an old username keeps redirecting and is never given to anyone else.
- **Screens and tabs**:
  - The card (`AssignedUsernameCard`): on the signed-in home under the greeting, on the Me card, and at the top of the Profile tab. "Your username is @asha_rao", buttons "Keep it" and "Change", one line, and "Not now". After Keep: "@asha_rao is yours" with "See your public profile".
  - Profile tab: the username box with a live availability line ("Checking…", "Someone already has this username.", "This username is not allowed."), notes under it, and the switch "Let others find and tag me" with the detail "Friends who score live matches can tag you as a player. Off also hides your profile page, the "Managed by" line on turfs you run and your name on tournaments you started."
  - Me card: `@username` links to `/u/<username>` when public; "Pick a username" when the server says there is none.
- **States and empty states**: card line for a public given name: "TapTurf gave you this one. It's public: other players can find and tag you with it, and you have a public profile. Keep it, change it, or turn that off any time in Profile."; for a private given name: "Keeping it lets other players find and tag you, and gives you a public profile. You can turn that off any time in Profile."; moved: "Someone just took that one. Yours is now @<name>."; changing an existing username: "Your old username keeps pointing to you, and nobody else can take it."
- **Who can use it**: signed in.
- **API routes** (120 reads, 20 writes per minute):
  - `GET /api/account/username?u=<name>` : `{ ok: true, username }` or `bad` 400, `reserved` 422, `taken` 409.
  - `GET /api/account/username?suggest=1` : `{ username, assigned?: true, live?: true }`. `assigned` + `live`: the given name is their public username and they have not acted on it. `assigned` alone: it waits privately. Neither: their own username, or (old database) only a suggestion. An account with no username is given one by this call.
  - `POST /api/account/username` body exactly `{ "keep": true }` : `{ profile }`; 409 `{ error: "taken", assigned: "<other name>" }` when the name went to someone else a moment ago; `bad` when nothing waits.
  - Changing the name or the switch: `PATCH /api/account/me { username?, taggable? }`.
- **Kept on the device**: localStorage `tapturf_username_card_v1` (`{ accountId: time the card may show again }`, "Not now" hides it 7 days, 20 accounts kept), `tapturf_username_settled_v1` (`[[accountId, username], ...]`, 20 accounts: the device need not ask the server again).
- **Notes for the app**: Rules in `lib/account/usernames.ts`: typed `^[A-Za-z][A-Za-z0-9_]{2,19}$`, stored lower case; reserved when the name without underscores and trailing digits contains "tapturf" or "admin" or is one of the reserved words listed there. How a name is made from the account's name (letters only, `first_last` up to 16 characters, numbered when taken, `turfer1`, `turfer2` when the name gives nothing) is `lib/account/assigned.ts`; the database does it. Turning the switch off hides the profile page, the JSON profile, the medal badge on the photo, tagging, and search within about a minute (the profile page is cached 60 s).

### 12. The Me section (`/dashboard`): the Me card and its tabs

- **What it does**: One page for the signed-in person: a card saying who they are and how they are doing, and six sections picked by `?tab=`. A signed-out visitor is sent to `/login?next=<this address>`.
- **Screens and tabs**: tabs, in order, with their keys (`lib/dashboard/tabs.ts`; other pages link by key, never rename): Games `games` (default), Requests `requests`, Matches `matches`, Alerts `notifications`, Profile `profile`, Passport `passport`. A phone shows the first five as a row of tiles with icons and count badges; Passport is a pill only from the `sm` width up, and on a phone the Me card's first stats row opens it. On wide screens the page is two columns with the card sticky on the left. Badges: Games = upcoming, Requests = pending, Matches = live now, Alerts = unread ("99+" past 99).
  - The Me card: photo (72 px, tap opens the photo sheet), name with the verified tick, `@username` with the streak chip ("🔥 6", only for a live streak of 2 weeks or more; a tap shows the streak line and opens Passport `#streak`), the city button ("Pick your city" opens the city picker), up to six best medals in one row (opens Passport `#medals`), the given-username card, then the stats card (`StatsGlance`): row "On TapTurf" (Games, Turfers, Medals, "Wk streak" while alive) opens the Passport; row "Cricket" (Matches, Runs, Wickets, Highest or Best) opens `?tab=matches#stats`, labelled "Scored on TapTurf".
  - Under the card (wide) or at the foot (phone): "Your turfs" link to `/my` for people who run a turf, and "Log out".
  - Games tab (other section's content): pills "All (n)", Hosted, Joined; upcoming then past; "You host" marker; the host's "Delete game"; a chip for players waiting.
  - Requests tab (other section): join requests the person sent, requests waiting on games they host, and their turf booking requests, re-read each time the tab opens. Empty: "No requests yet" / "Find a game near you and tap Join".
  - Matches tab (other section, except stats): cricket stats (feature 21), CricHeroes numbers (feature 22), Auctions they run, own a team in or are a player in, live matches they started, their tournaments, and matches kept on this phone.
  - Alerts tab: the push switch then the list (features 13, 14). Profile tab: feature 9. Passport tab: feature 17.
- **States and empty states**: "Loading your dashboard…"; stats card dashes until the played summary is in; a new account's card shows "Play a game on TapTurf and your numbers show here." and "Get tagged in a cricket match scored live and your runs and wickets show here too."
- **Who can use it**: signed in.
- **API routes**: the card reads `GET /api/me/played`, `GET /api/me/stats`, `GET /api/me/home`, `GET /api/account/username?suggest=1`; tabs read their own.
- **Kept on the device**: localStorage `notif_prompt_dismissed_v2`, `install_prompt_dismissed_v2` (the notification nudge above the tabs).
- **Notes for the app**: Deep links used across the site and in notifications: `/dashboard?tab=<key>` plus hashes `#stats` (Matches), `#medals`, `#streak`, `#stamps`, `#reviewed`, `#played-with` (Passport), `#username`, `#find-and-tag`, `#verify`, `#emails` (Profile). Map each to an app screen.

### 13. Alerts tab and notification types

- **What it does**: In-app notifications are rows the server writes; the person reads their own newest ones and marks them read. The Alerts tab shows 10 at a time with "Show more" until 100. The unread count on the list, the tab and the header's bell is the server's own total.
- **Screens and tabs**: `/dashboard?tab=notifications` (`NotificationsList.tsx`): "<n> unread" with "Mark all read"; each row has an icon by type, title, message, a small link label where there is one, and the time; unread rows are tinted with a dot. Tapping a row marks it read and follows its link. A `game_tagged` row that is unread carries two buttons ("Yes, I'm in"/"Not me", or "I'm in"/"Remove me" when the lineup already shows them); invitation rows (`game_invite`, `game_squad_invite`, `game_squad_reminder`) carry "I'm in" / "Can't make it" (labels from `lib/ready/invites.ts`). "Show more" loads the newest N+10 again (no cursor), keeps rows in place and moves focus to the first new one.
- **States and empty states**: skeleton rows; empty: "All caught up" / "You'll hear from us when someone joins or accepts your game" with "Find a game"; "Couldn't load more. Check your connection and try again."; at the ceiling "These are your latest 100 alerts."
- **Who can use it**: signed in (60 reads, 20 writes per minute).
- **API routes**:
  - `GET /api/notifications?limit=<1..100>` (default 50) : `{ notifications: [{ id, user_id, type, title, message, metadata?, is_read, created_at }], unread }`.
  - `GET /api/notifications?count=unread` : `{ unread }` (the header's bell).
  - `POST /api/notifications` body `{ read: "<notification uuid>" | "all" }` : `{ r: "ok", marked }`; `bad` 400.
  - Header polling (`lib/notifications/unreadPoll.ts`): on load, when the tab becomes visible or focused (if 30 s passed since the last check), then every 5 minutes while visible; after failures the wait doubles up to 30 minutes; a 401 counts as 0. A push arriving makes the service worker post `{type:"tapturf-push"}` and an open tab re-reads at once.
- **Kept on the device**: nothing.
- **Notes for the app**: Where each type links (`notificationLink` in `lib/my/claimNotice.ts`; null means it only marks read):

| type(s) | link | label |
|---|---|---|
| `game_request`, `game_request_accepted`, `game_request_declined`, `game_request_waiting`, `game_venue_changed`, `game_time_changed`, `game_cancelled`, `game_reminder`, `game_tagged`, `game_tag_yes`, `game_tag_no`, `game_invite_yes`, `game_squad_added`, `game_squad_left`, `game_update_posted` (any type with `metadata.gameId` or `game_id`) | `/game/<id>` (redirects to its readable URL) | none |
| `game_invite`, `game_squad_invite`, `game_squad_reminder` | `/game/<id>#invited` | none |
| `game_invite_no`, `game_fill_nudge` | `/game/<id>#fill` | none |
| `game_tag_played_ask` | `/dashboard?tab=passport` | "Open your Passport" |
| `booking_request`, `booking_cancelled_by_player` (to the turf's people; `metadata.turfId`) | `/my/turf/<turfId>#requests` | "Open myTapturf" |
| `booking_confirmed`, `booking_declined`, `booking_cancelled` (to the player) | `/dashboard?tab=requests` | "Your requests" |
| `owner_claim_approved` | `/my/turf/<turfId>` | "Open myTapturf" |
| `owner_claim_rejected` | `/turf/<slug or turfId>` | "Open the turf's page" |
| `username_assigned` | `/dashboard?tab=profile#username` | "Open Profile" |
| `username_public` | `/dashboard?tab=profile#find-and-tag` | "Open Profile" |
| `stats_added` | `/dashboard?tab=matches#stats` | "See your stats" |
| `tournament_host_shown` | `/dashboard?tab=profile#find-and-tag` | "Open that switch" |
| `tournament_on_turf_page`, `tournament_note` (`metadata.code`) | `/tournament/<code>` | "Open the tournament" |
| `tournament_helper_added` | `/tournament/<code>?manage=1` | "Open the tournament" |
| `auction_now_listed` | `/auction/<code>/manage` | "Open the auction's desk" |
| `auction_outbid`, `auction_won`, `auction_sale`, `auction_paused`, `auction_resumed`, `auction_finished` (`metadata.auction`) | `/auction/<code>` | "Open the auction" |
| `live_now_public` (`metadata.kind`, `code`, `tool`) | tournament: `/tournament/<code>`; match: `/tools/live-scoreboard` when `tool` is "board", else `/tools/cricket-live-scorer` | "Open the tournament" / "Open the scorer" |
| `app_launch` | `/app?from=notice` | "Get the app" |
| `listing_request_new` (site owner only) | `/admin#turfs-sent-in` | "Open Turfs sent in" |
| `corporate_request_new` (site owner only) | `/admin#corporate-requests` | "Open Corporate requests" |

  Codes are 12 lower-case letters and digits; ids are UUIDs; anything malformed links nowhere. The page a push opens is worked out by the database (`private.push_url`) and is simpler: `/game/<id>` for a game, `/auction/<code>` for an auction alert, else `/dashboard?tab=notifications`. Notifications are only ever written by server actions; no route lets a client create one.

### 14. Web Push ("Notifications on this phone")

- **What it does**: A signed-in person can turn on push for the browser they are in; each new notification row is then also sent to up to 10 of their devices, encrypted end to end (aes128gcm), signed with TapTurf's VAPID key. A message is kept by the push service for a day; a newer notification of the same kind about the same game replaces the older. A join request and an accepted request are sent with high urgency.
- **Screens and tabs**: the switch at the top of the Alerts tab (`components/push/PushSwitch.tsx`, title "Notifications on this phone", "Send me a test" where on) and the nudge above the tabs (`NotificationsPrompt`). Views (`usePush.ts`): loading, none (no Web Push: nothing shown), soon ("Coming soon": server cannot send yet), ios-install (iPhone in Safari: Share, "Add to Home Screen", open from there, with a "Show me" guide), ios-update ("Update your iPhone to iOS 16.4 or later to get notifications from TapTurf."), blocked (with per-platform steps to allow), off, on ("On for this phone. Also on N other devices.").
- **States and empty states**: notes: "Notifications are on for this phone.", "Your phone didn't turn them on. Tap the switch again and choose Allow.", "That's a lot of tries today. Please try again tomorrow.", "Please log in again, then turn this on.", "Couldn't turn on notifications. ...", "Turned off for this phone.", "Sent. It should arrive in a few seconds, even with TapTurf closed.", "This phone's notifications had stopped. Turn them on again.", "You can send 5 tests an hour. Try again a little later."
- **Who can use it**: signed in (60 reads, 20 writes, 10 tests per minute per network; the database allows 20 new addresses a day and 5 tests an hour per account).
- **API routes**:
  - `POST /api/push/status` body `{ endpoint: string | null }` : `{ ready, on, devices, gone? }`. `ready` false until `VAPID_PRIVATE_KEY` is set (and matches the public key) and the database has the push functions; in that case it answers before any sign-in check. `gone`: "off", "expired", "failing", "replaced".
  - `POST /api/push/subscribe` body `PushSubscription.toJSON()` (`{ endpoint, keys: { p256dh, auth }, expirationTime? }`, no other keys): `{ r: "ok", devices }`. Errors: 400 `{error:"bad", field:"endpoint"|"keys"}` (endpoint must be https at a known push service: FCM, Mozilla, Apple, Windows), 409 `{error:"not_allowed", reason:"expired"}` (make a new subscription), 429 `limit`, 503 `{error:"unavailable", reason:"not_ready"}`.
  - `POST /api/push/unsubscribe` body `{ endpoint }` : `{ r: "ok", devices }`.
  - `POST /api/push/test` : `{ r: "ok", sent, gone, failed }`; 409 `{error:"not_allowed", reason:"none"}` when nothing is on; 429 `limit`.
  - `POST /api/push/dispatch` body `{ id: <notification uuid> }`, header `x-revalidate-secret`: from the database trigger on new notifications only. `{ ok: true, sent, gone, failed }` or `{ ok: true, skipped }`; 401 without the secret; 503 `not_ready` / `unavailable`. Each notification is handed out once.
  - Payload the service worker receives: `{ title (80), body (240), url, tag }`; `tag` is `tt-<type>-<game uuid>` for a game page, else `tt-<notification id>`; the test is "TapTurf notifications are on".
- **Kept on the device**: localStorage `tt_push_for` (the account push is on for here), `tt_push_synced` (`<account>:<day>`: the once-a-day check). Service worker `/sw.js` (push only: no fetch handler, no cache; shows the notification with icon `/icon-192.png`, badge `/badge-96.png`, `renotify`; on tap focuses a tab already on that page or opens the path, same-origin only, falling back to `/dashboard?tab=notifications`). Registered only for someone signed in. What the server stores per subscription: endpoint, the two keys, and a device family from the user agent (iphone, ipad, android, mac, windows, linux, other).
- **Notes for the app**: Not usable by the Expo app (feature 15). On log out the browser unsubscribes, tells the server, and unregisters the worker. A subscription from another account on the same browser is ended at the daily check. 8 failures in a row, or an 11th device, stop an address. Constants: `lib/push/config.ts` (`PUSH_TTL_S` 86,400, `VAPID_SUBJECT`, the public key).

### 15. Push to the phone app (Expo)

- **What it does**: The app registers its Expo push token for the signed-in account; the database then asks the site to send each new notification to that account's phones through Expo's push service. Same title, text and page as Web Push. Not end to end encrypted (Expo and Apple or Google handle the text).
- **Screens and tabs**: none on the website.
- **States and empty states**: n/a.
- **Who can use it**: the signed-in app (Bearer token as every account route; 20 calls per minute per network).
- **API routes**:
  - `POST /api/push/expo` body `{ token, platform }`: `token` must match `^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]{10,200}\]$`, `platform` is `"ios"` or `"android"`, body at most 1,000 characters. Answer `{ r: "ok", devices }`. Errors: 400 `{ error: "bad", field: "token" | "platform" }`, 401 `sign_in`, 404 `new` (no account yet: call `POST /api/account/me` first), 429 `slow`, 503 `{ error: "unavailable", reason: "not_ready" }` before the database file, 503 `unavailable`.
  - `DELETE /api/push/expo` body `{ token }` (at most 250 characters): `{ r: "ok", devices }` (also `{ r: "ok", devices: 0 }` before the database file). 400 `{ error: "bad", field: "token" }`. Call it on sign-out and when the person turns notifications off.
  - `POST /api/push/expo/dispatch` body `{ id }`, header `x-revalidate-secret`: database trigger only. Sends one Expo message per phone to `https://exp.host/--/api/v2/push/send`: `{ to, title, body, data: { url }, sound: "default", channelId: "default", priority: "high" for game_request and game_request_accepted, else "default" }`. Answers `{ ok: true, sent, gone, failed }` or `{ ok: true, skipped }`; 401, 400 "Bad body", 503.
- **Kept on the device**: the app keeps its own token.
- **Notes for the app**: `data.url` is a path on tapturf.in: `/game/<uuid>`, `/auction/<code>`, or `/dashboard?tab=notifications`; route it to the matching screen. Create an Android channel with id `default`. 10 active tokens per account; the same token moves to whoever signed in last on that phone; `DeviceNotRegistered` marks a token gone; 8 failures in a row mark it failing. `EXPO_ACCESS_TOKEN` is optional on the server. A notification its own transaction held off phones (the two username notices) is not sent here either. An account waiting to be deleted still gets pushes on a phone that never unregistered. Depends on `supabase/migrations/20270111_expo_push.sql` (applied 13 Dec 2026 per the notes; not tried with a real token).

### 16. Emails

- **What it does**: TapTurf emails a person only at an address Google confirmed, at most 6 a day, about their own games: Welcome; a join request to a host (one email per game per 15 minutes); a request still waiting; "You're in"; a game cancelled; a game's venue, day or time changed; reminders at 6 PM the day before and about 3 hours before (India time). Turf owners additionally get free-slot reminders and booking-request emails. Never anything promotional, no open or click tracking. Who gets them at all is a mode the admin sets: Off, "Test: only me" (`owner_only`), or "On for everyone".
- **Screens and tabs**:
  - Profile tab "Emails" block (`components/account/EmailPrefs.tsx`, anchor `#emails`): the address used, and switches saved as they are tapped: "Join requests and answers", "Game changes", "Reminders", plus for people who run a turf the slot reminders switch and the booking requests switch. With no confirmed address: "Add your Google account under Email above, and we'll email you about your games." or "We email only an address Google has confirmed, and this account has none yet."
  - `/email/off?t=<token>`: a small server-rendered page: "Turn off <those emails>?" with a button, then "Done. They're off."; "This link doesn't work" (400); "Couldn't do that just now" (503).
- **States and empty states**: the block hides when `ready` is false; a `suppressed` address (bounced or marked spam) is said and nothing is sent to it; save failure "Couldn't save that. Check your connection and try again."
- **Who can use it**: signed in for the switches (60 reads, 20 writes per minute); the link needs only its signed token (30 per minute per network).
- **API routes**:
  - `GET /api/account/emails` : `{ ready, email, suppressed, requests, changes, reminders, slots, bookings }` (`slots` and `bookings` are null for anyone who does not run a turf or before their database files).
  - `PATCH /api/account/emails` body any of `{ requests?, changes?, reminders?, slots?, bookings? }` booleans (no other keys, at least one): the same shape; `bad` 400; 503 with the not-ready shape before the database file.
  - `GET /email/off?t=` shows what the link turns off and changes nothing; `POST /email/off?t=` turns it off (form button, or a mail app's one-click with body `List-Unsubscribe=One-Click`, which gets plain text "Unsubscribed."). The token names one account and one group (requests, changes, reminders, slots, bookings, or all for the Welcome email), is signed with a key derived from `ACCOUNT_KEY`, and never expires. It can only turn emails off.
  - `POST /api/email/dispatch` : from the database's every-minute `email-flush` job, header `x-revalidate-secret`. Claims up to 20 due emails at a time, sends through Resend at most 2 a second for up to 40 s, reports each result. `{ ok: true, sent, retry, failed, skipped }`; 401; 503 `{reason:"not_configured", why:"no_key"|"not_production"}` (no `RESEND_API_KEY`, or not Vercel production; the database then holds its posts 30 minutes); 503 `not_ready` / `unavailable`.
  - `POST /api/email/webhook` : from Resend, Svix-signed with `RESEND_WEBHOOK_SECRET` (503 until set, 401 on a bad signature, 413 over 64 KB). `email.bounced` (not transient) and `email.complained` suppress the address for good. `{ ok: true, suppressed }`.
- **Kept on the device**: nothing.
- **Notes for the app**: Email subjects are in `lib/email/templates.ts` ("Welcome to TapTurf", "<name> wants to join your <sport> game", "You're in: <sport> on <when>", "Cancelled: <sport> on <when>", and so on). Emails always link to `https://www.tapturf.in`. Account-deletion has no email. The app only needs the two `/api/account/emails` calls to offer the switches.

### 17. The Passport

- **What it does**: The player's own record, worked out on each read from their games, reviews and signed-in tool uses: numbers, the weekly streak, medals, a stamp per turf, city and sport, turfs reviewed, turfs to review, and the people they played with. A game counts once it has happened: not cancelled and its end has passed (India time; an hour after the start when it has no end time; past midnight when it ends at or before its start). Hosting counts as playing.
- **Screens and tabs**: `/dashboard?tab=passport` (`components/profile/PassportTab.tsx`), top to bottom:
  - "Did you play?" card (only when there are games): "You were tagged in these games. Did you play?" with "Yes, I played" / "No, I didn't" per game, 10 shown then "Show N more". It lists games from the last 90 days where a host tagged the person, they never answered, and the game is over. Yes makes them a player of that game on its own day (so numbers, streak, stamps, medals and Turfers count it); No takes them off its lineup.
  - "Your numbers" ("Since <month year>"): Played, Hosted, Turfs, Cities, Sports, Reviews, Streak, Best, each a link; then "Share my profile".
  - Weekly streak: the streak line and a 12-week strip, this week last. "A week runs Monday to Sunday, India time. A game counts once it has happened."
  - "Medals · n of 27" (feature 18) with "Flaunt my medals" (feature 19).
  - The cricket card with "See all your stats" (only with a counted match).
  - "Passport stamps": turf stamps (name, city, first game date, games, sport glyph), then Cities and Sports.
  - "Turfs you reviewed"; "Review more" (links to `<turf page>?rate=1`).
  - "Played with · 34 Turfers": up to 60 people, most games together first, each with name, photo, best-medal badge, games together and the latest date, a link to `/u/<username>` when their profile is public, and a WhatsApp button when they share their number with people they played with. Under it the switch "Let players I've played with see my WhatsApp" (see "Found outside the list").
- **States and empty states**: "Opening your passport…"; "Couldn't load your passport" / "Check your connection and try again."; before a first game: "Your passport is empty, for now" / "Play a TapTurf game and, once it's over, its turf, city and sport get a stamp here." with "Find a game"; stamps empty: "Every turf you play a TapTurf game at gets a stamp here, with the date of your first game there."; played-with empty: "People you play TapTurf games with show here after the game."; "Only you see this list. Your public profile shows how many, as Turfers, never who."; Did-you-play answers: "Added to your Passport.", "Done. You're off that game.", "That one is already answered.", "That game can't be confirmed any more."
  - Streak words (`streakNudge` in `lib/profile/streak.ts`): "N-week streak" with "You played this week. Play next week to keep it going." or "Play this week to keep it." plus "Until Sunday, 1 Nov" (on that Sunday: "Last day: play today to keep your N-week streak."); "You played this week" / "Play next week too to start a streak."; "You played last week" / "Play this week to make it a 2-week streak."; "Best streak: N weeks" / "Play this week to start a new one."; "No streak yet" / "Play this week and next to start one."
- **Who can use it**: signed in, own data only.
- **API routes**:
  - `GET /api/me/passport` (30 per minute): `{ passport: { numbers: { games, hosted, turfs, cities, sports, reviews, since }, streak: { current, best, thisWeek, weeks: boolean[12], monday, sunday }, medals: Medal[27], stamps: { turfs, cities, sports }, reviewed, reviewMore }, playedWith: [{ key, name, photo, username, together, last, whatsapp, badge? }], whatsapp: { on, phone: "ok"|"unproven"|"none" } | null, played: PlayedResponse, tagged?: [{ gameId, sport, venue, date, start_time, end_time, host }] }`. 503 `unavailable` when a read fails.
  - `GET /api/me/played` (60 per minute): `{ turfs: { <turfId>: "YYYY-MM-DD" }, streak, games, people, sports, medals: [ids, best first], toReview: [turfIds] }`. `people` is the Turfers count.
  - The Did-you-play answer is `POST /api/games/<id>/tags` with `{ answer: "played" | "not_played" }` (games section).
- **Kept on the device**: sessionStorage `tt_played_v2` (`{ u, at, data }`: the played summary, read once per tab session, kept an hour, refreshed by every passport read).
- **Notes for the app**: Turfers = the number of different accounts that were in a game this person played (players and host), self excluded (`lib/profile/turfers.ts`); it is the same number on the Me card, the home, the public profile and the story image. Streak: India weeks Monday to Sunday with at least one played game; `current` counts up to this week, or up to last week while this week has no game yet; it is shown beside a username only from 2 weeks (`STREAK_SHOWN_FROM`). Sports are counted by sport page, so "5v5 Football" and "Football" are one sport. Each read of the medals also tells the database the player's best medal for the badge on their photo (after the reply; no client action). Nothing is cached server side.

### 18. Medals (27)

- **What it does**: Medals are earned only from real games, reviews and signed-in uses of the free tools; never given. Each has a tier 1 to 4. "Best first" puts every playing medal before every tool medal, then harder tiers first, then catalog order; the first is the medal on a player's photo and the top of their profile. Each earned medal carries `earnedOn`, the India date the count was reached.
- **Screens and tabs**: Passport "Medals": earned medals in one grid (what each was for and when); "Next up" (the locked playing medal closest to done) and the three closest locked ones; before a first game the three starters (First Whistle, Captain, First Word); a separate short list "From the free tools · n of 11" with "Only what you do signed in counts." and a link to `/tools`; "See all 27 medals" / "Show fewer".
- **States and empty states**: a locked medal says what it takes, for example "Play your first game", "2 more games", "Host a game", "Flip the toss, signed in", "Finish a match with its live link on".
- **Who can use it**: own medals in the Passport; earned medals of a public profile are public.
- **API routes**: part of `GET /api/me/passport` (`medals`: each `{ id, name, track, goal, tier, blurb, art: { shape, tone, glyph }, earned, earnedOn, have, need, progress }`) and `GET /api/me/played` (earned ids).
- **Kept on the device**: none.
- **Notes for the app**: The catalog is `MEDALS` in `lib/profile/medals.ts` (never type the count: use its length). All 27:

| id | name | how it is earned | tier |
|---|---|---|---|
| first-game | First Whistle | 1 game played | 1 |
| games-5 | Regular | 5 games played | 1 |
| games-10 | Double Digits | 10 games played | 2 |
| games-25 | Turf Veteran | 25 games played | 3 |
| games-50 | Half Century | 50 games played | 4 |
| first-host | Captain | 1 game hosted (and played) | 1 |
| hosted-5 | Matchmaker | 5 games hosted | 2 |
| turfs-3 | Explorer | played at 3 different turfs | 2 |
| turfs-10 | Groundhopper | played at 10 turfs | 3 |
| cities-3 | Away Days | played in 3 cities | 3 |
| sports-3 | All-Rounder | played 3 sports | 2 |
| first-review | First Word | 1 turf reviewed (live player review) | 1 |
| reviews-5 | Scout | 5 turfs reviewed | 2 |
| reviews-10 | Chief Scout | 10 turfs reviewed | 3 |
| streak-4 | On a Roll | best streak of 4 weeks in a row | 2 |
| streak-12 | Season Ticket | best streak of 12 weeks in a row | 3 |
| tool-scored-1 | Keeping Score | 1 match scored to the end on the Live Cricket Scorer or Live Scoreboard | 1 |
| tool-scored-10 | Third Umpire | 10 matches scored to the end | 2 |
| tool-card-1 | Match Report | 1 scorecard made (both teams and scores in) | 1 |
| tool-card-5 | Press Box | 5 scorecards made | 2 |
| tool-toss-1 | Heads or Tails | a toss flipped | 1 |
| tool-toss-5 | Lucky Coin | tossed on 5 different India days | 2 |
| tool-teams-1 | Team Sheet | 1 team split made | 1 |
| tool-table-3 | Table Topper | 3 results added to a tournament table | 1 |
| tool-live-1 | On Air | 1 match scored to the end with its live link on | 1 |
| tool-kit-3 | Kit Bag | 3 different tools used (first use of any kind) | 1 |
| tool-kit-5 | Kit Manager | 5 different tools used | 2 |

  Tool medals count only uses logged with a verified sign-in (the tools' use log; a guest's use never counts). Counted tools: live_scorer, live_scoreboard, scorecard_maker, tournament_scorer, toss, nrr_calculator, team_generator (`COUNTED_TOOLS`). A live tournament and a turf session as such are not counted. If the tool log cannot be read the tool medals show locked at zero and nothing fails. The art is drawn in code from `art` (`lib/profile/medalShapes.ts`, `medalDrawing.tsx`): shapes round, shield, hex, rosette; tones bronze, silver, gold, teal, coral, violet, sky. Depends on `20261122_tool_medals.sql` for tool medals.

### 19. "Flaunt my medals" story image

- **What it does**: A signed-in player with at least one earned medal and a public profile can get a 1080x1920 PNG of their medals, sized for an Instagram story, and share it through the phone's share sheet, save it, or copy their profile link.
- **Screens and tabs**: button "Flaunt my medals" under the earned medals in the Passport and on the player's own `/u/<username>` (shown in the browser only to the owner). Sheet (`FlauntSheet.tsx`): "Flaunt your medals", the picture, "Share to my story" ("Your phone's share sheet opens. Pick Instagram, then Story."; leads only where the browser can share files on a touch device), "Save image", "Copy my profile link".
- **States and empty states**: "Making your picture…"; "Couldn't make your picture. Check your connection and try again." with "Try again"; "The share sheet didn't open. Save the image instead."; no username: "Pick a username first" linking to `/dashboard?tab=profile#username`; switch off: "Your profile is hidden" linking to `/dashboard?tab=profile#find-and-tag`.
- **Who can use it**: the picture itself is public for any public profile with a medal (no auth); the button is for the owner.
- **API routes**: `GET /api/og/medals/<username>?v=<version>` : `image/png`. `v` is a hash of everything drawn; any other address 307s to the current one. 404 for no public profile, a bad username or no medal; an old username 307s to the new one; 503 with `Retry-After: 30` when a read fails (never cached). `X-Robots-Tag: noindex` on every answer. Cache: `public, max-age=3600, s-maxage=60` for the image.
- **Kept on the device**: nothing.
- **Notes for the app**: The image says only what the public profile shows: initials, name and @username, the top medal ("TOP MEDAL" or "FIRST MEDAL"), a line of numbers ("12 games · 34 Turfers · 5 turfs"), "Best streak: N weeks in a row" from 2, "7 of 27 medals", up to 10 other medals, and "tapturf.in/u/<username>". The app can fetch the PNG (follow the redirect) and hand it to the native share sheet. The web has no link that opens Instagram's story editor.

### 20. The public profile `/u/<username>` and its JSON twin

- **What it does**: A public page for anyone who left "Let others find and tag me" on. It shows counts and achievements only, never where or when someone played or who with. Not indexed, in no sitemap, cached 60 s.
- **Screens and tabs**: `/u/<username>` (`app/u/[username]/page.tsx`), one centred card then sections:
  - Photo (in a ring of the top medal's colours with the medal on its corner when there is a medal), name with the verified tick, `@username` with the streak chip (a tap says "4-week streak: played 4 weeks in a row"), a row of big numbers Games, Turfers, Medals (only with at least one game; Turfers left out when 0 or unreadable), "Verified · Phone and email confirmed", the Founding Player badge (meaning: "On the TapTurf app waitlist before the app launched"), "On TapTurf since <month year>", the top medal with its name, blurb and a bar "n of 27 medals".
  - Owner only (decided in the browser): "Flaunt my medals", "Share my profile" (native share, else WhatsApp, text "My games, medals and turfs on TapTurf"), and a line pointing to the missing verified-tick step.
  - "<Name>'s numbers" (games, hosted, turfs, cities, sports, reviews, best streak), "Medals · n of 27 earned".
  - "Cricket stats": the TapTurf card (totals only) and, apart and marked "Self-declared", the CricHeroes numbers (features 21, 22).
  - Reviewed turfs with ratings, linking to the turfs.
  - For visitors (hidden from the owner): "Yours to earn" with the three starter medals, "Find a game" (`/games`) and "Host a game" (`/game/create`).
- **States and empty states**: no public profile or a malformed username: the 404 page ("Player not found" title); an old username or a different letter case 308s to the current address; a failed passport or cricket read leaves that section out.
- **Who can use it**: public.
- **API routes**: `GET /api/profile/<username>` (no auth, 120 per minute per network):
  - 200 `{ profile: { u, name, photo, since, verified }, passport: { numbers: { games, hosted, turfs, cities, sports, reviews, bestStreak, streak, turfers }, medals: [{ id, name, blurb, art }], reviewed: [{ turfId, slug, name, cityLabel, rating }] } | null, career: Career | null, imported: Imported | null, founding: boolean }`. `passport`, `career`, `imported` are null when their read fails or there is nothing. `medals` are earned ones, best first. `turfers` null means "leave it out".
  - 200 `{ movedTo: "<current username>" }` for an old username.
  - 404 `{ error: "not_found" }`, 503 `{ error: "unavailable" }` (no-store), 429 `{ error: "slow" }` (no-store).
  - Every answer but 503 and 429: `Cache-Control: public, s-maxage=60, stale-while-revalidate=60`; always `X-Robots-Tag: noindex`. Never an account id, phone or email.
- **Kept on the device**: none.
- **Notes for the app**: Username in the path is matched as `^[A-Za-z][A-Za-z0-9_]{2,19}$` (URL-decoded first) and lower-cased. `Career` shape: `{ matches, won, lost, tied, bat: { inns, notOut, runs, balls, best, avg, sr, fours, sixes }, bowl: { inns, balls, overs, runs, wickets, best, econ, avg, maidens }, field: { catches, stumpings, runOuts, total }, potm }`. `Imported`: `{ source: "cricheroes", link, method: "typed"|"screenshot", on, n: {...} }`. The page and this route share the same four reads; change one and change the other. Share link format: `https://www.tapturf.in/u/<username>`. The Founding badge depends on the app waitlist migration (false before it).

### 21. Cricket stats for tagged players

- **What it does**: When a cricket match is scored to the end on the Live Cricket Scorer with its live link on, each player the scorer tagged with a public TapTurf profile gets a line of that match: batting, bowling, fielding, result, player of the match. Totals show on the player's own screens and on their public profile. The player can take any match out ("Not me") and count it again. A typed name, a match kept only on the scorer's phone, and other sports are never counted. At most 12 matches per player per India day; a newly counted match sends one `stats_added` notification (at most 3 a day, not to the account that started the link).
- **Screens and tabs**: Matches tab, first section (`#stats`, `components/profile/MyStats.tsx`): the dark card (Matches, Runs, Wickets, lines for bat, ball and field, a won/lost/tied bar, "Last 5" form, player of the match), "All numbers", and "Your matches" (sides, day, result, the player's line, "Not me" / "Count it", and a "Scorecard" link to `/live/<code>` for 28 days). For a player with none, a quiet card at the tab's foot explaining how a match gets counted. The card alone with "See all your stats" on the Passport; a Cricket row on the stats card of the home and the Me card. Public profile: totals only.
- **States and empty states**: "No stats yet."; "When someone scores a cricket match on TapTurf with its live link on and tags you with your profile, your runs, wickets and catches from it are added here once the match is finished."; "Only matches where you are tagged count. A name that is only typed is nobody's stats."; "To be tagged, turn on "Let others find and tag me" in Profile."; "Only you see this list. Your public profile shows the totals."; "None of your matches is counted right now. Tap Count it on one to bring it back."; "That didn't save. Try again."; "Stats aren't available right now."
- **Who can use it**: the player's own list signed in; totals public on a public profile.
- **API routes**:
  - `GET /api/me/stats` (30 per minute): `{ rows: StatRow[] | null, imported?: Imported | null }`. `rows` null: not available. A row: `{ code, match, on, team, vs, res: "w"|"l"|"t"|"n", hidden, bi, bo, r, b, f4, s6, hs, hso, wi, wb, wr, w, m, bw, br, c, st, ro, pm }`. Newest first, at most 500.
  - `POST /api/me/stats` body `{ code: <12-char live code>, match: <scorer's match id, 1 to 24 letters or digits>, hide: boolean }` (12 per minute): `{ ok: true }`; 400 `bad`, 404 `none`, 503 `unavailable`.
- **Kept on the device**: in memory only (`lib/stats/client.ts`: one read a minute per page, shared by every view).
- **Notes for the app**: Totals are computed on the client from the rows with `careerOf` in `lib/stats/career.ts` (hidden rows are no part of any number; highest score not out ranks above out on the same runs; best bowling is most wickets then fewest runs); averages and rates are `lib/cricket/rates.ts`. Always label these numbers "Scored on TapTurf". Depends on `20261229_player_stats.sql`; before it every screen draws nothing. Writing the lines happens server side after the scorer's live write (other section).

### 22. Bringing numbers from CricHeroes

- **What it does**: A player can declare their own CricHeroes career totals, typed or read from up to three screenshots of their Stats screen by an AI model (a first draft of the form; no picture is kept). The set is always shown as self-declared, apart from TapTurf stats, never added to them, and earns no medal. TapTurf never reads the CricHeroes site.
- **Screens and tabs**: Matches tab: the saved set under the TapTurf stats with "Change" and "Take off" (confirm "Take your CricHeroes numbers off your profile?"), or for a player with none the card "Played on CricHeroes?" with "Add my CricHeroes numbers". Sheet (`ImportSheet.tsx`): "Your CricHeroes numbers"; "From a screenshot" ("Add screenshots", "Read my numbers"); "Or type them" with Batting, Bowling and Fielding fields; "Your CricHeroes profile link"; the tick "These are my own numbers from CricHeroes."; "Save". Display block (`ImportedStats.tsx`): white card with a dashed edge, "From CricHeroes", amber "Self-declared", "<Name> entered these from their CricHeroes profile. TapTurf did not score or check them.", the link (new tab, nofollow) or "No CricHeroes profile link given.", "As of <day>".
- **States and empty states**: "No cricket stats could be read from that. Try a clearer screenshot of your Stats screen, or type them."; "That's enough screenshots for today. You can still type your numbers."; "Screenshots can't be read right now. You can type your numbers."; "That is not a CricHeroes player profile link."; "Say how many matches you played."; "Tick the box to say these are your own numbers."; "You've changed these a few times today. Try again tomorrow."; "Saved. They show on your profile as self-declared."; impossible numbers are refused with a sentence, for example "Innings can't be more than matches." or "Your highest score can't be more than your runs."
- **Who can use it**: signed in (write limit 12 per minute per network; the database allows 5 saves and 6 screenshot reads per account per India day, per the notes).
- **API routes**:
  - `PUT /api/me/stats/import` body `{ link?: string | null, numbers: {...}, method?: "typed" | "screenshot", agree: true }` (at most 4,000 characters): `{ ok: true, link }`. Errors: 400 `{error:"agree"}`, 400 `{error:"bad", message?}`, 400 `{error:"link"}`, 429 `limit`, 503 `unavailable`.
  - `DELETE /api/me/stats/import` : `{ ok: true }` (also when there was none).
  - `POST /api/me/stats/import/read` body `{ shots: [{ media: "image/jpeg"|"image/png"|"image/webp", data: <base64> }] }`, 1 to 3 shots, each at most 450,000 bytes: `{ numbers: { ...partial, hsno } }`. Errors: 400 `bad`, 422 `nothing`, 422 `unreadable`, 429 `limit`, 503 `unavailable`. Can take up to about 50 s (route `maxDuration` 60).
  - The saved set is read through `GET /api/me/stats` (`imported`) and the public profile.
- **Kept on the device**: nothing.
- **Notes for the app**: Number keys and bounds are `ImportedNumbers`, `IMPORT_MAX`, `IMPORT_DEC_MAX` in `lib/stats/imported.ts`: `m` (matches, required), batting `i, no, r, hs, hsno, avg, sr, f4, s6, c50, c100`, bowling `ob` (legal balls; typed as overs like "45.2"), `wr, w, bw, br, eco`, fielding `c, st, ro`. Null means not given and is never drawn as 0. The link is accepted only from CricHeroes' own hosts and only a player profile, kept as `https://cricheroes.com/player-profile/<number>/<name>`. The web shrinks each screenshot in the browser to a JPEG with its longer side at most 1,600 px (`components/profile/screenshotFile.ts`). Depends on `20261230_player_imports.sql`.

### 23. The signed-in home (`/` for a signed-in person)

- **What it does**: The home page is the same server render for everyone; once the browser knows someone is signed in, the hero is replaced by their own home: what is live or coming for them, their numbers, and ways in. Nothing that is over is listed as "next".
- **Screens and tabs**: `components/home/LoggedInHome.tsx` (switched by `HomeShell`), top to bottom:
  - Greeting: "<Weekday> · <day month> · <City>" and "Hey <first name>", with the avatar linking to `/dashboard`; the city line.
  - The given-username card (feature 11).
  - "Next for you" (`nextItems` in `lib/me/home.ts`): at most 6 items, 3 drawn then "Show N more", link "All in Me". Order: live now (a match they are scoring, a match that tags them, a live auction, a tournament with a match on, a game that has started), then "Waiting on you" ("N players asked to join" / "Say yes or no in Requests"), then things with a time soonest first (their games, at most 4: "Next game · <countdown>", then "Your game"; an auction's day), then open things (an auction being set up, a tournament with matches left, "Your join request" / "Waiting for the host's yes"). Only a live item is drawn large. Nothing: a row "Nothing coming up" / "Find a game".
  - The stats card (same as the Me card): row to `/dashboard?tab=passport`, cricket row to `/dashboard?tab=matches#stats`.
  - The streak nudge, only when the streak needs a game this week.
  - Quick actions: Host (`/game/create`), Games (`/games`), Turfs (`/turfs`), Tools (`/tools`).
  - "Turfs you contacted": photo cards of turfs they tapped Call or WhatsApp on while signed in, with "Call · 2 h ago" style lines; "From your Call and WhatsApp taps while signed in. Only you see this."
  - "Open games in <City>" (or "across India"): up to 3 open games that are not theirs, each with spots left, "On now" or "Full"; empty: "Nothing open right now. Host one".
  - A row with their name and phone or email linking to `/dashboard?tab=profile`, and "Log out".
- **States and empty states**: two skeleton blocks until both reads are in; a brand-new account with no activity gets "Start exploring" cards (find a game, host, all turfs in the city, Box Cricket, Football, open games) instead of zeros.
- **Who can use it**: signed in; signed-out and still-loading visitors see the public hero.
- **API routes**:
  - `GET /api/me/home` : `{ home: { auctions, contacted, live, tagged, tournaments } | null }`. `home` null: cannot be read now or before the database file. 401 `{ error: "login" }`, 503 `{ error: "unavailable" }`. Contents: auctions they started, own a team in, or are a listed player in (up to 20; `waiting` registrations for the organiser only); active turfs they contacted (up to 12: `id, slug, name, place, photo, lastAt, lastKind, taps`); their own live links updated in the last 2 hours (3); scorecards that tag them, live or finished within 3 days (6); tournaments they run that changed in 14 days (3).
  - Also reads `GET /api/me/played`, `GET /api/me/stats`, the person's hosted and joined games and their join requests (games section), and the open games list.
- **Kept on the device**: in memory only for `/api/me/home` (60 s, shared with the Me tab: `lib/me/homeStore.ts`).
- **Notes for the app**: Item links: `/live/<code>`, `/auction/<code>` (organiser not finished: the desk `/auction/<code>/manage`), `/tournament/<code>`, the game's page, `/dashboard?tab=requests`. A tournament whose every fixture has a result and none is live is treated as over on the client (`tournamentOver`) even though the server still sends it for 14 days. Constants: `NEXT_MAX` 6, `NEXT_FIRST` 3, `NEXT_GAMES_MAX` 4, `FRESH_MS` 3 days. Depends on `20261223_me_home.sql`.

### 24. "What's new" guide

- **What it does**: One sheet shown once per device to a returning visitor (signed in, or someone who already answered the cookie card), 2.5 s after the sign-in is known, only on `/`, `/dashboard`, `/games`, `/turfs`, never over another sheet or in a visit that already showed a one-time ask. A first-time visitor is marked as having seen it without it showing.
- **Screens and tabs**: sheet "What's new on TapTurf" / "A few things we added since you were last here." with four items and a link each: Player auctions (`/auction`), A home that shows what's next (`/`), Live scores and tournaments (`/live`), Free tools for the ground (`/tools`); button "Got it".
- **States and empty states**: none.
- **Who can use it**: returning visitors.
- **API routes**: none.
- **Kept on the device**: localStorage `tapturf_whats_new_v1` = the note's id (currently `2026-12-a`), nothing else, never sent.
- **Notes for the app**: Content and rule are `lib/whatsNew.ts` (`WHATS_NEW`, `whatsNewTurn`). To announce something new the id and items change. The app needs its own equivalent, or none.

### 25. Deleting your own account

- **What it does**: A person can ask for their account to be deleted. At once: the profile and username are hidden (the tag switch goes off, remembered), repeat games stop, games they host that have not started are called off with players told as for any cancelled game, and the device is logged out. For 7 days (`CLOSE_DAYS`) nothing more happens; signing in again shows one screen to keep the account or log out. After 7 days an hourly database job erases the account. Games other people were part of stay without the host's name, number or photo; a tournament or auction they started stays with no organiser named. TapTurf's own accounts and accounts a turf listing names as owner cannot be deleted this way.
- **Screens and tabs**:
  - `/delete-account` (noindex; the address to give an app store). Signed out: how it works and "Log in to continue" (`/login?next=/delete-account`). Signed in: sections "Right away", "For 7 days", "After 7 days", the effect lines that are true of this account (for example "2 games you host will be called off now, and 5 players will be told.", "Your repeat game stops now.", "You stay in the 1 game you joined until your account is erased. Tell the host if you won't play.", the turfs line, the tournaments and auctions line), one tick "I understand my account will be erased after 7 days.", button "Delete my account". After asking: "Your account is set to be deleted", "It will be erased on <Sun 20 Dec>.", "You are logged out on this device.", "Changed your mind? Log in before then and tap Keep my account." An account already waiting sees its date and "Keep my account".
  - The Keep gate (`components/account/ClosingGate.tsx`, mounted over every page except `/delete-account`, `/privacy`, `/terms`, `/login`): "Your account is set to be deleted", "It will be erased on <day>. Until then your profile is hidden.", buttons "Keep my account" and "Log out". After Keep, a toast for 6 s: "Your account is staying. Welcome back."
  - Entry point: "Delete my account" at the foot of the Profile tab ("Removes your account and what is kept with it.").
- **States and empty states**: `team`: "This account can't be deleted here. Email <support address> and we'll help."; `off` (before the database file): "Deleting your account here isn't available yet. ..."; "That didn't go through. Please try again."; "Too many tries. Wait a minute and try again."
- **Who can use it**: the signed-in account itself, never an account the request names (30 reads, 6 writes per minute per network).
- **API routes** (Bearer token; the same three calls for the website and the app):
  - `GET /api/account/deletion` : `{ state: "none", can: true, effects: { games, told, repeats, joined, turfs, tournaments, auctions } }`, or `{ state: "none", can: false, why: "team" }`, or `{ state: "waiting", due: "<ISO time>" }`. Changes nothing.
  - `POST /api/account/deletion` body `{ via?: "app" | "web" }` (send `{ "via": "app" }` from the app; an empty object is fine): `{ state: "waiting", due, calledOff }`. Safe to send twice: the date stays. After the reply the server removes a phone sign-in's Firebase record with that same token (Identity Toolkit `accounts:delete`; a refusal is noted for the team), or ends every Supabase session of a Google sign-in (`logout?scope=global`).
  - `DELETE /api/account/deletion` : `{ state: "none", kept: true|false }` (`kept` false when nothing was waiting).
  - Errors on all three: 401 `sign_in`, 404 `new`, 409 `{ error: "team" }`, 503 `{ error: "off" }` (database file not applied), 400 `bad`, 429 `slow`, 503 `unavailable`.
  - `GET` and `POST /api/account/me` answer `closing: { due }` while the account waits (not on the response that created the account). "No" is remembered a minute per account per server instance, so the gate can lag by up to a minute on another instance; a "yes" is never cached.
- **Kept on the device**: localStorage `tapturf_closing_v1` = the due date string, written on every profile read, cleared when the server says nothing waits and when nobody is signed in.
- **Notes for the app**: After a successful POST the app must sign out locally (and unregister its Expo token first, while the token still works). On every `POST /api/account/me` check `closing`; if present, block the app behind a Keep / Log out screen. Day wording: `dueDay` in `lib/account/close.ts` ("Sun 20 Dec", India calendar). Not done on the web: an email when someone asks, blocking a waiting account's other devices from writing (a phone sign-in already open elsewhere sees the gate within a day), a fresh log-in before asking, removing the Firebase record at the end of the 7 days. Depends on `20270111_account_close.sql` (applied 13 Dec 2026 per the notes).

### 26. Log out

- **What it does**: Logging out on the website ends both kinds of sign-in on that browser: it turns off push for the browser and tells the server, cancels any open add-Google attempt, clears the stored profiles, signs out of Firebase and of Supabase, clears review drafts on the device, and reloads to `/`.
- **Screens and tabs**: "Log out" on the Me section (under the card on wide screens, at the foot on a phone), on the signed-in home's last row, and on the Keep gate.
- **States and empty states**: none; it never fails visibly (each step ignores its own errors, push sign-out is capped at about 3 s).
- **Who can use it**: signed in.
- **API routes**: `POST /api/push/unsubscribe` (when push was on), `DELETE /api/account/link/google` (same-origin, no token). No server "logout" route exists; the sessions are ended at Firebase and Supabase from the browser.
- **Kept on the device**: removes `auth_token`, `user`, `tapturf_google_profile_v1`, `tapturf_fb_missing_v1`, `tapturf_profile_checked_v1`, `tt_push_for`, `tt_push_synced`, cookies `tt_uid`, `tt_fid`, the link cookie, review drafts, and unregisters `/sw.js`.
- **Notes for the app**: The web calls `supabase.auth.signOut()` with no scope, which ends that account's Supabase sessions on every device including the app; the app should use `scope: "local"` and must call `DELETE /api/push/expo` before dropping its token.

### Found outside the list

- `PATCH /api/me/whatsapp` body exactly `{ on: boolean }` (signed in, 12 per minute): the Passport's switch "Let players I've played with see my WhatsApp". Answers `{ whatsapp: { on, phone: "ok"|"unproven"|"none" } | null }`; 409 `not_allowed` with the state when the number is not proved by OTP ("Confirm your number with a one-time code first."); `whatsapp: null` when not available yet. A shared number appears as `whatsapp` on Played-with rows only for people who really played a game with the viewer.
- `GET /email/off?t=` and `POST /email/off?t=` (`app/email/off/route.ts`): the unsubscribe page, described in feature 16.
- `GET /api/players/verified?ids=<uuid>,<uuid>,...` (1 to 50 lower-case uuids, ascending, no repeats; public; CDN 60 s): `{ verified: [ids] }`, which accounts show the verified tick. A failed read answers `{ verified: [] }`. Probably owned by the games or players section; it is the public read of the tick described in feature 9.
- `GET /api/players/search?q=` is documented in `lib/account/types.ts` (`PlayerHit { u, name, photo, v? }`) and uses the account caller; it belongs to tagging.
- `POST /api/games/<id>/tags` with `{ answer: "played" | "not_played" }` (the Passport's "Did you play?") and `{ answer: "yes" | "no" }` (the Alerts list's tag buttons) belong to the games section.
- The one-time asks after sign-in (`UsernamePrompt`, `EmailPrompt`, `PhonePrompt`), the verified tick card, and the legacy `LoginModal` (still mounted; `login()` now always goes to `/login?next=`) are features in this area that were not on the list; they are covered in features 3 and 9.
- Nothing on the list is missing. Sign in with Apple exists only as server acceptance for the app (feature 4); the website has no Apple button.


---

## Part 7: Turf owners (myTapturf), the admin, the app page, and site-wide parts

Sources read: `CLAUDE.md` lines 86 to 88, 92 to 97, 169, 171, 172, 184, and the code under `app/my`, `app/admin`,
`app/app`, `app/report`, `app/email/off`, `app/api/my`, `app/api/admin`, `app/api/app-waitlist`, `components/my`,
`components/admin`, `components/app`, `components/layout`, `lib/my`, `lib/admin`, `lib/appWaitlist`, `lib/report`,
`lib/nav`, `lib/consent.ts`, `lib/whatsNew.ts`, `lib/availability/slots.ts`, `lib/booking`, `lib/email`.
Where this section says "the contact email" it means the site's own support address, which the code prints in
several messages.

### How owner calls work (database functions called from the browser)

- **What it does**: Most of myTapturf does not use `/api` routes. The browser calls Supabase database functions
  directly (`createClient().rpc(fn, { p_token, ...args })`, `lib/my/client.ts` `ownerRpc`). Each function works out
  the caller itself: a Google sign-in rides along as the Supabase session (so `p_token` is null), a phone sign-in sends
  its Firebase ID token as `p_token`, which the database verifies with Google. Nothing in the browser grants access:
  a wrong or missing token gets `{ error: "forbidden" }` back. The app must call the same functions with the same
  argument names.
- **Screens and tabs**: none of its own.
- **States and empty states**: a function that is not on the database yet answers PostgREST's "Could not find the
  function" error; the client treats that as `"missing"` and hides the feature. A thrown call (network) shows the
  section's own "Try again".
- **Who can use it**: anyone may call; the function answers only for a caller with an active claim on that turf
  (`private.slots_guard`, `public._can_manage`), or for the site owner where noted.
- **API routes**: none here. The functions:

| Function | Arguments (besides `p_token`) | Answers |
|---|---|---|
| `owner_home` | none | `{ signed_in: false }` or `{ signed_in: true, who, kind: "phone" \| "email", admin, account?: { name, username } \| null, account_state?: "ok" \| "none" \| "conflict", turfs: [{ id, name, city, area, cover, status: "active" \| "pending", via, since }], matches: [{ id, name, city, area, cover }] }`. `matches` are listings that carry the caller's own number. |
| `owner_claim_info` | `p_turf_id` | `{ mobiles, endings }` (how many mobiles the listing has and the last two digits of each) or `{ error }` |
| `owner_claim` | `p_turf_id`, `p_role` (`owner` \| `manager` \| `staff`), `p_note?` | `{ status: "active" \| "pending", admin?, error? }`. Active at once when the caller's own number is on the listing, else pending for a check by hand. |
| `owner_phone_listed` | `p_turf_id`, `p_phone` (10 digits) | `{ listed?, blocked?, status?, retry_in?, error? }`. Also records a number that is not on the listing for the admin's "Number they gave". |
| `owner_phone_code_failed` | `p_turf_id`, `p_phone` | nothing useful; tells the database no SMS went out, so the 2 minute wait is lifted |
| `owner_claim_verified` | `p_proof` (Firebase ID token from the code sent to the listed number), `p_turf_id`, `p_note`, `p_role` | `{ status: "active" }` or `{ error }` |
| `owner_dashboard` | `p_turf_id`, `p_days` (7, 30 or 90) | `{ error }` or `{ days, turf: OwnerTurf, series: [{ day, views, calls, whatsapp }], prev: { views, calls, whatsapp, ask }, ask, games: { hosted, upcoming }, reviews: OwnerReviews, edits: [{ created_at, fields[] }] }` (types in `lib/my/client.ts`) |
| `owner_update_turf` | `p_turf_id`, `p_patch` (only changed fields) | `{ ok }` or `{ error: "bad_value" \| "held" \| "no_number" \| ..., field? }` |
| `owner_set_roof` | `p_turf_id`, `p_roof` (`covered` \| `partly` \| `open` \| null) | `{ ok, roof }` or `{ error, field? }`; keeps `turfs.is_covered` in step |
| `owner_slots` | `p_turf_id` | `{ ok: true, now, updated_at, grounds, hours: { opening_hours, start_time, end_time, is_24x7, closed_days }, booked: SlotKey[] }` or `{ error: "forbidden" \| "not_claimed" }` |
| `owner_set_slots` | `p_turf_id`, `p_changes: [{ at: SlotKey, status: "free" \| "booked" }]` (100 at most) | the same view after the save, plus `saved`, `changed`, `skipped` |
| `owner_confirm_slots` | `p_turf_id` | the same view; only `updated_at` moves ("All correct") |
| `owner_slot_asks` | `p_turf_id`, `p_days` | `{ days, asks, prev, hours: [{ hour, n }] }` |
| `owner_booking_requests` | `p_turf_id` | `{ ok: true, now, on, open, waiting: OwnerBookingRequest[], confirmed: OwnerBookingRequest[] }` or `{ error }` |
| `owner_set_booking_requests` | `p_turf_id`, `p_on` | the list after it |
| `owner_answer_booking_request` | `p_request_id`, `p_action` (`confirm` \| `decline` \| `cancel`), `p_reason` (optional) | the list after it with `done` and `declined_others`, or `{ error: "taken" \| "answered" \| "started" \| "forbidden" \| "not_claimed" }` |
| `owner_photos` | `p_turf_id` | `{ images[], cover, flagged: [{ url, note }], mine: [{ id, url, status: "live" \| "checking" \| "held", at, checked, note }], max_mine, max_batch }` |
| `owner_photo_start` | `p_turf_id`, `p_count`, `p_ext` (`webp` \| `jpg`), `p_hashes[]` | `{ ok, bucket, items: [{ id, path, card_path } \| { duplicate: true }] }` or `{ error, left? }` |
| `owner_photo_finish` | `p_turf_id`, `p_ids[]`, `p_sizes: [fullBytes, cardBytes]` | `{ ok, checking[], missing[] }` |
| `owner_photo_remove` | `p_turf_id`, `p_id` | `{ ok, paths[] }` (the client then deletes those storage paths) |
| `owner_photo_cover` | `p_turf_id`, `p_url` | `{ ok }` or `{ error: "hidden" \| "not_found" \| ... }` |
| `owner_review_removals` | `p_turf_id` | the owner's removal requests by review |
| `owner_review_removal_ask` | `p_review_id`, `p_reason`, `p_detail` | `{ ok }` or `{ error }` |
| `admin_turf_slots` | `p_turf_id` | the site owner's read-only view: `owner_slots`' fields plus `admin: true` and `requests: { on, open, waiting, confirmed }` by time only |
| `turf_managers` (public, no token) | `p_turf_id` | who the turf's page names as "Managed by" |
| `owner_can_manage` (called by the server routes) | `p_turf_id` | boolean |

  The roof is also read straight from the public table: `from("turfs").select("roof").eq("id", id)`. Turf search for
  claiming reads `turfs` directly too (`is_active = true`, `name ilike`, ordered by `total_reviews`, 8 rows).
- **Kept on the device**: nothing by these calls. The phone sign-in's Firebase session supplies the token.
- **Notes for the app**: `lib/myTurfs/` (listed as a starting point) has no database calls: it is the browser's own
  favourites and recently viewed turfs, another section's feature.

### myTapturf home and claiming a turf (`/my`)

- **What it does**: `/my` is the owner's front door. Signed out it is a pitch with one sign-in button. Signed in it
  lists "Your turfs" (confirmed and waiting), "Turfs that list your number" (open in one tap) and a name search to
  claim a turf. A claim link from a turf page, `/my?claim=<turf uuid>`, first asks "Do you own or manage <turf>?";
  players who tapped it by mistake are sent back to the turf's page. A claimant with the listed mobile gets a 6-digit
  SMS code to that number and is in at once; anyone else sends the claim for a check by hand, "usually within a day".
  An owner with exactly one confirmed turf and nothing waiting is redirected from `/my` straight to that turf's Slots
  tab; `/my?list=1` always shows the list.
- **Screens and tabs**:
  - `/my` signed out (`Landing`): "For turf owners", three points, button "Sign in to start" to `/login?next=/my`.
    With `?claim=` and `owner=1`: the turf's card labelled "You run this turf" and "Sign in to manage it".
  - The question (`ClaimQuestion`, shown before sign-in and before the form unless `owner=1`, the caller already runs
    it, has a claim waiting, is the site owner, or their own number is on the listing): two big answers, "Yes, I run
    this turf" (sub "Owner, manager or staff"; goes to `/login?next=/my?claim=<id>&owner=1` or, signed in, to
    `/my?claim=<id>&owner=1`) and "No, I want to play here" (shows the booking line and a button back to the turf's
    page: "Call or WhatsApp on its page", or "Back to the turf's page" when the page has no number; link "I run this
    turf after all").
  - Signed in: h1 "myTapturf", "Your turfs" (active rows link to `/my/turf/<id>`; pending rows are dashed with
    "We're checking that you run it, usually within a day"), the Instagram tip line under a waiting claim, the
    username note, "Turfs that list your number" with an "Open" button each, and "Claim a turf" search ("Search your
    turf by name", at least 3 characters, 8 results) where each hit has "This is mine".
  - The claim form (`ClaimRow`), opened in place: "Claiming as <account name> · phone, +91 ..." or "Google, <email>";
    role chips Owner / Manager / Staff (no default: "Pick Owner, Manager or Staff first."); then one of the steps:
    - `verify`: "Get in now with the turf's number", a +91 field ("it ends …42 or …17" from `owner_claim_info`),
      "Send code"; link "A partner, or don't have that phone? Send your claim for a check".
    - `code`: "We sent a 6-digit code to +91 ...", field, "Verify and open", "Change number or send a new code".
    - `manual`: why it is by hand, on a listing with no mobile a required "The turf's phone number" (or "A mobile
      number at the turf" when the page shows a landline), an optional note (400 characters), "Send for a check".
    - `sent`: "Thanks. We'll check that you run <turf>, usually within a day, and tell you here on TapTurf." plus the
      Instagram card.
  - The Instagram tip (`ClaimFaster`): "Want it approved faster?" Send a DM from the turf's own Instagram account to
    TapTurf's Instagram (`TAPTURF_INSTAGRAM` in `lib/my/claimFlow.ts`, handle `@tap_turf`) with name, role and the
    turf's name; a plain outbound link; "No Instagram for the turf? No problem: we still check your claim, usually
    within a day."
  - The site owner sees "Open any turf" instead of "Claim a turf" (every hit links to `/my/turf/<id>`).
- **States and empty states**: "Loading…", "Loading your turfs…", "Opening <turf>…" (during the one-turf redirect).
  `owner_home` says `signed_in: false`: "We couldn't confirm your sign-in. Sign in again." No account for the sign-in:
  "Your sign-in isn't linked to a TapTurf account yet, so you can't claim a turf. Sign out, sign in again, then try
  once more." Number on a Google account: "This number is on an account that logs in with Google. Log in with Google,
  open Profile and tap Confirm with OTP. Then this number works here too." Claim errors (`CLAIM_ERRORS`): `too_many`
  "You have five claims waiting already. We'll get to them soon."; `revoked` "Access to this turf was removed. Email
  <contact email>."; `not_found` "This turf isn't on TapTurf any more."; `bad_phone` "Enter the 10-digit mobile
  number, like 98765 43210."; `not_listed` "That number isn't on this listing."; `bad_code` "We couldn't confirm that
  code. Send a new one and try again."; `wait` "A code was asked for this number a moment ago. Wait a minute and try
  again."; `number_busy` (falls to the manual step); `needs_check` "We need to check this one by hand. Send your claim
  and we'll confirm it, usually within a day."; too many checks: "Too many tries for now. Wait an hour, or send your
  claim for a check." Network after a good code: "Couldn't reach TapTurf. Your code still counts for a few minutes, so
  tap Verify and open again."
- **Who can use it**: the page is public; everything past the pitch needs a sign-in (phone OTP or Google). Claims are
  made as the signed-in TapTurf account, never a typed name. The database decides who the caller is from the token.
- **API routes**: `POST /api/my/revalidate` (see the turf page feature) after a claim opens a turf. Everything else is
  the functions `owner_home`, `owner_claim_info`, `owner_claim`, `owner_phone_listed`, `owner_phone_code_failed`,
  `owner_claim_verified` above.
- **Kept on the device**: nothing. The code proof is kept in memory for 9 minutes (`PROOF_MS`) so a retry needs no new
  SMS. The proof is a Firebase ID token from a separate in-memory Firebase instance named `claim-verify`
  (`lib/firebase/proof.ts`), so the person's own sign-in is never changed.
- **Notes for the app**: deep links `/my`, `/my?list=1`, `/my?claim=<uuid>`, `/my?claim=<uuid>&owner=1`,
  `/my?tab=page#edit` (passed on to the one turf). Limits: resend wait 120 s (`RESEND_S`) or the server's `retry_in`;
  5 waiting claims per sign-in; 5 code sends per number a day (database). A claim opened by a code to someone else's
  number cannot change the turf's numbers for 14 days (`held`). The reCAPTCHA container the web needs for Firebase
  phone auth has no meaning in a native build. The app's current build has no owner tools at all (CLAUDE.md line 169),
  so all of myTapturf is a gap to close.

### Claim roles, and the approve / reject notice

- **What it does**: A claimant says whether they are the Owner, a Manager or Staff. Every active claim, whatever its
  role, may mark Free slots (the admin banner says "Only its owner, managers and staff can change them"). Booking
  requests (the list, the switch, Confirm, Decline, the player's name and number) are for owners and managers only:
  `private.booking_guard` is `slots_guard` with staff left out, and booking emails and notices skip staff. When the
  site owner approves or rejects a waiting claim, the claimant gets one in-app notification, never an email or SMS.
- **Screens and tabs**: role chips in the claim form; the notice shows in the Me tab's Alerts (and as a push where on).
- **States and empty states**: approved: title "Your turf is on myTapturf now", message "TapTurf confirmed that you
  run <turf>. Open myTapturf to keep its prices, hours and numbers right, and see who finds it."; link `/my/turf/<id>`
  "Open myTapturf". Rejected: title "We couldn't confirm your claim", message "TapTurf could not confirm that you run
  <turf>." plus the admin's own optional line (200 characters, `KIND_LINE_MAX`) plus "Want to play there? <booking
  line>" only where the turf's page has a number and is not a members' club; link `/turf/<slug>` "Open the turf's
  page". Revoke and restore tell nobody.
- **Who can use it**: claimants; the decision is the site owner's.
- **API routes**: `POST /api/admin/owner-claims` (admin section below) writes the notice through
  `admin_answer_owner_claim`.
- **Kept on the device**: nothing.
- **Notes for the app**: notification types `owner_claim_approved`, `owner_claim_rejected`; metadata `{ turfId, slug }`;
  link rules in `lib/my/claimNotice.ts` `notificationLink`. Whether staff may edit the listing, photos and ground
  sizes: `owner_update_turf` and the photo functions use the general manage check, staff is not excluded there
  (not confirmed in code beyond the slots and booking guards).

### A turf on myTapturf: the three tabs (`/my/turf/[id]`)

- **What it does**: One turf's owner page with three tabs that are part of the URL: Slots (default, no `?tab`), Your
  page (`?tab=page`) and Analytics (`?tab=analytics`). A link to a section opens the tab that section is on and
  scrolls there. All three tabs stay mounted once loaded, so unsaved edits survive a tab switch.
- **Screens and tabs**: top line "← myTapturf" (to `/my?list=1`) and "Public page" (new tab); the turf's name; the
  three tab pills. Known anchors (`ANCHOR_TABS` in `lib/my/turfTabs.ts`): `#slots`, `#requests` (Slots); `#edit`,
  `#hours`, `#numbers`, `#photos`, `#ground-size`, `#player-reports` (Your page). Tab moves use `history.pushState`,
  no reload.
- **States and empty states**: "Loading…"; signed out: "Sign in to open this turf on myTapturf." (link keeps the tab
  and anchor in `next`); failed: "Couldn't load this turf. Check your connection and try again."; "Loading your
  turf…"; `owner_dashboard` error: "This turf isn't on your account" with "Claim it from myTapturf, or wait for us to
  confirm a claim you sent."
- **Who can use it**: signed in, with an active claim on the turf, or the site owner (who opens every turf).
- **API routes**:
  - `POST /api/my/revalidate` body `{ turfId, token }` (token: the Firebase ID token for a phone sign-in, null for
    Google, whose session cookie rides along). Rebuilds the public turf page after an edit. 400 `{ error: "turfId is
    required" }`, 403 `{ error: "not allowed" }` (database `owner_can_manage` said no), 200 `{ ok: true }`.
  - Reads: `owner_dashboard` (again whenever the period changes), `owner_slots` once, `owner_slot_asks` per period.
- **Kept on the device**: nothing.
- **Notes for the app**: deep-link shapes `/my/turf/<id>`, `/my/turf/<id>?tab=page#hours`, `/my/turf/<id>#requests`
  (where owner booking notifications land). The app has no web page cache to purge, but it must still call
  `/api/my/revalidate` after edits so the website's turf page refreshes at once.

### Slots tab: the Free slots editor

- **What it does**: The owner taps each hour of the turf's opening hours Free or Booked. One tap flips an hour and
  saves at once; there is no Save button. "All correct" changes nothing but the time players see. Players see the free
  hours on the turf's page only for 24 hours after the owner's last tap or All correct (`FRESH_HOURS`), never past
  hours, and only while the page has a number to call or WhatsApp. All slot maths is in India time (UTC+5:30).
- **Screens and tabs**: status line with a coloured dot and the button; day chips ("Fri night" when last night's
  after-midnight hours are still to come, "Today", "Tomorrow", then weekday names: 7 days shown, marks allowed 8 days
  ahead); the day heading ("Today, Thu 5 Nov · Open 6 AM to 2 AM"); a grid of hour buttons (3, 4 or 6 columns), each
  with the time and the word Free or Booked; "After midnight" divider; "Mark whole day booked" / "Mark whole day
  free" with "Whole day marked booked. Undo" for 8 s; footnote "Players see free slots for 24 hours after your last
  tap or All correct. Changes reach your page within 2 minutes. Hours wrong? Change your hours" (to `#hours`); with 2
  or more grounds: "You have N grounds: mark an hour booked only when all of them are taken."; the reminder-email line
  (below); a floating note "Saving…", "Saved", "Not saved. Tap again." A turf with no usable hours shows a one-time
  picker first: "First, when are you open?" Opens, Closes, "Open 24 hours", "Save hours" (saved through
  `owner_update_turf`, so the public page's hours match).
- **States and empty states**: status kinds from `ownerStatus`: `never` "Players don't see this yet. Mark what's
  booked; players will see the rest as free." with button "Show free hours to players"; `live` "Players see this ·
  updated 2 h ago"; `ending` (4 hours or less left) "Players see this for 3 more h · updated ..."; `hidden` "Hidden
  from players · last updated 3 Nov, 9:15 PM"; `no_number` "Players see your free slots once your page has a number
  to call or WhatsApp." with "Add your number" (to `#numbers`). Day with no hours: "Closed on Monday.", "No more
  hours today.", "No opening hours for Monday. Change your hours". Load failure: "Couldn't load your free slots." /
  "Try again". Save errors: "Not saved. Check your connection and tap again."; "Couldn't save. Sign in again."
  (`forbidden`); "Couldn't save: this turf isn't claimed any more."; "Couldn't update. Check your connection and try
  again." Nothing to mark (`SlotsOff`): "Only someone who runs this turf can mark its free slots: players see them as
  the owner's." / "This turf isn't claimed any more, so there are no free slots to mark." / "Free slots aren't
  switched on yet." with "Edit Your page".
- **Who can use it**: only an account with an active claim on a claimed, active turf (any role). The site owner's
  admin shortcut is refused on purpose (`forbidden`), and gets the read-only view below.
- **API routes**: none. `owner_slots`, `owner_set_slots`, `owner_confirm_slots`, `owner_update_turf` (hours picker).
  The public side is another section's `GET /api/availability/<id>`.
- **Kept on the device**: nothing. Unsaved taps live in an in-memory queue (`lib/availability/queue.ts`); a failed
  save puts every unsaved tap back.
- **Notes for the app**: constants in `lib/availability/slots.ts`: `SLOT_MINUTES` 60, `FRESH_HOURS` 24,
  `FRESH_WARN_HOURS` 4, `DAYS_SHOWN` 7, `AHEAD_DAYS` 8, `MAX_CHANGES` 100 per save, `MAX_MARKS` 384 per turf,
  `UNDO_MS` 8000. Slot key format: `YYYY-MM-DDTHH:MM` in India time; an after-midnight hour carries the next calendar
  date but belongs to the business day before. Use the server's `now` from each answer to correct the device clock.
  The editor re-reads when the screen comes back after 60 s away and when the turf's hours change. Reuse `slotDays`,
  `wholeDay`, `ownerStatus`, `parseOwner` as they are pure.

### Slots tab: booking requests (the switch and the list)

- **What it does**: Off per turf until its owner turns on "Take booking requests on TapTurf". With it on, and with
  fresh free hours and a number on the page, a signed-in player with a verified number may ask for 1 to 3 consecutive
  free hours. The owner sees who asked and their number, and taps Confirm or Decline. Confirm marks those hours Booked
  and declines other waiting requests for them; a waiting request expires at its start time. Nothing is paid online.
- **Screens and tabs**: at the top of the Slots tab: heading "Booking requests · N"; each waiting card shows the time
  ("Sun 8 Nov, 7 PM to 9 PM"), the player's name, number, a "Call" button (`tel:`), the note, "Sent 12 min ago",
  and "Confirm" / "Decline". Decline opens "Decline this request?" with "Reason (optional)" and "Decline request" /
  "Keep". Under it "Confirmed, coming up" with "Cancel booking" ("Cancel this booking? <name> will be told, and the
  hours go back to Free."). Below the list, the switch card: "Take booking requests on TapTurf", help "Players can
  ask for a free hour on your page. You confirm or decline here. They pay at the turf."
- **States and empty states**: the list is hidden when there is nothing waiting or confirmed. Flash lines (8 s):
  "Confirmed. Those hours are marked Booked. 1 other request for them was declined."; "Declined. The player is
  told."; "Cancelled. The player is told, and the hours are Free again." Errors: `taken` "Couldn't confirm: some of
  these hours are marked Booked now. Tap them Free below first, or decline."; `answered` "This request was answered
  already."; `started` "This has started, so it can't be cancelled."; `forbidden` "Couldn't save. Sign in again.";
  network "Not saved. Check your connection and try again." Switch notes: "On. Players see the request button within
  2 minutes."; "Players can't send requests until your free hours show on your page. Tap <button> below."; "Players
  can't send requests while your free hours are hidden. Tap All correct below to show them."; "Couldn't change this.
  Check your connection and try again." The switch card shows only where the page has a number.
- **Who can use it**: the turf's owners and managers (never staff, never the site owner's shortcut).
- **API routes**: none. `owner_booking_requests`, `owner_set_booking_requests`, `owner_answer_booking_request`.
- **Kept on the device**: nothing.
- **Notes for the app**: the list is re-read on open and when the screen returns after 60 s. After a confirm or a
  cancel, re-read `owner_slots`. Reason length `REASON_MAX` in `lib/booking/requests.ts`. Notification types to the
  owner: `booking_request`, `booking_cancelled_by_player`, linking to `/my/turf/<id>#requests`. Depends on
  `20261106_booking_requests.sql`; before it the list and switch do not show.

### Slots tab: the site owner's read-only view

- **What it does**: The site owner opens any turf, but may not mark its slots. Where `owner_slots` answers
  `forbidden`, the tab shows the turf's slots as its owner sees them, with nothing to tap, and its booking requests by
  time alone.
- **Screens and tabs**: banner "Admin view: you see <turf>'s slots as its owner does. Only its owner, managers and
  staff can change them."; the status line; day chips; each hour Free or Booked as plain text; a "Booking requests"
  card: On or Off, whether players can send now, "2 waiting · 1 confirmed", each as "Sat 8 Nov, 7 PM to 9 PM ·
  waiting".
- **States and empty states**: "Players don't see these: the turf's page has no number to call or WhatsApp yet.";
  "Players don't see this yet: the owner hasn't shown the free hours."; "No waiting or confirmed requests."; "This
  turf has no opening hours yet, so there are no hours to show. Its owner picks them the first time they open Slots.";
  "Player names and numbers show only to the turf's owner and managers."
- **Who can use it**: the site owner only; `admin_turf_slots` checks the caller itself and returns no name, number,
  note or id.
- **API routes**: none; `admin_turf_slots`.
- **Kept on the device**: nothing.
- **Notes for the app**: words and parsing in `lib/my/adminSlots.ts`. Only needed if the app gives the site owner a
  way into other people's turfs.

### Your page tab: listing edits, numbers, hours and roof

- **What it does**: The owner edits what the public turf page shows: six hourly prices (weekday and weekend, morning,
  afternoon, evening), opening hours, closed days, facilities, the roof, formats, number of grounds, surface,
  description, and the numbers the Call and WhatsApp buttons use. Only changed fields are sent. Saved changes show on
  the public page "within a minute".
- **Screens and tabs**: notes at the top (username, photos nudge, ground size nudge); "Your listing" with a percent
  complete bar and a checklist (Hourly prices; Prices confirmed by you; Opening hours; Facilities (4 or more
  answered); Formats; A short description (80 characters or more); WhatsApp number; At least 3 photos; Ground size);
  "Edit your listing" with groups: "Prices per hour" (digits, up to 6), "Opening hours" (`#hours`: "Open 24 hours"
  or Opens and Closes time fields, "Closed on (optional)" 60 characters), "Facilities" ("Roof over the ground":
  Covered / Partly covered / Open air / Not sure; then Yes / No / Not sure for Floodlights, Parking, Washroom,
  Changing room, Drinking water, Cafe or snacks, Equipment provided), "About the ground" (format chips: 5 to 11
  a-side, box cricket, cricket nets, pickleball, badminton; Number of grounds; Surface; Description up to 1500
  characters), "Your numbers" (`#numbers`: "Call number", a mobile or a landline with its STD code, and "WhatsApp
  number", a 10-digit mobile; "Leave blank to use your call number, if it's a mobile."). A sticky bar appears while
  there are unsaved changes: "3 unsaved changes", "Undo", "Save". At the bottom, "Recent changes" lists the last
  edits with their time and fields.
- **States and empty states**: "Saved. Live within a minute."; "Couldn't save. Check your connection and try again.";
  `bad_value` "Check the call number: use a 10-digit mobile, or a landline with its STD code." / "Check the WhatsApp
  number: it needs to be a 10-digit mobile."; `held` "You can change your numbers two weeks after you got in. Undo the
  number change to save the rest. If it's urgent, email <contact email>." (button "Undo number change"), and the same
  for a phone number newly typed into the description, surface or closed days; `no_number` "Keep at least one number,
  so players can reach you."; other "Couldn't save. Sign in again and retry." Prices from a booking app: "Your page
  shows prices from your online booking listing. Once you save your own prices here, yours show instead."
- **Who can use it**: an active claim on the turf, or the site owner.
- **API routes**: `POST /api/my/revalidate` after each save. Functions `owner_update_turf` (patch keys: the six
  `*_price` fields, `start_time`, `end_time`, `is_24x7`, `closed_days`, the eight facility flags, `formats`,
  `number_of_grounds`, `surface_type`, `description`, `owner_phone`, `whatsapp_phone`) and `owner_set_roof`.
- **Kept on the device**: nothing.
- **Notes for the app**: number rules in `lib/my/numbers.ts` (stored as +91 and 10 digits; the Call button dials the
  first dialable of `owner_phone`, `contact_info.phone`, `landline_phone`; a save that would leave neither Call nor
  WhatsApp is refused). With the roof question present, never send `is_covered` in the patch. On a database without
  `turfs.roof` the old "Covered / indoor" Yes / No stays.

### Your page tab: photos and their automatic check

- **What it does**: Owners add photos of the ground. Each photo is shrunk on the device (1600 px long side plus a
  640 px card; re-encoding drops location data), uploaded straight to the public `turf-photos` storage bucket under
  a path the database issued, then checked by an AI judge before it goes on the page. A photo that is not the venue
  is "Kept off your page". Owners can remove their photos and pick the cover.
- **Screens and tabs**: section "Photos" (`#photos`): the page's photos in a grid, each selectable for "Make cover"
  ("Done. This is now the first photo players see.") or remove ("Remove this photo from your page?"); an add button
  with per-file progress ("Getting ready…", "Waiting…", "Didn't upload. Tap to retry", "Can't use this one"); a
  tile "Shows in a few minutes" for one still being checked; a list "Kept off your page" with the judge's note.
- **States and empty states**: "Loading your photos…"; "Couldn't load your photos. Check your connection and try
  again."; refusals from `ownerPhotoMessage` (`lib/my/photoMath.ts`): "Pick up to 10 photos at a time."; too big
  (over 30 MB); too small ("Pick the original from your camera, not a forwarded copy."); unreadable (HEIC hint);
  "You've already added this photo."; "You've added 20 photos, the most for now. Remove one to add another.";
  "You've added a lot of photos today. Try again tomorrow."; "Photo uploads are paused for a bit."; "That photo is
  hidden from your page, so it can't be the cover."
- **Who can use it**: an active claim on the turf, or the site owner.
- **API routes**:
  - `POST /api/my/photos/check` body `{ turfId, token }`. Runs the judge on that turf's photos that are due a check.
    Response `{ ok, checked, live: [ids], held: [ids], skipped?, error? }`. 400 without a turf id; 403 `{ error: "not
    allowed" }`; 503 when the judge call fails. `private, no-store`. Up to 60 s.
  - `POST /api/my/photos/sweep`: not for people. Called by the database's every-minute job with the
    `x-revalidate-secret` header; checks photos the upload's own check missed and deletes files of removed photos
    and unused upload tickets. 401 without the secret. Response `{ ok, turfs, checked, removedFiles }`.
  - `POST /api/my/revalidate` after a change that reached the page.
  - Functions `owner_photos`, `owner_photo_start`, `owner_photo_finish`, `owner_photo_remove`, `owner_photo_cover`,
    and Supabase Storage `upload` / `remove` on bucket `turf-photos` (cache-control one year, no upsert).
- **Kept on the device**: nothing.
- **Notes for the app**: limits in `lib/my/photoMath.ts` `PHOTO`: 10 a batch, 20 live per turf, 30 MB raw, shortest
  side 600 px, full 1600, card 640, WebP quality 0.8 and 0.78 (JPEG 0.82 and 0.74 where WebP cannot be made). The
  card must be smaller in bytes than the full photo. `p_hashes` is the first 16 bytes of a SHA-256 of the original
  file, as hex, for duplicate detection. An upload ticket lasts about 30 minutes; a 401/403 from storage means ask
  for tickets again, once. A photo the judge cannot reach waits and goes up unchecked after 10 minutes.

### Your page tab: ground sizes

- **What it does**: Owners give each ground's length, width and net or roof height, in feet or metres (stored in
  feet), for up to 4 grounds, each with an optional name and sport. The public page shows a Ground size card from it.
  An empty list removes the sizes.
- **Screens and tabs**: section "Ground size" (`#ground-size`): unit switch, rows of length, width, height, name
  ("Name (optional), e.g. Box 1") and sport, add and remove ground, "Save ground size", and "Preview on your page".
  A size TapTurf's own research found is offered to check, never saved for the owner unasked.
- **States and empty states**: not ready: "Coming soon: tell players how long, wide and high your ground is.";
  "No grounds. Save to take the sizes off ..."; "That's 20 saves today. Try again tomorrow."; "Only the turf's owners
  can change its size."; "Ground sizes aren't on yet. Try again soon."; "Sign in again to save."; "Couldn't save.
  Check your connection and try again."; "Up to 4 grounds."
- **Who can use it**: signed in, and the database must say the account runs the turf.
- **API routes** (the one owner feature that uses a server route, with `Authorization: Bearer <sign-in token>`):
  - `GET /api/my/ground-sizes?turf=<uuid>` → `{ ready: false }` before the migration, else `{ ready: true, sizes:
    { unit, grounds[] } | null, legacy: Ground | null, saves_left }`. 403 `{ error: "not_allowed", reason:
    "not_owner" }`, 404 `{ error: "bad", reason: "gone" }`. Limit 30 reads a minute per network (12 a minute for
    the POST).
  - `POST /api/my/ground-sizes` body `{ turf_id, unit: "ft" | "m", grounds: [{ name?, sport?, length, width,
    height? }] }` → `{ r: "ok", changed, sizes, saves_left }`. 400 `{ error: "bad", problem: { ground, field, why } }`;
    403 not_owner; 404 gone; 429 `{ error: "limit", reason: "limit" }` (20 saves a day); 503 `{ error:
    "unavailable", reason: "not_ready" }`. Rebuilds the turf's page when something changed.
- **Kept on the device**: nothing.
- **Notes for the app**: `MAX_GROUNDS` 4, `NAME_MAX` 30, `SAVES_PER_DAY` 20 in `lib/turfSize/sizes.ts`; body at most
  4 kB. Depends on `20261102_turf_dimensions.sql`.

### Your page tab: player reports and asking for a removal

- **What it does**: Shows what TapTurf players said about the turf in the last 90 days: how many reports, the
  average, "would play again" counts, what to fix first, what players love, private notes, and the latest reports.
  Owners cannot hide or edit a report; they may ask TapTurf to remove one that breaks the rules.
- **Screens and tabs**: section "Player reports" (`#player-reports`): the pulse line, "fix first" list, aspects,
  "What players love", private notes, "Latest reports". Under a report: "Ask TapTurf to remove" (or "Ask again" after
  a Keep), with "Why should TapTurf remove it?" (They never played here; Abusive or hateful; Shares personal details;
  About a different turf; Something else) and one optional line (300 characters).
- **States and empty states**: "No TapTurf reports in the last 90 days yet."; "Nothing flagged in the last 90 days.";
  "No parts rated yet."; "No private notes yet. Players can leave you one when they rate your turf."; "You can't hide
  or edit players' reports. If one breaks the rules (they never played here, abuse, personal details), ask TapTurf to
  remove it. TapTurf never removes one for being negative."
- **Who can use it**: an active claim on the turf (the data comes inside `owner_dashboard.reviews`).
- **API routes**: none; `owner_review_removals`, `owner_review_removal_ask`. The site owner decides in the admin.
- **Kept on the device**: nothing.
- **Notes for the app**: reasons and limits in `lib/reviews/removal.ts`. Unnamed private notes arrive in batches of 3
  or more players, so a single note cannot be traced.

### "Managed by @username" on a turf's page

- **What it does**: A claimed turf's public page shows the Claimed badge and "Managed by @name" for each manager who
  has a username and has "Let others find and tag me" on. myTapturf tells the owner whether their name shows, or how
  to make it show. The owner's number and email never show.
- **Screens and tabs**: on `/my` under Your turfs and at the top of Your page: either "Players see "Managed by @asha"
  with the Claimed badge on your page. See it" (link to `<turf page>#managed-by`), or a card "Pick a username so
  players see who runs <turf>" (button "Pick a username" to Profile's `#username`), or "Your username is hidden, so
  players don't see who runs <turf>" ("Open Profile").
- **States and empty states**: nothing is shown when signed out, before hydration, or to the site owner whose name
  is not on the line.
- **Who can use it**: public read of `turf_managers`; the note is for the signed-in owner.
- **API routes**: none; public function `turf_managers(p_turf_id)`, shaped by `lib/turfPage/managers.ts`
  (`MANAGERS_SHOWN` 3, then "and N more").
- **Kept on the device**: nothing.
- **Notes for the app**: show the same line on the app's turf screen from the same function.

### Analytics tab

- **What it does**: Shows how players find the turf over the last 7, 30 or 90 days against the same number of days
  before: page views, Call taps, WhatsApp taps, times shown in Ask TapTurf answers, day-by-day charts, how often
  players used "Ask for a slot" and for which start hours, games hosted there, and the Google rating.
- **Screens and tabs**: period pills "7 days / 30 days / 90 days"; four stat tiles (Page views, Calls, WhatsApp taps,
  Shown in Ask TapTurf) each with a percent change or "Same as before"; note "Calls and WhatsApp are taps on your
  buttons on TapTurf. Compared with the N days before."; "Slots players asked for" (count tile and up to 5 "Most
  asked start times" bars), shown only from one ask; two daily charts (Page views; Calls and WhatsApp taps); "Games
  hosted here" with "N coming up"; "Rating on Google" with "N reviews, M on TapTurf".
- **States and empty states**: rating "None" when there is none; the slot asks block is absent before
  `20261118_slot_asks.sql`, on a refusal or a failed read.
- **Who can use it**: an active claim on the turf, or the site owner.
- **API routes**: none; `owner_dashboard(p_turf_id, p_days)` and `owner_slot_asks(p_turf_id, p_days)`.
- **Kept on the device**: nothing.
- **Notes for the app**: counts are of taps and page opens, never people or bookings; keep those words
  (`OWNER_ASKS_COPY` in `lib/my/slotAsks.ts`).

### Emails to owners: slot-update reminders and booking-request emails

- **What it does**: Two kinds of email reach people who run a turf, each with its own switch.
  1. Reminders to update free slots: one per account (not per turf), at 9:00 AM India time, at most one every 2 India
     calendar days, for an account whose active claim is at least 48 hours old on a listed, claimed turf whose page
     has a number, listing each turf whose slots were last updated 48 hours ago or more, or never (5 by name, then
     how many more). After 5 in a row with no update none is sent until a turf is next updated; the 5th says it is
     the last. An owner who updates within 48 hours gets nothing.
  2. Booking-request emails: to every active owner or manager of the turf (never staff) when a player sends a
     request (due 2 minutes later, so one answered at once sends nothing) and when a player cancels a request the
     turf had confirmed (at once). They never carry the player's name, number or note.
  Both go only to an address Google confirmed, under the shared cap of 6 emails a day, through the same outbox and
  the admin's mode switch. A player is never emailed about a booking request; a claim decision is never emailed.
- **Screens and tabs**: under the Free slots editor one quiet line (`SlotReminderLine`): "Email reminders are on: we
  email you when your free slots are 2 days old, 5 times in a row at most. Turn off" or "Email reminders to update
  your free slots are off. Turn on". On the Me tab's Emails block: "Reminders to update your free slots" and
  "Booking requests at your turf" switches (shown only to accounts that run a turf). Every email has a "Turn off these
  emails" link to `/email/off?t=<token>`: a small page with no script that names what it turns off and has one "Turn
  off" button.
- **States and empty states**: the line shows only when the account has a confirmed, non-bounced address and
  `slots` is not null. Switch failure: "Couldn't save that. Check your connection and try again." `/email/off`: a bad
  token shows a "link doesn't work" page; a missing key or database shows "try later"; done shows a confirmation.
- **Who can use it**: accounts with an active claim. `/email/off` needs no sign-in: the token is signed by the
  server (`lib/email/token.ts`) and names the account and the group (`slots`, `bookings` or the general groups).
- **API routes**:
  - `GET /email/off?t=<token>`: HTML, changes nothing. `POST /email/off?t=<token>`: turns that kind off; also accepts
    a mail app's one-click unsubscribe (form body `List-Unsubscribe=One-Click`), answering plain text "Unsubscribed."
    429 "Too many tries. Wait a minute." 400 "This link doesn't work." 503 "Try again later."
  - The switches use another section's `GET` / `PATCH /api/account/emails` (`EmailPrefsResponse.slots` and
    `.bookings` are null for accounts that run no turf; PATCH body `{ slots: boolean }` or `{ bookings: boolean }`).
- **Kept on the device**: nothing.
- **Notes for the app**: constants in `lib/email/slotReminder.ts` (`EVERY_DAYS` 2, `STALE_HOURS` 48, `MAX_IN_A_ROW`
  5, `SEND_HOUR_IST` 9, `TURFS_MAX` 5, `LATE_HOURS` 12) and `lib/email/bookingEmail.ts` (`NEW_DELAY_MIN` 2,
  `LATE_HOURS` 12). Email buttons link to `/my/turf/<id>`; the app should claim that path as a deep link. Sending is
  server-side only (the database's jobs and `/api/email/dispatch`); the app only needs the two switches. Depends on
  `20261129_slot_reminders.sql` and `20261226_booking_emails.sql`. Not done on the web: a Turn off line under the
  requests list, an email before a waiting request ends.

### The owner's report link (`/report/[token]`)

- **What it does**: A no-sign-in page with one turf's counts for the last 30 days against the 30 before: times the
  page was opened, Call taps, WhatsApp taps, times shown in Ask TapTurf answers, taps day by day, slot asks, and
  (from 3 answers) what players said after tapping. It ends with "Claim your page" or, on a claimed turf, a pointer
  to myTapturf. The site owner's team sends the link to owners on WhatsApp from the admin's Owner outreach.
- **Screens and tabs**: `/report/<66 hex characters>`: a route that returns a whole small HTML page with no script
  (CSP `default-src 'none'`). Label "Free report for the turf's owner or manager"; stat tiles; "Call and WhatsApp
  taps, day by day"; "Slots players asked for"; "What players told us"; a "Claim your page" button that also says it is free (to
  `/my?claim=<id>&owner=1`) or "This page is already claimed"; "See your page on TapTurf"; footer "This report is
  counts from TapTurf's own pages only. It has no player's name or number."
- **States and empty states**: a token we did not sign: 404 "This link doesn't work" ("It may have been cut short
  when it was copied."); database down: 503 "Couldn't load the report just now" with `Retry-After: 60`.
- **Who can use it**: anyone holding the link. The token is a version byte and the turf's id, signed with a key
  derived from the server's `ACCOUNT_KEY` (`lib/report/token.ts`); it never expires.
- **API routes**: `GET /report/<token>`: HTML; `Cache-Control: private, no-store`, `X-Robots-Tag: noindex,
  nofollow`, `Referrer-Policy: no-referrer`. Reads `owner_report`, `owner_report_said`, `owner_report_asks` with the
  server key.
- **Kept on the device**: nothing.
- **Notes for the app**: the link must keep opening in a browser, not in the app (its reader is usually not signed
  in). Words: a tap is counted, never "called you" or a booking ("For bookings, players contact you directly.").

### Admin: who the site owner is and how the server decides

- **What it does**: `/admin` and everything under `/api/admin` are for one person, the site owner. The server
  accepts either of two proofs (`lib/admin/auth.ts`): a Supabase Google session whose email is in `ADMIN_EMAILS` and
  whose providers include Google, or a Firebase ID token in the cookie `tt_fid` whose verified phone number (exactly
  +91 and 10 digits) is in `ADMIN_PHONES` (both lists in `lib/admin/owner.ts`). Every admin database function checks
  the caller again (`public._is_site_owner`, `_is_admin_key`), so the route check is not the only gate.
- **Screens and tabs**: a non-owner sees `AdminGate`: "Checking access…", then "Page not found" / "This page doesn't
  exist, or you need to sign in with the owner account." with "Sign in" to `/login?next=/admin`. When the server saw
  a Google session that Supabase says is over, the dead session is cleared and the person goes to the login page.
- **States and empty states**: admin pages are `noindex`, never cached; each section loads on its own, and a failed
  read shows "-" with a retry in that section only.
- **Who can use it**: the site owner.
- **API routes**: every `/api/admin/*` route answers 403 (`{ error: "not allowed" }` or `{ ok: false, error:
  "forbidden" }`) to anyone else. Most answer 200 `{ ok: false, error: "not_set_up" }` before their database file is
  applied.
- **Kept on the device**: cookie `tt_fid` (the phone owner's Firebase ID token, 1 hour, `SameSite=Lax`), written by
  `AdminGate` only on `/admin`.
- **Notes for the app**: the app would send the token as the routes expect: they read the Supabase session cookie
  and the `tt_fid` cookie, not an Authorization header. A native admin would need to set that cookie on its requests
  or the routes would need a header path (a known gap). The admin's browser reads go through a gate of 2 at a time
  (`lib/admin/adminFetch.ts`).

### Admin home (`/admin`): the folds, in order

- **What it does**: One long page, laid out for a phone first. At the top "At a glance" (sign-ups today, this week,
  this month; turfs claimed; what is waiting; traffic; the map). Then every section folded to one summary row; the
  ones waiting for the owner open by themselves. Buttons "Refresh" and "Back to site".
- **Screens and tabs**: sections in order, with their anchor ids: Traffic (`#traffic`: TapTurf's own count of visits
  and page views, what people open, where they come from); People, contacts and bookings; Auctions; Users and what
  they did (`#signups`, open; a chart and the list of people, `?person=` and `?people=` in the URL); myTapturf
  owners (`#owner-claims`); Turfs sent in (`#turfs-sent-in`); Corporate requests (`#corporate-requests`); App
  waitlist (`#app-waitlist`); Ready to play; Owner outreach (`#owner-outreach`); Did you get a slot?
  (`#slot-answers`); Accounts being deleted (`#account-closures`); Owner photos (`#owner-photos`); Reported reviews
  (`#review-reports`); Emails (`#emails`); Sign-ups, ticks, Ask and suggestions; Reviews & notifications (with
  owners' removal requests); What couldn't be added; Turf contacts; People, games and turfs; Sign-ins; Tools;
  Tournaments; Map; AI tools (`#ai-tools`); Games created; Activity; Bookings & revenue; Games; Breakdowns; Top
  hosts. Footer: "Owner-only view. Not indexed. Not linked from anywhere."
- **States and empty states**: per section "Couldn't load" with a retry; folds read in the browser say "Open to load
  the numbers." until opened.
- **Who can use it**: the site owner.
- **API routes**: the server-rendered sections read the database directly (no `/api` route). The folds below use the
  routes listed with each.
- **Kept on the device**: `tt_fid` cookie only.
- **Notes for the app**: the admin is a web tool; matching it in the app is optional. If matched, keep one feature
  per fold as below.

### Admin: People, contacts and bookings; Auctions

- **What it does**: Growth numbers: unique turf contacts, repeat users, the bookings TapTurf can see and an estimate
  of their value at each turf's listed price, for the last 7 days, 30 days and all time (counts, turfs and rupee
  totals only). Auctions: how many were started, where they stand, their players, bids and page views, and the newest
  auctions one by one; plus "More auctions for an account", which sets one organiser's monthly limit above the usual
  2.
- **Screens and tabs**: two folds on `/admin`; "Days counted" pills; the auctions fold has a lookup box (an
  auction's code or a username) and "Set this organiser's limit" (a number a month, an until date, a note).
- **States and empty states**: "Open to load the numbers."; "Couldn't load the numbers. Check your connection.";
  not set up.
- **Who can use it**: the site owner.
- **API routes**:

| Route | What | Request | Response |
|---|---|---|---|
| `GET /api/admin/growth` | growth numbers | none | `{ ok: true, ... }` per `lib/admin/growth.ts`, or `{ ok: false, error }` |
| `GET /api/admin/auctions` | auction numbers | none | `{ ok: true, ... }` per `lib/admin/auctions.ts` |
| `GET /api/admin/auctions/allowance?who=<code or username>` | how many auctions that account started this month and how many it may | query | per `lib/admin/auctionAllowance.ts` |
| `POST /api/admin/auctions/allowance` | set its own number a month | `{ who, monthly (null: the usual 2), until, note }` | the same read |

- **Kept on the device**: nothing.
- **Notes for the app**: depends on `20261130_growth_numbers.sql`, `20261221_admin_auctions.sql`,
  `20261231_auction_monthly.sql`.

### Admin: myTapturf owners (the claims queue)

- **What it does**: Lists claims, waiting ones first, then everyone with access. Each shows the account it came
  from, the role, the note, the "Number they gave", number changes on the turf, and for a waiting claim one line when
  it "Looks like a player". The site owner approves, rejects (with a preview of what the claimant will read and room
  for one kind line), revokes an active claim, restores a revoked one, or closes it without blocking the number.
- **Screens and tabs**: fold "myTapturf owners": cards with "Approve", "Reject and tell them", "Revoke", "Restore",
  "Close, don't block"; "They'll get this in their TapTurf alerts". Also `/admin/claimed` (the Claimed turfs view).
- **States and empty states**: "Couldn't load claims"; "Couldn't save that. Reload admin and try again.";
  "Approved. They were told on TapTurf."; "Rejected. They were told on TapTurf."
- **Who can use it**: the site owner.
- **API routes**:
  - `GET /api/admin/owner-claims` → `{ claims: [...] }` (rows from `admin_owner_claims`, each waiting one with its
    player signals and `page: { has_number, members_only }`). `private, no-store`.
  - `POST /api/admin/owner-claims` body `{ turfId, userKey, status: "active" | "rejected" | "revoked", message? }`.
    Builds the notice (`claimDecisionNotice`), calls `admin_answer_owner_claim`, rebuilds the turf's page. 400 when a
    field is missing; 500 with the database's message.
- **Kept on the device**: nothing.
- **Notes for the app**: none beyond the notice types above.

### Admin: Owner photos; Reported reviews; owners' removal requests

- **What it does**: Owner photos: the latest photos owners added, with the check's verdict ("Being checked", "Kept
  off by check", "Kept off: claim taken away", "Went up unchecked", "Live (you put it back)"); the owner can put a
  held photo back, remove one, or run the check now. Reported reviews: players' reports of a review; Hide takes the
  review and its photos off the page, Keep leaves it; either closes every open report of it; the author is never told
  who reported. Removal requests: owners' asks to remove a player's report; Remove hides it, Keep leaves it.
- **Screens and tabs**: folds "Owner photos" and "Reported reviews"; removal requests sit in "Reviews &
  notifications".
- **States and empty states**: "No owner photos yet. Owners add them on their turf page in myTapturf."; "No reported
  reviews. Players can report one from the turf page."; "No requests. Owners can ask from myTapturf when a report
  breaks the rules."; "The check isn't available right now (the AI judge is down or not set up). Try again later."
- **Who can use it**: the site owner.
- **API routes**:

| Route | Request | Response and errors |
|---|---|---|
| `GET /api/admin/owner-photos` | none | `{ photos: [...] }` (`AdminOwnerPhoto` in `lib/my/photoTypes.ts`); 500 `not_set_up` |
| `POST /api/admin/owner-photos` | `{ action: "restore" \| "remove" \| "check", id?, turfId }` | check: the judge's result (503 when down); restore: `admin_owner_photo_restore`'s answer; remove: `{ ok, error? }`. 400 when fields are missing. Up to 60 s. |
| `GET /api/admin/review-flags` | none | the database's list, open first |
| `POST /api/admin/review-flags` | `{ id, decision: "hide" \| "keep" }` | `{ ok: true, status, already }`; 400, 403, 404 `not_found` |
| `GET /api/admin/review-removals` | none | the list, open first |
| `POST /api/admin/review-removals` | `{ id, decision: "remove" \| "keep" }` | `{ ok: true, status, already }`; 400, 403, 404 |

- **Kept on the device**: nothing.
- **Notes for the app**: a hide or a remove rebuilds the turf's page at once on the web.

### Admin: Emails card

- **What it does**: Sets who gets TapTurf's emails with no deploy: Off, "Test: only me" (only the site owner's own
  accounts; everyone else's are skipped, never sent later) or "On for everyone". Shows counts for the last 24 hours
  and 7 days (sent, queued, failed, expired, skipped by reason) with no address or name, and "Send me one of each":
  every email template with a "[Test] " subject to the site owner's own Google-confirmed address, whatever the mode,
  at most once in 10 minutes.
- **Screens and tabs**: fold "Emails": three mode choices with their one-line meaning, the counts, the last test, the
  test button.
- **States and empty states**: "Couldn't load the emails."; "Not changed. Check your connection."; "Only the site
  owner can see this."; says plainly when this deployment cannot send (no key, not production, no account key).
- **Who can use it**: the site owner.
- **API routes**: `GET /api/admin/emails` → the status (`EmailAdminAnswer`, `lib/email/mode.ts`); `POST
  /api/admin/emails` body exactly `{ mode: "off" | "owner_only" | "on" }` → the same (400 `bad` otherwise); `POST
  /api/admin/emails/test` body `{ send: true }` → `EmailTestAnswer` (`{ ok: false, reason, seconds? }` on a problem;
  up to 60 s).
- **Kept on the device**: nothing.
- **Notes for the app**: the mode is checked as each email comes due, so it also gates the owner emails above.

### Admin: Owner outreach

- **What it does**: Lists one city's active turfs (Hyderabad first; last 30 or 90 days), most Call and WhatsApp taps
  first, then page views, 50 at a time. Each row has the turf's claim state, the numbers its own page uses, Call,
  WhatsApp with a prefilled message (always the last 30 days' numbers), "Copy report link", what players said, slot
  asks, and a note so nobody is contacted twice.
- **Screens and tabs**: fold "Owner outreach": city pills, "Days counted", "Your name, for the notes", rows with the
  status (Not contacted, Contacted, Interested, Not interested, Wrong number), "Note (optional)" up to 200
  characters.
- **States and empty states**: "Open to load the turfs."; "No active turfs here."; "No number on its page"; "Nobody
  has noted this turf yet."; "Not saved: the note is too long."; "Only the site owner can see this."
- **Who can use it**: the site owner.
- **API routes**: `GET /api/admin/outreach?city=<slug>&days=30|90` → `{ ok: true, list: { city, days, since, today,
  cities: [{ id, label, n }], turfs: OutreachRow[] } }` (each row carries its `/report/<token>` link);
  `POST /api/admin/outreach` body `{ turf, status, note?, by? }` (JSON, 2 kB at most) → `{ ok: true, saved: {
  status, note, by, at } }`; 400 `bad`, 404 `not_found`, 403, 503 `not_set_up` / `unavailable`.
- **Kept on the device**: localStorage `tapturf_admin_outreach_by` = the team member's typed name for the notes.
- **Notes for the app**: the WhatsApp message is built by `lib/report/message.ts` `outreachMessage`; `NOTE_MAX` 200,
  `BY_MAX` 40, `PAGE_SIZE` 50 in `lib/admin/outreach.ts`.

### Admin: "Did you get a slot?" totals

- **What it does**: After a Call or WhatsApp tap, a player who returns is asked once whether they got a slot. This
  fold shows the answers for every turf, for 7 days, 30 days and all time: the totals, how they reached the turf, the
  hours players got, turfs with a wrong number, turfs with most answers, and "Every answer" one by one. Nothing says
  who answered.
- **Screens and tabs**: fold "Did you get a slot?" with "Days counted" pills and an "Every answer" list.
- **States and empty states**: "Open to load the answers."; "No answers yet."; "Nobody named an hour yet."; "Nobody
  reported a wrong number."; "Totals aren't available yet."
- **Who can use it**: the site owner.
- **API routes**: `GET /api/admin/outcomes` → totals (`lib/admin/outcomeTotals.ts`); `GET
  /api/admin/outcomes/list?days=7|30|0&limit=&closed=1` → the answers, newest first, 200 at most, each with its turf,
  the tap, what was said and the slot.
- **Kept on the device**: nothing.
- **Notes for the app**: depends on `20261127_contact_outcome_totals.sql`.

### Admin: Turfs sent in; Corporate requests; Ready to play; Accounts being deleted

- **What it does**: Four small queues. Turfs sent in: turf details people sent from Ask TapTurf's owner answer, to
  check and add by hand; mark each new, added or declined. Corporate requests: offices asking for a turf from
  `/corporate-turf-booking`; mark new, working, done or declined. Ready to play: who tapped "I'm ready to play" on
  the Games page, the ready ones first; read only. Accounts being deleted: people who deleted their own account wait
  7 days, then the database erases the account by itself; the fold shows waiting, kept and erased counts and anything
  "Left to do by hand", which the owner ticks off.
- **Screens and tabs**: four folds on `/admin`.
- **States and empty states**: "Nobody has asked yet."; "Not available yet: the database file for it has not been
  applied."; "Couldn't load. Try again."; "Its Google sign-in also opens another profile, so it was left in place."
- **Who can use it**: the site owner. New turf and corporate requests also notify the site owner's own accounts
  (`listing_request_new` → `/admin#turfs-sent-in`, `corporate_request_new` → `/admin#corporate-requests`).
- **API routes**:

| Route | Request | Response and errors |
|---|---|---|
| `GET /api/admin/listing-requests` | none | `{ ok: true, list }` (200 rows at most) |
| `POST /api/admin/listing-requests` | `{ id, status: new \| added \| declined }` | `{ ok: true, status }`; 400 `bad`, 404 `gone` |
| `GET /api/admin/corporate-requests` | none | `{ ok: true, list }` (200 at most) |
| `POST /api/admin/corporate-requests` | `{ id, status: new \| working \| done \| declined }` | `{ ok: true, status }`; 400, 404 `gone` |
| `GET /api/admin/ready-players?past=1` | `past=1` adds those whose days passed or who turned it off | `{ ok: true, list }` (300 at most) |
| `GET /api/admin/account-closures` | none | `{ ok: true, data }` |
| `POST /api/admin/account-closures` | `{ id }` (the erased account's id) | `{ ok }`; 400 `bad` |

  All `private, no-store`; 403 `forbidden`; 503 `unavailable`; 502 on a malformed answer.
- **Kept on the device**: nothing.
- **Notes for the app**: depends on `20261208_listing_requests.sql`, `20270101_corporate_requests.sql`,
  `20270109_admin_ready_players.sql`, `20270111_account_close.sql`.

### Admin: App waitlist fold

- **What it does**: Shows who joined the app's waitlist: totals, a bar a day for 30 India days, phones picked,
  accounts against guests, sources, the link tapped, utm tags, referrals, the funnel and its conversion (said from 20
  views), and everyone on the list (search, 50 at a time, CSV export). It holds the switches: the site-wide
  announcement, the public counter's threshold, emails a day, when Founding Players close, and the two store links.
  Launch emails go only from here.
- **Screens and tabs**: fold "App waitlist" on `/admin`.
- **States and empty states**: not set up; "This deployment doesn't send email (only production does, with its key
  set). Nothing was sent or marked."; "Save that platform's store link first. Nothing was sent."; "That isn't a value
  this setting takes."
- **Who can use it**: the site owner.
- **API routes**:

| Route | Request | Response |
|---|---|---|
| `GET /api/admin/app-waitlist` | none | `{ ok: true, totals }` |
| `GET /api/admin/app-waitlist/rows?q=&offset=` | search up to 80 characters; 50 rows a page | `{ ok: true, list }` |
| `GET /api/admin/app-waitlist/export` | none | a CSV file `tapturf-app-waitlist-<India date>.csv` (up to 20,000 rows; columns in `CSV_HEADER`) |
| `POST /api/admin/app-waitlist/settings` | `{ name, value }` where name is `announce` (boolean), `counter_min` (1 to 9,999,999), `send_daily_max` (0 to 90), `founding_until` (ISO time or null), `ios_url` (an `https://apps.apple.com/...` link or null), `android_url` (an `https://play.google.com/store/apps/details?id=...` link or null) | `{ ok: true }`; 400 `bad` |
| `POST /api/admin/app-waitlist/send` | `{ platform: "ios" \| "android", confirm: "SEND", retry? }` | `{ ok: true, sent, failed, capped }`; `{ ok: false, error: "no_mail" \| "no_url" \| ... }` |

- **Kept on the device**: nothing.
- **Notes for the app**: saving a store link turns that platform's "Coming soon" on `/app` into the store's link and,
  once both are set, turns the announcement off everywhere (`stateOn`).

### Admin: AI tools, suggestions, Ask digest, live take-down

- **What it does**: Three batch tools in the "AI tools" fold on `/admin`, each run by one click in small batches
  until done: "Cover photos by Claude" (picks the photo that best shows the ground and hides logos, screenshots and
  blur), "What players say" (two sentences per turf from its written reviews; only turfs with 2 or more), and
  "Listing checker" (flags mismatches and gaps; reports only, results at `/admin/listing`). Also: the player
  suggestions queue (AI review, then approve with ticked fields or reject), a digest of Ask TapTurf chats for 7 or 30
  days, and a switch to take a live match or a tournament off TapTurf's lists.
- **Screens and tabs**: fold "AI tools"; `/admin/suggestions`, `/admin/asks`, `/admin/live`, `/admin/tournaments`.
- **States and empty states**: "Nothing pending. Nice."; "Could not judge, will retry"; "Not enough chats in this
  window yet." (422); 503 when the AI key is not set.
- **Who can use it**: the site owner.
- **API routes**:

| Route | Request | Response |
|---|---|---|
| `GET /api/admin/covers`, `/api/admin/listing`, `/api/admin/reviews/summary` | none | progress `{ total, reviewed, flagged, configured }`; 500 `not_set_up` |
| `POST` the same three | `{ limit }` (1 to 8, default 4) | `{ results: [{ id, name, line, image?, tone }], progress }`; up to 60 s |
| `POST /api/admin/suggestions` | `{ action: "review", ids? }` (10 a call) or `{ action: "moderate", id, decision: "approve" \| "reject", apply: {...} }` | `{ results, remaining }` or `{ ok: true }`; 400 `unknown action` |
| `POST /api/admin/asks/digest` | `{ days: 7 \| 30 }` | `{ days, rows_seen, digest, created_at }`; 422, 502, 503 |
| `POST /api/admin/live-listing` | `{ kind: "match" \| "tournament", code, hidden }` | `{ ok: true, hidden }`; 404 `gone`; 503 `not_set_up` |

- **Kept on the device**: nothing.
- **Notes for the app**: the brief's "tools: cover photos, listing check, review summaries" are this fold on
  `/admin`, not the page `/admin/tools` (next feature).

### Admin detail views (`/admin/[view]`) and `/admin/tools`

- **What it does**: `/admin/<view>` is one table page per list, each with filter pills in the URL. Views: `games`,
  `venues` (venues hosts typed), `users`, `logins`, `requests` (join requests), `turfs`, `claimed`, `bookings`,
  `reviews`, `notifications`, `suggestions`, `listing` (flagged listings), `asks` (Ask TapTurf chats), `live` (live
  scoreboard links, with take-down), `tournaments` (filters All, Live now, On, Taken down). Any other name is a 404.
  `/admin/tools` is "tool users": who used the free tools, by tool and by who, with the Cricket Toss page's numbers,
  the toss funnel and weekly returning users.
- **Screens and tabs**: a back link to `/admin`, the title, filter pills, a table; users link to
  `/admin?person=<id>`.
- **States and empty states**: an empty table per view; `AdminGate` for a non-owner.
- **Who can use it**: the site owner.
- **API routes**: none of their own (server-rendered); `live` and `tournaments` use `POST /api/admin/live-listing`.
- **Kept on the device**: nothing.
- **Notes for the app**: none.

### The app page (`/app`)

- **19 Dec 2026, site-wide**: the top bar reads "The TapTurf app is on the App Store. Get it for iPhone" (a link to
  the App Store) on an iPhone, an iPad or Safari, and the waitlist's words everywhere else (`appleVisitor`,
  `ANNOUNCE_IOS_COPY`; its own close, `iosClosedAt`). Where a turf is claimed (the turf page's invite, myTapturf
  signed out, the claim question, "Claim a turf" search, the contact page, Ask's answers for owners) the site says
  "Claim your turf now so it shows in the TapTurf app. The app lists only claimed turfs." (`CLAIM_APP_LINE` in
  `lib/appFaq.ts`), and the turf FAQs (`/turf-near-me`, sport-in-a-city, court-near-me) end with "Is there a TapTurf
  app?" (`APP_FAQ`). Both sentences depend on the app listing claimed turfs only.
- **19 Dec 2026, later (on the working branch, not deployed when this was written)**: the app page's title is "The
  TapTurf App: Now on iPhone, Coming Soon to Android" with a description and share image to match; the bar for
  everyone but an iPhone or Safari reads "The TapTurf app is on iPhone. Android is next. Join the Android waitlist";
  the header's label says "New" (it said "Soon"); and "Is there a TapTurf app?" is also the last question of every
  tool page, the auction page and a tournament's page (there with id `app` and a link to `/app`).

- **What it does**: The phone app's page. Since 19 Dec 2026 (the site owner: "take waitlist for only android not
  apple / For apple just give them the link"; on the working branch, not deployed when this was written) it gives an
  iPhone the App Store's link and keeps the waitlist for Android only. It shows what the app does in seven chapters,
  real screens of the iPhone app inside phone frames, live counts of what is already on TapTurf, the Founding Player
  badge and the Android waitlist form. It promises no date for Android. Static, rebuilt every 5 minutes.
- **Screens and tabs**: one long dark page: hero ("NOW ON IPHONE", "Your game. Your turf. Your app.", buttons "Get
  it on the App Store" (the link saved in the admin, else `IOS_STORE_URL`; `iosLink`) and "On Android? Join the
  waitlist" to `#join`, a link "See what's inside" to `#story`, and Android "Coming soon" until the admin saves
  Google Play's link); the story (`#story`, "One app for your whole game.") with chapters Turfs,
  Games, Players, Live scores, Tournaments, Player auctions, Match day tools (`CHAPTERS`); small print "The screens
  here are from the iPhone app. The Android app is still being built, so what you see there can change before
  launch."; "Run a
  turf? myTapturf stays on tapturf.in for now." (link "Open myTapturf"); "ALREADY ON TAPTURF" figures that count up;
  "FOUNDING PLAYERS" with the badge; the form (`#join`). No phone bottom bar and no announcement bar on this page.
  Pictures come from `public/app/shots/` by `APP_SHOTS` in `lib/appWaitlist/shots.ts`; Player auctions keeps a
  drawing.
- **States and empty states**: each figure shows only from its floor (`STAT_FLOORS`: players 500, turfs 500, cities
  20, games 50, auctions 20); the waitlist's own size shows only from the admin's threshold. Under reduced motion the
  figures are simply shown. A failed stats read keeps the numbers the page was built with.
- **Who can use it**: public.
- **API routes**:
  - `GET /api/app-waitlist` (no query): `{ announce, count, foundingOpen, ios, android, stats: { players, turfs,
    cities, games, auctions } }`, the same for everyone; cached 5 minutes (`max-age`, `s-maxage`,
    `stale-while-revalidate=600`).
  - `GET /api/app-waitlist/stats`: the same shape, at most 30 seconds old (database read once in 30 s per instance,
    CDN 30 s); 503 `{ error: "unavailable" }` (never cached) on a failed read. The page asks a little before the
    figures block is reached and again every minute while it is on screen (`STATS_AGAIN_MS`).
  - `GET /api/og/app`: the share image (outside this list; static).
- **Kept on the device**: see the waitlist feature.
- **Notes for the app**: this page is about the app itself, so the app will not need it; it matters as the deep
  link `/app` and `/app?ref=<code>` / `/app?from=<place>` that notices and shares point at. Count-up constants:
  `COUNT_MS` 1800, `COUNT_STAGGER_MS` 120. CLAUDE.md line 169 says no screenshots, line 171 lifts that for screens
  the site owner supplies; the code follows line 171 (seven chapter and hero places have pictures).

### App waitlist: joining, the confirmation, the referral link

- **What it does**: Anyone can join the list, which since 19 Dec 2026 is Android's alone: the form asks no phone
  and sends `platform: "android"` (`joinPlatform`; an account that joined for iPhone earlier and adds Android sends
  "both"). Signed in with Google it is one tap and nothing typed is read. Signed
  in by phone (no Google-confirmed email) an Email field is required; the address is not verified. Signed out, a
  name and an email. No account is made and
  joining sends no email. One row per account or address; a second try answers as the first. After joining, the
  person sees a confirmation with their own link and how many joined with it.
- **Screens and tabs**: the form on `/app#join`: "Android is next", "Tell us where to find you. We'll tell you when
  the app is out on Android."; fields "Your name", "Email" (hint "We'll send the launch email here. We don't check
  this address, so make sure it's the right one."); button "Join the Android waitlist" or "Join with my TapTurf
  account"; under it "On iPhone? The app is on the App Store." with "Get it on the App Store"; signed in: "Signed in as <name>. One tap and you're on the list." or "Signed in as <name>. Add your email
  and you're on the list.", with "Join with a different email"; consent line and "How we handle this" to
  `/privacy#app-waitlist`. The confirmation: "You're on the team.", "You're officially on the TapTurf app waitlist.
  We'll let you know when it's time to play.", the badge line ("You're a Founding Player. The badge is on your
  profile." or, for a guest, "Sign in with this email and it goes on your profile."), "Bring your teammates" with
  "Share on WhatsApp" and "Copy my link" ("Link copied"); for someone who joined for iPhone or both, "The iPhone
  app is here." with the App Store link (and "You asked for iPhone, and it's on the App Store." in place of the
  second line for iPhone alone, plus "I use Android too. Add me to that list" for an account); and for an account
  with no address
  "Where should we email you?" with "Save email" ("Saved. The launch email will come to that address.").
- **States and empty states**: field errors "Type your name, letters only."; "That doesn't look like an email
  address."; "Add your email, so we know where to send the launch email."; `busy` "That's a lot of tries from here.
  Give it a few minutes."; `unavailable` "The waitlist can't take names right now. Try again in a little while.";
  `login` "Your sign-in has run out. Sign in again, or join with your email."
- **Who can use it**: public. With a sign-in the server takes the account from the verified token (`liveSigner`); a
  sign-in header that is sent must be good (401 otherwise).
- **API routes**:
  - `POST /api/app-waitlist` body `{ name, email, platform: "ios" | "android" | "both", website (hidden trap, must
    be empty), ref, via, source, utm: { source, medium, campaign } }`, optional `Authorization: Bearer`. Response
    `{ ok: true, code (10 hex), founding, account, platform }`. Errors: 400 `{ ok: false, error: "bad", fields:
    ["name" | "email" | "platform"] }`; 401 `login`; 429 `busy` (5 joins per network in 10 minutes, or the
    database's 2000 new rows a day); 503 `unavailable`. A bot, a prefetch or a request not from this site's own page
    gets 204 and nothing is stored. Body at most 2 kB.
  - `GET /api/app-waitlist/me` with `Authorization: Bearer`, or `?code=<the code this device kept>` → `{ joined:
    false }` or `{ joined: true, code, platform, founding, account, referred, email? }` (`email: false` means the
    account's row has nowhere to send to). 401 `login`, 429 `busy` (40 reads per network in 10 minutes), 503.
  - `POST /api/app-waitlist/event` body `{ step }` with step one of `view`, `cta`, `start`, `share`, `copy`,
    `announce_click`, `announce_close`. Always 204 (400 for an unknown step). Counts only, no identifier.
- **Kept on the device**: localStorage `tapturf_app_waitlist_v1` = `{ joined, code, platform, account, founding,
  closedAt, offAt, askedAt, askedFor }`; sessionStorage `tapturf_app_arrival_v1` = `{ ref, via, source, utm }` (where
  the visitor came from, sent only with a join); sessionStorage `tapturf_app_state_v1` = `{ at, state }` (the shared
  state, kept 10 minutes per tab).
- **Notes for the app**: referral link `https://www.tapturf.in/app?ref=<code>`; share text in `shareText`
  (`lib/appWaitlist/waitlist.ts`); WhatsApp via `https://wa.me/?text=`. Name rule: 2 to 60 characters, no digit, link
  or markup. Founding Player: an account on the list before the admin's `founding_until` has a badge on its public
  profile `/u/<username>`. The POST routes here answer 204 and store nothing unless the request is JSON and same-origin
  (`Sec-Fetch-Site: same-origin`, or an `Origin` whose host is the site's own; `lib/live/views.ts` `viewFromPage`),
  and not from a bot user agent, so a native client cannot join through this route as it stands (a known gap if the
  app ever needs it). Depends on `20270108_app_waitlist.sql` and
  `20270110_app_waitlist_contact.sql`.

### The launch email and its stop link (`/app/off`)

- **What it does**: When the app is out on a platform, the site owner saves that store's link, types SEND and
  presses the button; one press sends one batch (20 at most, never past the day's cap, 60 to start). Each person
  gets one email per platform asked for: plain, with the store's link and a stop link. Each account also gets one
  in-app notice. Nothing else sends it: no job, deploy or page load. It skips stopped or bounced addresses, accounts
  with all TapTurf emails off, and a second row with the same address.
- **Screens and tabs**: `/app/off?t=<64 hex>`: a small page with no script: "Stop launch emails", "You'll get no
  email from the TapTurf app waitlist after this.", button "Stop these emails"; then "Done. You won't get an email
  from the TapTurf app waitlist."
- **States and empty states**: bad token: 404 "This link isn't one of ours, or it has already been used up."; error:
  503 "Try the link again in a little while."
- **Who can use it**: sending: the site owner. The stop link: anyone holding it.
- **API routes**: `GET /app/off?t=` (asks, changes nothing); `POST /app/off?t=` (stops; also a mail app's one-click
  unsubscribe, plain "Unsubscribed."; 429 after 20 tries per network in 10 minutes). Sending is `POST
  /api/admin/app-waitlist/send` above.
- **Kept on the device**: nothing.
- **Notes for the app**: notification type `app_launch` links to `/app?from=notice` with the label "Get the app".
  Inside the app that notice has no use; the app should ignore or hide it.

### The site-wide app announcement bar

- **What it does**: A dark bar across the top of every page, above the header: "Your favourite cricket companion is
  going mobile. Join the TapTurf app waitlist", with a close button. It is in the page's flow (never fixed, no
  overlay). It is not on `/app`, `/admin`, `/my`, `/login` or an auction's full-screen board
  (`/auction/<code>/screen`). A device that joined, closed it in the last 60 days, or was told in the last day that
  the admin has it off never sees it painted.
- **Screens and tabs**: the bar; tapping it opens `/app?from=<place>` where place is `home`, `auction`, `toss`,
  `scorecard`, `tournament`, `profile` or `top`.
- **States and empty states**: hidden when the admin's switch is off or the app is out on both platforms.
- **Who can use it**: everyone. A signed-in account is asked once a week per device whether it joined elsewhere
  (`GET /api/app-waitlist/me`).
- **API routes**: `GET /api/app-waitlist` once per tab, 1.5 s after the page settles; `POST /api/app-waitlist/event`
  for `announce_click` and `announce_close`.
- **Kept on the device**: `closedAt`, `offAt`, `askedAt`, `askedFor` in `tapturf_app_waitlist_v1`; a few lines run
  before first paint and set `<html data-app-quiet>`.
- **Notes for the app**: not needed inside the app. Constants: `CLOSED_FOR_MS` 60 days, `OFF_FOR_MS` 1 day,
  `ASK_AGAIN_MS` 7 days.

### Navigation: header, menu, bottom bar, footer

- **What it does**: Every page shares one frame (`app/layout.tsx`): the cookie banner, the announcement bar, a
  sticky header, the page, the footer (wide screens only), the floating Ask TapTurf button, the "Did you get a slot?"
  card, and the city picker. Phones get a fixed bottom bar and no footer.
- **Screens and tabs**:
  - Phone bottom bar (`MobileNav`, under 768 px): five tabs: Home `/`, Turfs `/turfs` (also active on `/turf/...`),
    Games `/games`, Host `/game/create`, Me `/dashboard`. Host and Me open the sign-in sheet when signed out. Signed
    in, Me is the person's own picture. The bar is absent on `/app`, dark on `/auction`, an auction's page and its
    bidding room (`/auction/<12 chars>` and `/bid`), light elsewhere (`lib/nav/bottomBar.ts`).
  - Phone header: logo (home), the three-line menu, a Refresh button (reloads; for home-screen installs), then the
    bell (to `/dashboard?tab=notifications`, with an unread count, "9+" past nine) or "Log in".
  - Wide header: logo; Games, Turfs, Near me (`/turf-near-me`), Box Cricket (`/sport/box-cricket`), Football
    (`/sport/football`), Blog, "The app · Soon" (`/app?from=nav`); the bell and a name-and-photo pill to
    `/dashboard`, or "Log in"; the menu.
  - Menu (bottom sheet on phones, dropdown card on wide screens): the city row ("Change" opens the city picker), All
    turfs, Turf near me, Favourites and recently viewed (`/turfs/saved`), Open games, Host a game, Live scores
    (`/live`), Player auctions (`/auctions`), Free sports tools (`/tools`), Blog, myTapturf for turf owners (`/my`),
    The TapTurf app (coming soon) (`/app?from=menu`), Cookie settings, and a "preferred source on Google" link.
  - Footer (wide screens): sports, links (All turfs, near me, games, live, auctions, corporate booking, blog, tools,
    the app, myTapturf), cities, contact, Privacy, Terms, Cookie settings, the site credit.
- **States and empty states**: while the sign-in is loading the header shows a grey placeholder where the account
  goes.
- **Who can use it**: public. Needing a sign-in: Host (`/game/create`), Me (`/dashboard`), notifications, everything
  past the pitch on `/my`, and `/admin` (site owner).
- **API routes**: the unread count is another section's route; it is read on load, when the tab returns or gets
  focus, then every 5 minutes while visible, and at once when the service worker posts `tapturf-push`.
- **Kept on the device**: nothing by the navigation itself (the city is the `tt_city` cookie, another section).
- **Notes for the app**: the app's tab bar should match the five tabs. Links are not prefetched on view. After 45 s
  in the background an installed web app reloads itself unless the person is typing or a sheet is open
  (`PWALifecycle`).

### Cookie consent

- **What it does**: Nothing that tracks or stores a visit runs until the visitor taps Accept: Google Analytics,
  Google AdSense's ad script (only on the pages `lib/ads.ts` names, behind the `NEXT_PUBLIC_ADS` switch), the
  on-device visit note sent at sign-up, the free tools' random guest tag, and Google Maps embeds. TapTurf's own
  anonymous counts (page views and visits, turf page views, Call and WhatsApp taps, tool use counts, the waitlist
  funnel) run for everyone: they store nothing on the device. A browser that sends Global Privacy Control is treated
  as Reject until the visitor accepts in Cookie settings. A Reject stops Analytics on the page, pauses the ad
  script, and deletes their cookies and the on-device notes. Changes apply at once in every open tab.
- **Screens and tabs**: a card fixed near the bottom (left corner on wide screens), "Cookies on TapTurf", with the
  text "We'd like to use Google Analytics and similar tools to see how TapTurf is used, to show maps from Google,
  and to show ads from Google AdSense on some pages ... They load only if you accept. TapTurf's own anonymous counts
  run either way and keep nothing on your device.", a link to `/privacy#cookies`, and Accept / Reject. Reopened from
  "Cookie settings" (menu or footer) it is titled "Cookie settings", has a close button and says the current state.
- **States and empty states**: "Now: accepted. Google Analytics, Google maps and, on some pages, ads from Google
  are on."; "Now: rejected. They stay off."; "Now: off, because your browser sends Global Privacy Control." The
  banner shows itself only after hydration and only when no choice is stored.
- **Who can use it**: everyone.
- **API routes**: none.
- **Kept on the device**: cookie `tt_consent` = `accepted.v2` or `rejected.v2`, about six months (`Path=/`,
  `SameSite=Lax`). An older `accepted.v1` asks again; an older Reject still holds. Keys that exist only with consent
  and are removed on Reject (`CONSENTED_LOCAL_KEYS`): `tt_first_v1`, `tt_visits_v1`, `tt_interest_v1`,
  `tt_funnel_v1`, `tapturf_signup_ga_v1`, `tapturf_signup_sent_v1`, `tt_tools_device`,
  `tapturf_city_detect_logged`, and sessionStorage keys starting `tt_viewed_`.
- **Notes for the app**: a native app has no cookie banner but needs its own consent for any analytics SDK, and the
  same split: TapTurf's own anonymous counts without consent, third-party tracking only with it. `CONSENT_VERSION`
  is 2 in `lib/consent.ts`.

### "What's new" guide

- **What it does**: A one-time note, "What's new on TapTurf", shown once to someone who has been here before (signed
  in, or a browser that has answered the cookie question). A new visitor is marked as having seen it without being
  shown anything. It opens only on `/`, `/dashboard`, `/games` and `/turfs`, never over another dialog.
- **Screens and tabs**: a dialog with the lead "A few things we added since you were last here.", four items
  (Player auctions → `/auction`; A home that shows what's next → `/`; Live scores and tournaments → `/live`; Free
  tools for the ground → `/tools`) and "Got it".
- **States and empty states**: none.
- **Who can use it**: returning visitors.
- **API routes**: none.
- **Kept on the device**: localStorage `tapturf_whats_new_v1` = the note's id (now `2026-12-a`), kept with or
  without cookie consent.
- **Notes for the app**: to announce something later the web changes `WHATS_NEW.id` and its items
  (`lib/whatsNew.ts`); the app can reuse the same list. Mounted in `components/auth/AuthWrapper.tsx`.

### Privacy and Terms pages

- **What it does**: Two static pages of numbered sections with anchors that other screens link to.
- **Screens and tabs**:
  - `/privacy` sections: `#who`, `#collect`, `#use`, `#share`, `#analytics`, `#device`, `#retention`, `#rights`,
    `#children`, `#security`, `#changes`, `#contact`. Paragraph anchors inside them: `#email`, `#photo`, `#reports`,
    `#review-photos`, `#report-review`, `#owners`, `#ready-to-play`, `#listing-requests`, `#corporate-requests`,
    `#app-waitlist`, `#usernames`, `#cricket-stats`, `#cricheroes`, `#played-with`, `#live-links`, `#match-history`,
    `#live-tournaments`, `#player-auctions`, `#push`, `#app-push`, `#emails`, `#tools`, `#map`, `#traffic`,
    `#booking-requests`, `#tick`, `#cookies`, `#ads`, `#signup`, `#city`, `#delete-account`.
  - Linked from other screens today: `/privacy#app-waitlist`, `#cookies`, `#corporate-requests`, `#delete-account`,
    `#email`, `#emails`, `#listing-requests`, `#live-links`, `#live-tournaments`, `#photo`, `#played-with`, `#push`,
    `#rights`, `#usernames`.
  - `/terms` sections: `#agreement`, `#service`, `#accounts`, `#games`, `#requests` (Booking requests), `#auctions`
    (Player auctions; linked from the auction screens), `#content`, `#owners` (For venue owners), `#acceptable`,
    `#ip`, `#liability`, `#changes`, `#law`.
- **States and empty states**: none.
- **Who can use it**: public.
- **API routes**: none.
- **Kept on the device**: nothing.
- **Notes for the app**: open these in a web view or the browser and keep the anchors. The policy's date is
  `PRIVACY_UPDATED` in `lib/policy.ts` (2026-12-13 in the code; CLAUDE.md line 192 says 2026-12-06, the code is
  newer). The privacy page already has an `#app-push` paragraph and a "sign in with Apple" paragraph for the app.

### Manifest and service workers

- **What it does**: The site can be added to a phone's home screen. Its main service worker does Web Push only; a
  second one lets the Umpire Counter open with no network.
- **Screens and tabs**: none.
- **States and empty states**: none.
- **Who can use it**: `sw.js` is registered only for someone signed in who turns notifications on;
  `umpire-sw.js` only by `/tools/umpire-counter`, scoped to that path.
- **API routes**: none here.
- **Kept on the device**: `public/manifest.webmanifest`: name and short name "TapTurf", `start_url` `/`, display
  `standalone`, portrait, theme colour `#16A34A`, icons 192, 512 and 180 px, and three shortcuts: Cricket Toss
  (`/tools/cricket-toss?utm_source=shortcut`), Find a game (`/games`), Host a game (`/game/create`). `sw.js`: no
  fetch handler and no cache; on `push` it shows a notification (title up to 80 characters, body up to 240, a `tag`,
  `data.url` limited to a path on this site, default `/dashboard?tab=notifications`) and posts `{ type:
  "tapturf-push" }` to open tabs; on click it focuses or opens that path. `umpire-sw.js`: imports `sw.js`, keeps one
  cache `tt-umpire-v1` (the page and the build files it names, 300 entries at most), network first for the page.
- **Notes for the app**: the app replaces Web Push with its own push (another section). The push payload's `url`
  paths are the deep links the app should handle.

### Found outside the list

- `/app/off` (GET and POST): the launch email's stop link (covered above).
- `POST /email/off`: the one-click unsubscribe, besides the GET the list implied.
- `GET /api/og/app`: the app page's share image (named in the notes; static).
- Admin routes on the list that are not turf-owner features but live under `/api/admin`: `asks/digest`,
  `live-listing`, `suggestions` (covered under AI tools).
- `/admin/tools` is the "tool users" page, not the AI tools; the AI tools are a fold on `/admin`.
- `/admin/error.tsx`, `/admin/[view]/error.tsx`, `/admin/tools/error.tsx`: error screens for the admin pages.
- `lib/myTurfs/` has no owner feature and no database function calls (it is favourites and recently viewed turfs).
- Everything on the list exists: `/report/[token]` and `/email/off` are routes (`route.ts`), not pages.
