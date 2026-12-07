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
 * 7 Dec 2026, the site owner again: "add an Award for MVP for a
 * tournament, based on batting, bowling and fielding all three aspects.
 * Also, Awards section should be customisable meaning we should be able
 * rename it, make changes etc. Also, an option in the awards where we dont
 * repeat players in awards." So: a sixth award, the MVP, by points from
 * all three (PLAYER_POINTS); the section's heading and each award's name
 * can be the organiser's own words (`title`, `names`); the organiser can
 * add awards of their own (`more`: a name, and a winner they type); and
 * with `once` a player named or leading for one award is passed over for
 * the next (awardPicks).
 *
 * Pure, relative imports only, tested in awards.test.ts
 * (npm run test:tournament).
 */

export type AwardKey = "match" | "mvp" | "player" | "batter" | "bowler" | "fielder";
/** Every award, in the order the screens list them, which is also the order a player is passed over in (the MVP first). */
export const AWARD_KEYS: readonly AwardKey[] = ["match", "mvp", "player", "batter", "bowler", "fielder"];
/** The ones given once, when the tournament is over (all but the player of each match). */
export type EndAward = Exclude<AwardKey, "match">;
export const END_AWARDS: readonly EndAward[] = ["mvp", "player", "batter", "bowler", "fielder"];

/** A winner as the organiser named them: a name, and their team's id when one was picked. */
export type AwardWinner = { name: string; team: number | null };
/** An award of the organiser's own: its name, and its winner once typed. */
export type OwnAward = { name: string; won?: AwardWinner };
export type Awards = {
  /** The awards this tournament gives. */
  has: AwardKey[];
  /** The winners the organiser has named so far. */
  won?: Partial<Record<EndAward, AwardWinner>>;
  /** The section's heading in the organiser's words; absent: "Awards". */
  title?: string;
  /** Awards the organiser renamed, by key; absent: awardTitle's own name. */
  names?: Partial<Record<AwardKey, string>>;
  /** Awards of the organiser's own, in the order they were added. */
  more?: OwnAward[];
  /** One award a player: someone named or leading for one award is passed over for the next. */
  once?: true;
};

export const AWARD_NAME_MAX = 40;
/** An award's own name, and the section's heading. */
export const AWARD_TITLE_MAX = 30;
/** Awards of the organiser's own a tournament can have. */
export const OWN_AWARDS_MAX = 5;
/** A new tournament gives all six unless the organiser takes one off. */
export const AWARDS_DEFAULT: readonly AwardKey[] = AWARD_KEYS;

/** An award's name. The best player overall is "of the tournament" in a league and "of the series" in a series or a tri-series. */
export function awardTitle(k: AwardKey, format: Format): string {
  switch (k) {
    case "match":
      return "Player of the match";
    case "mvp":
      return "MVP";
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
  setup: "Shown on the tournament's page. You name the winners; for matches scored live, TapTurf shows who leads. Rename them or add your own later, under Manage, Awards.",
  /** On the phone's Tournament Manager, where no match has a scorecard. */
  setupLocal: "You name the winners as the tournament goes.",
  everyMatch: "Named after every match",
  toBeNamed: "To be named",
  leading: "Leading",
  /** Once every match is played and the organiser has named nobody. */
  fromScorecards: "Top of the scorecards",
  /** How a leader is worked out, said once under the list. */
  how: "Who leads is worked out from the matches scored live on TapTurf: most runs, most wickets, and most catches, stumpings and run outs. The MVP and the best player count all three in points: 1 for a run, 20 for a wicket, 8 for a catch, stumping or run out. The organiser names the winners.",
  /** Said with it when the tournament gives one award a player. */
  howOnce: "One award a player: someone named or leading for one award is passed over for the next, the MVP first.",
  nameLabel: "Winner's name",
  useLeader: "Use",
  potmLabel: "Player of the match (optional)",
  /** The organiser's sheet. */
  onceLabel: "One award a player",
  onceDetail: "Nobody is shown for two awards: a player named or leading for one is passed over for the next, the MVP first.",
  renameLabel: "Rename",
  sectionLabel: "Section name",
  ownHeading: "Your own awards",
  ownHint: "Add any award you like, such as Best catch or Fair play. You type its winner.",
  ownAdd: "Add an award",
  ownName: "Award's name",
  ownRemove: "Remove",
  /** Under a name that another award already has, when it gives one award a player. */
  repeated: (other: string) => `Already named for ${other}.`,
} as const;

const oneLine = (x: unknown, max: number) => (typeof x === "string" ? x.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "");

/** A typed name for an award: one line, 40 characters at most; nothing when it reads as a phone number, an email address or a link. */
export function readAwardName(x: unknown): string {
  const s = oneLine(x, AWARD_NAME_MAX);
  if (!s || /@|https?:|www\.|\d[\d\s().+-]{5,}\d/i.test(s)) return "";
  return s;
}

/** An award's own name, or the section's heading, as typed: one line, 30 characters; nothing when it reads as a phone number, an email address or a link. */
export function readAwardTitle(x: unknown): string {
  return readAwardName(oneLine(x, AWARD_TITLE_MAX));
}

const asObject = (x: unknown): Record<string, unknown> => (x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : {});

function readWinner(v: unknown, teams: number): AwardWinner | null {
  if (!v || typeof v !== "object") return null;
  const name = readAwardName((v as Record<string, unknown>).name);
  const team = (v as Record<string, unknown>).team;
  return name ? { name, team: typeof team === "number" && Number.isInteger(team) && team >= 1 && team <= teams ? team : null } : null;
}

/**
 * Awards as they were stored or sent, every part within limits; null for
 * none (a tournament from before awards, or one that gives none, has none
 * of its own and has named nobody). teams: how many teams, for a winner's
 * team. A key is kept only when it says something: no `title` that is the
 * usual heading, no empty `names` or `more`, `once` only when on.
 */
export function readAwards(x: unknown, teams: number): Awards | null {
  if (!x || typeof x !== "object" || Array.isArray(x)) return null;
  const o = x as Record<string, unknown>;
  const asked = Array.isArray(o.has) ? o.has : [];
  const has = AWARD_KEYS.filter((k) => asked.includes(k));
  const w = asObject(o.won);
  const won: Partial<Record<EndAward, AwardWinner>> = {};
  for (const k of END_AWARDS) {
    const winner = has.includes(k) ? readWinner(w[k], teams) : null;
    if (winner) won[k] = winner;
  }
  const more: OwnAward[] = [];
  for (const v of Array.isArray(o.more) ? o.more.slice(0, 20) : []) {
    const name = readAwardTitle(asObject(v).name);
    if (!name || more.length >= OWN_AWARDS_MAX) continue;
    const winner = readWinner(asObject(v).won, teams);
    more.push(winner ? { name, won: winner } : { name });
  }
  if (!has.length && !more.length) return null;
  const n = asObject(o.names);
  const names: Partial<Record<AwardKey, string>> = {};
  for (const k of AWARD_KEYS) {
    const name = has.includes(k) ? readAwardTitle(n[k]) : "";
    if (name) names[k] = name;
  }
  const title = readAwardTitle(o.title);
  return {
    has,
    ...(Object.keys(won).length ? { won } : {}),
    ...(title && title !== AWARDS_COPY.heading ? { title } : {}),
    ...(Object.keys(names).length ? { names } : {}),
    ...(more.length ? { more } : {}),
    ...(o.once === true ? { once: true as const } : {}),
  };
}

/** An award's name on this tournament: the organiser's own when they renamed it, else awardTitle's. */
export function awardName(a: Pick<Awards, "names"> | null | undefined, k: AwardKey, format: Format): string {
  return a?.names?.[k] || awardTitle(k, format);
}

/** The section's heading: the organiser's own, else "Awards". */
export const awardsHeading = (a: Pick<Awards, "title"> | null | undefined): string => a?.title || AWARDS_COPY.heading;

/** "Player of the match, Player of the series, Best batter and Best fielder": the awards in a sentence's list, by the names this tournament uses, its own awards last. */
export function awardsList(a: Pick<Awards, "has" | "names" | "more">, format: Format): string {
  const names = [...AWARD_KEYS.filter((k) => a.has.includes(k)).map((k) => awardName(a, k, format)), ...(a.more ?? []).map((m) => m.name)];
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
  mvp: AwardLeader | null;
  player: AwardLeader | null;
  batter: AwardLeader | null;
  bowler: AwardLeader | null;
  fielder: AwardLeader | null;
  /** Each list from its top (the leader first), RANKS_MAX deep, for a tournament that gives one award a player. */
  ranks: Partial<Record<EndAward, AwardLeader[]>>;
  /** Fixture id to its scorecard's player of the match. */
  match: Record<string, string>;
};

export const NO_LEADERS: AwardLeaders = { matches: 0, mvp: null, player: null, batter: null, bowler: null, fielder: null, ranks: {}, match: {} };
/** How far down each list the answer goes: enough to pass over everyone the other awards could hold. */
export const RANKS_MAX = 10;

/** What a run, a wicket and a catch, stumping or run out count toward the MVP and the best player (AWARDS_COPY.how says the same). */
export const PLAYER_POINTS = { run: 1, wicket: 20, field: 8 } as const;

/** One player's numbers across the scorecards read. */
export type PlayerTally = { name: string; team: string; runs: number; wickets: number; c: number; st: number; ro: number };
/** A player's MVP points, by what they came from. */
export type MvpPoints = { bat: number; bowl: number; field: number; total: number };
export function mvpPoints(t: Pick<PlayerTally, "runs" | "wickets" | "c" | "st" | "ro">): MvpPoints {
  const bat = t.runs * PLAYER_POINTS.run;
  const bowl = t.wickets * PLAYER_POINTS.wicket;
  const field = (t.c + t.st + t.ro) * PLAYER_POINTS.field;
  return { bat, bowl, field, total: bat + bowl + field };
}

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

const real = (name: string) => !!name.trim() && !PLACEHOLDER.test(name.trim());

/** Every named player's runs, wickets and wickets in the field, from the scorecards read (the scorer's placeholders are nobody). In no order. */
export function playerTallies(i: Pick<AwardInput, "batters" | "bowlers" | "outs">): PlayerTally[] {
  const all = new Map<string, PlayerTally>();
  const at = (team: string, name: string) => {
    const k = key(team, name);
    let t = all.get(k);
    if (!t) all.set(k, (t = { name, team, runs: 0, wickets: 0, c: 0, st: 0, ro: 0 }));
    return t;
  };
  for (const b of i.batters) if (real(b.name)) at(b.team, b.name).runs += b.runs;
  for (const b of i.bowlers) if (real(b.name)) at(b.team, b.name).wickets += b.wickets;
  for (const o of i.outs) {
    const f = fielderOf(o.how);
    if (f && real(f.name) && o.team) at(o.team, f.name)[f.kind]++;
  }
  return [...all.values()];
}

const fielded = (t: PlayerTally) => t.c + t.st + t.ro;
/** "2 catches, 1 stumping and 1 run out". */
export const fieldText = (t: Pick<PlayerTally, "c" | "st" | "ro">) => andList([t.c ? count(t.c, "catch", "catches") : "", t.st ? count(t.st, "stumping") : "", t.ro ? count(t.ro, "run out") : ""].filter(Boolean));
/** Most points first; level players by more wickets, then by name, so the order never flips. */
export const byPoints = (x: PlayerTally, y: PlayerTally) => mvpPoints(y).total - mvpPoints(x).total || y.wickets - x.wickets || x.name.localeCompare(y.name);
/** Most in the field first, then more catches, then by name. */
export const byFielding = (x: PlayerTally, y: PlayerTally) => fielded(y) - fielded(x) || y.c - x.c || x.name.localeCompare(y.name);

/** Who leads each award, from the scorecards read. A name that is the scorer's placeholder is nobody; level players go by fewer balls or runs, then by name, so the answer is always the same. */
export function awardLeaders(i: AwardInput): AwardLeaders {
  const match: Record<string, string> = {};
  for (const p of i.potm) if (p.text.trim() && !PLACEHOLDER.test(p.text.split(",")[0].trim())) match[String(p.fixture)] = p.text.trim();
  if (!i.matches) return { ...NO_LEADERS, match };

  const all = playerTallies(i);
  const batters = i.batters.filter((b) => real(b.name) && b.runs > 0).sort((x, y) => y.runs - x.runs || x.balls - y.balls || x.name.localeCompare(y.name));
  const bowlers = i.bowlers.filter((b) => real(b.name) && b.wickets > 0).sort((x, y) => y.wickets - x.wickets || x.runs - y.runs || x.name.localeCompare(y.name));
  const fielders = all.filter((t) => fielded(t) > 0).sort(byFielding);
  const best = all.filter((t) => mvpPoints(t).total > 0).sort(byPoints);
  const numbers = (t: PlayerTally) => andList([t.runs ? count(t.runs, "run") : "", t.wickets ? count(t.wickets, "wicket") : "", fieldText(t)].filter(Boolean));

  const ranks: Record<EndAward, AwardLeader[]> = {
    mvp: best.slice(0, RANKS_MAX).map((t) => ({ name: t.name, team: t.team, text: `${count(mvpPoints(t).total, "point")}: ${numbers(t)}` })),
    player: best.slice(0, RANKS_MAX).map((t) => ({ name: t.name, team: t.team, text: numbers(t) })),
    batter: batters.slice(0, RANKS_MAX).map((b) => ({ name: b.name, team: b.team, text: `${count(b.runs, "run")} in ${count(b.innings, "innings", "innings")}` })),
    bowler: bowlers.slice(0, RANKS_MAX).map((b) => ({ name: b.name, team: b.team, text: `${count(b.wickets, "wicket")} for ${count(b.runs, "run")}` })),
    fielder: fielders.slice(0, RANKS_MAX).map((t) => ({ name: t.name, team: t.team, text: fieldText(t) })),
  };
  return { matches: i.matches, mvp: ranks.mvp[0] ?? null, player: ranks.player[0] ?? null, batter: ranks.batter[0] ?? null, bowler: ranks.bowler[0] ?? null, fielder: ranks.fielder[0] ?? null, ranks, match };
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
  const r = asObject(o.ranks);
  const ranks: Partial<Record<EndAward, AwardLeader[]>> = {};
  for (const k of END_AWARDS) {
    const list = (Array.isArray(r[k]) ? (r[k] as unknown[]) : []).slice(0, RANKS_MAX).map(leaderOrNull).filter((x): x is AwardLeader => x !== null);
    if (list.length) ranks[k] = list;
  }
  return { matches, mvp: leaderOrNull(o.mvp), player: leaderOrNull(o.player), batter: leaderOrNull(o.batter), bowler: leaderOrNull(o.bowler), fielder: leaderOrNull(o.fielder), ranks, match };
}

/* ------------------------------------------------------------------ */
/* One award a player                                                  */
/* ------------------------------------------------------------------ */

type Person = { name: string; team: string | null };
const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
/** The same player: the same name, and the same team when both have one. */
export const samePlayer = (x: Person, y: Person): boolean => plain(x.name) !== "" && plain(x.name) === plain(y.name) && (!x.team || !y.team || plain(x.team) === plain(y.team));

/**
 * Who the scorecards put forward for each end-of-tournament award this
 * tournament gives. Without `once` that is each list's leader. With it,
 * nobody is put forward twice: going down the awards in the screens' order
 * (the MVP first), each takes the first player on its list whom no other
 * award holds, where "holds" means the organiser named them for another
 * award (their own awards too) or an earlier award here took them. An
 * award the organiser has named still gets its pick (what "Use" offers),
 * worked out as if it had no name. null: nobody left on that list.
 */
export function awardPicks(a: Awards, leaders: AwardLeaders, teamName: (id: number | null) => string | null): Partial<Record<EndAward, AwardLeader | null>> {
  const out: Partial<Record<EndAward, AwardLeader | null>> = {};
  const given = END_AWARDS.filter((k) => a.has.includes(k));
  if (!a.once) {
    for (const k of given) out[k] = leaders[k];
    return out;
  }
  const named = (k: EndAward): Person | null => (a.won?.[k] ? { name: a.won[k]!.name, team: teamName(a.won[k]!.team) } : null);
  const own: Person[] = (a.more ?? []).flatMap((m) => (m.won ? [{ name: m.won.name, team: teamName(m.won.team) }] : []));
  const picked: Person[] = [];
  for (const k of given) {
    const others = [...own, ...given.filter((x) => x !== k).flatMap((x) => named(x) ?? []), ...picked];
    const list = leaders.ranks[k] ?? (leaders[k] ? [leaders[k]!] : []);
    const pick = list.find((p) => !others.some((o) => samePlayer(o, { name: p.name, team: p.team || null }))) ?? null;
    out[k] = pick;
    // What this award holds from here on: the organiser's winner when there is one, else its pick.
    const holds = named(k) ?? (pick ? { name: pick.name, team: pick.team || null } : null);
    if (holds && !named(k)) picked.push(holds);
  }
  return out;
}

/** The other award (its name) that already has this player, for a tournament that gives one award a player; null when none does. at: the award being typed, a key or an own award's place. */
export function repeatedIn(a: Awards, at: EndAward | number, who: Person, format: Format, teamName: (id: number | null) => string | null): string | null {
  if (!a.once || !plain(who.name)) return null;
  for (const k of END_AWARDS) {
    const w = a.won?.[k];
    if (k !== at && a.has.includes(k) && w && samePlayer(who, { name: w.name, team: teamName(w.team) })) return awardName(a, k, format);
  }
  const more = a.more ?? [];
  for (let i = 0; i < more.length; i++) {
    const w = more[i].won;
    if (i !== at && w && samePlayer(who, { name: w.name, team: teamName(w.team) })) return more[i].name;
  }
  return null;
}

/** One award as the page shows it. */
export type AwardRow = {
  /** An award's key, or "own1", "own2" for the organiser's own. */
  key: AwardKey | `own${number}`;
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
 * name. Empty for a tournament with no awards. With `once`, who leads is
 * awardPicks' answer, so nobody shows for two awards.
 */
export function awardRows(a: Awards | null | undefined, format: Format, leaders: AwardLeaders, o: { over: boolean; teamName: (id: number | null) => string | null }): AwardRow[] {
  if (!a) return [];
  const picks = awardPicks(a, leaders, o.teamName);
  const rows = AWARD_KEYS.filter((k) => a.has.includes(k)).map((k): AwardRow => {
    const title = awardName(a, k, format);
    if (k === "match") return { key: k, title, name: null, team: null, label: null, text: null, empty: AWARDS_COPY.everyMatch };
    const named = a.won?.[k];
    if (named) return { key: k, title, name: named.name, team: o.teamName(named.team), label: null, text: null, empty: null };
    const lead = picks[k];
    if (lead) return { key: k, title, name: lead.name, team: lead.team || null, label: o.over ? AWARDS_COPY.fromScorecards : AWARDS_COPY.leading, text: lead.text || null, empty: null };
    return { key: k, title, name: null, team: null, label: null, text: null, empty: AWARDS_COPY.toBeNamed };
  });
  // The organiser's own awards last: a winner they typed, or still to be named.
  const own = (a.more ?? []).map((m, i): AwardRow => (m.won ? { key: `own${i + 1}`, title: m.name, name: m.won.name, team: o.teamName(m.won.team), label: null, text: null, empty: null } : { key: `own${i + 1}`, title: m.name, name: null, team: null, label: null, text: null, empty: AWARDS_COPY.toBeNamed }));
  return [...rows, ...own];
}

/* ------------------------------------------------------------------ */
/* The organiser's sheet: awards as they are being typed               */
/* ------------------------------------------------------------------ */

/** Awards while they are typed (names not cleaned yet), with every key that says nothing left out, so the draft is small and a save sends only what was set. */
export function tidyAwards(a: Awards): Awards {
  const won = Object.fromEntries(Object.entries(a.won ?? {}).filter(([k, w]) => a.has.includes(k as EndAward) && w && w.name.trim()));
  const names = Object.fromEntries(Object.entries(a.names ?? {}).filter(([, n]) => typeof n === "string" && n !== ""));
  return {
    has: AWARD_KEYS.filter((k) => a.has.includes(k)),
    ...(Object.keys(won).length ? { won } : {}),
    ...(a.title ? { title: a.title } : {}),
    ...(Object.keys(names).length ? { names } : {}),
    ...(a.more?.length ? { more: a.more } : {}),
    ...(a.once ? { once: true as const } : {}),
  };
}

/** What is wrong with awards as typed, in words for the organiser, or null when they can be saved. */
export function awardsProblem(a: Awards, format: Format): string | null {
  const NO = "no phone number, email or link.";
  if (a.title?.trim() && !readAwardTitle(a.title)) return `Section name: ${NO}`;
  for (const k of AWARD_KEYS) {
    if (!a.has.includes(k)) continue;
    const n = a.names?.[k];
    if (n?.trim() && !readAwardTitle(n)) return `${awardTitle(k, format)}: a name for the award only, ${NO}`;
    const w = k === "match" ? undefined : a.won?.[k];
    if (w?.name.trim() && !readAwardName(w.name)) return `${awardName(a, k, format)}: type the player's name only, ${NO}`;
  }
  for (const m of a.more ?? []) {
    if (!m.name.trim()) {
      if (m.won?.name.trim()) return "Give your own award a name, or remove it.";
      continue;
    }
    if (!readAwardTitle(m.name)) return `${m.name.trim()}: a name for the award only, ${NO}`;
    if (m.won?.name.trim() && !readAwardName(m.won.name)) return `${m.name.trim()}: type the winner's name only, ${NO}`;
  }
  return null;
}
