import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import https from "node:https";
import { IMAGE_MAX_BYTES } from "./types";
import { PHOTO_FETCH_MAX_BYTES, PHOTO_FETCH_REDIRECTS, PHOTO_FETCH_TIMEOUT_MS, photoLinkOf, photoRedirect, pictureKind, publicAddress, squareCut, type PhotoLinkWhy } from "./photoLink";

/**
 * A player's photo from a web link in the organiser's sheet: fetched once
 * by the server (a browser may not read another site's picture), made the
 * small square every auction photo is, and handed back to be kept through
 * the desk's own "photo" change. The original is held in memory only and
 * never kept; what a camera wrote into it (place, time, device) is not in
 * the small copy.
 *
 * The server opens only what photoLink.ts allows: https on the usual port,
 * a public name, and every address that name resolves to checked as it
 * connects, so a name pointed at a private network is refused. Nothing of
 * the answer goes back to the caller but a picture made here, or a reason.
 */

type Fetched = { ok: Buffer } | { error: PhotoLinkWhy };

/** dns.lookup, refusing any answer that is not on the public internet. */
export const guardedLookup: NonNullable<https.RequestOptions["lookup"]> = (hostname, options, callback) => {
  const opts = typeof options === "object" && options !== null ? options : {};
  dnsLookup(hostname, { ...opts, all: true }, (err, found) => {
    const list = (found ?? []) as LookupAddress[];
    if (err || list.length === 0) return (callback as (e: Error | null, a?: unknown, f?: number) => void)(err ?? new Error("no address"));
    if (!list.every((a) => publicAddress(a.address, a.family))) return (callback as (e: Error | null, a?: unknown, f?: number) => void)(new Error("address not public"));
    const cb = callback as (e: Error | null, a: unknown, f?: number) => void;
    if ((opts as { all?: boolean }).all) cb(null, list);
    else cb(null, list[0].address, list[0].family);
  });
};

/** How the server connects: a fresh connection each time, every address checked. */
const SAFE_CONNECT: https.RequestOptions = { lookup: guardedLookup, agent: false };

function getOnce(url: string, deadline: number, connect: https.RequestOptions): Promise<{ status: number; location?: string; body?: Buffer } | { error: PhotoLinkWhy }> {
  return new Promise((resolve) => {
    let settled = false;
    const done = (v: { status: number; location?: string; body?: Buffer } | { error: PhotoLinkWhy }) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(v);
    };
    const req = https.get(
      url,
      {
        ...connect,
        headers: { "User-Agent": "TapTurf-photo-import/1", Accept: "image/jpeg,image/png,image/webp,*/*;q=0.5", "Accept-Encoding": "identity" },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400) {
          res.resume();
          return done({ status, location: typeof res.headers.location === "string" ? res.headers.location : undefined });
        }
        if (status !== 200) {
          res.resume();
          return done({ error: "fetch" });
        }
        const said = Number(res.headers["content-length"]);
        if (Number.isFinite(said) && said > PHOTO_FETCH_MAX_BYTES) {
          req.destroy();
          return done({ error: "big" });
        }
        const parts: Buffer[] = [];
        let size = 0;
        res.on("data", (chunk: Buffer) => {
          // The first bytes say whether it is a picture at all: a page or a video is dropped at once.
          if (size === 0 && chunk.length >= 12 && !pictureKind(chunk)) {
            req.destroy();
            return done({ error: "picture" });
          }
          size += chunk.length;
          if (size > PHOTO_FETCH_MAX_BYTES) {
            req.destroy();
            return done({ error: "big" });
          }
          parts.push(chunk);
        });
        res.on("end", () => done({ status, body: Buffer.concat(parts) }));
        res.on("error", () => done({ error: "fetch" }));
      },
    );
    const timer = setTimeout(() => {
      req.destroy();
      done({ error: "fetch" });
    }, Math.max(1, deadline - Date.now()));
    req.on("error", () => done({ error: "fetch" }));
  });
}

/**
 * The file behind a link, following a few redirects, each checked by the
 * same rule. Never throws. `connect` is for the checks' own local server
 * (scripts and tests); the route never passes one, so it always connects
 * through guardedLookup.
 */
export async function fetchPhoto(link: string, connect: https.RequestOptions = SAFE_CONNECT): Promise<Fetched> {
  let url = photoLinkOf(link);
  if (!url || url === "bad") return { error: "link" };
  const deadline = Date.now() + PHOTO_FETCH_TIMEOUT_MS;
  for (let hop = 0; hop <= PHOTO_FETCH_REDIRECTS; hop++) {
    const r = await getOnce(url, deadline, connect);
    if ("error" in r) return r;
    if (r.body) return pictureKind(r.body) ? { ok: r.body } : { error: "picture" };
    const next = photoRedirect(url, r.location);
    if (!next) return { error: "fetch" };
    url = next;
  }
  return { error: "fetch" };
}

/**
 * The fetched file as an auction photo: turned the way the camera held it,
 * cut square (squareCut), at most 256 px a side, on white, JPEG under
 * IMAGE_MAX_BYTES. null when it cannot be read as a picture.
 */
export async function shrinkPhoto(file: Buffer, side = 256): Promise<{ mime: "image/jpeg"; data: string } | null> {
  try {
    const sharp = (await import("sharp")).default;
    const open = () => sharp(file, { limitInputPixels: 80_000_000, failOn: "error", animated: false }).rotate();
    const meta = await sharp(file, { limitInputPixels: 80_000_000, animated: false }).metadata();
    if (!meta.width || !meta.height) return null;
    // Orientations 5 to 8 lie on their side: once turned, width and height swap.
    const turned = (meta.orientation ?? 1) >= 5;
    const w = turned ? meta.height : meta.width;
    const h = turned ? meta.width : meta.height;
    const cut = squareCut(w, h);
    const out = Math.min(side, cut.size);
    const small = await open()
      .extract({ left: cut.left, top: cut.top, width: cut.size, height: cut.size })
      .resize(out, out, { fit: "fill", kernel: "lanczos3" })
      .flatten({ background: "#ffffff" })
      .png({ compressionLevel: 1 })
      .toBuffer();
    for (const quality of [86, 78, 68, 56, 44]) {
      const jpeg = await sharp(small).jpeg({ quality, chromaSubsampling: "4:2:0" }).toBuffer();
      if (jpeg.length <= IMAGE_MAX_BYTES) return { mime: "image/jpeg", data: jpeg.toString("base64") };
    }
    return null;
  } catch {
    return null;
  }
}
