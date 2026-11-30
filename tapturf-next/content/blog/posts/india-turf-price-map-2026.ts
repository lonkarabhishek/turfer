import type { Post } from "../types";
import { PRICE_MAP } from "../data/turfPriceMap";
import { buildPriceMapPost } from "../../../lib/blog/priceMap";

// Kept current (the site owner, 30 Nov 2026: "can we also keep updating this blog"): every number in
// this post is worked out from the snapshot in ../data/turfPriceMap.ts by lib/blog/priceMap.ts.
// To refresh it, run scripts/blog-price-map.mjs (it rewrites the snapshot and the two pictures);
// do not type numbers here.
export const post: Post = buildPriceMapPost(PRICE_MAP);
