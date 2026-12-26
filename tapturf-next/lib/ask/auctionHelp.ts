import { AUCTION_FAQ, AUCTION_NAME } from "../auction/home";
import { QUOTA_COPY, moreExample } from "../auction/quota";
import { MAX_PLAYERS, MAX_TEAMS } from "../auction/types";

/**
 * Ask TapTurf on player auctions (the site owner, 9 Dec 2026, of a player
 * who typed "Auction" and then "Do auction" and was told twice by the model
 * that "Auctions aren't something TapTurf runs"). A question about an
 * auction is answered here, by the route, on any page, before the sentence
 * is read and never by the model: what the auction is and where it starts,
 * or the answer the auction's own page gives to the same question
 * (lib/auction/home.ts AUCTION_FAQ, lib/auction/quota.ts), with one card
 * to /auction. The site owner, 23 Dec 2026: "Train our ai to answer about
 * auctions as well please. I saw couple of questions" (that week's asks
 * included "is the auction possible from remotly by owne?", "How to host
 * auction" and "Hariyadhana premier league auction live", each answered
 * with the one-line pitch): how to set one up and run it, owners bidding
 * from their phones, the base price, Max Bid, sets, the big screen, the
 * clock, Undo, unsold players and changing the settings part of the way,
 * each in the words and limits the auction itself uses. And an auction
 * named in the question is looked up among the ones the Auctions page
 * lists (public only; `auctionsNamed`, the route reads the same cached
 * list as that page), with a card to its own page.
 *
 * Pure, relative imports only (npm run test:ask).
 */

export type AuctionKind =
  | "start"
  | "how"
  | "cost"
  | "more"
  | "money"
  | "join"
  | "watch"
  | "register"
  | "size"
  | "hall"
  | "remote"
  | "screen"
  | "base"
  | "maxbid"
  | "sets"
  | "edit"
  | "timer"
  | "undo"
  | "unsold"
  | "app"
  | "account"
  | "keep"
  | "end"
  | "after";

export const AUCTION_PATH = "/auction";
export const AUCTION_EMAIL = "info@tapturf.in";

/** As a player types it: lower case, letters and digits of any script, one space between words. */
const norm = (q: string) =>
  q
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

/** The word itself, as typed in English, Hinglish, Hindi or Marathi (and the usual slips). */
const WORD = /(?:^| )(?:auctions?|auctioneers?|auctioning|aucton|aution|auctin|nilami|neelami|nilaami|lilav|lilaav)(?: |$)|नीलामी|निलामी|लिलाव/;
/** Bidding, when it is for players or a league: "player bidding", "bid for players in our tournament". */
const BID = /(?:^| )(?:bid|bids|bidding|boli)(?: |$)/;
const BID_FOR = /(?:^| )(?:players?|teams?|squads?|tournament|league|ipl|cricket|khiladi)(?: |$)/;

/** Which question it is. The first that fits wins; none: what an auction is and where it starts. */
const KINDS: readonly [AuctionKind, RegExp][] = [
  ["money", /\b(?:real money|actual money|real cash|cash|betting|bet|gambl\w*|upi|asli paise|asli paisa)\b/],
  ["maxbid", /\b(?:max(?:imum)? ?bids?|bid limit|highest (?:a team|we|they|i) can bid|how much can (?:a team|we|they|i|each team) bid|most (?:a team|we|they) can bid)\b/],
  ["more", /\b(?:more than (?:2|two)|more auctions?|third auction|3rd auction|another auction|how many auctions|auctions? (?:a|per) month|monthly limit|auction limit|limit of auctions)\b/],
  ["edit", /\b(?:edit|change|changing|modify|update|reset|lower|raise|increase|decrease|reduce)\b.*\b(?:settings?|purse|purses|base|timer|clock|squad|steps?|teams?)\b|\b(?:mid ?(?:way|auction)|half ?way|in between|during the auction|after starting|once (?:it is |it s )?started)\b/],
  ["base", /\b(?:base ?prices?|base amount|base value|starting (?:price|bid|amount)|reserve price|opening bid|minimum bid)\b/],
  ["cost", /\b(?:free|cost|costs|price|pricing|charges?|fees?|paid|pay|how much|kitna|kitne|paisa|paise|rupees?)\b/],
  ["size", /\b(?:how many (?:teams?|players?)|max(?:imum)? (?:teams?|players?)|number of (?:teams?|players?)|squad size|team limit|player limit|kitni teams?|kitne players?)\b/],
  ["register", /\b(?:register\w*|registration|sign ?up|signup|enrol\w*|add (?:the |our |my )?players?|players? list|from a sheet|excel)\b/],
  ["keep", /\b(?:retain\w*|retention|pre ?select\w*|keep (?:a |some |our |their )?players?)\b/],
  ["sets", /\b(?:sets|categor(?:y|ies)|pools?|marquee|icons?(?: players?)?|grades?|tiers?|player groups?|(?:a|the|each|by|in|per|one) set)\b/],
  ["remote", /\b(?:remote|remotely|remotly|from home|from anywhere|from (?:their|his|her|my|our|own) (?:own )?(?:phones?|mobiles?|homes?)|own phones?|own mobiles?|different (?:cities|city|places|place)|not in the (?:same )?(?:room|hall|place)|online)\b/],
  ["screen", /\b(?:big screen|projector|tv|television|smart tv|led|display|screen)\b/],
  ["hall", /\b(?:hall|paddles?|offline|in person|in the room|on stage)\b/],
  ["timer", /\b(?:timer|clock|countdown|seconds|auto ?sell|automatic(?:ally)?|by itself)\b/],
  ["undo", /\b(?:undo|mistake|by mistake|wrong (?:bid|sale|team|player|price)|reverse|take back|cancel (?:a |the )?(?:bid|sale))\b/],
  ["unsold", /\b(?:unsold|not sold|no bids?|nobody bid|no one bid|re ?auction|bring (?:him |her |them |a player )?back)\b/],
  ["app", /\b(?:install|download|play ?store|app store|apk|is there an app)\b/],
  ["account", /\b(?:account|accounts|login|log in|sign in|signin)\b/],
  ["after", /\b(?:after (?:the |an |our )?auction|what happens next|what next|fixtures?|points table|start the tournament)\b/],
  ["end", /\b(?:results?|final squads?|reports?|posters?|at the end)\b/],
  ["how", /\b(?:how (?:to|do|does|can|should|would) (?:i |we |you |one |it )?(?:host|run|do|organi[sz]e|conduct|create|make|set ?up|start|work|manage)|procedures?|process|steps|step by step|guide|organi[sz]e|organi[sz]ing|set ?up|setup|create|conduct|host|hosting|run an?|running)\b/],
  // Watching one ("How we see live auction", "I want to see the auction", 23 Dec 2026, each told "Open it below to
  // set one up"): only with the word auction in it (auctionAsk), since "see" and "live" start many other asks.
  ["watch", /\b(?:see|seeing|watch|watching|view|viewing|follow|following|dekh\w*|dikha\w*|live (?:now|today)|ongoing|going on|happening)\b/],
  ["join", /\b(?:join|watch|follow|bid|bidding|take part|participate|my link|owners? link|team link|find (?:an |my |our )?auction|auction code|code)\b/],
];

/**
 * Is this about a player auction, and which question? `after`: the turn
 * before was an auction answer, so a follow-up need not say the word ("is
 * it free", "how many teams"); then only a question the list knows counts,
 * and anything else is a fresh ask for the usual reading.
 */
export function auctionAsk(q: string, after = false): AuctionKind | null {
  const text = norm(q);
  if (!text || text.length > 200) return null;
  const named = WORD.test(text) || (BID.test(text) && BID_FOR.test(text));
  if (!named && !after) return null;
  for (const [kind, re] of KINDS) if (re.test(text) && (kind !== "watch" || named)) return kind;
  return named ? "start" : null;
}

const faq = (q: string): string => {
  const hit = AUCTION_FAQ.find((f) => f.q === q);
  if (!hit) throw new Error(`auction help: no such question on the auction page: ${q}`);
  return hit.a;
};

/** What an auction is, said once: the lead for anyone who only typed the word. */
export const AUCTION_LEAD =
  "Yes, TapTurf runs player auctions. It's a free IPL-style auction for your cricket league: give every team a purse, bring the players up one at a time, and owners bid live from their phones or in a hall. Open it below to set one up.";

/** Ask finds no auction itself: the links come from its organiser, and a public one is on the Auctions page. */
export const AUCTION_JOIN =
  "To bid, open the link your organiser sent you: each team's owner has their own, and no account is needed. To watch, open the auction's own link, or find it on TapTurf's Auctions page (tapturf.in/auctions) if its organiser keeps it public. An auction you run or play in shows on your Me tab under Matches.";

/** Watching, when the list of auctions could not be read (liveAuctionsAnswer is the answer when it could). */
export const AUCTION_WATCH =
  "To watch an auction, open its own link, or find it on TapTurf's Auctions page (tapturf.in/auctions) if its organiser keeps it public. No account is needed.";

/** How it goes, start to finish, in the set-up form's and the desk's own words. */
export const AUCTION_HOW =
  `Here's how it goes. 1. Sign in and tap Start an auction on tapturf.in/auction: a name and day, each team's purse, the base price, squad sizes, bid steps and the clock. 2. Add the teams, up to ${MAX_TEAMS}: each team's owner gets their own link to bid on. 3. Add the players, up to ${MAX_PLAYERS}: by hand, from an Excel or CSV sheet, or share the registration link and approve each one. 4. On the day open the desk, put the big screen on a TV or projector, and start. 5. Bring the players up one at a time (the next one, a random draw, or one you pick), take the bids, and say Sold or Unsold. 6. When you finish, every squad is final, with reports and posters to share. It's free.`;

const REPLIES: Record<AuctionKind, () => string> = {
  start: () => AUCTION_LEAD,
  how: () => AUCTION_HOW,
  remote: () =>
    'Yes. In the auction\'s settings, under How bids arrive, pick "Owners bid from their phones": each owner bids on their own link from wherever they are, with no app and no account. The desk can still record bids called out in the hall, so owners in the room and owners far away can bid in the same auction. Everyone follows it live.',
  screen: () =>
    "Open the auction's big screen on a laptop, a smart TV's browser or a projector: the desk has a Big screen link. It shows the player on the block, the highest bid and who made it, the clock, and every team's Max Bid, and it follows the auction live by itself. Nothing to install.",
  base: () =>
    "A player's base price is where bidding for them starts: their own, or the auction's base price when they were added. The auction's base price is also what each team keeps back for every place it still has to fill, which sets its Max Bid. You can change it in the settings until the auction ends: players already listed keep their base, and every Max Bid moves at once, so change it between players.",
  maxbid: () =>
    'Max Bid is the most a team can bid on the player on the block and still fill its squad: its purse left, minus the base price for every place it still has to fill after this player (up to the fewest players a squad needs). A team whose squad is full shows "Squad full". Every team\'s Max Bid is on the big screen, the watch page, the desk and the owners\' phones, and a bid above it is not taken.',
  sets: () =>
    "Yes. Give each player a set when you add them, for example Icon, A and B (a sheet can have a Set or Category column). On the desk pick a set, and the next player or a random draw comes from that set, so you can run all the icons first and then the rest. Give the icons their own base price if they start higher.",
  edit: () =>
    "Yes. Open the settings from the desk any time until the auction finishes and change the purse, base price, squad sizes, bid steps or the clock. The player on the block, the bids and the sales stay as they are. Two limits: no team can end up over the new most players, and a purse can't go under what that team has spent. A new base price moves every Max Bid at once, so change it between players.",
  timer: () =>
    'The clock counts down when a player comes up and starts again after every bid; you set both in seconds in the auction\'s settings. Turn on "The clock closes each player by itself" and at zero the player is sold to the highest bid, or goes unsold with none. With it off nothing happens at zero until the desk says Sold or Unsold. The desk can pause the clock or add time.',
  undo: () => "On the desk, Undo takes back the last step: the last bid, a player coming up, or a sale. Only the newest step goes back, one at a time.",
  unsold: () =>
    "A player nobody bids on goes unsold. They wait on the desk's Unsold players list, and you can bring any of them up again before you finish (or turn on the clock closing players by itself, which sends a player with no bid there at zero).",
  cost: () => `${faq("Is it free?")} For example, ${moreExample()}. The address is ${AUCTION_EMAIL}.`,
  more: () => `${QUOTA_COPY.rule} ${QUOTA_COPY.why} ${QUOTA_COPY.more} The address is ${AUCTION_EMAIL}.`,
  money: () => faq("Is real money involved?"),
  join: () => AUCTION_JOIN,
  watch: () => AUCTION_WATCH,
  register: () => faq("Can players register themselves?"),
  size: () => faq("How many teams and players can an auction have?"),
  hall: () => faq("Can we run it in a hall with paddles?"),
  app: () => faq("Is there an app to install?"),
  account: () => faq("Do owners need an account?"),
  keep: () => faq("Can a team keep players before the auction?"),
  end: () => faq("What do we get at the end?"),
  after: () => faq("What happens after the auction?"),
};

/** What a player might ask next, as they would type it; each is a question this file answers. */
const NEXT: readonly [AuctionKind, string][] = [
  ["how", "How do I run an auction?"],
  ["remote", "Can owners bid from their phones?"],
  ["cost", "Is the auction free?"],
  ["maxbid", "What is Max Bid?"],
  ["sets", "Can we run icon players first?"],
  ["size", "How many teams and players?"],
  ["register", "Can players register themselves?"],
  ["after", "What happens after the auction?"],
];

export type AuctionAnswer = {
  kind: AuctionKind;
  summary: string;
  reply: string;
  followups: string[];
  /** The one card under the reply: the auction's own page, where "Start an auction" is. */
  card: { slug: "auction"; name: string; tagline: string; note: string; href: string };
};

export const AUCTION_CARD: AuctionAnswer["card"] = {
  slug: "auction",
  name: AUCTION_NAME,
  tagline: "Team purses, live bids and final squads.",
  note: "Free. Only the organiser signs in.",
  href: AUCTION_PATH,
};

/** The card for someone who wants to watch and has no one auction to open: the Auctions page. */
export const AUCTIONS_CARD: AuctionAnswer["card"] = {
  slug: "auction",
  name: "Auctions on TapTurf",
  tagline: "Live, upcoming and finished auctions.",
  note: "Public auctions only.",
  href: "/auctions",
};

export function auctionAnswer(kind: AuctionKind): AuctionAnswer {
  return {
    kind,
    summary: "Player auction for your league",
    reply: REPLIES[kind](),
    followups: NEXT.filter(([k]) => k !== kind)
      .slice(0, 3)
      .map(([, text]) => text),
    card: kind === "watch" ? AUCTIONS_CARD : AUCTION_CARD,
  };
}

/** For the model's instructions: what it must never deny, for the phrasings the words above miss. */
export const AUCTION_PROMPT_LINE = `- Player auctions: TapTurf runs them. It has a free IPL-style live player auction for cricket leagues at tapturf.in/auction (team purses, owners bid from their phones or in a hall, final squads to share). Never say TapTurf has no auctions or does not run them. For anything about an auction or bidding for players use intent other, say it is at tapturf.in/auction, and never invent its rules, limits or prices.`;

// ── An auction named in the question ────────────────────────────────────

/** What a player looks for: the Auctions page's own card (lib/auction/browse.ts BrowseAuction), only what is read here. */
export type NamedAuction = { code: string; name: string; status: "setup" | "live" | "done"; paused: boolean; players: number; sold: number; updated: number };

/** Words that say nothing about which auction: the asking, the auction itself, and words in many leagues' names. */
const ASKING = new Set(
  "auction auctions auctioneer live link links watch see show open where wheres is the of a an for our my your to in on at it today now page tapturf app please pls plz bro started start starting going happening running ongoing check find share send me give whats what which when time result results update updates nilami neelami lilav bidding bid bids score status details info".split(" "),
);
const GENERIC = new Set(
  "premier league cup trophy season series tournament cricket box turf super champions championship cricket club team teams players player ipl t10 t20 tennis ball leather night day open mega grand final finals 2025 2026 2027 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 s1 s2 s3 s4 s5".split(" "),
);
const words = (t: string) => norm(t).split(" ").filter(Boolean);

/** Whether the question carries a word that could name one auction, so the list is worth reading. Pure. */
export function namesAnAuction(q: string): boolean {
  return words(q).some((w) => !ASKING.has(w) && !GENERIC.has(w) && w.length >= 3);
}

/**
 * The auctions a question names, best first (at most 3). A name word counts when the question has it whole, or
 * the first 5 letters of a longer one; at least one word that only a few leagues carry (not "premier", "league",
 * "cup" or a number) must be among them, and at least half the question's own words must be in the name. Pure.
 */
export function auctionsNamed(q: string, list: readonly NamedAuction[]): NamedAuction[] {
  const asked = [...new Set(words(q).filter((w) => !ASKING.has(w)))];
  if (!asked.length || !asked.some((w) => !GENERIC.has(w) && w.length >= 3)) return [];
  const hit = (w: string, name: string[]) => name.some((n) => n === w || (w.length >= 5 && n.length >= 5 && n.slice(0, 5) === w.slice(0, 5)));
  const scored = list
    .map((a) => {
      const name = words(a.name);
      const found = asked.filter((w) => hit(w, name));
      // extra: the name's words the question did not have, so "X League" comes before "X League 2" when both match.
      return { a, n: found.length, extra: name.filter((n) => !asked.some((w) => hit(w, [n]))).length, rare: found.some((w) => !GENERIC.has(w) && w.length >= 3) };
    })
    .filter((x) => x.rare && x.n * 2 >= asked.length);
  const rank = (x: NamedAuction) => (x.status === "live" ? 0 : x.status === "setup" ? 1 : 2);
  return scored
    .sort((x, y) => y.n - x.n || x.extra - y.extra || rank(x.a) - rank(y.a) || y.a.updated - x.a.updated)
    .slice(0, 3)
    .map((x) => x.a);
}

const stateWords = (a: NamedAuction) =>
  a.status === "live" ? (a.paused ? "paused" : "live now") : a.status === "setup" ? "not started yet" : "finished";
const soldWords = (a: NamedAuction) => (a.players > 0 && a.status !== "setup" ? ` · ${a.sold} of ${a.players} players sold` : "");

/** The answer for auctions found by name: the best one as the card, the others named in the reply. */
export function namedAuctionAnswer(found: readonly NamedAuction[]): AuctionAnswer & { found: string[] } {
  const [best, ...rest] = found;
  const others = rest.length ? ` Also: ${rest.map((a) => `${a.name} (${stateWords(a)})`).join(", ")}, on TapTurf's Auctions page.` : "";
  return {
    kind: "join",
    summary: best.name,
    reply: `Here it is: ${best.name}, ${stateWords(best)}${soldWords(best)}. Open it below to follow it live.${others}`,
    followups: ["Can owners bid from their phones?", "What is Max Bid?", "How do I run an auction?"],
    card: { slug: "auction", name: best.name, tagline: `${stateWords(best)[0].toUpperCase()}${stateWords(best).slice(1)}${soldWords(best)}`, note: "Opens the auction's own page.", href: `${AUCTION_PATH}/${best.code}` },
    found: found.map((a) => a.code),
  };
}

/**
 * Someone who wants to watch ("How we see live auction"): the auctions that are live right now among the ones the
 * Auctions page lists (public only, so a private one is never named), running before paused and the newest first,
 * at most 3: the first as the card, the others named. None: said plainly, with the Auctions page. Pure.
 */
export function liveAuctionsAnswer(list: readonly NamedAuction[]): AuctionAnswer & { found: string[] } {
  const live = list
    .filter((a) => a.status === "live")
    .sort((x, y) => Number(x.paused) - Number(y.paused) || y.updated - x.updated)
    .slice(0, 3);
  const followups = ["Can owners bid from their phones?", "What is Max Bid?", "How do I run an auction?"];
  const [best, ...rest] = live;
  if (!best)
    return {
      kind: "watch",
      summary: "Auctions live now",
      reply: "No public auction is live on TapTurf right now. Upcoming and finished ones are on TapTurf's Auctions page (tapturf.in/auctions). To watch a private one, open the link its organiser sent you.",
      followups,
      card: AUCTIONS_CARD,
      found: [],
    };
  const others = rest.length ? ` Also: ${rest.map((a) => `${a.name} (${stateWords(a)})`).join(", ")}, on TapTurf's Auctions page (tapturf.in/auctions).` : "";
  return {
    kind: "watch",
    summary: "Auctions live now",
    reply: `${best.name} is ${stateWords(best)}${soldWords(best)}. Open it below to watch.${others}`,
    followups,
    card: { slug: "auction", name: best.name, tagline: `${stateWords(best)[0].toUpperCase()}${stateWords(best).slice(1)}${soldWords(best)}`, note: "Opens the auction's own page.", href: `${AUCTION_PATH}/${best.code}` },
    found: live.map((a) => a.code),
  };
}
