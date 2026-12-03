import type { Format } from "./types";

/**
 * A tournament's awards (the site owner, 3 Dec 2026: "for tournaments
 * please keep best fielder, best batter, best bowler. Plus Man of the
 * tournament, man of the series and man of the matches. Also tournament
 * should show details as well like if they will have man of the series,
 * man of the tournaments etc"). The organiser picks which ones the
 * tournament gives when setting it up (all five unless they take one
 * off), the tournament's page lists them, and a winner is whoever the
 * organiser names. For matches scored live on TapTurf the page also says
 * who leads each one, worked out here from the scorecards
 * (awardLeaders), and each match's player of the match is its
 * scorecard's own.
 *
 * Kept in the tournament's own settings (`awards`), which the database
 * stores whole and whose check passes a key it does not name, so there is
 * no table, column or function for them; a hand result's player of the
 * match is one more key of that result (`potm`). A name is whatever the
 * organiser typed, as a team's name is: one line, 40 characters, and
 * never something that reads as a phone number or an email address.
 *
 * Pure, relative imports only, tested in awards.test.ts
 * (npm run test:tournament).
 */

export type AwardKey = "match" | "player" | "batter" | "bowler" | "fielder";
/** Every award, in the order the screens list them. */
export const AWARD_KEYS: readonly AwardKey[] = ["match", "player", "batter", "bowler", "fielder"];
/** The ones given once, when the tournament is over (all but the player of each match). */
export type EndAward = Exclude<AwardKey, "match">;
export const END_AWARDS: readonly EndAward[] = ["player", "batter", "bowler", "fielder"];

/** A winner as the organiser named them: a name, and their team's id when one was picked. */
export type AwardWinner = { name: string; team: number | null };
export type Awards = {
  /** The awards this tournament gives. */
  has: AwardKey[];
  /** The winners the organiser has named so far. */
  won?: Partial<Record<EndAward, AwardWinner>>;
};

export const AWARD_NAME_MAX = 40;
/** A new tournament gives all five unless the organiser takes one off. */
export const AWARDS_DEFAULT: readonly AwardKey[] = AWARD_KEYS;

/** An award's name. The best player overall is "of the tournament" in a league and "of the series" in a series or a tri-series. */
export function awardTitle(k: AwardKey, format: Format): string {
  switch (k) {
    case "match":
      return "Player of the match";
    case "player":
      return format === "league" ? "Player of the tournament" : "Player of the series";
    case "batter":
      return "Best batter";
    case "bowler":
      return "Best bowler";
    default:
      return "Best fielder";
  }
}

export const AWARDS_COPY = {
  heading: "Awards",
  /** Under the choices on a setup screen. */
  setup: "Shown on the tournament's page. You name the winners; for matches scored live, TapTurf shows who leads.",
  /** On the phone's Tournament Manager, where no match has a scorecard. */
  setupLocal: "You name the winners as the tournament goes.",
  everyMatch: "Named after every match",
  toBeNamed: "To be named",
  leading: "Leading",
  /** Once every match is played and the organiser has named nobody. */
  fromScorecards: "Top of the scorecards",
  /** How a leader is worked out, said once under the list. */
  how: "Who leads is worked out from the matches scored live on TapTurf: most runs, most wickets, and most catches, stumpings and run outs. The best player counts all three: 1 for a run, 20 for a wicket, 8 for a catch, stumping or run out. The organiser names the winners.",
  nameLabel: "Winner's name",
  useLeader: "Use",
  potmLabel: "Player of the match (optional)",
} as const;

const oneLine = (x: unknown, max: number) => (typeof x === "string" ? x.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "");

/** A typed name for an award: one line, 40 characters at most; nothing when it reads as a phone number, an email address or a link. */
export function readAwardName(x: unknown): string {
  const s = oneLine(x, AWARD_NAME_MAX);
  if (!s || /@|https?:|www\.|\d[\d\s().+-]{5,}\d/i.test(s)) return "";
  return s;
}

/** Awards as they were stored or sent, every part within limits; null for none (a tournament from before awards, or one that gives none and has named nobody). teams: how many teams, for a winner's team. */
export function readAwards(x: unknown, teams: number): Awards | null {
  if (!x || typeof x !== "object" || Array.isArray(x)) return null;
  const o = x as Record<string, unknown>;
  const asked = Array.isArray(o.has) ? o.has : [];
  const has = AWARD_KEYS.filter((k) => asked.includes(k));
  const w = o.won && typeof o.won === "object" && !Array.isArray(o.won) ? (o.won as Record<string, unknown>) : {};
  const won: Partial<Record<EndAward, AwardWinner>> = {};
  for (const k of END_AWARDS) {
    const v = w[k];
    if (!has.includes(k) || !v || typeof v !== "object") continue;
    const name = readAwardName((v as Record<string, unknown>).name);
    const team = (v as Record<string, unknown>).team;
    if (name) won[k] = { name, team: typeof team === "number" && Number.isInteger(team) && team >= 1 && team <= teams ? team : null };
  }
  if (!has.length) return null;
  return Object.keys(won).length ? { has, won } : { has };
}

/** "Player of the match, Player of the series, Best batter and Best fielder": the awards in a sentence's list. */
export function awardsList(a: Pick<Awards, "has">, format: Format): string {
  const names = AWARD_KEYS.filter((k) => a.has.includes(k)).map((k) => awardTitle(k, format));
  return names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/* ------------------------------------------------------------------ */
/* Who leads, from the scorecards                                      */
/* ------------------------------------------------------------------ */

/** What the scorecards of a tournament come to, as lib/ask/tournament.ts already reads them. */
export type AwardInput = {
  /** Cricket scorecards the numbers come from. */
  matches: number;
  batters: { name: string; team: string; runs: number; balls: number; innings: number }[];
  bowlers: { name: string; team: string; wickets: number; runs: number; innings: number }[];
  /** Every dismissal in the scorecard's own words ("c Ravi b Amit"), with the team that was fielding. */
  outs: { how: string; team: string }[];
  /** Each finished scorecard's own player of the match ("Amit, 15* (7) and 2/15"), by fixture id. */
  potm: { fixture: number; text: string }[];
};

export type AwardLeader = { name: string; team: string; text: string };
export type AwardLeaders = {
  /** Scorecards read; 0 when no match was scored live. */
  matches: number;
  player: AwardLeader | null;
  batter: AwardLeader | null;
  bowler: AwardLeader | null;
  fielder: AwardLeader | null;
  /** Fixture id to its scorecard's player of the match. */
  match: Record<string, string>;
};

export const NO_LEADERS: AwardLeaders = { matches: 0, player: null, batter: null, bowler: null, fielder: null, match: {} };

/** What a run, a wicket and a catch, stumping or run out count toward the best player (AWARDS_COPY.how says the same). */
export const PLAYER_POINTS = { run: 1, wicket: 20, field: 8 } as const;

/** The scorer's quick-mode placeholders ("Batter 1"): nobody's name. */
const PLACEHOLDER = /^(batter|bowler|fielder|player) \d+$/i;
const key = (team: string, name: string) => `${team}|${name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()}`;
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const andList = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

/**
 * Who took a wicket in the field, from a dismissal's words as the scorer
 * writes them (lib/cricket/scoring.ts howOutText): "c Ravi b Amit",
 * "c & b Amit" (the bowler's own catch), "st Ravi b Amit",
 * "run out (Ravi)". null when nobody is named ("caught b Amit",
 * "run out") or it was no fielder's wicket.
 */
export function fielderOf(how: string): { name: string; kind: "c" | "st" | "ro" } | null {
  const s = how.trim();
  let m = /^c & b (.+)$/.exec(s);
  if (m) return { name: m[1].trim(), kind: "c" };
  m = /^run out \((.+)\)$/.exec(s);
  if (m) return { name: m[1].trim(), kind: "ro" };
  m = /^(c|st) (.+)$/.exec(s);
  if (!m) return null;
  // The fielder's name runs up to the last " b " (the bowler follows it); with no bowler, to the end.
  const cut = m[2].lastIndexOf(" b ");
  const name = (cut > 0 ? m[2].slice(0, cut) : m[2]).trim();
  return name ? { name, kind: m[1] === "st" ? "st" : "c" } : null;
}

/** Who leads each award, from the scorecards read. A name that is the scorer's placeholder is nobody; level players go by fewer balls or runs, then by name, so the answer is always the same. */
export function awardLeaders(i: AwardInput): AwardLeaders {
  const match: Record<string, string> = {};
  for (const p of i.potm) if (p.text.trim() && !PLACEHOLDER.test(p.text.split(",")[0].trim())) match[String(p.fixture)] = p.text.trim();
  if (!i.matches) return { ...NO_LEADERS, match };

  type Tally = { name: string; team: string; runs: number; wickets: number; c: number; st: number; ro: number };
  const all = new Map<string, Tally>();
  const at = (team: string, name: string) => {
    const k = key(team, name);
    let t = all.get(k);
    if (!t) all.set(k, (t = { name, team, runs: 0, wickets: 0, c: 0, st: 0, ro: 0 }));
    return t;
  };
  const real = (name: string) => !!name.trim() && !PLACEHOLDER.test(name.trim());

  const batters = i.batters.filter((b) => real(b.name));
  const bowlers = i.bowlers.filter((b) => real(b.name));
  for (const b of batters) at(b.team, b.name).runs += b.runs;
  for (const b of bowlers) at(b.team, b.name).wickets += b.wickets;
  for (const o of i.outs) {
    const f = fielderOf(o.how);
    if (f && real(f.name) && o.team) at(o.team, f.name)[f.kind]++;
  }

  const bat = [...batters].sort((x, y) => y.runs - x.runs || x.balls - y.balls || x.name.localeCompare(y.name))[0];
  const bowl = [...bowlers].sort((x, y) => y.wickets - x.wickets || x.runs - y.runs || x.name.localeCompare(y.name))[0];
  const fielded = (t: Tally) => t.c + t.st + t.ro;
  const fieldText = (t: Tally) => andList([t.c ? count(t.c, "catch", "catches") : "", t.st ? count(t.st, "stumping") : "", t.ro ? count(t.ro, "run out") : ""].filter(Boolean));
  const field = [...all.values()].sort((x, y) => fielded(y) - fielded(x) || y.c - x.c || x.name.localeCompare(y.name))[0];
  const points = (t: Tally) => t.runs * PLAYER_POINTS.run + t.wickets * PLAYER_POINTS.wicket + fielded(t) * PLAYER_POINTS.field;
  const best = [...all.values()].sort((x, y) => points(y) - points(x) || y.wickets - x.wickets || x.name.localeCompare(y.name))[0];

  return {
    matches: i.matches,
    player: best && points(best) > 0 ? { name: best.name, team: best.team, text: andList([best.runs ? count(best.runs, "run") : "", best.wickets ? count(best.wickets, "wicket") : "", fieldText(best)].filter(Boolean)) } : null,
    batter: bat && bat.runs > 0 ? { name: bat.name, team: bat.team, text: `${count(bat.runs, "run")} in ${count(bat.innings, "innings", "innings")}` } : null,
    bowler: bowl && bowl.wickets > 0 ? { name: bowl.name, team: bowl.team, text: `${count(bowl.wickets, "wicket")} for ${count(bowl.runs, "run")}` } : null,
    fielder: field && fielded(field) > 0 ? { name: field.name, team: field.team, text: fieldText(field) } : null,
    match,
  };
}

const leaderOrNull = (x: unknown): AwardLeader | null => {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  const name = oneLine(o.name, 60);
  return name ? { name, team: oneLine(o.team, 40), text: oneLine(o.text, 120) } : null;
};

/** GET /api/tournament/<code>/awards' answer, read again in the browser; anything that is not one is no leaders. */
export function readLeaders(x: unknown): AwardLeaders {
  if (!x || typeof x !== "object" || Array.isArray(x)) return NO_LEADERS;
  const o = x as Record<string, unknown>;
  const match: Record<string, string> = {};
  if (o.match && typeof o.match === "object" && !Array.isArray(o.match)) {
    for (const [id, text] of Object.entries(o.match as Record<string, unknown>).slice(0, 300)) {
      const said = oneLine(text, 120);
      if (/^\d{1,3}$/.test(id) && said) match[id] = said;
    }
  }
  const matches = typeof o.matches === "number" && Number.isInteger(o.matches) && o.matches >= 0 ? Math.min(o.matches, 300) : 0;
  return { matches, player: leaderOrNull(o.player), batter: leaderOrNull(o.batter), bowler: leaderOrNull(o.bowler), fielder: leaderOrNull(o.fielder), match };
}

/** One award as the page shows it. */
export type AwardRow = {
  key: AwardKey;
  title: string;
  /** The name to show, or null when there is none yet. */
  name: string | null;
  /** Their team, when it is known. */
  team: string | null;
  /** "Leading", "Top of the scorecards", or null for a winner the organiser named (and for no name). */
  label: string | null;
  /** "187 runs in 4 innings", for a name from the scorecards. */
  text: string | null;
  /** What it says with no name: "To be named", "Named after every match". */
  empty: string | null;
};

/**
 * The awards a tournament gives, each with what the page can say of it
 * now: the winner the organiser named, else who leads on the scorecards
 * ("Leading" while matches are still to play, "Top of the scorecards"
 * once they all are), else that it is to be named. teamName: a team id's
 * name. Empty for a tournament with no awards.
 */
export function awardRows(a: Awards | null | undefined, format: Format, leaders: AwardLeaders, o: { over: boolean; teamName: (id: number | null) => string | null }): AwardRow[] {
  if (!a) return [];
  return AWARD_KEYS.filter((k) => a.has.includes(k)).map((k): AwardRow => {
    const title = awardTitle(k, format);
    if (k === "match") return { key: k, title, name: null, team: null, label: null, text: null, empty: AWARDS_COPY.everyMatch };
    const named = a.won?.[k];
    if (named) return { key: k, title, name: named.name, team: o.teamName(named.team), label: null, text: null, empty: null };
    const lead = leaders[k];
    if (lead) return { key: k, title, name: lead.name, team: lead.team || null, label: o.over ? AWARDS_COPY.fromScorecards : AWARDS_COPY.leading, text: lead.text || null, empty: null };
    return { key: k, title, name: null, team: null, label: null, text: null, empty: AWARDS_COPY.toBeNamed };
  });
}
