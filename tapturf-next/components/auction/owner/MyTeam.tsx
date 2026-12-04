"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Info, Trophy } from "lucide-react";
import { money, teamMoney } from "@/lib/auction/rules";
import type { Last, Team, Unit } from "@/lib/auction/types";
import { LiveDot, TeamMark, playerOf, statusWord } from "../ui";
import type { LiveAuction } from "../useAuction";

/**
 * The owner's own team, always in view: whose phone this is, and the three
 * numbers a bid depends on (money left, the most it can bid on one player
 * right now, and its squad). The moment it buys a player the top line
 * turns gold and says so.
 */

/** An amount with its unit small beside it, so three fit across a phone. */
function Num({ value, unit }: { value: number; unit: Unit }) {
  const text = money(value, unit);
  const m = /^(₹)?(.*?)( pts)?$/.exec(text);
  const main = m?.[2] ?? text;
  return (
    <span className="auction-num whitespace-nowrap" aria-label={text}>
      {m?.[1] && <span className="mr-px text-[0.8em]">₹</span>}
      <span className={main.length > 7 ? "text-[0.88em]" : ""}>{main}</span>
      {m?.[3] && <span className="ml-1 text-[11px] font-bold tracking-normal text-white/60">pts</span>}
    </span>
  );
}

function Cell({ label, sub, subTone, children }: { label: ReactNode; sub: ReactNode; subTone?: string; children: ReactNode }) {
  return (
    <>
      <span className="flex items-center gap-1 text-[11px] font-semibold leading-none" style={{ color: "var(--au-dim)" }}>
        {label}
      </span>
      <span className="mt-1 block text-[17px] font-extrabold leading-none min-[360px]:text-[19px] sm:text-[21px]">{children}</span>
      <span className="mt-1 block truncate text-[11px] leading-none" style={{ color: subTone ?? "var(--au-dim)" }}>
        {sub}
      </span>
    </>
  );
}

export function MyTeam({ live, me, won, className = "" }: { live: LiveAuction; me: Team; won: Last | null; className?: string }) {
  const { auction } = live;
  const { settings } = auction;
  const unit = settings.unit;
  const m = teamMoney(me, auction.players, settings);
  const [why, setWhy] = useState(false);
  const whyId = useId();
  const box = useRef<HTMLElement>(null);
  const wonPlayer = won ? playerOf(auction, won.player) : null;

  // The explainer closes on a tap anywhere else, or Escape.
  useEffect(() => {
    if (!why) return;
    const onDown = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setWhy(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setWhy(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [why]);

  const explain =
    m.slots === 0
      ? `Your squad is full (${m.squad} of ${settings.maxSquad}), so you can't bid on another player.`
      : m.keep > 0
        ? `You must keep ${money(m.keep, unit)} back to fill your minimum squad of ${settings.minSquad}.`
        : `Nothing needs keeping back for your minimum squad of ${settings.minSquad}, so you can bid all you have left.`;

  return (
    <section ref={box} aria-label="My team" className={`relative rounded-2xl border px-3 pb-2.5 pt-2 shadow-[0_10px_24px_-12px_rgba(0,0,0,0.9)] ${className}`} style={{ background: "#0c1120", borderColor: "rgba(255,255,255,0.14)" }}>
      <span className="absolute inset-y-3 left-0 w-1 rounded-r-full" style={{ background: me.color }} aria-hidden />
      <div className="flex h-10 items-center gap-2.5" aria-live="polite">
        {won && wonPlayer ? (
          <p key={won.id} className="auction-gold-fill auction-rise flex h-full min-w-0 flex-1 items-center gap-1.5 rounded-xl px-3 text-[15px] font-extrabold leading-tight" role="status">
            <Trophy className="h-5 w-5 shrink-0" aria-hidden />
            <span className="min-w-0 truncate">You got {wonPlayer.name}</span>
            <span className="auction-num shrink-0">for {money(won.amount, unit)}</span>
          </p>
        ) : (
          <>
            <TeamMark code={auction.code} team={me} size={34} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[11px] font-semibold leading-none" style={{ color: "var(--au-dim)" }}>
                You&apos;re bidding for
              </p>
              <p className="mt-1 truncate text-[16px] font-extrabold leading-none tracking-tight">{me.name}</p>
            </div>
            <div className="shrink-0 text-right">
              <LiveDot joined={live.joined} stale={live.stale} live={live.auction.status === "live"} />
              <p className="mt-0.5 text-[11px] font-semibold leading-none text-white/85">{statusWord(auction)}</p>
            </div>
          </>
        )}
      </div>

      <div className="mt-2 grid grid-cols-3 border-t pt-2" style={{ borderColor: "rgba(255,255,255,0.09)" }}>
        <div className="min-w-0 pr-2">
          <Cell label="Money left" sub={`of ${money(me.purse, unit)}`}>
            <Num value={m.left} unit={unit} />
          </Cell>
        </div>
        <button type="button" onClick={() => setWhy((w) => !w)} aria-expanded={why} aria-controls={whyId} className="-my-1 min-w-0 border-x px-2 py-1 text-left active:bg-white/5" style={{ borderColor: "rgba(255,255,255,0.09)" }}>
          <Cell
            label={
              <>
                Max bid
                <Info className="h-3 w-3" aria-hidden />
              </>
            }
            sub="on one player"
          >
            <span className="auction-gold">
              <Num value={m.maxBid} unit={unit} />
            </span>
          </Cell>
        </button>
        <div className="min-w-0 pl-2">
          <Cell label="Squad" sub={m.needed > 0 ? `needs ${m.needed} more` : m.slots > 0 ? `${m.slots} ${m.slots === 1 ? "place" : "places"} open` : "full"} subTone={m.needed > 0 ? "#fbbf24" : undefined}>
            <span className="auction-num">
              {m.squad}
              <span className="text-[0.7em] font-bold text-white/60">/{settings.maxSquad}</span>
            </span>
          </Cell>
        </div>
      </div>

      {why && (
        <p id={whyId} className="auction-rise absolute inset-x-0 top-full z-10 mt-1.5 rounded-xl border px-3 py-2.5 text-[13px] leading-snug shadow-[0_12px_28px_-8px_rgba(0,0,0,0.9)]" style={{ background: "#131a2c", borderColor: "rgba(245,196,81,0.45)", color: "#e2e8f0" }} role="note">
          The most you can bid on one player right now is <span className="font-bold text-white">{money(m.maxBid, unit)}</span>. {explain}
        </p>
      )}
    </section>
  );
}
