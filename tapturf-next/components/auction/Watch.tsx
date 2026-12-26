"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { MonitorPlay, Pencil, Search, Share2, Trophy } from "lucide-react";
import { soldWords, totals } from "@/lib/auction/rules";
import { deskSecret } from "@/lib/auction/store";
import type { Auction, PlayerStatus } from "@/lib/auction/types";
import { useAuth } from "@/components/auth/AuthProvider";
import { AuctionAd } from "@/components/ads/AuctionAd";
import { myAuctions } from "./api";
import type { AuctionHost } from "@/lib/auction/host";
import { BidTicker, RecentSales } from "./Feed";
import { AuctionHostLine } from "./HostLine";
import { PlayerRow, SquadList } from "./Lists";
import { PlayerCards } from "./PlayerCard";
import { Results } from "./Results";
import { HighlightsVideoButton } from "./results/HighlightsVideo";
import { SoundButton } from "./SoundButton";
import { NotifyButton } from "./NotifyButton";
import { Stage, useStageSounds } from "./Stage";
import { TeamsRail } from "./TeamsRail";
import { useSound } from "./sound";
import { Arena, AuctionDay, LiveDot, statusWord, teamOf } from "./ui";
import { useAuction, useMoment } from "./useAuction";
import { EventLogo } from "@/components/logo/EventLogo";

/**
 * The auction for anyone with its link, no account needed: the player on
 * the block and the bidding as it happens, every team's purse and squad,
 * every player and what became of them, and, once it is over, the results.
 */

type Tab = "teams" | "players" | "results";
const TABS: [Tab, string][] = [
  ["teams", "Teams"],
  ["players", "Players"],
  ["results", "Results"],
];
const FILTERS: [PlayerStatus | "all", string][] = [
  ["all", "All"],
  ["upcoming", "To come"],
  ["sold", "Sold"],
  ["unsold", "Unsold"],
];

const noStore = () => () => {};
/** The signed-in account's own auctions, asked once per account in a tab (the watch page asks only to offer the organiser their desk). */
let mineOf: { user: string; codes: Promise<string[]> } | null = null;

/**
 * Whether the person looking is this auction's organiser (the site owner, 7 Dec 2026: "give an edit option on the
 * auction preview site if i am the organiser you know for easy edits"): this browser holds the desk's key, or the
 * signed-in account is the one it is kept with. Never in the server's HTML, and a visitor who is neither is asked
 * nothing more than the one list read a signed-in visitor's tab makes.
 */
function useIsOrganiser(code: string): boolean {
  const { user } = useAuth();
  const here = useSyncExternalStore(noStore, () => deskSecret(code) !== null, () => false);
  const [mine, setMine] = useState<{ user: string; code: string } | null>(null);
  const userId = user?.id ?? null;
  useEffect(() => {
    if (!userId || here) return;
    let off = false;
    if (mineOf?.user !== userId) mineOf = { user: userId, codes: myAuctions().then((l) => (l ?? []).map((a) => a.code)) };
    void mineOf.codes.then((codes) => {
      if (!off && codes.includes(code)) setMine({ user: userId, code });
    });
    return () => {
      off = true;
    };
  }, [userId, code, here]);
  return here || (mine !== null && mine.user === userId && mine.code === code);
}

export function Watch({ initial, serverNow, host = null, openVideo = false }: { initial: Auction; serverNow: number; /** Who organises it, as the server could name them when the page was made (lib/auction/host.ts). */ host?: AuctionHost | null; /** /video/auction/<code>: the highlights video sheet opens by itself. */ openVideo?: boolean }) {
  const organiser = useIsOrganiser(initial.code);
  const live = useAuction(initial, serverNow);
  const { auction } = live;
  const sound = useSound();
  const moment = useMoment(live);
  useStageSounds(live, moment, sound.play);
  const [tab, setTab] = useState<Tab>("teams");
  const [open, setOpen] = useState<number | null>(null);
  const [filter, setFilter] = useState<PlayerStatus | "all">("all");
  const [find, setFind] = useState("");
  const [shared, setShared] = useState(false);
  const all = totals(auction);
  const done = auction.status === "done";

  const players = useMemo(() => {
    const q = find.trim().toLowerCase();
    return auction.players.filter((p) => (filter === "all" || p.status === filter) && (!q || p.name.toLowerCase().includes(q)));
  }, [auction.players, filter, find]);

  const share = async () => {
    const url = `${window.location.origin}/auction/${auction.code}`;
    try {
      if (navigator.share) await navigator.share({ title: `${auction.name} auction`, url });
      else {
        await navigator.clipboard.writeText(url);
        setShared(true);
        setTimeout(() => setShared(false), 2500);
      }
    } catch {
      /* closed the share sheet */
    }
  };

  const openTeam = teamOf(auction, open);
  return (
    <PlayerCards auction={auction}>
      <Arena className="-mb-px min-h-[100dvh] pb-28 md:pb-12">
        {/* Wider once it is over: the results lay squads out beside the top buys when they have the room. */}
        <div className={`mx-auto w-full ${done ? "max-w-6xl" : "max-w-3xl"} px-3 pt-4 sm:px-5 sm:pt-6`}>
          <header className="mb-3 flex items-start gap-3">
            <EventLogo kind="auction" code={auction.code} v={auction.logo} name={auction.name} size={56} className="mt-0.5" />
            <div className="min-w-0 flex-1">
              <p className="auction-label">
                <span className="auction-gold">TapTurf</span> player auction
              </p>
              <h1 className="mt-0.5 break-words text-2xl font-extrabold leading-tight tracking-tight sm:text-3xl">{auction.name}</h1>
              <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]" style={{ color: "var(--au-dim)" }}>
                <LiveDot joined={live.joined} stale={live.stale} live={auction.status === "live"} />
                <span className="font-semibold text-white/90">{statusWord(auction)}</span>
                <span>
                  {soldWords(all)} · {all.upcoming} to come
                </span>
              </p>
              <AuctionDay auction={auction} start={serverNow} clock={live.serverNow} className="mt-1.5 text-[14px] font-semibold text-white/90" />
              {auction.tournament && (
                <Link href={`/tournament/${auction.tournament.code}`} prefetch={false} className="mt-1.5 inline-flex items-center gap-1.5 text-[13px] font-semibold text-white/90 underline decoration-white/30 underline-offset-4">
                  <Trophy className="h-3.5 w-3.5" aria-hidden />
                  {auction.tournament.name}
                </Link>
              )}
              <div>
                <AuctionHostLine initial={host} />
              </div>
            </div>
          </header>

          <div className="mb-3 flex flex-wrap items-center gap-2">
            {/* The organiser's way to the desk, where teams, players and settings are changed. */}
            {organiser && (
              <Link href={`/auction/${auction.code}/manage`} prefetch={false} data-organiser-edit="" className="auction-gold-fill inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-4 text-[13px] font-bold">
                <Pencil className="h-4 w-4" aria-hidden />
                Edit auction
              </Link>
            )}
            <SoundButton on={sound.on} toggle={sound.toggle} />
            <NotifyButton code={auction.code} done={done} />
            <button type="button" onClick={share} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 text-[13px] font-semibold text-white/90 hover:bg-white/10">
              <Share2 className="h-4 w-4" aria-hidden />
              {shared ? "Link copied" : "Share"}
            </button>
            <Link href={`/auction/${auction.code}/screen`} prefetch={false} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 text-[13px] font-semibold text-white/90 hover:bg-white/10">
              <MonitorPlay className="h-4 w-4" aria-hidden />
              Big screen
            </Link>
            {/* The highlights as an MP4, made on this phone (the site owner, 22 to 23 Dec 2026): during the auction too, once a player is sold. */}
            {all.sold + all.pre > 0 && <HighlightsVideoButton auction={auction} startOpen={openVideo} />}
          </div>

          {done ? <Results live={live} /> : <Stage live={live} size="page" />}
          {!done && <BidTicker auction={auction} className="mt-3" />}

          {!done && (
            <>
              <div role="tablist" aria-label="Auction" className="mt-5 grid grid-cols-3 gap-1 rounded-full bg-white/5 p-1">
                {TABS.map(([k, label]) => (
                  <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`min-h-[40px] rounded-full text-[14px] font-bold ${tab === k ? "auction-gold-fill" : "text-white/70 hover:text-white"}`}>
                    {label}
                  </button>
                ))}
              </div>

              {tab === "teams" && (
                <div className="mt-3">
                  <TeamsRail auction={auction} onPick={(t) => setOpen((was) => (was === t ? null : t))} />
                  {openTeam && (
                    <div className="auction-panel auction-rise mt-3 p-4" key={openTeam.id}>
                      <SquadList auction={auction} team={openTeam} />
                    </div>
                  )}
                  {!openTeam && (
                    <p className="mt-2 text-center text-[12px]" style={{ color: "var(--au-dim)" }}>
                      Tap a team to see its squad.
                    </p>
                  )}
                </div>
              )}

              {tab === "players" && (
                <div className="mt-3">
                  <div className="flex flex-wrap items-center gap-2">
                    {FILTERS.map(([k, label]) => (
                      <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)} className={`min-h-[36px] rounded-full px-3 text-[13px] font-semibold ${filter === k ? "bg-white text-slate-900" : "bg-white/5 text-white/80"}`}>
                        {label}
                      </button>
                    ))}
                  </div>
                  <label className="mt-2 flex items-center gap-2 rounded-2xl border border-white/10 bg-white/5 px-3">
                    <Search className="h-4 w-4 shrink-0 text-white/50" aria-hidden />
                    <input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find a player" aria-label="Find a player" className="min-h-[44px] w-full bg-transparent text-[15px] text-white placeholder:text-white/40 focus:outline-none" />
                  </label>
                  {players.length === 0 ? (
                    <p className="mt-4 text-center text-sm" style={{ color: "var(--au-dim)" }}>
                      {auction.players.length === 0 ? "No players on the list yet." : "No players match."}
                    </p>
                  ) : (
                    <ul className="mt-2 divide-y divide-white/5">
                      {players.slice(0, 200).map((p) => (
                        <li key={p.id}>
                          <PlayerRow auction={auction} player={p} />
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {tab === "results" && (
                <div className="auction-panel mt-3 p-4">
                  <RecentSales auction={auction} limit={40} />
                </div>
              )}
            </>
          )}
          {/* The last thing on the page, well clear of everything above it. */}
          <AuctionAd />
        </div>
      </Arena>
    </PlayerCards>
  );
}
