"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { Sheet } from "@/components/account/Sheet";
import { historyLine, stamp } from "@/lib/auction/report";
import { money } from "@/lib/auction/rules";
import type { Auction, HistoryItem } from "@/lib/auction/types";
import { readHistory } from "../../api";

/**
 * The audit trail: everything that happened, newest first, with its India
 * time, who made it, and the events an undo reversed struck through. Read
 * when the sheet opens and again whenever the auction changes while it is
 * open.
 */

const WHO = { auctioneer: "Desk", owner: "Owner's phone", timer: "Clock" } as const;
const PAGE = 150;

function amountOf(a: Auction, e: HistoryItem): string {
  if (e.amount === null || e.k === "extend") return "";
  const m = money(e.amount, a.settings.unit);
  return e.k === "open" ? `Base ${m}` : m;
}

export function HistorySheet({ auction, onClose }: { auction: Auction; onClose: () => void }) {
  const { code, rev } = auction;
  const [got, setGot] = useState<{ list: HistoryItem[] | null; failed: boolean }>({ list: null, failed: false });
  const [shown, setShown] = useState(PAGE);
  useEffect(() => {
    let off = false;
    void readHistory(code).then((h) => {
      if (off) return;
      // Newest first. A read that failed keeps what was there.
      setGot((was) => (h ? { list: [...h].reverse(), failed: false } : { list: was.list, failed: true }));
    });
    return () => {
      off = true;
    };
  }, [code, rev]);
  const list = got.list;
  return (
    <Sheet labelledBy="au-history-title" onClose={onClose}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 id="au-history-title" className="text-xl font-bold text-primary-900">
            History
          </h2>
          <p className="mt-0.5 text-sm text-primary-600">Everything that happened, newest first. Times are India time.</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="-mr-2 -mt-1 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-primary-600 hover:bg-primary-50">
          <X className="h-5 w-5" aria-hidden />
        </button>
      </div>

      {got.failed && (
        <p className="mt-3 rounded-xl bg-accent-50 px-3 py-2 text-sm text-accent-600" role="status">
          {list ? "Couldn't read the newest events just now. This is the last list we got." : "Couldn't read the history just now. Check your connection, close this and open it again."}
        </p>
      )}
      {!list && !got.failed && <p className="mt-6 text-center text-sm text-primary-500">Reading the history</p>}
      {list && list.length === 0 && <p className="mt-6 text-center text-sm text-primary-500">Nothing has happened yet.</p>}

      {list && list.length > 0 && (
        <ol className="mt-3 divide-y divide-primary-100" aria-label="Events, newest first">
          {list.slice(0, shown).map((e) => {
            const amount = amountOf(auction, e);
            return (
              <li key={e.id} className="flex items-start gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className={`text-[15px] font-semibold leading-snug ${e.undone ? "text-primary-400 line-through" : "text-primary-900"}`}>{historyLine(auction, e)}</p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-primary-500">
                    <span className="tabular-nums">{stamp(e.at)}</span>
                    <span aria-hidden>·</span>
                    <span>{WHO[e.who]}</span>
                    {e.undone && <span className="rounded-full bg-accent-50 px-1.5 py-0.5 text-[11px] font-bold text-accent-600">reversed</span>}
                  </p>
                </div>
                {amount && <p className={`shrink-0 text-right text-[14px] font-bold tabular-nums ${e.undone ? "text-primary-400 line-through" : "text-primary-900"}`}>{amount}</p>}
              </li>
            );
          })}
        </ol>
      )}
      {list && list.length > shown && (
        <button type="button" onClick={() => setShown((n) => n + PAGE)} className="mt-3 min-h-[44px] w-full rounded-full border border-primary-200 text-sm font-semibold text-primary-700 hover:bg-primary-50">
          Show {Math.min(PAGE, list.length - shown)} more of {list.length}
        </button>
      )}
    </Sheet>
  );
}
