import { z } from "zod";
import { ASSIST_CANNOT, ASSIST_EXPLAIN, assistContext, type AssistRead } from "../tournament/assist";
import type { Draft } from "../tournament/draft";
import { ROUTER_MODEL, structured, type AskUsage } from "./ask";

/**
 * "6 teams, 4 matches each, then IPL style, 8 overs" read into the fields
 * of the tournament setup form (the site owner, 4 Dec 2026: "let AI help
 * here ... whatever the user types help him make the tournament easily").
 * The model only reads: it is told the form as it stands and returns what
 * the message asks to change, null for everything else. Nothing it writes
 * is shown; lib/tournament/assist.ts applyAssist fits the values to what a
 * tournament can be and words the reply in code. The game wizard's helper
 * (lib/ai/gameDraft.ts) is the model for this one: the same client, model
 * and call. Relative imports only, so the tests can load it.
 */

const Read = z.object({
  /** The tournament's name, when the message gives one. */
  name: z.string().nullable(),
  format: z.enum(["league", "series", "tri"]).nullable(),
  /** Every team's name after the change, in order. */
  teams: z.array(z.string()).nullable(),
  team_count: z.number().nullable(),
  matches_each: z.number().nullable(),
  series_matches: z.number().nullable(),
  playoffs: z.enum(["none", "final", "semis", "ipl"]).nullable(),
  overs: z.number().nullable(),
  starts: z.string().nullable(),
  ends: z.string().nullable(),
  awards: z.array(z.enum(["match", "mvp", "player", "batter", "bowler", "fielder"])).nullable(),
  // All four numbers when points are mentioned at all (the ones not said are CURRENT FORM's): the API takes at most 16 fields that may be null, and this keeps the schema at 13.
  points: z.object({ win: z.number(), tie: z.number(), no_result: z.number(), loss: z.number() }).nullable(),
  visibility: z.enum(["public", "private"]).nullable(),
  cannot: z.array(z.enum(ASSIST_CANNOT)),
  explain: z.array(z.enum(ASSIST_EXPLAIN)),
});

export const TOURNAMENT_DRAFT_SYSTEM = `You read one message from someone setting up a cricket tournament on TapTurf, an Indian sports site, and say what it asks to set or change in the setup form. Reply only with the JSON object. You never talk to the organiser: nothing you write is shown, only the fields are used.

The message may be in English, Hinglish, Hindi or Marathi, in any script. CURRENT FORM is the form as it stands. Set a field only when the message says it or clearly means it; every other field is null, which leaves the form as it is. Never make up a team name, a date or a number the message does not give.

Fields:
- name: the tournament's own name when the message gives one ("call it Sunday Box League"). Not a team name. Null otherwise.
- format: "league" (three or more teams with a points table, with or without playoffs), "tri" (a tri-series: exactly three teams), "series" (exactly two teams playing each other a few times: "bilateral", "best of 5", "3 match series"). Null when the message does not say and the teams do not decide it.
- teams: when the message names teams, adds a team, removes one or renames one, the COMPLETE list of team names after the change, in order: keep the names in CURRENT FORM exactly as written unless told otherwise, leave out teams with no name yet. Null when no team is named.
- team_count: how many teams there should be, whenever the message gives a number ("8 teams", "make it 6 teams", "8 teams, two of them Titans and Kings"; "ek team aur" is one more than now). Null when no number of teams is said.
- matches_each: how many LEAGUE matches each team plays, before any playoffs ("4 matches per team", "each side plays 4", "har team 4 match khelegi", "4 games each before playoffs"). "Everyone plays everyone once", "single round robin", "sabse ek ek baar" is one less than the number of teams. "Home and away", "double round robin", "twice each" is twice that. When the message gives the league's total instead ("12 league matches" with 6 teams), give total times two divided by the teams when that is a whole number. In a tri-series it is also per team: each team playing the other two once is 2, twice is 4.
- series_matches: for a two-team series, how many matches ("best of 5" is 5, "3 match series" is 3).
- playoffs: what comes after the league. "semis": semi-finals then a final ("knockouts for the top 4", "semi final aur final"). "ipl": the IPL's way for the top four, with Qualifier 1, Eliminator and Qualifier 2 ("IPL style", "playoffs like IPL", "qualifier and eliminator", "top two get a second chance"); the plain word "playoffs" means this too. "final": only a final for the top two. "none": no playoffs, the table decides ("league only", "table topper wins", "no final").
- overs: overs a side ("8 overs", "T10" is 10, "T20" is 20).
- starts, ends: YYYY-MM-DD in India. TODAY is given. "Tomorrow", "kal" is tomorrow; a weekday name is the next such day, today included; "this weekend" starts on the coming Saturday and ends on the Sunday after it; one day only: set starts and leave ends null.
- awards: the complete list the tournament should give, from "match" (player or man of the match), "mvp" (MVP, most valuable player), "player" (player or man of the series or tournament), "batter" (best batter), "bowler" (best bowler), "fielder" (best fielder). "No awards" is an empty list. Null when awards are not mentioned.
- points: points for a win, a tie, a no result and a loss: all four numbers, the ones the message gives and, for the rest, the numbers in CURRENT FORM. Null when points are not mentioned.
- visibility: "private" (only by its link, "don't list it", "sirf link se") or "public".
- cannot: things the message asks for that this form cannot do. "quarter_finals"; "groups" (pools, group stage); "third_place" (a third-place or bronze match); "knockout" (a straight knockout with no league at all); "schedule" (a day or time for each match, how many matches a day, which ground); "players" (squads, captains, player names); "venue" (naming the turf or ground); "other" (anything else it asks for that no field above can hold: entry fees, prize money, umpires, rules of play). Still set every field you can.
- explain: when the message asks what something means or how it works: "ipl", "semis", "final", "each" (matches per team), "nrr" (net run rate, how ties on points are split), "awards", "private". Empty otherwise.

A message that is not about setting up a tournament sets nothing: every field null, both lists empty.`;

/** India is UTC+5:30 all year. */
export function indiaToday(now: number): { date: string; weekday: string } {
  const d = new Date(now + 330 * 60_000);
  return { date: d.toISOString().slice(0, 10), weekday: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][d.getUTCDay()] };
}

/** What the model is sent for one message. */
export function tournamentDraftMessage(text: string, form: Draft, now: number): string {
  const today = indiaToday(now);
  return `TODAY\n${today.weekday} ${today.date}\n\nCURRENT FORM\n${assistContext(form)}\n\nMESSAGE\n${text}`;
}

/** The message read into the form's fields, or null when the model gave nothing usable. */
export async function draftTournament(text: string, form: Draft, now: number, usage?: AskUsage, deadline?: number): Promise<AssistRead | null> {
  return structured(
    Read,
    {
      model: ROUTER_MODEL,
      max_tokens: 700,
      system: [{ type: "text", text: TOURNAMENT_DRAFT_SYSTEM, cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content: tournamentDraftMessage(text, form, now) }],
    },
    "tournament-draft",
    usage,
    undefined,
    deadline === undefined ? undefined : { deadline, maxRetries: 0 },
  );
}
