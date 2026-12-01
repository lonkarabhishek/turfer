"use client";

import Link from "next/link";
import { ArrowUpRight, Heart, History } from "lucide-react";
import { HomeTurfTile } from "@/components/home/HomeTurfTile";
import { MY_TURFS_COPY as C, SAVED_PATH, recentsToShow, type SavedTurf } from "@/lib/myTurfs/store";
import { tileOf } from "@/lib/myTurfs/tile";
import { useMyTurfs } from "./useMyTurfs";

/**
 * "Your favourites" and "Recently viewed" on the home page: this browser's
 * own lists (lib/myTurfs/store.ts), the home's own tiles in the home's own
 * strip. Nothing is drawn on the server or for someone with neither list,
 * and it sits below the first screen, so its arrival moves nothing in view.
 */
const SHOWN = 8;

function Strip({ id, title, caption, icon, turfs, more }: { id: string; title: string; caption: string; icon: React.ReactNode; turfs: SavedTurf[]; more: boolean }) {
  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 mt-12" aria-labelledby={id} data-nosnippet="">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 id={id} className="flex items-center gap-2 text-[22px] md:text-[28px] font-bold text-primary-900 font-serif leading-tight">
            {icon} {title}
          </h2>
          <p className="text-[13px] text-primary-500 mt-1">{caption}</p>
        </div>
        {more && (
          <Link href={SAVED_PATH} className="inline-flex items-center gap-1 min-h-11 text-sm font-semibold text-accent-600 hover:text-accent-700 whitespace-nowrap">
            {C.seeAll} <ArrowUpRight className="w-4 h-4" />
          </Link>
        )}
      </div>
      <div className="-mx-4 px-4 sm:mx-0 sm:px-0 mt-4 flex gap-3 overflow-x-auto snap-x snap-mandatory scroll-px-4 scrollbar-hide md:grid md:grid-cols-4 md:gap-5 md:overflow-visible">
        {turfs.map((t) => (
          <div key={t.id} className="w-[236px] shrink-0 snap-start md:w-auto">
            <HomeTurfTile tile={tileOf(t)} />
          </div>
        ))}
      </div>
    </section>
  );
}

export function MyTurfsRows() {
  const { favs, recents } = useMyTurfs();
  const seen = recentsToShow(recents, favs);
  if (!favs.length && !seen.length) return null;
  return (
    <>
      {favs.length > 0 && <Strip id="my-favs-h" title={C.favTitle} caption={C.favCaption} icon={<Heart className="w-5 h-5 text-rose-600 fill-current" aria-hidden />} turfs={favs.slice(0, SHOWN)} more />}
      {seen.length > 0 && <Strip id="my-recent-h" title={C.recentTitle} caption={C.recentCaption} icon={<History className="w-5 h-5 text-primary-500" aria-hidden />} turfs={seen.slice(0, SHOWN)} more={favs.length === 0} />}
    </>
  );
}
