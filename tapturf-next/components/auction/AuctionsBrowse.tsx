"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Gavel, Search, X } from "lucide-react";
import { UserAvatar } from "@/components/account/UserAvatar";
import { NameWithTick } from "@/components/account/VerifiedTick";
import { EventLogo } from "@/components/logo/EventLogo";
import {
  AUCTIONS_PAGE as W,
  AUCTION_BROWSE_POLL_MS,
  AUCTION_BROWSE_URL,
  AUCTIONS_SHOWN_STEP,
  BROWSE_FILTERS,
  BROWSE_SORTS,
  SEARCH_MAX,
  auctionsEmpty,
  cardAction,
  cardDates,
  cardFacts,
  cardWhen,
  filterCounts,
  pausedToCheck,
  readAuctionBrowse,
  withFresh,
  type FreshState,
  searchAuctions,
  soldShare,
  type AuctionBrowseResponse,
  type BrowseAuction,
  type BrowseFilter,
  type BrowseSort,
} from "@/lib/auction/browse";
import { HOST_COPY, hostWords } from "@/lib/auction/host";
import { readAuction } from "./api";

/**
 * The Auctions page's list (lib/auction/browse.ts has every word, the
 * parse, the search, the sort and the timers): every public auction, the
 * one set up last first, read in the browser from GET
 * /api/auction/browse, one copy everyone shares. Read when the page opens
 * and again every minute, only while the page is on screen; a read that
 * fails keeps what is shown. The search box, the status chips and the
 * sort work over the list the page already has: none of them asks the
 * server anything. 24 cards at first, and "Show more" for the rest. A
 * card says when its auction was set up and last changed, names who
 * organises it only when the list does (lib/auction/host.ts: a public
 * profile), and never a player. Nothing here is in the server's HTML.
 */
async function freshen(list: BrowseAuction[]): Promise<BrowseAuction[]> {
  const codes = pausedToCheck(list);
  if (!codes.length) return list;
  const fresh = new Map<string, FreshState>();
  await Promise.all(
    codes.map(async (code) => {
      const v = await readAuction(code).catch(() => null);
      if (!v) return;
      if (v === "gone" || v.status === "removed") fresh.set(code, "gone");
      else
        fresh.set(code, {
          status: v.status,
          paused: v.paused,
          updated: v.updated,
        });
    }),
  );
  return withFresh(list, fresh);
}

export function AuctionsBrowse() {
  const [data, setData] = useState<AuctionBrowseResponse | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<BrowseFilter>("all");
  const [sort, setSort] = useState<BrowseSort>("new");
  const [limit, setLimit] = useState(AUCTIONS_SHOWN_STEP);
  const lastAsk = useRef(0);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      if (document.visibilityState === "hidden") return;
      lastAsk.current = Date.now();
      try {
        const res = await fetch(AUCTION_BROWSE_URL, {
          headers: { accept: "application/json" },
        });
        const read = res.ok ? readAuctionBrowse(await res.json()) : null;
        // An auction resumed a moment ago: checked against its own fresh state (lib/auction/browse.ts withFresh).
        const body = read ? { ...read, list: await freshen(read.list) } : null;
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
      if (
        document.visibilityState === "visible" &&
        Date.now() - lastAsk.current >= AUCTION_BROWSE_POLL_MS / 2
      )
        void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  const counts = useMemo(
    () => (data ? filterCounts(data, query) : null),
    [data, query],
  );
  const shown = useMemo(
    () => (data ? searchAuctions(data, query, filter, sort) : null),
    [data, query, filter, sort],
  );

  if (!data || !shown || !counts) {
    return (
      <div data-nosnippet="" aria-busy={!failed}>
        <p role="status" className="text-[15px] text-primary-500">
          {failed ? W.failed : W.loading}
        </p>
        {!failed && (
          <div
            className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
            aria-hidden
          >
            <div className="h-56 animate-pulse rounded-3xl bg-primary-100" />
            <div className="h-56 animate-pulse rounded-3xl bg-primary-100" />
            <div className="hidden h-56 animate-pulse rounded-3xl bg-primary-100 lg:block" />
          </div>
        )}
      </div>
    );
  }

  if (auctionsEmpty(data)) {
    return (
      <div
        data-nosnippet=""
        className="rounded-3xl border border-primary-200 bg-white px-6 py-10 text-center shadow-soft"
        data-auctions-browse="empty"
      >
        <span
          className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-100 text-primary-700"
          aria-hidden
        >
          <Gavel className="h-6 w-6" />
        </span>
        <p className="mt-4 font-display text-[22px] font-bold text-primary-900">
          {W.emptyTitle}
        </p>
        <p className="mx-auto mt-2 max-w-md text-[15px] leading-relaxed text-primary-600">
          {W.emptyLine}
        </p>
      </div>
    );
  }

  const now = data.at;
  const none = shown.length === 0;
  const reset = () => {
    setQuery("");
    setFilter("all");
    setLimit(AUCTIONS_SHOWN_STEP);
  };

  return (
    <div data-nosnippet="" data-auctions-browse="full">
      <div
        className="rounded-3xl border border-primary-200 bg-white p-3 shadow-soft sm:p-4"
        role="search"
      >
        <label className="flex items-center gap-2 rounded-2xl border border-primary-200 bg-primary-50 px-3 focus-within:border-accent-500 focus-within:bg-white">
          <Search className="h-5 w-5 shrink-0 text-primary-500" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value.slice(0, SEARCH_MAX));
              setLimit(AUCTIONS_SHOWN_STEP);
            }}
            placeholder={W.searchHint}
            aria-label={W.searchLabel}
            enterKeyHint="search"
            autoComplete="off"
            maxLength={SEARCH_MAX}
            className="min-h-[48px] w-full min-w-0 bg-transparent text-[16px] text-primary-900 placeholder:text-primary-500 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label={W.clear}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-primary-600 hover:bg-primary-100 focus-neon"
            >
              <X className="h-5 w-5" aria-hidden />
            </button>
          )}
        </label>
        {/* One row on a phone, scrolled sideways inside the card, so the first auctions are on the first screen. */}
        <div
          className="-mx-3 mt-2 flex gap-2 overflow-x-auto px-3 pb-0.5 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0 [&::-webkit-scrollbar]:hidden"
          role="group"
          aria-label={W.filterLabel}
        >
          {BROWSE_FILTERS.map((f) => {
            const on = filter === f;
            return (
              <button
                key={f}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  setFilter(f);
                  setLimit(AUCTIONS_SHOWN_STEP);
                }}
                data-auctions-filter={f}
                className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-4 text-[14px] font-semibold transition-colors focus-neon ${on ? "border-primary-900 bg-primary-900 text-white" : "border-primary-200 bg-white text-primary-800 hover:border-primary-400"}`}
              >
                {f === "live" && counts.live > 0 && (
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${on ? "bg-red-400" : "bg-red-600"} motion-safe:animate-pulse`}
                    aria-hidden
                  />
                )}
                {W.filters[f]}
                <span
                  className={`tabular-nums text-[13px] font-bold ${on ? "text-white/75" : "text-primary-500"}`}
                >
                  {counts[f]}
                </span>
              </button>
            );
          })}
        </div>
        <div
          className="mt-1.5 flex flex-wrap items-center gap-1"
          role="group"
          aria-label={W.sortLabel}
        >
          <span
            className="text-[13px] font-semibold text-primary-500"
            aria-hidden
          >
            {W.sortLabel}
          </span>
          {BROWSE_SORTS.map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={sort === k}
              onClick={() => setSort(k)}
              data-auctions-sort={k}
              className={`inline-flex min-h-[44px] items-center rounded-full px-3.5 text-[14px] font-semibold transition-colors focus-neon ${sort === k ? "bg-primary-100 text-primary-900" : "text-primary-600 hover:bg-primary-50"}`}
            >
              {W.sorts[k]}
            </button>
          ))}
        </div>
      </div>

      <p className="sr-only" role="status">
        {none ? W.noMatch : ""}
      </p>

      {none ? (
        <div
          className="mt-6 rounded-3xl border border-primary-200 bg-white px-6 py-10 text-center shadow-soft"
          data-auctions-browse="none"
        >
          <p className="font-display text-[20px] font-bold text-primary-900">
            {W.noMatch}
          </p>
          <button
            type="button"
            onClick={reset}
            className="press-tight mt-4 inline-flex min-h-[44px] items-center rounded-full border border-primary-300 px-5 text-[14px] font-bold text-primary-900 hover:border-primary-500 focus-neon"
          >
            {W.showAll}
          </button>
        </div>
      ) : (
        <div className="mt-6">
          <Cards list={shown.slice(0, limit)} now={now} />
          {shown.length > limit && (
            <div className="mt-6 text-center">
              <button
                type="button"
                onClick={() => setLimit((n) => n + AUCTIONS_SHOWN_STEP)}
                data-auctions-more=""
                className="press-tight inline-flex min-h-[48px] items-center rounded-full border border-primary-300 bg-white px-6 text-[15px] font-bold text-primary-900 hover:border-primary-500 focus-neon"
              >
                {W.more}
              </button>
            </div>
          )}
        </div>
      )}

      {failed && (
        <p role="status" className="mt-6 text-[13px] text-primary-500">
          {W.failed}
        </p>
      )}
    </div>
  );
}

/** Where a card stands, as its pill says it. */
function Pill({ c }: { c: BrowseAuction }) {
  if (c.status === "live" && !c.paused) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-2.5 py-1 text-[12px] font-bold text-red-700">
        <span
          className="h-1.5 w-1.5 rounded-full bg-red-600 motion-safe:animate-pulse"
          aria-hidden
        />
        {W.liveLabel}
      </span>
    );
  }
  if (c.status === "live")
    return (
      <span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-1 text-[12px] font-bold text-amber-900">
        {W.pausedLabel}
      </span>
    );
  if (c.status === "setup")
    return (
      <span className="inline-flex items-center rounded-full bg-sky-50 px-2.5 py-1 text-[12px] font-bold text-sky-800">
        {W.setupLabel}
      </span>
    );
  return (
    <span className="inline-flex items-center rounded-full bg-primary-100 px-2.5 py-1 text-[12px] font-bold text-primary-700">
      {W.finished}
    </span>
  );
}

function Stat({ n, label }: { n: number; label: string }) {
  return (
    <span className="min-w-0 rounded-2xl bg-primary-50 px-2 py-2 text-center">
      <span className="block text-[18px] font-bold leading-tight tabular-nums text-primary-900">
        {n}
      </span>
      <span className="block truncate text-[11px] font-semibold uppercase tracking-wide text-primary-500">
        {label}
      </span>
    </span>
  );
}

function Cards({ list, now }: { list: readonly BrowseAuction[]; now: number }) {
  return (
    <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {list.map((c) => {
        const running = c.status === "live" && !c.paused;
        const when = cardWhen(c, now);
        const facts = cardFacts(c);
        const action = cardAction(c);
        const share = soldShare(c);
        const dates = cardDates(c, now);
        const sold = c.status !== "setup";
        const said = [
          c.status === "live"
            ? c.paused
              ? W.pausedLabel
              : W.liveLabel
            : c.status === "setup"
              ? W.setupLabel
              : null,
          when,
          c.host ? hostWords(c.host) : null,
          facts,
          dates.created,
          dates.updated,
        ]
          .filter(Boolean)
          .join(". ");
        return (
          <li key={c.code}>
            <Link
              href={`/auction/${c.code}`}
              prefetch={false}
              aria-label={`${c.name}. ${said}. ${action}`}
              data-auction-card={c.status}
              className={`group flex h-full flex-col overflow-hidden rounded-3xl border bg-white shadow-soft transition-shadow hover:shadow-elevated focus-neon ${running ? "border-red-600/30" : "border-primary-200"}`}
            >
              <span className="flex items-start gap-3 p-4 pb-3">
                {c.logo > 0 ? (
                  <EventLogo
                    kind="auction"
                    code={c.code}
                    v={c.logo}
                    name={c.name}
                    size={52}
                    className="border border-primary-100"
                  />
                ) : (
                  <span
                    className={`inline-flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-2xl ${running ? "bg-red-50 text-red-700" : "bg-primary-100 text-primary-700"}`}
                    aria-hidden
                  >
                    <Gavel className="h-6 w-6" />
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <Pill c={c} />
                  <span className="mt-1.5 block text-[17px] font-bold leading-snug text-primary-900 [overflow-wrap:anywhere]">
                    {c.name}
                  </span>
                  {when && (
                    <span className="mt-0.5 block text-[14px] font-semibold leading-snug text-primary-700 [overflow-wrap:anywhere]">
                      {when}
                    </span>
                  )}
                </span>
              </span>

              {c.host && (
                <span
                  className="flex min-w-0 items-center gap-2 px-4 pb-3"
                  data-auction-card-host=""
                >
                  <UserAvatar src={c.host.photo} name={c.host.name} size={26} />
                  <span className="min-w-0 truncate text-[13px] leading-snug text-primary-600">
                    {HOST_COPY.by}{" "}
                    <span className="font-bold text-primary-900">
                      <NameWithTick
                        name={c.host.name}
                        ticked={c.host.verified}
                      />
                    </span>
                  </span>
                </span>
              )}

              <span
                className={`mt-auto grid gap-2 px-4 ${sold ? "grid-cols-3" : "grid-cols-2"}`}
                aria-hidden
              >
                <Stat n={c.teams} label={W.stats.teams} />
                <Stat n={c.players} label={W.stats.players} />
                {sold && <Stat n={c.sold} label={W.stats.sold} />}
              </span>
              {share !== null && (
                <span
                  className="mx-4 mt-3 block h-1.5 overflow-hidden rounded-full bg-primary-100"
                  aria-hidden
                >
                  <span
                    className={`block h-full rounded-full ${running ? "bg-red-600" : "bg-accent-500"}`}
                    style={{ width: `${share}%` }}
                  />
                </span>
              )}

              <span
                className="mx-4 mt-3 block text-[12px] leading-relaxed text-primary-500"
                data-auction-card-dates=""
              >
                {dates.created && (
                  <span className="whitespace-nowrap">{dates.created} · </span>
                )}
                <span className="whitespace-nowrap">{dates.updated}</span>
              </span>

              <span className="mt-3 flex items-center justify-between gap-2 border-t border-primary-100 px-4 py-3 text-[14px] font-bold">
                <span className={running ? "text-red-700" : "text-primary-900"}>
                  {action}
                </span>
                <ArrowRight
                  className={`h-4 w-4 shrink-0 transition-transform motion-safe:group-hover:translate-x-0.5 ${running ? "text-red-700" : "text-primary-500"}`}
                  aria-hidden
                />
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
