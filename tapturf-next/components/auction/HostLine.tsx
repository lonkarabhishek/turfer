"use client";

import Link from "next/link";
import { UserAvatar } from "@/components/account/UserAvatar";
import { NameWithTick } from "@/components/account/VerifiedTick";
import { WithMedal } from "@/components/profile/MedalBadge";
import { HOST_COPY, type AuctionHost } from "@/lib/auction/host";
import { usePlayerCards } from "./PlayerCard";

/**
 * Who organises the auction, under its name on the watch page (the site
 * owner, 10 Dec 2026): their photo with their best medal, "Organised by"
 * and their name and tick, the whole pill a link to /u/<username>, never
 * fetched ahead. Named only when the server could name one
 * (lib/auction/host.ts: a public auction, a public profile right now).
 * The page's first render carries the answer, so nothing moves; the tags
 * read every few minutes carries it again, and a name that is no longer
 * public goes then. Nobody to name: nothing is drawn. On the dark stage.
 */
export function AuctionHostLine({ initial }: { initial: AuctionHost | null }) {
  const read = usePlayerCards()?.host;
  const host = read === undefined ? initial : read;
  if (!host) return null;
  return (
    <Link
      href={`/u/${host.username}`}
      prefetch={false}
      data-auction-host={host.username}
      className="mt-2 inline-flex min-h-[44px] max-w-full items-center gap-2.5 rounded-full border border-white/10 bg-white/5 py-1 pl-1.5 pr-4 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
    >
      <WithMedal badge={host.medal ? { medal: host.medal, medals: host.medals } : null} size={16}>
        <UserAvatar src={host.photo} name={host.name} size={32} className="ring-2 ring-white/20" />
      </WithMedal>
      <span className="min-w-0">
        <span className="block text-[11px] leading-tight" style={{ color: "var(--au-dim)" }}>
          {HOST_COPY.by}
        </span>
        <span className="block truncate text-[14px] font-bold leading-snug text-white">
          <NameWithTick name={host.name} ticked={host.verified} />
        </span>
      </span>
    </Link>
  );
}
