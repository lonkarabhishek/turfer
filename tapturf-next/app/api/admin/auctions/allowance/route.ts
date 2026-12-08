import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin/auth";
import { ownerTokenRpc } from "@/lib/admin/db";
import { auctionAllowance } from "@/lib/admin/auctionAllowance.server";

// "More auctions for an account" in the admin's Auctions fold (components/admin/AuctionAllowance.tsx;
// lib/admin/auctionAllowance.ts has the words and the parse). The site owner only: isAdmin() here, and both
// database functions check the caller again (20261231_auction_monthly.sql). GET ?who=<an auction's code or a
// username>: how many auctions that account started this month and how many it may. POST { who, monthly, until,
// note }: gives it its own number a month (null: the usual 2 again), then answers the same read. Before that file
// is applied both answer 200 { ok: false, error: "not_set_up" }.

export const dynamic = "force-dynamic";

const notAllowed = () => NextResponse.json({ ok: false, error: "forbidden" }, { status: 403, headers: { "Cache-Control": "private, no-store" } });

export async function GET(req: Request) {
  if (!(await isAdmin())) return notAllowed();
  return auctionAllowance.get(await ownerTokenRpc(), new URL(req.url).searchParams.get("who"));
}

export async function POST(req: Request) {
  if (!(await isAdmin())) return notAllowed();
  return auctionAllowance.set(await ownerTokenRpc(), await req.json().catch(() => null));
}
