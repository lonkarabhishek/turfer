import { z } from "zod";
import { changeOf, manageAction, type ChangeAbout, type ChangeRead, type ManageAction } from "../ask/tournamentManage";
import { ROUTER_MODEL, isAskConfigured, structured, type AskUsage } from "./ask";
import { indiaToday } from "./tournamentDraft";

/**
 * An organiser's "change this" on their tournament's page, read into one
 * change the page can make (the site owner, 4 Dec 2026: "No instead just
 * make the changes ... Should handle almost all requests of
 * modifications"). The exact ones about overs are read in code
 * (lib/ask/tournamentManage.ts manageAction, no model); the rest are read
 * here: the model is told the tournament's teams and matches and says
 * which change is asked, with its values, or "none". It only reads:
 * changeOf checks every value against the tournament and the page makes
 * the change with its own key and its own words (lib/ask/pageActor.ts).
 * Nothing this model writes is shown. Relative imports only.
 */

const Read = z.object({
  do: z.enum(["overs", "rename_tournament", "rename_team", "team_code", "match_when", "add_match", "rounds", "points", "dates", "private", "public", "awards", "none"]),
  match: z.number().nullable(),
  team: z.string().nullable(),
  team2: z.string().nullable(),
  text: z.string().nullable(),
  number: z.number().nullable(),
  day: z.string().nullable(),
  day2: z.string().nullable(),
  time: z.string().nullable(),
  points: z.object({ win: z.number(), tie: z.number(), no_result: z.number(), loss: z.number() }).nullable(),
  awards: z.array(z.enum(["match", "mvp", "player", "batter", "bowler", "fielder"])).nullable(),
});

export const TOURNAMENT_CHANGE_SYSTEM = `You read one message from the organiser of a cricket tournament on TapTurf, an Indian sports site, and say which ONE change to the tournament it asks for. Reply only with the JSON object. You never talk to the organiser: nothing you write is shown, only the fields are used. The message may be in English, Hinglish, Hindi or Marathi.

TOURNAMENT lists its teams and its matches (each with an id). Use a team's name exactly as listed, and a match's id from the list. Fields you do not need are null. Never make up a name, a number, a day or a time the message does not give.

do:
- "overs": overs a side. number: the overs. match: the id of the one match it is for ("the final 7 overs"), or null when it is for every match.
- "rename_tournament": text is the tournament's new name.
- "rename_team": team is the team as listed, text its new name.
- "team_code": team is the team as listed, text its new short code (up to four letters or digits).
- "match_when": the day and/or time of one match. match: its id. day: YYYY-MM-DD in India (TODAY is given; "tomorrow", "kal" is tomorrow; a weekday is the next such day). time: HH:MM, 24-hour ("5 pm" is 17:00, "7:30 in the evening" is 19:30). Give only what the message says.
- "add_match": one more match between two listed teams: team and team2, with day and time when said.
- "rounds": how many times every pair of teams plays each other in the league stage ("play each match three times", "one match three time", "each team plays the others twice", "har match 3 baar", "double round robin"). number: that many times in all, 1 to 4; null when it only asks for one more round ("one more round", "ek aur round").
- "points": points for a win, a tie, a no result and a loss: all four numbers, the ones the message gives and, for the rest, the tournament's own.
- "dates": the tournament's own dates: day is its first day, day2 its last, only the ones said.
- "private": only people with the link should see it. "public": anyone can find it.
- "awards": the complete list of awards it should give, from "match" (player or man of the match), "mvp" (MVP, most valuable player), "player" (player or man of the series or tournament), "batter", "bowler", "fielder"; an empty list for none.
- "none": anything else. That includes taking a match or the tournament out, entering or correcting a result or a score, the venue, adding or removing a team, changing the format or the playoffs, a question, and any message where the match or the team meant is not clear from the list.`;

/** The tournament as the model is told it. */
export type ChangeFacts = Omit<ChangeAbout, "matches"> & { name: string | null; points: { win: number; tie: number; nr: number; loss: number } | null; matches: readonly { id: number; title: string; stage: string; state: string; sides: string; when: string | null }[] };

export function changeContext(about: ChangeFacts): string {
  return [
    `name: ${about.name ?? "(none)"}`,
    `overs a side: ${about.overs ?? "(not set)"}`,
    about.points ? `points: win ${about.points.win}, tie ${about.points.tie}, no_result ${about.points.nr}, loss ${about.points.loss}` : "",
    `teams: ${about.teams.map((t) => `"${t}"`).join(", ")}`,
    "matches:",
    ...about.matches.slice(0, 120).map((m) => `- id ${m.id}: ${m.title}, ${m.sides}${m.when ? `, ${m.when}` : ""}${m.state === "done" ? ", played" : m.state === "live" ? ", on now" : ""}`),
  ]
    .filter(Boolean)
    .join("\n");
}

/** The change a "manage" message asks for, or null: in code where it is exact about overs, else read by the model and checked. */
export async function tournamentChange(q: string, facts: ChangeFacts, now: number, usage?: AskUsage, deadline?: number, read?: (system: string, message: string) => Promise<ChangeRead | null>): Promise<ManageAction | null> {
  const exact = manageAction(facts, q);
  if (exact) return exact;
  if (!read && !isAskConfigured()) return null;
  const today = indiaToday(now);
  const message = `TODAY\n${today.weekday} ${today.date}\n\nTOURNAMENT\n${changeContext(facts)}\n\nMESSAGE\n${q}`;
  try {
    const out = read
      ? await read(TOURNAMENT_CHANGE_SYSTEM, message)
      : await structured(Read, { model: ROUTER_MODEL, max_tokens: 300, system: [{ type: "text", text: TOURNAMENT_CHANGE_SYSTEM, cache_control: { type: "ephemeral" } }], messages: [{ role: "user", content: message }] }, "tournament-change", usage, undefined, deadline === undefined ? undefined : { deadline, maxRetries: 0 });
    return out ? changeOf(out, facts, today.date) : null;
  } catch (e) {
    console.error("ask tournament: the change could not be read", e);
    return null;
  }
}
