import { NextResponse } from "next/server";
import { parseSetBody, readWho, toAllowance, type AllowanceAnswer, type AllowanceError } from "./auctionAllowance";
import type { AdminRpc } from "./outreach.server";

/**
 * "More auctions for an account" on the server (20261231_auction_monthly.sql;
 * the words and the parse in lib/admin/auctionAllowance.ts). The route
 * (app/api/admin/auctions/allowance) checks the site owner first
 * (lib/admin/auth.ts isAdmin), then calls this with `rpc`: the owner
 * functions called with the owner's own session and token as p_token,
 * which check the site owner again. Two functions: admin_auction_allowance
 * (what an account has) and admin_auction_allowance_set (give it its own
 * number, or the usual back). The answer names the account by its name and
 * username only; never an account id, a number or an address. Private,
 * no-store, and a failure logs the function's name and the error code only.
 *
 * Before the file is applied the database has neither function: the route
 * answers 200 { ok: false, error: "not_set_up" } and this server instance
 * does not ask again for a minute. Relative imports only (npm run test:outreach).
 */

export const MISSING_FOR_MS = 60_000;

const HEADERS = { "Cache-Control": "private, no-store" };
const json = (body: AllowanceAnswer, status = 200) => NextResponse.json(body, { status, headers: HEADERS });
const fail = (error: AllowanceError) => json({ ok: false, error }, error === "forbidden" ? 403 : error === "not_set_up" ? 200 : error === "none" ? 404 : error === "bad" ? 400 : 503);
const missingFn = (code: string | undefined) => code === "PGRST202" || code === "42883";

export function createAllowance(wait = MISSING_FOR_MS) {
  let missingUntil = 0;

  /** One owner function: its answer, or the error to say. */
  async function ask(rpc: AdminRpc, fn: string, args: Record<string, unknown>, now: number): Promise<{ data: Record<string, unknown> } | { error: AllowanceError }> {
    if (now < missingUntil) return { error: "not_set_up" };
    try {
      const r = await rpc(fn, args);
      if (r.error) {
        if (missingFn(r.error.code)) {
          missingUntil = now + wait;
          return { error: "not_set_up" };
        }
        console.warn(`auction allowance admin: ${fn} failed`, r.error.code);
        return { error: "unavailable" };
      }
      const d = (r.data && typeof r.data === "object" && !Array.isArray(r.data) ? r.data : {}) as Record<string, unknown>;
      if (d.error === "forbidden") return { error: "forbidden" };
      if (d.r === "none") return { error: "none" };
      if (d.r === "bad") return { error: "bad" };
      return d.r === "ok" ? { data: d } : { error: "unavailable" };
    } catch (e) {
      console.warn(`auction allowance admin: ${fn} failed`, e instanceof Error ? e.name : "error");
      return { error: "unavailable" };
    }
  }

  async function read(rpc: AdminRpc, who: string, now: number): Promise<NextResponse> {
    const got = await ask(rpc, "admin_auction_allowance", { p_who: who }, now);
    if ("error" in got) return fail(got.error);
    const allowance = toAllowance(got.data);
    return allowance ? json({ ok: true, allowance }) : json({ ok: false, error: "unavailable" }, 502);
  }

  return {
    /** GET ?who=<an auction's code or a username>: what that account has. */
    async get(rpc: AdminRpc, who: unknown, now = Date.now()): Promise<NextResponse> {
      const w = readWho(who);
      return w ? read(rpc, w, now) : fail("bad");
    },
    /** POST { who, monthly, until, note }: sets it, then answers what the account has now. */
    async set(rpc: AdminRpc, body: unknown, now = Date.now()): Promise<NextResponse> {
      const b = parseSetBody(body);
      if (!b) return fail("bad");
      const done = await ask(rpc, "admin_auction_allowance_set", { p_who: b.who, p_monthly: b.monthly, p_until: b.until, p_note: b.note }, now);
      if ("error" in done) return fail(done.error);
      return read(rpc, b.who, now);
    },
  };
}

export const auctionAllowance = createAllowance();
