"use client";

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { ChevronDown, Search } from "lucide-react";
import { money, setsOf, totals } from "@/lib/auction/rules";
import type { Auction, Team } from "@/lib/auction/types";
import { BidTicker } from "../Feed";
import { PlayerRow, SquadList } from "../Lists";
import { TeamsRail } from "../TeamsRail";
import { playerOf } from "../ui";

/**
 * Under the stage on an owner's page: the bids on this player, the
 * owner's own squad, every team's purse and squad (a tap opens a team's
 * squad right under it), and the players still to come, to plan by.
 */

function Heading({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-2 mt-6 flex items-baseline justify-between gap-3 px-1">
      <h2 className="text-[17px] font-extrabold tracking-tight">{children}</h2>
      {right && (
        <span className="shrink-0 text-[12px]" style={{ color: "var(--au-dim)" }}>
          {right}
        </span>
      )}
    </div>
  );
}

/** The bids on the player on the block. It keeps room for three, so the page under it stays put as bids land. */
export function LotBids({ auction }: { auction: Auction }) {
  const lot = auction.lot;
  const player = lot ? playerOf(auction, lot.player) : null;
  if (!lot || !player) return null;
  return (
    <section aria-label="Bids on this player" className="auction-panel mt-3 min-h-[10rem] px-2 pb-2 pt-3">
      <p className="auction-label mb-2 px-1.5">Bids on {player.name}</p>
      {lot.bid === null ? (
        <p className="px-1.5 text-[14px]" style={{ color: "var(--au-dim)" }}>
          No bids yet. The first bid is the base price, <span className="font-semibold text-white/90">{money(player.base, auction.settings.unit)}</span>.
        </p>
      ) : (
        <BidTicker auction={auction} limit={3} />
      )}
    </section>
  );
}

export function MySquad({ auction, me }: { auction: Auction; me: Team }) {
  return (
    <section aria-label="My squad">
      <Heading>My squad</Heading>
      <div className="auction-panel p-4">
        <SquadList auction={auction} team={me} />
      </div>
    </section>
  );
}

/** Every team, one row each; a tap opens that team's squad under its row. */
export function Teams({ auction, me }: { auction: Auction; me: Team }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <section aria-label="The teams">
      <Heading right="Tap a team to see its squad">The teams</Heading>
      <div className="space-y-2">
        {auction.teams.map((t) => (
          <div key={t.id}>
            <TeamsRail auction={{ ...auction, teams: [t] }} me={me.id} onPick={(id) => setOpen((was) => (was === id ? null : id))} />
            {open === t.id && (
              <div className="auction-rise ml-3 mt-2 rounded-2xl border-l-2 py-2 pl-3 pr-1" style={{ borderColor: t.color, background: "rgba(255,255,255,0.03)" }}>
                <SquadList auction={auction} team={t} />
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

const FIRST = 60;

/** The players still to come, closed until asked for: by set, with a search. */
export function ToCome({ auction }: { auction: Auction }) {
  const [open, setOpen] = useState(false);
  const [find, setFind] = useState("");
  const [all, setAll] = useState(false);
  const onBlock = auction.lot?.player ?? 0;
  const coming = useMemo(() => auction.players.filter((p) => p.status === "upcoming" && p.id !== onBlock), [auction.players, onBlock]);
  const q = find.trim().toLowerCase();
  const found = q ? coming.filter((p) => p.name.toLowerCase().includes(q) || (p.set ?? "").toLowerCase().includes(q)) : coming;
  const shown = all || q ? found : found.slice(0, FIRST);
  const sets = setsOf(shown);
  const unsold = totals(auction).unsold;
  return (
    <section aria-label="Players to come" className="mt-6">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="owner-to-come" className="auction-panel flex min-h-[56px] w-full items-center gap-3 px-4 text-left active:scale-[0.99]">
        <span className="min-w-0 flex-1">
          <span className="block text-[17px] font-extrabold tracking-tight">Players to come</span>
          <span className="block text-[12px]" style={{ color: "var(--au-dim)" }}>
            {coming.length} {coming.length === 1 ? "player" : "players"}
            {unsold > 0 ? ` · ${unsold} unsold may come back` : ""}
          </span>
        </span>
        <ChevronDown className={`h-5 w-5 shrink-0 text-white/70 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>
      {open && (
        <div id="owner-to-come" className="auction-rise mt-2">
          {coming.length === 0 ? (
            <p className="px-1 py-3 text-sm" style={{ color: "var(--au-dim)" }}>
              Every player has been through.
            </p>
          ) : (
            <>
              <label className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/5 px-3 focus-within:border-[#f5c451]">
                <Search className="h-4 w-4 shrink-0 text-white/50" aria-hidden />
                <input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find a player or a set" aria-label="Find a player or a set" enterKeyHint="search" className="min-h-[48px] w-full bg-transparent text-[16px] text-white placeholder:text-white/40" style={{ outline: "none", boxShadow: "none" }} />
              </label>
              {found.length === 0 ? (
                <p className="mt-4 text-center text-sm" style={{ color: "var(--au-dim)" }}>
                  No players match.
                </p>
              ) : (
                sets.map((set) => (
                  <div key={set || "-"}>
                    {(sets.length > 1 || set) && <p className="auction-label mt-4 px-1">{set || "No set"}</p>}
                    <ul className="mt-1 divide-y divide-white/5">
                      {shown
                        .filter((p) => (p.set ?? "") === set)
                        .map((p) => (
                          <li key={p.id}>
                            <PlayerRow auction={auction} player={p} />
                          </li>
                        ))}
                    </ul>
                  </div>
                ))
              )}
              {shown.length < found.length && (
                <button type="button" onClick={() => setAll(true)} className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center rounded-full border border-white/15 bg-white/5 text-[14px] font-semibold text-white/90">
                  Show {found.length - shown.length} more
                </button>
              )}
            </>
          )}
        </div>
      )}
      <p className="mt-5 text-center text-[13px]">
        <Link href={`/auction/${auction.code}`} prefetch={false} className="inline-flex min-h-[44px] items-center font-semibold text-white/85 underline decoration-white/30 underline-offset-4">
          Open the watch page: every player and result
        </Link>
      </p>
    </section>
  );
}
