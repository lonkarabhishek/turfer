"use client";

import { useMemo, useState } from "react";
import { ChevronRight, FileSpreadsheet, Hourglass, Link2, Search, UserPlus, Users, X } from "lucide-react";
import { money, setsOf, totals } from "@/lib/auction/rules";
import { MAX_PLAYERS, type Auction, type Player, type PlayerStatus as Status } from "@/lib/auction/types";
import { PlayerPhoto } from "../ui";
import { ImportSheet } from "./players/ImportSheet";
import { PlayerMenu } from "./players/PlayerMenu";
import { PlayerSheet } from "./players/PlayerSheet";
import { Registrations } from "./players/Registrations";
import { RetainSheet } from "./players/RetainSheet";
import { PlayerStatus, RolePill, primaryBtn, quietBtn } from "./players/bits";
import type { DeskCtx } from "./types";

/**
 * The desk's Players tab: everyone on the auction's list and what became
 * of them, and every way onto it: typed in one at a time, a whole sheet
 * at once, or the players' own registrations waiting for a yes. Every
 * change goes to the server through desk.run and the list is whatever
 * comes back.
 */

/** Rows drawn at once; "Show more" draws the next lot. */
const PAGE = 60;

type Filter = Status | "all";
const FILTERS: [Filter, string][] = [
  ["all", "All"],
  ["upcoming", "To come"],
  ["sold", "Sold"],
  ["unsold", "Unsold"],
];

type Open = { k: "add" } | { k: "import" } | { k: "waiting" } | { k: "menu"; id: number } | { k: "edit"; id: number } | { k: "retain"; id: number } | null;

const chip = (on: boolean) => `inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-[14px] font-semibold ${on ? "border-primary-900 bg-primary-900 text-white" : "border-primary-200 bg-white text-primary-700 hover:border-primary-400"}`;

/** The wide screen's columns, shared by the heading row and every player's row. */
const COL = { set: "lg:w-36", base: "lg:w-28", status: "lg:w-72" };

function Row({ auction, player, onOpen }: { auction: Auction; player: Player; onOpen: (id: number) => void }) {
  // A short status ("To come", "Unsold") sits on the right from 360 px up; a long one ("Sold to ... for ...") gets its own line on a phone.
  const short = player.status !== "sold" && auction.lot?.player !== player.id;
  const unit = auction.settings.unit;
  return (
    <li>
      <button type="button" onClick={() => onOpen(player.id)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-primary-50 sm:px-4 lg:gap-4">
        <PlayerPhoto code={auction.code} player={player} size={44} rounded="rounded-xl" />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="truncate text-[15px] font-semibold leading-tight text-primary-900">{player.name}</span>
            <RolePill role={player.role} />
          </span>
          <span className="mt-0.5 block truncate text-[13px] text-primary-500 lg:hidden">{[player.set, `Base ${money(player.base, unit)}`].filter(Boolean).join(" · ")}</span>
          <span className={`mt-1 block sm:hidden ${short ? "min-[360px]:hidden" : ""}`}>
            <PlayerStatus auction={auction} player={player} />
          </span>
        </span>
        {/* On a wide screen the row reads as a table's: set, base and status each in a column of their own. */}
        <span className={`hidden shrink-0 truncate text-[14px] text-primary-600 lg:block ${COL.set}`}>{player.set ?? ""}</span>
        <span className={`auction-num hidden shrink-0 text-right text-[14px] text-primary-700 lg:block ${COL.base}`}>{money(player.base, unit)}</span>
        <span className={`hidden max-w-[15rem] shrink-0 text-right sm:block lg:max-w-none lg:text-left ${COL.status} ${short ? "min-[360px]:block" : ""}`}>
          <PlayerStatus auction={auction} player={player} />
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-primary-300" aria-hidden />
      </button>
    </li>
  );
}

export function PlayersTab({ desk }: { desk: DeskCtx }) {
  const { auction } = desk.live;
  const [open, setOpen] = useState<Open>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [set, setSet] = useState<string | null>(null);
  const [find, setFind] = useState("");
  const [shown, setShown] = useState(PAGE);

  const all = totals(auction);
  const waiting = (desk.manage?.pending ?? []).filter((w) => w.status === "pending").length;
  const closed = auction.status === "done";
  const full = auction.players.length + waiting >= MAX_PLAYERS;
  const sets = useMemo(() => setsOf(auction.players), [auction.players]);
  const hasSets = sets.some(Boolean);
  // A set that is no longer on the list (its last player moved or left) stops filtering.
  const inSet = set !== null && sets.includes(set) ? set : null;

  const list = useMemo(() => {
    const q = find.trim().toLowerCase();
    return auction.players.filter((p) => (filter === "all" || p.status === filter) && (inSet === null || (p.set ?? "") === inSet) && (!q || p.name.toLowerCase().includes(q)));
  }, [auction.players, filter, inSet, find]);

  const count = (f: Filter) => (f === "all" ? all.players : f === "sold" ? all.sold + all.pre : f === "unsold" ? all.unsold : all.upcoming);
  const pick = <T,>(change: (v: T) => void) => (v: T) => {
    change(v);
    setShown(PAGE);
  };
  const close = () => setOpen(null);
  const target = open && "id" in open ? (auction.players.find((p) => p.id === open.id) ?? null) : null;

  const addButtons = !closed && (
    <>
      <button type="button" disabled={full} onClick={() => setOpen({ k: "add" })} className={`${primaryBtn} flex-1 whitespace-nowrap sm:flex-none`}>
        <UserPlus className="h-4 w-4" aria-hidden /> Add player
      </button>
      <button type="button" disabled={full} onClick={() => setOpen({ k: "import" })} className={`${quietBtn} flex-1 whitespace-nowrap sm:flex-none`}>
        <FileSpreadsheet className="h-4 w-4" aria-hidden /> Import a sheet
      </button>
    </>
  );

  return (
    <section aria-labelledby="desk-players" className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h2 id="desk-players" className="text-[22px] font-bold leading-tight text-primary-900">
            Players
          </h2>
          <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[14px] text-primary-600">
            {(
              [
                [all.players, "on the list"],
                [all.pre, "pre-selected"],
                [all.sold, "sold"],
                [all.unsold, "unsold"],
                [waiting, "waiting for approval"],
              ] as const
            ).map(([n, label]) => (
              <li key={label}>
                <strong className="auction-num mr-1.5 text-[17px] font-bold text-primary-900">{n}</strong>
                {label}
              </li>
            ))}
          </ul>
        </div>
        {auction.players.length > 0 && <div className="flex w-full flex-wrap gap-2 sm:w-auto">{addButtons}</div>}
      </div>

      {waiting > 0 && (
        <button type="button" onClick={() => setOpen({ k: "waiting" })} className="flex min-h-[56px] w-full items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-left hover:bg-amber-100">
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-200 text-amber-900" aria-hidden>
            <Hourglass className="h-4 w-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-bold leading-tight text-amber-950">{waiting} waiting for approval</span>
            <span className="block text-[13px] leading-snug text-amber-900">{waiting === 1 ? "A player signed up on the registration link." : "Players who signed up on the registration link."} Say yes or turn them away.</span>
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-amber-700" aria-hidden />
        </button>
      )}

      {closed && <p className="rounded-2xl bg-primary-50 px-4 py-3 text-[14px] text-primary-600">The auction is over, so nobody new can be added to the list.</p>}
      {full && !closed && <p className="rounded-2xl bg-primary-50 px-4 py-3 text-[14px] text-primary-600">The list is full: {MAX_PLAYERS} players at most, counting those waiting for approval.</p>}

      {auction.players.length === 0 ? (
        <div className="rounded-3xl border border-primary-200 bg-white px-5 py-8 text-center shadow-soft">
          <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-full bg-accent-50 text-accent-600" aria-hidden>
            <Users className="h-7 w-7" />
          </span>
          <h3 className="mt-3 text-[19px] font-bold text-primary-900">No players yet</h3>
          <p className="mx-auto mt-1 max-w-sm text-[14px] leading-snug text-primary-600">{closed ? "Nobody was put on this auction's list." : "Fill the list any way you like. You can mix all three."}</p>
          {!closed && (
            <>
              <ol className="mx-auto mt-5 max-w-sm space-y-3 text-left">
                {(
                  [
                    [<UserPlus key="i" className="h-4 w-4" />, "Type them in", "One at a time, with a role, a set and a photo if you like."],
                    [<FileSpreadsheet key="i" className="h-4 w-4" />, "Import a sheet", "A CSV or Excel file with a name on each row. There is a sample to start from."],
                    [<Link2 key="i" className="h-4 w-4" />, "Let players sign up", <>Send them the registration link from the <a href="?tab=share" className="font-semibold text-accent-700 underline underline-offset-2">Share tab</a>. They wait here for your yes.</>],
                  ] as const
                ).map(([icon, head, body]) => (
                  <li key={head} className="flex items-start gap-3">
                    <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-100 text-primary-700" aria-hidden>
                      {icon}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[15px] font-semibold text-primary-900">{head}</span>
                      <span className="block text-[13px] leading-snug text-primary-600">{body}</span>
                    </span>
                  </li>
                ))}
              </ol>
              <div className="mx-auto mt-6 flex max-w-sm flex-wrap gap-2">{addButtons}</div>
            </>
          )}
        </div>
      ) : (
        <>
          <div className="space-y-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-primary-400" aria-hidden />
              <input
                type="search"
                value={find}
                onChange={(e) => pick(setFind)(e.target.value)}
                placeholder="Search by name"
                aria-label="Search players by name"
                autoComplete="off"
                className="h-12 w-full rounded-full border border-primary-200 bg-white pl-10 pr-11 text-[16px] text-primary-900 placeholder:text-primary-400 focus:outline-none focus:ring-2 focus:ring-accent-500/40 [&::-webkit-search-cancel-button]:hidden"
              />
              {find && (
                <button type="button" onClick={() => pick(setFind)("")} aria-label="Clear the search" className="absolute right-1 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full text-primary-500 hover:bg-primary-100">
                  <X className="h-4 w-4" aria-hidden />
                </button>
              )}
            </div>
            <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="group" aria-label="Show">
              {FILTERS.map(([f, label]) => (
                <button key={f} type="button" aria-pressed={filter === f} onClick={() => pick(setFilter)(f)} className={chip(filter === f)}>
                  {label}
                  <span className={`auction-num text-[12px] ${filter === f ? "text-white/70" : "text-primary-400"}`}>{count(f)}</span>
                </button>
              ))}
            </div>
            {hasSets && (
              <div className="-mx-1 flex items-center gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="group" aria-label="Set">
                <button type="button" aria-pressed={inSet === null} onClick={() => pick(setSet)(null)} className={chip(inSet === null)}>
                  All sets
                </button>
                {sets.map((s) => (
                  <button key={s || "-"} type="button" aria-pressed={inSet === s} onClick={() => pick(setSet)(s)} className={chip(inSet === s)}>
                    {s || "No set"}
                  </button>
                ))}
              </div>
            )}
          </div>

          {list.length === 0 ? (
            <div className="rounded-2xl border border-primary-200 bg-white px-4 py-8 text-center">
              <p className="text-[15px] font-semibold text-primary-900">Nobody matches that</p>
              <p className="mt-1 text-[14px] text-primary-600">Try another name, or show everyone again.</p>
              <button
                type="button"
                onClick={() => {
                  setFind("");
                  setFilter("all");
                  setSet(null);
                  setShown(PAGE);
                }}
                className={`${quietBtn} mt-4 !min-h-[44px]`}
              >
                Show all players
              </button>
            </div>
          ) : (
            <div>
              <p className="mb-1.5 px-1 text-[12px] text-primary-500" role="status">
                {list.length === all.players ? `${all.players} ${all.players === 1 ? "player" : "players"}` : `${list.length} of ${all.players} players`}. Tap one to edit, pre-select for a team or remove.
              </p>
              <div className="overflow-hidden rounded-2xl border border-primary-200 bg-white">
                <div className="hidden items-center gap-4 border-b border-primary-200 bg-primary-50 px-4 py-2 text-[11px] font-bold uppercase tracking-wide text-primary-500 lg:flex" aria-hidden>
                  <span className="w-11 shrink-0" />
                  <span className="min-w-0 flex-1">Player</span>
                  <span className={`shrink-0 ${COL.set}`}>Set</span>
                  <span className={`shrink-0 text-right ${COL.base}`}>Base price</span>
                  <span className={`shrink-0 ${COL.status}`}>Status</span>
                  <span className="w-4 shrink-0" />
                </div>
                <ol className="divide-y divide-primary-100">
                  {list.slice(0, shown).map((p) => (
                    <Row key={p.id} auction={auction} player={p} onOpen={(id) => setOpen({ k: "menu", id })} />
                  ))}
                </ol>
              </div>
              {list.length > shown && (
                <button type="button" onClick={() => setShown((n) => n + PAGE)} className={`${quietBtn} mt-3 w-full`}>
                  Show {Math.min(PAGE, list.length - shown)} more <span className="font-normal text-primary-500">({list.length - shown} left)</span>
                </button>
              )}
            </div>
          )}
        </>
      )}

      {open?.k === "add" && <PlayerSheet desk={desk} player={null} onClose={close} />}
      {open?.k === "import" && <ImportSheet desk={desk} onClose={close} />}
      {open?.k === "waiting" && <Registrations desk={desk} onClose={close} />}
      {open?.k === "menu" && target && <PlayerMenu key={target.id} desk={desk} player={target} onClose={close} onEdit={() => setOpen({ k: "edit", id: target.id })} onRetain={() => setOpen({ k: "retain", id: target.id })} />}
      {open?.k === "edit" && target && <PlayerSheet key={target.id} desk={desk} player={target} onClose={close} />}
      {open?.k === "retain" && target && <RetainSheet key={target.id} desk={desk} player={target} onClose={close} />}
    </section>
  );
}
