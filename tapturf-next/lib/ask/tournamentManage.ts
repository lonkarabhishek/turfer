import { normAsk } from "./liveKind";
import { matchRefOf, tournamentAskKind } from "./tournamentKind";

/**
 * An organiser asking how to change their tournament, on its own page
 * (the site owner, 4 Dec 2026, of a chat where someone wrote "I want to
 * make final 7 over remaining matches are 6 over", "can i modified it"
 * and "final will be 7 over match" and was told three times when the
 * final is: "Bro see"). Ask there answered only what the page shows; a
 * question about changing it is none of that, so it was read as a
 * question about the match it named.
 *
 * These are answered in code with no model call. Where the message is
 * exact about something Ask can do (a match's overs, or every match's:
 * manageAction), the answer carries that change and the organiser's own
 * phone makes it (lib/ask/pageActor.ts; the site owner the same day: "No
 * instead just make the changes"). For everything else, and on anyone
 * else's phone, it says what can be changed and exactly where to tap, in the page's own button names (Manage, Settings,
 * Awards, Add a match, the pencil on a match, Enter result, Score live,
 * Take the tournament down). Ask cannot see who is asking (only the
 * organiser's phone holds the key), so every answer says it is for
 * whoever runs the tournament, and none of them changes anything. Pure,
 * relative imports only (npm run test:ask, tournamentManage.test.ts).
 */

/** Whether a message asks to change the tournament, not what it shows. */
export function asksToManage(q: string): boolean {
  return tournamentAskKind(q) === "manage";
}

export type ManageTopic = "overs" | "when" | "result" | "match" | "teams" | "format" | "awards" | "off" | "settings" | "any";

const TOPICS: [ManageTopic, RegExp][] = [
  ["overs", /\bovers?\b/],
  ["off", /\b(delete|remove|cancel|close|end|take down) (the |this |my )?(tournament|league|series|cup)\b/],
  ["awards", /\b(awards?|man of the|player of the|best (batter|batsman|bowler|fielder)|mvp|potm|motm)\b/],
  ["result", /\b(results?|scores?|runs|wickets|winner|wrong|mistake|galat)\b/],
  ["when", /\b(dates?|days?|times?|timings?|when|reschedule|postpone|prepone|tomorrow|today|kal|kab|am|pm)\b/],
  ["teams", /\b(teams?|squads?|players?|captains?|short code)\b/],
  ["format", /\b(format|playoffs?|semi[- ]?finals?|knockouts?|league|round robin|home and away|matches (per|each)|ipl)\b/],
  ["match", /\b(match|matches|game|games|fixtures?|final|order)\b/],
  ["settings", /\b(name|venue|ground|turf|points|private|public|link)\b/],
];

/** What the message wants to change; "any" when it does not say. */
export function manageTopicOf(q: string): ManageTopic {
  const t = normAsk(q);
  return TOPICS.find(([, re]) => re.test(t))?.[0] ?? "any";
}

const LEAD = "If you run this tournament, yes (the Manage tab shows on the phone that made it).";

/** The overs the message asks for: the first number of overs that is not what the tournament already has. */
function oversAsked(q: string, now: number | null): number | null {
  // "7 overs", and "overs to 8".
  const all = [...normAsk(q).matchAll(/\b(\d{1,2}) ?overs?\b|\bovers? (?:to|as|of|ko|be) (\d{1,2})\b/g)].map((m) => Number(m[1] ?? m[2])).filter((n) => n >= 1 && n <= 50);
  return all.find((n) => n !== now) ?? null;
}

function matchWords(q: string): { name: string; playoff: boolean } {
  const ref = matchRefOf(q);
  if (!ref) return { name: "that match", playoff: false };
  if ("stage" in ref) return ref.stage === "final" ? { name: "the final", playoff: true } : { name: ref.slot ? `semi-final ${ref.slot}` : "that semi-final", playoff: true };
  if ("title" in ref) return { name: ref.title === "Eliminator" ? "the Eliminator" : ref.title, playoff: true };
  if ("n" in ref) return { name: `Match ${ref.n}`, playoff: false };
  return { name: "that match", playoff: false };
}

/** Where to make the change, in the page's own words. about.overs: the tournament's overs a side, when it has them. */
export function manageReply(about: { overs: number | null }, q: string): string {
  const topic = manageTopicOf(q);
  switch (topic) {
    case "overs": {
      const m = matchWords(q);
      const want = oversAsked(q, about.overs);
      const now = about.overs ? `${about.overs} overs` : "its usual overs";
      return `${LEAD} One match can have its own overs: tap the pencil on ${m.name} and set "Overs a side for this match"${want ? ` to ${want}` : ""}. Every other match stays at ${now}, and Score live on it opens with what you set.${m.playoff ? " A playoff is not in the points table, so the table is not touched." : ""} To change the overs for every match, open Manage, then Settings.`;
    }
    case "off":
      return `${LEAD} Manage has "Take the tournament down" at the bottom: its link stops showing it.`;
    case "awards":
      return `${LEAD} Open Manage, then Awards: pick which awards it gives and type each winner's name. A match's player of the match goes in with its result.`;
    case "result":
      return `${LEAD} Open Matches: "Enter result" on a match takes both scores, and "Edit result" or "Correct result" on one that has a result changes it or clears it. A match scored with Score live takes its result from the scorer.`;
    case "when":
      return `${LEAD} Open Matches and tap the pencil on the match to set its day and time. The tournament's own dates are under Manage, then Settings.`;
    case "teams":
      return `${LEAD} Under Manage, tap a team to rename it or set its short code. Teams cannot be added or taken out once the tournament is made, and players are named when a match is scored.`;
    case "format":
      return `${LEAD} The format and the teams stay as they were made, but single matches do not: "Add a match" under Manage adds one between any two teams, and the pencil on a match changes its teams, its round or its day. For a different format, start a new tournament.`;
    case "match":
      return `${LEAD} "Add a match" is under Manage and at the top of Matches. The pencil on a match changes its teams, its round, its day and time, or takes it out.`;
    case "settings":
      return `${LEAD} Open Manage, then Settings: the name, overs, points, venue, dates and Public or Private are all there.`;
    default:
      return `${LEAD} Manage has Settings (name, overs, points, venue, dates), Awards and each team's name. Under Matches, the pencil on a match changes its teams, day and time, and "Enter result" takes its score. Tell me what you want to change and I'll say where.`;
  }
}

/** A change Ask can make itself on the organiser's phone (lib/ask/pageActor.ts): the overs of one match, or of every match. */
export type ManageAction = { do: "overs"; overs: number; /** The fixture, or null for the whole tournament. */ fixture: number | null; /** The match's name on the page. */ match: string | null };

/**
 * What a message asks to be changed, when it is something Ask can do and
 * the message is exact about it: overs, with the number, for a match the
 * page has and that is not played yet, or for the tournament when no
 * match is named. Anything else is null, and the answer says where to tap.
 */
export function manageAction(about: { overs: number | null; matches: readonly { id: number; title: string; stage: string; state: string }[] }, q: string): ManageAction | null {
  if (manageTopicOf(q) !== "overs") return null;
  const overs = oversAsked(q, about.overs);
  if (overs === null) return null;
  const ref = matchRefOf(q);
  if (!ref) return { do: "overs", overs, fixture: null, match: null };
  const semis = about.matches.filter((m) => m.stage === "semi");
  const found =
    "stage" in ref
      ? ref.stage === "final"
        ? about.matches.find((m) => m.stage === "final")
        : ref.slot
          ? about.matches.find((m) => m.title === `Semi-final ${ref.slot}`)
          : semis.length === 1
            ? semis[0]
            : undefined
      : "title" in ref
        ? about.matches.find((m) => m.title === ref.title)
        : "n" in ref
          ? about.matches.find((m) => m.title === `Match ${ref.n}`)
          : undefined;
  return found && found.state === "scheduled" ? { do: "overs", overs, fixture: found.id, match: found.title } : null;
}

/** What the page says after making the change. before: the tournament's overs a side until now. */
export function doneReply(a: ManageAction, before: number | null): string {
  if (a.fixture === null) return `Done. Every match is now ${a.overs} overs a side${before && before !== a.overs ? ` (it was ${before})` : ""}. A match that has overs of its own keeps them.`;
  const name = a.match === "Final" ? "The final" : a.match === "Eliminator" ? "The Eliminator" : (a.match ?? "That match");
  return `Done. ${name} is now ${a.overs} overs a side${before ? `, and every other match stays at ${before}` : ""}. Score live on it opens with ${a.overs} overs. To change it back, ask me or tap the pencil on the match.`;
}
