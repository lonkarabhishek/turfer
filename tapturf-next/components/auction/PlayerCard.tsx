"use client";

import { createContext, useCallback, useContext, useEffect, useId, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { Sheet } from "@/components/account/Sheet";
import { MedalArt } from "@/components/profile/MedalArt";
import { WithMedal } from "@/components/profile/MedalBadge";
import { money } from "@/lib/auction/rules";
import type { OwnerTags, PlayerTag, PlayerTags } from "@/lib/auction/tags";
import type { AuctionHost } from "@/lib/auction/host";
import { ROLE_LABEL, type Auction, type Player } from "@/lib/auction/types";
import { medalOf } from "@/lib/profile/playerBadge";
import { readAuctionTags } from "./api";
import { PlayerPhoto, TeamMark, teamOf } from "./ui";

/**
 * A player's card (the site owner, 5 Dec 2026, of the players list: "Let
 * players card here be popable, show their photo ability etc. If tapturf
 * is tagged with username show little medals or something"). Any player
 * row inside <PlayerCards> opens it: the photo large, the role, the note
 * and numbers the organiser or the player gave, and where the player
 * stands in the auction now. A player tagged with a TapTurf profile that
 * is public right now also shows that profile's best medal, how many it
 * has, and a link to it.
 *
 * The tags are one small read for the whole page (a shared copy, a minute
 * at the CDN), taken a moment after the page is up, again when the list
 * gains or loses a player, and every five minutes while it is on screen;
 * the card itself reads nothing.
 */

type Cards = { tags: PlayerTags; owners: OwnerTags; /** The ids of the teams whose owner also plays. */ ownerPlays: number[]; /** Who organises the auction, when that can be said (lib/auction/host.ts); undefined until it is read. */ host: AuctionHost | null | undefined; show: (id: number) => void };
const Ctx = createContext<Cards | null>(null);
/** null outside <PlayerCards>: rows are then plain, as before. */
export const usePlayerCards = () => useContext(Ctx);

const TAGS_AFTER_MS = 800;
const TAGS_EVERY_MS = 5 * 60_000;

export function PlayerCards({ auction, children }: { auction: Auction; children: ReactNode }) {
  const { code } = auction;
  const listed = auction.players.length;
  const [tags, setTags] = useState<PlayerTags>({});
  const [owners, setOwners] = useState<OwnerTags>({});
  const [ownerPlays, setOwnerPlays] = useState<number[]>([]);
  const [host, setHost] = useState<AuctionHost | null | undefined>(undefined);
  const [open, setOpen] = useState<number | null>(null);
  useEffect(() => {
    let off = false;
    const load = () => {
      if (document.visibilityState === "hidden") return;
      void readAuctionTags(code).then((t) => {
        if (off || !t) return;
        setTags(t.players);
        setOwners(t.owners);
        setOwnerPlays(t.plays);
        if (t.host !== undefined) setHost(t.host);
      });
    };
    const first = setTimeout(load, TAGS_AFTER_MS);
    const again = setInterval(load, TAGS_EVERY_MS);
    return () => {
      off = true;
      clearTimeout(first);
      clearInterval(again);
    };
  }, [code, listed]);
  const show = useCallback((id: number) => setOpen(id), []);
  const value = useMemo(() => ({ tags, owners, ownerPlays, host, show }), [tags, owners, ownerPlays, host, show]);
  const player = open !== null ? (auction.players.find((p) => p.id === open) ?? null) : null;
  return (
    <Ctx.Provider value={value}>
      {children}
      {player && <PlayerCard auction={auction} player={player} tag={tags[player.id] ?? null} onClose={() => setOpen(null)} />}
    </Ctx.Provider>
  );
}

/**
 * A player's small photo in a list, wearing their best TapTurf medal when they are tagged with a public profile
 * that has one. Outside <PlayerCards>, or for anyone else: the photo alone.
 */
export function MedalPhoto({ code, player, size, rounded = "rounded-xl" }: { code: string; player: Pick<Player, "id" | "name" | "photo">; size: number; rounded?: string }) {
  const tag = usePlayerCards()?.tags[player.id];
  return (
    <WithMedal badge={tag?.medal ? { medal: tag.medal, medals: tag.medals } : null} size={size >= 40 ? 16 : 14}>
      <PlayerPhoto code={code} player={player} size={size} rounded={rounded} />
    </WithMedal>
  );
}

/** A list row that opens its player's card on a tap. Outside <PlayerCards> it is the plain row it always was. */
export function CardRow({ player, className = "", children }: { player: Pick<Player, "id">; className?: string; children: ReactNode }) {
  const cards = usePlayerCards();
  if (!cards) return <div className={className}>{children}</div>;
  return (
    <button type="button" onClick={() => cards.show(player.id)} className={`${className} w-full rounded-xl text-left transition hover:bg-white/5 active:scale-[0.99]`}>
      {children}
    </button>
  );
}

/** Where the player stands in the auction now, in one line, and the team it concerns. */
function standing(a: Auction, p: Player): { line: string; tone: "gold" | "team" | "plain" } {
  const unit = a.settings.unit;
  const team = teamOf(a, p.team);
  if (a.lot?.player === p.id) return { line: a.lot.bid !== null ? `On the block now · highest bid ${money(a.lot.bid, unit)}` : `On the block now · base price ${money(p.base, unit)}`, tone: "gold" };
  if (p.status === "sold" && team) {
    if (p.retained) return { line: `Pre-selected for ${team.name}${(p.price ?? 0) > 0 ? ` · ${money(p.price ?? 0, unit)}` : ""}`, tone: "team" };
    return { line: `Sold to ${team.name} for ${money(p.price ?? 0, unit)}`, tone: "team" };
  }
  if (p.status === "unsold") return { line: `Unsold · base price ${money(p.base, unit)}`, tone: "plain" };
  return { line: `${a.status === "done" ? "Did not come up" : "Still to come"} · base price ${money(p.base, unit)}`, tone: "plain" };
}

function PlayerCard({ auction, player, tag, onClose }: { auction: Auction; player: Player; tag: PlayerTag | null; onClose: () => void }) {
  const uid = useId();
  const title = `${uid}-name`;
  const team = teamOf(auction, player.team);
  const where = standing(auction, player);
  const medal = tag ? medalOf(tag.medal) : null;
  const s = player.stats;
  const all: [string, number | undefined][] = [
    ["Matches", s.matches],
    ["Runs", s.runs],
    ["Wickets", s.wickets],
  ];
  const numbers = all.filter((n): n is [string, number] => n[1] !== undefined);
  return (
    <Sheet labelledBy={title} onClose={onClose}>
      <div className="flex items-start gap-4">
        <div className="relative shrink-0">
          <PlayerPhoto code={auction.code} player={player} size={116} rounded="rounded-3xl" className="ring-1 ring-primary-200" />
          {medal && (
            <span className="absolute -bottom-2 -right-2 inline-flex h-11 w-11 items-center justify-center rounded-full bg-white shadow-md ring-1 ring-primary-200" title={`${medal.name} medal on TapTurf`}>
              <MedalArt art={medal.art} size={36} />
            </span>
          )}
        </div>
        <div className="min-w-0 flex-1 pt-1">
          <h2 id={title} className="break-words font-display text-[24px] leading-[1.1] tracking-tight text-primary-900">
            {player.name}
          </h2>
          <p className="mt-2 flex flex-wrap gap-1.5">
            {player.role && <span className="rounded-full bg-primary-900 px-2.5 py-1 text-[12px] font-bold text-white">{ROLE_LABEL[player.role]}</span>}
            {player.set && <span className="rounded-full bg-primary-100 px-2.5 py-1 text-[12px] font-semibold text-primary-700">{player.set}</span>}
          </p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="-mr-2 -mt-1 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-primary-500 hover:bg-primary-100 hover:text-primary-900">
          <X className="h-5 w-5" aria-hidden />
        </button>
      </div>

      <p className={`mt-5 flex items-center gap-2.5 rounded-2xl px-3.5 py-3 text-[15px] font-semibold leading-snug ${where.tone === "gold" ? "bg-amber-50 text-amber-900" : "bg-primary-50 text-primary-900"}`}>
        {where.tone === "team" && team && <TeamMark code={auction.code} team={team} size={32} />}
        <span className="min-w-0 break-words">{where.line}</span>
      </p>

      {s.note && <p className="mt-4 break-words text-[16px] leading-relaxed text-primary-800">&ldquo;{s.note}&rdquo;</p>}

      {numbers.length > 0 && (
        <dl className="mt-4 grid gap-2" style={{ gridTemplateColumns: `repeat(${numbers.length}, minmax(0, 1fr))` }}>
          {numbers.map(([label, n]) => (
            <div key={label} className="rounded-2xl border border-primary-200 px-3 py-2.5 text-center">
              <dd className="text-[24px] font-extrabold tabular-nums leading-none text-primary-900">{n}</dd>
              <dt className="mt-1 text-[11px] font-bold uppercase tracking-[0.12em] text-primary-500">{label}</dt>
            </div>
          ))}
        </dl>
      )}

      {!s.note && numbers.length === 0 && !player.role && <p className="mt-4 text-[14px] leading-snug text-primary-500">No details were added for this player.</p>}

      {tag && (
        <Link href={`/u/${tag.u}`} prefetch={false} className="mt-4 flex items-center gap-3 rounded-2xl border border-primary-200 px-3.5 py-3 hover:border-accent-400">
          {medal ? <MedalArt art={medal.art} size={44} /> : <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary-100 text-[15px] font-bold text-primary-700">@</span>}
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px] font-bold text-primary-900">{medal ? medal.name : `@${tag.u}`}</span>
            <span className="block truncate text-[13px] text-primary-600">{medal ? `${tag.medals} ${tag.medals === 1 ? "medal" : "medals"} on TapTurf · @${tag.u}` : "On TapTurf"}</span>
          </span>
          <span className="shrink-0 text-[13px] font-semibold text-accent-700">Profile</span>
        </Link>
      )}

      <button type="button" onClick={onClose} className="mt-5 inline-flex min-h-[48px] w-full items-center justify-center rounded-full border-2 border-primary-200 px-6 text-[15px] font-semibold text-primary-800 hover:border-primary-400">
        Close
      </button>
    </Sheet>
  );
}
