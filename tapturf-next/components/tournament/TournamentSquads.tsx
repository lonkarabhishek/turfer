"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight, Gavel } from "lucide-react";
import { readAuction, readAuctionTags } from "@/components/auction/api";
import { money } from "@/lib/auction/rules";
import { auctionSquads } from "@/lib/auction/squads";
import { OWNER_ROW, playingOwner, type OwnerTags, type PlayerTags } from "@/lib/auction/tags";
import { ROLE_LABEL, type Auction } from "@/lib/auction/types";

/**
 * A tournament's player auction, on the tournament's own page: while the
 * auction is still to come or going on, one line that leads to it; once
 * players are sold, every team's squad with what each player went for.
 * Only an auction kept with the same account as the tournament is ever
 * found (GET /api/auction/for/<tournament>). Read by the browser once the
 * page is up, never by the server render, so a tournament with no auction
 * looks and costs exactly what it did.
 */

/** The auction held for this tournament, or null (none, not readable, or not asked yet). */
export function useTournamentAuction(tournament: string): Auction | null {
  const [auction, setAuction] = useState<Auction | null>(null);
  useEffect(() => {
    let off = false;
    const run = async () => {
      try {
        const res = await fetch(`/api/auction/for/${tournament}`);
        if (!res.ok) return;
        const code = ((await res.json()) as { code?: unknown }).code;
        if (typeof code !== "string" || off) return;
        const a = await readAuction(code);
        if (!off && a && a !== "gone" && a.status !== "removed") setAuction(a);
      } catch {
        /* no auction to show */
      }
    };
    // After the page itself has settled: the squads are below the table.
    const t = setTimeout(run, 600);
    return () => {
      off = true;
      clearTimeout(t);
    };
  }, [tournament]);
  return auction;
}

/** What the auction's tags read gives a tournament: the teams whose owner also plays, and the players and owners linked to a public profile. */
export type AuctionTagsRead = { plays: number[]; players: PlayerTags; owners: OwnerTags };
const NO_TAGS: AuctionTagsRead = { plays: [], players: {}, owners: {} };

/**
 * The auction's tags (lib/auction/tags.ts), read once the auction is known: the ids of the teams whose owner also
 * plays, and which players and owners are linked to a public TapTurf profile (what "Score live" tags the match's
 * players with). Nothing without an auction, or before the read.
 */
export function useAuctionTags(auction: Auction | null): AuctionTagsRead {
  const code = auction?.code ?? null;
  const [got, setGot] = useState<{ code: string; tags: AuctionTagsRead } | null>(null);
  useEffect(() => {
    if (!code) return;
    let off = false;
    void readAuctionTags(code).then((t) => {
      if (!off && t) setGot({ code, tags: { plays: t.plays, players: t.players, owners: t.owners } });
    });
    return () => {
      off = true;
    };
  }, [code]);
  return got && got.code === code ? got.tags : NO_TAGS;
}

/** ownerPlays: the ids of the auction's teams whose owner also plays (useAuctionTags): that owner leads the team's squad. */
export function TournamentSquads({ auction, ownerPlays = NO_TAGS.plays, className = "" }: { auction: Auction | null; ownerPlays?: readonly number[]; className?: string }) {
  if (!auction) return null;
  const squads = auctionSquads(auction);
  const unit = auction.settings.unit;
  const href = `/auction/${auction.code}`;
  if (squads.length === 0) {
    return (
      <section className={`mx-auto mt-6 max-w-5xl px-4 ${className}`} data-nosnippet>
        <Link href={href} prefetch={false} className="flex items-center gap-3 rounded-2xl border border-primary-200 bg-white p-4 hover:border-primary-300">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-900 text-white">
            <Gavel className="h-5 w-5" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-bold text-primary-900">Player auction</span>
            <span className="block text-[13px] text-primary-600">{auction.status === "live" ? "On now. Watch it live." : "The squads will show here once players are sold."}</span>
          </span>
          <ChevronRight className="h-5 w-5 shrink-0 text-primary-400" aria-hidden />
        </Link>
      </section>
    );
  }
  return (
    <section aria-labelledby="t-squads" className={`mx-auto mt-8 max-w-5xl px-4 ${className}`} data-nosnippet>
      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 id="t-squads" className="text-[18px] font-bold text-primary-900">
            Squads
          </h2>
          <p className="text-[13px] text-primary-600">From the player auction{auction.status === "live" ? ", which is still on" : ""}.</p>
        </div>
        <Link href={href} prefetch={false} className="inline-flex min-h-[44px] shrink-0 items-center gap-1 text-[14px] font-semibold text-primary-900 underline decoration-primary-300 underline-offset-4">
          Auction results
          <ChevronRight className="h-4 w-4" aria-hidden />
        </Link>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {squads.map(({ team, players }) => {
          const po = playingOwner(team.owner, ownerPlays.includes(team.id), players);
          const ownerRow = po && po.player === null ? po : null;
          const count = players.length + (ownerRow ? 1 : 0);
          return (
          <details key={team.id} className="group rounded-2xl border border-primary-200 bg-white open:shadow-soft" open={squads.length <= 3}>
            <summary className="flex min-h-[52px] cursor-pointer list-none items-center gap-3 px-4 py-2.5 [&::-webkit-details-marker]:hidden">
              <span className="h-8 w-1.5 shrink-0 rounded-full" style={{ background: team.color }} aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-bold text-primary-900">{team.name}</span>
                <span className="block text-[12px] text-primary-500">
                  {count} {count === 1 ? "player" : "players"}
                </span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-primary-400 transition-transform group-open:rotate-90" aria-hidden />
            </summary>
            <ol className="border-t border-primary-100 px-4 py-2">
              {ownerRow && (
                <li data-owner-row="" className="flex items-baseline gap-2 py-1.5 text-[14px]">
                  <span className="w-5 shrink-0 text-right tabular-nums text-primary-400">1</span>
                  <span className="min-w-0 flex-1 font-semibold text-primary-900">{ownerRow.name}</span>
                  <span className="shrink-0 text-primary-700">{OWNER_ROW.tag}</span>
                </li>
              )}
              {players.map((p, i) => (
                <li key={p.id} className="flex items-baseline gap-2 py-1.5 text-[14px]">
                  <span className="w-5 shrink-0 text-right tabular-nums text-primary-400">{i + 1 + (ownerRow ? 1 : 0)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="font-semibold text-primary-900">{p.name}</span>
                    {p.role && <span className="text-primary-500"> · {ROLE_LABEL[p.role]}</span>}
                    {po?.player === p.id && <span className="text-primary-500"> · {OWNER_ROW.tag}</span>}
                  </span>
                  <span className="shrink-0 tabular-nums text-primary-700">{p.retained ? "Kept" : money(p.price, unit)}</span>
                </li>
              ))}
            </ol>
          </details>
          );
        })}
      </div>
    </section>
  );
}
