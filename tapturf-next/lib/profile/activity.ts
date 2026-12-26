/**
 * What a player runs, on their public profile (the site owner, 22 Dec 2026: "Also on user profiles, show if they have
 * organised a tournament, auction or match is being scored by them etc", and "Keep scoring now"): the tournaments they
 * organise, the auctions they run and the matches they are scoring right now, each only where TapTurf's Live or
 * Auctions page would list it (public.profile_activity, 20270131_profile_activity.sql, decides). This file reads that
 * answer back without trusting it and has every word. Pure, relative imports only (npm run test:profile).
 */

export type ActivityTournament = { code: string; name: string; played: number; total: number; live: number; finished: boolean; updated: number | null };
export type ActivityAuction = { code: string; name: string; status: "setup" | "live" | "done"; paused: boolean; teams: number; players: number; sold: number };
export type ActivityScoring = { code: string; sides: string; sport: string | null; tournament: { code: string; name: string } | null };
export type ProfileActivity = { tournaments: ActivityTournament[]; auctions: ActivityAuction[]; scoring: ActivityScoring[] };

export const NO_ACTIVITY: ProfileActivity = { tournaments: [], auctions: [], scoring: [] };
export const CODE_RE = /^[a-z0-9]{12}$/;

const obj = (x: unknown): Record<string, unknown> | null => (x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : null);
const line = (x: unknown, max: number) => (typeof x === "string" ? x.replace(/\s+/g, " ").trim().slice(0, max) : "");
const count = (x: unknown) => (typeof x === "number" && Number.isInteger(x) && x >= 0 && x <= 100000 ? x : 0);
const list = (x: unknown) => (Array.isArray(x) ? x : []);

/** public.profile_activity's answer (or the route's), read back field by field; anything else is no activity. */
export function toActivity(data: unknown): ProfileActivity {
  const o = obj(data);
  if (!o) return NO_ACTIVITY;
  const tournaments: ActivityTournament[] = [];
  for (const r of list(o.tournaments)) {
    const t = obj(r);
    const name = line(t?.name, 60);
    if (!t || typeof t.code !== "string" || !CODE_RE.test(t.code) || !name) continue;
    const total = count(t.total);
    tournaments.push({ code: t.code, name, played: Math.min(count(t.played), total), total, live: count(t.live), finished: t.finished === true, updated: typeof t.updated === "number" ? t.updated : null });
    if (tournaments.length >= 10) break;
  }
  const auctions: ActivityAuction[] = [];
  for (const r of list(o.auctions)) {
    const a = obj(r);
    const name = line(a?.name, 60);
    const status = a?.status === "setup" || a?.status === "live" || a?.status === "done" ? a.status : null;
    if (!a || typeof a.code !== "string" || !CODE_RE.test(a.code) || !name || !status) continue;
    auctions.push({ code: a.code, name, status, paused: a.paused === true, teams: count(a.teams), players: count(a.players), sold: count(a.sold) });
    if (auctions.length >= 10) break;
  }
  const scoring: ActivityScoring[] = [];
  for (const r of list(o.scoring)) {
    const s = obj(r);
    if (!s || typeof s.code !== "string" || !CODE_RE.test(s.code)) continue;
    const a = line(s.team_a, 40);
    const b = line(s.team_b, 40);
    const sides = a && b ? `${a} v ${b}` : line(s.title, 60) || "A match";
    const tour = typeof s.tournament === "string" && CODE_RE.test(s.tournament) && line(s.tournament_name, 60) ? { code: s.tournament, name: line(s.tournament_name, 60) } : null;
    scoring.push({ code: s.code, sides, sport: line(s.sport, 24) || null, tournament: tour });
    if (scoring.length >= 5) break;
  }
  return { tournaments, auctions, scoring };
}

export const activityEmpty = (a: ProfileActivity) => !a.tournaments.length && !a.auctions.length && !a.scoring.length;

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Every word the section says (the website's /u page and the app's profile share them). */
export const ACTIVITY_COPY = {
  heading: "Runs on TapTurf",
  scoring: "Scoring now",
  tournaments: "Tournaments organised",
  auctions: "Auctions run",
  live: "Live",
  /** A tournament's line: "4 of 6 matches played · 1 live now", "Finished · 7 of 7 matches played". */
  tournamentLine: (t: Pick<ActivityTournament, "played" | "total" | "live" | "finished">) =>
    [t.finished ? "Finished" : null, `${t.played} of ${plural(t.total, "match", "matches")} played`, t.live ? `${t.live} live now` : null].filter(Boolean).join(" · "),
  /** An auction's line: "Live · 8 teams · 42 of 120 players sold", "Paused", "Coming up", "Finished". */
  auctionLine: (a: Pick<ActivityAuction, "status" | "paused" | "teams" | "players" | "sold">) =>
    [a.status === "live" ? (a.paused ? "Paused" : "Live") : a.status === "setup" ? "Coming up" : "Finished", a.teams ? plural(a.teams, "team") : null, a.players ? `${a.sold} of ${plural(a.players, "player")} sold` : null]
      .filter(Boolean)
      .join(" · "),
  /** Under a scorecard being scored: its tournament, else its sport. */
  scoringLine: (s: Pick<ActivityScoring, "sport" | "tournament">) => (s.tournament ? `Part of ${s.tournament.name}` : s.sport ? s.sport.charAt(0).toUpperCase() + s.sport.slice(1) : "Cricket"),
} as const;
