"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { Maximize, Minimize, X } from "lucide-react";
import { shortLink } from "@/lib/qr/qr";
import { money, totals } from "@/lib/auction/rules";
import type { Auction } from "@/lib/auction/types";
import { RecentSales } from "./Feed";
import { QrCode } from "./Lists";
import { SoundButton } from "./SoundButton";
import { Stage, useStageSounds } from "./Stage";
import { TeamsRail } from "./TeamsRail";
import { useSound } from "./sound";
import { Arena, AuctionDay, LiveDot, statusWord } from "./ui";
import { useAuction, useMoment } from "./useAuction";
import { EventLogo } from "@/components/logo/EventLogo";

/**
 * The big screen: what the hall watches on a projector or a TV. It takes
 * the whole window (the site's own header and bottom bar are under it),
 * scales with the wall, keeps the display awake, and needs nobody to
 * touch it once it is up: the player on the block, the highest bid and
 * who leads, the clock, every team's purse and squad, the latest results,
 * and the hammer's moment with its sound.
 */

const subscribeFull = (fn: () => void) => {
  document.addEventListener("fullscreenchange", fn);
  return () => document.removeEventListener("fullscreenchange", fn);
};

/** The address people type or scan to follow on their phones; empty until the page is in a browser. */
const subscribeNone = () => () => {};
function useOrigin(): string {
  return useSyncExternalStore(
    subscribeNone,
    () => window.location.origin,
    () => "",
  );
}

export function Screen({ initial, serverNow }: { initial: Auction; serverNow: number }) {
  const live = useAuction(initial, serverNow);
  const { auction } = live;
  const sound = useSound();
  const moment = useMoment(live);
  useStageSounds(live, moment, sound.play);
  const origin = useOrigin();
  const full = useSyncExternalStore(
    subscribeFull,
    () => document.fullscreenElement !== null,
    () => false,
  );
  const [quiet, setQuiet] = useState(false);

  const toggleFull = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    else void document.documentElement.requestFullscreen?.().catch(() => {});
  }, []);

  // The display stays awake while the screen is up (asked again whenever the tab comes back).
  useEffect(() => {
    type Lock = { release: () => Promise<void> };
    let lock: Lock | null = null;
    let off = false;
    const ask = async () => {
      try {
        const wl = (navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<Lock> } }).wakeLock;
        if (!wl || document.visibilityState !== "visible") return;
        const got = await wl.request("screen");
        if (off) void got.release();
        else lock = got;
      } catch {
        /* not allowed or not there: the screen may dim */
      }
    };
    void ask();
    document.addEventListener("visibilitychange", ask);
    return () => {
      off = true;
      document.removeEventListener("visibilitychange", ask);
      void lock?.release().catch(() => {});
    };
  }, []);

  // The controls step back when nobody has moved the pointer for a while.
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const wake = () => {
      setQuiet(false);
      clearTimeout(t);
      t = setTimeout(() => setQuiet(true), 4000);
    };
    t = setTimeout(() => setQuiet(true), 6000);
    window.addEventListener("pointermove", wake);
    window.addEventListener("keydown", wake);
    return () => {
      clearTimeout(t);
      window.removeEventListener("pointermove", wake);
      window.removeEventListener("keydown", wake);
    };
  }, []);

  const all = totals(auction);
  const unit = auction.settings.unit;
  const follow = origin ? `${origin}/auction/${auction.code}` : "";
  // Drawn on the body itself, over everything the site puts on a page (its header sits above a page's own layers).
  if (!origin) return <div className="min-h-[100dvh] bg-[#05070f]" aria-busy="true" />;
  return createPortal(
    <Arena beams className="fixed inset-0 z-[9999] flex flex-col overflow-hidden" style={{ padding: "clamp(0.6rem, 1.4vw, 1.75rem)", gap: "clamp(0.5rem, 1.1vw, 1.25rem)" }}>
      <header className="relative flex shrink-0 items-center gap-[clamp(0.6rem,1.4vw,1.5rem)]">
        <EventLogo kind="auction" code={auction.code} v={auction.logo} name={auction.name} size={96} sizeClass="h-[clamp(2.75rem,5.5vw,6rem)] w-[clamp(2.75rem,5.5vw,6rem)]" />
        <div className="min-w-0 flex-1">
          <p className="auction-label text-[clamp(0.6rem,0.85vw,0.95rem)]">
            <span className="auction-gold">TapTurf</span> player auction{auction.tournament ? ` · ${auction.tournament.name}` : ""}
          </p>
          <h1 className="truncate text-[clamp(1.2rem,2.6vw,3rem)] font-extrabold leading-tight tracking-tight">{auction.name}</h1>
          {/* Only before it starts: once the room is open the stage says what is going on. */}
          <AuctionDay auction={auction} start={serverNow} clock={live.serverNow} className="mt-[0.15em] text-[clamp(0.85rem,1.5vw,1.75rem)] font-bold text-white/90" />
        </div>
        <div className="flex shrink-0 items-center gap-[clamp(0.5rem,1vw,1.25rem)]">
          <div className="text-right">
            <LiveDot joined={live.joined} stale={live.stale} live={auction.status === "live"} className="!text-[clamp(0.6rem,0.85vw,0.95rem)]" />
            <p className="text-[clamp(0.8rem,1.3vw,1.5rem)] font-bold leading-tight">{statusWord(auction)}</p>
          </div>
          <div className={`flex items-center gap-2 transition-opacity duration-500 ${quiet ? "pointer-events-none opacity-0" : "opacity-100"}`}>
            <SoundButton on={sound.on} toggle={sound.toggle} />
            <button type="button" onClick={toggleFull} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 text-[13px] font-semibold text-white/90 hover:bg-white/10">
              {full ? <Minimize className="h-4 w-4" aria-hidden /> : <Maximize className="h-4 w-4" aria-hidden />}
              {full ? "Exit full screen" : "Full screen"}
            </button>
            <Link href={`/auction/${auction.code}`} aria-label="Close the big screen" className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white/90 hover:bg-white/10">
              <X className="h-4 w-4" aria-hidden />
            </Link>
          </div>
        </div>
      </header>

      <div className="relative grid min-h-0 flex-1 grid-cols-1 gap-[clamp(0.5rem,1.1vw,1.25rem)] lg:grid-cols-[minmax(0,1fr)_clamp(15rem,24vw,30rem)]">
        <Stage live={live} size="screen" className="min-h-0" />
        <aside className="auction-panel hidden min-h-0 flex-col overflow-hidden p-[clamp(0.7rem,1.2vw,1.5rem)] lg:flex">
          <p className="auction-label text-[clamp(0.6rem,0.85vw,0.95rem)]">Latest results</p>
          <RecentSales auction={auction} limit={6} big className="mt-[clamp(0.5rem,1vw,1rem)] min-h-0 flex-1 overflow-hidden" />
          <dl className="mt-[clamp(0.5rem,1vw,1rem)] grid grid-cols-3 gap-2 border-t border-white/10 pt-[clamp(0.5rem,1vw,1rem)] text-center">
            {[
              ["Sold", all.sold],
              ["Unsold", all.unsold],
              ["To come", all.upcoming],
            ].map(([k, v]) => (
              <div key={k}>
                <dd className="auction-num text-[clamp(1.1rem,2vw,2.4rem)] font-extrabold leading-none">{v}</dd>
                <dt className="auction-label mt-1 text-[clamp(0.55rem,0.75vw,0.85rem)]">{k}</dt>
              </div>
            ))}
          </dl>
          <p className="mt-[clamp(0.4rem,0.8vw,0.9rem)] text-center text-[clamp(0.7rem,1vw,1.1rem)]" style={{ color: "var(--au-dim)" }}>
            {all.pre > 0 && (
              <>
                <span className="auction-num font-bold text-amber-200">{all.pre}</span> pre-selected ·{" "}
              </>
            )}
            Spent so far <span className="auction-num font-bold text-white">{money(all.spent, unit)}</span>
          </p>
          {follow && (
            <div className="mt-[clamp(0.5rem,1vw,1rem)] flex items-center gap-3 border-t border-white/10 pt-[clamp(0.5rem,1vw,1rem)]">
              <QrCode url={follow} size="clamp(3.5rem, 6vw, 7rem)" />
              <p className="min-w-0 text-[clamp(0.65rem,0.9vw,1rem)]" style={{ color: "var(--au-dim)" }}>
                Follow on your phone
                <span className="block break-all font-semibold text-white">{shortLink(follow)}</span>
              </p>
            </div>
          )}
        </aside>
      </div>

      <TeamsRail auction={auction} layout="strip" className="relative shrink-0" />
    </Arena>,
    document.body,
  );
}
