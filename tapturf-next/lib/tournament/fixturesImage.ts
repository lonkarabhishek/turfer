// Relative imports only, so the tournament tests run this (lib/tournament/fixturesImage.test.ts).

import { dayLabel, fixtureTitle, groupFixtures, timeLabel } from "./format";
import { ownOvers } from "./overs";
import { formatLabel, type Resolved } from "./standings";
import type { Tournament } from "./types";

/**
 * "Share fixtures" on a tournament's page (the site owner, 6 Dec 2026: "In
 * the matches of a tournament can you help make a share fixtures image as
 * well please?"): the tournament's matches as a picture anyone on the page
 * can share or save. This file is everything the picture says: the
 * tournament's name, its format in the page's own words, then every match
 * in the page's own order (groupFixtures), each with its name, its two
 * sides as the page names them (a playoff still waiting says its places),
 * when it is played and, once it has one, its result in the page's words.
 * A picture holds PER_PAGE matches at most; with more there are several,
 * marked "1 of 2". Drawn on the phone (components/tournament/drawFixtures.ts);
 * nothing is sent to TapTurf.
 */

/** The most matches on one picture: at 1080 wide, twelve two-line rows still read on a phone. */
export const PER_PAGE = 12;
/** A picture's room in half rows: a match takes two, a round's heading one. */
const ROOM = PER_PAGE * 2;
const MATCH_ROOM = 2;
const HEADING_ROOM = 1;
/** The share sheet is handed every picture at once up to this many; with more, the one on screen. */
export const SHARE_ALL_MAX = 10;

export type FixtureLine = {
  /** "Match 3", "Final · 7 overs": the name on the match's card. */
  name: string;
  /** The two sides as the page names them: a team, or a place still to be filled ("1st", "Winner SF1"). */
  home: string;
  away: string;
  /** "Sat 12 Dec, 5 pm"; empty when the organiser set no day or time. */
  when: string;
  /** "Titans won by 9 runs" for a match with a result, else null. */
  result: string | null;
};

export type FixtureItem = { kind: "heading"; text: string } | ({ kind: "match" } & FixtureLine);

export type FixturesPage = {
  /** "FIXTURES", or "FIXTURES AND RESULTS" once a match has a result. */
  eyebrow: string;
  /** The tournament's name. */
  title: string;
  /** "League + final · 6 overs a side · Kings Turf Arena". */
  detail: string;
  /** "1 of 2", or null for the only picture. */
  marker: string | null;
  items: FixtureItem[];
  /** The word between the two sides. */
  versus: string;
  /** "tapturf.in/tournament/abcdefghijkl". */
  link: string;
  footer: string;
  fileName: string;
  /** The picture in words, for a screen reader. */
  alt: string;
};

export type FixturesImage = {
  pages: FixturesPage[];
  /** How many matches the pictures list between them. */
  matches: number;
};

export type FixturesInput = Pick<Tournament, "code" | "name" | "teams" | "fixtures"> & { settings: Pick<Tournament["settings"], "format" | "legs" | "matches" | "playoffs" | "overs" | "venue" | "fixtureOvers"> };

const VERSUS = "v";

const oneLine = (s: string | null | undefined, max: number) => (s ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30);

/** A match's day and time exactly as its card says them: "Sat 12 Dec, 5 pm", "Sat 12 Dec", or nothing. */
export function fixtureWhen(f: { day: string | null; time: string | null }): string {
  return [f.day ? dayLabel(f.day) : null, f.time ? timeLabel(f.time) : null].filter(Boolean).join(", ");
}

/** "6 overs a side". */
const oversWords = (overs: number) => `${overs} ${overs === 1 ? "over" : "overs"} a side`;

type Section = { title: string | null; lines: FixtureLine[] };

/** Sections onto pictures: a heading is said again where its matches run on, and never ends a picture. */
function paginate(sections: Section[], room: number): FixtureItem[][] {
  const pages: FixtureItem[][] = [];
  let page: FixtureItem[] = [];
  let used = 0;
  for (const s of sections) {
    let headed = false;
    for (const line of s.lines) {
      const need = MATCH_ROOM + (s.title && !headed ? HEADING_ROOM : 0);
      if (page.length && used + need > room) {
        pages.push(page);
        page = [];
        used = 0;
        headed = false;
      }
      if (s.title && !headed) {
        page.push({ kind: "heading", text: s.title });
        used += HEADING_ROOM;
        headed = true;
      }
      page.push({ kind: "match", ...line });
      used += MATCH_ROOM;
    }
  }
  if (page.length) pages.push(page);
  return pages;
}

/** As few pictures as hold everything, and then as even as they can be: 13 matches are 7 and 6, not 12 and 1. */
function pagesOf(sections: Section[]): FixtureItem[][] {
  const full = paginate(sections, ROOM);
  if (full.length < 2) return full;
  for (let room = MATCH_ROOM + HEADING_ROOM; room < ROOM; room++) {
    const even = paginate(sections, room);
    if (even.length === full.length) return even;
  }
  return full;
}

const sentence = (m: FixtureLine) => `${m.name}: ${m.home} ${VERSUS} ${m.away}${m.when ? `, ${m.when}` : ""}${m.result ? `. ${m.result}` : ""}.`;

/**
 * What the pictures say, from the page's own tournament and resolved
 * fixtures (resolve().fixtures, the organiser's order). Null without a
 * name, a match or a real code.
 *
 * The order is the Matches list's own (groupFixtures): by day when the
 * organiser set days (each match says its day, so no heading repeats it),
 * else round by round under "Round 1", "Round 2", then the playoffs under
 * the page's own headings. A series with no days is one list.
 */
export function fixturesImage(t: FixturesInput, fixtures: Resolved[]): FixturesImage | null {
  const title = oneLine(t.name, 80);
  if (!title || fixtures.length === 0 || !/^[a-z0-9]{12}$/.test(t.code)) return null;
  const s = t.settings;
  const lineOf = (r: Resolved): FixtureLine => {
    const own = ownOvers(s, r.fixture.id);
    const name = fixtureTitle(r.fixture, t.fixtures, s.playoffs);
    return {
      name: own ? `${name} · ${own} overs` : name,
      home: oneLine(r.homeLabel, 40),
      away: oneLine(r.awayLabel, 40),
      when: fixtureWhen(r.fixture),
      result: r.state === "done" && r.text ? oneLine(r.text, 90) || null : null,
    };
  };
  const sections: Section[] = groupFixtures(fixtures, t.teams, s.format === "bilateral", s.playoffs).map((g) => ({
    // A round's or the playoffs' heading, as the page has it. A day's is left to each match's own line, and a series' "Matches" says nothing the picture's top does not.
    title: g.key.startsWith("p:") || (g.key.startsWith("r:") && g.key !== "r:all") ? g.title : null,
    lines: g.items.map(lineOf),
  }));
  const lists = pagesOf(sections);
  const played = fixtures.some((r) => r.state === "done");
  const eyebrow = played ? "FIXTURES AND RESULTS" : "FIXTURES";
  const detail = [formatLabel(s), s.overs ? oversWords(s.overs) : "", oneLine(s.venue?.name, 60)].filter(Boolean).join(" · ");
  const link = `tapturf.in/tournament/${t.code}`;
  const base = `fixtures-${slug(title) || "tapturf"}`;
  const pages = lists.map((items, i): FixturesPage => {
    const marker = lists.length > 1 ? `${i + 1} of ${lists.length}` : null;
    const said = items.map((x) => (x.kind === "heading" ? `${x.text}.` : sentence(x))).join(" ");
    return {
      eyebrow,
      title,
      detail,
      marker,
      items,
      versus: VERSUS,
      link,
      footer: "Fixtures on TapTurf",
      fileName: `${base}${marker ? `-${i + 1}` : ""}.png`,
      alt: `${title}, ${played ? "fixtures and results" : "fixtures"}${marker ? `, picture ${marker}` : ""}. ${said}`,
    };
  });
  return { pages, matches: fixtures.length };
}

export const FIXTURES_COPY = {
  open: "Share fixtures",
  title: "Share fixtures",
  subtitle: "The matches as a picture, to send to your group or save. It is made on your phone; nothing is uploaded.",
  share: "Share",
  save: "Save image",
  previous: "Previous picture",
  next: "Next picture",
  saved: "Saved the picture to your downloads.",
  failed: "Couldn't make the picture.",
  shareFailed: "Couldn't share the pictures together. Share or save them one at a time.",
} as const;

/** Under the buttons when there are several pictures: what each one does with them. */
export function severalNote(pages: number): string {
  if (pages < 2) return "";
  return pages > SHARE_ALL_MAX
    ? `${pages} pictures. Share and Save image take the one you see.`
    : `${pages} pictures. Share sends them all where your phone takes several at once, else the one you see. Save image saves the one you see.`;
}

/** "Saved picture 2 of 3 to your downloads." */
export const savedNote = (marker: string | null): string => (marker ? `Saved picture ${marker} to your downloads.` : FIXTURES_COPY.saved);
