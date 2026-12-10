import { squadProfiles } from "../auction/squads";
import { auctionOfTournament, auctionOwnerPlays, auctionOwnerTags, auctionTags, auctionView } from "../auction/server";
import { derive } from "../cricket/scoring";
import { withSquadTags } from "../cricket/squadTags";
import { isLiveBoard, sanitizeLive } from "../live/match";
import { getLive, liveWriteClient, liveWriteKey } from "../live/server";
import { getTournament } from "../tournament/server";
import { statLines } from "./lines";
import type { StatsCount } from "./tournament";

/**
 * Server side of counting a tournament's finished matches on its
 * players' stats (lib/stats/tournament.ts says why). Only
 * POST /api/tournament/<code>/stats calls it, for the tournament's own
 * organiser. It reads what followers already can (the tournament, its
 * auction's squads and tags, each fixture's scorecard), writes nothing
 * but stats lines through the function every finished match's lines go
 * through (public.player_stats_put: only for the match the link holds at
 * that write, only for a profile that is public right now, the player's
 * own "Not me" kept), and never changes a scorecard. Never throws.
 */

/** Scorecards read for one tournament at most. */
export const COUNT_MATCHES_MAX = 60;

const missingFn = (code: string | undefined) => code === "PGRST202" || code === "42883";

export async function countTournamentStats(code: string): Promise<StatsCount | { error: "none" | "unavailable" }> {
  const key = liveWriteKey();
  if (!key) return { error: "unavailable" };
  try {
    const t = await getTournament(code);
    if (!t || t.status !== "on") return { error: "unavailable" };
    // The auction held for this tournament and kept with the same account (the database checks that).
    const auctionCode = await auctionOfTournament(code);
    if (!auctionCode) return { error: "none" };
    const [a, tags, owners, plays] = await Promise.all([auctionView(auctionCode), auctionTags(auctionCode), auctionOwnerTags(auctionCode), auctionOwnerPlays(auctionCode)]);
    if (!a || a.status === "removed") return { error: "none" };

    const codes = [...new Set(t.fixtures.flatMap((f) => (f.live ? [f.live] : [])))].slice(0, COUNT_MATCHES_MAX);
    let matches = 0;
    let counted = 0;
    const players = new Set<string>();
    // One at a time: a tournament's worth of reads and writes, not a burst.
    for (const live of codes) {
      const row = await getLive(live);
      const m = row?.match ? sanitizeLive(row.match) : null;
      if (!row || !m || isLiveBoard(m)) continue;
      const names = derive(m).teams;
      const tagged = withSquadTags(m, { a: squadProfiles(a, names.a.name, tags, owners, plays), b: squadProfiles(a, names.b.name, tags, owners, plays) }, Date.parse(row.updated_at));
      const view = derive(tagged);
      if (view.status !== "done") continue;
      matches++;
      const lines = statLines(view);
      if (!lines.length) continue;
      const { data, error } = await liveWriteClient().rpc("player_stats_put", { p_key: key, p_code: live, p_match: m.id, p_rev: row.rev, p_lines: lines });
      if (error) {
        if (missingFn(error.code)) return { error: "unavailable" };
        console.warn("stats: tournament count put failed", live, error.code, error.message);
        continue;
      }
      if (((data ?? {}) as { r?: unknown }).r === "ok") {
        counted++;
        for (const l of lines) players.add(l.u);
      }
    }
    return { matches, counted, players: players.size };
  } catch (e) {
    console.warn("stats: tournament count failed", code, e);
    return { error: "unavailable" };
  }
}
