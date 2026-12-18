import type { MatchKind } from "../cricket/kind";
import type { Innings, PointsConfig, ResultChoice } from "../cricket/nrr";
import type { Awards } from "./awards";
import type { ActivityWire } from "./activity";

/**
 * Live tournaments (/tournament/<code>): the contract shared by the
 * organiser's browser, the API routes, the follower page and the tests.
 * No imports but types, so every side and the unit tests can use it.
 *
 * Flow. The organiser sets up a tournament (/tournament/new, or "Go live"
 * on the Cricket Tournament Manager): their browser makes a secret of its
 * own and sends the setup, teams and fixtures (POST /api/tournament); the
 * server mints the code and keeps only the secret's sha256
 * (supabase/migrations/20261102_live_tournaments.sql). Every change after
 * that carries the secret (PATCH /api/tournament/<code>). A signed-in
 * organiser's tournament is kept with their account, so another device of
 * theirs can add a secret of its own (POST /api/tournament/<code>/claim).
 * Followers open /tournament/<code> and poll GET /api/tournament/<code>,
 * which the CDN and the data cache answer.
 *
 * A fixture can be scored live: "Score live" opens the Live Cricket Scorer
 * with the two teams and the overs filled in, and once its live link has a
 * code the fixture is linked to it. Followers see that match's score from
 * the live link itself, and when it finishes its result is kept on the
 * fixture (lib/tournament/live.ts) and counts in the table. A result the
 * organiser enters by hand always wins.
 */

/** Minted by the server like the live links' codes (lib/tournament/codes.ts), so made-up codes are refused without a lookup. */
export const TOURNAMENT_CODE_RE = /^[a-z0-9]{12}$/;
/** 32 random bytes as hex, made in the organiser's browser. Only its sha256 is stored. */
export const TOURNAMENT_SECRET_RE = /^[0-9a-f]{64}$/;
/** A live scorecard's code (lib/live/types.ts LIVE_CODE_RE); the routes check its tag too. */
export const LIVE_LINK_CODE_RE = /^[a-z0-9]{12}$/;

export const MIN_TEAMS = 2;
export const MAX_TEAMS = 16;
/** A double round robin of 16 is 240 matches; playoffs and a few extra fit under this. */
export const MAX_FIXTURES = 300;
export const NAME_MAX = 60;
export const TEAM_MAX = 30;
export const SHORT_MAX = 4;
/** A bilateral series of at most this many matches. */
export const MAX_SERIES = 9;
export const MAX_OVERS = 50;
/** The Live Cricket Scorer takes up to 30 a side, last man stands (lib/cricket/scoring.ts wicketLimit), so a side can lose 30. */
export const MAX_WICKETS = 30;
export const MAX_ROUND = 99;

/** Followers poll this often while a match is being scored live and the page is on screen (15 s, not the 10 s it was: 23 Nov 2026, as LIVE_POLL_MS)... */
export const TOURNAMENT_LIVE_POLL_MS = 15_000;
/** ...and this often otherwise (it was 30 s). Hidden pages do not poll. */
export const TOURNAMENT_POLL_MS = 60_000;
/**
 * The CDN's copy of GET /api/tournament/<code>: fresh this many seconds,
 * then served this many more while one request refreshes it. Their sum
 * stays under TOURNAMENT_LIVE_POLL_MS (about.test.ts), so a page with one
 * follower is never handed the copy its own last poll made.
 */
export const TOURNAMENT_CDN_FRESH_S = 5;
export const TOURNAMENT_CDN_STALE_S = 8;
export const TOURNAMENT_POLL_TIMEOUT_MS = 8_000;

/** League (round robin, once or twice), a two-team series, or a three-team series. */
export type Format = "league" | "bilateral" | "tri";
/**
 * After the league: none, a final between the top two, semi-finals (1st v
 * 4th, 2nd v 3rd) and a final, or the top four the way the IPL plays them
 * ("ipl": Qualifier 1, 1st v 2nd, whose winner goes straight to the final;
 * the Eliminator, 3rd v 4th; Qualifier 2, the loser of Qualifier 1 against
 * the Eliminator's winner; the final).
 */
export type Playoffs = "none" | "final" | "semis" | "ipl";
export type Stage = "league" | "semi" | "final";
/**
 * A playoff fixture's place in the bracket: semi-final 1 and 2, and the
 * final. In the IPL's way s1 is Qualifier 1 and s2 the Eliminator, and
 * Qualifier 2 is a "semi" with no slot at all: the fixtures table takes
 * only these three slots (lib/tournament/fixtures.ts playoffPart names
 * each one).
 */
export type Slot = "s1" | "s2" | "f";
/** How many times each pair meets in the league stage: once or twice in a league, up to four times in a tri-series. */
export type Legs = 1 | 2 | 3 | 4;
export const MAX_LEGS = 4;
/** The most league matches one team can be given (a league of 16 home and away is 30 each). */
export const MAX_EACH = 30;

export type Points = Omit<PointsConfig, "oversPerSide">;
export const DEFAULT_TOURNAMENT_POINTS: Points = { win: 2, tie: 1, nr: 1, loss: 0 };

/** A TapTurf turf the organiser picked, linked to its page. */
export type Venue = { id: string; slug: string | null; name: string; area: string | null };

export type Settings = {
  format: Format;
  /** Round robin once (1) or home and away (2); a tri-series up to four times round. A two-team series ignores it. */
  legs: Legs;
  /** A bilateral series' number of matches. */
  matches: number;
  /**
   * A league's matches for each team, when the organiser asked for a number
   * that is not everyone meeting everyone once or twice (the site owner,
   * 4 Dec 2026: "ask how many matches per side ... say i want 4 matches per
   * team before playoffs"). Absent: `legs` decides, as it always did. With
   * it, `legs` is kept at 1 and not read (lib/tournament/fixtures.ts eachOf).
   */
  each?: number;
  playoffs: Playoffs;
  /** Overs a side, for the scorer and the all-out rule; null: the overs faced count as they are. */
  overs: number | null;
  points: Points;
  venue: Venue | null;
  /** YYYY-MM-DD, India's days. */
  starts: string | null;
  ends: string | null;
  /**
   * The organiser's choice (lib/live/visibility.ts): true, on TapTurf's Live
   * page (/live); false, by its link only and on no list, its turf's page
   * included. Absent: started before the Live page, never chosen, which is
   * public too (lib/live/visibility.ts isListed).
   */
  listed?: boolean;
  /** Matches with overs of their own, fixture id to overs a side (lib/tournament/overs.ts). Absent: every match has the tournament's. */
  fixtureOvers?: Record<string, number>;
  /** What kind of cricket (lib/cricket/kind.ts), for every match of it: its scorecards take it. Absent: never said. */
  kind?: MatchKind;
  /** Each team's owner and whether the owner also plays, by team id (lib/tournament/owners.ts). Absent: no owner named. */
  owners?: Record<string, { name: string; plays: boolean; u?: string }>;
  /** Each team's players as the organiser typed them, by team id (lib/tournament/squads.ts). Absent: none typed. */
  squads?: Record<string, string[]>;
  /**
   * The awards the tournament gives and the winners the organiser has named
   * (lib/tournament/awards.ts). Absent: set up before awards, or it gives none.
   */
  awards?: Awards;
};

export type Team = { id: number; name: string; short: string | null };

/**
 * A result entered by hand, home as a, away as b. text: the margin in the
 * words of whoever sent it, shown instead of the page's own
 * (describeResult counts 10 wickets): a turf session sends "Strikers won
 * by 3 wickets" for 6 a side (lib/turfSession/sync.ts). A hand result
 * typed on the Manage tab has none.
 */
export type ManualResult = { a: Innings; b: Innings; result: ResultChoice; battedFirst: "a" | "b"; text?: string; /** The player of the match as the organiser typed them (lib/tournament/awards.ts readAwardName). */ potm?: string };

/**
 * A live scorecard's result as it finished, as its match had it (team a
 * and b of the scorer, with the names it used), kept on the fixture when
 * the scorer sent it (lib/tournament/live.ts orients it to home and away).
 */
export type LiveResult = {
  a: Innings & { name: string };
  b: Innings & { name: string };
  outcome: "a" | "b" | "tie" | "nr";
  battedFirst: "a" | "b";
  /** "Titans won by 9 runs" */
  text: string;
};

export type Fixture = {
  id: number;
  stage: Stage;
  slot: Slot | null;
  round: number;
  /** Order in the list; the organiser can move fixtures. */
  seq: number;
  /** Team ids; a playoff fixture's are null until set (the table fills them in on the page). */
  home: number | null;
  away: number | null;
  /** YYYY-MM-DD and HH:MM, India's time. */
  day: string | null;
  time: string | null;
  result: ManualResult | null;
  /** The live scorecard's code (/live/<code>) when it is scored live. */
  live: string | null;
  liveResult: LiveResult | null;
};

/** What a follower is served: never the secret, the network hash or who organises it. */
export type Tournament = {
  code: string;
  status: "on" | "removed";
  name: string;
  settings: Settings;
  teams: Team[];
  fixtures: Fixture[];
  rev: number;
  createdAt: string;
  updatedAt: string;
};

/** A linked live scorecard as it stands, for the fixture's card. Worked out by the server from the live link. */
export type LiveNow = {
  /** live: being scored; done: finished; off: the link was turned off or expired; waiting: no score yet. */
  status: "live" | "done" | "off" | "waiting";
  /** Closed after 2 hours without an update (still live by its status). */
  closed: boolean;
  /** "Titans 45/3 (5.2 ov) · need 20 off 14" */
  headline: string;
  /** Per team of the fixture (home a, away b): "45/3" and "5.2", null before that side bats. */
  a: { score: string; overs: string } | null;
  b: { score: string; overs: string } | null;
  /** The side batting now (home a, away b). */
  batting: "a" | "b" | null;
  updatedAt: string | null;
  /** The finished match's result, as the match had it (lib/tournament/live.ts orientLive turns it to home and away). */
  result: LiveResult | null;
};

/**
 * Who started the tournament, as their public profile shows them: only
 * for an organiser who was signed in and has a public profile right now
 * ("Let others find and tag me" on), asked again on every read
 * (public.tournament_host, 20261123_tournament_host.sql; lib/tournament/host.ts).
 * Never an account id, a number or an email. medal: their best medal's id
 * (lib/profile/medals.ts) with how many they have, or null and 0.
 */
export type TournamentHost = { username: string; name: string; photo: string | null; verified: boolean; medal: string | null; medals: number };

/**
 * GET /api/tournament/<code>. live: per fixture id, for the fixtures scored
 * live. host: who started it; null when there is nobody to name (no
 * account, or no public profile); left out when it could not be asked
 * (before 20261123_tournament_host.sql, or a read that failed), which also
 * names nobody. activity: the newest entries of the tournament's log of
 * changes and how many there are (lib/tournament/activity.ts); left out
 * when it could not be asked (before 20261128_tournament_activity.sql, a
 * read that failed, a tournament taken down): the Activity tab then shows
 * only what the page can work out.
 */
export type TournamentGetResponse = {
  tournament: Tournament;
  live: Record<string, LiveNow>;
  at: number;
  host?: TournamentHost | null;
  activity?: ActivityWire;
  /** The tournament's logo: its version (lib/logo/logo.ts), 0 for none. Left out when it could not be asked. */
  logo?: number;
};

/** POST /api/tournament body. fixtures: as the organiser's browser made them (lib/tournament/fixtures.ts); left out, the server makes them. */
export type CreateBody = {
  secret: string;
  name: string;
  settings: Settings;
  teams: { name: string; short: string | null }[];
  fixtures?: Omit<Fixture, "live" | "liveResult">[];
  /**
   * A turf session started from a game (/game/<id>): the tournament gets
   * the game's own code (lib/tournament/codes.ts gameTournamentCode), so
   * the game page finds it with no stored link. Only the game's host or a
   * player in it, signed in, around the game's day.
   */
  game?: string;
};

/** Changes, one at a time (PATCH /api/tournament/<code> { secret, op, ...data }). */
export type Op =
  | { op: "settings"; name: string; settings: Settings }
  | { op: "team"; id: number; name: string; short: string | null }
  | { op: "fixture_add"; stage: Stage; slot: Slot | null; round: number; home: number | null; away: number | null; day: string | null; time: string | null }
  | { op: "fixture_edit"; id: number; round: number; home: number | null; away: number | null; day: string | null; time: string | null }
  | { op: "fixture_remove"; id: number }
  | { op: "fixture_order"; ids: number[] }
  /** result null clears a hand-entered result (a live one shows again). home and away pin a playoff's teams. */
  | { op: "result"; id: number; result: ManualResult | null; home?: number | null; away?: number | null }
  | { op: "live_link"; id: number; liveCode: string; home?: number | null; away?: number | null }
  | { op: "live_unlink"; id: number }
  | { op: "remove" };

export type OpName = Op["op"];

/**
 * Answers, HTTP status in brackets:
 * forbidden (403) this browser's secret is not the tournament's.
 * gone (410) taken down, or no such tournament.
 * taken (409) a team name already used in it.
 * limit (429) too many new tournaments from this network (5 an hour, 20 a day), or too many changes.
 * busy (503) too many new tournaments site-wide this hour.
 * slow (429) changes too close together: try again in a moment.
 * bad (400) malformed. login (401) a claim without a sign-in. unavailable (503) not set up or the database is down.
 */
export type TournamentError = "forbidden" | "gone" | "taken" | "limit" | "busy" | "slow" | "bad" | "login" | "unavailable";

export type CreateResponse = { code: string; rev: number } | { error: TournamentError };
/** A create with game (409): that game's tournament is there already, under this code (it may be this phone's, its reply lost). */
export type CreateTaken = { error: "taken"; code: string };
export type PatchResponse = { ok: true; rev: number; view: TournamentGetResponse | null } | { error: TournamentError; field?: string };

/** A tournament of the signed-in organiser (GET /api/tournament/mine), or one they help with (role: lib/tournament/helpers.ts). */
export type MineItem = { code: string; name: string; format: Format; status: "on" | "removed"; teams: number; fixtures: number; played: number; createdAt: string; updatedAt: string; role?: "manager" | "scorer" };

export function tournamentUrl(origin: string, code: string): string {
  return `${origin.replace(/\/$/, "")}/tournament/${code}`;
}
