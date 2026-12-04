"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Team } from "@/lib/auction/types";
import { bid, errorText } from "../api";
import { teamOf } from "../ui";
import type { LiveAuction } from "../useAuction";

/**
 * Sending a bid from an owner's phone, and the short lines that say how
 * it went. The server decides every bid: nothing is shown as bid until
 * its answer is in, and the answer's view is always taken. One bid is in
 * flight at a time, a bid is only ever sent by a tap, and a tap that
 * lands in the instant the price changed under the thumb is not sent
 * (it was aimed at the old price).
 */

export type Flash = { id: number; tone: "good" | "warn" | "bad"; text: string; ms: number; buzz?: number | number[] };
export type Bidding = { sending: number | null; flash: Flash | null; send: (amount: number) => void };

/** A tap this soon after the price on the button changed was meant for the old price. */
const SETTLE_MS = 400;

function buzz(pattern: number | number[]) {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* no vibration here */
  }
}

export function useBidding(live: LiveAuction, token: string, me: Team, onForbidden: () => void): Bidding {
  const { auction, apply, refresh } = live;
  const code = auction.code;
  const lot = auction.lot;
  const [sending, setSending] = useState<number | null>(null);
  const [flash, setFlash] = useState<Flash | null>(null);
  const busy = useRef(false);

  // Outbid: this team led the last view of this lot, and now another leads at a higher price.
  const now = { lot: lot?.no ?? 0, mine: lot?.team === me.id, bid: lot?.bid ?? 0 };
  const [seen, setSeen] = useState(now);
  if (seen.lot !== now.lot || seen.mine !== now.mine || seen.bid !== now.bid) {
    setSeen(now);
    if (lot && seen.lot === now.lot && seen.mine && !now.mine && lot.team !== null && now.bid > seen.bid) {
      setFlash({ id: auction.rev, tone: "bad", text: `Outbid by ${teamOf(auction, lot.team)?.name ?? "another team"}`, ms: 4_000, buzz: [50, 70, 50] });
    } else if (seen.lot !== now.lot) {
      // A new player: what was said about the last one is over.
      setFlash(null);
    }
  }

  useEffect(() => {
    if (!flash) return;
    if (flash.buzz) buzz(flash.buzz);
    const t = setTimeout(() => setFlash((f) => (f === flash ? null : f)), flash.ms);
    return () => clearTimeout(t);
  }, [flash]);

  // When the next price last changed, so a tap aimed at the old one is not sent at the new one.
  const price = `${now.lot}:${now.bid}`;
  const changedAt = useRef(0);
  // In the same step as the button's new label is drawn, so no tap can fall between the two.
  useLayoutEffect(() => {
    changedAt.current = performance.now();
  }, [price]);

  const send = useCallback(
    (amount: number) => {
      if (busy.current || !lot) return;
      if (performance.now() - changedAt.current < SETTLE_MS) return;
      busy.current = true;
      setSending(amount);
      const player = lot.player;
      void bid(code, token, player, amount)
        .then((r) => {
          // The answer's view is the truth, whatever the answer.
          if (r.view) apply(r.view);
          else refresh();
          const id = Math.round(performance.now());
          if (r.ok) {
            buzz(30);
            // Unless another team was already past it by the time the answer came.
            const after = r.view?.lot;
            if (!after || (after.player === player && after.team === me.id)) setFlash({ id, tone: "good", text: "Your bid is in", ms: 2_500 });
            return;
          }
          if (r.error === "forbidden") {
            onForbidden();
            return;
          }
          if (r.error === "low") setFlash({ id, tone: "warn", text: "Someone bid first", ms: 3_500 });
          // The lot closed or moved on, or the bar now says why itself (leading, paused, purse, squad, room): just show the new state.
          else if (r.error !== "closed" && r.error !== "leader" && r.error !== "paused" && r.error !== "purse" && r.error !== "squad" && r.error !== "room") setFlash({ id, tone: "bad", text: r.error === "unavailable" ? "Couldn't reach TapTurf. Try again." : errorText(r.error), ms: 5_000 });
        })
        .finally(() => {
          busy.current = false;
          setSending(null);
        });
    },
    [lot, code, token, me.id, apply, refresh, onForbidden],
  );

  return { sending, flash, send };
}
