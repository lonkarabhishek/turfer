import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { verifyAuctionCode } from "./codes";
import { auctionKey, auctionViewForPage } from "./server";
import type { Auction } from "./types";

/**
 * What every page of one auction shares: the read (from the shared copy,
 * so a page view is not a database read), the head (user-made, so never
 * indexed and never in the sitemap), and what to say when it is not there
 * or could not be read. Relative imports only.
 */

const ROBOTS = { index: false, follow: false };

export type Loaded = { auction: Auction; serverNow: number };

/** The server's clock as the page is rendered: pages count down against it. */
const clock = () => Date.now();

async function read(code: string): Promise<Auction | null | "unavailable"> {
  if (!verifyAuctionCode(code, auctionKey())) return null;
  try {
    return await auctionViewForPage(code);
  } catch (e) {
    console.warn("auction page: read failed", code, e);
    return "unavailable";
  }
}

/** The head for one of an auction's pages: its name and what this page is ("Auction", "Bid", ...). */
export async function auctionMetadata(code: string, what: string): Promise<Metadata> {
  const a = await read(code);
  if (a === "unavailable") return { title: what, robots: ROBOTS };
  if (!a) return { title: "Auction not found", robots: ROBOTS };
  if (a.status === "removed") return { title: "Auction taken down", robots: ROBOTS };
  const title = `${a.name}: ${what}`;
  return {
    title,
    description: `${a.name}, a live player auction on TapTurf: ${a.teams.length} teams, ${a.players.length} players.`,
    robots: ROBOTS,
    openGraph: { title: `${title} | TapTurf`, url: `/auction/${code}`, siteName: "TapTurf", locale: "en_IN", type: "website", images: [{ url: "/og-logo.png", width: 1200, height: 630, alt: "TapTurf" }] },
  };
}

/** The auction for a page, or the page to show instead (not found, taken down, not readable just now). */
export async function loadAuction(code: string): Promise<Loaded | { instead: ReactNode }> {
  const a = await read(code);
  if (a === null) notFound();
  if (a === "unavailable") {
    return {
      instead: (
        <div className="mx-auto max-w-xl px-4 py-16 text-center">
          <h1 className="mb-2 text-2xl font-bold text-primary-900">The auction will be back in a moment</h1>
          <p className="text-primary-600">We could not load it just now. Pull down to refresh, or try again in a minute.</p>
        </div>
      ),
    };
  }
  if (a.status === "removed") {
    return {
      instead: (
        <div className="mx-auto max-w-xl px-4 py-16 text-center">
          <h1 className="mb-2 text-2xl font-bold text-primary-900">This auction has been taken down</h1>
          <p className="text-primary-600">Its organiser removed it, so there is nothing to show here any more.</p>
        </div>
      ),
    };
  }
  return { auction: a, serverNow: clock() };
}
