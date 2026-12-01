"use client";

import Link from "next/link";
import { X } from "lucide-react";
import { HomeTurfTile } from "@/components/home/HomeTurfTile";
import { FAV_MAX, MY_TURFS_COPY as C, recentsToShow } from "@/lib/myTurfs/store";
import { tileOf } from "@/lib/myTurfs/tile";
import { useMyTurfs } from "./useMyTurfs";

/**
 * /turfs/saved: every favourite and the recently viewed turfs, from this
 * browser's own lists. A favourite can be taken out here; the recents can
 * be cleared. Nothing is read from TapTurf to draw it.
 */
export function SavedTurfs() {
  const { favs, recents, removeFav, clearRecents } = useMyTurfs();
  const seen = recentsToShow(recents, favs);
  const grid = "mt-4 grid grid-cols-2 md:grid-cols-4 gap-x-3 gap-y-6 md:gap-5";
  return (
    <div>
      <section aria-labelledby="saved-favs-h">
        <h2 id="saved-favs-h" className="text-[20px] font-bold text-primary-900 font-serif">
          {C.favTitle}
          {favs.length > 0 && <span className="ml-2 text-[14px] font-sans font-medium text-primary-500 tabular-nums">{`${favs.length} of ${FAV_MAX}`}</span>}
        </h2>
        {favs.length === 0 ? (
          <div className="mt-3 rounded-2xl border border-primary-200 bg-white p-4">
            <p className="text-[14px] text-primary-600">{C.noFavs}</p>
            <Link href="/turfs" className="press-tight mt-3 inline-flex items-center min-h-11 px-5 rounded-full bg-primary-900 text-white text-[14px] font-semibold hover:bg-accent-600">
              {C.find}
            </Link>
          </div>
        ) : (
          <ul className={grid}>
            {favs.map((t) => (
              <li key={t.id} className="relative min-w-0">
                <HomeTurfTile tile={tileOf(t)} />
                <button type="button" onClick={() => removeFav(t.id)} aria-label={C.remove(t.name)} className="press-tight absolute top-1.5 right-1.5 size-11 inline-flex items-center justify-center rounded-full bg-white/90 text-primary-800 shadow-soft hover:bg-white">
                  <X className="w-4 h-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="saved-recent-h" className="mt-10">
        <div className="flex items-end justify-between gap-3">
          <h2 id="saved-recent-h" className="text-[20px] font-bold text-primary-900 font-serif">
            {C.recentTitle}
          </h2>
          {recents.length > 0 && (
            <button type="button" onClick={clearRecents} className="min-h-11 px-2 text-[14px] font-semibold text-primary-600 hover:text-primary-900 underline underline-offset-2">
              {C.clear}
            </button>
          )}
        </div>
        {seen.length === 0 ? (
          <p className="mt-3 text-[14px] text-primary-500">{C.noRecents}</p>
        ) : (
          <ul className={grid}>
            {seen.map((t) => (
              <li key={t.id} className="min-w-0">
                <HomeTurfTile tile={tileOf(t)} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
