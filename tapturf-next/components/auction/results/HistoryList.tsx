"use client";

import { useEffect, useState } from "react";
import { ArrowDownUp, ChevronDown, History } from "lucide-react";
import { money } from "@/lib/auction/rules";
import { historyLine, stamp } from "@/lib/auction/report";
import type { Auction, HistoryItem, Who } from "@/lib/auction/types";
import type { HistoryStore } from "./useHistory";

/**
 * The whole history, closed until someone opens it (it is read then, not
 * before): every bid, sale, pause and undo with its India time, in the
 * report's own words. Newest first, or oldest first; a hundred at a time.
 * What was reversed later stays in the list, struck through and labelled.
 */

const WHO: Record<Who, string> = { auctioneer: "Desk", owner: "Owner's phone", timer: "Clock" };
const PAGE = 100;

export function HistoryList({ auction, history, className = "" }: { auction: Auction; history: HistoryStore; className?: string }) {
  const [open, setOpen] = useState(false);
  const [oldestFirst, setOldestFirst] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const { load } = history;

  // While it is open and the auction moves on, read it again (a moment later, so a run of bids is one read).
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => void load(), history.rev === null ? 0 : 600);
    return () => clearTimeout(t);
  }, [open, load, history.rev]);

  const items = history.items;
  const list = items ? (oldestFirst ? items : [...items].reverse()) : [];
  const unit = auction.settings.unit;

  return (
    <section aria-labelledby="au-history-title" className={`auction-panel overflow-hidden ${className}`}>
      <h2 id="au-history-title">
        <button type="button" aria-expanded={open} aria-controls="au-history-body" onClick={() => setOpen((v) => !v)} className="flex min-h-[60px] w-full items-center gap-3 px-4 py-3 text-left hover:bg-white/5">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10">
            <History className="h-5 w-5 text-white/80" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[17px] font-extrabold leading-tight">The whole history</span>
            <span className="block text-[13px] font-normal" style={{ color: "var(--au-dim)" }}>
              Every bid, sale and undo, with its time
            </span>
          </span>
          <ChevronDown className={`h-5 w-5 shrink-0 text-white/60 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
        </button>
      </h2>
      {open && (
        <div id="au-history-body" className="border-t border-white/10 px-3 pb-4 pt-3 sm:px-4">
          {!items ? (
            history.state === "failed" ? (
              <div className="py-3 text-center">
                <p className="text-sm text-white/80">The history couldn&apos;t be read just now.</p>
                <button type="button" onClick={() => void load()} className="mt-3 inline-flex min-h-[44px] items-center rounded-full border border-white/15 bg-white/5 px-4 text-[14px] font-semibold text-white/90 hover:bg-white/10">
                  Try again
                </button>
              </div>
            ) : (
              <p role="status" className="py-3 text-center text-sm" style={{ color: "var(--au-dim)" }}>
                Reading the history...
              </p>
            )
          ) : items.length === 0 ? (
            <p className="py-3 text-center text-sm" style={{ color: "var(--au-dim)" }}>
              Nothing has happened yet.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <p className="text-[13px]" style={{ color: "var(--au-dim)" }}>
                  {items.length} {items.length === 1 ? "entry" : "entries"} · India time · {oldestFirst ? "oldest first" : "newest first"}
                </p>
                <button type="button" aria-pressed={oldestFirst} onClick={() => setOldestFirst((v) => !v)} className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-semibold ${oldestFirst ? "border-white bg-white text-slate-900" : "border-white/15 bg-white/5 text-white/90 hover:bg-white/10"}`}>
                  <ArrowDownUp className="h-4 w-4" aria-hidden />
                  Oldest first
                </button>
              </div>
              <ol className="mt-2 divide-y divide-white/5">
                {list.slice(0, shown).map((e) => (
                  <Entry key={e.id} auction={auction} e={e} amount={e.k === "extend" || e.amount === null ? "" : money(e.amount, unit)} />
                ))}
              </ol>
              {list.length > shown && (
                <div className="mt-3 text-center">
                  <button type="button" onClick={() => setShown((n) => n + PAGE)} className="inline-flex min-h-[44px] items-center rounded-full border border-white/15 bg-white/5 px-5 text-[14px] font-semibold text-white/90 hover:bg-white/10">
                    Show more ({list.length - shown} left)
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}

function Entry({ auction, e, amount }: { auction: Auction; e: HistoryItem; amount: string }) {
  const big = e.k === "sold" || e.k === "retain";
  return (
    <li className="flex items-start gap-3 px-1 py-2.5">
      <div className="min-w-0 flex-1">
        <p className={`break-words text-[14px] leading-snug ${e.undone ? "text-white/50 line-through" : big ? "font-bold" : "text-white/90"}`}>{historyLine(auction, e)}</p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px]" style={{ color: "var(--au-dim)" }}>
          <time dateTime={new Date(e.at).toISOString()}>{stamp(e.at)}</time>
          <span aria-hidden>·</span>
          <span>{WHO[e.who]}</span>
          {e.undone && <span className="rounded-full border border-rose-400/40 bg-rose-400/10 px-2 py-px text-[11px] font-bold uppercase tracking-wider text-rose-300">reversed</span>}
        </p>
      </div>
      {amount && <span className={`auction-num shrink-0 pt-0.5 text-[14px] ${e.undone ? "text-white/50 line-through" : big ? "auction-gold font-extrabold" : "font-semibold text-white/85"}`}>{amount}</span>}
    </li>
  );
}
