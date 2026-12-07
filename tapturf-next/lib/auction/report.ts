import { OWNER_ROW, playingOwner } from "./tags";
import { squadOf, teamMoney, topBuys, totals } from "./rules";
import { ROLE_LABEL, type Auction, type HistoryItem, type Player, type Team } from "./types";
import type { Cell, Sheet } from "./xlsx";

/**
 * The auction's reports, as rows: a summary per team, every squad, every
 * player with what became of them, the dearest buys, the unsold list and
 * the whole trail. One builder for the Excel workbook and the CSV files,
 * so they always agree with the page. Pure, relative imports only
 * (npm run test:auction).
 */

const teamName = (a: Pick<Auction, "teams">, id: number | null) => (id === null ? "" : (a.teams.find((t) => t.id === id)?.name ?? `Team ${id}`));
const playerName = (a: Pick<Auction, "players">, id: number | null) => (id === null ? "" : (a.players.find((p) => p.id === id)?.name ?? `Player ${id}`));
const role = (p: Player) => (p.role ? ROLE_LABEL[p.role] : "");

/** India's clock: "04 Dec 2026, 7:42:10 pm". */
export function stamp(ms: number): string {
  return new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit", hour12: true }).format(new Date(ms));
}

export function summaryRows(a: Auction): Cell[][] {
  const rows: Cell[][] = [["Team", "Owner", "Players", "Purse", "Spent", "Left", "Dearest buy", "Price"]];
  for (const t of a.teams) {
    const m = teamMoney(t, a.players, a.settings);
    const top = squadOf(a, t.id).sort((x, y) => (y.price ?? 0) - (x.price ?? 0))[0];
    rows.push([t.name, t.owner ?? "", m.squad, t.purse, m.spent, m.left, top?.name ?? "", top?.price ?? null]);
  }
  const all = totals(a);
  rows.push([]);
  rows.push(["Players pre-selected", all.pre]);
  rows.push(["Players sold", all.sold]);
  rows.push(["Players unsold", all.unsold]);
  rows.push(["Still to come", all.upcoming]);
  rows.push(["Spent in all", all.spent]);
  return rows;
}

export function squadRows(a: Auction): Cell[][] {
  const rows: Cell[][] = [["Team", "No.", "Player", "Role", "Price", "How"]];
  for (const t of a.teams) squadOf(a, t.id).forEach((p, i) => rows.push([t.name, i + 1, p.name, role(p), p.price, p.retained ? "Pre-selected" : "Bought"]));
  return rows;
}

export function playerRows(a: Auction): Cell[][] {
  const rows: Cell[][] = [["Player", "Role", "Set", "Base price", "Result", "Team", "Price", "Matches", "Runs", "Wickets", "Note"]];
  for (const p of a.players) {
    const result = p.status === "sold" ? (p.retained ? "Pre-selected" : "Sold") : p.status === "unsold" ? "Unsold" : "Still to come";
    rows.push([p.name, role(p), p.set ?? "", p.base, result, teamName(a, p.team), p.price, p.stats.matches ?? null, p.stats.runs ?? null, p.stats.wickets ?? null, p.stats.note ?? ""]);
  }
  return rows;
}

export function topRows(a: Auction, n = 20): Cell[][] {
  const rows: Cell[][] = [["Rank", "Player", "Role", "Team", "Price", "Base price"]];
  topBuys(a, n).forEach((p, i) => rows.push([i + 1, p.name, role(p), teamName(a, p.team), p.price, p.base]));
  return rows;
}

export function unsoldRows(a: Auction): Cell[][] {
  const rows: Cell[][] = [["Player", "Role", "Set", "Base price"]];
  for (const p of a.players) if (p.status === "unsold") rows.push([p.name, role(p), p.set ?? "", p.base]);
  return rows;
}

const WHO = { auctioneer: "Desk", owner: "Owner's phone", timer: "Clock" } as const;

/** One line of the trail in plain words. */
export function historyLine(a: Pick<Auction, "teams" | "players">, e: HistoryItem): string {
  const p = playerName(a, e.player);
  const t = teamName(a, e.team);
  switch (e.k) {
    case "start":
      return "Auction started";
    case "open":
      return `${p} on the block`;
    case "bid":
      return `${t} bid for ${p}`;
    case "sold":
      return `${p} sold to ${t}`;
    case "unsold":
      return `${p} unsold`;
    case "pause":
      return "Paused";
    case "resume":
      return "Resumed";
    case "extend":
      return `Clock extended by ${e.amount ?? 0} s`;
    case "undo":
      return e.what === "bid" ? `Undo: ${t}'s bid for ${p} taken back` : e.what === "sold" ? `Undo: ${p}'s sale to ${t} reversed` : e.what === "unsold" ? `Undo: ${p} back on the block` : `Undo: ${p} taken off the block`;
    case "retain":
      return `${p} pre-selected by ${t}`;
    case "release":
      return `${p} released by ${t}`;
    case "back":
      return "Unsold players back on the list";
    case "finish":
      return "Auction finished";
    case "again":
      return "Auction opened again";
  }
}

export function historyRows(a: Auction, history: HistoryItem[]): Cell[][] {
  const rows: Cell[][] = [["Time (India)", "What happened", "Player", "Team", "Amount", "By", "Reversed later"]];
  for (const e of history) rows.push([stamp(e.at), historyLine(a, e), playerName(a, e.player), teamName(a, e.team), e.k === "extend" ? null : e.amount, WHO[e.who], e.undone ? "Yes" : ""]);
  return rows;
}

/** The workbook: every report as a sheet. History only when it was read. */
export function reportSheets(a: Auction, history: HistoryItem[] | null): Sheet[] {
  const sheets: Sheet[] = [
    { name: "Summary", rows: summaryRows(a), widths: [24, 20, 9, 14, 14, 14, 22, 12] },
    { name: "Squads", rows: squadRows(a), widths: [24, 6, 26, 14, 12, 10] },
    { name: "Players", rows: playerRows(a), widths: [26, 14, 12, 12, 14, 22, 12, 9, 9, 9, 30] },
    { name: "Top buys", rows: topRows(a), widths: [6, 26, 14, 22, 12, 12] },
    { name: "Unsold", rows: unsoldRows(a), widths: [26, 14, 12, 12] },
  ];
  if (history) sheets.push({ name: "History", rows: historyRows(a, history), widths: [24, 44, 24, 22, 12, 16, 14] });
  return sheets;
}

/** A file name from the auction's name: "sunday-premier-league-auction". */
export function fileBase(name: string): string {
  const s = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return `${s || "tapturf"}-auction`;
}

/** A team's squad as text to paste into a chat. */
export function squadText(a: Auction, team: Team, fmt: (n: number) => string, ownerPlays = false): string {
  const m = teamMoney(team, a.players, a.settings);
  const squad = squadOf(a, team.id);
  // An owner who also plays (lib/auction/tags.ts): a line of their own first, or marked on their own row when they are one of the players.
  const po = playingOwner(team.owner, ownerPlays, squad);
  const lines = squad.map((p, i) => `${i + 1}. ${p.name}${p.role ? ` (${ROLE_LABEL[p.role]})` : ""}${po?.player === p.id ? " (owner)" : ""} - ${fmt(p.price ?? 0)}${p.retained ? " (pre-selected)" : ""}`);
  return [`${team.name} - ${a.name}`, ...(po && po.player === null ? [`${OWNER_ROW.plays}: ${po.name}`] : []), ...lines, `Spent ${fmt(m.spent)}, ${fmt(m.left)} left`].join("\n");
}
