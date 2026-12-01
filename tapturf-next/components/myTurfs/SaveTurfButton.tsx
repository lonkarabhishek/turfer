"use client";

import { useEffect, useState } from "react";
import { Heart } from "lucide-react";
import { gaEvent } from "@/lib/analytics/ga";
import { MY_TURFS_COPY as C, hasTurf, type SavedTurf } from "@/lib/myTurfs/store";
import { useMyTurfs } from "./useMyTurfs";

/**
 * The heart on a turf's page: saves the turf to this browser's favourites
 * (lib/myTurfs/store.ts), no sign-in. Being on the page, it is also what
 * notes the turf as recently viewed. The server draws it empty for
 * everyone; the browser fills it in once it has read its own list.
 */
export function SaveTurfButton({ turf }: { turf: SavedTurf }) {
  const { favs, toggleFav, noteViewed } = useMyTurfs();
  const on = hasTurf(favs, turf.id);
  const [note, setNote] = useState("");

  useEffect(() => {
    noteViewed(turf);
    // Once per turf page: the tile's values only change with the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turf.id]);

  const tap = () => {
    const r = toggleFav(turf);
    if (r === "added" || r === "removed") gaEvent(r === "added" ? "turf_fav_add" : "turf_fav_remove", {});
    setNote(r === "full" ? C.full : r === false ? C.blocked : r === "added" ? `${C.saved}. ${C.favCaption}` : "");
  };
  // Said in view only when the tap did nothing: the list is full, or this browser keeps nothing.
  const problem = note === C.full || note === C.blocked ? note : null;

  return (
    <div className="relative shrink-0">
      <button
        type="button"
        onClick={tap}
        aria-pressed={on}
        aria-label={on ? C.savedLabel(turf.name) : C.saveLabel(turf.name)}
        className={`press-tight inline-flex items-center gap-1.5 min-h-11 px-3.5 rounded-full border text-[14px] font-semibold transition-colors ${on ? "border-rose-200 bg-rose-50 text-rose-700" : "border-primary-200 bg-white text-primary-700 hover:border-primary-300"}`}
      >
        <Heart className={`w-4 h-4 ${on ? "fill-current" : ""}`} aria-hidden /> {on ? C.saved : C.save}
      </button>
      <span role="status" className="sr-only">
        {note}
      </span>
      {/* Laid over the page under the button, so it takes no room from the name beside it. */}
      {problem && <p className="absolute right-0 top-full z-10 mt-1 w-56 rounded-xl bg-primary-900 px-3 py-2 text-[12px] leading-snug text-white shadow-elevated">{problem}</p>}
    </div>
  );
}
