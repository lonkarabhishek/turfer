import { arrivalOf } from "../traffic/traffic";

/**
 * The TapTurf app's waitlist (the site owner, 11 Dec 2026: the coming-soon
 * page at /app). Pure: what a join is, every word a visitor reads, where a
 * visitor came from, what this device remembers, and when the site-wide
 * announcement may show. The database half is
 * supabase/migrations/20270108_app_waitlist.sql; the routes are
 * lib/appWaitlist/route.ts. Relative imports only (npm run test:app).
 *
 * Rules the words keep (lib/seo/defaults.ts BANNED_COPY runs over all of
 * them in the tests): no release date, never that the app can be had
 * today, no invented urgency or scarcity, no number that was not counted,
 * and only what the app's own build already does (checked against the
 * tapturf-app repository on 11 Dec 2026: turfs near me with Call,
 * WhatsApp and Ask for a slot; games to host and join; profiles, Turfers,
 * streak and medals; the cricket scorer with a live link and the other
 * sports' scoreboards; a tournament set up and followed; auctions
 * followed, bid in and run; eight free tools). The build has no owner or
 * manager tools, so the page promises none: myTapturf stays on the web.
 * No screenshot of the build is shown anywhere (the site owner, 11 Dec:
 * "dont include current screenshots ... still under building"): the
 * pictures are drawings, never the app's screens.
 *
 * 19 Dec 2026: the iPhone app is on the App Store, and the site owner said
 * of this page: "take waitlist for only android not apple / For apple just
 * give them the link" (IOS_STORE_URL below is the link he gave). So the
 * page gives an iPhone its App Store link and the waitlist is Android's
 * alone: the form asks no phone and joins as "android". The words that
 * said the app was still to come on iPhone are changed here; nothing says
 * when Android is out.
 */

/**
 * The iPhone app's page on the App Store, as the site owner gave it. The
 * page uses the link saved in the admin when there is one (iosLink), so he
 * can change it there; this one stands until then, and when the database
 * could not be read.
 */
export const IOS_STORE_URL = "https://apps.apple.com/us/app/tapturf/id6846764214";

export const PLATFORMS = ["ios", "android", "both"] as const;
export type Platform = (typeof PLATFORMS)[number];
export const PLATFORM_WORDS: Record<Platform, string> = { ios: "iPhone", android: "Android", both: "Both" };

export const APP_PATH = "/app";
export const NAME_MAX = 60;
export const EMAIL_MAX = 254;

export const APP_COPY = {
  eyebrow: "NOW ON IPHONE",
  headline: ["Your game.", "Your turf.", "Your app."],
  sub: "Everything you love about TapTurf, right in your pocket. A whole new way to play, compete and connect.",
  /** The hero's first button and every other link to the App Store. */
  iosGet: "Get it on the App Store",
  androidGet: "Get it on Google Play",
  /** The hero's second button, to the waitlist on the same page; and what it says to someone already on it. */
  primary: "On Android? Join the waitlist",
  primaryJoined: "You're on the Android list",
  secondary: "See what's inside",
  soon: "Coming soon",
  ios: "iPhone",
  android: "Android",
  storyKicker: "WHAT'S INSIDE",
  storyTitle: "One app for your whole game.",
  storyNote: "The app is still being built, so its screens stay under wraps for now. This is what's planned for the first release, and it can change before launch.",
  /** The same small print once a real screen is on the page (lib/appWaitlist/shots.ts). */
  storyNoteShots: "The screens here are from the iPhone app. The Android app is still being built, so what you see there can change before launch.",
  owners: "Run a turf? myTapturf stays on tapturf.in for now.",
  ownersLink: "Open myTapturf",
  foundingKicker: "FOUNDING PLAYERS",
  foundingTitle: "Here before the first ball.",
  foundingLines: [
    "Join the Android waitlist before the app is out there and you're a Founding Player.",
    "The badge goes on your TapTurf profile and stays there.",
    "No countdown and no cap. It's for everyone who was here before the app was.",
  ],
  foundingGuest: "Joining without an account? Sign in later with the same email and the badge is yours.",
  foundingClosed: "Founding Players are the people who joined before the app launched. The Android waitlist is still open.",
  badge: "Founding Player",
  proofKicker: "ALREADY ON TAPTURF",
  proofTitle: "The game is already on.",
  formTitle: "Android is next",
  formLine: "Tell us where to find you. We'll tell you when the app is out on Android.",
  /** Under the form and on the confirmation: an iPhone needs no list. */
  iosLine: "On iPhone? The app is on the App Store.",
  nameLabel: "Your name",
  emailLabel: "Email",
  /** Under the email field, for a guest and for an account that types one: the address is not checked by a code or a link. */
  emailHint: "We'll send the launch email here. We don't check this address, so make sure it's the right one.",
  submit: "Join the Android waitlist",
  submitAccount: "Join with my TapTurf account",
  sending: "Adding you",
  consent: "By joining you ask us to email you when the TapTurf app is out on Android. That's the only email this list sends, and every one has a link to stop it.",
  consentAccount: "By joining you ask us to tell you when the TapTurf app is out on Android: on TapTurf, and by email if your account has a confirmed one. That's the only message this list sends.",
  consentAccountEmail: "By joining you ask us to tell you when the TapTurf app is out on Android: on TapTurf, and by email at this address. That's the only message this list sends, and every email has a link to stop it.",
  privacy: "How we handle this",
  signedIn: (name: string) => `Signed in as ${name}. One tap and you're on the list.`,
  /** An account with no confirmed address (a phone sign-in): it types one. */
  signedInEmail: (name: string) => `Signed in as ${name}. Add your email and you're on the list.`,
  notMe: "Join with a different email",
  doneTitle: "You're on the team.",
  doneLine: "You're officially on the TapTurf app waitlist. We'll let you know when it's time to play.",
  /** On the confirmation of someone who joined for iPhone (or both) before the app was out there. */
  doneIosTitle: "The iPhone app is here.",
  doneIosLine: "You asked for iPhone, and it's on the App Store.",
  /** For an account that joined for iPhone alone: its place on Android's list as well. */
  addAndroid: "I use Android too. Add me to that list",
  doneFounding: "You're a Founding Player. The badge is on your profile.",
  doneFoundingGuest: "You're in line for the Founding Player badge. Sign in with this email and it goes on your profile.",
  shareTitle: "Bring your teammates",
  shareLine: "Send them your link. You'll see here how many joined with it.",
  whatsapp: "Share on WhatsApp",
  copy: "Copy my link",
  copied: "Link copied",
  /** On the confirmation, for an account already on the list whose row has no address to send to. */
  addEmailTitle: "Where should we email you?",
  addEmailLine: "Your account has no email, so we have nowhere to send the launch email yet.",
  addEmailSave: "Save email",
  addEmailSaving: "Saving",
  addEmailDone: "Saved. The launch email will come to that address.",
  errors: {
    name: "Type your name, letters only.",
    email: "That doesn't look like an email address.",
    emailNeeded: "Add your email, so we know where to send the launch email.",
    busy: "That's a lot of tries from here. Give it a few minutes.",
    unavailable: "The waitlist can't take names right now. Try again in a little while.",
    login: "Your sign-in has run out. Sign in again, or join with your email.",
  },
  offTitle: "Stop launch emails",
  offLine: "You'll get no email from the TapTurf app waitlist after this.",
  offButton: "Stop these emails",
  offDone: "Done. You won't get an email from the TapTurf app waitlist.",
  offGone: "This link isn't one of ours, or it has already been used up.",
} as const;

/** What the badge means, said beside it on a profile (a tooltip, and to a screen reader). */
export const FOUNDING_MEANING = "On the TapTurf app waitlist before the app launched";

/** One chapter of the story. `art` names its drawing (components/app/AppArt.tsx); never a screen of the app. */
export type Chapter = { id: string; art: "turfs" | "games" | "players" | "live" | "tournament" | "auction" | "tools"; kicker: string; title: string; line: string; points: readonly string[] };

export const CHAPTERS: readonly Chapter[] = [
  { id: "turfs", art: "turfs", kicker: "TURFS", title: "Find your ground.", line: "Turfs near you, nearest first, with prices, photos and the turf's number one tap away.", points: ["Near me, sorted by distance", "Call or WhatsApp the turf", "Ask for a slot in two taps"] },
  { id: "games", art: "games", kicker: "GAMES", title: "Get a game on.", line: "Host one in a minute or join one near you. See who's in and how many spots are open.", points: ["Host or join", "Requests and updates for hosts", "Games near you"] },
  { id: "players", art: "players", kicker: "PLAYERS", title: "Know your people.", line: "Everyone you share a game with becomes one of your Turfers. Your streak and medals travel with you.", points: ["Player profiles", "Your Turfers", "Streak and medals"] },
  { id: "live", art: "live", kicker: "LIVE SCORES", title: "Every ball, live.", line: "Score ball by ball on your phone and send it to a link anyone can follow.", points: ["Cricket, ball by ball", "Football, badminton and more", "A link for everyone watching"] },
  { id: "tournament", art: "tournament", kicker: "TOURNAMENTS", title: "Run the whole thing.", line: "Say it in a sentence and it's set up: a league, playoffs or a series. Then follow the table as it moves.", points: ["League, playoffs or a series", "Set up from a sentence", "Table and fixtures"] },
  { id: "auction", art: "auction", kicker: "PLAYER AUCTIONS", title: "Feel the hammer fall.", line: "A live clock, rising bids and a room full of owners. Follow an auction, bid for your team or run your own.", points: ["Follow live", "Bid as a team owner", "Run it from your phone"] },
  { id: "tools", art: "tools", kicker: "MATCH DAY TOOLS", title: "Everything in your kit bag.", line: "Toss, umpire counter, team generator, expense splitter, scorecard maker and NRR calculator. Most work with no signal.", points: ["Free, most with no sign-in", "Most work offline", "Your favourites on Home"] },
];

// ---------------------------------------------------------------------------
// A join

export type JoinBody = { name: string | null; email: string | null; platform: Platform; ref: string | null; via: string | null; source: string | null; utm: Utm | null };
export type Utm = { source?: string; medium?: string; campaign?: string };
export type JoinField = "name" | "email" | "platform";
export type JoinCheck = { join: JoinBody } | { errors: JoinField[] } | "trap" | null;

const oneLine = (x: unknown): string => (typeof x === "string" ? x.replace(/\s+/g, " ").trim() : "");
/** A label the database keeps as it is: lower case letters, digits, dot, dash, underscore. */
export const labelOf = (x: unknown, max: number): string | null => {
  const s = typeof x === "string" ? x.trim().toLowerCase() : "";
  return s && s.length <= max && /^[a-z0-9_.-]+$/.test(s) ? s : null;
};
export const codeOf = (x: unknown): string | null => (typeof x === "string" && /^[0-9a-f]{10}$/.test(x) ? x : null);
export const platformOf = (x: unknown): Platform | null => (PLATFORMS as readonly unknown[]).includes(x) ? (x as Platform) : null;

/** A name as the database takes it: 2 to 60 characters, no digit, link or markup (so no phone number or address rides in). */
export function nameOk(name: string): boolean {
  return name.length >= 2 && name.length <= NAME_MAX && !/[\p{Cc}\d<>@/:;"]/u.test(name);
}
export function emailOk(email: string): boolean {
  return email.length >= 6 && email.length <= EMAIL_MAX && /^[^@\s<>,;"]+@[^@\s<>,;"]+\.[^@\s<>,;"]+$/.test(email);
}

/**
 * What the form sent, checked the way the database checks it again. With
 * `account` the join is for the signed-in caller: no name is read from
 * the body, and the address only when one was typed (an account with no
 * confirmed address types one; the database says when it is needed).
 * "trap": the field no person sees was filled in. null: not a join.
 */
export function parseJoin(raw: unknown, account: boolean): JoinCheck {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const b = raw as Record<string, unknown>;
  if (typeof b.website === "string" && b.website.trim()) return "trap";
  const errors: JoinField[] = [];
  const platform = platformOf(b.platform);
  if (!platform) errors.push("platform");
  const name = oneLine(b.name);
  const email = oneLine(b.email).toLowerCase();
  if (!account) {
    if (!nameOk(name)) errors.push("name");
    if (!emailOk(email)) errors.push("email");
  } else if (email && !emailOk(email)) errors.push("email");
  if (errors.length || !platform) return { errors };
  const u = b.utm && typeof b.utm === "object" && !Array.isArray(b.utm) ? (b.utm as Record<string, unknown>) : null;
  const utm: Utm = {};
  for (const k of ["source", "medium", "campaign"] as const) {
    const v = labelOf(u?.[k], 40);
    if (v) utm[k] = v;
  }
  return {
    join: {
      name: account ? null : name,
      email: account ? email || null : email,
      platform,
      ref: codeOf(b.ref),
      via: labelOf(b.via, 24),
      source: labelOf(b.source, 40),
      utm: Object.keys(utm).length ? utm : null,
    },
  };
}

// ---------------------------------------------------------------------------
// Where a visitor came from (kept in the tab until they join; never stored before that)

export type Arrival = { ref: string | null; via: string | null; source: string | null; utm: Utm | null };
export const ARRIVAL_KEY = "tapturf_app_arrival_v1";

/** The page's own address and referrer read once: the referral code, the placement tapped, the referrer's class and the utm values. */
export function readArrival(search: string, referrer: string | null, ownHost: string): Arrival {
  const q = new URLSearchParams(search);
  const utm: Utm = {};
  for (const k of ["source", "medium", "campaign"] as const) {
    const v = labelOf(q.get(`utm_${k}`), 40);
    if (v) utm[k] = v;
  }
  const from = arrivalOf({ referrer, ownHost, utm: q.get("utm_source"), navType: null });
  return { ref: codeOf(q.get("ref")), via: labelOf(q.get("from"), 24), source: from.source === "internal" ? null : from.source, utm: Object.keys(utm).length ? utm : null };
}

/** An arrival kept in the tab, read back without trusting it. */
export function toArrival(raw: string | null | undefined): Arrival | null {
  try {
    const a = JSON.parse(raw ?? "") as Record<string, unknown>;
    if (!a || typeof a !== "object") return null;
    const u = a.utm && typeof a.utm === "object" ? (a.utm as Record<string, unknown>) : null;
    const utm: Utm = {};
    for (const k of ["source", "medium", "campaign"] as const) {
      const v = labelOf(u?.[k], 40);
      if (v) utm[k] = v;
    }
    return { ref: codeOf(a.ref), via: labelOf(a.via, 24), source: labelOf(a.source, 40), utm: Object.keys(utm).length ? utm : null };
  } catch {
    return null;
  }
}

/** The first arrival wins for who referred and what brought them; a later page adds only what the first did not know. */
export function mergeArrival(first: Arrival | null, now: Arrival): Arrival {
  if (!first) return now;
  return { ref: first.ref ?? now.ref, via: first.via ?? now.via, source: first.source ?? now.source, utm: first.utm ?? now.utm };
}

// ---------------------------------------------------------------------------
// Sharing

export const referralUrl = (site: string, code: string): string => `${site}${APP_PATH}?ref=${code}`;
export const shareText = (url: string): string => `The TapTurf app is on the App Store, and Android is next: games, turfs, live scores and player auctions on your phone. Have a look: ${url}`;
export const whatsappUrl = (text: string): string => `https://wa.me/?text=${encodeURIComponent(text)}`;
export function referredWords(n: number): string | null {
  if (!Number.isFinite(n) || n < 1) return null;
  return n === 1 ? "1 teammate joined with your link." : `${Math.floor(n)} teammates joined with your link.`;
}

// ---------------------------------------------------------------------------
// What the page is told (GET /api/app-waitlist), the same for everyone

export type AppStats = { players: number | null; turfs: number | null; cities: number | null; games: number | null; auctions: number | null };
export type AppState = { announce: boolean; count: number | null; foundingOpen: boolean; ios: string | null; android: string | null; stats: AppStats };
export const NO_STATE: AppState = { announce: false, count: null, foundingOpen: true, ios: null, android: null, stats: { players: null, turfs: null, cities: null, games: null, auctions: null } };

const whole = (x: unknown): number | null => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? Math.floor(x) : null);
const store = (x: unknown, host: string): string | null => {
  if (typeof x !== "string" || x.length > 200) return null;
  try {
    const u = new URL(x);
    return u.protocol === "https:" && u.host === host ? x : null;
  } catch {
    return null;
  }
};

/** The App Store link the page gives an iPhone: the one saved in the admin, else the one the site owner gave. */
export const iosLink = (s: Pick<AppState, "ios"> | null | undefined): string => s?.ios ?? IOS_STORE_URL;

/**
 * The phone a join from the page is for. The waitlist is Android's alone,
 * so a new join is "android"; an account that joined for iPhone before the
 * app was out there and now adds Android is "both", so it keeps its place
 * for the iPhone launch email if that has not gone yet.
 */
export const joinPlatform = (d: Pick<Device, "joined" | "platform">): Platform => (d.joined && d.platform && d.platform !== "android" ? "both" : "android");

/** What public.app_waitlist_state answered, read without trusting it. null: not an answer. */
export function toState(data: unknown, turfs: number | null = null, cities: number | null = null): AppState | null {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const d = data as Record<string, unknown>;
  if (d.r !== "ok") return null;
  return {
    announce: d.announce === true,
    count: whole(d.count),
    foundingOpen: d.founding_open !== false,
    ios: store(d.ios_url, "apps.apple.com"),
    android: store(d.android_url, "play.google.com"),
    stats: { players: whole(d.players), turfs: whole(turfs), cities: whole(cities), games: whole(d.games), auctions: whole(d.auctions) },
  };
}

/** The route's JSON read back in the browser. */
export function stateFromJson(json: unknown): AppState {
  if (!json || typeof json !== "object") throw new Error("not a state");
  const j = json as Record<string, unknown>;
  const s = (j.stats && typeof j.stats === "object" ? j.stats : {}) as Record<string, unknown>;
  return {
    announce: j.announce === true,
    count: whole(j.count),
    foundingOpen: j.foundingOpen !== false,
    ios: store(j.ios, "apps.apple.com"),
    android: store(j.android, "play.google.com"),
    stats: { players: whole(s.players), turfs: whole(s.turfs), cities: whole(s.cities), games: whole(s.games), auctions: whole(s.auctions) },
  };
}

/**
 * A number is shown only from its floor: a small count says little and
 * reads as weak, and none is ever rounded up, padded or typed in. The
 * waitlist's own size has its floor in the database (the admin's
 * threshold), so it arrives here already null when it is under it.
 */
export const STAT_FLOORS = { players: 500, turfs: 500, cities: 20, games: 50, auctions: 20 } as const;
export type Stat = { key: string; n: number; label: string };

export function statsShown(s: AppState): Stat[] {
  const out: Stat[] = [];
  const add = (key: keyof typeof STAT_FLOORS, n: number | null, one: string, many: string) => {
    if (n !== null && n >= STAT_FLOORS[key]) out.push({ key, n, label: n === 1 ? one : many });
  };
  add("players", s.stats.players, "player on TapTurf", "players on TapTurf");
  add("turfs", s.stats.turfs, "turf listed", "turfs listed");
  add("cities", s.stats.cities, "city", "cities");
  add("games", s.stats.games, "game hosted", "games hosted");
  add("auctions", s.stats.auctions, "player auction run", "player auctions run");
  if (s.count !== null && s.count > 0) out.push({ key: "waitlist", n: s.count, label: "on the app waitlist" });
  return out;
}

/** 4316 -> "4,316", India's grouping. */
export const countWords = (n: number): string => Math.floor(n).toLocaleString("en-IN");

/** How long one figure takes to count up, and how much later each next one starts, in milliseconds. */
export const COUNT_MS = 1800;
export const COUNT_STAGGER_MS = 120;
/** How often the page asks for the numbers again while they are on screen. */
export const STATS_AGAIN_MS = 60_000;

/**
 * What a counting figure shows a fraction `t` (0 to 1) of the way from
 * `from` to `to`: quick at first, settling at the end. Always a whole
 * number between the two, and exactly `to` at the end, so the figure
 * that stays on screen is the counted one and nothing else.
 */
export function countAt(from: number, to: number, t: number): number {
  if (!(t > 0)) return Math.round(from);
  if (t >= 1) return to;
  return Math.round(from + (to - from) * (1 - Math.pow(1 - t, 3)));
}

// ---------------------------------------------------------------------------
// What this device remembers (first-party, no identifier but the person's own referral code)

export const DEVICE_KEY = "tapturf_app_waitlist_v1";
export type Device = { joined: boolean; code: string | null; platform: Platform | null; account: boolean; founding: boolean; closedAt: number | null; iosClosedAt: number | null; offAt: number | null; askedAt: number | null; askedFor: string | null };
export const NO_DEVICE: Device = { joined: false, code: null, platform: null, account: false, founding: false, closedAt: null, iosClosedAt: null, offAt: null, askedAt: null, askedFor: null };

export function toDevice(raw: string | null | undefined): Device {
  try {
    const d = JSON.parse(raw ?? "") as Record<string, unknown>;
    if (!d || typeof d !== "object") return NO_DEVICE;
    const t = (x: unknown) => (typeof x === "number" && Number.isFinite(x) && x > 0 ? x : null);
    return {
      joined: d.joined === true,
      code: codeOf(d.code),
      platform: platformOf(d.platform),
      account: d.account === true,
      founding: d.founding === true,
      closedAt: t(d.closedAt),
      iosClosedAt: t(d.iosClosedAt),
      offAt: t(d.offAt),
      askedAt: t(d.askedAt),
      askedFor: typeof d.askedFor === "string" && /^[0-9a-f-]{36}$/i.test(d.askedFor) ? d.askedFor : null,
    };
  } catch {
    return NO_DEVICE;
  }
}

// ---------------------------------------------------------------------------
// The announcement

/**
 * The bar's words for everyone but an iPhone, an iPad or Safari. Until 19
 * Dec 2026 they were the brief's ("Your favourite cricket companion is
 * going mobile. Join the TapTurf app waitlist"); the site owner's word that
 * day, of the bar, the header and the page's title no longer saying the
 * iPhone app is still to come: "Yes to both".
 */
export const ANNOUNCE_COPY = {
  line: "The TapTurf app is on iPhone. Android is next.",
  link: "Join the Android waitlist",
  close: "Hide this",
} as const;

/**
 * The same bar for an iPhone, an iPad, or Safari on any Apple device (the
 * site owner, 19 Dec 2026: "if someone is opening from safari or iphone,
 * show the app store link at the top"): it says the app is on the App
 * Store and its link is the store's.
 */
export const ANNOUNCE_IOS_COPY = {
  line: "The TapTurf app is on the App Store.",
  link: "Get it for iPhone",
  close: "Hide this",
} as const;

const APPLE_DEVICE = /iPhone|iPad|iPod/;
const SAFARI = /Safari\//;
/** Browsers that also say "Safari" and are not: Chrome, Edge, Opera, and Android's. On an iPhone they are caught by the device's own name first. */
const NOT_SAFARI = /Chrome|Chromium|Edg|OPR|Android/;

/** Whether a browser's own name says iPhone, iPad or iPod (any browser there), or Safari (a Mac's, and an iPad's, which says it is a Mac). */
export function appleVisitor(ua: string | null | undefined): boolean {
  const u = ua ?? "";
  return APPLE_DEVICE.test(u) || (SAFARI.test(u) && !NOT_SAFARI.test(u));
}

/** Which page the bar was tapped on, for the waitlist's "which link" count. Any other page is "top". */
export type Place = "home" | "auction" | "toss" | "scorecard" | "tournament" | "profile" | "top";

/** Once closed, the announcement stays away this long on that device. */
export const CLOSED_FOR_MS = 60 * 24 * 60 * 60_000;
/** A device that was told the admin turned the announcement off hides it before the first paint for this long, then looks again. */
export const OFF_FOR_MS = 24 * 60 * 60_000;
/** A signed-in account is asked whether it is on the list once in this long per device (it may have joined on another phone). */
export const ASK_AGAIN_MS = 7 * 24 * 60 * 60_000;

/**
 * The announcement is a bar across the top of the site, over the header
 * (the site owner, 11 Dec 2026: "make the waitlist thing at the top like a
 * cross heading for everyone who hasnt yet joined the waitlist or crossed
 * it"). It is on every page but these: the app's own page, the admin,
 * myTapturf, the sign-in page, and the full-screen auction board.
 */
export function barHidden(path: string): boolean {
  const p = path.replace(/\/+$/, "") || "/";
  return p === APP_PATH || p.startsWith(`${APP_PATH}/`) || p === "/admin" || p.startsWith("/admin/") || p === "/my" || p.startsWith("/my/") || p === "/login" || /^\/auction\/[^/]+\/screen$/.test(p);
}

/** The page the bar is on, as the waitlist counts it. */
export function placeOf(path: string): Place {
  const p = path.replace(/\/+$/, "") || "/";
  if (p === "/") return "home";
  if (p === "/auctions" || p === "/auction" || p.startsWith("/auction/")) return "auction";
  if (p === "/tools/cricket-toss") return "toss";
  if (p === "/live" || p.startsWith("/live/") || p === "/tools/cricket-scorecard-maker" || p === "/tools/cricket-live-scorer") return "scorecard";
  if (p.startsWith("/tournament/")) return "tournament";
  if (p.startsWith("/u/") || p === "/dashboard") return "profile";
  return "top";
}

/**
 * Whether this device keeps the bar away: someone joined here, closed it
 * in the last 60 days, or was told lately that the admin has it off (or
 * the app is out). The page's own script and the few lines that run
 * before the first paint (APP_PREPAINT_JS) both go by this, so the bar is
 * never drawn and then taken away for someone who should not see it.
 *
 * `ios`: the bar is the App Store's (appleVisitor). It has a close of its
 * own (iosClosedAt), so having joined the waitlist or closed the waitlist's
 * bar before the app was out does not hide it.
 */
export function deviceQuiet(d: Device, now: number, ios = false): boolean {
  const off = d.offAt !== null && now - d.offAt < OFF_FOR_MS;
  if (ios) return off || (d.iosClosedAt !== null && now - d.iosClosedAt < CLOSED_FOR_MS);
  return d.joined || (d.closedAt !== null && now - d.closedAt < CLOSED_FOR_MS) || off;
}

/** Whether the admin's switch, as last read, has the bar on: on, and the app not yet out on both platforms. null: not read yet. */
export function stateOn(s: AppState | null): boolean | null {
  return s ? s.announce && !(s.ios && s.android) : null;
}

/**
 * The bar is in every page's HTML (so nothing moves when the page's
 * script starts), with both sets of words, and these lines, first in
 * <head>, mark <html> before the first paint: with IOS_ATTR for an
 * iPhone, iPad or Safari (app/globals.css then shows the App Store's
 * words and hides the waitlist's), and with QUIET_ATTR for a device that
 * keeps the bar away (it hides the bar). ES5, reads the browser's name and
 * one localStorage key, writes nothing, and any error leaves the bar as
 * it is.
 */
export const QUIET_ATTR = "data-app-quiet";
export const IOS_ATTR = "data-app-ios";
export const APP_PREPAINT_JS = `(function(){try{var h=document.documentElement,u=(window.navigator&&window.navigator.userAgent)||"",i=/${APPLE_DEVICE.source}/.test(u)||(/${SAFARI.source}/.test(u)&&!/${NOT_SAFARI.source}/.test(u));if(i)h.setAttribute("${IOS_ATTR}","1");var r=window.localStorage.getItem("${DEVICE_KEY}");if(!r)return;var d=JSON.parse(r),n=Date.now();if(!d)return;var o=typeof d.offAt==="number"&&n-d.offAt<${OFF_FOR_MS};if(o||(i?typeof d.iosClosedAt==="number"&&n-d.iosClosedAt<${CLOSED_FOR_MS}:d.joined===true||(typeof d.closedAt==="number"&&n-d.closedAt<${CLOSED_FOR_MS})))h.setAttribute("${QUIET_ATTR}","1")}catch(x){}})();`;

/** The link an announcement or a nav entry opens: the page, saying which placement was tapped. */
export const appHref = (from: string): string => `${APP_PATH}?from=${from}`;

// ---------------------------------------------------------------------------
// Counting (POST /api/app-waitlist/event): steps only, never who

export const STEPS = ["view", "cta", "start", "share", "copy", "announce_click", "announce_close"] as const;
export type Step = (typeof STEPS)[number];
export const stepOf = (x: unknown): Step | null => ((STEPS as readonly unknown[]).includes(x) ? (x as Step) : null);

// ---------------------------------------------------------------------------
// The routes' answers

export type JoinReply =
  | { ok: true; code: string; founding: boolean; account: boolean; platform: Platform }
  | { ok: false; error: "bad" | "busy" | "unavailable" | "login"; fields?: JoinField[] };
/** `email`: for an account only, whether its row has an address to send the launch email to (absent when the database does not say). */
export type MineReply = { joined: boolean; code?: string; platform?: Platform; founding?: boolean; account?: boolean; referred?: number; email?: boolean };

export function toMine(data: unknown): MineReply | null {
  if (!data || typeof data !== "object") return null;
  const d = data as Record<string, unknown>;
  if (d.r !== "ok") return null;
  if (d.joined !== true) return { joined: false };
  const code = codeOf(d.code);
  const platform = platformOf(d.platform);
  if (!code || !platform) return null;
  return { joined: true, code, platform, founding: d.founding === true, account: d.account === true, referred: whole(d.referred) ?? 0, ...(typeof d.email === "boolean" ? { email: d.email } : {}) };
}
