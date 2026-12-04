import { MAX_EACH, type Fixture, type Legs, type Playoffs, type Settings, type Slot, type Stage } from "./types";

/**
 * Fixtures for a new tournament. Pure, relative imports only, tested in
 * fixtures.test.ts (npm run test:tournament).
 *
 * League and tri-series: a round robin by the circle method. One team
 * stays put while the rest turn round it, so every pair meets once per
 * leg and no team plays twice in a round. With an odd number of teams a
 * blank joins the circle: whoever is paired with it that round has a bye
 * (byesIn), each team once per leg. A second leg plays the same rounds
 * with home and away swapped. Playoffs come after the league: a final
 * (1st v 2nd), or semi-finals (1st v 4th, 2nd v 3rd) and a final between
 * their winners; their teams are left empty, the table fills them in when
 * the league is over (lib/tournament/standings.ts). The IPL's way for the
 * top four ("ipl") is four matches: Qualifier 1 (1st v 2nd), the
 * Eliminator (3rd v 4th), Qualifier 2 (the loser of Qualifier 1 v the
 * Eliminator's winner) and the final (the two Qualifiers' winners). A
 * tri-series can go round up to four times: 3, 6, 9 or 12 league matches.
 *
 * A league can also be asked for by the matches each team plays
 * (Settings.each: "4 matches per team before the playoffs"), which need
 * not be everyone meeting everyone: whole times round first, then a part
 * of one in which every team plays the same number, no pair meets more
 * often than any other pair by more than one, and no team plays twice in
 * a round (eachRounds). Teams times matches has to be even, or one team
 * would be left a match short (eachOk).
 *
 * A bilateral series: its matches in order, the two teams taking turns
 * to be listed first.
 */

/** A fixture as it is made, before any result or live link. */
export type NewFixture = Omit<Fixture, "live" | "liveResult">;

/** One round's pairings: every team plays at most once. */
export type Pairing = { home: number; away: number };

/**
 * Round-robin rounds for these team ids, by the circle method: n - 1
 * rounds for an even n, n for an odd one (each with one team on a bye).
 */
export function circleRounds(ids: number[]): Pairing[][] {
  const ring: (number | null)[] = [...ids];
  if (ring.length % 2) ring.push(null);
  const n = ring.length;
  const rounds: Pairing[][] = [];
  let at = ring;
  for (let r = 0; r < n - 1; r++) {
    const pairs: Pairing[] = [];
    for (let i = 0; i < n / 2; i++) {
      const x = at[i];
      const y = at[n - 1 - i];
      if (x === null || y === null) continue;
      // Turn about for the fixed team each round, and down the board, so nobody is always listed first.
      const flip = i === 0 ? r % 2 === 1 : i % 2 === 1;
      pairs.push(flip ? { home: y, away: x } : { home: x, away: y });
    }
    rounds.push(pairs);
    // The first stays; the last moves up behind it and the rest move along one.
    at = [at[0], at[n - 1], ...at.slice(1, n - 1)];
  }
  return rounds;
}

/** The playoffs a format allows with this many teams: semis and the IPL's way need four, a final three (a series has none). */
export function allowedPlayoffs(settings: Pick<Settings, "format">, teams: number): Settings["playoffs"][] {
  if (settings.format === "bilateral") return ["none"];
  if (settings.format === "tri") return ["none", "final"];
  return teams >= 4 ? ["none", "final", "semis", "ipl"] : teams >= 3 ? ["none", "final"] : ["none"];
}

/** How many times round a format can go: a league once or twice, a tri-series up to four times, a series not at all. */
export function allowedLegs(format: Settings["format"]): Legs[] {
  return format === "tri" ? [1, 2, 3, 4] : format === "league" ? [1, 2] : [1];
}

/** The legs asked for, or 1 when the format does not take that many. */
export function legsOf(settings: Pick<Settings, "format" | "legs">): Legs {
  return allowedLegs(settings.format).includes(settings.legs) ? settings.legs : 1;
}

/** Whether a league of this many teams can give each team this many league matches: a whole number, an even total, at most four times round. */
export function eachOk(teams: number, each: unknown): each is number {
  return typeof each === "number" && Number.isInteger(each) && teams >= 3 && each >= 1 && each <= Math.min(MAX_EACH, 4 * (teams - 1)) && (teams * each) % 2 === 0;
}

/** Every number of league matches a team can be given in a league of this many teams, smallest first. */
export function eachChoices(teams: number): number[] {
  const out: number[] = [];
  for (let k = 1; k <= MAX_EACH; k++) if (eachOk(teams, k)) out.push(k);
  return out;
}

/** The choice nearest to what was asked (the one above on a tie, so nobody gets fewer matches than they asked for); null with too few teams. */
export function snapEach(teams: number, asked: number): number | null {
  const all = eachChoices(teams);
  if (!all.length) return null;
  return all.reduce((best, k) => (Math.abs(k - asked) < Math.abs(best - asked) || (Math.abs(k - asked) === Math.abs(best - asked) && k > best) ? k : best));
}

/** The league matches each team plays by the settings: `each` when a league has a usable one, else its times round. */
export function eachOf(settings: Pick<Settings, "format" | "legs" | "each">, teams: number): number {
  if (settings.format === "league" && eachOk(teams, settings.each)) return settings.each;
  return settings.format === "bilateral" ? 0 : legsOf(settings) * Math.max(0, teams - 1);
}

const turned = (pairs: Pairing[], swap: boolean): Pairing[] => (swap ? pairs.map((p) => ({ home: p.away, away: p.home })) : pairs);

/**
 * A league's rounds when each team plays `each` matches (eachOk): whole
 * times round by the circle method, the pair swapping who is listed first
 * every other time, then what is left over as a part of one more. With an
 * even number of teams that part is the first rounds of the circle (every
 * team plays once a round). With an odd number it is each team against
 * its neighbours in the list, one step away, then two, and so on: team i
 * plays i + d and i - d, so every team gets two matches per step, once
 * listed first and once second, and the match of i and j goes in round
 * (i + j) mod n, where no team can turn up twice.
 */
export function eachRounds(ids: number[], each: number): Pairing[][] {
  const n = ids.length;
  if (!eachOk(n, each)) return [];
  const full = n - 1;
  const rounds = circleRounds(ids);
  const whole = Math.floor(each / full);
  const rest = each % full;
  const out: Pairing[][] = [];
  for (let leg = 0; leg < whole; leg++) for (const pairs of rounds) out.push(turned(pairs, leg % 2 === 1));
  if (!rest) return out;
  const swap = whole % 2 === 1;
  if (n % 2 === 0) {
    for (const pairs of rounds.slice(0, rest)) out.push(turned(pairs, swap));
    return out;
  }
  const part: Pairing[][] = Array.from({ length: n }, () => []);
  for (let d = 1; d <= rest / 2; d++) {
    for (let i = 0; i < n; i++) {
      const j = (i + d) % n;
      // Counted from the round the first two teams meet in, so the list opens with them.
      part[(i + j + n - 1) % n].push({ home: ids[i], away: ids[j] });
    }
  }
  for (const pairs of part) if (pairs.length) out.push(turned(pairs, swap));
  return out;
}

/** Which playoff match a fixture is; null in the league. */
export type PlayoffPart = "sf1" | "sf2" | "q1" | "elim" | "q2" | "final";
export function playoffPart(f: Pick<Fixture, "stage" | "slot">, playoffs: Playoffs): PlayoffPart | null {
  if (f.stage === "final") return "final";
  if (f.stage !== "semi") return null;
  if (playoffs === "ipl") return f.slot === "s1" ? "q1" : f.slot === "s2" ? "elim" : "q2";
  return f.slot === "s2" ? "sf2" : "sf1";
}
export const PLAYOFF_NAMES: Record<PlayoffPart, string> = { sf1: "Semi-final 1", sf2: "Semi-final 2", q1: "Qualifier 1", elim: "Eliminator", q2: "Qualifier 2", final: "Final" };

const playoff = (stage: Stage, slot: Slot | null, round: number): Omit<NewFixture, "id" | "seq"> => ({ stage, slot, round, home: null, away: null, day: null, time: null, result: null });

/**
 * Every fixture for the settings and team ids (1, 2, 3...), numbered from 1
 * in playing order. The playoffs asked for are left out when the teams are
 * too few for them (allowedPlayoffs).
 */
export function makeFixtures(settings: Pick<Settings, "format" | "legs" | "matches" | "playoffs" | "each">, ids: number[]): NewFixture[] {
  const out: Omit<NewFixture, "id" | "seq">[] = [];
  if (settings.format === "bilateral") {
    const [x, y] = ids;
    if (x === undefined || y === undefined) return [];
    const n = Math.max(1, Math.min(9, Math.round(settings.matches) || 1));
    for (let i = 0; i < n; i++) out.push({ stage: "league", slot: null, round: i + 1, home: i % 2 ? y : x, away: i % 2 ? x : y, day: null, time: null, result: null });
  } else {
    let last: number;
    if (settings.format === "league" && eachOk(ids.length, settings.each)) {
      // Asked for by the matches each team plays.
      const all = eachRounds(ids, settings.each);
      all.forEach((pairs, r) => {
        for (const p of pairs) out.push({ stage: "league", slot: null, round: r + 1, home: p.home, away: p.away, day: null, time: null, result: null });
      });
      last = all.length;
    } else {
      const rounds = circleRounds(ids);
      const legs = legsOf(settings);
      for (let leg = 0; leg < legs; leg++) {
        // Every other time round, the pair swap who is listed first.
        const swap = leg % 2 === 1;
        rounds.forEach((pairs, r) => {
          for (const p of pairs) {
            out.push({ stage: "league", slot: null, round: leg * rounds.length + r + 1, home: swap ? p.away : p.home, away: swap ? p.home : p.away, day: null, time: null, result: null });
          }
        });
      }
      last = legs * rounds.length;
    }
    const po = allowedPlayoffs(settings, ids.length).includes(settings.playoffs) ? settings.playoffs : "none";
    if (po === "semis") out.push(playoff("semi", "s1", last + 1), playoff("semi", "s2", last + 1), playoff("final", "f", last + 2));
    if (po === "ipl") out.push(playoff("semi", "s1", last + 1), playoff("semi", "s2", last + 1), playoff("semi", null, last + 2), playoff("final", "f", last + 3));
    if (po === "final") out.push(playoff("final", "f", last + 1));
  }
  return out.map((f, i) => ({ ...f, id: i + 1, seq: i }));
}

/** How many fixtures the settings make, for the setup screen. */
export function fixtureCount(settings: Pick<Settings, "format" | "legs" | "matches" | "playoffs" | "each">, teams: number): { league: number; playoffs: number } {
  const all = makeFixtures(settings, Array.from({ length: teams }, (_, i) => i + 1));
  const league = all.filter((f) => f.stage === "league").length;
  return { league, playoffs: all.length - league };
}

/** The teams with no league match in a round (a bye, with an odd number of teams), of these team ids. */
export function byesIn(fixtures: Pick<Fixture, "stage" | "round" | "home" | "away">[], round: number, ids: number[]): number[] {
  const playing = new Set<number>();
  let any = false;
  for (const f of fixtures) {
    if (f.stage !== "league" || f.round !== round) continue;
    any = true;
    if (f.home !== null) playing.add(f.home);
    if (f.away !== null) playing.add(f.away);
  }
  return any ? ids.filter((id) => !playing.has(id)) : [];
}
