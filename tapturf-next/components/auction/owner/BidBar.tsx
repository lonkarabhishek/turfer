"use client";

import { useEffect, type ReactNode } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, ChevronRight, CircleAlert, Clock3, Flag, Gavel, Hand, Hourglass, Loader2, Pause, Trophy, Users, WifiOff } from "lucide-react";
import { bidCheck, bidChoices, money, teamMoney, totals } from "@/lib/auction/rules";
import type { Last, Team } from "@/lib/auction/types";
import { Amount, TeamMark, playerOf, teamOf } from "../ui";
import { useClock, type LiveAuction } from "../useAuction";
import type { Bidding, Flash } from "./useBidding";

/**
 * The bid bar: the one place an owner taps. Pinned over the site's bottom
 * bar on a phone (a card in the side column on a wide screen), on a solid
 * panel, and the same height whatever it says while the auction is live,
 * so nothing moves under a thumb when a bid lands. One gold button for
 * the next valid bid, two smaller ones for the two after it; when this
 * team can't bid it says why instead (the same sums the server decides by,
 * lib/auction/rules.ts bidCheck).
 */

const FLASH_TONE: Record<Flash["tone"], { bg: string; line: string; ink: string }> = {
  good: { bg: "rgba(16,185,129,0.16)", line: "rgba(52,211,153,0.55)", ink: "#a7f3d0" },
  warn: { bg: "rgba(245,158,11,0.16)", line: "rgba(251,191,36,0.55)", ink: "#fde68a" },
  bad: { bg: "rgba(244,63,94,0.16)", line: "rgba(251,113,133,0.6)", ink: "#fecdd3" },
};

type Note = { tone?: "plain" | "good" | "gold"; icon: ReactNode; title: string; sub?: ReactNode; href?: string; oneLine?: boolean };

function NotePanel({ note }: { note: Note }) {
  const tone = note.tone ?? "plain";
  const style =
    tone === "good"
      ? { background: "rgba(16,185,129,0.14)", borderColor: "rgba(52,211,153,0.5)", color: "#ecfdf5" }
      : tone === "gold"
        ? undefined
        : { background: "rgba(255,255,255,0.05)", borderColor: "rgba(255,255,255,0.12)", color: "#f8fafc" };
  const inner = (
    <>
      <span className={`shrink-0 ${tone === "good" ? "text-emerald-300" : tone === "gold" ? "" : "text-white/70"}`}>{note.icon}</span>
      <span className="min-w-0 flex-1">
        <span className={`block text-[15px] font-extrabold leading-tight min-[360px]:text-[16px] sm:text-[17px] ${note.oneLine ? "truncate" : ""}`}>{note.title}</span>
        {note.sub && <span className={`mt-0.5 block truncate text-[13px] leading-tight ${tone === "gold" ? "font-bold" : tone === "good" ? "text-emerald-100/80" : "text-white/65"}`}>{note.sub}</span>}
      </span>
      {note.href && <ChevronRight className="h-5 w-5 shrink-0" aria-hidden />}
    </>
  );
  const cls = `flex h-14 w-full items-center gap-3 overflow-hidden rounded-2xl border px-3.5 text-left ${tone === "gold" ? "auction-gold-fill auction-rise border-transparent" : ""}`;
  return note.href ? (
    <Link href={note.href} prefetch={false} className={`${cls} active:scale-[0.99]`} style={style}>
      {inner}
    </Link>
  ) : (
    <div className={cls} style={style}>
      {inner}
    </div>
  );
}

export function BidBar({ live, me, bidding, won, className = "" }: { live: LiveAuction; me: Team; bidding: Bidding; won: Last | null; className?: string }) {
  const { auction } = live;
  const { lot, settings, status } = auction;
  const { sending, flash, send } = bidding;
  const clock = useClock(live);
  const unit = settings.unit;
  const isLive = status === "live";
  const player = lot ? playerOf(auction, lot.player) : null;
  const leader = lot ? teamOf(auction, lot.team) : null;
  const mine = !!lot && lot.team === me.id;
  const m = teamMoney(me, auction.players, settings);
  const now = live.serverNow();
  const choices = lot && player ? bidChoices(auction, lot) : [];
  const why = lot && player ? bidCheck(auction, me, choices[0], now) : null;
  const room = settings.mode === "room";

  // The site's Ask button floats where this bar is on a phone: it sits above the bar while this page is open.
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--ask-lift", isLive ? "7.5rem" : "4.25rem");
    return () => {
      root.style.removeProperty("--ask-lift");
    };
  }, [isLive]);

  // What the bar says when there is no button to offer.
  let note: Note | null = null;
  let canBid = false;
  let over = false;
  if (status === "setup") {
    note = { icon: <Clock3 className="h-6 w-6" aria-hidden />, title: "The auction hasn't started yet", sub: room ? "Bids will be taken in the room. Follow along here." : "Stay on this page: your bid button shows here." };
  } else if (status === "done") {
    note = { icon: <Flag className="h-6 w-6" aria-hidden />, title: "The auction is over", sub: "See the results", href: `/auction/${auction.code}` };
  } else if (status === "removed") {
    note = { icon: <CircleAlert className="h-6 w-6" aria-hidden />, title: "This auction has been taken down" };
  } else if (!lot || !player) {
    const wonPlayer = won ? playerOf(auction, won.player) : null;
    const upcoming = totals(auction).upcoming;
    if (won && wonPlayer) note = { tone: "gold", icon: <Trophy className="h-6 w-6" aria-hidden />, title: `You got ${wonPlayer.name}`, sub: `for ${money(won.amount, unit)}`, oneLine: true };
    else if (auction.paused) note = { icon: <Pause className="h-6 w-6" aria-hidden />, title: "Paused", sub: "Back in a moment." };
    else note = { icon: <Hourglass className="h-6 w-6" aria-hidden />, title: "Waiting for the next player", sub: clock.until !== null ? `Next player in ${Math.ceil(clock.until / 1000)}` : `${upcoming} ${upcoming === 1 ? "player" : "players"} still to come` };
  } else if (why === "paused") {
    note = { icon: <Pause className="h-6 w-6" aria-hidden />, title: "Paused", sub: "Bidding opens again in a moment." };
  } else if (why === "leader") {
    note = { tone: "good", icon: <CheckCircle2 className="h-7 w-7" aria-hidden />, title: "You have the highest bid", sub: <Amount value={lot.bid} unit={unit} className="text-[15px] font-extrabold text-white" /> };
  } else if (why === "closed" || why === "bad" || why === "low") {
    note = { icon: <Gavel className="h-6 w-6" aria-hidden />, title: "Bidding on this player has closed" };
  } else if (why === "squad") {
    note = { icon: <Users className="h-6 w-6" aria-hidden />, title: "Your squad is full", sub: `${m.squad} of ${settings.maxSquad} players` };
  } else if (room) {
    // Bids are called in the room and the desk records them: this page follows along.
    if (why === "purse") note = { icon: <AlertTriangle className="h-6 w-6" aria-hidden />, title: "Next bid is over your limit", sub: `Your limit is ${money(m.maxBid, unit)}` };
    else note = { icon: <Hand className="h-6 w-6" aria-hidden />, title: "Raise your paddle", sub: "The desk is taking bids." };
  } else if (why === "purse") {
    over = true;
  } else {
    canBid = true;
  }
  // The two raises this team could really make (each is checked on its own; one over the limit is not offered).
  const raises = canBid && lot ? choices.slice(1).filter((a) => bidCheck(auction, me, a, now) === "ok") : [];
  const busy = sending !== null;
  const tone = flash ? FLASH_TONE[flash.tone] : null;
  const last = auction.last;
  const lastPlayer = last ? playerOf(auction, last.player) : null;
  const lastTeam = last ? teamOf(auction, last.team) : null;
  const frac = isLive && lot && clock.left !== null && clock.total > 0 ? Math.max(0, Math.min(1, clock.left / clock.total)) : null;
  const secs = clock.left !== null ? Math.ceil(clock.left / 1000) : null;

  return (
    <section aria-label="Bidding" data-bottom-bar="" className={`border-t shadow-[0_-14px_30px_-12px_rgba(0,0,0,0.85)] lg:shadow-none ${className}`} style={{ background: "#0a0e1a", borderColor: "rgba(255,255,255,0.14)" }}>
      {/* The lot's clock, as a line along the top edge. */}
      <div className="absolute inset-x-0 top-0 h-[3px] overflow-hidden lg:rounded-t-2xl" aria-hidden>
        {frac !== null && <div className="h-full origin-left" style={{ width: "100%", transform: `scaleX(${frac})`, background: auction.paused ? "#94a3b8" : secs !== null && secs <= 5 ? "#f43f5e" : secs !== null && secs <= 10 ? "#fb923c" : "#f5c451", transition: "transform 120ms linear" }} />}
      </div>
      {live.stale && (
        <p className="absolute left-1/2 top-0 z-10 inline-flex -translate-x-1/2 -translate-y-1/2 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-[12px] font-bold" style={{ background: "#3b2506", borderColor: "rgba(251,146,60,0.7)", color: "#fed7aa" }} role="status">
          <WifiOff className="h-3.5 w-3.5" aria-hidden />
          Reconnecting...
        </p>
      )}
      {/* Two rows; side by side on a screen too short for both (a phone on its side). */}
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-2 px-3 pb-2.5 pt-3 sm:px-5 md:max-lg:pr-40 lg:px-3 max-lg:[@media(max-height:480px)]:flex-row max-lg:[@media(max-height:480px)]:items-center max-lg:[@media(max-height:480px)]:gap-3 max-lg:[@media(max-height:480px)]:pb-2 max-lg:[@media(max-height:480px)]:pt-2.5">
        {isLive && (
          <div className="flex h-11 min-w-0 items-center gap-2 max-lg:[@media(max-height:480px)]:flex-1">
            <div className="min-w-0 flex-1" role="status" aria-live="polite">
              {flash && tone ? (
                <p key={flash.id} className={`auction-pop flex h-11 items-center gap-2 rounded-xl border px-2.5 font-extrabold leading-[1.15] ${flash.text.length > 26 ? "text-[13px]" : flash.text.length > 18 ? "text-[14px]" : "text-[15px]"}`} style={{ background: tone.bg, borderColor: tone.line, color: tone.ink }}>
                  {flash.tone === "good" ? <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden /> : <AlertTriangle className="hidden h-5 w-5 shrink-0 min-[360px]:block" aria-hidden />}
                  <span className="line-clamp-2 min-w-0">{flash.text}</span>
                </p>
              ) : over ? (
                <p className="flex h-11 items-center gap-2 rounded-xl border px-3 text-[13.5px] font-bold leading-tight" style={{ background: FLASH_TONE.warn.bg, borderColor: FLASH_TONE.warn.line, color: FLASH_TONE.warn.ink }} id="bid-over">
                  <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden />
                  <span>
                    That&apos;s over what you can bid: your limit is <span className="whitespace-nowrap text-white">{money(m.maxBid, unit)}</span>
                  </span>
                </p>
              ) : lot && player ? (
                <>
                  <p className="auction-label truncate !text-[10.5px] !tracking-[0.12em]">{player.name}</p>
                  <p className="mt-0.5 flex items-center gap-1.5 text-[15px] font-bold leading-tight">
                    {lot.bid === null ? (
                      <>
                        <Amount value={player.base} unit={unit} className="shrink-0" />
                        <span className="truncate font-semibold text-white/70">base price</span>
                      </>
                    ) : (
                      <>
                        <Amount value={lot.bid} unit={unit} className="shrink-0" />
                        {mine ? (
                          <span className="truncate font-extrabold text-emerald-300">You lead</span>
                        ) : leader ? (
                          <>
                            <TeamMark code={auction.code} team={leader} size={18} className="!text-[8px]" />
                            <span className="truncate font-semibold text-white/75">{leader.name}</span>
                          </>
                        ) : null}
                      </>
                    )}
                  </p>
                </>
              ) : (
                <>
                  <p className="auction-label truncate !text-[10.5px] !tracking-[0.12em]">{last && lastPlayer ? `Last: ${lastPlayer.name}` : "On the block"}</p>
                  <p className="mt-0.5 flex items-baseline gap-1.5 text-[15px] font-semibold leading-tight text-white/80">
                    {last && lastPlayer ? (
                      last.k === "sold" && lastTeam ? (
                        <>
                          <span className="truncate">
                            Sold to <span className={lastTeam.id === me.id ? "font-extrabold text-emerald-300" : "font-bold text-white"}>{lastTeam.id === me.id ? "you" : lastTeam.name}</span>
                          </span>
                          <span className="shrink-0">
                            for <Amount value={last.amount} unit={unit} className="font-bold text-white" />
                          </span>
                        </>
                      ) : (
                        "Went unsold"
                      )
                    ) : (
                      "Nobody yet"
                    )}
                  </p>
                </>
              )}
            </div>
            {raises.length > 0 && (
              <div className="flex shrink-0 gap-1.5" role="group" aria-label="Bid more">
                {raises.map((a) => (
                  <button key={a} type="button" disabled={busy} onClick={() => send(a)} aria-label={`Bid ${money(a, unit)}`} className="flex h-11 min-w-[4.6rem] flex-col items-center justify-center rounded-xl border px-2 leading-none transition-transform active:scale-[0.96] disabled:opacity-50" style={{ borderColor: "rgba(245,196,81,0.6)", background: "rgba(245,196,81,0.1)", color: "#ffe08a" }}>
                    <span className="text-[9.5px] font-bold uppercase tracking-[0.14em] opacity-80">{sending === a ? "Sending" : "Bid"}</span>
                    <span className="auction-num mt-1 text-[14px] font-extrabold">{money(a, unit)}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {note ? (
          <div role="status" aria-live="polite" className="min-w-0 max-lg:[@media(max-height:480px)]:flex-1">
            <NotePanel note={note} />
          </div>
        ) : (
          <button
            type="button"
            disabled={over || busy}
            aria-describedby={over ? "bid-over" : undefined}
            onClick={() => send(choices[0])}
            className={`flex h-14 w-full min-w-0 items-center justify-center gap-2.5 rounded-2xl text-[22px] font-black leading-none tracking-tight transition-transform max-lg:[@media(max-height:480px)]:flex-1 ${over ? "cursor-not-allowed border border-white/15 bg-white/10 text-white/45" : "auction-gold-fill shadow-[0_6px_22px_-6px_rgba(245,196,81,0.65)] active:scale-[0.98]"} ${busy ? "opacity-80" : ""}`}
          >
            {busy ? (
              <>
                <Loader2 className="h-6 w-6 animate-spin motion-reduce:animate-none" aria-hidden />
                <span className="text-[19px]">Sending your bid...</span>
              </>
            ) : (
              <>
                {!over && <Gavel className="h-6 w-6" aria-hidden />}
                <span key={choices[0]} className={over ? "" : "auction-pop"}>
                  Bid <span className="auction-num">{money(choices[0], unit)}</span>
                </span>
              </>
            )}
          </button>
        )}
      </div>
    </section>
  );
}
