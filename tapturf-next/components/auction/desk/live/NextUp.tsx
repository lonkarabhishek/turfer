"use client";

import { useMemo, useState } from "react";
import { ChevronDown, Flag, Pause, Play, RotateCcw, Search, Shuffle } from "lucide-react";
import { money, totals } from "@/lib/auction/rules";
import type { Auction, Player } from "@/lib/auction/types";
import { PlayerPhoto, RoleBadge, statsLine } from "../../ui";
import { useClock, type LiveAuction } from "../../useAuction";
import type { Controls } from "./controls";
import { Btn, Key } from "./parts";

/**
 * Nobody is on the block: who comes up next. The next player in list
 * order and a random draw are the two big buttons; under them the whole
 * list to pick from, the unsold players (who can come up again), and, out
 * of the way, finishing the auction.
 */

const SHOWN = 100;
const FEW = 5;

export function NextUp({ c, live }: { c: Controls; live: LiveAuction }) {
  const { auction, unit, set } = c;
  const [find, setFind] = useState("");
  // A phone shows the first few and the rest on a tap; a wide screen scrolls the list in its own box.
  const [more, setMore] = useState(false);
  const all = totals(auction);
  const upcoming = useMemo(() => auction.players.filter((p) => p.status === "upcoming"), [auction.players]);
  const unsold = useMemo(() => auction.players.filter((p) => p.status === "unsold"), [auction.players]);
  const { sets } = c;
  const inSet = set;
  const list = useMemo(() => {
    const q = find.trim().toLowerCase();
    return upcoming.filter((p) => (!inSet || p.set === inSet) && (!q || p.name.toLowerCase().includes(q)));
  }, [upcoming, inSet, find]);
  const next = list[0] ?? null;
  const searching = find.trim() !== "";

  return (
    <section aria-label="Who's next" className="auction-panel @container/next p-3 sm:p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-xl font-extrabold tracking-tight">Who&apos;s next</h2>
        <p className="text-[13px]" style={{ color: "var(--au-dim)" }}>
          {all.upcoming} to come{all.unsold ? ` · ${all.unsold} unsold` : ""}
        </p>
      </div>

      <Waiting c={c} live={live} />

      {upcoming.length > 0 ? (
        <div className="mt-3 grid gap-2 @min-[28rem]/next:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          <Btn off={!next || c.wait} onClick={() => next && c.open(next.id)} className={`flex h-[68px] min-w-0 items-center gap-3 rounded-2xl px-3 text-left ${next ? "auction-gold-fill hover:brightness-105 active:scale-[0.99]" : "border border-white/10 bg-white/[0.04] text-white/40"}`}>
            {next ? <PlayerPhoto code={auction.code} player={next} size={44} rounded="rounded-xl" className="ring-1 ring-black/20" /> : null}
            <span className="min-w-0 flex-1">
              <span className="block text-[11px] font-extrabold uppercase tracking-[0.14em] opacity-70">{searching ? "Bring up" : inSet ? `Bring up next in ${inSet}` : "Bring up next"}</span>
              <span className="block truncate text-[19px] font-black leading-tight tracking-tight">{next ? next.name : "No player matches"}</span>
            </span>
          </Btn>
          <Btn off={c.wait} onClick={c.draw} className="relative flex h-[68px] min-w-0 items-center gap-2.5 rounded-2xl border border-white/25 bg-white/10 px-3 text-left text-white hover:bg-white/15 active:scale-[0.99]">
            <Shuffle className="h-5 w-5 shrink-0 text-[var(--au-gold)]" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[17px] font-extrabold leading-tight">Random draw</span>
              <span className="block truncate text-[12.5px] leading-tight" style={{ color: "var(--au-dim)" }}>
                {inSet ? `from ${inSet}` : `from all ${upcoming.length} to come`}
              </span>
            </span>
            <Key className="absolute right-1.5 top-1.5">N</Key>
          </Btn>
        </div>
      ) : (
        <div className="mt-3 rounded-2xl border border-white/10 bg-white/[0.04] p-3">
          <p className="text-[15px] font-bold">No players left to come.</p>
          <p className="mt-0.5 text-[13px]" style={{ color: "var(--au-dim)" }}>
            {unsold.length > 0 ? `${unsold.length} unsold ${unsold.length === 1 ? "player" : "players"} can come back for another go, or you can finish the auction.` : "Every player has been through. You can finish the auction."}
          </p>
          <div className="mt-3 grid gap-2 @min-[28rem]/next:grid-cols-2">
            {unsold.length > 0 && (
              <Btn off={c.wait} onClick={c.back} className="auction-gold-fill flex h-14 items-center justify-center gap-2 rounded-2xl px-3 text-[15px] font-extrabold">
                <RotateCcw className="h-4 w-4" aria-hidden />
                Put all unsold back on the list
              </Btn>
            )}
            <FinishButton c={c} big gold={unsold.length === 0} />
          </div>
        </div>
      )}

      {upcoming.length > 0 && (
        <>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <label className="flex min-w-[8.5rem] flex-1 items-center gap-2 rounded-2xl border border-white/10 bg-white/5 px-3">
              <Search className="h-4 w-4 shrink-0 text-white/50" aria-hidden />
              <input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find a player" aria-label="Find a player" className="min-h-[44px] w-full min-w-0 bg-transparent text-[16px] text-white placeholder:text-white/40 focus:outline-none" />
            </label>
            {sets.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Set">
                {["", ...sets].map((s) => (
                  <button key={s || "all"} type="button" aria-pressed={inSet === s} onClick={() => c.setSet(s)} className={`min-h-[44px] rounded-full px-3 text-[13px] font-bold ${inSet === s ? "bg-white text-slate-900" : "bg-white/5 text-white/80 hover:bg-white/10"}`}>
                    {s || "All sets"}
                  </button>
                ))}
              </div>
            )}
          </div>

          {list.length === 0 ? (
            <p className="mt-4 text-center text-sm" style={{ color: "var(--au-dim)" }}>
              No player matches. Clear the search or pick another set.
            </p>
          ) : (
            <ul className="mt-2 divide-y divide-white/5 @min-[28rem]/next:max-h-[17.5rem] @min-[28rem]/next:overflow-y-auto @min-[28rem]/next:pr-1" aria-label="Players to come">
              {list.slice(0, SHOWN).map((p, i) => (
                <li key={p.id} className={i >= FEW && !more && !searching ? "hidden @min-[28rem]/next:block" : ""}>
                  <Row auction={auction} player={p} action="Bring up" off={c.wait} onGo={() => c.open(p.id)} sub={[p.set, `Base ${money(p.base, unit)}`, statsLine(p)].filter(Boolean).join(" · ")} />
                </li>
              ))}
            </ul>
          )}
          {list.length > FEW && !more && !searching && (
            <button type="button" onClick={() => setMore(true)} className="mt-2 min-h-[44px] w-full rounded-full border border-white/15 bg-white/5 text-[13px] font-bold text-white/90 hover:bg-white/10 @min-[28rem]/next:hidden">
              Show all {list.length} players
            </button>
          )}
          {list.length > SHOWN && (
            <p className="mt-2 text-center text-[12px]" style={{ color: "var(--au-dim)" }}>
              Showing the first {SHOWN} of {list.length}. Search by name to find the others.
            </p>
          )}
        </>
      )}

      {unsold.length > 0 && (
        <details className="group mt-3 rounded-2xl border border-white/10 bg-white/[0.03]">
          <summary className="flex min-h-[48px] cursor-pointer list-none items-center gap-2 px-3 text-[14px] font-bold [&::-webkit-details-marker]:hidden">
            <span className="flex-1">
              Unsold players <span style={{ color: "var(--au-dim)" }}>({unsold.length})</span>
            </span>
            <span className="text-[12px] font-semibold" style={{ color: "var(--au-dim)" }}>
              Bring one up again
            </span>
            <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" aria-hidden />
          </summary>
          <div className="px-2 pb-2">
            <ul className="divide-y divide-white/5">
              {unsold.map((p) => (
                <li key={p.id}>
                  <Row auction={auction} player={p} action="Bring up again" off={c.wait} onGo={() => c.open(p.id)} sub={[p.set, `Base ${money(p.base, unit)}`].filter(Boolean).join(" · ")} />
                </li>
              ))}
            </ul>
            {upcoming.length > 0 && (
              <Btn off={c.wait} onClick={c.back} className="mt-2 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-white/20 bg-white/[0.06] px-4 text-[14px] font-bold text-white hover:bg-white/10">
                <RotateCcw className="h-4 w-4" aria-hidden />
                Put all unsold back on the list
              </Btn>
            )}
          </div>
        </details>
      )}

      {upcoming.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
          <p className="min-w-0 flex-1 text-[12.5px]" style={{ color: "var(--au-dim)" }}>
            Done for the day? Finishing shows everyone the results. You can open it again.
          </p>
          <FinishButton c={c} />
        </div>
      )}
    </section>
  );
}

function FinishButton({ c, big = false, gold = false }: { c: Controls; big?: boolean; gold?: boolean }) {
  const armed = c.armed(c.finishKey);
  const look = armed ? "bg-rose-500 text-white shadow-[0_0_0_4px_rgba(244,63,94,0.3)]" : gold ? "auction-gold-fill" : "border border-white/20 bg-white/[0.06] text-white hover:bg-white/10";
  return (
    <Btn off={c.wait} onClick={c.finish} className={`flex items-center justify-center gap-2 px-4 font-extrabold ${big ? "h-14 rounded-2xl text-[15px]" : "min-h-[44px] rounded-full text-[13.5px]"} ${look}`}>
      <Flag className="h-4 w-4" aria-hidden />
      {armed ? "Confirm: finish the auction" : "Finish the auction"}
    </Btn>
  );
}

/** What the room is waiting on: a pause, or the next player coming up by itself. */
function Waiting({ c, live }: { c: Controls; live: LiveAuction }) {
  const { auction } = c;
  const { until } = useClock(live);
  const auto = auction.settings.autoNext !== "off";
  if (!auction.paused && !auto) return null;
  let text: string;
  if (auction.paused) text = auto ? "Paused. The next player comes up by itself a few seconds after you resume." : "Paused. A player you bring up now waits, paused, until you resume.";
  else if (until !== null) text = `Next player comes up by itself in ${Math.ceil(until / 1000)} s. Pausing stops it.`;
  else text = auction.settings.autoNext === "random" ? "Nothing is counting down. Bring a player up; after each hammer the next is drawn at random by itself." : "Nothing is counting down. Bring a player up; after each hammer the next in the list comes up by itself.";
  const active = auction.paused || until !== null;
  return (
    <div className="mt-3 flex min-h-[56px] items-center gap-3 rounded-2xl border px-3 py-1.5" style={active ? { background: "rgba(245,196,81,0.14)", borderColor: "rgba(245,196,81,0.6)", color: "#fde9b0" } : { background: "rgba(255,255,255,0.04)", borderColor: "var(--au-line)", color: "var(--au-dim)" }}>
      <p className="auction-num min-w-0 flex-1 text-[13px] font-semibold leading-snug" role="timer" aria-live="off">
        {text}
      </p>
      {active && (
        <Btn off={c.wait} onClick={c.pauseResume} className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full px-4 text-[14px] font-extrabold ${auction.paused ? "auction-gold-fill" : "border border-white/30 bg-white/10 text-white hover:bg-white/15"}`}>
          {auction.paused ? <Play className="h-4 w-4" aria-hidden /> : <Pause className="h-4 w-4" aria-hidden />}
          {auction.paused ? "Resume" : "Pause"}
        </Btn>
      )}
    </div>
  );
}

function Row({ auction, player, sub, action, off, onGo }: { auction: Auction; player: Player; sub: string; action: string; off: boolean; onGo: () => void }) {
  return (
    <div className="flex h-[56px] items-center gap-3 px-1">
      <PlayerPhoto code={auction.code} player={player} size={38} rounded="rounded-xl" />
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 text-[15px] font-bold leading-tight">
          <span className="truncate">{player.name}</span>
          <RoleBadge role={player.role} />
        </p>
        <p className="truncate text-[12px]" style={{ color: "var(--au-dim)" }}>
          {sub}
        </p>
      </div>
      <Btn off={off} onClick={onGo} aria-label={`${action}: ${player.name}`} className="inline-flex min-h-[44px] shrink-0 items-center rounded-full border border-white/25 bg-white/[0.07] px-3.5 text-[13px] font-extrabold text-white hover:bg-white/15">
        {action}
      </Btn>
    </div>
  );
}
