"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { RealtimeChannel, RealtimeClient } from "@supabase/supabase-js";
import { AUCTION_EVENT, NEXT_GAP_MS, auctionTopic, type Auction, type Last } from "@/lib/auction/types";
import { clockLeft } from "@/lib/auction/rules";
import { AWAY_AFTER_MS, PACE_CHECK_MS, paceOf, pollEvery, type Pace } from "@/lib/auction/quiet";
import { readAuction, serverTime, settle } from "./api";

/**
 * One auction, live, for any page that shows it. The server is the
 * authority: this holds the newest view it has seen (by rev, never an
 * older one) and gets newer ones three ways:
 *   a "rev N" note on the auction's Realtime channel, after which it reads
 *   the auction at that rev (a note is only a nudge to read, so nothing a
 *   stranger sends on the channel can change what the page shows);
 *   a poll, every 3 s while the channel is not joined and every 12 s as a
 *   backstop while it is, stopped while the tab is hidden, and slower when
 *   nothing on the auction is against a clock or it has not changed for a
 *   while (lib/auction/quiet.ts: a note, this page's own action or the tab
 *   coming back still read it at once);
 *   the answer to this page's own action (apply()).
 * Clocks count down against the server's time (the difference is measured
 * when the page opens), and when a lot's clock reaches zero in an auction
 * that runs itself the page asks the server to close it; the database
 * does that once, whoever asks.
 */

const MAX_REV = 1_000_000;
const noSubscribe = () => () => {};

let realtime: RealtimeClient | null = null;
/** The one Realtime connection for auctions on this page: the public key only, never the viewer's login. */
async function realtimeClient(): Promise<RealtimeClient> {
  if (!realtime) {
    const { RealtimeClient } = await import("@supabase/supabase-js");
    const base = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const url = new URL("realtime/v1", base.endsWith("/") ? base : `${base}/`);
    url.protocol = url.protocol.replace("http", "ws");
    realtime = new RealtimeClient(url.href, { params: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY! } });
  }
  return realtime;
}

export type LiveAuction = {
  auction: Auction;
  /** The live channel is joined: changes arrive within a moment. False: the page is polling. */
  joined: boolean;
  /** The auction could not be read for a while (the last view is still shown). */
  stale: boolean;
  /** The server's clock now (ms). */
  serverNow: () => number;
  /** The server's clock when the page was rendered: what the first paint counts from, so the server's HTML and the browser's first render agree. */
  startNow: number;
  /** Take a newer view (the answer to this page's own action). Older ones are ignored. */
  apply: (view: Auction | null | undefined) => void;
  /** Read it again now. */
  refresh: () => void;
  /** The organiser changed the logo on this page: its new version (0: taken off), shown at once. */
  setLogo: (v: number) => void;
};

export function useAuction(initial: Auction, serverNowAtRender: number): LiveAuction {
  const code = initial.code;
  const [auction, setAuction] = useState(initial);
  const [joined, setJoined] = useState(false);
  const [stale, setStale] = useState(false);
  const revRef = useRef(initial.rev);
  // Server time less this device's: a first guess from the page's own render, then measured.
  const offsetRef = useRef(0);
  const offsetSet = useRef(false);
  if (!offsetSet.current) {
    offsetSet.current = true;
    offsetRef.current = serverNowAtRender - Date.now();
  }
  const failsRef = useRef(0);
  // How hard this page follows the auction (lib/auction/quiet.ts). "live" until the first look, as the server rendered it.
  const [pace, setPace] = useState<Pace>("live");
  // Off screen for a while: the live channel is left until the tab is back.
  const [away, setAway] = useState(false);

  const serverNow = useCallback(() => Date.now() + offsetRef.current, []);

  // The logo's version this page shows (lib/logo/logo.ts). It is not part of the auction's rev, so it is followed on its own.
  const logoRef = useRef(initial.logo ?? 0);
  const apply = useCallback((view: Auction | null | undefined) => {
    if (!view || view.rev < revRef.current) return;
    // A view that says nothing of the logo (an answer the server could not ask it for) keeps the one shown.
    const logo = view.logo ?? logoRef.current;
    // The same rev is the same auction; only a removed marker, or another logo, replaces it.
    if (view.rev === revRef.current && view.status !== "removed" && logo === logoRef.current) return;
    revRef.current = view.rev;
    logoRef.current = logo;
    setAuction(view.logo === logo ? view : { ...view, logo });
  }, []);
  const setLogo = useCallback((v: number) => {
    logoRef.current = v;
    setAuction((a) => ({ ...a, logo: v }));
  }, []);

  const inflight = useRef<Promise<void> | null>(null);
  const wanted = useRef(0);
  const again = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const readRef = useRef<((rev?: number) => Promise<void>) | null>(null);
  const read = useCallback(
    (rev?: number): Promise<void> => {
      if (rev) wanted.current = Math.max(wanted.current, rev);
      if (inflight.current) return inflight.current;
      const p = (async () => {
        // A note for a later rev that arrived while reading is read next, at once.
        for (let i = 0; i < 4; i++) {
          const ask = wanted.current > revRef.current ? wanted.current : undefined;
          const got = await readAuction(code, ask);
          if (got === "gone") {
            setAuction((a) => (a.status === "removed" ? a : { ...a, status: "removed", lot: null }));
            return;
          }
          if (got) {
            failsRef.current = 0;
            setStale(false);
            apply(got);
            // A rev the server has not reached is no real note (the server sends one only after its change is kept):
            // it is forgotten, so a made-up number never loops. One plain read follows a moment later, in case a
            // real change was hidden behind it.
            if (ask !== undefined && got.rev < ask) {
              wanted.current = revRef.current;
              clearTimeout(again.current);
              again.current = setTimeout(() => void readRef.current?.(), 1_500);
            }
          } else if (++failsRef.current >= 3) setStale(true);
          if (wanted.current <= revRef.current) return;
        }
      })().finally(() => {
        inflight.current = null;
      });
      inflight.current = p;
      return p;
    },
    [code, apply],
  );
  useEffect(() => {
    readRef.current = read;
    return () => clearTimeout(again.current);
  }, [read]);
  const refresh = useCallback(() => void read(), [read]);

  // The server's clock, measured: the quickest of three asks is the truest.
  useEffect(() => {
    let off = false;
    (async () => {
      let best: { now: number; took: number; at: number } | null = null;
      for (let i = 0; i < 3 && !off; i++) {
        const t = await serverTime();
        if (t && (!best || t.took < best.took)) best = t;
        await new Promise((r) => setTimeout(r, 250));
      }
      if (best && !off) offsetRef.current = best.now - best.at;
    })();
    return () => {
      off = true;
    };
  }, []);

  // The pace: looked at again with every change and as time passes.
  useEffect(() => {
    const look = () => setPace(paceOf(auction, serverNow()));
    const first = setTimeout(look, 0);
    const every = setInterval(look, PACE_CHECK_MS);
    return () => {
      clearTimeout(first);
      clearInterval(every);
    };
  }, [auction, serverNow]);

  // Away: off screen for two minutes. Back on screen it is here again at once.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onVisibility = () => {
      clearTimeout(timer);
      if (document.visibilityState === "hidden") timer = setTimeout(() => setAway(true), AWAY_AFTER_MS);
      else setAway(false);
    };
    const first = setTimeout(onVisibility, 0);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearTimeout(first);
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  // The live channel: a note is a nudge to read. A running auction keeps it even off screen (its sounds and its
  // next lot still reach a tab in the background, as before); any other auction's is left once the tab is away.
  const parked = away && pace !== "live";
  useEffect(() => {
    if (parked) return;
    let channel: RealtimeChannel | null = null;
    let client: RealtimeClient | null = null;
    let off = false;
    (async () => {
      try {
        client = await realtimeClient();
        if (off) return;
        channel = client.channel(auctionTopic(code));
        channel
          .on("broadcast", { event: AUCTION_EVENT }, (msg) => {
            const rev = (msg.payload as { rev?: unknown } | undefined)?.rev;
            // No auction gets near a million changes (40000 is the cap): a number past that is nobody's note.
            if (typeof rev === "number" && Number.isSafeInteger(rev) && rev > revRef.current && rev < MAX_REV) void read(rev);
          })
          .subscribe((status) => {
            if (off) return;
            const on = status === "SUBSCRIBED";
            setJoined(on);
            // Anything that happened while joining is picked up now.
            if (on) void read();
          });
      } catch {
        setJoined(false);
      }
    })();
    return () => {
      off = true;
      setJoined(false);
      if (client && channel) void client.removeChannel(channel);
    };
  }, [code, read, parked]);

  // The poll: quick when alone, a backstop when joined, slower on a quiet auction, never while hidden.
  useEffect(() => {
    if (auction.status === "removed") return;
    const every = pollEvery(pace, joined);
    const tick = () => {
      if (document.visibilityState !== "hidden") void read();
    };
    const timer = setInterval(tick, every);
    const onVisible = () => {
      if (document.visibilityState === "visible") void read();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onVisible);
    };
  }, [joined, read, auction.status, pace]);

  // The clock's due: when this page's countdown reaches zero, ask the server to settle.
  const { status, paused, lot, nextAt, settings } = auction;
  const dueAt = status === "live" && !paused ? (lot ? (settings?.autoSell ? lot.endsAt : null) : nextAt) : null;
  useEffect(() => {
    if (dueAt === null) return;
    let off = false;
    let timer: ReturnType<typeof setTimeout>;
    let tries = 0;
    const startRev = revRef.current;
    const ask = async () => {
      if (off || revRef.current !== startRev || document.visibilityState === "hidden") return;
      const r = await settle(code);
      if (off) return;
      if (r.rev !== null && r.rev > revRef.current) void read(r.rev);
      else if (++tries < 6 && revRef.current === startRev) timer = setTimeout(ask, 900 + Math.random() * 600);
    };
    // A little after zero, and not all pages in the same instant.
    const arm = () => {
      clearTimeout(timer);
      timer = setTimeout(ask, Math.max(0, dueAt - serverNow()) + 150 + Math.random() * 500);
    };
    arm();
    // A page that was hidden at zero asked nothing: back on screen it asks, if nobody else has by then.
    const onVisible = () => {
      if (document.visibilityState !== "visible" || off || revRef.current !== startRev) return;
      tries = 0;
      arm();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      off = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [code, dueAt, read, serverNow]);

  return useMemo(() => ({ auction, joined, stale, serverNow, startNow: serverNowAtRender, apply, refresh, setLogo }), [auction, joined, stale, serverNow, serverNowAtRender, apply, refresh, setLogo]);
}

/**
 * Milliseconds left on the lot's clock, ticking: null with no clock.
 * `until` is for the gap before the next player in an auction that runs itself.
 */
export function useClock(live: LiveAuction): { left: number | null; total: number; until: number | null } {
  const { auction, serverNow } = live;
  const [, setTick] = useState(0);
  const running = auction.status === "live" && !auction.paused && (auction.lot?.endsAt != null || auction.nextAt != null);
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setTick((n) => n + 1), 100);
    return () => clearInterval(t);
  }, [running]);
  // The first paint (the server's HTML and its hydration) counts from the render's own time, so the two agree to the pixel.
  const hydrated = useSyncExternalStore(noSubscribe, () => true, () => false);
  const now = hydrated ? serverNow() : live.startNow;
  const left = auction.status === "live" ? clockLeft(auction.lot, auction.paused, now) : null;
  const s = auction.settings;
  const total = auction.lot ? (auction.lot.bids > 0 ? s.bidTimer : s.timer) * 1000 : NEXT_GAP_MS;
  const until = auction.status === "live" && !auction.lot && auction.nextAt !== null ? Math.max(0, auction.nextAt - now) : null;
  return { left, total: Math.max(total, left ?? 0), until };
}

/**
 * The result to make a moment of: the last sale or unsold call, once, when
 * it arrives while the page is open (never the one that was already there
 * when the page loaded, and never one that was reversed). Cleared after
 * `forMs`.
 */
export function useMoment(live: LiveAuction, forMs = 5_500): Last | null {
  const last = live.auction.last;
  const id = last?.id ?? 0;
  // cur: the result being looked at; max: the newest ever seen; show: the one to celebrate.
  const [track, setTrack] = useState({ cur: id, max: id, show: 0 });
  if (id !== track.cur) {
    // A result newer than any seen is a moment; going back to an earlier one is an undo, and what is showing stops.
    setTrack({ cur: id, max: Math.max(track.max, id), show: id > track.max ? id : 0 });
  }
  const showing = track.show;
  useEffect(() => {
    if (!showing) return;
    const t = setTimeout(() => setTrack((s) => (s.show === showing ? { ...s, show: 0 } : s)), forMs);
    return () => clearTimeout(t);
  }, [showing, forMs]);
  return showing && last && last.id === showing ? last : null;
}
