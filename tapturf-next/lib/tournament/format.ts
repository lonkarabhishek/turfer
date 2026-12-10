import { playoffPart, PLAYOFF_NAMES } from "./fixtures";
import type { Resolved } from "./standings";
import type { Fixture, Playoffs } from "./types";

/**
 * Words for the tournament page: days and times as India writes them, a
 * fixture's name, the fixtures grouped by day (when the organiser set
 * days) or as one list, and the share text. Pure, relative imports only,
 * tested in format.test.ts (npm run test:tournament).
 */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const parts = (day: string) => {
  const d = new Date(`${day}T00:00:00Z`);
  return { wd: DAYS[d.getUTCDay()], d: d.getUTCDate(), m: MONTHS[d.getUTCMonth()], y: d.getUTCFullYear() };
};

/** "Sat 8 Nov" */
export function dayLabel(day: string): string {
  const p = parts(day);
  return `${p.wd} ${p.d} ${p.m}`;
}

/** "7:30 pm", "12 noon" for 12:00. */
export function timeLabel(time: string): string {
  const [h, m] = time.split(":").map(Number);
  if (h === 12 && m === 0) return "12 noon";
  const ap = h >= 12 ? "pm" : "am";
  const hh = ((h + 11) % 12) + 1;
  return m ? `${hh}:${String(m).padStart(2, "0")} ${ap}` : `${hh} ${ap}`;
}

/** "8 to 15 Nov", "28 Nov to 3 Dec", "From 8 Nov", "Until 15 Nov", or null. */
export function rangeLabel(starts: string | null, ends: string | null): string | null {
  if (starts && ends && starts !== ends) {
    const a = parts(starts);
    const b = parts(ends);
    return a.m === b.m && a.y === b.y ? `${a.d} to ${b.d} ${b.m}` : `${a.d} ${a.m} to ${b.d} ${b.m}`;
  }
  if (starts) return ends ? `${parts(starts).d} ${parts(starts).m}` : `From ${parts(starts).d} ${parts(starts).m}`;
  return ends ? `Until ${parts(ends).d} ${parts(ends).m}` : null;
}

/**
 * A tournament's dates in words. A tri-series has a date, not a start and
 * an end (the site owner, 3 Dec 2026): with one day set it says that day,
 * "6 Dec", never "From 6 Dec". Everything else is rangeLabel.
 */
export function whenLabel(s: { format: string; starts: string | null; ends: string | null }): string | null {
  return rangeLabel(s.starts, s.format === "tri" && s.starts && !s.ends ? s.starts : s.ends);
}

/**
 * A fixture's name: "Match 3" (its place among the league matches),
 * "Semi-final 1", "Final"; with the IPL's playoffs "Qualifier 1",
 * "Eliminator", "Qualifier 2". playoffs: the tournament's own setting.
 * A league match's place is its place in the tournament's order, and the
 * database keeps that order the order of play: a match that starts being
 * played moves up behind the last one that started
 * (supabase/migrations/20270107_tournament_played_order.sql). So Match 1
 * is the first match played, Match 2 the second, and the ones still to
 * play follow in the organiser's order.
 */
export function fixtureTitle(f: Pick<Fixture, "id" | "stage" | "slot">, all: Pick<Fixture, "id" | "stage" | "seq">[], playoffs: Playoffs = "none"): string {
  const part = playoffPart(f, playoffs);
  if (part) return PLAYOFF_NAMES[part];
  const league = all.filter((x) => x.stage === "league").sort((a, b) => a.seq - b.seq || a.id - b.id);
  return `Match ${league.findIndex((x) => x.id === f.id) + 1}`;
}

export type Group = { key: string; title: string; items: Resolved[] };

/**
 * The fixtures in groups for the Matches list: by day when any has one
 * (days in order, those without one last), else the league matches as
 * one list, the playoffs after the league. Each group keeps the
 * tournament's order. There are no rounds (the site owner, 10 Dec 2026,
 * of a list that had Match 6 under "Round 1" and Match 1 under "Round
 * 2": "Remove the round system and based on the time when the match was
 * played it should be 1,2,3 etc accordingly"): a fixture still has the
 * round it was made in, and nothing a person reads says it.
 */
export function groupFixtures(list: Resolved[], playoffs: Playoffs = "none"): Group[] {
  const groups = new Map<string, Group>();
  const add = (key: string, title: string, r: Resolved) => {
    const g = groups.get(key) ?? { key, title, items: [] };
    g.items.push(r);
    groups.set(key, g);
  };
  const dated = list.some((r) => r.fixture.day);
  for (const r of list) {
    const f = r.fixture;
    if (dated) add(f.day ? `d:${f.day}` : "d:~", f.day ? dayLabel(f.day) : "Date to be set", r);
    else if (f.stage === "semi") add("p:semi", playoffs === "ipl" ? "Playoffs" : "Semi-finals", r);
    else if (f.stage === "final") add("p:final", "Final", r);
    else add("r:all", "Matches", r);
  }
  const rank = (k: string) => (k.startsWith("p:semi") ? "y" : k.startsWith("p:final") ? "z" : k);
  return [...groups.values()].sort((a, b) => (rank(a.key) < rank(b.key) ? -1 : rank(a.key) > rank(b.key) ? 1 : 0));
}

/** What Share sends: names the tournament, says what is there, ends with the link. */
export function shareText(name: string, url: string): string {
  return `Follow ${name} on TapTurf: the points table, fixtures, results and live scores.\n${url}`;
}
