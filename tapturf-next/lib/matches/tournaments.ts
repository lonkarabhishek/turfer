import { datesLine, msOf } from "../cardDates";
import type { StoreEntry } from "../tournament/store";
import { helpingLine } from "../tournament/helpers";
import type { MineItem } from "../tournament/types";

/**
 * "My tournaments" on the Me tab's Matches: the live tournaments kept
 * with this account (GET /api/tournament/mine), then any this phone runs
 * that are not kept with it yet (lib/tournament/store.ts), newest first.
 * Each opens its page; on a phone that does not hold a tournament's key
 * the page is asked to manage it from here (?manage=1). The same rows the
 * list had under every tab before it moved here. One they help with as a
 * manager or a scorer (lib/tournament/helpers.ts) says so first. One kept
 * with the account also says when it was set up and last changed
 * ("Created Fri 4 Dec · Updated today, 7:29 am", lib/cardDates.ts: the
 * site owner, 10 Dec 2026, "Can we add datetime to tournaments as well
 * please?"), and the list can be put in either order. Pure, relative
 * imports only (npm run test:matches).
 */

const FORMAT: Record<MineItem["format"], string> = { league: "League", bilateral: "Series", tri: "Tri-series" };

/** created, updated: milliseconds, for one kept with the account; null for one only this phone knows. dates: the line that says them, when `now` was given. */
export type TournamentRow = { code: string; name: string; sub: string; here: boolean; href: string; created: number | null; updated: number | null; dates: string | null };

export const TOURNAMENTS_MAX = 12;

/** list null: the account's can't be read (signed out, offline, before the database has them); this phone's still show. */
export function tournamentRows(list: readonly MineItem[] | null, here: Record<string, StoreEntry>, now: number | null = null): TournamentRow[] {
  const out: TournamentRow[] = (list ?? []).map((t) => {
    const held = !!here[t.code];
    const what = `${FORMAT[t.format]} · ${t.teams} teams · ${t.played} of ${t.fixtures} played`;
    const [created, updated] = [msOf(t.createdAt), msOf(t.updatedAt)];
    return {
      code: t.code,
      name: t.name,
      sub: t.role ? `${helpingLine(t.role)} · ${what}` : what,
      here: held,
      href: `/tournament/${t.code}${held ? "" : "?manage=1"}`,
      created,
      updated,
      dates: now === null ? null : datesLine(created, updated, now),
    };
  });
  for (const [code, e] of Object.entries(here).sort((a, b) => b[1].at - a[1].at)) {
    if (!out.some((r) => r.code === code)) out.push({ code, name: e.name || "Tournament", sub: e.role ? helpingLine(e.role) : "Run from this phone", here: true, href: `/tournament/${code}`, created: null, updated: null, dates: null });
  }
  return out.slice(0, TOURNAMENTS_MAX);
}

/** The two orders of the list, in the Auctions page's words. It opens on "updated", the order the account's list comes in (public.tournament_mine: the one changed last first), this phone's own after. */
export type RowSort = "updated" | "new";
export const ROW_SORTS: readonly RowSort[] = ["updated", "new"];
export const ROW_SORT_WORDS = { label: "Sort", updated: "Last updated", new: "Newest" } as const;

/** A sort is offered only when at least two rows say when. */
export function canSortRows(rows: readonly TournamentRow[]): boolean {
  return rows.filter((r) => r.created !== null && r.updated !== null).length > 1;
}

/**
 * The rows in the order picked: the one changed last first, or the one
 * set up last first. A row that says no time (one only this phone knows)
 * stays after the ones that do, in the order it came. null: the list as
 * it came. Never changes the list it was given.
 */
export function sortRows(rows: readonly TournamentRow[], sort: RowSort | null): TournamentRow[] {
  if (sort === null || !canSortRows(rows)) return [...rows];
  const at = (r: TournamentRow) => (r.created === null || r.updated === null ? -1 : sort === "new" ? r.created : r.updated);
  return [...rows].sort((x, y) => at(y) - at(x));
}
