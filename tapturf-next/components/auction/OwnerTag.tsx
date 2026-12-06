"use client";

import Link from "next/link";
import { MedalArt } from "@/components/profile/MedalArt";
import { PLAYS_WORD, ownerWords, type PlayerTag } from "@/lib/auction/tags";
import { medalOf } from "@/lib/profile/playerBadge";

/**
 * A team's owner as followers read it: the name the organiser typed and,
 * when the owner is tagged with a TapTurf profile that is public right now
 * (lib/auction/tags.ts OwnerTags), "@username" with that profile's best
 * medal. On the dark stage.
 */

/** In a row that is itself a button: plain words, no link. " · Asha (@asha_rao)", and ", also plays" when the owner does. */
export function ownerText(owner: string | null, tag: PlayerTag | null | undefined, plays = false): string {
  const w = ownerWords(owner, tag, plays);
  if (!w) return "";
  return ` · ${w.name && w.handle ? `${w.name} (${w.handle})` : (w.name ?? w.handle)}${w.plays ? `, ${PLAYS_WORD}` : ""}`;
}

/** On a squad's card: "Owner: Asha @asha_rao", the handle a link to the profile. Nothing with neither. */
export function OwnerLine({ owner, tag, plays = false }: { owner: string | null; tag: PlayerTag | null | undefined; plays?: boolean }) {
  const w = ownerWords(owner, tag, plays);
  if (!w) return null;
  const medal = tag ? medalOf(tag.medal) : null;
  return (
    <p data-owner-line="" className="flex flex-wrap items-center gap-x-1.5 break-words text-[13px] leading-snug" style={{ color: "var(--au-dim)" }}>
      <span>
        Owner{w.name ? ": " : ""}
        {w.name && <span className="font-semibold text-white/80">{w.name}</span>}
      </span>
      {w.handle && w.href && (
        <Link href={w.href} prefetch={false} title={medal && tag ? `${medal.name} medal, ${tag.medals} earned` : undefined} className="inline-flex min-h-[28px] items-center gap-1 font-semibold text-emerald-300 underline-offset-2 hover:underline">
          {medal && <MedalArt art={medal.art} size={18} />}
          {w.handle}
        </Link>
      )}
      {w.plays && (
        <span data-owner-plays="" className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-semibold text-white/80">
          {PLAYS_WORD}
        </span>
      )}
    </p>
  );
}
