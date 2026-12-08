"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { adminFetch } from "@/lib/admin/adminFetch";
import {
  DAY_NOTE,
  DAY_TITLE,
  DEFAULT_WINDOW,
  LIST_NONE,
  LIST_TITLE,
  PLAYERS_TITLE,
  SETUP_TITLE,
  STATUS_TITLE,
  VIEWS_NOTE,
  VIEWS_TITLE,
  WINDOW_KEYS,
  WINDOW_LABEL,
  auctionHref,
  auctionsFoldLine,
  changedLine,
  dayLine,
  dayRows,
  errorText,
  headline,
  holdsLine,
  itemChips,
  itemViewsLine,
  listLine,
  ownLine,
  playerRows,
  playersHeadline,
  setupRows,
  startedLine,
  statusRows,
  statusText,
  tournamentHref,
  viewRows,
  viewsHeadline,
  windowLine,
  type AuctionItem,
  type Auctions,
  type AuctionsAnswer,
  type AuctionsError,
  type CountRow,
  type WindowKey,
} from "@/lib/admin/auctions";
import { AuctionAllowance } from "./AuctionAllowance";
import { useFoldReport } from "./Fold";

/**
 * "Auctions" for the admin (the site owner, 6 Dec 2026: "Can i see how
 * many auctions and all Analytics in admin please";
 * 20261221_admin_auctions.sql; lib/admin/auctions.ts has every word and
 * the parse). A 7 days, 30 days, All time switch (All time first: auctions
 * are new), then how many were started and where they stand, how they are
 * set up, their players, what happened on the day and the page views; and
 * under it every auction, newest first, with a link to its page. Read only
 * once this section is opened. Before the file is applied it says "These
 * numbers aren't available yet." and nothing else. Nothing here says who
 * registered or who bid.
 */

const card = "rounded-2xl border border-primary-200 bg-white p-3.5";
const title = "text-[12px] font-bold text-primary-600";
const small = "text-[12px] leading-snug text-primary-500";
const label = "min-w-0 font-medium text-primary-800";
const value = "shrink-0 text-right font-semibold tabular-nums text-primary-900";
const big = "mt-1 text-[19px] font-bold leading-snug text-primary-900 [overflow-wrap:anywhere] sm:text-[22px]";

type Problem = AuctionsError | "network";
const problemText = (p: Problem) => (p === "network" ? "Couldn't load the numbers. Check your connection." : errorText(p));
const fmt = (n: number) => n.toLocaleString("en-IN");

const STATUS_TONE: Record<AuctionItem["status"], string> = {
  setup: "bg-primary-100 text-primary-700",
  live: "bg-emerald-100 text-emerald-800",
  done: "bg-sky-100 text-sky-800",
  removed: "bg-red-50 text-red-700",
};

function Rows({ rows }: { rows: CountRow[] }) {
  return (
    <dl className="mt-2 space-y-2">
      {rows.map((r) => (
        <div key={r.key}>
          <div className="flex items-baseline justify-between gap-3 text-[14px]">
            <dt className={label}>{r.label}</dt>
            <dd className={value}>{fmt(r.n)}</dd>
          </div>
          {r.note && <p className={small}>{r.note}</p>}
        </div>
      ))}
    </dl>
  );
}

export function AuctionNumbers() {
  const [win, setWin] = useState<WindowKey>(DEFAULT_WINDOW);
  const [auctions, setAuctions] = useState<Auctions | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  // When the list's times were worked out against: set with the answer, so a render reads no clock.
  const [readAt, setReadAt] = useState(0);
  // The auction whose organiser "More auctions for an account" below was asked about.
  const [limitFor, setLimitFor] = useState("");
  const allowanceRef = useRef<HTMLDivElement>(null);
  // Read only once the fold around it is open.
  const [opened, setOpened] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const report = useFoldReport();

  useEffect(() => {
    const fold = root.current?.closest("details");
    const t = setTimeout(() => {
      if (!fold || fold.open) setOpened(true);
    }, 0);
    const onToggle = () => {
      if (fold?.open) setOpened(true);
    };
    fold?.addEventListener("toggle", onToggle);
    return () => {
      clearTimeout(t);
      fold?.removeEventListener("toggle", onToggle);
    };
  }, []);

  const load = useCallback(async () => {
    try {
      const r = await adminFetch("/api/admin/auctions", { cache: "no-store" });
      const j = (await r.json().catch(() => ({ ok: false, error: "unavailable" }))) as AuctionsAnswer;
      if (j.ok) {
        setReadAt(Date.now());
        setAuctions(j.auctions);
        setProblem(null);
      } else setProblem(j.error);
    } catch {
      setProblem("network");
    }
  }, []);

  useEffect(() => {
    if (!opened) return;
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [opened, load]);

  useEffect(() => {
    if (auctions) report?.({ line: auctionsFoldLine(auctions) });
  }, [auctions, report]);

  if (!auctions) {
    return (
      <div ref={root} data-auction-numbers>
        {problem === "not_set_up" ? (
          // Before the migration: one quiet line, no retry, nothing red.
          <p className="text-sm text-primary-500">{problemText(problem)}</p>
        ) : problem ? (
          <p className="text-sm text-red-600">
            {problemText(problem)}{" "}
            <button type="button" onClick={() => void load()} className="ml-1 inline-flex min-h-11 items-center font-semibold text-accent-700 hover:underline">
              Retry
            </button>
          </p>
        ) : (
          <p className="text-sm text-primary-500">{opened ? "Loading the numbers…" : "Open to load the numbers."}</p>
        )}
      </div>
    );
  }

  const w = auctions.windows[win];
  const own = ownLine(w);

  return (
    <div ref={root} className="space-y-3" data-auction-numbers>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <div role="group" aria-label="Days counted" className="inline-flex h-11 max-w-full rounded-full border border-primary-200 bg-white p-1">
          {WINDOW_KEYS.map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={win === k}
              onClick={() => setWin(k)}
              className={`h-full rounded-full px-3.5 text-[13px] font-semibold ${win === k ? "bg-primary-900 text-white" : "text-primary-700 hover:bg-primary-50"}`}
            >
              {WINDOW_LABEL[k]}
            </button>
          ))}
        </div>
        <p className="text-[13px] leading-snug text-primary-500" data-window-line>
          {windowLine(w, auctions.today)}
        </p>
      </div>

      <div className="grid gap-3 lg:grid-cols-2 lg:items-start">
        {/* 1. How many, and where they stand now. */}
        <section className={card} aria-label={`Auctions started, ${WINDOW_LABEL[win]}`} data-started>
          <h3 className={title}>Auctions started</h3>
          <p className={big} data-headline>
            {headline(w)}
          </p>
          {own && <p className="mt-0.5 text-[13px] leading-snug text-primary-700">{own}</p>}
          <h4 className="mt-3 border-t border-primary-100 pt-3 text-[12px] font-semibold text-primary-700">{STATUS_TITLE}</h4>
          <Rows rows={statusRows(w)} />
        </section>

        {/* 2. How they are set up. */}
        <section className={card} aria-label={`${SETUP_TITLE}, ${WINDOW_LABEL[win]}`} data-setup>
          <h3 className={title}>{SETUP_TITLE}</h3>
          <Rows rows={setupRows(w)} />
        </section>

        {/* 3. Players, and how each came in. */}
        <section className={card} aria-label={`${PLAYERS_TITLE}, ${WINDOW_LABEL[win]}`} data-players>
          <h3 className={title}>{PLAYERS_TITLE}</h3>
          <p className={big}>{playersHeadline(w)}</p>
          <Rows rows={playerRows(w)} />
        </section>

        <div className="space-y-3">
          {/* 4. On the day: players put up, bids, hammers. */}
          <section className={card} aria-label={`${DAY_TITLE}, ${WINDOW_LABEL[win]}`} data-day>
            <h3 className={title}>{DAY_TITLE}</h3>
            <Rows rows={dayRows(w)} />
            <p className={`mt-2 ${small}`}>{DAY_NOTE}</p>
          </section>

          {/* 5. Page views, by page. */}
          <section className={card} aria-label={`${VIEWS_TITLE}, ${WINDOW_LABEL[win]}`} data-views>
            <h3 className={title}>{VIEWS_TITLE}</h3>
            <p className={big}>{viewsHeadline(w)}</p>
            <Rows rows={viewRows(w)} />
            <p className={`mt-2 ${small}`}>{VIEWS_NOTE}</p>
          </section>
        </div>
      </div>

      {/* Every auction, newest first: all time, whatever the switch says. */}
      <section className={card} data-auction-list>
        <h3 className={title}>{LIST_TITLE}</h3>
        {auctions.list.length === 0 ? (
          <p className="mt-2 text-[13px] text-primary-500">{LIST_NONE}</p>
        ) : (
          <>
            <p className={small}>{listLine(auctions)}</p>
            <ol className="mt-2 divide-y divide-primary-100">
              {auctions.list.map((a) => {
                const changed = changedLine(a, readAt);
                const day = dayLine(a);
                const tournament = tournamentHref(a);
                return (
                  <li key={a.code} className="py-3 first:pt-1 last:pb-0" data-auction={a.code}>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      {a.status === "removed" ? (
                        <span className="min-w-0 text-[15px] font-semibold text-primary-900 [overflow-wrap:anywhere]">{a.name}</span>
                      ) : (
                        <a href={auctionHref(a)} target="_blank" rel="noopener noreferrer" className="min-w-0 text-[15px] font-semibold text-accent-700 hover:underline [overflow-wrap:anywhere]">
                          {a.name}
                        </a>
                      )}
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${STATUS_TONE[a.status]}`}>{statusText(a)}</span>
                    </div>
                    <p className="mt-0.5 text-[13px] leading-snug text-primary-700">
                      {startedLine(a, readAt)}
                      {changed ? ` · ${changed}` : ""}
                    </p>
                    <p className="text-[13px] leading-snug text-primary-700 tabular-nums">{holdsLine(a)}</p>
                    {day && <p className="text-[13px] leading-snug text-primary-700 tabular-nums">{day}</p>}
                    <p className="text-[13px] leading-snug text-primary-600 tabular-nums">{itemViewsLine(a)}</p>
                    <p className="mt-1 flex flex-wrap gap-1.5">
                      {itemChips(a).map((c) => (
                        <span key={c} className="rounded-full bg-primary-50 px-2 py-0.5 text-[11px] font-medium text-primary-700">
                          {c}
                        </span>
                      ))}
                      {tournament && (
                        <a href={tournament} target="_blank" rel="noopener noreferrer" className="rounded-full bg-primary-50 px-2 py-0.5 text-[11px] font-semibold text-accent-700 hover:underline">
                          Open the tournament
                        </a>
                      )}
                    </p>
                    {!a.own && (
                      <button
                        type="button"
                        onClick={() => {
                          setLimitFor(a.code);
                          allowanceRef.current?.scrollIntoView({ block: "center" });
                        }}
                        className="mt-1 inline-flex min-h-11 items-center text-[13px] font-semibold text-accent-700 hover:underline"
                      >
                        Give this organiser more auctions
                      </button>
                    )}
                  </li>
                );
              })}
            </ol>
          </>
        )}
      </section>

      {/* An account's own number of auctions a month, once more is arranged by email. */}
      <div ref={allowanceRef}>
        <AuctionAllowance today={auctions.today} who={limitFor} />
      </div>
    </div>
  );
}
