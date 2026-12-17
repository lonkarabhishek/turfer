/**
 * Tournament awards on a player's profile (the site owner, 17 Dec 2026: "on user profiles, we havent added
 * tournaments awards yet. Those are importance pls add them"). From finished tournaments the player played in: each
 * award the tournament gives (MVP, best batter, bowler, fielder and the organiser's own), its winner as the
 * tournament's page shows it (named by the organiser, or top of the scorecards), and the title, when the winner is
 * this player; and Champions when their team won. A winner is a name and a team, so the player is found by the names
 * they carry in that tournament: the scorecards that tag them with this username, and the tournament's auction where
 * a player carries it. A name shared by two people on one team is not a sure match, so only an exact name on the
 * player's own team counts. Pure, relative imports only (npm run test:profile).
 */
import { awardRows, type AwardLeaders } from "../tournament/awards";
import type { Resolution } from "../tournament/standings";
import type { Tournament } from "../tournament/types";

export type Trophy = {
  /** The tournament's code (/tournament/<code>) and name. */
  code: string;
  tournament: string;
  /** "MVP", "Best batter", the organiser's own award's name, or "Champions". */
  title: string;
  /** "270 points: 130 runs, 5 wickets and 5 catches", the team for Champions, or null. */
  text: string | null;
  champion: boolean;
};

const plain = (s: string | null | undefined) => (s ?? "").trim().toLowerCase().replace(/\s+/g, " ");

/** The trophies one finished tournament gives this player: `names` are the player's names there, `team` their team. */
export function trophiesIn(t: Pick<Tournament, "code" | "name" | "teams" | "settings">, res: Pick<Resolution, "champion" | "played" | "total">, leaders: AwardLeaders, names: string[], team: string | null): Trophy[] {
  if (!res.champion) return [];
  const mine = new Set(names.map(plain).filter(Boolean));
  const myTeam = plain(team);
  const teamName = (id: number | null) => (id == null ? null : (t.teams.find((x) => x.id === id)?.name ?? null));
  const out: Trophy[] = [];
  if (!("shared" in res.champion) && myTeam && plain(teamName(res.champion.id)) === myTeam) {
    out.push({ code: t.code, tournament: t.name, title: "Champions", text: teamName(res.champion.id), champion: true });
  }
  if (!mine.size) return out;
  for (const r of awardRows(t.settings.awards, t.settings.format, leaders, { over: true, teamName })) {
    if (!r.name || !mine.has(plain(r.name))) continue;
    if (r.team && myTeam && plain(r.team) !== myTeam) continue;
    out.push({ code: t.code, tournament: t.name, title: r.title, text: r.text, champion: false });
  }
  return out;
}

/** The route's answer, read again in the app: anything that is not a trophy is left out. */
export function readTrophies(x: unknown): Trophy[] {
  const list = x && typeof x === "object" ? (x as { trophies?: unknown }).trophies : null;
  if (!Array.isArray(list)) return [];
  return list.flatMap((o): Trophy[] => {
    if (!o || typeof o !== "object") return [];
    const r = o as Record<string, unknown>;
    if (typeof r.code !== "string" || !/^[a-z0-9]{12}$/.test(r.code) || typeof r.title !== "string" || typeof r.tournament !== "string") return [];
    return [{ code: r.code, tournament: r.tournament.slice(0, 80), title: r.title.slice(0, 40), text: typeof r.text === "string" ? r.text.slice(0, 120) : null, champion: r.champion === true }];
  });
}
