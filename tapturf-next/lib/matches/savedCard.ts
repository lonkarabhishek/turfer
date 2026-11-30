import { matchCard } from "../ask/tournament";
import { sanitizeLive } from "../live/match";
import { SAVED_CARD_MAX_CHARS, toSavedCard, type SavedCard } from "./saved";

/**
 * The compact scorecard kept with an account for one match
 * (lib/matches/saved.ts), built on the server from the match the browser
 * sent: rebuilt from its engine's whitelist first (sanitizeLive), then
 * read through the scorer's own scorecard (matchCard, the card Ask reads),
 * so the numbers kept are the scorecard's numbers and nothing the browser
 * made up outside a match. Never the ball by ball match: totals, each
 * batter's and bowler's line, the result. Server only (it carries the
 * scoring engines).
 */
export type BuiltCard = { id: string; tool: "cricket" | "board"; status: "live" | "done"; playedAt: number; card: SavedCard };

export function savedCardOf(raw: unknown): BuiltCard | null {
  const match = raw == null ? null : sanitizeLive(raw);
  const c = match ? matchCard(match) : null;
  if (!match || !c) return null;
  const id = typeof match.id === "string" ? match.id : "";
  const playedAt = typeof match.createdAt === "number" && Number.isFinite(match.createdAt) ? match.createdAt : 0;
  if (!/^[A-Za-z0-9]{1,24}$/.test(id) || id === "match" || id === "board" || playedAt <= 0) return null;
  const built: unknown =
    c.kind === "board"
      ? { kind: "board", sport: c.sport, a: c.a, b: c.b, line: c.headline, result: c.result, score: [c.scoreA, c.scoreB], unit: c.unit, sets: c.sets, players: c.players.map((p) => ({ n: p.name, side: p.side, t: p.text })) }
      : {
          kind: "cricket",
          a: c.a,
          b: c.b,
          line: c.headline,
          result: c.result,
          potm: c.potm?.text ?? null,
          innings: c.innings.map((i) => ({
            side: i.side,
            score: i.score,
            overs: i.overs,
            bat: i.batters.map((b) => ({ n: b.name, r: b.runs, b: b.balls, f: b.fours, s: b.sixes, o: b.notOut ? null : (b.out ?? "out") })),
            bowl: i.bowlers.map((b) => ({ n: b.name, b: b.balls, r: b.runs, w: b.wickets, m: b.maidens })),
          })),
        };
  const card = toSavedCard(built);
  if (!card || JSON.stringify(card).length > SAVED_CARD_MAX_CHARS) return null;
  return { id, tool: c.kind === "board" ? "board" : "cricket", status: c.state, playedAt, card };
}
