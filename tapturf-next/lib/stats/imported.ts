import { battingAverage, economy, oversOf } from "../cricket/rates";

/**
 * Career numbers a player brings from another scoring app (the site
 * owner, 8 Dec 2026, of CricHeroes: "explore possibilities of someone who
 * wants to bring their numbers ... and we can get them added", then "go
 * both" and "clearly always label stats from where they are coming ...
 * with links and all").
 *
 * The rules, which every screen and the database keep:
 *  - They are the player's own word. TapTurf never reads CricHeroes'
 *    site (its terms do not allow it): the player types the totals, or
 *    uploads a screenshot of their own stats screen, which is read for
 *    them and which they check before saving. So they are always shown
 *    as self-declared, with the link to their CricHeroes profile beside
 *    them when they gave one, so anyone can check.
 *  - They are never added into the stats from matches scored on TapTurf
 *    (career.ts): two blocks, each saying where it is from.
 *  - They earn no medal and feed no other number on TapTurf.
 *  - One set per account; the player can change it or take it off.
 *
 * Pure, relative imports only (npm run test:stats).
 */

export const IMPORT_SOURCE = "cricheroes";
export type ImportMethod = "typed" | "screenshot";

/**
 * What a player may declare. Only matches must be given; null is "not
 * given", which is never drawn as a 0. Short keys: they travel to the
 * database and back as they are.
 */
export type ImportedNumbers = {
  /** Matches. */
  m: number;
  /** Batting: innings, not outs, runs, highest (and whether not out), average, strike rate, fours, sixes, fifties, hundreds. */
  i: number | null;
  no: number | null;
  r: number | null;
  hs: number | null;
  hsno: boolean;
  avg: number | null;
  sr: number | null;
  f4: number | null;
  s6: number | null;
  c50: number | null;
  c100: number | null;
  /** Bowling: legal balls bowled (typed as overs), runs given, wickets, best figures (wickets for runs), economy. */
  ob: number | null;
  wr: number | null;
  w: number | null;
  bw: number | null;
  br: number | null;
  eco: number | null;
  /** Fielding: catches, stumpings, run outs. */
  c: number | null;
  st: number | null;
  ro: number | null;
};

/** A saved set as the player's own tab and their public profile read it. on: India's date it was last saved. */
export type Imported = { source: typeof IMPORT_SOURCE; link: string | null; method: ImportMethod; on: string; n: ImportedNumbers };

/** The most each whole number may be: a long career, and no more. */
export const IMPORT_MAX = { m: 5000, i: 5000, no: 5000, r: 200000, hs: 999, f4: 50000, s6: 50000, c50: 5000, c100: 5000, ob: 300000, wr: 300000, w: 10000, bw: 10, br: 999, c: 5000, st: 5000, ro: 5000 } as const;
/** The most each decimal may be (two places are kept). */
export const IMPORT_DEC_MAX = { avg: 999.99, sr: 999.99, eco: 99.99 } as const;

type IntKey = keyof typeof IMPORT_MAX;
type DecKey = keyof typeof IMPORT_DEC_MAX;
const INT_KEYS = Object.keys(IMPORT_MAX) as IntKey[];
const DEC_KEYS = Object.keys(IMPORT_DEC_MAX) as DecKey[];

const whole = (x: unknown, max: number): number | null => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? Math.min(max, Math.floor(x)) : null);
const dec = (x: unknown, max: number): number | null => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? Math.min(max, Math.round(x * 100) / 100) : null);

/** A set rebuilt key by key within bounds; null when there is no match count of at least 1. */
export function readImportedNumbers(x: unknown): ImportedNumbers | null {
  const o = (x && typeof x === "object" && !Array.isArray(x) ? x : {}) as Record<string, unknown>;
  const m = whole(o.m, IMPORT_MAX.m);
  if (!m) return null;
  const out = { m, hsno: o.hsno === true } as ImportedNumbers;
  for (const k of INT_KEYS) if (k !== "m") out[k] = whole(o[k], IMPORT_MAX[k]);
  for (const k of DEC_KEYS) out[k] = dec(o[k], IMPORT_DEC_MAX[k]);
  if (out.hs === null) out.hsno = false;
  return out;
}

/** A saved set as public.player_import_of answers it, or null for none (or one that is not a set). */
export function readImported(x: unknown): Imported | null {
  const o = (x && typeof x === "object" && !Array.isArray(x) ? x : {}) as Record<string, unknown>;
  const n = readImportedNumbers(o.n);
  if (!n || o.source !== IMPORT_SOURCE) return null;
  if (typeof o.on !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(o.on)) return null;
  return { source: IMPORT_SOURCE, link: typeof o.link === "string" ? readCricheroesLink(o.link) : null, method: o.method === "screenshot" ? "screenshot" : "typed", on: o.on, n };
}

/**
 * The first thing wrong with a set, in words for the player, or null.
 * Only what cannot be true of anyone's career: it is their word, so
 * nothing here judges whether a number is likely.
 */
export function importedProblem(n: ImportedNumbers): string | null {
  const has = (x: number | null): x is number => x !== null;
  if (has(n.i) && n.i > n.m) return "Innings can't be more than matches.";
  if (has(n.no) && n.no > (n.i ?? n.m)) return "Not outs can't be more than innings.";
  if (has(n.hs) && has(n.r) && n.hs > n.r) return "Your highest score can't be more than your runs.";
  if ((n.c50 ?? 0) + (n.c100 ?? 0) > (n.i ?? n.m)) return "Fifties and hundreds can't be more than innings.";
  if (has(n.c100) && n.c100 > 0 && has(n.hs) && n.hs < 100) return "A hundred needs a highest score of 100 or more.";
  if (has(n.bw) && has(n.w) && n.bw > n.w) return "Your best bowling can't have more wickets than your total.";
  if (has(n.br) && !has(n.bw)) return "Give the wickets of your best bowling too.";
  if (has(n.w) && n.w > 0 && has(n.ob) && n.ob === 0) return "Wickets need some overs bowled.";
  return null;
}

/** Overs as a cricketer types them ("45.2": 45 overs and 2 balls) to legal balls; null for anything else. */
export function oversToBalls(text: string): number | null {
  const m = /^(\d{1,5})(?:\.([0-5]))?$/.exec(text.trim());
  if (!m) return null;
  const balls = Number(m[1]) * 6 + Number(m[2] ?? 0);
  return balls <= IMPORT_MAX.ob ? balls : null;
}

/* ------------------------------------------------------------------ */
/* The link                                                            */
/* ------------------------------------------------------------------ */

const LINK_HOSTS = new Set(["cricheroes.com", "www.cricheroes.com", "cricheroes.in", "www.cricheroes.in", "ww.cricheroes.in"]);

/**
 * A CricHeroes player profile's address, as it is kept and shown:
 * https://cricheroes.com/player-profile/<number>/<name>. Found in
 * whatever was pasted (a phone's Share puts words around the link), on
 * CricHeroes' own hosts only, a player's profile only; the tab and
 * anything after it are left off. Null for anything else: no other site
 * is ever linked from a profile.
 */
export function readCricheroesLink(raw: string): string | null {
  for (const hit of raw.matchAll(/https?:\/\/[^\s<>"']+/gi)) {
    let u: URL;
    try {
      u = new URL(hit[0]);
    } catch {
      continue;
    }
    if (!LINK_HOSTS.has(u.hostname.toLowerCase())) continue;
    const m = /^\/player-profile\/(\d{1,12})(?:\/([A-Za-z0-9._-]{1,80}))?(?:\/|$)/.exec(u.pathname);
    if (!m) continue;
    return `https://cricheroes.com/player-profile/${m[1]}${m[2] ? `/${m[2]}` : ""}`;
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Words and tiles                                                     */
/* ------------------------------------------------------------------ */

export const IMPORT_COPY = {
  heading: "From CricHeroes",
  badge: "Self-declared",
  /** Under the heading on a public profile. */
  line: (name: string) => `${name} entered these from their CricHeroes profile. TapTurf did not score or check them.`,
  /** The same, to the player. */
  lineMine: "You entered these from your CricHeroes profile. TapTurf did not score or check them, so they show apart from your TapTurf stats and count toward no medal.",
  linkLabel: "CricHeroes profile",
  noLink: "No CricHeroes profile link given.",
  asOf: (day: string) => `As of ${day}`,
  fromScreenshot: "Read from a screenshot the player uploaded and checked.",
  edit: "Change",
  remove: "Take off",
  removeAsk: "Take your CricHeroes numbers off your profile?",
  removeYes: "Yes, take them off",
  removed: "Your CricHeroes numbers are off your profile.",
  /** The way in, for a player with none. */
  inviteTitle: "Played on CricHeroes?",
  inviteLine: "Bring your career numbers over. They show on your profile as self-declared, with your CricHeroes link, apart from what is scored on TapTurf.",
  inviteCta: "Add my CricHeroes numbers",
  /** The sheet. */
  sheetTitle: "Your CricHeroes numbers",
  sheetIntro: "Add them from a screenshot or type them. Either way they are your word: they show as self-declared and never mix with your TapTurf stats.",
  shotTitle: "From a screenshot",
  shotLine: "Open your profile in CricHeroes, go to Stats, and take a screenshot of Batting, Bowling and Fielding. Add up to 3.",
  shotPick: "Add screenshots",
  shotRead: "Read my numbers",
  shotReading: "Reading your screenshots",
  shotDone: "Check each number against your screenshots, fix any that are wrong, then save.",
  shotNothing: "No cricket stats could be read from that. Try a clearer screenshot of your Stats screen, or type them.",
  shotLimit: "That's enough screenshots for today. You can still type your numbers.",
  shotDown: "Screenshots can't be read right now. You can type your numbers.",
  shotPrivacy: "Your screenshots are read by Anthropic's AI for the numbers. TapTurf does not keep them.",
  typeTitle: "Or type them",
  linkField: "Your CricHeroes profile link",
  linkHint: "In CricHeroes, open your profile, tap Share and paste the link here. It shows beside your numbers so anyone can check them.",
  linkBad: "That is not a CricHeroes player profile link.",
  matchesNeeded: "Say how many matches you played.",
  agree: "These are my own numbers from CricHeroes.",
  agreeNeeded: "Tick the box to say these are your own numbers.",
  save: "Save",
  saving: "Saving",
  saved: "Saved. They show on your profile as self-declared.",
  limit: "You've changed these a few times today. Try again tomorrow.",
  failed: "That didn't save. Try again.",
  unavailable: "This isn't available right now.",
} as const;

/** How the stats scored on TapTurf are labelled, wherever they show beside (or without) an import. */
export const SOURCE_COPY = {
  tapturf: "Scored on TapTurf",
  /** On a public profile. */
  tapturfLine: (name: string) => `Scored ball by ball on TapTurf's Live Cricket Scorer, in matches where ${name} was tagged.`,
  tapturfLineMine: "Scored ball by ball on TapTurf's Live Cricket Scorer, in matches where you were tagged with your profile.",
  /**
   * Where the numbers are from, in two parts around the scorer's name (which is drawn as a link):
   * "From 6 matches scored ball by ball on TapTurf's " ... ", where Asha was tagged."
   */
  from: (matches: number, name: string | null): [string, string] => [
    `From ${matches.toLocaleString("en-IN")} ${matches === 1 ? "match" : "matches"} scored ball by ball on TapTurf's `,
    name ? `, where ${name} was tagged.` : ", where you were tagged with your profile.",
  ],
  scorerLabel: "Live Cricket Scorer",
  scorerHref: "/tools/cricket-live-scorer",
  /** A match in the player's own list. */
  scorecard: "Scorecard",
} as const;

export type ImportTile = { label: string; value: string };

const n0 = (x: number) => x.toLocaleString("en-IN");
const d2 = (x: number) => x.toFixed(2);

/** The batting average to show: the one declared, else worked out when innings, not outs and runs are all given. */
export function importedAverage(n: ImportedNumbers): string | null {
  if (n.avg !== null) return d2(n.avg);
  if (n.r === null || n.i === null || n.no === null) return null;
  const a = battingAverage(n.r, n.i - n.no);
  return a === "-" ? null : a;
}

/** The economy to show: the one declared, else worked out from the overs and the runs given. */
export function importedEconomy(n: ImportedNumbers): string | null {
  if (n.eco !== null) return d2(n.eco);
  if (n.ob === null || n.wr === null) return null;
  const e = economy(n.wr, n.ob);
  return e === "-" ? null : e;
}

/** The tiles of each block, only for what was given: nothing is ever drawn for a number the player did not declare. */
export function importedTiles(n: ImportedNumbers): { head: ImportTile[]; batting: ImportTile[]; bowling: ImportTile[]; fielding: ImportTile[] } {
  const t = (label: string, v: number | null, fmt: (x: number) => string = n0): ImportTile[] => (v === null ? [] : [{ label, value: fmt(v) }]);
  const s = (label: string, v: string | null): ImportTile[] => (v === null ? [] : [{ label, value: v }]);
  return {
    head: [{ label: n.m === 1 ? "Match" : "Matches", value: n0(n.m) }, ...t("Runs", n.r), ...t(n.w === 1 ? "Wicket" : "Wickets", n.w)],
    batting: [
      ...t("Innings", n.i),
      ...t("Not out", n.no),
      ...s("Highest", n.hs === null ? null : `${n.hs}${n.hsno ? "*" : ""}`),
      ...s("Average", importedAverage(n)),
      ...t("Strike rate", n.sr, (x) => x.toFixed(1)),
      ...t("Fours", n.f4),
      ...t("Sixes", n.s6),
      ...t("Fifties", n.c50),
      ...t("Hundreds", n.c100),
    ],
    bowling: [...s("Overs", n.ob === null ? null : oversOf(n.ob)), ...t("Runs given", n.wr), ...s("Best", n.bw === null ? null : `${n.bw}/${n.br ?? 0}`), ...s("Economy", importedEconomy(n))],
    fielding: [...t(n.c === 1 ? "Catch" : "Catches", n.c), ...t(n.st === 1 ? "Stumping" : "Stumpings", n.st), ...t(n.ro === 1 ? "Run out" : "Run outs", n.ro)],
  };
}

/** The fields of the form, in the order they are asked, each with its key. Overs are typed as text ("45.2"). */
export const IMPORT_FIELDS: { group: "Batting" | "Bowling" | "Fielding"; key: IntKey | DecKey | "overs"; label: string; decimal?: true }[] = [
  { group: "Batting", key: "i", label: "Innings" },
  { group: "Batting", key: "no", label: "Not outs" },
  { group: "Batting", key: "r", label: "Runs" },
  { group: "Batting", key: "hs", label: "Highest score" },
  { group: "Batting", key: "avg", label: "Average", decimal: true },
  { group: "Batting", key: "sr", label: "Strike rate", decimal: true },
  { group: "Batting", key: "f4", label: "Fours" },
  { group: "Batting", key: "s6", label: "Sixes" },
  { group: "Batting", key: "c50", label: "Fifties" },
  { group: "Batting", key: "c100", label: "Hundreds" },
  { group: "Bowling", key: "overs", label: "Overs" },
  { group: "Bowling", key: "wr", label: "Runs given" },
  { group: "Bowling", key: "w", label: "Wickets" },
  { group: "Bowling", key: "bw", label: "Best: wickets" },
  { group: "Bowling", key: "br", label: "Best: for runs" },
  { group: "Bowling", key: "eco", label: "Economy", decimal: true },
  { group: "Fielding", key: "c", label: "Catches" },
  { group: "Fielding", key: "st", label: "Stumpings" },
  { group: "Fielding", key: "ro", label: "Run outs" },
];

/** What the form holds while it is typed: text for each field (blank: not given). */
export type ImportDraft = { m: string; hsno: boolean } & Partial<Record<(typeof IMPORT_FIELDS)[number]["key"], string>>;

/** A draft of a set, for the form (a saved set to change, or what a screenshot gave). */
export function draftOf(n: ImportedNumbers): ImportDraft {
  const d: ImportDraft = { m: String(n.m), hsno: n.hsno };
  for (const f of IMPORT_FIELDS) {
    if (f.key === "overs") {
      if (n.ob !== null) d.overs = oversOf(n.ob);
    } else {
      const v = n[f.key];
      if (v !== null) d[f.key] = String(v);
    }
  }
  return d;
}

/**
 * The set a draft says, or what is wrong with it. Blank is "not given";
 * anything typed must be a number of its kind (a whole number, a decimal
 * for the three rates, overs as 45.2).
 */
export function numbersOfDraft(d: ImportDraft): { ok: ImportedNumbers } | { error: string } {
  const raw: Record<string, unknown> = { hsno: d.hsno === true };
  if (!/^\d{1,5}$/.test(d.m.trim()) || Number(d.m) < 1) return { error: IMPORT_COPY.matchesNeeded };
  raw.m = Number(d.m);
  for (const f of IMPORT_FIELDS) {
    const text = (d[f.key] ?? "").trim();
    if (!text) continue;
    if (f.key === "overs") {
      const balls = oversToBalls(text);
      if (balls === null) return { error: "Overs look like 45 or 45.2 (the last digit is balls, 0 to 5)." };
      raw.ob = balls;
    } else if (f.decimal) {
      if (!/^\d{1,3}(\.\d{1,2})?$/.test(text)) return { error: `${f.label} should be a number like 24.5.` };
      raw[f.key] = Number(text);
    } else {
      if (!/^\d{1,6}$/.test(text)) return { error: `${f.label} should be a whole number.` };
      raw[f.key] = Number(text);
    }
  }
  const n = readImportedNumbers(raw);
  if (!n) return { error: IMPORT_COPY.matchesNeeded };
  const problem = importedProblem(n);
  return problem ? { error: problem } : { ok: n };
}
