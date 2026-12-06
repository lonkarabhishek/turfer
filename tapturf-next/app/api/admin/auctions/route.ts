import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin/auth";
import { ownerTokenRpc } from "@/lib/admin/db";
import { auctionReads } from "@/lib/admin/auctions.server";

// The admin's "Auctions" fold (components/admin/AuctionNumbers.tsx; lib/admin/auctions.ts has the words and the
// parse). The site owner only: isAdmin() here, and the database function checks the caller again
// (20261221_admin_auctions.sql, admin_auctions). GET: how many auctions were started, where they stand, their
// players, bids and page views, for the last 7 days, the last 30 and all time, and the newest auctions one by one.
// Before that file is applied it answers 200 { ok: false, error: "not_set_up" } and asks the database again only
// after a minute.

export const dynamic = "force-dynamic";

const notAllowed = () => NextResponse.json({ ok: false, error: "forbidden" }, { status: 403, headers: { "Cache-Control": "private, no-store" } });

export async function GET() {
  if (!(await isAdmin())) return notAllowed();
  return auctionReads.numbers(await ownerTokenRpc());
}
