import { unstable_cache } from "next/cache";
import { accountRpcIfThere } from "../account/server";
import { auctionOfTournament, auctionOwnerPlays, auctionOwnerTags, auctionTags, getAuction } from "../auction/server";
import { tournamentAwardLeaders } from "../ask/tournament.server";
import { derive, type Match } from "../cricket/scoring";
import { isLiveBoard, sanitizeLive } from "../live/match";
import { getLive } from "../live/server";
import { tournamentView } from "../tournament/server";
import { resolve } from "../tournament/standings";
import { profileOwner } from "./server";
import { trophiesIn, type Trophy } from "./trophies";

/**
 * A public profile's tournament awards (lib/profile/trophies.ts has the rule). Server only, read only, no database
 * function of its own: the tournaments the player played in (public.tournaments_played_mine, for the account behind a
 * public username, public.profile_owner), then each finished one through the reads its own page makes (its shared
 * copy, its award leaders, its scorecards and its auction's tags). Kept 10 minutes per username.
 */

/** At most this many tournaments are read for one profile, newest first. */
const TOURNAMENTS_MAX = 12;
const plain = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

/**
 * The names this username carries in one tournament: tagged in its scorecards, on its auction's list, or as the
 * tagged owner of an auction team whose owner also plays (lib/stats/tournament.server.ts counts that owner's stats
 * the same way; the site owner, 19 Dec 2026: an owner who was the Tri-Series' best bowler had no award on his profile).
 */
async function namesIn(username: string, fixtures: { live: string | null }[], tournament: string): Promise<string[]> {
  const names = new Set<string>();
  for (const f of fixtures) {
    if (!f.live) continue;
    const row = await getLive(f.live).catch(() => null);
    const m = row?.match ? sanitizeLive(row.match) : null;
    if (!m || isLiveBoard(m)) continue;
    try {
      const v = derive(m as Match);
      for (const side of [v.teams.a, v.teams.b]) for (const p of side.players) if (p.tag?.u === username && p.name.trim()) names.add(p.name.trim());
    } catch {
      /* a scorecard that cannot be read names nobody */
    }
  }
  const code = await auctionOfTournament(tournament).catch(() => null);
  if (code) {
    const [tags, owners, plays, a] = await Promise.all([
      auctionTags(code).catch(() => ({})),
      auctionOwnerTags(code).catch(() => ({})),
      auctionOwnerPlays(code).catch(() => [] as number[]),
      getAuction(code).catch(() => null),
    ]);
    for (const [id, tag] of Object.entries(tags)) {
      if (tag?.u !== username) continue;
      const p = a?.players.find((x) => String(x.id) === id);
      if (p?.name.trim()) names.add(p.name.trim());
    }
    for (const [id, tag] of Object.entries(owners)) {
      if (tag?.u !== username || !plays.includes(Number(id))) continue;
      const team = a?.teams.find((t) => String(t.id) === id);
      if (team?.owner?.trim()) names.add(team.owner.trim());
    }
  }
  return [...names];
}

async function readTrophies(username: string): Promise<Trophy[] | "unavailable"> {
  const owner = await profileOwner(username);
  if (!("ok" in owner) || !owner.ok) return [];
  const r = await accountRpcIfThere("tournaments_played_mine", { p_user_id: owner.ok });
  if ("missing" in r) return [];
  if ("unavailable" in r) return "unavailable";
  const list = Array.isArray(r.data.list) ? (r.data.list as { code?: unknown; team?: unknown; played?: unknown; fixtures?: unknown }[]) : [];
  const out: Trophy[] = [];
  for (const x of list.slice(0, TOURNAMENTS_MAX)) {
    if (typeof x.code !== "string") continue;
    // Only a tournament with every match played can have its awards and champion settled.
    if (typeof x.played !== "number" || typeof x.fixtures !== "number" || x.played < x.fixtures) continue;
    const view = await tournamentView(x.code).catch(() => null);
    if (!view) continue;
    const res = resolve(view.tournament, view.live);
    if (!res.champion) continue;
    const leaders = await tournamentAwardLeaders(x.code);
    if (typeof leaders !== "object") continue;
    const names = await namesIn(username, view.tournament.fixtures, x.code);
    out.push(...trophiesIn(view.tournament, res, leaders, names, typeof x.team === "string" ? x.team : null));
  }
  // One line per award: a player who won two awards in one tournament has two.
  const seen = new Set<string>();
  return out.filter((t) => {
    const k = `${t.code}|${plain(t.title)}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** GET /api/profile/<username>/trophies: { trophies } for a public profile (none for anyone else). */
export async function profileTrophies(username: string): Promise<Trophy[] | "unavailable"> {
  if (!/^[a-z][a-z0-9_]{2,19}$/.test(username)) return [];
  try {
    return await unstable_cache(async () => {
      const t = await readTrophies(username);
      if (t === "unavailable") throw new Error("trophies unavailable");
      return t;
    }, ["profile-trophies", username], { revalidate: 600 })();
  } catch {
    return "unavailable";
  }
}
