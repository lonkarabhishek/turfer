import { turfPhotos, cardPhotoSrc, upsizeGoogleUserContent } from "../utils/images";
import { areaFor } from "../utils/area";
import { labelFor } from "../city";
import type { Turf } from "../../types/turf";
import type { SavedTurf } from "./store";

/**
 * A turf as the favourites and recently viewed lists keep it (store.ts):
 * the home tile's own photo and place (lib/home/data.ts toTile), so a kept
 * tile looks like every other tile. Worked out on the turf's page.
 */
export function savedTurfOf(t: Pick<Turf, "id" | "slug" | "name" | "address" | "city"> & Parameters<typeof turfPhotos>[0] & Parameters<typeof areaFor>[0], at = 0): SavedTurf {
  const raw = turfPhotos(t)[0] ?? null;
  const area = areaFor(t);
  const city = t.city ? labelFor(t.city) : null;
  return {
    id: t.id,
    slug: t.slug ?? null,
    name: t.name,
    place: [area, city && city !== area ? city : null].filter(Boolean).join(", ") || t.address || "",
    photo: raw ? upsizeGoogleUserContent(cardPhotoSrc(raw), 480, 360) : null,
    at,
  };
}

/** A kept turf as the tile the home page draws (lib/home/types.ts HomeTile, which this file does not import so its tests stay plain; no rating or price: those go stale on a phone). */
export const tileOf = (t: SavedTurf): { id: string; slug: string | null; name: string; place: string; rating: number; reviews: number; photo: string | null; sport: string | null; price: string | null } => ({ id: t.id, slug: t.slug, name: t.name, place: t.place, rating: 0, reviews: 0, photo: t.photo, sport: null, price: null });
