import { NextResponse } from "next/server";
import { verifyAuctionCode } from "@/lib/auction/codes";
import { auctionKey, getHistory } from "@/lib/auction/server";

// GET -> { history }: the auction's whole trail, oldest first: every bid,
// sale, pause and undo with its time (what was reversed is marked, never
// left out). Read only when someone opens History or downloads a report;
// the shared copy is purged with the auction's, and the CDN keeps it 5 s.

type Ctx = { params: Promise<{ code: string }> };
const HEADERS = { "Cache-Control": "public, max-age=0, s-maxage=5, stale-while-revalidate=10", "X-Robots-Tag": "noindex" };
const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

export async function GET(_req: Request, { params }: Ctx) {
  const { code } = await params;
  if (!verifyAuctionCode(code, auctionKey())) return NextResponse.json({ error: "not_found" }, { status: 404, headers: HEADERS });
  try {
    const history = await getHistory(code);
    if (!history) return NextResponse.json({ error: "not_found" }, { status: 404, headers: HEADERS });
    return NextResponse.json({ history }, { headers: HEADERS });
  } catch (e) {
    console.warn("auction: history read failed", code, e);
    return NextResponse.json({ error: "unavailable" }, { status: 503, headers: NO_STORE });
  }
}
