"use client";

import { Gavel, Pause, Play, Undo2 } from "lucide-react";
import { money } from "@/lib/auction/rules";
import { teamOf } from "../../ui";
import { ARM_MS, ARM_READY_MS, type Controls } from "./controls";
import { Btn, Key } from "./parts";

/** The bar that empties while a two-step button waits for its second tap. */
function ArmBar({ ready }: { ready: boolean }) {
  return <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-1 origin-left bg-black/35 motion-reduce:hidden" style={{ transform: ready ? "scaleX(0)" : "scaleX(1)", transition: ready ? `transform ${ARM_MS - ARM_READY_MS}ms linear` : "none" }} />;
}

/**
 * The hammer. Sold needs a highest bid and Unsold needs none, and each
 * takes two taps: the first arms it and says exactly what the second will
 * do. Both keep their place and size whatever the lot is doing.
 */
export function HammerRow({ c }: { c: Controls }) {
  const { auction, lot, unit, player } = c;
  if (!lot) return null;
  const leader = teamOf(auction, lot.team);
  const canSell = c.soldKey !== null;
  const canPass = c.unsoldKey !== null;
  const soldArmed = c.armed(c.soldKey);
  const unsoldArmed = c.armed(c.unsoldKey);
  const what = leader ? `to ${leader.name} for ${money(lot.bid, unit)}` : "";
  const corner = "absolute right-1.5 top-1.5";
  return (
    <div className="grid grid-cols-2 gap-2 @min-[30rem]/col:grid-cols-[minmax(0,8.75rem)_minmax(0,6.5rem)_minmax(0,1fr)]">
      <Btn
        off={!canSell || c.wait}
        onClick={c.sold}
        onOffClick={c.sold}
        aria-label={soldArmed ? `Confirm: sold ${what}` : canSell ? `Sold ${what}` : "Sold: needs a highest bid"}
        className={`relative order-1 col-span-2 flex h-[68px] min-w-0 items-center justify-center gap-2.5 overflow-hidden rounded-2xl px-3 text-left @min-[30rem]/col:order-3 @min-[30rem]/col:col-span-1 ${soldArmed ? "bg-emerald-400 text-emerald-950 shadow-[0_0_0_4px_rgba(52,211,153,0.35)]" : canSell ? "auction-gold-fill hover:brightness-105 active:scale-[0.99]" : "border border-white/10 bg-white/[0.04] text-white/35"}`}
      >
        <Gavel className="h-6 w-6 shrink-0" aria-hidden />
        <span className="min-w-0">
          {soldArmed ? (
            <span className="line-clamp-3 block text-[14px] font-extrabold leading-[1.15]">Confirm: sold {what}</span>
          ) : (
            <>
              <span className="block text-[21px] font-black leading-none tracking-tight">Sold</span>
              <span className="mt-0.5 line-clamp-2 block text-[12px] font-bold leading-[1.15]">{canSell ? what : "Needs a highest bid"}</span>
            </>
          )}
        </span>
        <Key className={`${corner} ${canSell ? "!border-black/25 !bg-black/10 !text-black/70" : ""}`}>S</Key>
        {soldArmed && <ArmBar ready={c.armReady} />}
      </Btn>

      <Btn
        off={!canPass || c.wait}
        onClick={c.unsold}
        onOffClick={c.unsold}
        aria-label={unsoldArmed ? `Confirm: ${player?.name ?? "player"} unsold` : canPass ? "Unsold" : "Unsold: there is a bid on this player"}
        className={`relative order-2 flex h-[56px] min-w-0 items-center justify-center overflow-hidden rounded-2xl px-2 text-center @min-[30rem]/col:h-[68px] ${unsoldArmed ? "bg-rose-500 text-white shadow-[0_0_0_4px_rgba(244,63,94,0.35)]" : canPass ? "border border-white/30 bg-white/10 text-white hover:bg-white/15 active:scale-[0.99]" : "border border-white/10 bg-white/[0.04] text-white/35"}`}
      >
        <span className="min-w-0">
          <span className="block text-[16px] font-extrabold leading-tight">{unsoldArmed ? "Confirm" : "Unsold"}</span>
          <span className="block truncate text-[11.5px] font-semibold leading-tight opacity-85">{unsoldArmed ? "unsold: tap again" : canPass ? "No bids" : "Has a bid"}</span>
        </span>
        <Key className={`${corner} ${unsoldArmed ? "!border-white/40 !text-white" : ""}`}>U</Key>
        {unsoldArmed && <ArmBar ready={c.armReady} />}
      </Btn>

      <UndoButton c={c} className="order-3 h-[56px] @min-[30rem]/col:order-1 @min-[30rem]/col:h-[68px]" lines={3} />
    </div>
  );
}

/** One step back, and it says which: the last bid, the player off the block, or the last result. */
export function UndoButton({ c, className = "", lines = 2 }: { c: Controls; className?: string; lines?: 2 | 3 }) {
  const u = c.undoInfo;
  const armed = c.armed(u.key);
  return (
    <Btn
      off={!u.can || c.wait}
      onClick={c.undo}
      title={armed ? u.confirm : u.label}
      className={`relative flex min-w-0 items-center justify-center gap-2 overflow-hidden rounded-2xl px-2.5 text-left ${armed ? "bg-amber-400 text-amber-950 shadow-[0_0_0_4px_rgba(251,191,36,0.3)]" : u.can ? "border border-white/20 bg-white/[0.06] text-white hover:bg-white/10 active:scale-[0.99]" : "border border-white/10 bg-white/[0.03] text-white/35"} ${className}`}
    >
      <Undo2 className="h-4 w-4 shrink-0" aria-hidden />
      <span className={`${lines === 3 ? "line-clamp-3 text-[12.5px] leading-[1.15] lg:pr-4" : "line-clamp-2 text-[13px] leading-tight"} min-w-0 font-bold`}>{armed ? u.confirm : u.label}</span>
      <Key className={`${lines === 3 ? "absolute right-1.5 top-1.5" : ""} ${armed ? "!border-black/25 !bg-black/10 !text-black/70" : ""}`}>Z</Key>
      {armed && <ArmBar ready={c.armReady} />}
    </Btn>
  );
}

/** The clock: stop it, start it, give the room a little longer. */
export function ClockControls({ c }: { c: Controls }) {
  const { auction, lot } = c;
  const paused = auction.paused;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-2" role="group" aria-label="Clock">
      <Btn off={c.wait} onClick={c.pauseResume} className={`flex h-12 min-w-0 items-center justify-center gap-1.5 rounded-2xl px-2 text-[15px] font-extrabold ${paused ? "border border-[var(--au-gold)] bg-[rgba(245,196,81,0.12)] text-[#fde9b0] hover:bg-[rgba(245,196,81,0.2)]" : "border border-white/20 bg-white/[0.06] text-white hover:bg-white/10"}`}>
        {paused ? <Play className="h-4 w-4" aria-hidden /> : <Pause className="h-4 w-4" aria-hidden />}
        {paused ? "Resume" : "Pause"}
        <Key>Space</Key>
      </Btn>
      {lot && (
        <>
          <Btn off={c.wait} onClick={() => c.extend(10)} aria-label="Add 10 seconds to the clock" className="auction-num flex h-12 min-w-[3.75rem] items-center justify-center rounded-2xl border border-white/20 bg-white/[0.06] px-2 text-[15px] font-extrabold text-white hover:bg-white/10">
            +10 s
          </Btn>
          <Btn off={c.wait} onClick={() => c.extend(30)} aria-label="Add 30 seconds to the clock" className="auction-num flex h-12 min-w-[3.75rem] items-center justify-center rounded-2xl border border-white/20 bg-white/[0.06] px-2 text-[15px] font-extrabold text-white hover:bg-white/10">
            +30 s
          </Btn>
        </>
      )}
    </div>
  );
}
