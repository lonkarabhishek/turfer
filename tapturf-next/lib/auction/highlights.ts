import { money, squadOf, teamMoney, totals } from "./rules";
import type { Auction, HistoryItem, Player, Team } from "./types";

// The phone app's highlights (lonkarabhishek/tapturf-app src/lib/auctionHighlights.ts), the same slides from the same
// auction and history; the website's highlights video (lib/auction/video.ts) is made from them. Keep the two in step.

/**
 * An auction's highlights: the moments worth replaying, picked from the
 * auction and its whole history (every bid, sale and undo). Pure: the same
 * auction and history always give the same slides, so a recap of a live
 * auction is "so far" and grows as it goes. A moment the data cannot back
 * is left out (no history: no bidding war, no duration), never guessed.
 */

export type Slide =
  | { kind: "intro"; done: boolean }
  | {
      kind: "numbers";
      sold: number;
      pre: number;
      spent: number;
      teams: number;
      bids: number | null;
      minutes: number | null;
    }
  | { kind: "first"; player: Player; team: Team; price: number }
  | {
      kind: "top";
      rank: number;
      player: Player;
      team: Team;
      price: number;
      times: number | null;
    }
  | {
      kind: "war";
      player: Player;
      bids: number;
      teams: Team[];
      won: { team: Team; price: number } | null;
      reversed: { team: Team; price: number } | null;
      final: { team: Team; price: number } | null;
    }
  | { kind: "steal"; player: Player; team: Team; price: number }
  | { kind: "busy"; team: Team; bids: number; won: number }
  | { kind: "spender"; team: Team; spent: number; players: number }
  | {
      kind: "team";
      team: Team;
      squad: Player[];
      spent: number;
      left: number;
      count: number;
    }
  | { kind: "rest"; unsold: number; upcoming: number }
  | { kind: "outro"; done: boolean };

/** How long each slide stays, in ms. */
export const SLIDE_MS: Record<Slide["kind"], number> = {
  intro: 3500,
  numbers: 5000,
  first: 4200,
  top: 5000,
  war: 5200,
  steal: 4500,
  busy: 4200,
  spender: 4200,
  team: 4200,
  rest: 3800,
  outro: 6000,
};

export function highlights(a: Auction, history: HistoryItem[] | null): Slide[] {
  const team = (id: number | null) => a.teams.find((t) => t.id === id) ?? null;
  const t = totals(a);
  const bought = a.players.filter(
    (p) =>
      p.status === "sold" && !p.retained && p.team != null && p.price != null,
  );
  const live = (history ?? []).filter((e) => !e.undone);
  const bids = live.filter((e) => e.k === "bid");
  const out: Slide[] = [{ kind: "intro", done: a.status === "done" }];

  // How long it ran: from the first lot or start to the last sale or finish.
  const startAt =
    live.find((e) => e.k === "start" || e.k === "open")?.at ?? null;
  const endAt =
    [...live]
      .reverse()
      .find((e) => e.k === "finish" || e.k === "sold" || e.k === "unsold")
      ?.at ?? null;
  const minutes =
    startAt && endAt && endAt > startAt
      ? Math.round((endAt - startAt) / 60_000)
      : null;
  if (t.sold + t.pre > 0)
    out.push({
      kind: "numbers",
      sold: t.sold,
      pre: t.pre,
      spent: t.spent,
      teams: a.teams.length,
      bids: history ? bids.length : null,
      minutes,
    });

  // The first hammer.
  const first = [...bought]
    .filter((p) => p.at)
    .sort((x, y) => x.at! - y.at!)[0];
  if (first && team(first.team))
    out.push({
      kind: "first",
      player: first,
      team: team(first.team)!,
      price: first.price!,
    });

  // The top three, counted down.
  const top = [...bought].sort((x, y) => y.price! - x.price!).slice(0, 3);
  top
    .map((p, i) => ({ p, rank: i + 1 }))
    .reverse()
    .forEach(({ p, rank }) => {
      const tm = team(p.team);
      if (tm)
        out.push({
          kind: "top",
          rank,
          player: p,
          team: tm,
          price: p.price!,
          times:
            p.base > 0 && p.price! >= p.base * 2
              ? Math.round((p.price! / p.base) * 10) / 10
              : null,
        });
    });

  // The bidding war: the lot with the most bids (at least 4), and the teams that fought for it.
  if (bids.length) {
    const byLot = new Map<number, HistoryItem[]>();
    for (const b of bids)
      if (b.lot != null) byLot.set(b.lot, [...(byLot.get(b.lot) ?? []), b]);
    const [lot, list] = [...byLot.entries()].sort(
      (x, y) => y[1].length - x[1].length,
    )[0] ?? [null, []];
    const pid =
      list[0]?.player ??
      live.find((e) => e.lot === lot && e.player != null)?.player ??
      null;
    const p = a.players.find((x) => x.id === pid);
    if (p && list.length >= 4) {
      const teams = [...new Set(list.map((b) => b.team))]
        .map(team)
        .filter((x): x is Team => !!x);
      // What that lot itself came to: a sale that stood, or one the desk reversed afterwards (the player then sold again later).
      const lotSales = (history ?? []).filter(
        (e) =>
          e.lot === lot && e.k === "sold" && e.team != null && e.amount != null,
      );
      const stood = lotSales.find((e) => !e.undone);
      const undone = lotSales.find((e) => e.undone);
      const won =
        stood && team(stood.team)
          ? { team: team(stood.team)!, price: stood.amount! }
          : null;
      const reversed =
        !stood && undone && team(undone.team)
          ? { team: team(undone.team)!, price: undone.amount! }
          : null;
      const final =
        !won && p.status === "sold" && p.price != null && team(p.team)
          ? { team: team(p.team)!, price: p.price }
          : null;
      out.push({
        kind: "war",
        player: p,
        bids: list.length,
        teams,
        won,
        reversed,
        final,
      });
    }
  }

  // The steal: someone bought at their base price, the best known of them (most runs or wickets, else the highest base).
  const steals = bought.filter((p) => p.price === p.base);
  const score = (p: Player) =>
    (p.stats.runs ?? 0) + (p.stats.wickets ?? 0) * 20;
  const steal = steals.sort(
    (x, y) => score(y) - score(x) || y.base - x.base,
  )[0];
  if (steal && team(steal.team) && !top.includes(steal))
    out.push({
      kind: "steal",
      player: steal,
      team: team(steal.team)!,
      price: steal.price!,
    });

  // The busiest bidder (from the history), and the biggest spender.
  if (bids.length) {
    const count = new Map<number, number>();
    for (const b of bids)
      if (b.team != null) count.set(b.team, (count.get(b.team) ?? 0) + 1);
    const [tid, n] = [...count.entries()].sort((x, y) => y[1] - x[1])[0] ?? [
      null,
      0,
    ];
    const tm = team(tid);
    if (tm && n >= 3)
      out.push({
        kind: "busy",
        team: tm,
        bids: n,
        won: bought.filter((p) => p.team === tm.id).length,
      });
  }
  const spend = a.teams
    .map((tm) => ({ tm, m: teamMoney(tm, a.players, a.settings) }))
    .sort((x, y) => y.m.spent - x.m.spent)[0];
  if (spend && spend.m.spent > 0)
    out.push({
      kind: "spender",
      team: spend.tm,
      spent: spend.m.spent,
      players: spend.m.squad,
    });

  // Every team's squad.
  for (const tm of a.teams) {
    const squad = squadOf(a, tm.id).sort(
      (x, y) => (y.price ?? 0) - (x.price ?? 0),
    );
    if (!squad.length) continue;
    const m = teamMoney(tm, a.players, a.settings);
    out.push({
      kind: "team",
      team: tm,
      squad: squad.slice(0, 6),
      spent: m.spent,
      left: m.left,
      count: squad.length,
    });
  }

  if (t.unsold > 0 || t.upcoming > 0)
    out.push({ kind: "rest", unsold: t.unsold, upcoming: t.upcoming });
  out.push({ kind: "outro", done: a.status === "done" });
  return out;
}

/** "2 h 15 min" */
export function minutesWords(m: number): string {
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`;
}

export const amount = (a: Auction, n: number) => money(n, a.settings.unit);
