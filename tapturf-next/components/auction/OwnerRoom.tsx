"use client";

import { useEffect } from "react";
import { Link2Off, Ticket, WifiOff } from "lucide-react";
import type { Auction, Team } from "@/lib/auction/types";
import { errorText } from "./api";
import { PlayerCards } from "./PlayerCard";
import { SoundButton } from "./SoundButton";
import { Stage, useStageSounds } from "./Stage";
import { useSound } from "./sound";
import { Arena, AuctionDay, teamOf } from "./ui";
import { useAuction, useMoment, type LiveAuction } from "./useAuction";
import { LotBids, MySquad, Teams, ToCome } from "./owner/Below";
import { BidBar } from "./owner/BidBar";
import { Gate } from "./owner/Gate";
import { MyTeam } from "./owner/MyTeam";
import { useBidding } from "./owner/useBidding";
import { useOwnerLink } from "./owner/useOwnerLink";
import { EventLogo } from "@/components/logo/EventLogo";

/**
 * A team owner's phone: the page their own link opens
 * (/auction/<code>/bid#t=<token>), to follow the auction and bid for
 * their team. Held in one hand in a noisy hall: their team and its three
 * numbers stay at the top, the player on the block is in the middle, and
 * the bid bar is under the thumb. The server decides every bid; this page
 * only sends a tap and shows what came back. With bids taken in the room
 * (settings.mode "room") it is the same page without the buttons.
 */
export function OwnerRoom({ initial, serverNow }: { initial: Auction; serverNow: number }) {
  const code = initial.code;
  const { link, lost, recheck } = useOwnerLink(code);
  if (link.state === "ok") return <Room key={link.team} initial={initial} serverNow={serverNow} token={link.token} teamId={link.team} lost={lost} recheck={recheck} />;
  if (link.state === "none") {
    return (
      <Gate code={code} name={initial.name} icon={<Ticket className="h-6 w-6" aria-hidden />} title="This page is for team owners">
        Open the bidding link the organiser sent you.
      </Gate>
    );
  }
  if (link.state === "forbidden") {
    return (
      <Gate code={code} name={initial.name} icon={<Link2Off className="h-6 w-6" aria-hidden />} title="This bidding link doesn't work any more">
        Ask the organiser for a new one.
      </Gate>
    );
  }
  if (link.state === "gone") {
    return (
      <Gate code={code} name={initial.name} icon={<Link2Off className="h-6 w-6" aria-hidden />} title="This auction has been taken down" watch={false}>
        Its organiser removed it, so there is nothing to bid on here any more.
      </Gate>
    );
  }
  if (link.state === "unavailable") {
    return (
      <Gate code={code} name={initial.name} icon={<WifiOff className="h-6 w-6" aria-hidden />} title="Couldn't reach TapTurf" watch={false}>
        Check your connection. This page keeps trying by itself, so there is no need to reload.
      </Gate>
    );
  }
  return <Gate code={code} name={initial.name} title="Checking your bidding link..." quiet />;
}

function Room({ initial, serverNow, token, teamId, lost, recheck }: { initial: Auction; serverNow: number; token: string; teamId: number; lost: () => void; recheck: () => void }) {
  const live = useAuction(initial, serverNow);
  const { auction, refresh } = live;
  const sound = useSound();
  const moment = useMoment(live);
  useStageSounds(live, moment, sound.play);
  const me = teamOf(auction, teamId);
  const removed = auction.status === "removed";

  // The link is for a team this view doesn't have (the page's copy is a moment old, or the team was taken out): read again, and ask about the link again.
  useEffect(() => {
    if (me || removed) return;
    const t = setInterval(() => {
      refresh();
      recheck();
    }, 3_000);
    return () => clearInterval(t);
  }, [me, removed, refresh, recheck]);

  if (removed) {
    return (
      <Gate code={auction.code} name={auction.name} icon={<Link2Off className="h-6 w-6" aria-hidden />} title="This auction has been taken down" watch={false}>
        {errorText("gone")}
      </Gate>
    );
  }
  if (!me) return <Gate code={auction.code} name={auction.name} title="Finding your team..." quiet />;
  return <RoomBody live={live} me={me} token={token} lost={lost} sound={sound} />;
}

function RoomBody({ live, me, token, lost, sound }: { live: LiveAuction; me: Team; token: string; lost: () => void; sound: { on: boolean; toggle: () => void } }) {
  const { auction } = live;
  const bidding = useBidding(live, token, me, lost);
  // The moment this team buys a player, held a little longer than the stage's own.
  const result = useMoment(live, 8_000);
  const won = result && result.k === "sold" && result.team === me.id ? result : null;
  const wonId = won?.id ?? 0;
  useEffect(() => {
    if (!wonId) return;
    try {
      navigator.vibrate?.([80, 60, 80, 60, 200]);
    } catch {
      /* no vibration here */
    }
  }, [wonId]);
  const isLive = auction.status === "live";

  return (
    <PlayerCards auction={auction}>
      <Arena className={`-mb-px min-h-[calc(100dvh-3.5rem)] ${isLive ? "pb-40" : "pb-28"} md:min-h-[calc(100dvh-4rem)] lg:pb-14`}>
        <div className="mx-auto w-full max-w-3xl px-3 pt-3 sm:px-5 sm:pt-5 lg:grid lg:max-w-6xl lg:grid-cols-[minmax(0,1fr)_23rem] lg:items-start lg:gap-x-6">
          <header className="mb-2.5 flex items-center gap-3 lg:col-start-1 lg:row-start-1">
            <EventLogo kind="auction" code={auction.code} v={auction.logo} name={auction.name} size={44} />
            <div className="min-w-0 flex-1">
              <p className="auction-label">
                <span className="auction-gold">TapTurf</span> player auction
              </p>
              <h1 className="mt-0.5 line-clamp-2 break-words text-[19px] font-extrabold leading-tight tracking-tight sm:text-2xl">{auction.name}</h1>
              <AuctionDay auction={auction} start={live.startNow} clock={live.serverNow} className="mt-1 text-[13px] font-semibold text-white/90 sm:text-[14px]" />
            </div>
            <SoundButton on={sound.on} toggle={sound.toggle} className="shrink-0" />
          </header>

          {/* On a phone these two are pinned (the team at the top, the bid bar at the bottom); on a wide screen they are the side column, which stays in view. */}
          <div className="contents lg:sticky lg:top-20 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:flex lg:flex-col lg:gap-3">
            <div className="sticky top-[3.75rem] z-20 mb-3 md:top-[4.5rem] lg:static lg:mb-0 [@media(max-height:599px)]:static">
              <MyTeam live={live} me={me} won={won} />
            </div>
            <BidBar live={live} me={me} bidding={bidding} won={won} className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-30 md:bottom-0 lg:relative lg:inset-auto lg:z-auto lg:rounded-2xl lg:border" />
          </div>

          <div className="min-w-0 lg:col-start-1 lg:row-start-2">
            <Stage live={live} size="page" />
            <LotBids auction={auction} />
            <MySquad auction={auction} me={me} />
            <Teams auction={auction} me={me} />
            <ToCome auction={auction} />
          </div>
        </div>
      </Arena>
    </PlayerCards>
  );
}
