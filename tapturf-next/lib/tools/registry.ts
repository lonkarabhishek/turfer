/**
 * The free tools under /tools. One list drives the hub, the footer link,
 * the sitemap, related-tool links and each page's metadata.
 */

export type ToolSlug = "cricket-nrr-calculator" | "cricket-toss" | "cricket-scorecard-maker" | "cricket-live-scorer" | "turf-session" | "live-scoreboard" | "cricket-tournament-scorer" | "cricket-team-generator" | "match-expense-splitter" | "umpire-counter";

export type ToolDef = {
  slug: ToolSlug;
  /** GA4 event parameter. */
  key: string;
  name: string;
  /** One line for the hub card. */
  tagline: string;
  /** <title>. */
  title: string;
  /** Meta description, about 140 to 160 characters. */
  description: string;
  /** Visible H1. */
  h1: string;
  /** The one product CTA under the result. */
  cta: { label: string; href: string };
  related: ToolSlug[];
  /** Last real change to the page, the shared ToolPage shell included (YYYY-MM-DD), for the sitemap's lastmod. */
  updated: string;
};

export const TOOLS_BASE = "https://www.tapturf.in/tools";

export const TOOLS: ToolDef[] = [
  {
    slug: "cricket-nrr-calculator",
    updated: "2026-10-21",
    key: "nrr_calculator",
    name: "Cricket NRR Calculator",
    tagline: "Calculate net run rate instantly.",
    title: "Cricket NRR Calculator - Free Net Run Rate Calculator | TapTurf",
    description:
      "Free cricket NRR calculator. Enter runs and overs for both sides and get run rate, opponent run rate and net run rate, with cricket overs like 5.3 handled correctly.",
    h1: "Cricket NRR Calculator",
    cta: { label: "Find a cricket turf near you", href: "/sport/box-cricket" },
    related: ["cricket-tournament-scorer", "cricket-scorecard-maker"],
  },
  {
    slug: "cricket-toss",
    updated: "2026-10-22",
    key: "toss",
    name: "Cricket Toss",
    tagline: "Flip a coin for your cricket match.",
    title: "Cricket Toss Coin Online: Flip Heads or Tails Free | TapTurf",
    description:
      "Cricket toss coin online. Call heads or tails, tap Flip and see who bats first in one second. Free, works one-handed on your phone, no sign-up and no app.",
    h1: "Cricket Toss Coin Online",
    cta: { label: "Find a turf for your next match", href: "/turf-near-me" },
    related: ["cricket-team-generator", "cricket-live-scorer"],
  },
  {
    slug: "cricket-scorecard-maker",
    updated: "2026-10-21",
    key: "scorecard_maker",
    name: "Cricket Scorecard Maker",
    tagline: "Create and share match result cards.",
    title: "Cricket Scorecard Maker - Create Match Scorecards Free | TapTurf",
    description:
      "Make a clean cricket match result card in seconds. Add scores, overs, result, player of the match and venue, then download a PNG or share it to WhatsApp.",
    h1: "Cricket Scorecard Maker",
    cta: { label: "Find your next cricket turf", href: "/sport/box-cricket" },
    related: ["cricket-live-scorer", "cricket-tournament-scorer"],
  },
  {
    slug: "cricket-live-scorer",
    updated: "2026-10-21",
    key: "live_scorer",
    name: "Live Cricket Scorer",
    tagline: "Score ball by ball, see every stat live.",
    title: "Live Cricket Scorer - Free Ball by Ball Scoring App | TapTurf",
    description:
      "Free ball by ball cricket scorer and live cricket scoring app for box cricket. One tap a ball, then see the scorecard, run rates, graphs and WhatsApp updates.",
    h1: "Live Cricket Scorer",
    cta: { label: "Find a box cricket turf near you", href: "/sport/box-cricket" },
    related: ["cricket-scorecard-maker", "cricket-toss", "cricket-team-generator"],
  },
  {
    slug: "turf-session",
    updated: "2026-11-06",
    key: "turf_session",
    name: "Turf Session Scorer",
    tagline: "Every match of your turf slot, one running result.",
    // Plain, for the site owner's approval (45 characters; 150 for the description).
    title: "Turf Session Scorer for Box Cricket | TapTurf",
    description: "Score every match of your box cricket slot on one phone: ball by ball or just the final score, the running result, and a summary to share on WhatsApp.",
    h1: "Turf Session Scorer",
    cta: { label: "Find a box cricket turf near you", href: "/sport/box-cricket" },
    related: ["cricket-live-scorer", "cricket-team-generator"],
  },
  {
    slug: "live-scoreboard",
    updated: "2026-10-21",
    key: "live_scoreboard",
    name: "Live Scoreboard",
    tagline: "Live score for football, badminton and more.",
    title: "Live Scoreboard for Football, Badminton, Basketball & More | TapTurf",
    // No live link promise here: the page hides live links when the server has no write key.
    description:
      "Free live scoreboard for football, badminton, basketball, volleyball, pickleball, tennis and more. Tap to score on your phone and share it on WhatsApp.",
    h1: "Live Scoreboard",
    cta: { label: "Find a turf or court near you", href: "/turfs" },
    related: ["cricket-team-generator", "cricket-toss", "cricket-live-scorer"],
  },
  {
    slug: "cricket-tournament-scorer",
    updated: "2026-11-01",
    key: "tournament_scorer",
    name: "Cricket Tournament Manager",
    tagline: "Run a league: results, points and NRR.",
    title: "Cricket Tournament Management: Points Table & NRR | TapTurf",
    description:
      "Free cricket tournament management and scorer for leagues, tri-series and round robins. Enter each result for a live points table with NRR. No sign-up.",
    h1: "Cricket Tournament Management & Scorer",
    cta: { label: "Find a turf for your tournament", href: "/sport/box-cricket" },
    related: ["cricket-nrr-calculator", "cricket-scorecard-maker"],
  },
  {
    slug: "cricket-team-generator",
    updated: "2026-10-21",
    key: "team_generator",
    name: "Cricket Team Generator",
    tagline: "Split players into teams instantly.",
    title: "Cricket Team Generator - Split Players Into Teams Free | TapTurf",
    description:
      "Paste player names and split them into 2, 3 or 4 cricket teams at random, or balanced by a quick 1 to 5 rating. Regenerate until it feels fair, then copy the teams.",
    h1: "Cricket Team Generator",
    cta: { label: "Teams ready? Find a turf", href: "/sport/box-cricket" },
    related: ["cricket-toss", "cricket-live-scorer"],
  },
  {
    // 1 Dec 2026. Its uses are not counted for the admin or for medals (lib/tools/usage.ts COUNTED_TOOLS has no "expense_splitter": that list is also the database's).
    slug: "match-expense-splitter",
    updated: "2026-12-01",
    key: "expense_splitter",
    name: "Match Expense Splitter",
    tagline: "Split the turf, balls and water between players.",
    title: "Match Expense Splitter - Split Turf Costs Free | TapTurf",
    description:
      "Add how many played and what each person paid for the turf, balls or water. See what every player owes and who pays whom, then share the summary on WhatsApp. Free.",
    h1: "Match Expense Splitter",
    cta: { label: "Next match? Find a turf", href: "/turfs" },
    related: ["cricket-team-generator", "cricket-toss"],
  },
  {
    // 2 Dec 2026. Like the splitter, its uses are not counted for the admin or for medals, and nothing tapped in it leaves the phone.
    slug: "umpire-counter",
    updated: "2026-12-02",
    key: "umpire_counter",
    name: "Umpire Counter",
    tagline: "Count balls, overs and wickets with one thumb.",
    title: "Umpire Counter - Free Cricket Ball & Over Counter | TapTurf",
    description:
      "Free cricket umpire counter. Count balls, overs, wickets, wides and no-balls with one thumb, undo a slip and show every tap with its time. Works offline.",
    h1: "Umpire Counter",
    cta: { label: "Find a turf for your next match", href: "/turfs" },
    related: ["cricket-live-scorer", "cricket-toss"],
  },
];

export function toolBySlug(slug: string): ToolDef | undefined {
  return TOOLS.find((t) => t.slug === slug);
}

export function toolPath(slug: ToolSlug): string {
  return `/tools/${slug}`;
}
