import type { Resolved } from "./standings";
import type { Op } from "./types";

/**
 * Scoring a tournament without fighting it (the site owner, 10 Dec 2026:
 * "the scorer who doing our scoring for tournament its little hard to
 * start matches from tournaments or move the fixtures around. Also,
 * linking should be super simple for the scorer"). The night before, a
 * match set up wrongly had to be taken out and added again to be started
 * afresh, three times for one match; Move up and Move down sat behind the
 * pencil and moved nothing a follower could see across rounds; and a
 * scorecard already being scored could not be put on a match at all.
 *
 * This file is the rules and every word of what the page now offers
 * whoever may score: the match to score next, at the top; starting a
 * linked match again with a new scorecard; putting one of your own live
 * scorecards on a match; and two matches exchanging places. Nothing here
 * is a new kind of change: each is the changes the tournament already
 * takes (live_link, live_unlink, fixture_edit, fixture_order), so the
 * database is as it was. Pure, relative imports only, tested in
 * scoring.test.ts (npm run test:tournament).
 */

/** A match's two teams are known, so it can be scored. */
export const playable = (r: Resolved): boolean => r.home !== null && r.away !== null;

/** Being scored right now: its scorecard is live and still taking updates. */
export const beingScored = (r: Resolved): boolean => r.state === "live" && !!r.live && !r.live.closed;

/** Its scorecard stopped part of the way (no update for two hours). */
export const stalled = (r: Resolved): boolean => r.state === "live" && !!r.live?.closed;

/** Not started: no result, and no scorecard that has a score. */
export const notStarted = (r: Resolved): boolean => r.state === "scheduled" && !r.fixture.result;

/**
 * What starting to score this match would be: "start" for one with no
 * scorecard on it, "again" for one that has a scorecard and no result yet
 * (a new scorecard takes the old one's place on the match; the old
 * scorecard itself is not touched), null where there is nothing to start
 * (teams not known, a result typed in, or finished from its scorecard:
 * unlink that first).
 */
export function startKind(r: Resolved): "start" | "again" | null {
  if (!playable(r) || r.fixture.result || r.state === "done") return null;
  return r.fixture.live ? "again" : "start";
}

/** The scorer's desk: what is being scored, what stopped part of the way, and the match to score next, in the list's own order. */
export type Desk = { live: Resolved[]; paused: Resolved[]; next: Resolved | null };

export function deskOf(list: readonly Resolved[]): Desk {
  return {
    live: list.filter(beingScored),
    paused: list.filter(stalled),
    next: list.find((r) => playable(r) && notStarted(r)) ?? null,
  };
}

/* ------------------------------------------------------------------ */
/* One of your own scorecards on a match                               */
/* ------------------------------------------------------------------ */

/** A live scorecard of the account's, as GET /api/live/mine lists it (lib/matches/links.ts MineLink: only what is used here). */
export type OwnCard = { code: string; tool: "cricket" | "board"; status: "live" | "done"; updatedAt: string; teamA: string; teamB: string; title: string; tournament: { code: string; name: string } | null; line: string | null };

const key = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** The scorecard's two sides are this match's two teams, in either order. */
export function sameTeams(card: Pick<OwnCard, "teamA" | "teamB">, home: string | null, away: string | null): boolean {
  if (!home || !away) return false;
  const [a, b, h, w] = [key(card.teamA), key(card.teamB), key(home), key(away)];
  return !!a && !!b && ((a === h && b === w) || (a === w && b === h));
}

export type LinkChoice = { card: OwnCard; /** Its sides are this match's teams. */ match: boolean; /** The tournament it is already a match of, by name; null for none. */ elsewhere: string | null };
/** Scorecards offered at most. */
export const LINK_CHOICES_MAX = 12;

/**
 * The account's scorecards that can go on this match: cricket ones, not
 * the one already on it; the ones whose sides are this match's teams
 * first, then those still being scored, then the latest.
 */
export function linkChoices(cards: readonly OwnCard[], r: Resolved): LinkChoice[] {
  return cards
    .filter((c) => c.tool === "cricket" && c.code !== r.fixture.live)
    .map((card) => ({ card, match: sameTeams(card, r.homeName, r.awayName), elsewhere: card.tournament?.name ?? null }))
    .sort((x, y) => Number(y.match) - Number(x.match) || Number(y.card.status === "live") - Number(x.card.status === "live") || (y.card.updatedAt > x.card.updatedAt ? 1 : y.card.updatedAt < x.card.updatedAt ? -1 : 0))
    .slice(0, LINK_CHOICES_MAX);
}

/* ------------------------------------------------------------------ */
/* Two matches exchanging places                                       */
/* ------------------------------------------------------------------ */

export type MoveHow = "up" | "down" | "next";

/** The league matches as the Matches list shows them, top to bottom (the groups' own order: lib/tournament/format.ts groupFixtures). */
export const leagueShown = (shown: readonly Resolved[]): Resolved[] => shown.filter((r) => r.fixture.stage === "league");

/**
 * Who this match would exchange places with: the one above or below it
 * in the list, or, for "next", the match that is up next (the first not
 * started), when this one has not started and is not it. null: nowhere
 * to go.
 */
export function movePartner(shown: readonly Resolved[], id: number, how: MoveHow): Resolved | null {
  const league = leagueShown(shown);
  const i = league.findIndex((r) => r.fixture.id === id);
  if (i < 0) return null;
  if (how === "up") return league[i - 1] ?? null;
  if (how === "down") return league[i + 1] ?? null;
  const next = league.find((r) => playable(r) && notStarted(r)) ?? null;
  return next && next.fixture.id !== id && notStarted(league[i]) ? next : null;
}

/**
 * The changes that make two league matches exchange places: each takes
 * the other's day and time (where they differ: the list is grouped by
 * day when days are set, so the order alone moves nothing across a day;
 * the round each was made in goes with them, though nothing shows a
 * round any more), then the two swap in the tournament's order. Their teams, results
 * and scorecards go with them. order: every match's id in the
 * organiser's order. Empty when it is no exchange.
 */
export function exchangeOps(a: Resolved, b: Resolved, order: readonly number[]): Op[] {
  const [fa, fb] = [a.fixture, b.fixture];
  if (fa.id === fb.id || fa.stage !== "league" || fb.stage !== "league") return [];
  const [ia, ib] = [order.indexOf(fa.id), order.indexOf(fb.id)];
  if (ia < 0 || ib < 0) return [];
  const ops: Op[] = [];
  if (fa.round !== fb.round || fa.day !== fb.day || fa.time !== fb.time) {
    ops.push({ op: "fixture_edit", id: fa.id, round: fb.round, home: fa.home, away: fa.away, day: fb.day, time: fb.time });
    ops.push({ op: "fixture_edit", id: fb.id, round: fa.round, home: fb.home, away: fb.away, day: fa.day, time: fa.time });
  }
  const ids = [...order];
  [ids[ia], ids[ib]] = [ids[ib], ids[ia]];
  ops.push({ op: "fixture_order", ids });
  return ops;
}

/* ------------------------------------------------------------------ */
/* Words                                                               */
/* ------------------------------------------------------------------ */

export const SCORING_COPY = {
  /** The desk at the top, for whoever may score. */
  desk: "Scoring",
  upNext: "Up next",
  nowScoring: "Being scored",
  pausedNow: "Stopped part of the way",
  score: "Score live",
  toss: "Toss",
  open: "Open the scorer",
  watch: "Watch live",
  more: "More",
  moreFor: (title: string) => `More for ${title}`,
  /** The sheet. */
  again: "Start again with a new scorecard",
  againLine: "Set up wrongly, or started by mistake? This opens a new scorecard for this match. The match stays where it is; the scorecard on it now is taken off it.",
  againAsk: (title: string) => `Start ${title} again with a new scorecard? The scorecard on it now is taken off the match (it is not erased: its link still opens).`,
  link: "Use a scorecard you already started",
  linkLine: "Scoring this match already, from the scorer? Put that scorecard on this match.",
  unlink: "Take the scorecard off this match",
  unlinkAsk: "Take the live scorecard off this match? Its score stops showing here. The scorecard itself is not erased.",
  result: { enter: "Enter the result by hand", edit: "Edit the result", correct: "Correct the result" },
  edit: "Edit teams, day and time",
  order: "Order",
  playNext: "Play this next",
  playNextLine: (other: string) => `Exchanges places with ${other}, the match that is up next.`,
  up: "Move up",
  down: "Move down",
  moved: (title: string) => `Now ${title}.`,
  /** The picker. */
  pickTitle: "Pick the scorecard",
  pickLoading: "Finding your live scorecards",
  pickSignIn: "Sign in to see the scorecards you started.",
  pickNone: "No live scorecard of yours to use. In the scorer, turn on the match's live link first: it then shows here.",
  pickFailed: "Couldn't read your scorecards just now. Try again.",
  pickMatch: "Same two teams",
  pickElsewhere: (name: string) => `Already a match of ${name}`,
  pickUse: "Use this one",
  pickAsk: (teams: string, title: string) => `Put the scorecard of ${teams} on ${title}?`,
  linked: "Done. The score shows on this match now.",
  /** A scorer (not a manager) has no pencil: where the rest is. */
  scorerOnly: "Changing teams, the day or the order is for the organiser or a manager.",
} as const;
