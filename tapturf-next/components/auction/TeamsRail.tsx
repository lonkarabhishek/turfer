"use client";

import { money, preselectedOf, teamMoney } from "@/lib/auction/rules";
import type { Auction } from "@/lib/auction/types";
import { ownerText } from "./OwnerTag";
import { usePlayerCards } from "./PlayerCard";
import { Amount, TeamMark } from "./ui";

/**
 * Every team at a glance: what it has left, how many players it holds, and
 * which one leads the bidding now. "strip" is the projector's row of
 * cards, "list" a phone's rows. `me` marks the viewer's own team. A team's
 * pre-selected players (its icon player, its captain) are named on its
 * card from the start, so the hall sees who each team already has.
 */
const preLine = (names: string[]) => `★ ${names.join(", ")}`;
/**
 * Every team's max bid, on every screen (the site owner, 22 Dec 2026, from the Nashik Saraf auction's team: "show every
 * team's max bid on the full screen as well as on phones, websites etc. Its shown on individual owner's screen but want
 * to see on other as well. Should'nt occupy too much space but need to show"): teamMoney's maxBid, the most a team can bid
 * on one player now (what is left, less the base price kept back for each place it must still fill). "Squad full" when
 * it can buy no more; not shown once the auction is over. Named "Max Bid" (23 Dec 2026: "Can we rename it to Max Bid"),
 * without "pts" (it wrapped onto a second line on a phone) and never split across lines.
 */
export const maxBidWords = (maxBid: number, slots: number, unit: Parameters<typeof money>[1], short = false) =>
  slots === 0 ? "Squad full" : `Max Bid ${short ? money(maxBid, unit).replace(/ pts$/, "") : money(maxBid, unit)}`;
/** The projector's row of cards: one row up to 8 teams, two up to 16, three up to 30 (MAX_TEAMS), so a card stays readable on a TV. */
export const stripColumns = (n: number) => (n <= 8 ? Math.max(1, n) : n <= 16 ? Math.ceil(n / 2) : Math.ceil(n / 3));
/**
 * Over 16 teams a card is two lines, not three (the money and the squad side by side), so three rows of cards leave
 * the stage its room on a 1280 by 720 screen (checked 19 Dec 2026: three rows of full cards cut the player's name off).
 */
export const stripCompact = (n: number) => n > 16;
/** Narrower than a TV (a phone or a tablet opening the big screen), more than 4 teams are one row that scrolls sideways. */
export const stripScrolls = (n: number) => n > 4;
export function TeamsRail({ auction, layout = "list", me = null, onPick, className = "" }: { auction: Auction; layout?: "strip" | "list"; me?: number | null; onPick?: (team: number) => void; className?: string }) {
  const { settings, lot } = auction;
  // Team owners tagged with a public TapTurf profile (inside <PlayerCards>; none outside it).
  const cards = usePlayerCards();
  const rows = auction.teams.map((t) => ({ t, m: teamMoney(t, auction.players, settings), pre: preselectedOf(auction, t.id).map((p) => p.name) }));
  const showMax = auction.status !== "done";
  if (layout === "strip") {
    return (
      <ul
        className={`${stripScrolls(rows.length) ? "flex overflow-x-auto lg:grid lg:overflow-visible" : "grid"} ${stripCompact(rows.length) ? "gap-[clamp(0.3rem,0.55vw,0.7rem)]" : "gap-[clamp(0.4rem,0.8vw,0.9rem)]"} ${className}`}
        style={{ gridTemplateColumns: `repeat(${stripColumns(rows.length)}, minmax(0, 1fr))` }}
      >
        {rows.map(({ t, m, pre }) => {
          const leads = lot?.team === t.id;
          const compact = stripCompact(rows.length);
          return (
            <li key={t.id} className={`auction-panel relative min-w-0 overflow-hidden ${compact ? "px-[clamp(0.4rem,0.6vw,0.85rem)] py-[clamp(0.3rem,0.55vw,0.7rem)]" : "px-[clamp(0.5rem,0.9vw,1rem)] py-[clamp(0.4rem,0.8vw,0.9rem)]"} ${stripScrolls(rows.length) ? "w-[9.5rem] shrink-0 lg:w-auto" : ""} ${leads ? "auction-leading" : ""}`} style={{ ["--au-team" as string]: t.color, borderColor: leads ? t.color : undefined, background: leads ? `${t.color}2e` : undefined }}>
              <span className="absolute inset-x-0 top-0 h-[3px]" style={{ background: t.color }} aria-hidden />
              <div className={`flex items-center ${compact ? "gap-[0.35em] text-[clamp(0.66rem,0.98vw,1.12rem)]" : "gap-[0.5em] text-[clamp(0.7rem,1.05vw,1.15rem)]"}`}>
                <TeamMark code={auction.code} team={t} size={28} className={compact ? "!h-[1.5em] !w-[1.5em] !text-[0.6em]" : "!h-[2em] !w-[2em] !text-[0.7em]"} />
                <span className="truncate font-bold">{t.name}</span>
              </div>
              {compact ? (
                // Over 16 teams: the money and the squad on one line. The money is never cut ("pts" is left off here: the
                // stage and the rest of the screen say it), and the name keeps the whole first line.
                <p className="mt-[0.1em] flex items-baseline justify-between gap-[0.35em] whitespace-nowrap">
                  <span className="auction-num shrink-0 text-[clamp(0.8rem,1.25vw,1.55rem)] font-extrabold leading-tight" aria-label={money(m.left, settings.unit)}>
                    {money(m.left, settings.unit).replace(/ pts$/, "")}
                  </span>
                  <span className="flex min-w-0 flex-col items-end text-[clamp(0.55rem,0.78vw,0.9rem)] font-semibold leading-[1.15]" style={{ color: "var(--au-dim)" }}>
                    <span className="truncate">
                      {m.squad}/{settings.maxSquad}
                      <span className="sr-only"> players</span>
                    </span>
                    {showMax && (
                      <span data-max-bid="" className="truncate font-bold text-amber-200/95" aria-label={maxBidWords(m.maxBid, m.slots, settings.unit)}>
                        {maxBidWords(m.maxBid, m.slots, settings.unit, true)}
                      </span>
                    )}
                  </span>
                </p>
              ) : (
                <>
                  <p className="auction-num mt-[0.2em] text-[clamp(0.95rem,1.7vw,2rem)] font-extrabold leading-tight">
                    <Amount value={m.left} unit={settings.unit} />
                  </p>
                  <p className="text-[clamp(0.6rem,0.85vw,0.95rem)]" style={{ color: "var(--au-dim)" }}>
                    {m.squad}/{settings.maxSquad} players
                    {showMax && (
                      <>
                        {" · "}
                        <span data-max-bid="" className="whitespace-nowrap font-bold text-amber-200/95">
                          {maxBidWords(m.maxBid, m.slots, settings.unit, true)}
                        </span>
                      </>
                    )}
                  </p>
                </>
              )}
              {pre.length > 0 && (
                <p className={`mt-[0.15em] ${compact ? "line-clamp-1" : "line-clamp-2"} text-[clamp(0.6rem,0.85vw,0.95rem)] font-semibold leading-snug text-amber-200/90`} title={`Pre-selected: ${pre.join(", ")}`}>
                  <span className="sr-only">Pre-selected: </span>
                  {preLine(pre)}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    );
  }
  return (
    <ul className={`space-y-2 ${className}`}>
      {rows.map(({ t, m, pre }) => {
        const leads = lot?.team === t.id;
        const mine = me === t.id;
        const used = t.purse > 0 ? Math.min(100, Math.round((m.spent / t.purse) * 100)) : 0;
        const body = (
          <>
            <TeamMark code={auction.code} team={t} size={38} />
            <div className="min-w-0 flex-1 text-left">
              <p className="flex items-center gap-2 truncate text-[15px] font-bold">
                <span className="truncate">{t.name}</span>
                {mine && <span className="rounded-full bg-white/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">You</span>}
                {leads && (
                  <span className="rounded-full px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider" style={{ background: t.color, color: "#fff" }}>
                    Leading
                  </span>
                )}
              </p>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10" aria-hidden>
                <div className="h-full rounded-full" style={{ width: `${used}%`, background: t.color }} />
              </div>
              <p className="mt-1 break-words text-[12px] [overflow-wrap:anywhere]" style={{ color: "var(--au-dim)" }}>
                {m.squad}/{settings.maxSquad} players{m.needed > 0 ? ` · needs ${m.needed} more` : ""}
                {showMax && (
                  <>
                    {" · "}
                    <span data-max-bid="" className="whitespace-nowrap font-bold text-amber-200/95">
                      {maxBidWords(m.maxBid, m.slots, settings.unit, true)}
                    </span>
                  </>
                )}
                {ownerText(t.owner, cards?.owners[t.id], cards?.ownerPlays.includes(t.id) ?? false)}
              </p>
              {pre.length > 0 && (
                <p className="mt-0.5 line-clamp-2 break-words text-[12px] font-semibold leading-snug text-amber-200/90 [overflow-wrap:anywhere]">
                  <span className="sr-only">Pre-selected: </span>
                  {preLine(pre)}
                </p>
              )}
            </div>
            <div className="shrink-0 text-right">
              <p className="text-[15px] font-extrabold">
                <Amount value={m.left} unit={settings.unit} />
              </p>
              <p className="text-[11px]" style={{ color: "var(--au-dim)" }}>
                left
              </p>
            </div>
          </>
        );
        const cls = `auction-panel flex w-full items-center gap-3 px-3 py-2.5 ${mine ? "ring-1 ring-white/40" : ""}`;
        return (
          <li key={t.id}>
            {onPick ? (
              <button type="button" onClick={() => onPick(t.id)} className={`${cls} text-left active:scale-[0.99]`} style={leads ? { borderColor: t.color } : undefined}>
                {body}
              </button>
            ) : (
              <div className={cls} style={leads ? { borderColor: t.color } : undefined}>
                {body}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
