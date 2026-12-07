import { NextResponse } from "next/server";
import { verifyAuctionCode } from "../auction/codes";
import { readImage } from "../auction/payload";
import { windowCounter } from "../limits";
import { liveIpHash, liveWriteKey, readLiveBody } from "../live/server";
import { verifyTournamentCode } from "../tournament/codes";
import { LOGO_STATUS, type LogoError, type LogoKind } from "./logo";
import { clearLogo, logoImage, setLogo } from "./server";

/**
 * The logo's route, the same for an auction and a tournament
 * (app/api/auction/[code]/logo, app/api/tournament/[code]/logo):
 *   GET ?v=N                       -> the picture, only at its current
 *                                     version: a changed logo is a new
 *                                     address, one taken off has none, and
 *                                     an address someone made up is a 404.
 *                                     The CDN keeps each 10 minutes.
 *   POST { secret, mime, data }    -> the organiser sets it: { ok, v }.
 *   DELETE { secret }              -> the organiser takes it off: { ok }.
 * error: bad (400), forbidden (403), gone (410), limit or slow (429),
 * off (503: before 20261228_event_logos.sql), unavailable (503).
 * The picture is served as the stored type only (jpeg, png, webp: checked
 * when it was stored, here and in the database), never sniffed, with a
 * policy that runs nothing, exactly as an auction's pictures are
 * (app/api/auction/[code]/img). Only a miss at the CDN reaches GET, and
 * those are counted per network. Relative imports only.
 */

type Ctx = { params: Promise<{ code: string }> };

const SECRET_RE = /^[0-9a-f]{64}$/;
/** A picture of 60000 bytes is 80000 characters of base64; the rest is the secret and the wrapping. */
const BODY_MAX_BYTES = 90_000;
const KEEP = "public, max-age=600, s-maxage=600";
const SAFE = { "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox", "X-Robots-Tag": "noindex", "Cross-Origin-Resource-Policy": "same-site" };
const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };
const none = (cache: string, status = 404) => new Response(null, { status, headers: { "Cache-Control": cache, "X-Robots-Tag": "noindex" } });
const reply = (body: { ok: true; v?: number } | { error: LogoError }) => NextResponse.json(body, { status: "error" in body ? LOGO_STATUS[body.error] : 200, headers: NO_STORE });

const codeOk = (kind: LogoKind, code: string, key: string) => (kind === "auction" ? verifyAuctionCode(code, key) : verifyTournamentCode(code, key));

export function logoRoutes(kind: LogoKind, now: () => number = Date.now) {
  // Pictures are kept at the CDN, so only a miss comes here: a new logo, or an address someone made up.
  const images = windowCounter(600, 60_000, now);
  // A logo is set a few times in a tournament's life, not a few times a minute.
  const changes = windowCounter(20, 60_000, now);

  async function GET(req: Request, { params }: Ctx): Promise<Response> {
    const { code } = await params;
    const v = new URL(req.url).searchParams.get("v");
    // No version, no picture: every page asks with the one its own read gave it.
    if (v === null || !/^[1-9][0-9]{0,8}$/.test(v)) return none("public, max-age=0, s-maxage=300");
    const key = liveWriteKey();
    if (!key || !codeOk(kind, code, key)) return none("public, max-age=0, s-maxage=3600");
    if (!images(liveIpHash(req, key))) return none("no-store", 429);
    const img = await logoImage(kind, code);
    if (img === "unavailable") return none("no-store", 503);
    // Another version than the logo's own: an old address, or one someone made up. Never the picture.
    if (!img || img.v !== Number(v)) return none("public, max-age=0, s-maxage=30");
    return new Response(new Uint8Array(img.bytes), { headers: { ...SAFE, "Content-Type": img.mime, "Content-Length": String(img.bytes.length), "Cache-Control": KEEP } });
  }

  /** The secret and the rest of the body, once the code and the network's count pass. */
  async function organiser(req: Request, params: Ctx["params"], max: number): Promise<{ code: string; secret: string; body: Record<string, unknown> } | { error: LogoError }> {
    const key = liveWriteKey();
    if (!key) return { error: "unavailable" };
    const { code } = await params;
    if (!codeOk(kind, code, key)) return { error: "gone" };
    if (!changes(liveIpHash(req, key))) return { error: "slow" };
    const read = await readLiveBody(req, max);
    const body = ("body" in read && read.body && typeof read.body === "object" && !Array.isArray(read.body) ? read.body : null) as Record<string, unknown> | null;
    if (!body || typeof body.secret !== "string" || !SECRET_RE.test(body.secret)) return { error: "bad" };
    return { code, secret: body.secret, body };
  }

  async function POST(req: Request, { params }: Ctx): Promise<Response> {
    const who = await organiser(req, params, BODY_MAX_BYTES);
    if ("error" in who) return reply(who);
    const img = readImage(who.body.mime, who.body.data);
    if (!img) return reply({ error: "bad" });
    const done = await setLogo(kind, who.code, who.secret, img);
    return reply("error" in done ? done : { ok: true, v: done.v });
  }

  async function DELETE(req: Request, { params }: Ctx): Promise<Response> {
    const who = await organiser(req, params, 1_000);
    if ("error" in who) return reply(who);
    const done = await clearLogo(kind, who.code, who.secret);
    return reply("error" in done ? done : { ok: true });
  }

  return { GET, POST, DELETE };
}
