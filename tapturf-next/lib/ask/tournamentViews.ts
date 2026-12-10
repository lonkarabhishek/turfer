import { playerLead, playersNamed, scope, tournamentReply, type TournamentAskKind, type TournamentFacts } from "./tournament";
import { LIST_SPECS, outsSpecs, playerSpecs, runViews, tournamentData, viewHasRows, type AskView, type ViewSpec } from "./tournamentData";

// Relative imports only, so node --test runs this (lib/ask/tournamentData.test.ts, npm run test:ask).

/**
 * A usual question's answer with its pictures (the site owner, 10 Dec
 * 2026: "use gen ui to answer any tournament related analysis
 * questions"): the sentence lib/ask/tournament.ts builds, and under it
 * the views that say the same thing as numbers to look at, worked out by
 * lib/ask/tournamentData.ts from the same scorecards. No model.
 *
 *  - a player's numbers: their batting as tiles and innings by innings,
 *    their bowling the same way; the sentence is then only its first
 *    part (playerLead), since the table has every match;
 *  - how a player got out, or every dismissal by type: bars by type, and
 *    for a player each innings with the scorecard's own words;
 *  - most runs, most wickets, most sixes, most fours: bars;
 *  - the points table: the table.
 *
 * Every other kind is its sentence alone. A view with nothing in it is
 * never sent. Where a view says it in full the sentence does not say it
 * again: the dismissals' line leaves out which matches were counted (the
 * view's own note), and the points table is not read out row by row.
 */
export type TournamentCodeAnswer = { reply: string; views: AskView[] };

export function tournamentCodeAnswer(kind: TournamentAskKind, f: TournamentFacts, q: string): TournamentCodeAnswer {
  const reply = tournamentReply(kind, f, q);
  if (f.state !== "on") return { reply, views: [] };
  const draw = (specs: ViewSpec[]) => runViews(specs, tournamentData(f)).filter(viewHasRows);
  // The sentence over a dismissals view: without the line saying which matches were counted, which the view says under itself.
  const over = (views: AskView[]): TournamentCodeAnswer => ({ reply: views.length && scope(f) ? reply.replace(scope(f), "") : reply, views });
  if (kind === "outs") {
    if (!f.stats) return { reply, views: [] };
    const [p] = playersNamed(f, q);
    return over(draw(outsSpecs(p ?? null)));
  }
  if (kind === "player") {
    const [p] = playersNamed(f, q);
    // Two players named: the sentence says both, and the pictures would be one of them, so there are none.
    if (!p || playersNamed(f, q).length > 1) return { reply, views: [] };
    const views = draw(playerSpecs(p));
    return views.length ? { reply: playerLead(f, p), views } : { reply, views: [] };
  }
  const spec = Object.hasOwn(LIST_SPECS, kind) ? LIST_SPECS[kind] : null;
  // A list asked for one team ("Titans' top scorer") keeps its sentence alone: the bars would be everyone's.
  if (!spec || (kind !== "table" && !f.stats)) return { reply, views: [] };
  if (kind === "table") {
    // With the table drawn under it, the sentence is only its opening ("The points table after 9 of 9 matches.").
    const views = f.series || !f.table.some((r) => r.played > 0) ? [] : draw([spec]);
    const head = reply.indexOf(": ");
    return { reply: views.length && head > 0 ? `${reply.slice(0, head)}.` : reply, views };
  }
  // The usual lists keep their sentence whole (it says which matches were counted, as it always has).
  return { reply, views: draw([spec]) };
}
