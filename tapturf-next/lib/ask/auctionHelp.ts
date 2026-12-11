import { AUCTION_FAQ, AUCTION_NAME } from "../auction/home";
import { QUOTA_COPY, moreExample } from "../auction/quota";

/**
 * Ask TapTurf on player auctions (the site owner, 9 Dec 2026, of a player
 * who typed "Auction" and then "Do auction" and was told twice by the model
 * that "Auctions aren't something TapTurf runs"). A question about an
 * auction is answered here, by the route, on any page, before the sentence
 * is read and never by the model: what the auction is and where it starts,
 * or the answer the auction's own page gives to the same question
 * (lib/auction/home.ts AUCTION_FAQ, lib/auction/quota.ts), with one card
 * to /auction. Ask does not look an auction up: its organiser shares its
 * links, and a public one is on the Auctions page (lib/auction/browse.ts).
 *
 * Pure, relative imports only (npm run test:ask).
 */

export type AuctionKind = "start" | "cost" | "more" | "money" | "join" | "register" | "size" | "hall" | "app" | "account" | "keep" | "end" | "after";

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
  ["more", /\b(?:more than (?:2|two)|more auctions?|third auction|3rd auction|another auction|how many auctions|auctions? (?:a|per) month|monthly limit|limit)\b/],
  ["cost", /\b(?:free|cost|costs|price|pricing|charges?|fees?|paid|pay|how much|kitna|kitne|paisa|paise|rupees?)\b/],
  ["size", /\b(?:how many (?:teams?|players?)|max(?:imum)? (?:teams?|players?)|number of (?:teams?|players?)|squad size|team limit|player limit|kitni teams?|kitne players?)\b/],
  ["register", /\b(?:register\w*|registration|sign ?up|signup|enrol\w*|add (?:the |our |my )?players?|players? list|from a sheet|excel)\b/],
  ["keep", /\b(?:retain\w*|retention|pre ?select\w*|keep (?:a |some |our |their )?players?|icon players?)\b/],
  ["hall", /\b(?:hall|paddles?|projector|big screen|offline|in person|in the room|on stage)\b/],
  ["app", /\b(?:install|download|play ?store|app store|apk|is there an app)\b/],
  ["account", /\b(?:account|accounts|login|log in|sign in|signin)\b/],
  ["after", /\b(?:after (?:the |an |our )?auction|what happens next|what next|fixtures?|points table|start the tournament)\b/],
  ["end", /\b(?:results?|final squads?|reports?|posters?|at the end)\b/],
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
  for (const [kind, re] of KINDS) if (re.test(text)) return kind;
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

const REPLIES: Record<AuctionKind, () => string> = {
  start: () => AUCTION_LEAD,
  cost: () => `${faq("Is it free?")} For example, ${moreExample()}. The address is ${AUCTION_EMAIL}.`,
  more: () => `${QUOTA_COPY.rule} ${QUOTA_COPY.why} ${QUOTA_COPY.more} The address is ${AUCTION_EMAIL}.`,
  money: () => faq("Is real money involved?"),
  join: () => AUCTION_JOIN,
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
  ["cost", "Is the auction free?"],
  ["size", "How many teams and players?"],
  ["register", "Can players register themselves?"],
  ["hall", "Can we run it in a hall?"],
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

export function auctionAnswer(kind: AuctionKind): AuctionAnswer {
  return {
    kind,
    summary: "Player auction for your league",
    reply: REPLIES[kind](),
    followups: NEXT.filter(([k]) => k !== kind)
      .slice(0, 3)
      .map(([, text]) => text),
    card: AUCTION_CARD,
  };
}

/** For the model's instructions: what it must never deny, for the phrasings the words above miss. */
export const AUCTION_PROMPT_LINE = `- Player auctions: TapTurf runs them. It has a free IPL-style live player auction for cricket leagues at tapturf.in/auction (team purses, owners bid from their phones or in a hall, final squads to share). Never say TapTurf has no auctions or does not run them. For anything about an auction or bidding for players use intent other, say it is at tapturf.in/auction, and never invent its rules, limits or prices.`;
