import type { ToolSlug } from "./registry";

// Relative imports only, so the tools' tests run this (lib/tools/sportBoards.test.ts).

/**
 * A page of its own for each sport the Live Scoreboard scores (the site
 * owner, 1 Dec 2026: "our different sports scorecards arent visible clearly
 * like our cricket one, can we make sure that all our live scoring tools
 * are visible? To google and players as well?"). Cricket always had its
 * own page (/tools/cricket-live-scorer); football, badminton and the rest
 * shared one, /tools/live-scoreboard, so nobody searching for a badminton
 * scoreboard, and no player on a badminton page, was shown one.
 *
 * Each page here is the same scoreboard opened on its sport
 * (app/tools/[board]/page.tsx), with that sport's own words: what the
 * board does and which rules it follows, every sentence true of
 * lib/board's engines (they are the Live Scoreboard page's own, sport by
 * sport). Change a rule there and change its sentence here.
 */

export type BoardSportId = "football" | "basketball" | "volleyball" | "badminton" | "pickleball" | "tennis" | "table-tennis" | "padel";

export type SportBoard = {
  slug: string;
  sport: BoardSportId;
  /** "Football Scoreboard". */
  name: string;
  icon: string;
  /** One line for a card. */
  tagline: string;
  title: string;
  description: string;
  intro: string;
  /** How it is scored, in order. */
  how: { title: string; body: string }[];
  faq: { q: string; a: string }[];
  related: ToolSlug[];
  /** Last real change to the page (YYYY-MM-DD), for the sitemap. */
  updated: string;
};

const UPDATED = "2026-12-01";
const title = (name: string) => `${name} Online: Free Score Keeper | TapTurf`;
const SAVED = { q: "Is my match saved?", a: "Every tap is saved in your browser as you score, so a reload, a dead screen or closing the tab loses nothing. Open the page again and the match carries on. No account is needed to keep score." };
const WRONG = { q: "What if I tap the wrong side?", a: "Tap Undo. It takes back the last tap, and you can keep tapping it as far back as you need. Undid one too many? Redo puts it back." };
const RALLY = "Pick who serves, then tap the half of the screen on the side that won the rally. The board does the rest: game points, who serves next and from which court, and when to change ends. When a game ends it asks before starting the next one, so an extra tap never scores in the new game.";

export const SPORT_BOARDS: SportBoard[] = [
  {
    slug: "football-scoreboard",
    sport: "football",
    name: "Football Scoreboard",
    icon: "⚽",
    tagline: "Goals, a match clock and penalties.",
    title: title("Football Scoreboard"),
    description: "Keep a football or futsal score on your phone: tap Goal for each team, with a match clock, stoppage time, cards and a penalty shootout. Free, no sign-up.",
    intro: "Keep score of a football or futsal match on your phone. Tap Kick off, then Goal under the team that scored: the clock, the halves and the minute of each goal are kept for you.",
    how: [
      { title: "Goals, with the minute", body: "Tap Kick off to start the clock, then Goal under the team that scored. Penalty and own goal sit right under it, and yellow and red cards if you turn them on. Each goal gets its minute from the clock, and you can add the scorer's name after the tap without holding up the game." },
      { title: "The clock and the shootout", body: "The clock counts up from kick off and shows stoppage time after each half, so a goal in the 2nd half of 2 x 20 shows as 27'. Pause and Resume as the game stops, and Set time puts the clock to what the referee says. Level at full time? Turn on penalties and score the shootout kick by kick." },
    ],
    faq: [{ q: "Can it score 5 a side and futsal?", a: "Yes. Set the length of each half to what you play, 2 x 20 or anything else, and the clock and stoppage time follow it." }, WRONG, SAVED],
    related: ["live-scoreboard", "cricket-toss"],
    updated: UPDATED,
  },
  {
    slug: "basketball-scoreboard",
    sport: "basketball",
    name: "Basketball Scoreboard",
    icon: "🏀",
    tagline: "+2, +3, free throws, fouls and a game clock.",
    title: title("Basketball Scoreboard"),
    description: "Keep a basketball score on your phone: +2, +3 and free throws, quarters or halves on a countdown clock, team fouls and timeouts, or pickup to 21 and 3x3. Free.",
    intro: "Keep score of a basketball game on your phone. Tap +2, +3 or a free throw for each team, with the game clock, team fouls and timeouts beside the score.",
    how: [
      { title: "Full games, pickup and 3x3", body: "Play quarters or halves on a countdown clock, a pickup game to 21 with no clock, or 3x3. Tap +2, +3 or a free throw for each team. Pause and Resume as the game stops, and Set time puts the clock to what the referee says." },
      { title: "Fouls, timeouts and overtime", body: "Count team fouls and timeouts as they happen, and the board says when a team is in the bonus: after 4 team fouls in a quarter, as FIBA has it. A tie at the end goes to a 5 minute overtime." },
    ],
    faq: [{ q: "Does it work for a half court pickup game?", a: "Yes. Choose the pickup game to 21, which has no clock, or 3x3." }, WRONG, SAVED],
    related: ["live-scoreboard", "cricket-team-generator"],
    updated: UPDATED,
  },
  {
    slug: "volleyball-scoreboard",
    sport: "volleyball",
    name: "Volleyball Scoreboard",
    icon: "🏐",
    tagline: "Rally by rally, sets to 25.",
    title: title("Volleyball Scoreboard"),
    description: "Keep a volleyball score on your phone: one tap a rally, sets to 25 and a deciding set to 15, who serves next and when to change ends. Free, no sign-up.",
    intro: "Keep score of a volleyball match on your phone. One tap for each rally, and the board counts the sets, says who serves next and when to change ends.",
    how: [
      { title: "One tap a rally", body: RALLY },
      { title: "Sets as FIVB plays them", body: "Sets go to 25 and the deciding set to 15, each won by two clear points. Swap sides turns the screen round when the teams change ends." },
    ],
    faq: [{ q: "Which rules does it follow?", a: "FIVB's: sets to 25, the deciding set to 15, two points clear. The common turf and club choices are one tap away when you set the match up." }, WRONG, SAVED],
    related: ["live-scoreboard", "cricket-team-generator"],
    updated: UPDATED,
  },
  {
    slug: "badminton-scoreboard",
    sport: "badminton",
    name: "Badminton Scoreboard",
    icon: "🏸",
    tagline: "To 21, with the right server and court.",
    title: title("Badminton Scoreboard"),
    description: "Keep a badminton score on your phone: one tap a rally, games to 21 with the 30-point cap, who serves from which court and when to change ends. Free.",
    intro: "Keep score of a badminton match on your phone, singles or doubles. One tap for each rally, and the board says who serves, from which court, and when the game is won.",
    how: [
      { title: "One tap a rally", body: RALLY },
      { title: "Games as BWF plays them", body: "Games go to 21, two points clear, and at 29-all the 30th point wins. The newer 15-point games capped at 21 are there too if your club plays them. Swap sides turns the screen round when the players change ends." },
    ],
    faq: [{ q: "Does it know who should serve?", a: "Yes. Pick who serves first and the board follows the rallies from there: who serves next and from which court." }, WRONG, SAVED],
    related: ["live-scoreboard", "cricket-toss"],
    updated: UPDATED,
  },
  {
    slug: "pickleball-scoreboard",
    sport: "pickleball",
    name: "Pickleball Scoreboard",
    icon: "🏓",
    tagline: "Side outs and the three-number score, called for you.",
    title: title("Pickleball Scoreboard"),
    description: "Keep a pickleball score on your phone: side-out scoring with the 0-0-2 start or rally scoring, the score called like 4-2-1, side outs and the second server. Free.",
    intro: "Keep score of a pickleball game on your phone. Tap the side that won the rally and the board calls the score as the server should, side outs and second server included.",
    how: [
      { title: "The score, called as the server calls it", body: "Tap the half of the screen on the side that won the rally. The board calls the score the way the server should, like 4-2-1, and works out side outs and the second server." },
      { title: "Side-out or rally scoring", body: "Play side-out scoring with the 0-0-2 start, or rally scoring if that is your group's game. When a game ends the board asks before starting the next one, so an extra tap never scores in the new game." },
    ],
    faq: [{ q: "What does 4-2-1 mean?", a: "The serving side's score, the receiving side's score, and which server of the pair is serving. The board shows all three so the server can call it out." }, WRONG, SAVED],
    related: ["live-scoreboard", "cricket-team-generator"],
    updated: UPDATED,
  },
  {
    slug: "tennis-scoreboard",
    sport: "tennis",
    name: "Tennis Scoreboard",
    icon: "🎾",
    tagline: "15, 30, 40, deuce and tiebreaks, counted for you.",
    title: title("Tennis Scoreboard"),
    description: "Keep a tennis score on your phone: 15, 30, 40 and deuce counted for you, tiebreaks at 6-all, no-ad points and a match tiebreak if you play them. Free.",
    intro: "Keep score of a tennis match on your phone. Tap the side that won the point and the board counts 15, 30, 40 and deuce, the games, the sets and the tiebreaks.",
    how: [
      { title: "Points, games and sets", body: "Pick who serves, then tap the half of the screen on the side that won the point. The board counts 15, 30, 40 and deuce for you, and says who serves next and when to change ends." },
      { title: "Tiebreaks and no-ad", body: "Tiebreaks at 6-all, no-ad scoring and a match tiebreak in place of a deciding set are each one choice when you set the match up." },
    ],
    faq: [{ q: "Can it score a match tiebreak instead of a third set?", a: "Yes. Turn on the match tiebreak when you set the match up." }, WRONG, SAVED],
    related: ["live-scoreboard", "cricket-toss"],
    updated: UPDATED,
  },
  {
    slug: "table-tennis-scoreboard",
    sport: "table-tennis",
    name: "Table Tennis Scoreboard",
    icon: "🏓",
    tagline: "To 11, serve every two points.",
    title: title("Table Tennis Scoreboard"),
    description: "Keep a table tennis score on your phone: one tap a point, games to 11, serve changing every 2 points and every point from 10-all, as ITTF plays it. Free.",
    intro: "Keep score of a table tennis match on your phone. One tap for each point, and the board says whose serve it is and when the game is won.",
    how: [
      { title: "One tap a point", body: RALLY },
      { title: "Games as ITTF plays them", body: "Games go to 11, two points clear. The serve changes every 2 points, and every point from 10-all. Swap sides turns the screen round when the players change ends." },
    ],
    faq: [{ q: "Does it change the server for me?", a: "Yes: every 2 points, and every point from 10-all." }, WRONG, SAVED],
    related: ["live-scoreboard", "cricket-toss"],
    updated: UPDATED,
  },
  {
    slug: "padel-scoreboard",
    sport: "padel",
    name: "Padel Scoreboard",
    icon: "🎾",
    tagline: "Tennis scoring with the star point.",
    title: title("Padel Scoreboard"),
    description: "Keep a padel score on your phone: 15, 30, 40 and deuce counted for you, tiebreaks, and the golden or star point at deuce. Free, no sign-up.",
    intro: "Keep score of a padel match on your phone. Tap the side that won the point and the board counts the points, games and sets, with the star point at deuce.",
    how: [
      { title: "Points, games and sets", body: "Pick who serves, then tap the half of the screen on the side that won the point. The board counts 15, 30, 40 and deuce for you, says who serves next and when to change ends." },
      { title: "The star point", body: "Padel uses the 2026 star point by default; the golden point and tiebreaks are there when you set the match up." },
    ],
    faq: [{ q: "Golden point or star point?", a: "The board uses the 2026 star point unless you choose otherwise when you set the match up." }, WRONG, SAVED],
    related: ["live-scoreboard", "cricket-team-generator"],
    updated: UPDATED,
  },
];

export const sportBoardBySlug = (slug: string): SportBoard | undefined => SPORT_BOARDS.find((b) => b.slug === slug);
export const sportBoardPath = (b: Pick<SportBoard, "slug">): string => `/tools/${b.slug}`;

/** Where a sport page (/sport/<slug>, lib/sports.ts) sends someone who wants to keep score: that sport's own scorer. */
const SPORT_PAGE_SCORER: Record<string, { href: string; label: string }> = {
  cricket: { href: "/tools/cricket-live-scorer", label: "Live Cricket Scorer" },
  "box-cricket": { href: "/tools/cricket-live-scorer", label: "Live Cricket Scorer" },
  "cricket-nets": { href: "/tools/cricket-live-scorer", label: "Live Cricket Scorer" },
  futsal: { href: "/tools/football-scoreboard", label: "Football Scoreboard" },
  ...Object.fromEntries(SPORT_BOARDS.map((b) => [b.sport, { href: `/tools/${b.slug}`, label: b.name }])),
};
export const scorerForSport = (sportSlug: string): { href: string; label: string } | null => SPORT_PAGE_SCORER[sportSlug] ?? null;
