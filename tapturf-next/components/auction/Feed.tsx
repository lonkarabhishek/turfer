"use client";

import type { Auction } from "@/lib/auction/types";
import { Amount, PlayerPhoto, TeamMark, playerOf, teamOf } from "./ui";

/** The bids on the player on the block, newest first: who, and how much. */
export function BidTicker({ auction, limit = 6, className = "" }: { auction: Auction; limit?: number; className?: string }) {
  const lot = auction.lot;
  if (!lot) return null;
  const bids = auction.feed.filter((f) => f.k === "bid" && f.lot === lot.no).slice(0, limit);
  if (bids.length === 0) return null;
  return (
    <ol className={`space-y-1.5 ${className}`} aria-label="Bids on this player">
      {bids.map((b, i) => {
        const t = teamOf(auction, b.team);
        if (!t) return null;
        return (
          <li key={b.id} className={`flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-[14px] ${i === 0 ? "bg-white/10 font-bold" : "text-white/70"}`}>
            <TeamMark code={auction.code} team={t} size={22} />
            <span className="min-w-0 flex-1 truncate">{t.name}</span>
            <Amount value={b.amount} unit={auction.settings.unit} />
          </li>
        );
      })}
    </ol>
  );
}

/** The latest results: sold to whom and for how much, or unsold. Newest first. */
export function RecentSales({ auction, limit = 6, big = false, className = "" }: { auction: Auction; limit?: number; big?: boolean; className?: string }) {
  const done = auction.feed.filter((f) => f.k === "sold" || f.k === "unsold" || f.k === "retain").slice(0, limit);
  if (done.length === 0) {
    return (
      <p className={`${big ? "text-[clamp(0.8rem,1.1vw,1.2rem)]" : "text-sm"} ${className}`} style={{ color: "var(--au-dim)" }}>
        Results will show here as players are sold.
      </p>
    );
  }
  return (
    <ol className={`${big ? "space-y-[clamp(0.35rem,0.7vw,0.8rem)]" : "space-y-2"} ${className}`} aria-label="Latest results">
      {done.map((f) => {
        const p = playerOf(auction, f.player);
        const t = teamOf(auction, f.team);
        if (!p) return null;
        return (
          <li key={f.id} className={`flex items-center gap-2.5 ${big ? "text-[clamp(0.8rem,1.15vw,1.3rem)]" : "text-[14px]"}`}>
            <PlayerPhoto code={auction.code} player={p} size={big ? 44 : 34} rounded="rounded-xl" className={big ? "!h-[2.6em] !w-[2.6em]" : ""} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-bold leading-tight">{p.name}</p>
              <p className="truncate text-[0.85em]" style={{ color: t ? t.color : "var(--au-dim)" }}>
                {t ? (f.k === "retain" ? `Pre-selected · ${t.name}` : t.name) : "Unsold"}
              </p>
            </div>
            {t ? <Amount value={f.amount} unit={auction.settings.unit} className="shrink-0 font-extrabold" /> : <span className="shrink-0 text-[0.8em] font-bold uppercase tracking-wider text-white/50">Unsold</span>}
          </li>
        );
      })}
    </ol>
  );
}
