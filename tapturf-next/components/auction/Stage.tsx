"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { lotNext, money, soldWords, totals } from "@/lib/auction/rules";
import type { Auction, Last } from "@/lib/auction/types";
import { Confetti } from "./Confetti";
import type { SoundName } from "./sound";
import { Amount, BigAmount, ClockRing, PlayerPhoto, RoleBadge, TeamMark, playerOf, statsLine, teamOf } from "./ui";
import { useClock, useMoment, type LiveAuction } from "./useAuction";

/**
 * The player on the block: who, the highest bid, who leads, the clock; and
 * the moment a hammer falls (SOLD to a team at a price, or UNSOLD), which
 * takes over the stage for a few seconds. One component for the projector
 * (size "screen": everything scales with the wall), the spectator and
 * owner pages ("page") and the desk ("compact"). With nobody on the block
 * it says what the room is waiting for.
 */

type Size = "screen" | "page" | "compact";

const T = {
  screen: { name: "text-[clamp(2.2rem,5.2vw,6rem)]", bid: "text-[min(8.4vw,19cqw)]", label: "text-[clamp(0.7rem,1vw,1.1rem)]", team: "text-[clamp(1.2rem,2.6vw,3rem)]", meta: "text-[clamp(0.95rem,1.5vw,1.6rem)]", pad: "p-[clamp(1rem,2.4vw,3rem)]", gap: "gap-[clamp(1rem,2.6vw,3.5rem)]", clock: 0, mark: 0 },
  page: { name: "text-[28px] sm:text-4xl", bid: "text-[min(56px,17cqw)] sm:text-[min(72px,17cqw)]", label: "text-[11px]", team: "text-lg sm:text-xl", meta: "text-sm", pad: "p-4 sm:p-6", gap: "gap-4 sm:gap-6", clock: 76, mark: 36 },
  compact: { name: "text-2xl", bid: "text-[min(48px,17cqw)]", label: "text-[11px]", team: "text-base", meta: "text-[13px]", pad: "p-4", gap: "gap-4", clock: 68, mark: 30 },
} as const;

/** Plays the room's sounds as things happen: a bid, a player coming up, the hammer, the last five seconds. */
export function useStageSounds(live: LiveAuction, moment: Last | null, play: (n: SoundName) => void): void {
  const { auction } = live;
  const { left } = useClock(live);
  const bidKey = auction.lot ? `${auction.lot.no}:${auction.lot.bid ?? 0}` : "";
  const lotNo = auction.lot?.no ?? 0;
  const was = useRef({ bidKey, lotNo, moment: moment?.id ?? 0, sec: -1 });
  useEffect(() => {
    const w = was.current;
    if (moment && moment.id !== w.moment) play(moment.k === "sold" ? "sold" : "unsold");
    else if (lotNo && lotNo !== w.lotNo) play("open");
    else if (bidKey && bidKey !== w.bidKey && auction.lot?.bid != null) play("bid");
    w.bidKey = bidKey;
    w.lotNo = lotNo;
    w.moment = moment?.id ?? 0;
  }, [bidKey, lotNo, moment, play, auction.lot?.bid]);
  const sec = left !== null && !auction.paused && auction.lot ? Math.ceil(left / 1000) : -1;
  useEffect(() => {
    const w = was.current;
    if (sec !== w.sec && sec >= 1 && sec <= 5) play("tick");
    w.sec = sec;
  }, [sec, play]);
}

export function Stage({ live, size = "page", foot, className = "" }: { live: LiveAuction; size?: Size; foot?: ReactNode; className?: string }) {
  const { auction } = live;
  const moment = useMoment(live);
  const t = T[size];
  const screen = size === "screen";
  return (
    <section aria-label="On the block" className={`auction-panel relative overflow-hidden ${screen ? "h-full" : moment ? "min-h-[23rem]" : ""} ${className}`}>
      {auction.lot ? <OnBlock live={live} size={size} /> : <Waiting live={live} size={size} />}
      {foot && !moment && <div className={`${t.pad} pt-0`}>{foot}</div>}
      {moment && <Moment auction={auction} moment={moment} size={size} />}
    </section>
  );
}

function OnBlock({ live, size }: { live: LiveAuction; size: Size }) {
  const { auction } = live;
  const lot = auction.lot!;
  const { left, total } = useClock(live);
  const t = T[size];
  const screen = size === "screen";
  const player = playerOf(auction, lot.player);
  const leader = teamOf(auction, lot.team);
  const unit = auction.settings.unit;
  if (!player) return null;
  const stats = statsLine(player);
  const photo = screen ? "w-[min(34vw,58vh)]" : size === "page" ? "w-28 sm:w-44" : "w-24";
  return (
    <div key={lot.no} className={`auction-rise ${screen ? "h-full" : ""} ${t.pad} flex ${screen ? "flex-row items-center" : "flex-col"} ${t.gap}`} style={leader ? ({ "--au-team": leader.color } as React.CSSProperties) : undefined}>
      <div className={`flex ${screen ? "flex-col items-center" : "flex-row items-center"} gap-4 ${screen ? "shrink-0" : ""}`}>
        <div className={`relative ${photo} aspect-square shrink-0`}>
          <div className="absolute -inset-1 rounded-[1.6rem] opacity-70 blur-md" style={{ background: leader ? leader.color : "var(--au-gold)" }} aria-hidden />
          <PlayerPhoto code={auction.code} player={player} size="fill" rounded="rounded-3xl" className="relative ring-1 ring-white/20" />
        </div>
        {!screen && (
          <div className="min-w-0 flex-1">
            <p className={`auction-label [overflow-wrap:anywhere] ${t.label}`}>
              On the block · Lot {lot.no}
              {player.set ? ` · ${player.set}` : ""}
            </p>
            <h2 className={`mt-1 font-extrabold leading-[1.05] tracking-tight ${t.name} break-words`}>{player.name}</h2>
            <div className={`mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 ${t.meta}`} style={{ color: "var(--au-dim)" }}>
              <RoleBadge role={player.role} long />
              {stats && <span>{stats}</span>}
            </div>
            {player.stats.note && <p className={`mt-1 ${t.meta}`} style={{ color: "var(--au-dim)" }}>{player.stats.note}</p>}
          </div>
        )}
      </div>

      {/* The column is a container, so the bid is sized by the room it has (cqw), never wider than it. */}
      <div className={`min-w-0 flex-1 [container-type:inline-size] ${screen ? "flex h-full flex-col justify-center" : ""}`}>
        {screen && (
          <div className="mb-[clamp(0.5rem,2vh,2rem)]">
            <p className={`auction-label [overflow-wrap:anywhere] ${t.label}`}>
              On the block · Lot {lot.no}
              {player.set ? ` · ${player.set}` : ""}
            </p>
            <h2 className={`mt-[0.2em] font-extrabold leading-[1.02] tracking-tight ${t.name} break-words`}>{player.name}</h2>
            <div className={`mt-[0.6em] flex flex-wrap items-center gap-x-[0.8em] gap-y-1 ${t.meta}`} style={{ color: "#cbd5e1" }}>
              <RoleBadge role={player.role} long className="!text-[0.85em] !px-[0.8em] !py-[0.25em]" />
              {stats && <span>{stats}</span>}
              {player.stats.note && <span>{player.stats.note}</span>}
            </div>
          </div>
        )}
        <div className="flex items-end justify-between gap-4">
          <div className="min-w-0">
            <p className={`auction-label ${t.label}`}>{lot.bid === null ? "Base price" : "Highest bid"}</p>
            <p key={lot.bid ?? "base"} className={`auction-pop ${t.bid}`}>
              <BigAmount value={lot.bid ?? player.base} unit={unit} gold={lot.bid !== null} className={lot.bid === null ? "text-white/85" : ""} />
            </p>
          </div>
          <ClockRing left={left} total={total} paused={auction.paused} size={screen ? "min(11vw, 22cqw)" : t.clock} />
        </div>
        <div className={`flex min-h-[3.5rem] items-center rounded-2xl ${screen ? "mt-[clamp(0.6rem,2vh,1.5rem)] gap-[clamp(0.6rem,1.2vw,1.25rem)] px-[clamp(0.75rem,1.2vw,1.5rem)] py-[clamp(0.5rem,1vw,1.1rem)]" : "mt-3 gap-3 px-3 py-2"} ${leader ? "auction-leading" : ""}`} style={{ background: leader ? `${leader.color}26` : "rgba(255,255,255,0.05)", border: `1px solid ${leader ? `${leader.color}88` : "var(--au-line)"}` }} aria-live="polite">
          {leader ? (
            <>
              <TeamMark code={auction.code} team={leader} size={screen ? 56 : t.mark} />
              <div className="min-w-0">
                <p className={`auction-label ${t.label}`}>Leading</p>
                <p className={`truncate font-extrabold leading-tight ${t.team}`}>{leader.name}</p>
              </div>
              <span className={`ml-auto shrink-0 ${t.meta}`} style={{ color: "var(--au-dim)" }}>
                {lot.bids} {lot.bids === 1 ? "bid" : "bids"}
              </span>
            </>
          ) : (
            <p className={`${t.meta}`} style={{ color: "var(--au-dim)" }}>
              {auction.paused ? "Paused." : "Waiting for the first bid."}
            </p>
          )}
        </div>
        {/* Always there, so nothing under the stage moves when the first bid lands. */}
        <p className={`mt-2 ${t.meta}`} style={{ color: "var(--au-dim)" }}>
          {lot.bid !== null ? (
            <>
              Next bid from <Amount value={lotNext(auction, lot)} unit={unit} className="font-semibold text-white/90" /> · Base <Amount value={player.base} unit={unit} />
            </>
          ) : (
            <>
              Bidding opens at <Amount value={player.base} unit={unit} className="font-semibold text-white/90" />
            </>
          )}
        </p>
      </div>
    </div>
  );
}

function Waiting({ live, size }: { live: LiveAuction; size: Size }) {
  const { auction } = live;
  const { until } = useClock(live);
  const t = T[size];
  const all = totals(auction);
  const unit = auction.settings.unit;
  const last = auction.last ? playerOf(auction, auction.last.player) : null;
  const lastTeam = auction.last ? teamOf(auction, auction.last.team) : null;
  let label = "Next";
  let title = "Next player coming up";
  let line = `${all.upcoming} ${all.upcoming === 1 ? "player" : "players"} still to come`;
  if (auction.status === "setup") {
    label = "TapTurf auction";
    title = auction.name;
    line = `${auction.teams.length} teams · ${all.players} ${all.players === 1 ? "player" : "players"}${all.pre > 0 ? ` · ${all.pre} pre-selected` : ""} · starting soon`;
  } else if (auction.status === "done") {
    label = "That's a wrap";
    title = "Auction complete";
    line = `${soldWords(all)} · ${money(all.spent, unit)} spent${all.unsold ? ` · ${all.unsold} unsold` : ""}`;
  } else if (auction.paused) {
    label = "Paused";
    title = "Back in a moment";
  } else if (until !== null) {
    title = `Next player in ${Math.ceil(until / 1000)}`;
  } else if (all.upcoming === 0) {
    title = all.unsold ? "Unsold players may come back" : "Every player has been through";
    line = `${soldWords(all)}${all.unsold ? ` · ${all.unsold} unsold` : ""}`;
  }
  return (
    <div className={`${t.pad} flex ${size === "screen" ? "h-full" : "min-h-[14rem]"} flex-col items-center justify-center text-center`}>
      <p className={`auction-label ${t.label}`}>{label}</p>
      <h2 className={`mt-2 font-extrabold tracking-tight ${t.name} ${auction.status === "done" || auction.status === "setup" ? "auction-gold" : ""}`}>{title}</h2>
      <p className={`mt-2 ${t.meta}`} style={{ color: "var(--au-dim)" }}>
        {line}
      </p>
      {auction.status === "live" && last && auction.last && (
        <p className={`mt-4 ${t.meta}`} style={{ color: "#cbd5e1" }}>
          Last: <span className="font-semibold text-white">{last.name}</span>{" "}
          {auction.last.k === "sold" && lastTeam ? (
            <>
              to <span className="font-semibold" style={{ color: lastTeam.color }}>{lastTeam.name}</span> for <Amount value={auction.last.amount} unit={unit} className="font-semibold text-white" />
            </>
          ) : (
            "went unsold"
          )}
        </p>
      )}
      {auction.status === "done" && all.top && (
        <p className={`mt-4 ${t.meta}`} style={{ color: "#cbd5e1" }}>
          Top buy: <span className="font-semibold text-white">{all.top.name}</span> to <span className="font-semibold" style={{ color: teamOf(auction, all.top.team)?.color }}>{teamOf(auction, all.top.team)?.name}</span> for <Amount value={all.top.price} unit={unit} className="font-semibold text-white" />
        </p>
      )}
    </div>
  );
}

/** The hammer's moment: it covers the stage, says it in one word, then who and for how much. */
function Moment({ auction, moment, size }: { auction: Auction; moment: Last; size: Size }) {
  const t = T[size];
  const player = playerOf(auction, moment.player);
  const team = teamOf(auction, moment.team);
  const sold = moment.k === "sold" && team;
  const stamp = size === "screen" ? "text-[clamp(3.5rem,min(11vw,19vh),13rem)]" : size === "page" ? "text-6xl sm:text-7xl" : "text-5xl";
  return (
    <div className="auction-veil absolute inset-0 z-10 flex flex-col items-center justify-center overflow-hidden text-center" style={{ background: sold ? `radial-gradient(80% 80% at 50% 40%, ${team.color}66, transparent 75%), #05070f` : "radial-gradient(80% 80% at 50% 40%, rgba(100,116,139,0.4), transparent 75%), #05070f" }} role="status" aria-live="assertive">
      <div className="auction-flash pointer-events-none absolute inset-0 bg-white" aria-hidden />
      {sold && <Confetti color={team.color} runKey={moment.id} />}
      <p
        className={`auction-stamp select-none rounded-2xl border-[0.07em] px-[0.25em] font-black uppercase leading-none tracking-tight ${stamp}`}
        style={sold ? { color: "#ffe08a", borderColor: "#f5c451", textShadow: "0 0.04em 0 #7a4d06, 0 0 0.5em rgba(245,196,81,0.55)" } : { color: "#e2e8f0", borderColor: "#94a3b8", textShadow: "0 0.04em 0 #1e293b" }}
      >
        {sold ? "Sold" : "Unsold"}
      </p>
      <div className="auction-rise relative mt-[clamp(0.75rem,3vh,2.5rem)] px-4" style={{ animationDelay: "420ms" }}>
        <p className={`font-extrabold leading-tight tracking-tight ${t.name}`}>{player?.name ?? "Player"}</p>
        {sold ? (
          <>
            <div className={`mt-2 flex items-center justify-center gap-3 font-bold ${t.team}`}>
              <span style={{ color: "var(--au-dim)" }}>to</span>
              <TeamMark code={auction.code} team={team} size={size === "screen" ? 72 : 40} />
              <span style={{ color: "#fff" }}>{team.name}</span>
            </div>
            <p className={`mt-1 ${size === "screen" ? "text-[clamp(2.5rem,min(7vw,12vh),8rem)]" : "text-[44px] sm:text-6xl"}`}>
              <BigAmount value={moment.amount} unit={auction.settings.unit} />
            </p>
          </>
        ) : (
          <p className={`mt-2 ${t.meta}`} style={{ color: "#cbd5e1" }}>
            No bids this time.
          </p>
        )}
      </div>
    </div>
  );
}
