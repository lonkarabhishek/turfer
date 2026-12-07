import { dayLabel, timeLabel } from "../tournament/format";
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
/** What Ask changes itself, said when a message does not say what to change. */
const ASK_DOES = "Or tell me the change itself and I'll make it on the phone that runs this tournament: overs, a match's day and time, one more match or a whole round, a team's or the tournament's name, the points, the dates, Public or Private, the awards.";

const COUNT_WORD: Record<string, number> = { once: 1, twice: 2, thrice: 3, one: 1, two: 2, three: 3, four: 4, ek: 1, teen: 3, char: 4, double: 2, triple: 3 };
/**
 * How many times each pair of teams should play, when the message says so about the matches: "do one match three
 * times", "each team plays the others twice", "har match 3 baar", "double round robin". Never read from a message
 * about overs. null: not said.
 */
function timesAsked(q: string): number | null {
  const t = normAsk(q);
  if (/\bovers?\b/.test(t)) return null;
  if (!/\b(match|matches|game|games|each other|pairs?|teams?|rounds?|fixtures?|league|round robin)\b/.test(t)) return null;
  const m = /\b(\d|one|two|three|four|ek|teen|char) ?(?:times?|baar|bar)\b/.exec(t) ?? /\b(once|twice|thrice)\b/.exec(t) ?? /\b(double|triple) (?:round|league)\b/.exec(t);
  if (!m) return null;
  const n = /^\d$/.test(m[1]) ? Number(m[1]) : COUNT_WORD[m[1]];
  return n >= 1 && n <= MAX_ROUNDS ? n : null;
}
/** The most times a pair of teams can be made to play each other through Ask (a tri-series' own most). */
export const MAX_ROUNDS = 4;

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
      return `${LEAD} ${want ? "" : `Tell me the number and I'll change it here ("change overs to 8", "final 7 overs"). `}One match can have its own overs: tap the pencil on ${m.name} and set "Overs a side for this match"${want ? ` to ${want}` : ""}. Every other match stays at ${now}, and Score live on it opens with what you set.${m.playoff ? " A playoff is not in the points table, so the table is not touched." : ""} To change the overs for every match, open Manage, then Settings.`;
    }
    case "off":
      return `${LEAD} Manage has "Take the tournament down" at the bottom: its link stops showing it.`;
    case "awards":
      return `${LEAD} Open Manage, then Awards: pick which awards it gives (the MVP among them), rename any of them or the section, add awards of your own, choose one award a player, and type each winner's name. A match's player of the match goes in with its result.`;
    case "result":
      return `${LEAD} Open Matches: "Enter result" on a match takes both scores, and "Edit result" or "Correct result" on one that has a result changes it or clears it. A match scored with Score live takes its result from the scorer.`;
    case "when":
      return `${LEAD} Open Matches and tap the pencil on the match to set its day and time. The tournament's own dates are under Manage, then Settings.`;
    case "teams":
      return `${LEAD} Under Manage, tap a team to rename it or set its short code. Teams cannot be added or taken out once the tournament is made, and players are named when a match is scored.`;
    case "format":
      return `${LEAD} The format and the teams stay as they were made, but single matches do not: "Add a match" under Manage adds one between any two teams, and the pencil on a match changes its teams, its round or its day. For a different format, start a new tournament. I can add a whole round myself: say "each pair plays 3 times".`;
    case "match":
      return `${LEAD} "Add a match" is under Manage and at the top of Matches. The pencil on a match changes its teams, its round, its day and time, or takes it out.`;
    case "settings":
      return `${LEAD} Open Manage, then Settings: the name, overs, points, venue, dates and Public or Private are all there.`;
    default:
      return `${LEAD} Manage has Settings (name, overs, points, venue, dates), Awards and each team's name. Under Matches, the pencil on a match changes its teams, day and time, and "Enter result" takes its score. ${ASK_DOES}`;
  }
}

/**
 * A change Ask can make itself on the organiser's phone (lib/ask/pageActor.ts; the site owner, 4 Dec 2026: "Should
 * handle almost all requests of modifications"): overs for one match or all, the tournament's name, a team's name or
 * short code, a match's day and time, a new match, a whole round (each pair of teams playing N times, 7 Dec 2026: the
 * site owner's own "Can you do one match three time here?"), the points, the dates, Public or Private, and the awards. Teams are
 * named as the page names them; the page that makes the change finds their ids. Left to the organiser's own taps, and
 * answered with where: taking a match or the tournament out, results, the venue, the format.
 */
export type ManageAction =
  | { do: "overs"; overs: number; /** The fixture, or null for the whole tournament. */ fixture: number | null; /** The match's name on the page. */ match: string | null }
  | { do: "name"; name: string }
  | { do: "team"; team: string; name: string | null; short: string | null }
  | { do: "when"; fixture: number; match: string; day: string | null; time: string | null }
  | { do: "add"; home: string; away: string; day: string | null; time: string | null }
  /** Every pair of teams plays this many times in the league stage: the missing matches are added, none is taken out. times null: once more than now. */
  | { do: "rounds"; times: number | null }
  | { do: "points"; points: { win: number; tie: number; nr: number; loss: number } }
  | { do: "dates"; starts: string | null; ends: string | null }
  | { do: "listed"; listed: boolean }
  | { do: "awards"; has: string[] };

/**
 * What a message asks to be changed, when it is something Ask can do and
 * the message is exact about it: overs, with the number, for a match the
 * page has and that is not played yet, or for the tournament when no
 * match is named. Anything else is null, and the answer says where to tap.
 */
export function manageAction(about: { overs: number | null; matches: readonly { id: number; title: string; stage: string; state: string }[] }, q: string): ManageAction | null {
  const times = timesAsked(q);
  if (times !== null) return { do: "rounds", times };
  if (manageTopicOf(q) !== "overs") return null;
  const overs = oversAsked(q, about.overs);
  if (overs === null) return null;
  // "Every match 8 overs" is all of them, not Match 8.
  const ref = /\b(every|all|each|sab|sabhi|saare|sare|har) (the )?(match|matches|game|games)\b/.test(normAsk(q)) ? null : matchRefOf(q);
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

const AWARD_WORDS: Record<string, string> = { match: "player of the match", mvp: "MVP", player: "player of the series or tournament", batter: "best batter", bowler: "best bowler", fielder: "best fielder" };
export const AWARD_IDS = Object.keys(AWARD_WORDS);

/** "Sat 12 Dec, 5 pm" from a day and a time, either of which may be missing. */
const whenWords = (day: string | null, time: string | null) => [day ? dayLabel(day) : null, time ? timeLabel(time) : null].filter(Boolean).join(", ");

/** What the page says after making the change. before: the tournament's overs a side until now. */
export function doneReply(a: ManageAction, before: number | null): string {
  switch (a.do) {
    case "overs": {
      if (a.fixture === null) return `Done. Every match is now ${a.overs} overs a side${before && before !== a.overs ? ` (it was ${before})` : ""}. A match that has overs of its own keeps them.`;
      const name = a.match === "Final" ? "The final" : a.match === "Eliminator" ? "The Eliminator" : (a.match ?? "That match");
      return `Done. ${name} is now ${a.overs} overs a side${before ? `, and every other match stays at ${before}` : ""}. Score live on it opens with ${a.overs} overs. To change it back, ask me or tap the pencil on the match.`;
    }
    case "name":
      return `Done. The tournament is now called ${a.name}.`;
    case "team":
      return a.name ? `Done. ${a.team} is now called ${a.name}${a.short ? `, short code ${a.short}` : ""}.` : `Done. ${a.team}'s short code is now ${a.short}.`;
    case "when":
      return `Done. ${a.match === "Final" ? "The final" : a.match} is now set for ${whenWords(a.day, a.time)}.`;
    case "add":
      return `Done. ${a.home} v ${a.away} is added to the matches${a.day || a.time ? `, set for ${whenWords(a.day, a.time)}` : ""}. The pencil on it changes its round or its place in the order.`;
    case "rounds":
      // The page says this one itself, with what it added (roundsReply).
      return "Done.";
    case "points":
      return `Done. Points are now: win ${a.points.win}, tie ${a.points.tie}, no result ${a.points.nr}, loss ${a.points.loss}.`;
    case "dates":
      return `Done. The tournament's dates are now ${a.starts && a.ends && a.ends !== a.starts ? `${dayLabel(a.starts)} to ${dayLabel(a.ends)}` : a.starts ? dayLabel(a.starts) : `until ${dayLabel(a.ends ?? "")}`}.`;
    case "listed":
      return a.listed ? "Done. The tournament is public now: it shows on TapTurf's Live page." : "Done. The tournament is private now: only people with its link can see it.";
    case "awards":
      return a.has.length ? `Done. The tournament now gives: ${a.has.map((k) => AWARD_WORDS[k]).join(", ")}.` : "Done. The tournament gives no awards now.";
  }
}

/** What the page says after adding a round's matches. times: how often each pair plays now; added: the matches it made; asked: how many it set out to make. */
export function roundsReply(times: number, added: number, asked: number): string {
  const each = `${times === 1 ? "once" : times === 2 ? "twice" : `${times} times`}`;
  if (asked === 0) return `Each pair of teams already plays ${each} here, so I added nothing. To take a match out, tap the pencil on it.`;
  const made = `${added} ${added === 1 ? "match" : "matches"}`;
  if (added < asked) return `I added ${made} of the ${asked} needed and then could not save the rest. Ask me again in a moment and I'll add what is missing.`;
  return `Done. Each pair of teams now plays ${each}: I added ${made} at the end of the list, with no day set. The pencil on a match sets its day and time.`;
}

/** What the model read in a message asking for a change (lib/ai/tournamentChange.ts). null: not said. */
export type ChangeRead = {
  do: string;
  /** A fixture's id, from the list it was given. */
  match: number | null;
  /** A team's name, as in the list. */
  team: string | null;
  team2: string | null;
  /** A new name, or a short code. */
  text: string | null;
  number: number | null;
  /** YYYY-MM-DD; day2 is a last day. */
  day: string | null;
  day2: string | null;
  /** HH:MM, 24-hour. */
  time: string | null;
  points: { win: number; tie: number; no_result: number; loss: number } | null;
  awards: string[] | null;
};

export type ChangeAbout = { overs: number | null; teams: readonly string[]; matches: readonly { id: number; title: string; stage: string; state: string }[] };

const clean = (x: unknown, max: number) => (typeof x === "string" ? x.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max).trim() : "");
const realDay = (x: unknown, today: string): string | null => {
  if (typeof x !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(x)) return null;
  const d = new Date(`${x}T00:00:00Z`);
  const horizon = `${Number(today.slice(0, 4)) + 1}${today.slice(4)}`;
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === x && x >= today && x <= horizon ? x : null;
};

/**
 * The model's reading as a change the page can make, or null: every value checked against the tournament as the page
 * has it (a team it names, a match it lists that is not played yet, whole numbers in range, real days from today on).
 * Nothing the model writes is shown; the page's own words say what was done (doneReply).
 */
export function changeOf(r: ChangeRead, about: ChangeAbout, today: string): ManageAction | null {
  const team = (x: string | null) => about.teams.find((t) => t.toLowerCase() === clean(x, 60).toLowerCase()) ?? null;
  const match = r.match === null ? null : (about.matches.find((m) => m.id === r.match) ?? null);
  const whole = (x: unknown, lo: number, hi: number) => (typeof x === "number" && Number.isInteger(x) && x >= lo && x <= hi ? x : null);
  const time = typeof r.time === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(r.time) ? r.time : null;
  switch (r.do) {
    case "overs": {
      const overs = whole(r.number, 1, 50);
      if (overs === null) return null;
      if (r.match === null) return { do: "overs", overs, fixture: null, match: null };
      return match && match.state === "scheduled" ? { do: "overs", overs, fixture: match.id, match: match.title } : null;
    }
    case "rename_tournament": {
      const name = clean(r.text, 60);
      return name ? { do: "name", name } : null;
    }
    case "rename_team": {
      const t = team(r.team);
      const name = clean(r.text, 30);
      if (!t || !name || about.teams.some((x) => x !== t && x.toLowerCase() === name.toLowerCase())) return null;
      return { do: "team", team: t, name, short: null };
    }
    case "team_code": {
      const t = team(r.team);
      const short = clean(r.text, 12).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4);
      return t && short ? { do: "team", team: t, name: null, short } : null;
    }
    case "match_when": {
      const day = realDay(r.day, today);
      if (!match || match.state === "done" || (!day && !time)) return null;
      return { do: "when", fixture: match.id, match: match.title, day, time };
    }
    case "add_match": {
      const home = team(r.team);
      const away = team(r.team2);
      return home && away && home !== away ? { do: "add", home, away, day: realDay(r.day, today), time } : null;
    }
    case "rounds": {
      if (r.number === null) return { do: "rounds", times: null };
      const times = whole(r.number, 1, MAX_ROUNDS);
      return times === null ? null : { do: "rounds", times };
    }
    case "points": {
      const p = r.points;
      const all = p ? [whole(p.win, 0, 99), whole(p.tie, 0, 99), whole(p.no_result, 0, 99), whole(p.loss, 0, 99)] : [];
      return p && all.every((x) => x !== null) ? { do: "points", points: { win: all[0]!, tie: all[1]!, nr: all[2]!, loss: all[3]! } } : null;
    }
    case "dates": {
      const starts = realDay(r.day, today);
      const ends = realDay(r.day2, today);
      if (!starts && !ends) return null;
      return { do: "dates", starts, ends: ends && (!starts || ends >= starts) ? ends : null };
    }
    case "private":
      return { do: "listed", listed: false };
    case "public":
      return { do: "listed", listed: true };
    case "awards":
      return Array.isArray(r.awards) ? { do: "awards", has: AWARD_IDS.filter((k) => (r.awards as string[]).includes(k)) } : null;
    default:
      return null;
  }
}
