import type { NextResponse } from "next/server";
import { freshGoogle, freshPhone, nowSeconds } from "./fresh";
import { identifyToken, type Identity } from "./identity";
import { refreshTickPage } from "./profilePage";
import { accountError, accountReply, caller } from "./route";
import {
  accountRpcIfThere,
  createAccountLimiter,
  readSmallJson,
  resolveAccount,
  toProfile,
} from "./server";

/**
 * Linking two accounts of one person (the site owner, 15 Dec 2026: "If they
 * have a number and email and they confirm both from Settings then link those
 * accounts", and his yes to the plan: prove both accounts fresh, a side by
 * side preview, pick what to keep, all or nothing, the merged-away account
 * kept and marked, one merge per 30 days). The database part is
 * supabase/migrations/20270114_account_merge.sql. Relative imports only
 * (npm run test:account).
 *
 *   GET  /api/account/merge/preview                                 { open }: may this account link another now
 *   POST /api/account/merge/preview { proof }                       the two accounts, side by side
 *   POST /api/account/merge { proof, name, photo, username }        the merge
 *
 * Both ways in must be fresh: the caller's own sign-in from the last few
 * minutes (an OTP in 5, a Google or Apple sign-in in 10), either the Bearer
 * itself or `self`, a fresh token of the same sign-in (the same number and
 * Firebase user, or the same Google or Apple user), taken without changing
 * the app's own sign-in; neither is 403 reauth. `proof` is the other way in,
 * just as fresh: a Firebase token
 * of an OTP for the number, or the Supabase token of a Google or Apple
 * sign-in. The older account is kept; name, photo and username are each
 * "mine" (the caller's account) or "other". Nothing is remembered between
 * the two calls: the merge checks everything again.
 */

const allowPreview = createAccountLimiter(10);
const allowOpen = createAccountLimiter(20);
const allowMerge = createAccountLimiter(5);

const MAX_PROOF = 8_000;
/** proof and self, each at most MAX_PROOF, and the picks. */
const MAX_BODY = 17_000;

export type MergePick = "mine" | "other";

/** One side of the preview, as the person sees it (no account id). */
export type MergeSide = {
  name: string;
  photo: string | null;
  username: string | null;
  way: "phone" | "google";
  since: string;
  played: number;
  hosted: number;
  tournaments: number;
  auctions: number;
  reviews: number;
  turfs: number;
};

/** Why two accounts cannot be merged (the database's words). */
export const MERGE_WHY = [
  "same",
  "missing",
  "closed",
  "closing",
  "owner",
  "merged",
  "recent",
  "shape",
] as const;
export type MergeWhy = (typeof MERGE_WHY)[number];

export type MergePreviewResponse =
  | { mine: MergeSide; other: MergeSide; keep: MergePick }
  | { error: string; why?: MergeWhy };

/** A fresh sign-in, for either kind of identity. */
export function isFresh(id: Identity, nowS: number): boolean {
  if (id.kind === "google") return freshGoogle(id, nowS);
  return !!freshPhone(
    {
      sub: id.sub,
      phone_number: id.phone,
      sign_in_provider: id.provider,
      auth_time: id.authTime,
      iat: id.iat,
    },
    nowS,
  );
}

const num = (x: unknown) =>
  typeof x === "number" && Number.isFinite(x) ? x : 0;
const text = (x: unknown) => (typeof x === "string" ? x : null);

/** A side from the database, or null when it is not well formed. Keeps the id apart for the route. */
export function sideOf(x: unknown): { id: string; side: MergeSide } | null {
  if (!x || typeof x !== "object") return null;
  const d = x as Record<string, unknown>;
  const id = text(d.id);
  const since = text(d.since);
  if (!id || !since || (d.way !== "phone" && d.way !== "google")) return null;
  return {
    id,
    side: {
      name: text(d.name) ?? "A player",
      photo: text(d.photo),
      username: text(d.username),
      way: d.way,
      since,
      played: num(d.played),
      hosted: num(d.hosted),
      tournaments: num(d.tournaments),
      auctions: num(d.auctions),
      reviews: num(d.reviews),
      turfs: num(d.turfs),
    },
  };
}

/** The older account is kept; on the same instant, the caller's. */
export function keepOf(mine: MergeSide, other: MergeSide): MergePick {
  const a = Date.parse(mine.since);
  const b = Date.parse(other.since);
  if (Number.isFinite(a) && Number.isFinite(b) && b < a) return "other";
  return "mine";
}

/** The three picks, or null. */
export function picksOf(
  body: Record<string, unknown>,
): { name: MergePick; photo: MergePick; username: MergePick } | null {
  const ok = (v: unknown): v is MergePick => v === "mine" || v === "other";
  return ok(body.name) && ok(body.photo) && ok(body.username)
    ? { name: body.name, photo: body.photo, username: body.username }
    : null;
}

/** The caller's own sign-in again, fresh: "ok", or the error to answer. */
async function selfProof(
  id: Identity,
  self: unknown,
  nowS: number,
): Promise<"ok" | "reauth" | "proof" | "unavailable" | "bad"> {
  if (self === undefined || self === null) return "reauth";
  if (typeof self !== "string" || !self) return "bad";
  if (self.length > MAX_PROOF) return "proof";
  const s = await identifyToken(self);
  if ("unavailable" in s) return "unavailable";
  if ("invalid" in s || !isFresh(s.ok, nowS)) return "reauth";
  const same =
    id.kind === "phone"
      ? s.ok.kind === "phone" && s.ok.phone === id.phone && s.ok.sub === id.sub
      : s.ok.kind === "google" && s.ok.uid === id.uid;
  return same ? "ok" : "proof";
}

type Pair = {
  mine: { id: string; side: MergeSide };
  other: { id: string; side: MergeSide };
};

/**
 * Both sign-ins checked, both accounts found and the database's preview
 * read; or the reply to send instead.
 */
async function pairFor(
  req: Request,
  allow: (req: Request) => boolean,
): Promise<
  { pair: Pair; body: Record<string, unknown> } | { reply: NextResponse }
> {
  const who = await caller(req, allow);
  if ("reply" in who) return who;
  const now = nowSeconds();
  const body = await readSmallJson(req, MAX_BODY);
  if (!isFresh(who.id, now)) {
    const self = await selfProof(who.id, body?.self, now);
    if (self !== "ok") return { reply: accountError(self) };
  }
  if (!body || typeof body.proof !== "string" || !body.proof)
    return { reply: accountError("bad") };
  if (body.proof.length > MAX_PROOF) return { reply: accountError("proof") };
  const p = await identifyToken(body.proof);
  if ("unavailable" in p) return { reply: accountError("unavailable") };
  if ("invalid" in p || !isFresh(p.ok, now))
    return { reply: accountError("proof") };
  // One number and one Google or Apple sign-in: two of a kind is never a merge here.
  if (p.ok.kind === who.id.kind)
    return { reply: accountReply({ why: "shape" }, "not_allowed") };

  const [a, b] = await Promise.all([
    resolveAccount(who.id),
    resolveAccount(p.ok),
  ]);
  if ("unavailable" in a || "unavailable" in b)
    return { reply: accountError("unavailable") };
  if (!("ok" in a))
    return {
      reply: accountError(a.r === "new" || a.r === "name" ? "new" : "bad"),
    };
  // The other way in opens no account: nothing to merge (adding it is the Settings row of its own).
  if (!("ok" in b))
    return { reply: accountReply({ why: "missing" }, "not_allowed") };
  if (a.ok.id === b.ok.id)
    return { reply: accountReply({ why: "same" }, "not_allowed") };

  const r = await accountRpcIfThere("account_merge_preview", {
    p_a: a.ok.id,
    p_b: b.ok.id,
  });
  if ("missing" in r || "unavailable" in r)
    return { reply: accountError("unavailable") };
  const why = r.data.r;
  if (why !== "ok") {
    return {
      reply: MERGE_WHY.includes(why as MergeWhy)
        ? accountReply({ why }, "not_allowed")
        : accountError("unavailable"),
    };
  }
  const mine = sideOf(r.data.a);
  const other = sideOf(r.data.b);
  if (!mine || !other || mine.id !== a.ok.id || other.id !== b.ok.id)
    return { reply: accountError("unavailable") };
  return { pair: { mine, other }, body };
}

/** POST /api/account/merge/preview { proof }: the two accounts side by side, and which one stays. Changes nothing. */
export async function previewMerge(req: Request): Promise<NextResponse> {
  const got = await pairFor(req, allowPreview);
  if ("reply" in got) return got.reply;
  const { mine, other } = got.pair;
  return accountReply({
    mine: mine.side,
    other: other.side,
    keep: keepOf(mine.side, other.side),
  });
}

/** POST /api/account/merge { proof, name, photo, username }: the merge, all or nothing. */
export async function postMerge(req: Request): Promise<NextResponse> {
  const got = await pairFor(req, allowMerge);
  if ("reply" in got) return got.reply;
  const picks = picksOf(got.body);
  if (!picks) return accountError("bad");
  const { mine, other } = got.pair;
  const keep = keepOf(mine.side, other.side);
  const idOf = (p: MergePick) => (p === "mine" ? mine.id : other.id);
  const r = await accountRpcIfThere("account_merge", {
    p_keep: idOf(keep),
    p_absorb: idOf(keep === "mine" ? "other" : "mine"),
    p_name_from: idOf(picks.name),
    p_photo_from: idOf(picks.photo),
    p_username_from: idOf(picks.username),
  });
  if ("missing" in r || "unavailable" in r) return accountError("unavailable");
  if (r.data.r !== "ok") {
    const why = r.data.r;
    if (why === "bad") return accountError("bad");
    return MERGE_WHY.includes(why as MergeWhy)
      ? accountReply({ why }, "not_allowed")
      : accountError("unavailable");
  }
  const profile = toProfile(r.data.profile);
  if (!profile) return accountError("unavailable");
  refreshTickPage(profile);
  return accountReply({ profile, kept: keep });
}

/**
 * GET /api/account/merge/preview: { open } for the signed-in account. Closed to everyone but the site owner until he
 * opens it (private.account_merge_settings). A database without the file, or no account, is not open; the app shows
 * its Settings row only when open.
 */
export async function mergeOpen(req: Request): Promise<NextResponse> {
  const who = await caller(req, allowOpen);
  if ("reply" in who) return who.reply;
  const a = await resolveAccount(who.id);
  if ("unavailable" in a) return accountError("unavailable");
  if (!("ok" in a)) return accountReply({ open: false });
  const r = await accountRpcIfThere("account_merge_open", { p_id: a.ok.id });
  if ("missing" in r) return accountReply({ open: false });
  if ("unavailable" in r) return accountError("unavailable");
  return accountReply({ open: r.data.open === true });
}
