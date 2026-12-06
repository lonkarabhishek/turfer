import { NextResponse } from "next/server";
import { toAuctions, type AuctionsAnswer, type AuctionsError } from "./auctions";
import type { AdminRpc } from "./outreach.server";

/**
 * The admin's "Auctions" fold on the server (20261221_admin_auctions.sql;
 * the words and the parse in lib/admin/auctions.ts). The route
 * (app/api/admin/auctions) checks the site owner first, as every admin
 * route does (lib/admin/auth.ts isAdmin), then calls this with `rpc`: the
 * owner functions called with the owner's own session and Firebase token
 * as p_token, which check the site owner again (public._caller_key and
 * public._is_admin_key). One read, admin_auctions: counts, each auction's
 * name and state, and the name on the account that started it; never an
 * account id, a number or an address. Private, no-store, and a failure
 * logs the function's name and the error code only.
 *
 * Before the file is applied the database has no such function: that is
 * not an error. The route answers 200 { ok: false, error: "not_set_up" },
 * the fold says "These numbers aren't available yet.", and this server
 * instance does not ask the database again for a minute (MISSING_FOR_MS).
 * Relative imports only (npm run test:outreach).
 */

/** A database without the function (before the migration) is asked again only after this long, per instance. */
export const MISSING_FOR_MS = 60_000;

const HEADERS = { "Cache-Control": "private, no-store" };
const json = (body: AuctionsAnswer, status = 200) => NextResponse.json(body, { status, headers: HEADERS });
/** Not there yet is a plain 200: nothing went wrong. */
const statusOf = (e: AuctionsError) => (e === "forbidden" ? 403 : e === "not_set_up" ? 200 : 503);
/** The function isn't on the database yet (before 20261221_admin_auctions.sql). */
const missingFn = (code: string | undefined) => code === "PGRST202" || code === "42883";

/** The fold's read, with its "not there yet" mark. One per server instance (auctionReads); tests make their own. */
export function createAuctionReads(wait = MISSING_FOR_MS) {
  let missingUntil = 0;
  return {
    /** GET /api/admin/auctions: the counts for the last 7 days, the last 30 and all time, and the newest auctions. */
    async numbers(rpc: AdminRpc, now = Date.now()): Promise<NextResponse> {
      if (now < missingUntil) return json({ ok: false, error: "not_set_up" });
      let data: unknown;
      try {
        const r = await rpc("admin_auctions", {});
        if (r.error) {
          if (missingFn(r.error.code)) {
            missingUntil = now + wait;
            return json({ ok: false, error: "not_set_up" });
          }
          console.warn("auctions admin: admin_auctions failed", r.error.code);
          return json({ ok: false, error: "unavailable" }, statusOf("unavailable"));
        }
        data = r.data;
      } catch (e) {
        console.warn("auctions admin: admin_auctions failed", e instanceof Error ? e.name : "error");
        return json({ ok: false, error: "unavailable" }, statusOf("unavailable"));
      }
      if (data && typeof data === "object" && (data as { error?: unknown }).error === "forbidden") return json({ ok: false, error: "forbidden" }, statusOf("forbidden"));
      const auctions = toAuctions(data);
      return auctions ? json({ ok: true, auctions }) : json({ ok: false, error: "unavailable" }, 502);
    },
  };
}

export const auctionReads = createAuctionReads();
