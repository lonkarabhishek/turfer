import { AWARDS_COPY, PLAYER_POINTS } from "./awards";
import type { Points } from "./types";
import { APP_FAQ } from "../appFaq";

/**
 * The questions people ask about a tournament's page, and their answers
 * (the site owner, 8 Dec 2026: "Are the awards at the end of the
 * tournament decided automatically or is it manual? Can you also add FAQ
 * section for tournament pages? And train ai to answer them too"). One
 * list, built from that tournament's own settings (its points, whether it
 * is a series, its playoffs, whether it gives awards), drawn on the page
 * (components/tournament/TournamentFaq.tsx) and said by Ask TapTurf there
 * in the same words (lib/ask/tournament.ts, kind "faq": faqAsked reads
 * which question a message is). Every answer says what the page really
 * does; when a rule changes, change it here and both follow.
 *
 * Pure, relative imports only (npm run test:tournament, faq.test.ts).
 */

/** What an answer depends on. */
export type FaqInput = {
  /** A two-team series: no table, no net run rate, no playoffs. */
  series: boolean;
  points: Points;
  /** Places that go through to the playoffs (0: none). */
  qualify: number;
  /** It gives awards; once: one award a player. */
  awards: boolean;
  once: boolean;
};

export const FAQ_DEFAULT: FaqInput = { series: false, points: { win: 2, tie: 1, nr: 1, loss: 0 }, qualify: 0, awards: false, once: false };

export type FaqId = "points" | "nrr" | "playoffs" | "awards" | "who" | "follow" | "wrong" | "share" | "see" | "own" | "organiser" | "app";
export type FaqItem = { id: FaqId; q: string; a: string; link?: { href: string; label: string } };

export const FAQ_HEADING = "Questions people ask";
export const FAQ_LINE = "How this page works: the table, the awards, who keeps the scores.";

/** What net run rate is, in two sentences: the FAQ's and Ask's own answer to "what is NRR". */
export const NRR_MEANS =
  "Net run rate is the runs a team scores per over minus the runs it concedes per over, across its league matches. It separates teams level on points; a side bowled out is counted as facing its full overs, and a match with no result is left out.";

const pts = (n: number) => `${n} ${n === 1 ? "point" : "points"}`;

/** How the awards are decided: by the scorecards where there are any, and by the organiser's word over them. */
export function awardsAnswer(i: Pick<FaqInput, "awards" | "once">): string {
  if (!i.awards) return "This tournament has no awards set up. Its organiser can add them under Manage, Awards.";
  const P = PLAYER_POINTS;
  return [
    "Both. For matches scored ball by ball on TapTurf, this page works out who leads each award from the scorecards: most runs for the best batter, most wickets for the best bowler, and most catches, stumpings and run outs for the best fielder.",
    `The MVP and the best player overall count all three in points: ${P.run} for a run, ${P.wicket} for a wicket, ${P.field} for a catch, stumping or run out.`,
    `The page says "${AWARDS_COPY.leading}" while matches are still to play and "${AWARDS_COPY.fromScorecards}" once they all are.`,
    "The organiser can name the winner of any award, and a name the organiser gives is the one shown.",
    "A result typed in by hand has no scorecard, so it adds nothing to these, and an award the organiser added themselves is always named by hand.",
    "Each scored match's player of the match is picked from that match's own scorecard.",
    ...(i.once ? ["This tournament gives one award a player: someone named or leading for one award is passed over for the next, the MVP first."] : []),
  ].join(" ");
}

/** The questions for one tournament, in the order the page lists them. */
export function tournamentFaq(i: FaqInput): FaqItem[] {
  const p = i.points;
  const out: FaqItem[] = [];
  if (i.series) {
    out.push({ id: "points", q: "How is the series decided?", a: "On matches won. The series score at the top of this page counts each result, so there is no points table and no net run rate." });
  } else {
    out.push({ id: "points", q: "How is the points table worked out?", a: `A win is ${pts(p.win)}, a tie ${pts(p.tie)}, no result ${pts(p.nr)} and a loss ${pts(p.loss)}. Teams level on points are split by net run rate, then by wins.` });
    out.push({ id: "nrr", q: "What is net run rate (NRR)?", a: NRR_MEANS });
    out.push({
      id: "playoffs",
      q: "Who goes through to the playoffs?",
      a: i.qualify > 0 ? `The top ${i.qualify} of the table go through once every league match is played. The Playoffs part of this page shows who meets whom.` : "This tournament has no playoffs: the team on top of the table when every match is played wins it.",
    });
  }
  out.push({ id: "awards", q: "Are the awards decided automatically?", a: awardsAnswer(i) });
  out.push({ id: "who", q: "Who updates the scores?", a: "The organiser, and anyone the organiser added as a manager or a scorer. A match scored live on TapTurf updates this page by itself, ball by ball. Other results are typed in by them." });
  out.push({ id: "follow", q: "How do I follow a match live?", a: "A match that is being scored shows under Live now at the top of this page, with a link to its ball by ball scorecard. The page keeps itself up to date, so there is nothing to refresh. Following needs no app and no sign-in." });
  out.push({ id: "wrong", q: "A score looks wrong. Who can fix it?", a: "Only the organiser, or a manager or scorer they added, can correct a result. Tell them: once it is corrected the table updates at once, and Activity shows that the result was corrected." });
  out.push({ id: "share", q: "Can I share this tournament?", a: "Yes. Share at the top of this page gives its link. Anyone with the link can follow, with no account." });
  out.push({ id: "see", q: "Who can see this tournament?", a: "Anyone with its link. A tournament its organiser keeps Public can also show on TapTurf's Live page and on its venue's page; a Private one is seen by its link only." });
  out.push({ id: "own", q: "How do I run a tournament like this?", a: "Start one on TapTurf: it takes a sign-in, then you add your teams, and TapTurf makes the fixtures, keeps the table and gives you a page like this one to share.", link: { href: "/tournament/new", label: "Start a tournament" } });
  out.push({ id: "organiser", q: "I'm the organiser. Where do I change things?", a: "Under Manage on this page, on the phone that set the tournament up or signed in with the account it is kept with: the settings, teams, matches, results, awards and the people who help you score." });
  // The site owner, 19 Dec 2026 ("Yes to both"): the app's question on a tournament's page too (lib/appFaq.ts). It stays the last one.
  out.push({ id: "app", q: APP_FAQ.q, a: APP_FAQ.a, link: { href: "/app", label: "The TapTurf app" } });
  return out;
}

/* ------------------------------------------------------------------ */
/* Which question a message is (Ask TapTurf on the tournament's page)   */
/* ------------------------------------------------------------------ */

const AWARD_WORD = /\b(awards?|prizes?|trophies|mvp|best (batter|batsman|bowler|fielder|player)|(player|man|woman) of the (match|tournament|series))\b/;
// "How is the MVP decided", "are awards automatic", "who picks the best bowler": how it is settled, never who it is.
const HOW_SETTLED =
  /\bhow (is|are|was|were|do|does|did|will|would) .{0,60}\b(decided?|chosen|picked|selected|calculated|worked out|given|named|awarded|counted|work|works|get|gets)\b|\b(automatic|automatically|automated|auto|manual|manually|by hand|criteria|basis)\b|\bwho (decides|picks|chooses|selects|names|gives|awards)\b|\b(decided|chosen|picked|selected) by\b|\bpoints? (system|formula)\b|\bhow many points (for|is|does|do)\b/;

const POINTS_HOW =
  /\bhow (is|are|do|does) (the )?(points?( table)?|table|standings|rankings?) .{0,30}\b(work|works|worked out|calculated|decided|counted|made)\b|\bhow (do|does) (the )?(points?|table|standings) work\b|\bpoints? (system|rules?)\b|\btie ?break(er|ers|s)?\b|\b(level|equal|same|tied) (on )?points\b|\bhow many points (for|is|does|do) (a |the )?(win|tie|loss|no result)\b|\bhow is the series decided\b/;

const WHO_UPDATES =
  /\bwho (can|may|is allowed to|gets to|has to|should) (update|score|edit|enter|change|correct|fix|manage|add)\b|\bwho (updates|enters|edits|corrects|manages|keeps|does|is doing|adds) (the |this )?(scores?|results?|scoring|table|tournament|scorecards?)\b|\bwho is (the )?scor(er|ing)\b/;

const WRONG = /\b(scores?|results?|table|points|scorecard|nrr) (is|are|looks?|seems?|was|were) (wrong|incorrect|not right|not correct|mistaken)\b|\bwrong (scores?|results?|points|table)\b|\b(mistake|error) in (the |a |this )?(scores?|results?|table|points|scorecard)\b|\bwho can (fix|correct)\b/;

const FOLLOW =
  /\bhow (do|can|to|should) (i |we |you |one )?(follow|watch|see|track|view) (it|this|the|a|live|matches|scores?)\b|\b(do|does|will) (i|we|one|you) need (an? |the |to )?(app|account|login|log in|sign in|sign up|download|install)\b|\bneed to (sign|log) ?(in|up)\b|\bwhere (can|do) (i|we) (watch|follow|see) (it |this |the )?(live|match|matches|scores?)\b/;

const SHARE = /\b(share|forward) (this|the|it)\b|\bhow (do|can|to) (i |we )?share\b|\bcan (i|we) share\b|\b(link|url) (for|to|of) (this|the) (tournament|league|series|cup|page)\b|\b(send|invite) .{0,20}\b(link|friends|team ?mates|players|family)\b/;

const SEE = /\bwho can (see|view|watch|find|open) (this|the|it)\b|\bis (this|it|the)( tournament| league| series| cup| page)? (public|private|visible|hidden|listed|on google|searchable)\b|\b(public or private|private or public)\b|\bcan (anyone|everyone|people|others) (see|view|watch|find) (this|it|the)\b/;

const OWN =
  /\b(my|our) own (tournament|league|series|cup)\b|\b(create|start|host|organi[sz]e|run|make|set up|setup) (a|an|another|one|my|our|new) (new |own |similar )?(tournament|league|series|cup)\b|\btournament like this\b|\bhow (do|can) (i|we) (run|host|organi[sz]e|start|create) (one|a tournament|a league|a series)\b/;

const ORGANISER = /\b(i am|i'm|im|we are|we're) (the |an? )?(organi[sz]er|host|admin|owner)s?\b.{0,60}\b(where|how|change|edit|manage|settings?)\b|\bwhere (is|are|do i find) (the )?(manage|settings|organi[sz]er)('s)? ?(tab|page|section|options?|settings?|controls?)?\b/;

// "Is there an app", "the TapTurf app", "on the App Store": the app's own question. Read last, so "do I need an app to follow" keeps its answer (no).
const APP = /\bis there (an?|any|a tapturf|a mobile|an android|an iphone) app\b|\b(tapturf|android|iphone|ios) app\b|\b(app|play) store\b/;

/**
 * Which of the page's questions a message is, or null. `t`: the message
 * lower-cased with its spaces collapsed (lib/ask/liveKind.ts normAsk).
 * Only the "how does it work" questions: "who is the MVP" is not one (the
 * scorecards answer it), "how is the MVP decided" is. "own": read before
 * the organiser's "how do I change it" is; the rest after.
 */
export function faqAsked(t: string): FaqId | null {
  if (OWN.test(t)) return "own";
  if (AWARD_WORD.test(t) && HOW_SETTLED.test(t)) return "awards";
  if (POINTS_HOW.test(t)) return "points";
  if (WRONG.test(t)) return "wrong";
  if (WHO_UPDATES.test(t)) return "who";
  if (FOLLOW.test(t)) return "follow";
  if (SHARE.test(t)) return "share";
  if (SEE.test(t)) return "see";
  if (ORGANISER.test(t)) return "organiser";
  if (APP.test(t)) return "app";
  return null;
}

/** The answer to one of the page's questions for this tournament; the awards' for a question this tournament does not list (a series has no table to explain). */
export function faqAnswer(id: FaqId, i: FaqInput): string {
  const list = tournamentFaq(i);
  const item = list.find((x) => x.id === id) ?? list.find((x) => x.id === "points");
  return item ? item.a : "";
}
