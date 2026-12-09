"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, History, MonitorPlay, Play, RotateCcw } from "lucide-react";
import { money, soldWords, totals } from "@/lib/auction/rules";
import type { Auction } from "@/lib/auction/types";
import { BidTicker, RecentSales } from "../Feed";
import { Results } from "../Results";
import { SoundButton } from "../SoundButton";
import { Stage, useStageSounds } from "../Stage";
import { TeamsRail } from "../TeamsRail";
import { useSound } from "../sound";
import { Arena, LiveDot, statusWord } from "../ui";
import { useMoment, type LiveAuction } from "../useAuction";
import { BidPad } from "./live/BidPad";
import { ClockControls, HammerRow, UndoButton } from "./live/Hammer";
import { HistorySheet } from "./live/HistorySheet";
import { StartConfirm } from "./StartConfirm";
import { NextUp } from "./live/NextUp";
import { startMissing, useControls, type Controls } from "./live/controls";
import { Btn } from "./live/parts";
import { SHORTCUTS, useShortcuts } from "./live/useShortcuts";
import type { DeskCtx } from "./types";

/**
 * The auctioneer's live controls, the desk's Live tab: start the auction,
 * bring a player up (from the list or by a random draw), record the bids
 * called in the room, run the clock, bring the hammer down, and take a
 * step back when a tap was wrong. On the dark stage, laid out for a
 * laptop at the auctioneer's table (the player and the clock on the left,
 * the controls in the middle, every purse on the right) and for a phone
 * (one column, the controls used most first).
 *
 * The server is the authority: everything shown is worked out from
 * desk.live.auction on each render, and every change is desk.run(op), so
 * the desk reads right when an owner's phone bids or the clock closes a
 * lot and brings the next one up by itself.
 */

/**
 * Between players the stage keeps one height, whether it is showing the
 * hammer's moment or waiting: the list under it (on a phone) must not jump
 * a few seconds after a sale, just as someone reaches for "Bring up".
 */
const BETWEEN_STAGE = "grid !min-h-[17rem] @min-[44rem]:!min-h-[18.5rem]";

export function LiveDesk({ desk }: { desk: DeskCtx }) {
  const { live } = desk;
  const { auction } = live;
  const sound = useSound();
  const moment = useMoment(live);
  useStageSounds(live, moment, sound.play);
  const c = useControls(desk);
  useShortcuts(c);
  const [history, setHistory] = useState(false);
  const { status } = auction;

  // When a player comes up or the hammer falls the desk changes whole: if its top is scrolled out of sight
  // (a phone, most of the time), bring it back, so what happened and what to do next are what is on screen.
  const top = useRef<HTMLDivElement>(null);
  const mode = status === "live" ? (auction.lot ? "lot" : "between") : status;
  const modeWas = useRef(mode);
  useEffect(() => {
    if (modeWas.current === mode) return;
    modeWas.current = mode;
    const el = top.current;
    if (el && el.getBoundingClientRect().top < 96) el.scrollIntoView({ block: "start" });
  }, [mode]);

  return (
    <>
      {/* Where the desk starts, under the site's header and the desk's own tabs. */}
      <div ref={top} aria-hidden className="scroll-mt-[6.75rem] md:scroll-mt-[8.5rem]" />
      <Arena className="p-3 sm:rounded-3xl">
        <StatusBar live={live} sound={sound} onHistory={() => setHistory(true)} />

        {status === "setup" && <Setup c={c} />}

        {status === "removed" && (
          <section className="auction-panel mt-3 px-4 py-10 text-center">
            <h2 className="text-2xl font-extrabold tracking-tight">This auction has been taken down</h2>
            <p className="mt-2 text-[14px]" style={{ color: "var(--au-dim)" }}>
              There is nothing left to run here.
            </p>
          </section>
        )}

        {status === "live" && (
          <div className="@container mt-3">
            <div className="grid grid-cols-1 items-start gap-3 @min-[44rem]:grid-cols-[minmax(0,5fr)_minmax(0,8fr)] @min-[66rem]:grid-cols-[18rem_minmax(0,1fr)_16.5rem]">
              <Running c={c} live={live} />
              <Side auction={auction} />
            </div>
            <p className="mt-3 hidden flex-wrap items-center gap-x-3 gap-y-1 px-1 text-[12px] lg:flex" style={{ color: "var(--au-dim)" }}>
              <span className="font-bold text-white/80">Keyboard shortcuts</span>
              {SHORTCUTS.map(([key, what]) => (
                <span key={key} className="inline-flex items-center gap-1.5">
                  <kbd className="rounded-md border border-white/20 bg-black/30 px-1.5 font-sans text-[11px] font-bold leading-[1.2rem] text-white/80">{key}</kbd>
                  {what}
                </span>
              ))}
            </p>
          </div>
        )}

        {status === "done" && <Done c={c} />}
        {status === "done" && (
          <div className="mt-3">
            <Results live={live} secret={desk.secret} />
          </div>
        )}
      </Arena>
      {history && createPortal(<HistorySheet auction={auction} onClose={() => setHistory(false)} />, document.body)}
    </>
  );
}

const COL = "contents @min-[44rem]:flex @min-[44rem]:min-w-0 @min-[44rem]:flex-col @min-[44rem]:gap-3";

/**
 * The desk while the auction runs. The stage is the same one whether or
 * not a player is on the block (so the hammer's moment plays as the lot
 * closes); around it, with a player up: the clock, the bids and the
 * hammer; with nobody up: the last result's undo and who comes next.
 */
function Running({ c, live }: { c: Controls; live: LiveAuction }) {
  const { auction, lot } = c;
  const hasBids = !!lot && auction.feed.some((f) => f.k === "bid" && f.lot === lot.no);
  return (
    <>
      <div className={COL}>
        <div className="order-1 min-w-0">
          <Stage live={live} size="compact" className={lot ? "" : BETWEEN_STAGE} />
        </div>
        {lot ? (
          <div className="order-4 min-w-0">
            <ClockControls c={c} />
          </div>
        ) : (
          <div className="order-2 grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] gap-2 @min-[44rem]:grid-cols-1">
            <ClockControls c={c} />
            <UndoButton c={c} className="h-12" />
          </div>
        )}
        {hasBids && (
          <div className="order-5 min-w-0">
            <p className="auction-label mb-1.5 px-1">Bids on this player</p>
            <BidTicker auction={auction} limit={5} />
          </div>
        )}
      </div>
      <div className={`${COL} @container/col`}>
        {lot ? (
          <>
            <div className="order-2 min-w-0">
              <BidPad c={c} live={live} />
            </div>
            <div className="order-3 min-w-0">
              <HammerRow c={c} />
            </div>
          </>
        ) : (
          <div className="order-3 min-w-0">
            <NextUp c={c} live={live} />
          </div>
        )}
      </div>
    </>
  );
}

/** Every purse and squad, and the latest results. On a wide screen it scrolls by itself, so it never makes the desk taller. */
function Side({ auction }: { auction: Auction }) {
  return (
    <aside aria-label="Teams and results" className="relative order-6 min-w-0 @min-[44rem]:col-span-2 @min-[66rem]:col-span-1 @min-[66rem]:min-h-[26rem] @min-[66rem]:self-stretch">
      <div className="space-y-4 @min-[66rem]:absolute @min-[66rem]:inset-0 @min-[66rem]:overflow-y-auto @min-[66rem]:pr-1">
        <section>
          <h3 className="auction-label mb-1.5 px-1">Purses and squads</h3>
          <TeamsRail auction={auction} layout="list" />
        </section>
        <section className="auction-panel p-3">
          <h3 className="auction-label mb-2">Latest results</h3>
          <RecentSales auction={auction} limit={8} />
        </section>
      </div>
    </aside>
  );
}

function StatusBar({ live, sound, onHistory }: { live: LiveAuction; sound: { on: boolean; toggle: () => void }; onHistory: () => void }) {
  const { auction } = live;
  const all = totals(auction);
  const quiet = "inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 text-[13px] font-semibold text-white/90 hover:bg-white/10";
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <div className="flex min-w-[min(100%,18rem)] flex-1 flex-wrap items-center gap-x-3 gap-y-1 px-1 text-[13px]" style={{ color: "var(--au-dim)" }}>
        {auction.status === "live" && <LiveDot joined={live.joined} stale={live.stale} />}
        <span className="text-[15px] font-extrabold text-white" role="status">
          {statusWord(auction)}
        </span>
        <span className="auction-num whitespace-nowrap">
          {all.pre > 0 && (
            <>
              <b className="font-bold text-white/90">{all.pre}</b> pre-selected ·{" "}
            </>
          )}
          <b className="font-bold text-white/90">{all.sold}</b> sold · <b className="font-bold text-white/90">{all.unsold}</b> unsold · <b className="font-bold text-white/90">{all.upcoming}</b> to come
        </span>
        <span className="whitespace-nowrap rounded-full border border-white/15 px-2 py-0.5 text-[12px] font-semibold text-white/80">{auction.settings.mode === "online" ? "Owners bid from phones" : "Bids at the desk"}</span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <SoundButton on={sound.on} toggle={sound.toggle} />
        <button type="button" onClick={onHistory} className={quiet}>
          <History className="h-4 w-4" aria-hidden />
          History
        </button>
        <a href={`/auction/${auction.code}/screen`} target="_blank" rel="noopener" aria-label="Open the big screen in a new tab" className={quiet}>
          <MonitorPlay className="h-4 w-4" aria-hidden />
          <span className="sm:hidden">Big screen</span>
          <span className="hidden sm:inline">Open the big screen</span>
        </a>
      </div>
    </div>
  );
}

/** A link to another of the desk's tabs (the desk opens "?tab=<name>" links in place). */
const TAB_LINK = "inline-flex min-h-[44px] items-center font-bold text-white underline decoration-white/40 underline-offset-4 sm:min-h-0";

/** Not started yet: what is ready, what is missing, and the button that starts it. */
function Setup({ c }: { c: Controls }) {
  const { auction } = c;
  const missing = startMissing(auction);
  const teams = auction.teams.length;
  const players = auction.players.filter((p) => p.status === "upcoming").length;
  // Start asks first (lib/auction/startConfirm.ts). With something missing the tap says what, as before, and nothing is asked.
  const [asking, setAsking] = useState(false);
  return (
    <section className="auction-panel mt-3 flex flex-col items-center px-4 py-8 text-center sm:py-10">
      <p className="auction-label">Before the first player</p>
      <h2 className="auction-gold mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">The auction has not started yet</h2>
      <p className="mt-3 text-[15px] text-white/85">
        {teams} {teams === 1 ? "team" : "teams"} and {players} {players === 1 ? "player" : "players"} are on the list.
      </p>
      {missing && (
        <p className="mt-2 inline-flex items-center gap-2 rounded-full border border-amber-300/40 bg-amber-300/10 px-3 py-1.5 text-[13px] font-semibold text-amber-100">
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />
          {missing}
        </p>
      )}
      <Btn off={c.wait} onClick={missing ? c.start : () => setAsking(true)} aria-haspopup={missing ? undefined : "dialog"} className="auction-gold-fill mt-6 inline-flex h-16 items-center gap-2.5 rounded-full px-9 text-[19px] font-black tracking-tight hover:brightness-105 active:scale-[0.99]">
        <Play className="h-5 w-5" aria-hidden />
        Start the auction
      </Btn>
      <p className="mt-5 max-w-md text-[13px] leading-relaxed" style={{ color: "var(--au-dim)" }}>
        Players are added and changed on{" "}
        <a href="?tab=players" className={TAB_LINK}>
          Players
        </a>
        , teams and their purses on{" "}
        <a href="?tab=teams" className={TAB_LINK}>
          Teams
        </a>
        . Once it starts, you bring players up one at a time from here.
      </p>
      {asking && (
        <StartConfirm
          teams={teams}
          players={players}
          busy={c.wait}
          onStart={() => {
            setAsking(false);
            c.start();
          }}
          onClose={() => setAsking(false)}
        />
      )}
    </section>
  );
}

/** Finished: say so, and offer the way back in. The results follow below. */
function Done({ c }: { c: Controls }) {
  const { auction, unit } = c;
  const all = totals(auction);
  return (
    <section className="auction-panel mt-3 flex flex-wrap items-center gap-x-4 gap-y-3 p-4">
      <div className="min-w-0 flex-1">
        <p className="auction-label">That&apos;s a wrap</p>
        <h2 className="mt-1 text-2xl font-extrabold tracking-tight">The auction is finished</h2>
        <p className="auction-num mt-1 text-[13px]" style={{ color: "var(--au-dim)" }}>
          {soldWords(all)} · {money(all.spent, unit)} spent{all.unsold ? ` · ${all.unsold} unsold` : ""}
          {all.upcoming ? ` · ${all.upcoming} never came up` : ""}
        </p>
      </div>
      <Btn off={c.wait} onClick={c.again} className="inline-flex min-h-[48px] items-center gap-2 rounded-full border border-white/25 bg-white/10 px-5 text-[15px] font-extrabold text-white hover:bg-white/15">
        <RotateCcw className="h-4 w-4" aria-hidden />
        Open it again
      </Btn>
    </section>
  );
}
