"use client";

import Link from "next/link";
import { CalendarClock, ChevronRight, Gavel, Shield, UserCheck } from "lucide-react";
import {
  AUCTIONS_TITLE,
  OWNER_BID_NOTE,
  auctionAction,
  auctionDay,
  auctionHolds,
  auctionHref,
  auctionPageHref,
  orderAuctions,
  ownerLine,
  playerAs,
  playerLine,
  roleChips,
  statusWord,
  waitingLine,
  type MyAuction,
} from "@/lib/me/home";

/**
 * "Auctions" on the Me tab's Matches (the site owner, 6 Dec 2026: "In the
 * Me tab show Auctions if the person is tagged in one, show him nicely. If
 * organiser show him that nicely as well"): the auctions this account
 * started, the ones where a team's owner is tagged with its username (the
 * site owner the same day: "for auction team owners give them taggable
 * option") and the ones where a player on the list carries its username,
 * from GET /api/me/home (lib/me/home.ts has the shape, the order and every
 * word). A live one leads. An organiser sees what the auction holds and
 * how many registrations wait for a yes, and goes to the desk; a team's
 * owner sees their team, its money and its squad (the bidding link is
 * still the organiser's to send, and the card says so); a player
 * sees the name they are listed under and what became of them (their team
 * and price once sold), and goes to the auction's page. Someone who is
 * more than one sees each. Draws nothing for someone in no auction.
 */

const STATUS_TONE: Record<MyAuction["status"], string> = {
  setup: "bg-primary-100 text-primary-700",
  live: "bg-hot-500 text-white",
  done: "bg-sky-100 text-sky-800",
};

export function MyAuctions({ auctions, now, className = "" }: { auctions: MyAuction[]; now: number; className?: string }) {
  if (auctions.length === 0) return null;
  const list = orderAuctions(auctions, now);
  return (
    <section aria-labelledby="my-auctions" className={className} data-my-auctions>
      <h2 id="my-auctions" className="mb-2 flex items-center gap-2 text-[17px] font-bold text-primary-900">
        <Gavel className="h-[18px] w-[18px] text-accent-600" aria-hidden />
        {AUCTIONS_TITLE}
      </h2>
      <ul className="space-y-3">
        {list.map((a) => (
          <AuctionRow key={a.code} a={a} now={now} />
        ))}
      </ul>
    </section>
  );
}

function AuctionRow({ a, now }: { a: MyAuction; now: number }) {
  const live = a.status === "live";
  const day = auctionDay(a, now);
  const waiting = waitingLine(a);
  const as = playerAs(a);
  const became = playerLine(a);
  const owns = ownerLine(a);
  const desk = a.organiser && a.status !== "done";
  return (
    <li data-auction={a.code} data-auction-status={a.status} className={`overflow-hidden rounded-2xl border bg-white ${live ? "border-hot-500/50 shadow-card" : "border-primary-200"}`}>
      <Link href={auctionHref(a)} prefetch={false} className="flex items-start gap-3 px-4 py-3 hover:bg-primary-50 focus-neon">
        <span className={`mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl border ${live ? "border-hot-500/40 bg-hot-500/10" : "border-accent-500/30 bg-accent-50"}`} aria-hidden>
          <Gavel className={`h-5 w-5 ${live ? "text-hot-600" : "text-accent-600"}`} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-start justify-between gap-2">
            <span className="min-w-0 text-[15px] font-semibold leading-snug text-primary-900 [overflow-wrap:anywhere]">{a.name}</span>
            <span className={`mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${STATUS_TONE[a.status]}`}>
              {live && <span className="h-1.5 w-1.5 rounded-full bg-white motion-safe:animate-pulse" aria-hidden />}
              {statusWord(a)}
            </span>
          </span>
          <span className="mt-1 flex flex-wrap gap-1.5">
            {roleChips(a).map((c) => (
              <span key={c} className="rounded-full bg-accent-50 px-2 py-0.5 text-[11px] font-semibold text-accent-800">
                {c}
              </span>
            ))}
          </span>
          {day && (
            <span className="mt-1.5 flex items-center gap-1.5 text-[14px] font-semibold leading-snug text-primary-900">
              <CalendarClock className="h-4 w-4 shrink-0 text-accent-600" aria-hidden />
              {day}
            </span>
          )}
          {a.owner && owns && (
            <span data-auction-owner="" className="mt-1.5 block rounded-xl bg-primary-50 px-3 py-2">
              <span className="flex items-center gap-1.5 text-[14px] font-semibold leading-snug text-primary-900">
                {a.owner.teamColor ? <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: a.owner.teamColor }} aria-hidden /> : <Shield className="h-4 w-4 shrink-0 text-accent-600" aria-hidden />}
                <span className="min-w-0 [overflow-wrap:anywhere] tabular-nums">{owns}</span>
              </span>
              {a.status !== "done" && <span className="block text-[12px] leading-snug text-primary-500">{OWNER_BID_NOTE}</span>}
            </span>
          )}
          {a.player && (
            <span className="mt-1.5 block rounded-xl bg-primary-50 px-3 py-2">
              <span className="flex items-center gap-1.5 text-[14px] font-semibold leading-snug text-primary-900">
                {a.player.teamColor ? <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: a.player.teamColor }} aria-hidden /> : <UserCheck className="h-4 w-4 shrink-0 text-accent-600" aria-hidden />}
                {became}
              </span>
              {as && <span className="block text-[12px] leading-snug text-primary-500">{as}</span>}
            </span>
          )}
          {waiting && <span className="mt-1.5 block text-[14px] font-semibold leading-snug text-hot-600">{waiting}</span>}
          <span className="mt-1 block text-[12px] leading-snug text-primary-500 tabular-nums">{auctionHolds(a)}</span>
        </span>
        <ChevronRight className="mt-2.5 h-5 w-5 shrink-0 text-primary-400" aria-hidden />
      </Link>
      <div className="flex flex-wrap items-center gap-x-1 gap-y-1 border-t border-primary-100 px-2 py-1">
        <Link href={auctionHref(a)} prefetch={false} className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-3.5 text-[14px] font-bold focus-neon ${live ? "bg-hot-500 text-white hover:bg-hot-600" : "text-accent-700 hover:bg-accent-50"}`}>
          {auctionAction(a)}
        </Link>
        {/* Its organiser goes to the desk above; this is the page everyone else sees. */}
        {desk && (
          <Link href={auctionPageHref(a)} prefetch={false} className="inline-flex min-h-[44px] items-center rounded-full px-3 text-[13px] font-semibold text-primary-700 hover:bg-primary-50 focus-neon">
            See its page
          </Link>
        )}
      </div>
    </li>
  );
}
