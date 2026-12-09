"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Gavel, Loader2, X } from "lucide-react";
import { Sheet } from "@/components/account/Sheet";
import type { Quota } from "@/lib/auction/quota";
import { START_COPY, startQuotaLine, startReady } from "@/lib/auction/startConfirm";
import { myQuota } from "../api";

/**
 * "Start the auction" asks first (lib/auction/startConfirm.ts has every
 * word and the why). Only the gold button starts it; Escape, a tap
 * outside, the cross and "Not yet" all leave the auction in setup. What
 * the account has left this month is read when the sheet opens and shown
 * when it arrives; the sheet never waits for it. Drawn on the body, as the
 * desk's other sheets are: the desk's dark panels centre their text and
 * blur what is behind them, and a fixed layer inside one is held to it.
 */
export function StartConfirm({ teams, players, busy, onStart, onClose }: { teams: number; players: number; /** The start is being sent. */ busy: boolean; onStart: () => void; onClose: () => void }) {
  const [quota, setQuota] = useState<Quota | null>(null);
  useEffect(() => {
    let off = false;
    void myQuota().then((q) => {
      if (!off) setQuota(q);
    });
    return () => {
      off = true;
    };
  }, []);
  const left = startQuotaLine(quota);

  // Mounted only after a tap, so there is always a document.
  return createPortal(
    <Sheet labelledBy="start-auction-h" describedBy="start-auction-lead" onClose={onClose} locked={busy}>
      <div className="flex items-start justify-between gap-3">
        <h2 id="start-auction-h" className="text-[20px] font-bold leading-tight text-primary-900">
          {START_COPY.title}
        </h2>
        <button type="button" onClick={onClose} disabled={busy} aria-label="Close" className="-mr-2 -mt-2 grid size-11 shrink-0 place-items-center rounded-full hover:bg-primary-100 disabled:opacity-50">
          <X className="h-5 w-5 text-primary-700" aria-hidden />
        </button>
      </div>
      <p className="mt-1 text-[15px] font-medium leading-snug text-primary-700">{startReady(teams, players)}</p>

      <p id="start-auction-lead" className="mt-4 rounded-2xl bg-primary-50 px-4 py-3 text-[15px] font-semibold leading-snug text-primary-900">
        {START_COPY.lead}
      </p>
      <ul className="mt-3 space-y-2 pl-1">
        {START_COPY.points.map((line) => (
          <li key={line} className="flex items-start gap-2.5 text-[15px] leading-snug text-primary-700">
            <span className="mt-[0.55em] size-1.5 shrink-0 rounded-full bg-primary-300" aria-hidden />
            <span>{line}</span>
          </li>
        ))}
      </ul>
      {/* Its room is kept, so the buttons do not move when the count arrives. */}
      <p aria-live="polite" className="mt-3 min-h-[2.75rem] text-[14px] font-medium leading-snug text-primary-600">
        {left}
      </p>

      <button type="button" onClick={onStart} disabled={busy} className="auction-gold-fill mt-2 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full px-5 text-[16px] font-extrabold disabled:opacity-60">
        {busy ? <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden /> : <Gavel className="h-4 w-4" aria-hidden />}
        {busy ? START_COPY.starting : START_COPY.confirm}
      </button>
      <button type="button" onClick={onClose} disabled={busy} className="mt-1 min-h-12 w-full rounded-full text-[15px] font-semibold text-primary-700 hover:bg-primary-50 disabled:opacity-50">
        {START_COPY.cancel}
      </button>
    </Sheet>,
    document.body,
  );
}
