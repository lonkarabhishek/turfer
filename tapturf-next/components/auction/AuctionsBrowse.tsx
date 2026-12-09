"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronRight, Gavel } from "lucide-react";
import { EventLogo } from "@/components/logo/EventLogo";
import { AUCTIONS_PAGE as W, AUCTION_BROWSE_POLL_MS, AUCTION_BROWSE_URL, auctionsEmpty, cardAction, cardFacts, cardWhen, readAuctionBrowse, type AuctionBrowseResponse, type BrowseAuction } from "@/lib/auction/browse";

/**
 * The Auctions page's lists (lib/auction/browse.ts has every word, the
 * parse and the timers): auctions being run now, coming up and just
 * finished, read in the browser from GET /api/auction/browse, one copy
 * everyone shares. Read when the page opens and again every minute, only
 * while the page is on screen; a read that fails keeps what is shown.
 * Nothing here is in the server's HTML, and nothing says who runs an
 * auction or names a player.
 */
export function AuctionsBrowse() {
  const [data, setData] = useState<AuctionBrowseResponse | null>(null);
  const [failed, setFailed] = useState(false);
  const lastAsk = useRef(0);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      if (document.visibilityState === "hidden") return;
      lastAsk.current = Date.now();
      try {
        const res = await fetch(AUCTION_BROWSE_URL, { headers: { accept: "application/json" } });
        const body = res.ok ? readAuctionBrowse(await res.json()) : null;
        if (!alive) return;
        if (body) setData(body);
        setFailed(!body);
      } catch {
        if (alive) setFailed(true);
      }
    };
    void load();
    const timer = setInterval(() => void load(), AUCTION_BROWSE_POLL_MS);
    // Back on screen after a while away: ask now rather than wait out the minute.
    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - lastAsk.current >= AUCTION_BROWSE_POLL_MS / 2) void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  if (!data) {
    return (
      <div data-nosnippet="" aria-busy={!failed}>
        <p role="status" className="text-[15px] text-primary-500">
          {failed ? W.failed : W.loading}
        </p>
        {!failed && (
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2" aria-hidden>
            <div className="h-28 animate-pulse rounded-3xl bg-primary-100" />
            <div className="h-28 animate-pulse rounded-3xl bg-primary-100" />
          </div>
        )}
      </div>
    );
  }

  if (auctionsEmpty(data)) {
    return (
      <div data-nosnippet="" className="rounded-3xl border border-primary-200 bg-white p-6 text-center shadow-soft" data-auctions-browse="empty">
        <p className="font-display text-[22px] font-bold text-primary-900">{W.emptyTitle}</p>
        <p className="mx-auto mt-2 max-w-md text-[15px] leading-relaxed text-primary-600">{W.emptyLine}</p>
      </div>
    );
  }

  const now = data.at;
  return (
    <div data-nosnippet="" data-auctions-browse="full" className="space-y-10">
      <section aria-labelledby="auctions-live">
        <h2 id="auctions-live" className="mb-3 flex items-center gap-2 font-display text-[22px] font-bold text-primary-900">
          {data.live.length > 0 && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-red-600 motion-safe:animate-pulse" aria-hidden />}
          {W.live}
        </h2>
        {data.live.length ? <Cards list={data.live} now={now} /> : <p className="text-[15px] text-primary-500">{W.noneLive}</p>}
      </section>

      {data.soon.length > 0 && (
        <section aria-labelledby="auctions-soon">
          <h2 id="auctions-soon" className="mb-3 font-display text-[22px] font-bold text-primary-900">
            {W.soon}
          </h2>
          <Cards list={data.soon} now={now} />
        </section>
      )}

      {data.done.length > 0 && (
        <section aria-labelledby="auctions-done">
          <h2 id="auctions-done" className="font-display text-[22px] font-bold text-primary-900">
            {W.done}
          </h2>
          <p className="mb-3 text-[14px] text-primary-500">{W.doneSub}</p>
          <Cards list={data.done} now={now} />
        </section>
      )}

      {failed && (
        <p role="status" className="text-[13px] text-primary-500">
          {W.failed}
        </p>
      )}
    </div>
  );
}

function Cards({ list, now }: { list: readonly BrowseAuction[]; now: number }) {
  return (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {list.map((c) => {
        const running = c.status === "live" && !c.paused;
        const when = cardWhen(c, now);
        const facts = cardFacts(c);
        const action = cardAction(c);
        return (
          <li key={c.code}>
            <Link
              href={`/auction/${c.code}`}
              prefetch={false}
              aria-label={`${c.name}. ${[c.status === "live" ? (c.paused ? W.pausedLabel : W.liveLabel) : null, when, facts].filter(Boolean).join(". ")}. ${action}`}
              className={`flex h-full min-h-[44px] items-center gap-3 rounded-3xl border bg-white p-4 shadow-soft transition-colors hover:border-primary-300 focus-neon ${running ? "border-red-600/25" : "border-primary-200"}`}
            >
              {c.logo > 0 ? (
                <EventLogo kind="auction" code={c.code} v={c.logo} name={c.name} size={48} className="border border-primary-100" />
              ) : (
                <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary-100 text-primary-700" aria-hidden>
                  <Gavel className="h-5 w-5" />
                </span>
              )}
              <span className="min-w-0 flex-1">
                {c.status === "live" && (
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] font-semibold">
                    {c.paused ? (
                      <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-amber-900">{W.pausedLabel}</span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-red-700">
                        <span className="h-1.5 w-1.5 rounded-full bg-red-600" aria-hidden />
                        {W.liveLabel}
                      </span>
                    )}
                  </span>
                )}
                <span className={`block text-[17px] font-bold leading-snug text-primary-900 [overflow-wrap:anywhere] ${c.status === "live" ? "mt-1" : ""}`}>{c.name}</span>
                {when && <span className="mt-0.5 block text-[15px] font-semibold leading-snug text-primary-800 [overflow-wrap:anywhere]">{when}</span>}
                <span className="mt-1 block text-[13px] leading-snug text-primary-500">{facts}</span>
              </span>
              <ChevronRight className={`h-5 w-5 shrink-0 ${running ? "text-red-700" : "text-primary-400"}`} aria-hidden />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
