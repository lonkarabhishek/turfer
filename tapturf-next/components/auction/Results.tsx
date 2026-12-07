"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowRight, Check, Copy, Image as ImageIcon, Share2, Trophy } from "lucide-react";
import { money, squadOf, teamMoney, topBuys, totals } from "@/lib/auction/rules";
import { squadText } from "@/lib/auction/report";
import { OWNER_ROW, playingOwner } from "@/lib/auction/tags";
import type { Auction, Player, Team } from "@/lib/auction/types";
import { OwnerLine } from "./OwnerTag";
import { CardRow, MedalPhoto, usePlayerCards } from "./PlayerCard";
import { Amount, BigAmount, PlayerPhoto, RoleBadge, TeamMark, teamOf } from "./ui";
import type { LiveAuction } from "./useAuction";
import { Downloads } from "./results/Downloads";
import { HistoryList } from "./results/HistoryList";
import { PosterSheet, type PosterPick } from "./results/Posters";
import { useHistory } from "./results/useHistory";
import { EventLogo } from "@/components/logo/EventLogo";

/**
 * What an auction leaves behind: the headline numbers, every squad, the
 * dearest buys, who went unsold, posters to share, the reports to
 * download and the whole history. Shown to everyone once the auction is
 * done (the watch page) and to the organiser on the desk (with `secret`,
 * which adds the way on to a tournament). It reads only `live.auction`,
 * so it is right part-way through an auction too ("Results so far").
 * Every number is from lib/auction/rules.ts, the same sums the reports
 * use. It sits inside the page's own dark stage and lays itself out by
 * the room it is given (container queries), not by the window.
 */

const noStore = () => () => {};
/** Whether this browser has a share sheet (known only in the browser). */
const useCanShare = () =>
  useSyncExternalStore(
    noStore,
    () => typeof navigator !== "undefined" && typeof navigator.share === "function",
    () => false,
  );

export function Results({ live, secret }: { live: LiveAuction; secret?: string | null }) {
  const { auction } = live;
  const unit = auction.settings.unit;
  const all = totals(auction);
  const buys = topBuys(auction, 10);
  const top = buys[0] ?? null;
  const topTeam = top ? teamOf(auction, top.team) : null;
  const done = auction.status === "done";
  const unsold = auction.players.filter((p) => p.status === "unsold");
  const [poster, setPoster] = useState<PosterPick | null>(null);
  const history = useHistory(auction.code, auction.rev);
  const canShare = useCanShare();

  return (
    <div className="@container">
      <section aria-labelledby="au-results-title" className="auction-panel relative overflow-hidden p-4 @xl:p-6">
        <div aria-hidden className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(80% 120% at 0% 0%, rgba(245, 196, 81, 0.16), transparent 62%)" }} />
        <div className="relative flex flex-col gap-3 @xl:flex-row @xl:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            {(auction.logo ?? 0) > 0 ? (
              <EventLogo kind="auction" code={auction.code} v={auction.logo} name={auction.name} size={48} />
            ) : (
              <span className="auction-gold-fill inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full">
                <Trophy className="h-6 w-6" aria-hidden />
              </span>
            )}
            <div className="min-w-0">
              <p className="auction-gold text-[13px] font-extrabold uppercase tracking-[0.2em]">{done ? "Auction complete" : "Results so far"}</p>
              <h2 id="au-results-title" className="break-words text-xl font-extrabold leading-tight tracking-tight @xl:text-2xl">
                {auction.name}
              </h2>
            </div>
          </div>
          <button type="button" onClick={() => setPoster("all")} className="auction-gold-fill inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-full px-5 text-[15px] font-bold active:scale-[0.99]">
            <ImageIcon className="h-[18px] w-[18px]" aria-hidden />
            All teams poster
          </button>
        </div>

        <dl className="relative mt-4 grid grid-cols-2 gap-2 @xl:grid-cols-3 @3xl:grid-cols-[repeat(3,minmax(0,1fr))_minmax(0,2.1fr)]">
          <Tile label="Players sold">
            <span className="auction-num text-[26px] font-black leading-none @xl:text-3xl">{all.sold}</span>
            {all.pre > 0 && <span className="mt-1 block text-[12px] font-semibold text-amber-200/90">and {all.pre} pre-selected</span>}
          </Tile>
          <Tile label="Unsold">
            <span className="auction-num text-[26px] font-black leading-none @xl:text-3xl">{all.unsold}</span>
          </Tile>
          <Tile label="Spent in all" wide>
            <BigAmount value={all.spent} unit={unit} className="text-[26px] @xl:text-3xl" />
          </Tile>
          <div className="col-span-2 rounded-2xl border border-white/10 bg-white/[0.045] p-3 @xl:col-span-3 @3xl:col-span-1">
            <dt className="auction-label">Dearest buy</dt>
            <dd className="mt-1.5">
              {top ? (
                <div className="flex items-center gap-3">
                  <PlayerPhoto code={auction.code} player={top} size={48} rounded="rounded-full" />
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-[16px] font-extrabold leading-tight">{top.name}</p>
                    {topTeam && (
                      <p className="mt-1 flex items-start gap-1.5 text-[13px] font-semibold leading-tight text-white/80">
                        <TeamMark code={auction.code} team={topTeam} size={18} className="!text-[8px]" />
                        <span className="min-w-0 break-words pt-px">{topTeam.name}</span>
                      </p>
                    )}
                  </div>
                  <BigAmount value={top.price} unit={unit} className="shrink-0 text-[24px] @xl:text-[28px]" />
                </div>
              ) : (
                <p className="text-[14px]" style={{ color: "var(--au-dim)" }}>
                  No player has been sold yet.
                </p>
              )}
            </dd>
          </div>
        </dl>
      </section>

      {secret && done && <NextStep auction={auction} />}

      <div className="mt-4 grid gap-4 @4xl:grid-cols-[minmax(0,1fr)_21.5rem] @4xl:items-start">
        <section aria-labelledby="au-squads-title" className="min-w-0">
          <SectionHead id="au-squads-title" title="Squads" note={`${auction.teams.length} teams`} />
          <ul className="grid gap-3 @xl:grid-cols-2 @4xl:grid-cols-1 @5xl:grid-cols-2">
            {auction.teams.map((t) => (
              <li key={t.id} className="min-w-0">
                <SquadCard auction={auction} team={t} canShare={canShare} onPoster={() => setPoster(t.id)} />
              </li>
            ))}
          </ul>
        </section>

        <div className="grid min-w-0 gap-4">
          <section aria-labelledby="au-top-title" className="auction-panel p-4">
            <SectionHead id="au-top-title" title="Top buys" note={buys.length ? `The ${buys.length === 1 ? "dearest" : `${buys.length} dearest`}` : ""} inside />
            {buys.length === 0 ? (
              <p className="text-sm" style={{ color: "var(--au-dim)" }}>
                The dearest buys will show here as players are sold.
              </p>
            ) : (
              <ol className="divide-y divide-white/5">
                {buys.map((p, i) => (
                  <TopBuy key={p.id} auction={auction} player={p} rank={i + 1} />
                ))}
              </ol>
            )}
          </section>

          {(unsold.length > 0 || all.upcoming > 0) && <Unsold auction={auction} unsold={unsold} upcoming={all.upcoming} done={done} />}

          <Downloads auction={auction} history={history} />
        </div>
      </div>

      <HistoryList auction={auction} history={history} className="mt-4" />

      {poster !== null && <PosterSheet auction={auction} pick={poster} onPick={setPoster} onClose={() => setPoster(null)} />}
    </div>
  );
}

/** One headline number. `wide` takes the whole row on a phone, its number beside its label. */
function Tile({ label, wide = false, children }: { label: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <div className={`min-w-0 rounded-2xl border border-white/10 bg-white/[0.045] px-3 py-3 ${wide ? "col-span-2 flex items-center justify-between gap-3 @xl:col-span-1 @xl:block" : ""}`}>
      <dt className="auction-label">{label}</dt>
      <dd className={`min-w-0 ${wide ? "@xl:mt-2" : "mt-2"}`}>{children}</dd>
    </div>
  );
}

function SectionHead({ id, title, note, inside = false }: { id: string; title: string; note?: string; inside?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 ${inside ? "mb-2" : "mb-2.5 px-1"}`}>
      <h2 id={id} className="text-[17px] font-extrabold leading-tight tracking-tight">
        {title}
      </h2>
      {note && (
        <p className="shrink-0 text-[12px]" style={{ color: "var(--au-dim)" }}>
          {note}
        </p>
      )}
    </div>
  );
}

/** For the organiser, once it is over: on to a tournament with these teams. */
function NextStep({ auction }: { auction: Auction }) {
  const t = auction.tournament ?? null;
  return (
    <section aria-labelledby="au-next-title" className="auction-panel mt-4 flex flex-col gap-3 p-4 @2xl:flex-row @2xl:items-center">
      <div className="min-w-0 flex-1">
        <h2 id="au-next-title" className="text-[17px] font-extrabold leading-tight">
          Take these teams into a tournament
        </h2>
        <p className="mt-1 break-words text-[13px] leading-snug text-white/75">
          {t ? `This auction is for ${t.name}. You can also start another TapTurf tournament with these teams.` : "Start a TapTurf tournament with these teams: fixtures, a points table and live scoring."}
        </p>
      </div>
      <div className="flex shrink-0 flex-col gap-2 @md:flex-row">
        {t && (
          <Link href={`/tournament/${t.code}`} prefetch={false} className="inline-flex min-h-[48px] min-w-0 items-center justify-center gap-2 rounded-full bg-white px-5 py-2 text-[15px] font-bold leading-tight text-slate-900 hover:bg-white/90 @2xl:max-w-[19rem]">
            <Trophy className="h-[18px] w-[18px] shrink-0" aria-hidden />
            <span className="min-w-0 break-words">Open {t.name}</span>
          </Link>
        )}
        <Link
          href={`/tournament/new?auction=${auction.code}`}
          prefetch={false}
          className={`inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full px-5 text-[15px] font-bold ${t ? "border border-white/20 bg-white/5 text-white hover:bg-white/10" : "bg-white text-slate-900 hover:bg-white/90"}`}
        >
          {t ? "Start another" : "Start a tournament"}
          <ArrowRight className="h-[18px] w-[18px]" aria-hidden />
        </Link>
      </div>
    </section>
  );
}

const SQUAD_SHOWN = 12;

/** One team: its money, its players, and its poster, text and share. */
function SquadCard({ auction, team, canShare, onPoster }: { auction: Auction; team: Team; canShare: boolean; onPoster: () => void }) {
  const unit = auction.settings.unit;
  const m = teamMoney(team, auction.players, auction.settings);
  const squad = squadOf(auction, team.id);
  const used = team.purse > 0 ? Math.max(0, Math.min(100, (m.spent / team.purse) * 100)) : 0;
  const [all, setAll] = useState(false);
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  const cards = usePlayerCards();
  const ownerTag = cards?.owners[team.id];
  const ownerPlays = cards?.ownerPlays.includes(team.id) ?? false;
  const shown = all || squad.length <= SQUAD_SHOWN ? squad : squad.slice(0, SQUAD_SHOWN - 1);
  // An owner who also plays is one of the squad: first on the list (or marked on their own row), with no price.
  const po = playingOwner(team.owner, ownerPlays, squad);
  const ownerRow = po && po.player === null ? po : null;
  const text = () => squadText(auction, team, (n) => money(n, unit), ownerPlays);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(null), 2500);
    return () => clearTimeout(t);
  }, [copied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text());
      setCopied("yes");
    } catch {
      setCopied("no");
    }
  };

  const share = () => {
    navigator.share({ title: `${team.name} squad`, text: text() }).catch(() => {
      /* closed the share sheet */
    });
  };

  return (
    <article aria-label={`${team.name} squad`} className="auction-panel relative flex h-full flex-col overflow-hidden">
      <span aria-hidden className="absolute inset-x-0 top-0 h-1" style={{ background: team.color }} />
      <div className="px-4 pt-5">
        <div className="flex items-center gap-3">
          <TeamMark code={auction.code} team={team} size={48} />
          <div className="min-w-0 flex-1">
            <h3 className="break-words text-[18px] font-extrabold leading-tight tracking-tight">{team.name}</h3>
            <OwnerLine owner={team.owner} tag={ownerTag} plays={ownerPlays} />
          </div>
          <p className="shrink-0 text-right leading-none">
            <span className="auction-num text-[22px] font-black">{m.squad}</span>
            <span className="auction-num text-[14px] font-bold text-white/60">/{auction.settings.maxSquad}</span>
            <span className="mt-1 block text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--au-dim)" }}>
              players
            </span>
          </p>
        </div>
        <div className="mt-3 flex items-baseline justify-between gap-3 text-[13px]">
          <p style={{ color: "var(--au-dim)" }}>
            Spent <Amount value={m.spent} unit={unit} className="text-[15px] font-extrabold text-white" />
          </p>
          <p style={{ color: "var(--au-dim)" }}>
            <Amount value={m.left} unit={unit} className="text-[15px] font-extrabold text-white" /> left
          </p>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10" role="img" aria-label={`${Math.round(used)}% of the purse used`}>
          <div className="h-full rounded-full" style={{ width: `${used}%`, background: team.color }} />
        </div>
      </div>

      <div className="flex-1 px-2 pt-2">
        {squad.length === 0 && !ownerRow ? (
          <p className="px-2 py-4 text-sm" style={{ color: "var(--au-dim)" }}>
            No players yet.
          </p>
        ) : (
          <ol className="divide-y divide-white/5">
            {ownerRow && (
              <li data-owner-row="" className="flex items-center gap-2.5 px-2 py-2">
                <span className="w-5 shrink-0" aria-hidden />
                <span aria-hidden className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full text-[13px] font-extrabold text-white ring-1 ring-white/20" style={{ background: team.color }}>
                  {ownerRow.name.slice(0, 1).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="break-words text-[14.5px] font-bold leading-tight">{ownerRow.name}</p>
                  <p className="mt-1">
                    <span className="rounded-full border border-white/20 bg-white/10 px-2 py-0.5 text-[11px] font-bold tracking-wide text-white/85">{OWNER_ROW.plays}</span>
                  </p>
                </div>
              </li>
            )}
            {shown.map((p, i) => (
              <li key={p.id}>
                <CardRow player={p} className="flex items-center gap-2.5 px-2 py-2">
                  <span className="auction-num w-5 shrink-0 text-right text-[12px] font-bold text-white/45">{i + 1}</span>
                  <MedalPhoto code={auction.code} player={p} size={34} rounded="rounded-full" />
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-[14.5px] font-bold leading-tight">{p.name}</p>
                    {(p.role || p.retained || po?.player === p.id) && (
                      <p className="mt-1 flex flex-wrap items-center gap-1.5">
                        <RoleBadge role={p.role} long />
                        {po?.player === p.id && <span data-owner-row="" className="rounded-full border border-white/20 bg-white/10 px-2 py-0.5 text-[11px] font-bold tracking-wide text-white/85">{OWNER_ROW.tag}</span>}
                        {p.retained && <span className="rounded-full border border-amber-300/50 bg-amber-300/10 px-2 py-0.5 text-[11px] font-bold tracking-wide text-amber-200">pre-selected</span>}
                      </p>
                    )}
                  </div>
                  <Amount value={p.price} unit={unit} className="shrink-0 text-[14.5px] font-extrabold" />
                </CardRow>
              </li>
            ))}
          </ol>
        )}
        {squad.length > SQUAD_SHOWN && (
          <button type="button" aria-expanded={all} onClick={() => setAll((v) => !v)} className="mx-2 mt-1 inline-flex min-h-[44px] items-center text-[13px] font-semibold text-white/85 underline decoration-white/30 underline-offset-4">
            {all ? "Show fewer" : `Show all ${squad.length} players`}
          </button>
        )}
      </div>

      <div className="mt-2 flex items-center gap-2 border-t border-white/10 p-3">
        <button type="button" onClick={onPoster} className="auction-gold-fill inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-full px-3 text-[14px] font-bold active:scale-[0.99]">
          <ImageIcon className="h-4 w-4" aria-hidden />
          Poster
        </button>
        <button type="button" onClick={copy} className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-white/15 bg-white/5 px-3 text-[14px] font-semibold text-white/90 hover:bg-white/10">
          {copied === "yes" ? <Check className="h-4 w-4 text-emerald-300" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
          <span aria-live="polite">{copied === "yes" ? "Copied" : copied === "no" ? "Couldn't copy" : "Copy squad"}</span>
        </button>
        {canShare && (
          <button type="button" onClick={share} aria-label={`Share ${team.name}'s squad`} className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white/90 hover:bg-white/10">
            <Share2 className="h-4 w-4" aria-hidden />
          </button>
        )}
      </div>
    </article>
  );
}

/** price / base to one decimal, never rounded up (9 over 4 is "2.2", not "2.3"), so the line never says more than happened. */
const timesWords = (price: number, base: number) => String(Math.floor((price * 10) / base) / 10);

/** One of the dearest buys. "x times base" only from double the base price; a sale at the base price is said plainly. */
function TopBuy({ auction, player, rank }: { auction: Auction; player: Player; rank: number }) {
  const team = teamOf(auction, player.team);
  const price = player.price ?? 0;
  const times = player.base > 0 ? price / player.base : 0;
  const atBase = price === player.base;
  return (
    <li>
      <CardRow player={player} className="flex items-center gap-2.5 py-2.5">
        <span className={`auction-num inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[13px] font-extrabold ${rank === 1 ? "auction-gold-fill" : rank <= 3 ? "bg-white/15 text-white" : "text-white/55"}`}>{rank}</span>
        <MedalPhoto code={auction.code} player={player} size={40} rounded="rounded-full" />
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[15px] font-bold leading-tight">
            <span className="min-w-0 break-words">{player.name}</span>
            <RoleBadge role={player.role} />
          </p>
          {team && (
            <p className="mt-1 flex items-start gap-1.5 text-[12.5px] font-semibold leading-tight text-white/75">
              <TeamMark code={auction.code} team={team} size={16} className="!text-[7px]" />
              <span className="min-w-0 break-words">{team.name}</span>
            </p>
          )}
        </div>
        <div className="shrink-0 text-right">
          <p className={`text-[15px] font-extrabold ${rank === 1 ? "auction-gold" : ""}`}>
            <Amount value={price} unit={auction.settings.unit} />
          </p>
          {times >= 2 ? (
            <p className="mt-0.5 text-[11.5px] font-bold text-amber-200">{timesWords(price, player.base)} times base</p>
          ) : atBase ? (
            <p className="mt-0.5 text-[11.5px]" style={{ color: "var(--au-dim)" }}>
              at base price
            </p>
          ) : null}
        </div>
      </CardRow>
    </li>
  );
}

const UNSOLD_SHOWN = 10;

/** Who went unsold, and how many never came up: still to come while the auction runs, "not put up" once it is over. */
function Unsold({ auction, unsold, upcoming, done }: { auction: Auction; unsold: Player[]; upcoming: number; done: boolean }) {
  const [all, setAll] = useState(false);
  const shown = all || unsold.length <= UNSOLD_SHOWN ? unsold : unsold.slice(0, UNSOLD_SHOWN - 1);
  return (
    <section aria-labelledby="au-unsold-title" className="auction-panel p-4">
      <SectionHead id="au-unsold-title" title={unsold.length > 0 ? "Unsold players" : done ? "Not put up" : "Still to come"} note={unsold.length > 0 ? String(unsold.length) : ""} inside />
      {unsold.length > 0 && (
        <ul className="divide-y divide-white/5">
          {shown.map((p) => (
            <li key={p.id}>
              <CardRow player={p} className="flex items-center gap-2.5 py-2">
                <MedalPhoto code={auction.code} player={p} size={32} rounded="rounded-full" />
                <p className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 text-[14.5px] font-semibold leading-tight text-white/90">
                  <span className="min-w-0 break-words">{p.name}</span>
                  <RoleBadge role={p.role} />
                </p>
                <p className="shrink-0 text-right text-[12px]" style={{ color: "var(--au-dim)" }}>
                  base <Amount value={p.base} unit={auction.settings.unit} className="text-[13px] font-semibold text-white/80" />
                </p>
              </CardRow>
            </li>
          ))}
        </ul>
      )}
      {unsold.length > UNSOLD_SHOWN && (
        <button type="button" aria-expanded={all} onClick={() => setAll((v) => !v)} className="mt-1 inline-flex min-h-[44px] items-center text-[13px] font-semibold text-white/85 underline decoration-white/30 underline-offset-4">
          {all ? "Show fewer" : `Show all ${unsold.length} unsold players`}
        </button>
      )}
      {upcoming > 0 && (
        <p className={`text-[13.5px] text-white/80 ${unsold.length > 0 ? "mt-2 border-t border-white/10 pt-3" : ""}`}>
          <span className="auction-num font-extrabold text-white">{upcoming}</span> {done ? (upcoming === 1 ? "player was not put up for bidding." : "players were not put up for bidding.") : upcoming === 1 ? "player is still to come." : "players are still to come."}
        </p>
      )}
    </section>
  );
}
