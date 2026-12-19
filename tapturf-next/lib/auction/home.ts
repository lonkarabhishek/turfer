import { AUCTIONS_A_MONTH } from "./quota";
import { MAX_PLAYERS, MAX_SQUAD, MAX_TEAMS } from "./types";
import { APP_FAQ } from "../appFaq";

/**
 * The player auction's front door (/auction) in words: the page's title and
 * description, the questions it answers and its structured data (the site
 * owner, 7 Dec 2026: "i dont think Auction is on google yet. Can we make a
 * nice seo for auction page"). One place, so what search engines are told
 * is exactly what the page says: the FAQ here is the FAQ on the page, and
 * every number is the auction's own limit. The words follow the house's
 * rules: nothing is paid on TapTurf, no invented numbers or hurry. Pure,
 * relative imports only (npm run test:auction).
 */

export const AUCTION_URL = "https://www.tapturf.in/auction";
/** The page's own name, in the breadcrumb and the application's entry. */
export const AUCTION_NAME = "Cricket Player Auction";

export const AUCTION_TITLE = "Cricket Player Auction App: Free Online Live Auction";
export const AUCTION_DESCRIPTION =
  "Run an IPL-style player auction for your cricket tournament, free: team purses, live bids from owners' phones, a big screen for the hall and squads to share.";

export const AUCTION_FAQ: readonly { q: string; a: string }[] = [
  // The second sentence is the site owner's (11 Dec 2026, "Yes add it"): free is true for what every account has a month, and more may cost.
  { q: "Is it free?", a: `Yes. Setting up an auction, running it and sharing the results are all free. Every account can start ${AUCTIONS_A_MONTH} auctions a month; if you need more, email us and we may ask a reasonable amount.` },
  { q: "Is real money involved?", a: "No. Purses are play money to keep the auction fair. Nothing is paid on TapTurf." },
  { q: "Is there an app to install?", a: "No. It runs in the browser on any phone, laptop or projector, so nobody has to download anything." },
  {
    q: "Can we run an IPL-style auction for a box cricket or turf league?",
    a: "Yes. It works for any league that picks its teams by bidding: box cricket, turf cricket, tennis-ball and leather-ball tournaments, society and office leagues. Set the purse, the base price and the squad size your league uses.",
  },
  { q: "How many teams and players can an auction have?", a: `Up to ${MAX_TEAMS} teams and ${MAX_PLAYERS} players, with squads of up to ${MAX_SQUAD}.` },
  { q: "Do owners need an account?", a: "No, just their link. Each owner opens their own link on their phone and bids for their team. Only the organiser signs in, to start the auction." },
  { q: "Can we run it in a hall with paddles?", a: "Yes. Pick \"In the room\" when you set it up: owners raise a paddle or a hand and your desk records each bid. Put the big screen on a projector so the whole hall sees the highest bid and the clock." },
  { q: "Can players register themselves?", a: "Yes. Share the registration link: players sign in, then put in their name, role, numbers and a photo. Each one waits for your yes before it shows. You can also add players by hand or from a sheet." },
  { q: "Can a team keep players before the auction?", a: "Yes. Mark a player as pre-selected for a team and they start in that squad, with the price you set taken from the team's purse." },
  { q: "Can a team's owner also play?", a: "Yes. Mark the owner as also playing and they are listed first in their team's squad, without using a squad place or any of the purse." },
  { q: "What do we get at the end?", a: "Every team's final squad with what each player went for, reports you can download, and posters to share." },
  { q: "What happens after the auction?", a: "Start the tournament on TapTurf with the same teams: fixtures, a points table and live ball by ball scoring, with each squad's names ready in the scorer." },
  // The site owner, 19 Dec 2026 ("Yes to both"): the app's question here too (lib/appFaq.ts). It stays the last one.
  APP_FAQ,
];

/** "An auction for your own league": the page's plain account of who it is for and how the night goes. */
export const AUCTION_LEAGUE = {
  eyebrow: "For local leagues",
  title: "An IPL-style auction for your own cricket league",
  paras: [
    "Box cricket, turf cricket, tennis-ball or leather-ball: if your tournament picks its teams by bidding, this runs the night. Give every team a purse, set a base price, and bring the players up one at a time.",
    "In a hall, your desk records each bid as owners raise a hand, and the projector shows the highest bid and the clock. Online, every owner bids from their own phone on their own link, from wherever they are.",
  ],
  // The last paragraph carries the links on the page (components/auction/AuctionHome.tsx).
  after: "When the hammer comes down for the last time, every squad is final. Share the squads and posters, download the reports, then",
} as const;

/**
 * Clips from a real auction night, on the page right under the hero (the
 * site owner, 13 Dec 2026, of two videos from his phone: "Can we add these
 * videos to our auction page as a testimonial?", and of the real people in
 * them, "Show them as they are"). The league ran its auction on TapTurf on
 * 10 Dec 2026 (its row in production says so). Nobody in them speaks about
 * TapTurf, so the words say what the clips are and never quote anyone. The
 * files are public/auction/clips/<key>.mp4 with a still of the same name
 * (.webp), re-encoded with the phone's own tags taken off; the test checks
 * each is there, small, and that the folder holds nothing else. Only clips
 * the site owner supplies go here, and only on his word about who is in them.
 */
export const AUCTION_CLIPS_DIR = "/auction/clips";
export const AUCTION_NIGHT = {
  eyebrow: "From a real auction",
  title: "Auction night at Yuva Girls Cricket Premier League 3.0",
  line: "The league ran its player auction on TapTurf in December 2026, with the big screen up in the hall. Two short clips from the night, with the room's sound.",
  clips: [
    { key: "yuva-hall", caption: "The hall, as the next player comes up", seconds: 19 },
    { key: "yuva-big-screen", caption: "The big screen, as the bids come in", seconds: 9 },
  ],
} as const;
export type AuctionClip = (typeof AUCTION_NIGHT.clips)[number];
export const clipFiles = (c: AuctionClip) => ({ video: `${AUCTION_CLIPS_DIR}/${c.key}.mp4`, still: `${AUCTION_CLIPS_DIR}/${c.key}.webp` });
/** "0:19": how long a clip runs, on its still. */
export const clipLength = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/** The page's structured data: where it sits, what it is (a free web application) and the questions the page itself answers. */
export function auctionJsonLd(): object[] {
  return [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "TapTurf", item: "https://www.tapturf.in" },
        { "@type": "ListItem", position: 2, name: AUCTION_NAME, item: AUCTION_URL },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: `TapTurf ${AUCTION_NAME}`,
      url: AUCTION_URL,
      description: AUCTION_DESCRIPTION,
      applicationCategory: "SportsApplication",
      operatingSystem: "Any",
      isAccessibleForFree: true,
      offers: { "@type": "Offer", price: "0", priceCurrency: "INR" },
      publisher: { "@type": "Organization", name: "TapTurf", url: "https://www.tapturf.in", areaServed: { "@type": "Country", name: "India" } },
    },
    // FAQ schema mirrors the visible questions on the page, nothing hidden.
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: AUCTION_FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
    },
  ];
}
